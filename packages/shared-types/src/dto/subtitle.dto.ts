export interface SubtitleCue {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  speakerId?: string | null;
  translatedText?: string;
}

export interface SubtitleTrack {
  id: string;
  videoId: string;
  language: string;
  source: "native" | "asr" | "uploaded" | "user_edited";
  version: number;
  cues: SubtitleCue[];
  createdAt: string;
}

export interface EditSubtitlesRequest {
  trackId: string;
  cues: SubtitleCue[];
}

export interface VersionSubtitlesRequest {
  trackId: string;
  label?: string;
}

export interface RegenerateSubtitlesRequest {
  trackId: string;
  targetLanguage: string;
  voiceId?: string;
  onlySegments?: number[]; // optional: only regenerate specific cue indexes
}
