import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { ApiError, ErrorCodes, MePreferences } from "@avd/shared-types";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, include: { preferences: true } });
    if (!u) throw new ApiError(404, ErrorCodes.NOT_FOUND, "User not found");
    return u;
  }

  async getPreferences(userId: string): Promise<MePreferences> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { preferences: true } });
    if (!user) throw new NotFoundException();
    const p = user.preferences ?? (await this.prisma.userPreference.create({ data: { userId } }));
    return {
      defaultSourceLanguage: p.defaultSourceLanguage,
      defaultTargetLanguage: p.defaultTargetLanguage,
      defaultVoiceId: p.defaultVoiceId,
      preferredTranslationProvider: p.preferredTranslationProvider,
      preferredTtsProvider: p.preferredTtsProvider,
      playbackRate: p.playbackRate,
      preserveBackgroundAudio: p.preserveBackgroundAudio,
    };
  }

  async updatePreferences(userId: string, patch: Partial<MePreferences>) {
    const data: Record<string, unknown> = {};
    if (patch.defaultSourceLanguage !== undefined) data.defaultSourceLanguage = patch.defaultSourceLanguage;
    if (patch.defaultTargetLanguage !== undefined) data.defaultTargetLanguage = patch.defaultTargetLanguage;
    if (patch.defaultVoiceId !== undefined) data.defaultVoiceId = patch.defaultVoiceId;
    if (patch.preferredTranslationProvider !== undefined)
      data.preferredTranslationProvider = patch.preferredTranslationProvider;
    if (patch.preferredTtsProvider !== undefined) data.preferredTtsProvider = patch.preferredTtsProvider;
    if (patch.playbackRate !== undefined) data.playbackRate = patch.playbackRate;
    if (patch.preserveBackgroundAudio !== undefined) data.preserveBackgroundAudio = patch.preserveBackgroundAudio;
    await this.prisma.userPreference.upsert({
      where: { userId },
      update: data,
      create: { userId, ...(data as object) },
    });
    return this.getPreferences(userId);
  }
}
