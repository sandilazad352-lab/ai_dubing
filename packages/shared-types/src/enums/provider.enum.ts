export enum TranslationProvider {
  OPENAI = "openai",
  ANTHROPIC = "anthropic",
  GEMINI = "gemini",
}

export enum TtsProvider {
  ELEVENLABS = "elevenlabs",
  CARTESIA = "cartesia",
  AZURE = "azure",
  GOOGLE = "google",
}

export enum AsrProvider {
  DEEPGRAM = "deepgram",
  ASSEMBLYAI = "assemblyai",
  WHISPER = "whisper",
}

export enum VoiceGender {
  MALE = "male",
  FEMALE = "female",
  NEUTRAL = "neutral",
}

export enum VoiceStyle {
  STANDARD = "standard",
  NARRATOR = "narrator",
  CONVERSATIONAL = "conversational",
  PROFESSIONAL = "professional",
}

export const TranslationProviderEnum = TranslationProvider;
export const TtsProviderEnum = TtsProvider;
export const AsrProviderEnum = AsrProvider;
export const VoiceGenderEnum = VoiceGender;
export const VoiceStyleEnum = VoiceStyle;
