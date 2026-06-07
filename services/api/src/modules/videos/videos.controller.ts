import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../../common/decorators/current-user.decorator";
import { VideosService } from "./videos.service";
import { VideoSourcesService } from "./video-sources.service";
import { ProcessVideoRequest, SubmitVideoRequest } from "@avd/shared-types";

@Controller("videos")
@UseGuards(JwtAuthGuard)
export class VideosController {
  constructor(
    private readonly videos: VideosService,
    private readonly sources: VideoSourcesService,
  ) {}

  @Post("submit")
  submit(@CurrentUser() user: AuthenticatedUser, @Body() body: SubmitVideoRequest) {
    return this.videos.submit(user.id, body);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query("limit") limit?: string) {
    return this.videos.listForUser(user.id, limit ? Math.min(Number(limit), 200) : 50);
  }

  @Get(":id")
  getOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.videos.getById(id, user.id);
  }

  @Get(":id/status")
  getStatus(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.videos.getStatus(id, user.id);
  }

  @Post(":id/process")
  process(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: ProcessVideoRequest) {
    return this.videos.reprocess(id, user.id, body);
  }

  @Post(":id/seek")
  seek(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: { positionMs: number; rate?: number; playing?: boolean }) {
    return this.videos.updatePlayback(id, user.id, body.positionMs, body.playing ?? true, body.rate ?? 1);
  }

  @Post(":id/pause")
  pause(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: { positionMs: number }) {
    return this.videos.updatePlayback(id, user.id, body.positionMs, false, 1);
  }

  @Post(":id/resume")
  resume(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: { positionMs: number }) {
    return this.videos.updatePlayback(id, user.id, body.positionMs, true, 1);
  }

  @Post(":id/sources/upload")
  async requestUpload(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: { contentType: string }) {
    await this.videos.getById(id, user.id); // ownership check
    return this.sources.presignedUpload(id, body.contentType);
  }
}
