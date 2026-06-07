import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { StorageService } from "../../storage/storage.service";

export interface CreateSourceInput {
  videoId: string;
  kind: "audio" | "subtitle" | "thumbnail";
  url?: string;
  storageKey?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class VideoSourcesService {
  private readonly logger = new Logger(VideoSourcesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async create(input: CreateSourceInput) {
    return this.prisma.videoSource.create({
      data: {
        videoId: input.videoId,
        kind: input.kind,
        url: input.url,
        storageKey: input.storageKey,
        metadata: input.metadata,
      },
    });
  }

  async listForVideo(videoId: string) {
    return this.prisma.videoSource.findMany({ where: { videoId } });
  }

  async presignedUpload(videoId: string, contentType: string) {
    const post = await this.storage.presignedPost(`videos/${videoId}/uploads`, contentType);
    await this.create({ videoId, kind: "audio", storageKey: post.key, metadata: { pending: true, contentType } });
    return post;
  }
}
