import { TtsProvider, VoiceGender, VoiceStyle } from "../enums/provider.enum.js";

export interface VoiceProfile {
  id: string;
  name: string;
  provider: TtsProvider;
  language: string;
  gender: VoiceGender;
  style: VoiceStyle;
  accent: string | null;
  sampleUrl: string | null;
  premium: boolean;
}

export interface VoicePreferences {
  id: string;
  voiceId: string;
  language: string;
  rate: number;
  pitch: number;
}
