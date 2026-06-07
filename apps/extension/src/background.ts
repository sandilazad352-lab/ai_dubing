// Background service worker: routes messages between content scripts, popup,
// and the backend API. Persists per-tab session state and proxies auth.

import { api } from "./api";
import { loadSettings, saveSettings } from "./config";
import { EXTENSION_MESSAGE_TYPE, type ExtensionMessage } from "@avd/shared-types";

interface TabSession {
  videoId: string;
  platform: string;
  jobId: string | null;
  url: string;
  dubbingEnabled: boolean;
  lastState: { currentTimeMs: number; playing: boolean; rate: number } | null;
}

const tabSessions = new Map<number, TabSession>();

chrome.runtime.onInstalled.addListener(async () => {
  await api.init();
  console.log("[AVD] extension installed");
});

chrome.runtime.onStartup.addListener(async () => {
  await api.init();
});

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  if (!raw || (raw as { type?: string }).type !== EXTENSION_MESSAGE_TYPE) {
    return false;
  }
  const msg = raw as ExtensionMessage & { tabId?: number };
  handleMessage(msg, sender)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((err) => sendResponse({ ok: false, error: (err as Error).message }));
  return true; // async response
});

async function handleMessage(msg: ExtensionMessage, sender: chrome.runtime.MessageSender) {
  const tabId = sender.tab?.id;
  if (!tabId) throw new Error("Missing tab id");
  await api.init();

  switch (msg.kind) {
    case "video_detected": {
      const v = msg.payload as VideoDetectedPayload;
      tabSessions.set(tabId, {
        videoId: v.videoId,
        platform: v.platform,
        jobId: null,
        url: v.url,
        dubbingEnabled: false,
        lastState: { currentTimeMs: v.currentTimeSec * 1000, playing: false, rate: 1 },
      });
      return { acknowledged: true };
    }
    case "playback_state": {
      const s = msg.payload as PlaybackStatePayload;
      const session = tabSessions.get(tabId);
      if (!session) return { acknowledged: false };
      session.lastState = { currentTimeMs: s.currentTimeMs, playing: s.playing, rate: s.rate };
      if (session.dubbingEnabled) {
        // fire-and-forget; backend uses this for analytics
        api.playbackEvent(session.videoId, { positionMs: s.currentTimeMs, playing: s.playing, rate: s.rate }).catch(() => undefined);
      }
      return { acknowledged: true };
    }
    case "request_dubbing": {
      const r = msg.payload as RequestDubbingPayload;
      const session = tabSessions.get(tabId);
      if (!session) throw new Error("No active video session for this tab");
      const result = await api.submitVideo({
        url: session.url,
        platform: session.platform,
        targetLanguage: r.targetLanguage,
        voiceId: r.voiceId,
      });
      session.jobId = result.jobId;
      session.dubbingEnabled = true;
      return result;
    }
    case "request_chunk": {
      const c = msg.payload as RequestChunkPayload;
      const session = tabSessions.get(tabId);
      if (!session) throw new Error("No active video session for this tab");
      return api.getAudioStream(session.videoId);
    }
    case "ui_event": {
      // No-op for now; hook for analytics.
      return { acknowledged: true };
    }
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  tabSessions.delete(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) {
    // New navigation in the same tab: drop the dubbing session.
    tabSessions.delete(tabId);
  }
});
