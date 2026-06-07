// Messages from extension content script -> background -> API
export type ExtensionMessage =
  | { kind: "video_detected"; payload: VideoDetectedPayload }
  | { kind: "playback_state"; payload: PlaybackStatePayload }
  | { kind: "request_dubbing"; payload: RequestDubbingPayload }
  | { kind: "request_chunk"; payload: RequestChunkPayload }
  | { kind: "ui_event"; payload: UiEventPayload };

export interface VideoDetectedPayload {
  platform: string;
  videoId: string;
  title: string;
  durationSec: number;
  currentTimeSec: number;
  hasNativeSubtitles: boolean;
  url: string;
}

export interface PlaybackStatePayload {
  videoId: string;
  currentTimeMs: number;
  playing: boolean;
  rate: number;
  buffered: number;
}

export interface RequestDubbingPayload {
  videoId: string;
  platform: string;
  targetLanguage: string;
  voiceId?: string;
  startFromMs?: number;
}

export interface RequestChunkPayload {
  jobId: string;
  chunkIndex: number;
}

export interface UiEventPayload {
  event: string;
  properties?: Record<string, unknown>;
}

export const EXTENSION_MESSAGE_TYPE = "AVD_EXTENSION_MESSAGE";
