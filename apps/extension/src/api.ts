import { ExtensionSettings, loadSettings, saveSettings } from "./config";
import type { ExtensionMessage, VideoDetectedPayload, PlaybackStatePayload, RequestDubbingPayload, RequestChunkPayload, UiEventPayload, ANALYTICS_TOPIC } from "@avd/shared-types";

const API_TIMEOUT_MS = 30_000;

export class ApiClient {
  private baseUrl = "http://localhost:4000/api/v1";
  private accessToken: string | null = null;
  private refreshToken: string | null = null;

  async init() {
    const settings = await loadSettings();
    this.baseUrl = settings.apiBaseUrl;
    this.accessToken = settings.accessToken;
    this.refreshToken = settings.refreshToken;
  }

  async updateSettings(patch: Partial<ExtensionSettings>) {
    const next = await saveSettings(patch);
    this.baseUrl = next.apiBaseUrl;
    this.accessToken = next.accessToken;
    this.refreshToken = next.refreshToken;
  }

  isAuthenticated(): boolean {
    return !!this.accessToken;
  }

  async request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
          ...(init.headers ?? {}),
        },
      });
      if (res.status === 401 && this.refreshToken && !retried) {
        const refreshed = await this.refresh();
        if (refreshed) {
          return this.request<T>(path, init, true);
        }
      }
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`API ${res.status}: ${text}`);
      }
      const ct = res.headers.get("content-type") ?? "";
      return (ct.includes("application/json") ? await res.json() : (await res.text())) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  private async refresh(): Promise<boolean> {
    if (!this.refreshToken) return false;
    try {
      const res = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: this.refreshToken }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { tokens: { accessToken: string; refreshToken: string } };
      await this.updateSettings({ accessToken: data.tokens.accessToken, refreshToken: data.tokens.refreshToken });
      return true;
    } catch {
      return false;
    }
  }

  // ---- High-level endpoints used by the extension ----

  submitVideo(payload: { url: string; platform: string; targetLanguage: string; voiceId?: string }) {
    return this.request<{ videoId: string; jobId: string }>("/videos/submit", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  getStatus(videoId: string) {
    return this.request<{ jobId: string | null; status: string; progress: number; chunksReady: number; chunksTotal: number }>(`/videos/${videoId}/status`);
  }

  getChunks(videoId: string) {
    return this.request<Array<{ index: number; startMs: number; endMs: number; status: string; storageKey: string | null }>>(`/videos/${videoId}/chunks`);
  }

  getAudioStream(videoId: string) {
    return this.request<{ jobId: string; totalChunks: number; readyChunks: number; chunks: Array<{ index: number; startMs: number; endMs: number; durationMs: number; url: string | null }> }>(`/videos/${videoId}/audio-stream`);
  }

  playbackEvent(videoId: string, body: { positionMs: number; playing: boolean; rate: number }) {
    return this.request(`/videos/${videoId}/seek`, { method: "POST", body: JSON.stringify(body) });
  }

  listVoices(language?: string) {
    const q = language ? `?language=${encodeURIComponent(language)}` : "";
    return this.request<Array<{ id: string; name: string; language: string; gender: string; premium: boolean }>>(`/voices${q}`);
  }
}

export const api = new ApiClient();

export function isExtensionMessage(value: unknown): value is ExtensionMessage {
  if (!value || typeof value !== "object") return false;
  const v = value as { kind?: unknown };
  return typeof v.kind === "string";
}
