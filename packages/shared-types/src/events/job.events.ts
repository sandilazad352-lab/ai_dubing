import { JobStatus, ProcessingStage } from "../enums/platform.enum.js";

export interface JobStartedEvent {
  jobId: string;
  videoId: string;
  userId: string;
  targetLanguage: string;
  mode: string;
  timestamp: string;
}

export interface JobProgressEvent {
  jobId: string;
  stage: ProcessingStage;
  progress: number;
  chunksReady: number;
  chunksTotal: number;
  timestamp: string;
}

export interface ChunkReadyEvent {
  jobId: string;
  chunkId: string;
  index: number;
  startMs: number;
  endMs: number;
  audioUrl: string;
  durationMs: number;
  timestamp: string;
}

export interface JobCompletedEvent {
  jobId: string;
  videoId: string;
  status: JobStatus;
  totalDurationMs: number;
  timestamp: string;
}

export interface JobFailedEvent {
  jobId: string;
  videoId: string;
  stage: ProcessingStage;
  reason: string;
  retryable: boolean;
  timestamp: string;
}

export const JOB_QUEUE = "dubbing-jobs";
export const CHUNK_QUEUE = "tts-chunks";
export const TRANSLATION_QUEUE = "translation";
export const ASR_QUEUE = "asr";
