import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../../common/decorators/current-user.decorator";
import { SubtitlesService } from "./subtitles.service";
import { ProcessingService } from "../processing/processing.service";
import { DubbingService } from "../dubbing/dubbing.service";
import { EditSubtitlesRequest, RegenerateSubtitlesRequest, VersionSubtitlesRequest, ApiError, ErrorCodes } from "@avd/shared-types";
import { PrismaService } from "../../prisma/prisma.service";

@Controller("videos/:videoId/subtitles")
@UseGuards(JwtAuthGuard)
export class SubtitlesController {
  constructor(
    private readonly subtitles: SubtitlesService,
    private readonly prisma: PrismaService,
    private readonly processing: ProcessingService,
    private readonly dubbing: DubbingService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser, @Param("videoId") videoId: string) {
    await this.assertOwnership(videoId, user.id);
    const tracks = await this.subtitles.listTracksForVideo(videoId);
    return tracks;
  }

  @Post("edit")
  async edit(@CurrentUser() user: AuthenticatedUser, @Param("videoId") videoId: string, @Body() body: EditSubtitlesRequest) {
    await this.assertOwnership(videoId, user.id);
    const track = await this.prisma.subtitleTrack.findFirst({ where: { id: body.trackId, videoId } });
    if (!track) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Subtitle track not found");
    const version = await this.subtitles.persistVersion(body.trackId, body.cues, { isUserEdited: true, createdById: user.id, label: "user-edit" });
    return version;
  }

  @Post("version")
  async version(@CurrentUser() user: AuthenticatedUser, @Param("videoId") videoId: string, @Body() body: VersionSubtitlesRequest) {
    await this.assertOwnership(videoId, user.id);
    const track = await this.prisma.subtitleTrack.findFirst({ where: { id: body.trackId, videoId } });
    if (!track) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Subtitle track not found");
    const current = await this.subtitles.getCurrentVersion(body.trackId);
    if (!current) throw new ApiError(404, ErrorCodes.NOT_FOUND, "No current version to snapshot");
    return this.subtitles.persistVersion(body.trackId, current.cues as never, { isUserEdited: true, createdById: user.id, label: body.label ?? `snapshot` });
  }

  @Post("regenerate")
  async regenerate(@CurrentUser() user: AuthenticatedUser, @Param("videoId") videoId: string, @Body() body: RegenerateSubtitlesRequest) {
    await this.assertOwnership(videoId, user.id);
    const track = await this.prisma.subtitleTrack.findFirst({ where: { id: body.trackId, videoId } });
    if (!track) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Subtitle track not found");
    // Trigger partial regeneration via the dubbing service.
    return this.dubbing.regenerateForTrack({ ...body, userId: user.id });
  }

  private async assertOwnership(videoId: string, userId: string) {
    const v = await this.prisma.video.findFirst({ where: { id: videoId, userId } });
    if (!v) throw new ApiError(404, ErrorCodes.NOT_FOUND, "Video not found");
  }
}
