import { ChunkStatus, JobStatus } from "../enums/job-status.enum.js";

export interface DubbingChunk {
  id: string;
  jobId: string;
  index: number;
  startMs: number;
  endMs: number;
  status: ChunkStatus;
  audioUrl: string | null;
  durationMs: number;
  speakerId: string | null;
}

export interface DubbingJob {
  id: string;
  videoId: string;
  targetLanguage: string;
  status: JobStatus;
  mode: string;
  voiceId: string;
  totalChunks: number;
  readyChunks: number;
  createdAt: string;
  updatedAt: string;
}

export interface AudioStreamRequest {
  jobId: string;
  startMs: number;
  endMs: number;
}

export interface RebuildChunksRequest {
  jobId: string;
  segmentIndexes: number[];
}
