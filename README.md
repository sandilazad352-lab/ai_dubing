# AI Video Dubbing

Real-time AI dubbing for online videos. Watch YouTube and Bilibili in your preferred language with timing that stays in sync through play, pause, and seek.

This repository is the implementation of the [AI Video Dubbing Master Plan](./AI_Video_Dubbing_Master_Plan.md).

## Repository Layout

```
apps/
  web/            # React + Vite dashboard
  extension/      # Chrome MV3 extension
  admin/          # Internal admin app (placeholder)
services/
  api/            # NestJS gateway: auth, billing, processing, dubbing
packages/
  shared-types/   # Cross-package DTOs, enums, events
  config/         # Zod-validated env loader
  logger/         # Pino-based structured logger
  database/       # Prisma schema, migrations, seed
infra/
  docker/         # docker-compose for local Postgres/Redis/MinIO
  terraform/      # AWS production infrastructure
```

## Quick Start (Local Development)

Prerequisites: Node 20+, pnpm 9+, Docker.

```bash
pnpm install
cp .env.example .env
pnpm infra:up                 # starts postgres, redis, minio
pnpm --filter @avd/database run migrate
pnpm --filter @avd/database run seed
pnpm dev                      # starts api + web
```

The API will be available at `http://localhost:4000/api/v1` and the web dashboard at `http://localhost:3000`.

### Chrome Extension

```bash
pnpm --filter @avd/extension run build
# Load apps/extension/dist as an unpacked extension
```

## Architecture

The processing pipeline runs in five steps:

1. **Subtitle detection** — for YouTube and Bilibili, the orchestrator first attempts to fetch the public timedtext track. (See `services/api/src/modules/subtitles/subtitles.service.ts`.)
2. **Translation** — cues are batched (30 at a time) and translated via OpenAI, Anthropic, or Gemini through a provider abstraction. (`services/api/src/modules/translation/translation.service.ts`.)
3. **Speaker detection** — best-effort diarization assigns a speaker id per cue. (`services/api/src/modules/speaker-detection/`.)
4. **Chunking** — translated cues are packed into ~3s timestamped chunks. Chunks are stable, idempotent, and stored in PostgreSQL with audio paths in S3-compatible object storage.
5. **TTS** — each chunk is rendered in parallel via ElevenLabs / Cartesia / Azure Speech / Google TTS and uploaded to storage. The extension receives signed URLs and mixes the audio into playback.

Jobs are dispatched through BullMQ with retries, dead-letter queues, and a separate chunk queue for high-throughput synthesis.

## Subscription Tiers

| Tier | Daily quota | Premium voices | Speaker detection | Background audio | Team seats |
| --- | --- | --- | --- | --- | --- |
| Free | 5 min | ❌ | ❌ | ❌ | — |
| Pro | Unlimited | ✅ | ✅ | ✅ | — |
| Business | Unlimited | ✅ | ✅ | ✅ | 10 |

Billing is wired through Stripe Checkout and the customer portal. Plans live in the `subscription_plans` table and are seeded automatically on first run.

## Deployment

The Docker image in the repo root produces a single container that runs the NestJS API and serves the built React dashboard from the same process. Production deployment on AWS is described in `infra/terraform/main.tf`:

- Aurora PostgreSQL in private subnets
- ElastiCache Redis cluster
- S3 buckets for media and static web assets
- CloudFront in front of S3 for the dashboard
- ECS Fargate behind an ALB for the API
- IAM roles, security groups, and WAF-ready listener

The CI pipeline in `.github/workflows/ci.yml` runs lint + typecheck + tests, builds the image, scans for vulnerabilities, deploys to staging, smoke-tests, and gates production on a manual approval.

## API Reference

A condensed version lives in `docs/api/openapi.yaml` (scaffolded). The canonical types are exported from `@avd/shared-types` and are the source of truth for both the API and the web/extension clients.

## Roadmap

See [AI_Video_Dubbing_Master_Plan.md](./AI_Video_Dubbing_Master_Plan.md) sections 18–20 for the MVP, production, and 1M-user scaling roadmap.
# ai_dubing
