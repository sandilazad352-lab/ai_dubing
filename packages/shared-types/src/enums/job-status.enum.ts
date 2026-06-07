export enum JobStatus {
  PENDING = "pending",
  QUEUED = "queued",
  PROCESSING = "processing",
  AWAITING_CHUNKS = "awaiting_chunks",
  READY = "ready",
  STREAMING = "streaming",
  COMPLETED = "completed",
  FAILED = "failed",
  CANCELLED = "cancelled",
  RATE_LIMITED = "rate_limited",
}

export enum ChunkStatus {
  PENDING = "pending",
  GENERATING = "generating",
  READY = "ready",
  FAILED = "failed",
  CACHED = "cached",
}

export const JobStatusEnum = JobStatus;
export const ChunkStatusEnum = ChunkStatus;
