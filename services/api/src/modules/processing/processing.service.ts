import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../prisma/prisma.service";
import { QueueService } from "../../queue/queue.service";
import { StorageService } from "../../storage/storage.service";
import {
  ApiError,
  ChunkReadyEvent,
  ErrorCodes,
  JobCompletedEvent,
  JobFailedEvent,
  JobProgressEvent,
  JobStartedEvent,
  ProcessingStageEnum,
  JobStatusEnum,
  PipelineModeEnum,
  TranslationProviderEnum,
  TtsProviderEnum,
  SubtitleCue,
  SubtitleSourceEnum,
  CHUNK_QUEUE,
  JOB_QUEUE,
  ANALYTICS_TOPIC,
  AnalyticsEvent,
} from "@avd/shared-types";
import { SubtitlesService } from "../subtitles/subtitles.service";
import { TranslationService } from "../translation/translation.service";
import { DubbingService } from "../dubbing/dubbing.service";
import { SpeakerDetectionService } from "../speaker-detection/speaker-detection.service";

export interface CreateJobInput {
  videoId: string;
  userId: string;
  sourceLanguage: string;
  targetLanguage: string;
  mode: PipelineModeEnum;
  voiceId: string;
}

interface JobWorkerData {
  jobId: string;
}

@Injectable()
export class ProcessingService implements OnModuleInit {
  private readonly logger = new Logger(ProcessingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly storage: StorageService,
    private readonly subtitles: SubtitlesService,
    private readonly translation: TranslationService,
    private readonly dubbing: DubbingService,
    private readonly speaker: SpeakerDetectionService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    // Job orchestrator worker
    this.queue.createWorker<JobWorkerData>(JOB_QUEUE, async (data) => this.runJob(data.jobId), 4);
    // Per-chunk TTS worker
    this.queue.createWorker<{ jobId: string; chunkId: string }>(CHUNK_QUEUE, async (data) => this.processChunk(data.jobId, data.chunkId), 8);
  }

  async createJob(input: CreateJobInput) {
    const job = await this.prisma.dubbingJob.create({
      data: {
        videoId: input.videoId,
        userId: input.userId,
        sourceLanguage: input.sourceLanguage,
        targetLanguage: input.targetLanguage,
        mode: input.mode,
        voiceId: input.voiceId,
        status: JobStatusEnum.QUEUED,
        stage: ProcessingStageEnum.INGESTION,
        translationProvider: (this.config.get<string>("DEFAULT_TRANSLATION_PROVIDER", "openai") as TranslationProviderEnum) ?? TranslationProviderEnum.OPENAI,
        ttsProvider: (this.config.get<string>("DEFAULT_TTS_PROVIDER", "elevenlabs") as TtsProviderEnum) ?? TtsProviderEnum.ELEVENLABS,
      },
    });
    await this.recordEvent(job.id, input.userId, ProcessingStageEnum.INGESTION, JobStatusEnum.QUEUED, "Job created");
    return job;
  }

  async enqueue(jobId: string) {
    await this.queue.enqueue(JOB_QUEUE, { jobId }, { removeOnComplete: 1000, removeOnFail: 1000, attempts: 3, backoff: { type: "exponential", delay: 2000 } });
    this.track({ type: "job_started", userId: undefined, properties: { jobId }, timestamp: new Date().toISOString() });
  }

  private async runJob(jobId: string) {
    const job = await this.prisma.dubbingJob.findUnique({ where: { id: jobId } });
    if (!job) {
      this.logger.warn(`runJob: job ${jobId} not found`);
      return;
    }
    this.logger.log(`Running job ${jobId} (video ${job.videoId}) mode=${job.mode}`);

    try {
      // Stage 1: subtitle detection
      await this.updateStage(jobId, ProcessingStageEnum.SUBTITLE_DETECTION, JobStatusEnum.PROCESSING, 10);

      let cues: SubtitleCue[] = [];
      let detectedSource: SubtitleSourceEnum = SubtitleSourceEnum.NATIVE;
      const detected = await this.subtitles.detectAndLoad(job.videoId, job.sourceLanguage);

      if (detected) {
        cues = detected;
      } else if (job.mode === PipelineModeEnum.FAST) {
        // No subtitles + fast path requested => escalate to full path
        this.logger.log(`Job ${jobId}: no subtitles found, escalating to FULL path`);
        await this.prisma.dubbingJob.update({ where: { id: jobId }, data: { mode: PipelineModeEnum.FULL } });
      }

      if (!cues.length) {
        // Full path: ASR
        await this.updateStage(jobId, ProcessingStageEnum.ASR, JobStatusEnum.PROCESSING, 20);
        cues = await this.subtitles.transcribeFromVideo(job.videoId, job.sourceLanguage);
        detectedSource = SubtitleSourceEnum.ASR;
      }

      if (!cues.length) {
        throw new ApiError(422, ErrorCodes.PIPELINE_ERROR, "No usable speech content detected for this video");
      }

      // Persist subtitle track
      const track = await this.subtitles.persistTrack(job.videoId, job.sourceLanguage, detectedSource, cues);
      this.logger.log(`Job ${jobId}: subtitle track ${track.id} (${cues.length} cues)`);

      // Stage 2: speaker detection (best effort)
      await this.updateStage(jobId, ProcessingStageEnum.SPEAKER_DETECTION, JobStatusEnum.PROCESSING, 30);
      const diarization = await this.speaker.diarize(cues);

      // Stage 3: translation
      await this.updateStage(jobId, ProcessingStageEnum.TRANSLATION, JobStatusEnum.PROCESSING, 40);
      const translatedCues = await this.translation.translateCues(cues, job.sourceLanguage, job.targetLanguage, job.translationProvider);

      // Persist translated version
      await this.subtitles.persistVersion(track.id, translatedCues, { isUserEdited: false, label: `auto-${job.targetLanguage}` });

      // Stage 4: chunking + TTS
      await this.updateStage(jobId, ProcessingStageEnum.TTS, JobStatusEnum.PROCESSING, 55);
      const chunkDurationMs = this.config.get<number>("CHUNK_DURATION_MS", 3000);
      const chunks = await this.dubbing.createChunks(jobId, translatedCues, chunkDurationMs);
      await this.prisma.dubbingJob.update({ where: { id: jobId }, data: { totalChunks: chunks.length } });
      this.logger.log(`Job ${jobId}: created ${chunks.length} chunks`);

      // Stage 5: dispatch chunk jobs
      await this.updateStage(jobId, ProcessingStageEnum.SYNC, JobStatusEnum.AWAITING_CHUNKS, 65);
      for (const c of chunks) {
        await this.queue.enqueue(CHUNK_QUEUE, { jobId, chunkId: c.id }, { removeOnComplete: 5000, removeOnFail: 5000, attempts: 3, backoff: { type: "exponential", delay: 1000 } });
      }

      // If diarization produced speakers, persist mapping
      if (diarization?.speakers?.length) {
        await this.speaker.persistSpeakers(jobId, diarization);
      }

      // The job is now ready to stream; transition to READY (chunks generate async).
      await this.updateStage(jobId, ProcessingStageEnum.STREAMING, JobStatusEnum.READY, 70);
      this.track({ type: "job_completed", userId: job.userId, properties: { jobId, totalChunks: chunks.length, mode: job.mode }, timestamp: new Date().toISOString() });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      this.logger.error(`Job ${jobId} failed: ${message}`, err instanceof Error ? err.stack : undefined);
      await this.updateStage(jobId, ProcessingStageEnum.FAILED, JobStatusEnum.FAILED, 0, message);
      const evt: JobFailedEvent = {
        jobId,
        videoId: job.videoId,
        stage: job.stage,
        reason: message,
        retryable: !this.isFatalError(message),
        timestamp: new Date().toISOString(),
      };
      this.logger.error(JSON.stringify(evt));
    }
  }

