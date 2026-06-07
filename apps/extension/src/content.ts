// Content script: detects supported video players, captures playback state,
// and routes messages to the background worker. Also injects the page-world
// audio injection script (audio-injector.js) for direct media element control.

import { EXTENSION_MESSAGE_TYPE, type ExtensionMessage, type VideoDetectedPayload, type PlaybackStatePayload, type RequestDubbingPayload } from "@avd/shared-types";

const PLATFORM_PATTERNS: Array<{ match: RegExp; platform: string }> = [
  { match: /youtube\.com|youtu\.be/i, platform: "youtube" },
  { match: /bilibili\.com|b23\.tv/i, platform: "bilibili" },
];

const POLL_INTERVAL_MS = 250;
let currentVideo: HTMLVideoElement | null = null;
let lastReport: PlaybackStatePayload | null = null;

function detectPlatform(): string | null {
  const href = window.location.href;
  for (const p of PLATFORM_PATTERNS) {
    if (p.match.test(href)) return p.platform;
  }
  return null;
}

function extractVideoId(platform: string, href: string): string | null {
  try {
    const url = new URL(href);
    if (platform === "youtube") {
      if (url.hostname.includes("youtu.be")) return url.pathname.replace(/^\//, "") || null;
      const v = url.searchParams.get("v");
      if (v) return v;
      const m = url.pathname.match(/\/(shorts|embed)\/([^/?#]+)/);
      return m ? m[2] : null;
    }
    if (platform === "bilibili") {
      const m = url.pathname.match(/\/video\/(BV[a-zA-Z0-9]+)/);
      return m ? m[1] : url.searchParams.get("bvid");
    }
    return null;
  } catch {
    return null;
  }
}

function postMessage<T extends ExtensionMessage>(msg: T) {
  try {
    chrome.runtime.sendMessage({ type: EXTENSION_MESSAGE_TYPE, ...msg });
  } catch (err) {
    console.warn("[AVD] postMessage failed", err);
  }
}

function findVideoElement(): HTMLVideoElement | null {
  return document.querySelector("video");
}

function reportVideoDetected(video: HTMLVideoElement) {
  const platform = detectPlatform();
  if (!platform) return;
  const videoId = extractVideoId(platform, window.location.href);
  if (!videoId) return;
  const payload: VideoDetectedPayload = {
    platform,
    videoId,
    title: document.title,
    durationSec: video.duration || 0,
    currentTimeSec: video.currentTime || 0,
    hasNativeSubtitles: !!document.querySelector("track"),
    url: window.location.href,
  };
  postMessage({ kind: "video_detected", payload });
}

function reportPlaybackState() {
  if (!currentVideo) return;
  const payload: PlaybackStatePayload = {
    videoId: extractVideoId(detectPlatform() ?? "", window.location.href) ?? "",
    currentTimeMs: Math.round(currentVideo.currentTime * 1000),
    playing: !currentVideo.paused,
    rate: currentVideo.playbackRate,
    buffered: currentVideo.buffered.length > 0 ? currentVideo.buffered.end(currentVideo.buffered.length - 1) : 0,
  };
  if (
    lastReport &&
    lastReport.currentTimeMs === payload.currentTimeMs &&
    lastReport.playing === payload.playing &&
    lastReport.rate === payload.rate
  ) {
    return;
  }
  lastReport = payload;
  postMessage({ kind: "playback_state", payload });
}

function startObserving() {
  const video = findVideoElement();
  if (!video || video === currentVideo) return;
  currentVideo = video;
  reportVideoDetected(video);

  video.addEventListener("play", reportPlaybackState);
  video.addEventListener("pause", reportPlaybackState);
  video.addEventListener("seeked", reportPlaybackState);
  video.addEventListener("ratechange", reportPlaybackState);
  video.addEventListener("loadedmetadata", reportPlaybackState);

  // Inject page-world audio injector
  try {
    const s = document.createElement("script");
    s.src = chrome.runtime.getURL("audio-injector.js");
    s.dataset.avd = "true";
    s.onload = () => s.remove();
    (document.head || document.documentElement).appendChild(s);
  } catch (err) {
    console.warn("[AVD] failed to inject audio script", err);
  }
}

function loop() {
  startObserving();
  if (currentVideo) reportPlaybackState();
  setTimeout(loop, POLL_INTERVAL_MS);
}

// Listen for popup -> content script dubbing requests
chrome.runtime.onMessage.addListener((raw: unknown, _sender, sendResponse) => {
  if (!raw || (raw as { type?: string }).type !== EXTENSION_MESSAGE_TYPE) return false;
  const msg = raw as ExtensionMessage;
  if (msg.kind === "request_dubbing") {
    const r = msg.payload as RequestDubbingPayload;
    if (currentVideo) {
      postMessage({ kind: "request_dubbing", payload: r });
    }
    sendResponse({ ok: true });
    return true;
  }
  return false;
});

loop();
