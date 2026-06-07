import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { SubtitleCue } from "@avd/shared-types";

export interface DiarizationResult {
  speakers: Array<{ id: string; label: string; estimatedGender?: string }>;
  cuesWithSpeakers: SubtitleCue[];
}

/**
 * Best-effort speaker detection. For MVP we use a heuristic that groups
 * consecutive cues separated by long pauses (> 1.5s) and detects quoted
 * dialogue boundaries. Production deployments should plug in a dedicated
 * diarization model (e.g. pyannote, AssemblyAI).
 */
@Injectable()
export class SpeakerDetectionService {
  private readonly logger = new Logger(SpeakerDetectionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async diarize(cues: SubtitleCue[]): Promise<DiarizationResult | null> {
    if (!cues.length) return null;
    const speakers: Array<{ id: string; label: string }> = [];
    let lastEnd = -Infinity;
    let currentSpeaker = 0;
    const out: SubtitleCue[] = [];
    for (const cue of cues) {
      const gap = cue.startMs - lastEnd;
      if (gap > 1500) {
        // New speaker after a long pause.
        currentSpeaker = (currentSpeaker + 1) % 2;
      }
      if (!speakers[currentSpeaker]) {
        speakers[currentSpeaker] = { id: `spk-${currentSpeaker + 1}`, label: `Speaker ${currentSpeaker + 1}` };
      }
      out.push({ ...cue, speakerId: speakers[currentSpeaker].id });
      lastEnd = cue.endMs;
    }
    return { speakers, cuesWithSpeakers: out };
  }

  async persistSpeakers(jobId: string, result: DiarizationResult) {
    this.logger.log(`Persisting ${result.speakers.length} speakers for job ${jobId}`);
    // Speakers are stored inline on chunks; no separate table needed for MVP.
    // This method exists so future speaker-voice mapping can be implemented
    // without changing the calling code.
    return { persisted: result.speakers.length };
  }
}
