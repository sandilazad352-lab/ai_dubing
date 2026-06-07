import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { ApiError, ErrorCodes, ProcessingStageEnum, JobStatusEnum, PipelineModeEnum, VideoPlatformEnum, SubmitVideoRequest, VideoSummary, VideoStatus, ProcessVideoRequest } from "@avd/shared-types";
import { ProcessingService } from "../processing/processing.service";
import { detectPlatform, extractVideoId, fetchVideoMetadata } from "./video-detect.util";

@Injectable()
export class VideosService {
  private readonly logger = new Logger(VideosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly processing: ProcessingService,
  ) {}

  async listForUser(userId: string, limit = 50): Promise<VideoSummary[]> {
    const rows = await this.prisma.video.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map(this.toSummary);
  }

  async getById(id: string, userId: string): Promise<VideoSummary> {
    const row = await this.prisma.video.findFirst({ where: { id, userId } });
    if (!row) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Video not found");
    return this.toSummary(row);
  }

  async getStatus(id: string, userId: string): Promise<VideoStatus> {
    const video = await this.prisma.video.findFirst({ where: { id, userId } });
    if (!video) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Video not found");
    const job = await this.prisma.dubbingJob.findFirst({
      where: { videoId: id },
      orderBy: { createdAt: "desc" },
    });
    if (!job) {
      return {
        id,
        jobId: null,
        status: JobStatusEnum.PENDING,
        stage: ProcessingStageEnum.INGESTION,
        progress: 0,
        chunksReady: 0,
        chunksTotal: 0,
        errorMessage: null,
        updatedAt: new Date().toISOString(),
      };
    }
    return {
      id,
      jobId: job.id,
      status: job.status,
      stage: job.stage,
      progress: job.progress,
      chunksReady: job.readyChunks,
      chunksTotal: job.totalChunks,
      errorMessage: job.errorMessage,
      updatedAt: job.updatedAt.toISOString(),
    };
  }

  async submit(userId: string, input: SubmitVideoRequest): Promise<{ videoId: string; jobId: string }> {
    const platform = (input.platform ?? detectPlatform(input.url)) as VideoPlatformEnum;
    if (platform === VideoPlatformEnum.UNKNOWN) {
      throw new ApiError(400, ErrorCodes.VALIDATION, "Unsupported video platform");
    }
    const externalId = extractVideoId(input.url, platform);
    if (!externalId) {
      throw new ApiError(400, ErrorCodes.VALIDATION, "Could not extract video id from URL");
    }

    const existing = await this.prisma.video.findUnique({
      where: { platform_externalId: { platform, externalId } },
      include: { dubbingJobs: { orderBy: { createdAt: "desc" }, take: 1 } },
    });

    let videoId: string;
    if (existing) {
      videoId = existing.id;
    } else {
      const meta = await fetchVideoMetadata(input.url, platform).catch(() => null);
      const created = await this.prisma.video.create({
        data: {
          userId,
          platform,
          externalId,
          url: input.url,
          title: meta?.title ?? `Video ${externalId}`,
          thumbnailUrl: meta?.thumbnailUrl ?? null,
          durationSec: meta?.durationSec ?? null,
          sourceLanguage: input.sourceLanguage ?? meta?.language ?? null,
        },
      });
      videoId = created.id;
    }

    const mode = input.mode ?? PipelineModeEnum.FAST;
    const job = await this.processing.createJob({
      videoId,
      userId,
      sourceLanguage: input.sourceLanguage ?? "auto",
      targetLanguage: input.targetLanguage,
      mode,
      voiceId: input.voiceId ?? "default",
    });

    await this.processing.enqueue(job.id);
    return { videoId, jobId: job.id };
  }

  async reprocess(id: string, userId: string, body: ProcessVideoRequest) {
    const video = await this.prisma.video.findFirst({ where: { id, userId } });
    if (!video) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Video not found");
    const job = await this.processing.createJob({
      videoId: id,
      userId,
      sourceLanguage: "auto",
      targetLanguage: body.targetLanguage ?? "en",
      mode: body.forceAsr ? PipelineModeEnum.FULL : PipelineModeEnum.FAST,
      voiceId: body.voiceId ?? "default",
    });
    await this.processing.enqueue(job.id);
    return { jobId: job.id };
  }

  async updatePlayback(videoId: string, userId: string, positionMs: number, playing: boolean, rate: number) {
    const job = await this.prisma.dubbingJob.findFirst({
      where: { videoId, userId, status: { in: [JobStatusEnum.STREAMING, JobStatusEnum.READY] } },
      orderBy: { createdAt: "desc" },
    });
    if (!job) return { acknowledged: false };
    // Persist as a processing event for analytics / debugging.
    await this.prisma.processingEvent.create({
      data: {
        jobId: job.id,
        userId,
        stage: ProcessingStageEnum.STREAMING,
        status: job.status,
        payload: { positionMs, playing, rate },
      },
    });
    return { acknowledged: true };
  }

  private toSummary(v: {
    id: string;
    platform: VideoPlatformEnum;
    externalId: string;
    title: string;
    thumbnailUrl: string | null;
    durationSec: number | null;
    sourceLanguage: string | null;
    createdAt: Date;
  }): VideoSummary {
    return {
      id: v.id,
      platform: v.platform,
      externalId: v.externalId,
      title: v.title,
      thumbnailUrl: v.thumbnailUrl,
      durationSec: v.durationSec,
      sourceLanguage: v.sourceLanguage,
      createdAt: v.createdAt.toISOString(),
    };
  }
}
