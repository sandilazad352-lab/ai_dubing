# Architecture

## High-level flow

```
[User] -> [Extension popup / content script]
            -> [Background service worker]
                -> [API Gateway] -> [Auth] [Billing] [Analytics]
                -> [Processing Orchestrator]
                     -> [Subtitle Service] (YouTube timedtext, Bilibili player API)
                     -> [ASR] (optional, when no subtitles)
                     -> [Speaker Detection]
                     -> [Translation Service] (OpenAI / Anthropic / Gemini)
                     -> [Dubbing Service] (ElevenLabs / Cartesia / Azure / Google)
                     -> [Object Storage] (audio chunks)
                -> [Signed URL stream] -> [Extension audio injector]
```

## Key decisions

- **Event-driven, not RPC.** All pipeline work is dispatched through BullMQ queues. The API accepts the job and returns a jobId; the worker advances the state machine and writes processing events for observability.
- **Timestamp-based chunks, not full audio.** Each chunk is a small (~3s) MP3 with stable index and millisecond timestamps. Playback remains in the user's hand: the extension chooses which chunk to play based on `video.currentTime`, and can re-anchor mid-chunk if the user seeks.
- **Provider abstraction.** Translation and TTS sit behind interfaces; the orchestrator picks a provider per job (or per workspace) without changing the pipeline.
- **Cache-first storage.** Generated chunks, subtitles, and audio are content-addressed. A second user dubbing the same video into the same language hits the cache.
- **Multi-tenant from day one.** The data model has `users`, `organizations`, `memberships`, and `subscriptions` so we can ship Free / Pro / Business tiers and team workspaces without a migration later.

## Data model summary

See `services/api/prisma/schema.prisma` for the canonical definitions. The most important tables:

- `videos` and `video_sources` — ingested media references.
- `subtitle_tracks` and `subtitle_versions` — versioned subtitle history; users can edit and regenerate.
- `dubbing_jobs` and `dubbing_chunks` — pipeline state and timestamped audio segments.
- `usage_ledger` — per-user quota and billing reconciliation.
- `voice_profiles` and `voice_preferences` — voice catalog and per-user defaults.

## Sync semantics

The extension's audio injector runs in the page world and owns the playback loop:

- It reads `video.currentTime` 10 times per second.
- It finds the active chunk by `startMs <= currentMs < endMs`.
- If the audio for that chunk is missing or has drifted > 80 ms, it realigns.
- If the user pauses the video, the audio pauses.
- If the user seeks, the injector waits for the new chunk, mutes the original audio for the chunk duration, then unmutes.

This keeps the dubbing experience sync-stable across all user actions defined in the product requirements (play, pause, seek, scrub, forward, rewind, rate changes from 0.5x to 2x).
