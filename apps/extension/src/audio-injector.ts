// Page-world audio injector. Lives in the main world so it can read and
// control the actual <video> element without crossing the isolated world
// boundary. It receives playback commands via window events dispatched by
// the content script (which uses CustomEvents to cross worlds safely).

interface AudioChunk {
  index: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  url: string;
}

interface DubbingState {
  jobId: string;
  videoId: string;
  chunks: AudioChunk[];
  cursorIndex: number;
  enabled: boolean;
}

let state: DubbingState | null = null;
let activeAudio: HTMLAudioElement | null = null;
let unmuteOriginalAtMs: number | null = null;

function getVideo(): HTMLVideoElement | null {
  return document.querySelector("video");
}

function clearActiveAudio() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = "";
    } catch {
      // ignore
    }
    activeAudio = null;
  }
}

function playChunk(chunk: AudioChunk, atVideoMs: number) {
  const video = getVideo();
  if (!video) return;
  clearActiveAudio();
  const audio = new Audio(chunk.url);
  audio.preload = "auto";
  // Mute original audio while dubbing plays for this chunk.
  video.muted = true;
  unmuteOriginalAtMs = atVideoMs + chunk.durationMs;
  audio.currentTime = Math.max(0, (atVideoMs - chunk.startMs) / 1000);
  audio.playbackRate = video.playbackRate;
  audio.play().catch((err) => console.warn("[AVD] audio play failed", err));
  audio.addEventListener("ended", () => {
    if (unmuteOriginalAtMs !== null && Date.now() >= unmuteOriginalAtMs) {
      video.muted = false;
      unmuteOriginalAtMs = null;
    }
  });
  activeAudio = audio;
}

function findChunkForPosition(positionMs: number): { chunk: AudioChunk; index: number } | null {
  if (!state) return null;
  for (let i = 0; i < state.chunks.length; i++) {
    const c = state.chunks[i];
    if (positionMs >= c.startMs && positionMs < c.endMs) {
      return { chunk: c, index: i };
    }
  }
  return null;
}

function syncWithVideo() {
  if (!state?.enabled) return;
  const video = getVideo();
  if (!video) return;
  if (video.paused) {
    activeAudio?.pause();
    return;
  }
  const posMs = video.currentTime * 1000;
  const found = findChunkForPosition(posMs);
  if (!found) return;
  if (activeAudio && state.cursorIndex === found.index) {
    // Drift correction: if drift > 80ms, realign.
    if (Math.abs(activeAudio.currentTime * 1000 - (posMs - found.chunk.startMs)) > 80) {
      activeAudio.currentTime = Math.max(0, (posMs - found.chunk.startMs) / 1000);
    }
    if (video.paused === false && activeAudio.paused) activeAudio.play().catch(() => undefined);
    if (Math.abs(activeAudio.playbackRate - video.playbackRate) > 0.01) {
      activeAudio.playbackRate = video.playbackRate;
    }
    return;
  }
  state.cursorIndex = found.index;
  playChunk(found.chunk, posMs);
}

window.addEventListener("avd:start-dubbing", (evt) => {
  const e = evt as CustomEvent<DubbingState>;
  state = e.detail;
  state.enabled = true;
  syncWithVideo();
});

window.addEventListener("avd:stop-dubbing", () => {
  state = null;
  clearActiveAudio();
  const video = getVideo();
  if (video) video.muted = false;
});

window.addEventListener("avd:audio-chunks", (evt) => {
  const e = evt as CustomEvent<{ chunks: AudioChunk[] }>;
  if (state) state.chunks = e.detail.chunks;
});

window.addEventListener("avd:sync", () => {
  syncWithVideo();
});

setInterval(syncWithVideo, 100);
