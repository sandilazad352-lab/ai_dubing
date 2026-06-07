import { JobStatus, ProcessingStage, VideoPlatform, PipelineMode } from "../enums/platform.enum.js";

export interface SubmitVideoRequest {
  url: string;
  platform: VideoPlatform;
  targetLanguage: string;
  sourceLanguage?: string;
  voiceId?: string;
  mode?: PipelineMode;
}

export interface VideoSummary {
  id: string;
  platform: VideoPlatform;
  externalId: string;
  title: string;
  thumbnailUrl: string | null;
  durationSec: number | null;
  sourceLanguage: string | null;
  createdAt: string;
}

export interface VideoStatus {
  id: string;
  jobId: string | null;
  status: JobStatus;
  stage: ProcessingStage;
  progress: number; // 0-100
  chunksReady: number;
  chunksTotal: number;
  errorMessage: string | null;
  updatedAt: string;
}

export interface PlaybackControlRequest {
  positionMs: number;
  playing: boolean;
  rate: number;
}

export interface ProcessVideoRequest {
  forceAsr?: boolean;
  voiceId?: string;
  targetLanguage?: string;
}
