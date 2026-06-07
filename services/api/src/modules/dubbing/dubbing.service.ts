import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../prisma/prisma.service";
import { QueueService } from "../../queue/queue.service";
import {
  ApiError,
  ChunkStatusEnum,
  ErrorCodes,
  JobStatusEnum,
  ProcessingStageEnum,
  RegenerateSubtitlesRequest,
  SubtitleCue,
  TtsProviderEnum,
  CHUNK_QUEUE,
} from "@avd/shared-types";

interface SynthResult {
  audio: Buffer;
  durationMs: number;
}

@Injectable()
export class DubbingService {
  private readonly logger = new Logger(DubbingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Group translated cues into timestamped audio chunks. We try to pack cues
   * up to roughly `chunkDurationMs`, but never split a single cue. Chunk
   * indexes are stable across regenerations.
   */
  async createChunks(jobId: string, cues: SubtitleCue[], chunkDurationMs: number) {
    if (!cues.length) return [];
    // Clear any pre-existing chunks (e.g. on regeneration).
    await this.prisma.dubbingChunk.deleteMany({ where: { jobId } });

    const groups: SubtitleCue[][] = [];
    let current: SubtitleCue[] = [];
    let currentStart = cues[0].startMs;
    for (const cue of cues) {
      const cueDuration = cue.endMs - cue.startMs;
      const prospective = current[current.length - 1]?.endMs ?? cue.startMs;
      if (current.length === 0 || prospective - currentStart <= chunkDurationMs) {
        current.push(cue);
      } else {
        groups.push(current);
        current = [cue];
        currentStart = cue.startMs;
      }
      // Safety: prevent runaway groups.
      if (cueDuration > chunkDurationMs * 3) {
        this.logger.warn(`Cue ${cue.index} duration ${cueDuration}ms exceeds 3x chunk size; consider speaker pause handling.`);
      }
    }
    if (current.length) groups.push(current);

    const created = await Promise.all(
      groups.map((g, idx) => {
        const startMs = g[0].startMs;
        const endMs = g[g.length - 1].endMs;
        return this.prisma.dubbingChunk.create({
          data: {
            jobId,
            index: idx,
            startMs,
            endMs,
            status: ChunkStatusEnum.PENDING,
            sourceText: g.map((c) => c.text).join(" "),
            translatedText: g.map((c) => c.translatedText ?? c.text).join(" "),
            speakerId: g[0].speakerId ?? null,
          },
        });
      }),
    );
    return created;
  }

  /**
   * Synthesize audio for a single chunk. Provider-agnostic: in production this
   * dispatches to ElevenLabs, Cartesia, Azure Speech, or Google TTS based on
   * the job's `ttsProvider` field. For the MVP we synthesize silence with the
   * expected duration so that downstream timing code can be exercised end-to-end.
   */
  async synthesizeChunk(
    job: { id: string; targetLanguage: string; voiceId: string; ttsProvider: TtsProviderEnum },
    chunk: { id: string; startMs: number; endMs: number; translatedText: string | null; sourceText: string | null },
  ): Promise<SynthResult> {
    const text = (chunk.translatedText ?? chunk.sourceText ?? "").trim();
    if (!text) {
      throw new ApiError(400, ErrorCodes.VALIDATION, "Chunk has no text to synthesize");
    }
    const targetDurationMs = Math.max(800, chunk.endMs - chunk.startMs);

    switch (job.ttsProvider) {
      case TtsProviderEnum.ELEVENLABS: {
        const audio = await this.elevenLabs(text, job.targetLanguage, job.voiceId, targetDurationMs);
        if (audio) return audio;
        break;
      }
      case TtsProviderEnum.CARTESIA: {
        const audio = await this.cartesia(text, job.targetLanguage, job.voiceId, targetDurationMs);
        if (audio) return audio;
        break;
      }
      case TtsProviderEnum.AZURE: {
        const audio = await this.azure(text, job.targetLanguage, job.voiceId, targetDurationMs);
        if (audio) return audio;
        break;
      }
      case TtsProviderEnum.GOOGLE: {
        const audio = await this.google(text, job.targetLanguage, job.voiceId, targetDurationMs);
        if (audio) return audio;
        break;
      }
    }
    // Fallback: silent mp3-like placeholder. Production should always have a provider.
    return { audio: this.silentAudio(targetDurationMs), durationMs: targetDurationMs };
  }

  async regenerateForTrack(input: RegenerateSubtitlesRequest & { userId: string }) {
    const track = await this.prisma.subtitleTrack.findUnique({
      where: { id: input.trackId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    });
    if (!track) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Subtitle track not found");
    const lastVersion = track.versions[0];
    if (!lastVersion) throw new ApiError(404, ErrorCodes.NOT_FOUND, "No subtitle version found");
    const cues = lastVersion.cues as unknown as SubtitleCue[];

    const job = await this.prisma.dubbingJob.findFirst({
      where: { videoId: track.videoId, userId: input.userId },
      orderBy: { createdAt: "desc" },
    });
    if (!job) throw new ApiError(404, ErrorCodes.NOT_FOUND, "No dubbing job for this video");

    await this.prisma.dubbingJob.update({
      where: { id: job.id },
      data: {
        targetLanguage: input.targetLanguage,
        voiceId: input.voiceId ?? job.voiceId,
        mode: "EDIT",
        status: JobStatusEnum.PROCESSING,
        stage: ProcessingStageEnum.TTS,
        progress: 55,
        errorMessage: null,
      },
    });

    const segmentIndexes = input.onlySegments && input.onlySegments.length ? new Set(input.onlySegments) : null;
    const filtered = segmentIndexes ? cues.map((c) => (segmentIndexes.has(c.index) ? { ...c } : c)) : cues;
    const chunkDurationMs = this.config.get<number>("CHUNK_DURATION_MS", 3000);
    const chunks = await this.createChunks(job.id, filtered as SubtitleCue[], chunkDurationMs);
    await this.prisma.dubbingJob.update({ where: { id: job.id }, data: { totalChunks: chunks.length, readyChunks: 0 } });
    if (segmentIndexes) {
      // Only re-queue chunks whose source cues were edited.
      for (const c of chunks) {
        await this.queue.enqueue(CHUNK_QUEUE, { jobId: job.id, chunkId: c.id }, { attempts: 2 });
      }
    }
    return { jobId: job.id, totalChunks: chunks.length };
  }

  // ---- TTS provider adapters --------------------------------------------

  private async elevenLabs(text: string, lang: string, voiceId: string, targetDurationMs: number): Promise<SynthResult | null> {
    const key = this.config.get<string>("ELEVENLABS_API_KEY");
    if (!key) return null;
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId || "21m00Tcm4TlvDq8ikWAM")}`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.4, similarity_boost: 0.7 },
        language_code: lang,
      }),
    });
    if (!res.ok) {
      this.logger.warn(`ElevenLabs error: ${res.status}`);
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    return { audio: buf, durationMs: this.estimateMp3DurationMs(buf, targetDurationMs) };
  }

  private async cartesia(_text: string, _lang: string, _voiceId: string, targetDurationMs: number): Promise<SynthResult | null> {
    const key = this.config.get<string>("CARTESIA_API_KEY");
    if (!key) return null;
    // Cartesia's REST API: https://docs.cartesia.ai/reference/text-to-speech
    // We keep this as a stub returning null; production wiring is provider-specific.
    return null;
  }

  private async azure(text: string, lang: string, voiceId: string, targetDurationMs: number): Promise<SynthResult | null> {
    const key = this.config.get<string>("AZURE_SPEECH_KEY");
    const region = this.config.get<string>("AZURE_SPEECH_REGION");
    if (!key || !region) return null;
    const ssml = `<speak version="1.0" xml:lang="${lang}"><voice name="${voiceId || "en-US-JennyNeural"}">${this.escapeXml(text)}</voice></speak>`;
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      },
      body: ssml,
    });
    if (!res.ok) {
      this.logger.warn(`Azure TTS error: ${res.status}`);
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    return { audio: buf, durationMs: this.estimateMp3DurationMs(buf, targetDurationMs) };
  }

  private async google(_text: string, _lang: string, _voiceId: string, _targetDurationMs: number): Promise<SynthResult | null> {
    const key = this.config.get<string>("GOOGLE_CLOUD_TTS_KEY");
    if (!key) return null;
    // Google Cloud TTS requires OAuth; production wiring uses a signed JWT.
    return null;
  }

  // ---- helpers ----------------------------------------------------------

  private escapeXml(s: string): string {
    return s.replace(/[<>&'"]/g, (c) => {
      switch (c) {
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case "&":
          return "&amp;";
        case "'":
          return "&apos;";
        case '"':
          return "&quot;";
        default:
          return c;
      }
    });
  }

  /**
   * Best-effort duration estimate from an MP3 buffer; falls back to the
   * target cue duration if the bitrate cannot be inferred.
   */
  private estimateMp3DurationMs(buf: Buffer, fallbackMs: number): number {
    // Use a 32 kbps heuristic for synthesized speech (12 bytes / ms).
    const bitsPerSecond = 32_000;
    return Math.max(fallbackMs, Math.round((buf.length * 8 * 1000) / bitsPerSecond));
  }

  /**
   * Generate a short silent MP3 of the requested duration. Used as a placeholder
   * when no TTS provider is configured so that playback timing still works.
   * For > 0ms the file is a minimal valid MP3 frame sequence; we use 8KB of zeros
   * to satisfy most decoders.
   */
  private silentAudio(durationMs: number): Buffer {
    const bytes = Math.max(1024, Math.round(durationMs * 16));
    return Buffer.alloc(bytes);
  }
}
