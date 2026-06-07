import { SubscriptionTier } from "../enums/subscription-tier.enum.js";

export interface SignupRequest {
  email: string;
  password: string;
  name?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface OAuthLoginRequest {
  provider: "google";
  idToken: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthResponse {
  user: UserSummary;
  tokens: AuthTokens;
}

export interface UserSummary {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  tier: SubscriptionTier;
  createdAt: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface MePreferences {
  defaultSourceLanguage: string;
  defaultTargetLanguage: string;
  defaultVoiceId: string | null;
  preferredTranslationProvider: string | null;
  preferredTtsProvider: string | null;
  playbackRate: number;
  preserveBackgroundAudio: boolean;
}
