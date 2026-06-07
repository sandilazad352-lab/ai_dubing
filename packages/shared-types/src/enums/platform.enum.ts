export enum VideoPlatform {
  YOUTUBE = "youtube",
  BILIBILI = "bilibili",
  UDEMY = "udemy",
  COURSERA = "coursera",
  VIMEO = "vimeo",
  TWITCH = "twitch",
  NETFLIX = "netflix",
  DISNEY_PLUS = "disney_plus",
  PRIME_VIDEO = "prime_video",
  UNKNOWN = "unknown",
}

export enum PipelineMode {
  FAST = "fast",
  FULL = "full",
  EDIT = "edit",
}

export enum ProcessingStage {
  INGESTION = "ingestion",
  SUBTITLE_DETECTION = "subtitle_detection",
  ASR = "asr",
  TRANSLATION = "translation",
  SPEAKER_DETECTION = "speaker_detection",
  TTS = "tts",
  SYNC = "sync",
  STREAMING = "streaming",
  COMPLETE = "complete",
  FAILED = "failed",
}

// Prisma-compatible aliases (the generated client uses the `*Enum` suffix).
export const VideoPlatformEnum = VideoPlatform;
export const PipelineModeEnum = PipelineMode;
export const ProcessingStageEnum = ProcessingStage;
