import { Body, Controller, Get, Param, Post, Query, Req, Res, UseGuards } from "@nestjs/common";
import { Request, Response } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../../common/decorators/current-user.decorator";
import { DubbingService } from "./dubbing.service";
import { PrismaService } from "../../prisma/prisma.service";
import { StorageService } from "../../storage/storage.service";
import { ApiError, ErrorCodes, JobStatusEnum } from "@avd/shared-types";

@Controller()
@UseGuards(JwtAuthGuard)
export class DubbingController {
  constructor(
    private readonly dubbing: DubbingService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Get("videos/:videoId/chunks")
  async listChunks(@CurrentUser() user: AuthenticatedUser, @Param("videoId") videoId: string) {
    await this.assertOwnership(videoId, user.id);
    const job = await this.latestJob(videoId, user.id);
    return this.prisma.dubbingChunk.findMany({ where: { jobId: job.id }, orderBy: { index: "asc" } });
  }

  @Post("videos/:videoId/chunks/rebuild")
  async rebuild(@CurrentUser() user: AuthenticatedUser, @Param("videoId") videoId: string, @Body() body: { segmentIndexes: number[] }) {
    await this.assertOwnership(videoId, user.id);
    const job = await this.latestJob(videoId, user.id);
    return this.dubbing.regenerateForTrack({ trackId: job.id, targetLanguage: job.targetLanguage, voiceId: job.voiceId, onlySegments: body.segmentIndexes, userId: user.id });
  }

  @Get("videos/:videoId/audio-stream")
  async stream(
    @CurrentUser() user: AuthenticatedUser,
    @Param("videoId") videoId: string,
    @Query("jobId") jobId: string | undefined,
    @Query("chunk") chunk: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.assertOwnership(videoId, user.id);
    const job = jobId
      ? await this.prisma.dubbingJob.findFirst({ where: { id: jobId, video: { userId: user.id } } })
      : await this.latestJob(videoId, user.id);
    if (!job) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Job not found");
    if (job.status !== JobStatusEnum.READY && job.status !== JobStatusEnum.STREAMING && job.status !== JobStatusEnum.COMPLETED) {
      throw new ApiError(409, ErrorCodes.CONFLICT, "Job is not ready to stream yet");
    }
    if (chunk !== undefined) {
      const idx = Number(chunk);
      const c = await this.prisma.dubbingChunk.findFirst({ where: { jobId: job.id, index: idx } });
      if (!c || !c.storageKey) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Chunk not ready");
      const url = await this.storage.signedGetUrl(c.storageKey, 3600);
      res.json({ chunk: c, url });
      return;
    }
    // Default: return ordered list of ready chunk URLs.
    const chunks = await this.prisma.dubbingChunk.findMany({
      where: { jobId: job.id, status: { in: ["READY", "CACHED"] } },
      orderBy: { index: "asc" },
    });
    const signed = await Promise.all(
      chunks.map(async (c) => ({
        index: c.index,
        startMs: c.startMs,
        endMs: c.endMs,
        durationMs: c.durationMs,
        url: c.storageKey ? await this.storage.signedGetUrl(c.storageKey, 3600) : null,
      })),
    );
    res.json({ jobId: job.id, totalChunks: job.totalChunks, readyChunks: job.readyChunks, chunks: signed });
  }

  private async latestJob(videoId: string, userId: string) {
    const job = await this.prisma.dubbingJob.findFirst({
      where: { videoId, userId },
      orderBy: { createdAt: "desc" },
    });
    if (!job) throw new ApiError(404, ErrorCodes.NOT_FOUND, "No dubbing job for this video");
    return job;
  }

  private async assertOwnership(videoId: string, userId: string) {
    const v = await this.prisma.video.findFirst({ where: { id: videoId, userId } });
    if (!v) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Video not found");
  }
}
