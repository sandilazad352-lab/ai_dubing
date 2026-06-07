// Centralized configuration. Reads from chrome.storage.local at runtime; falls
// back to defaults so the extension works for first-time users.
export interface ExtensionSettings {
  apiBaseUrl: string;
  accessToken: string | null;
  refreshToken: string | null;
  targetLanguage: string;
  sourceLanguage: string;
  voiceId: string | null;
  preferredTtsProvider: string;
  preferredTranslationProvider: string;
  preserveBackgroundAudio: boolean;
  playbackRate: number;
  enabled: boolean;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  apiBaseUrl: "http://localhost:4000/api/v1",
  accessToken: null,
  refreshToken: null,
  targetLanguage: "en",
  sourceLanguage: "auto",
  voiceId: null,
  preferredTtsProvider: "elevenlabs",
  preferredTranslationProvider: "openai",
  preserveBackgroundAudio: true,
  playbackRate: 1.0,
  enabled: true,
};

const STORAGE_KEY = "avd.settings.v1";

export async function loadSettings(): Promise<ExtensionSettings> {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY], (items) => {
      resolve({ ...DEFAULT_SETTINGS, ...(items?.[STORAGE_KEY] ?? {}) });
    });
  });
}

export async function saveSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
  const current = await loadSettings();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

export function onSettingsChange(handler: (next: ExtensionSettings) => void) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[STORAGE_KEY]) {
      handler({ ...DEFAULT_SETTINGS, ...(changes[STORAGE_KEY].newValue ?? {}) });
    }
  });
}
