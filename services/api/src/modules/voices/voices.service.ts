import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { TtsProviderEnum, VoiceGenderEnum, VoiceStyleEnum, VoiceProfile, SUPPORTED_LANGUAGES } from "@avd/shared-types";

const SEED_VOICES: Array<Omit<VoiceProfile, "id" | "sampleUrl">> = [
  { name: "Aria", provider: TtsProviderEnum.ELEVENLABS, language: "en", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "american", premium: false },
  { name: "Atlas", provider: TtsProviderEnum.ELEVENLABS, language: "en", gender: VoiceGenderEnum.MALE, style: VoiceStyleEnum.PROFESSIONAL, accent: "american", premium: false },
  { name: "Nova", provider: TtsProviderEnum.ELEVENLABS, language: "en", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.NARRATOR, accent: "british", premium: true },
  { name: "Riya", provider: TtsProviderEnum.ELEVENLABS, language: "bn", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "south_asian", premium: false },
  { name: "Arjun", provider: TtsProviderEnum.ELEVENLABS, language: "hi", gender: VoiceGenderEnum.MALE, style: VoiceStyleEnum.PROFESSIONAL, accent: "south_asian", premium: false },
  { name: "Mei", provider: TtsProviderEnum.ELEVENLABS, language: "zh", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "mandarin", premium: true },
  { name: "Hana", provider: TtsProviderEnum.ELEVENLABS, language: "ja", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "standard", premium: false },
  { name: "Min-Jun", provider: TtsProviderEnum.ELEVENLABS, language: "ko", gender: VoiceGenderEnum.MALE, style: VoiceStyleEnum.PROFESSIONAL, accent: "standard", premium: false },
  { name: "Léa", provider: TtsProviderEnum.ELEVENLABS, language: "fr", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "standard", premium: false },
  { name: "Hans", provider: TtsProviderEnum.ELEVENLABS, language: "de", gender: VoiceGenderEnum.MALE, style: VoiceStyleEnum.PROFESSIONAL, accent: "standard", premium: false },
  { name: "Carmen", provider: TtsProviderEnum.ELEVENLABS, language: "es", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "castilian", premium: false },
  { name: "Diego", provider: TtsProviderEnum.ELEVENLABS, language: "pt", gender: VoiceGenderEnum.MALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "brazilian", premium: false },
  { name: "Sasha", provider: TtsProviderEnum.ELEVENLABS, language: "ru", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "standard", premium: true },
  { name: "Ayşe", provider: TtsProviderEnum.ELEVENLABS, language: "tr", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "standard", premium: false },
  { name: "Putri", provider: TtsProviderEnum.ELEVENLABS, language: "id", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "standard", premium: false },
  { name: "Karim", provider: TtsProviderEnum.ELEVENLABS, language: "ar", gender: VoiceGenderEnum.MALE, style: VoiceStyleEnum.NARRATOR, accent: "standard", premium: true },
  { name: "Ayesha", provider: TtsProviderEnum.ELEVENLABS, language: "ur", gender: VoiceGenderEnum.FEMALE, style: VoiceStyleEnum.CONVERSATIONAL, accent: "south_asian", premium: true },
];

@Injectable()
export class VoicesService implements OnModuleInit {
  private readonly logger = new Logger(VoicesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    const count = await this.prisma.voiceProfile.count();
    if (count > 0) return;
    this.logger.log(`Seeding ${SEED_VOICES.length} default voice profiles`);
    for (const v of SEED_VOICES) {
      await this.prisma.voiceProfile.create({ data: v });
    }
  }

  async list(language?: string, provider?: TtsProviderEnum) {
    return this.prisma.voiceProfile.findMany({
      where: {
        active: true,
        ...(language ? { language } : {}),
        ...(provider ? { provider } : {}),
      },
      orderBy: [{ premium: "asc" }, { name: "asc" }],
    });
  }

  async getById(id: string) {
    return this.prisma.voiceProfile.findUnique({ where: { id } });
  }

  async listLanguages() {
    return SUPPORTED_LANGUAGES.map((l) => ({ code: l.code, name: l.name }));
  }
}