  private async processChunk(jobId: string, chunkId: string) {
    const job = await this.prisma.dubbingJob.findUnique({ where: { id: jobId } });
    if (!job) return;
    const chunk = await this.prisma.dubbingChunk.findUnique({ where: { id: chunkId } });
    if (!chunk || chunk.status === "READY" || chunk.status === "CACHED") return;

    await this.prisma.dubbingChunk.update({ where: { id: chunkId }, data: { status: "GENERATING" } });
    try {
      const result = await this.dubbing.synthesizeChunk(job, chunk);
      if (!result) {
        await this.prisma.dubbingChunk.update({ where: { id: chunkId }, data: { status: "FAILED", errorMessage: "TTS produced no audio" } });
        return;
      }
      const key = this.storage.buildKey(`jobs/${jobId}/chunks`, `${chunk.index}.mp3`);
      await this.storage.putObject(key, result.audio, "audio/mpeg");
      const updated = await this.prisma.dubbingChunk.update({
        where: { id: chunkId },
        data: { status: "READY", storageKey: key, durationMs: result.durationMs },
      });
      const newReady = await this.prisma.dubbingChunk.count({ where: { jobId, status: { in: ["READY", "CACHED"] } } });
      await this.prisma.dubbingJob.update({ where: { id: jobId }, data: { readyChunks: newReady, progress: this.computeProgress(newReady, job.totalChunks) } });
      const evt: ChunkReadyEvent = {
        jobId,
        chunkId,
        index: updated.index,
        startMs: updated.startMs,
        endMs: updated.endMs,
        audioUrl: await this.storage.signedGetUrl(key, 3600),
        durationMs: updated.durationMs,
        timestamp: new Date().toISOString(),
      };
      this.logger.debug(JSON.stringify(evt));
      if (newReady === job.totalChunks) {
        await this.prisma.dubbingJob.update({ where: { id: jobId }, data: { status: JobStatusEnum.COMPLETED, stage: ProcessingStageEnum.COMPLETE, progress: 100 } });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Chunk generation failed";
      await this.prisma.dubbingChunk.update({ where: { id: chunkId }, data: { status: "FAILED", errorMessage: message } });
      throw err;
    }
  }

  private async updateStage(jobId: string, stage: ProcessingStageEnum, status: JobStatusEnum, progress: number, errorMessage?: string) {
    await this.prisma.dubbingJob.update({
      where: { id: jobId },
      data: { stage, status, progress, ...(errorMessage ? { errorMessage } : {}) },
    });
    await this.recordEvent(jobId, undefined, stage, status, errorMessage);
  }

  private async recordEvent(jobId: string, userId: string | undefined, stage: ProcessingStageEnum, status: JobStatusEnum, message?: string) {
    await this.prisma.processingEvent.create({ data: { jobId, userId, stage, status, message } });
  }

  private track(evt: AnalyticsEvent) {
    this.queue
      .enqueue(ANALYTICS_TOPIC, evt, { removeOnComplete: 100, removeOnFail: 100 })
      .catch(() => undefined);
  }

  private computeProgress(ready: number, total: number): number {
    if (!total) return 0;
    return Math.min(100, Math.round((ready / total) * 100));
  }

  private isFatalError(message: string): boolean {
    return /no usable speech|unauthorized|forbidden|not.found|invalid url/i.test(message);
  }
}
