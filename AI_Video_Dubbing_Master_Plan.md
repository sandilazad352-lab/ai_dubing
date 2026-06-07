# AI Video Dubbing

Production-ready product plan and architecture for a SaaS browser-extension platform that provides real-time AI video translation and dubbing.

## 1. Product Summary

AI Video Dubbing lets users watch videos in their preferred language with synchronized AI-generated speech. The system works through a browser extension, cloud processing pipeline, and subscription-backed SaaS backend.

Primary goals:
- Translate and dub online video in near real time.
- Preserve synchronization through play, pause, seek, speed changes, and scrubbing.
- Support multiple platforms, voices, and languages.
- Scale securely to consumer and business usage.

## 2. Scope

### Phase 1 Platforms
- YouTube
- Bilibili

### Phase 2 Platforms
- Udemy
- Coursera
- Vimeo
- Twitch

### Phase 3 Platforms
- Netflix
- Disney+
- Prime Video

### Browser Support
- Chrome
- Edge
- Firefox
- Safari

### Mobile Support
- Android
- iOS

## 3. Product Requirements

### Intelligent Dubbing
- Real-time AI dubbing.
- Maintain sync during play, pause, seek, scrub, forward, rewind, and speed changes.
- Support playback rates from 0.5x to 2x.
- Stream low-latency audio chunks.

### Subtitle and Speech Pipeline
If subtitles exist:
- Detect subtitle tracks.
- Download subtitles.
- Translate subtitles.
- Generate dubbed audio.

If subtitles do not exist:
- Extract audio.
- Transcribe speech to text.
- Generate subtitles.
- Translate subtitles.
- Generate dubbed audio.
- Cache derived artifacts.

### Translation Support
Languages:
- English
- Bengali
- Hindi
- Urdu
- Arabic
- Chinese
- Japanese
- Korean
- French
- German
- Spanish
- Portuguese
- Russian
- Turkish
- Indonesian

Providers:
- OpenAI GPT
- Anthropic Claude
- Google Gemini

### Voice Support
Voice types:
- Male
- Female
- Regional accents
- Professional narrator voices

Voice providers:
- ElevenLabs
- Cartesia
- Azure Speech
- Google Cloud TTS

### Speaker Detection
- Speaker diarization.
- Automatic voice assignment.
- Manual reassignment.

### Background Audio Preservation
- Separate speech from background music and effects.
- Translate only speech.
- Mix translated speech back with original background audio.

### Subtitle Editor
- Edit subtitles.
- Save custom subtitle versions.
- Regenerate dubbing from edited subtitles.

### AI Subtitle Summary
- Summary.
- Key takeaways.
- Bullet points.
- Chapter breakdowns.

### Webpage Text to Speech
- Highlight webpage text.
- Right click.
- Listen using an AI voice.

### Universal Dubbing
- Support videos with subtitles.
- Support videos without subtitles.
- For unsupported videos, upload audio, process in the cloud, and notify the user when complete.

## 4. Reference Architecture

### High-Level Flow
```mermaid
flowchart LR
  U[User] --> E[Browser Extension]
  E --> API[Backend API Gateway]
  API --> AUTH[Auth Service]
  API --> JOB[Processing Orchestrator]
  JOB --> SUB[Subtitle Service]
  JOB --> ASR[Speech Recognition Service]
  JOB --> TR[Translation Service]
  JOB --> SD[Speaker Detection Service]
  JOB --> TTS[Text-to-Speech Service]
  JOB --> SYNC[Audio Sync Engine]
  SYNC --> STR[Streaming Service]
  STR --> E
  JOB --> CACHE[Redis Cache]
  JOB --> DB[(PostgreSQL)]
  JOB --> OBJ[(S3 or R2)]
```

### Core Design Principles
- Event-driven processing for long-running jobs.
- Timestamp-based chunk generation for audio sync.
- Cache-first retrieval for subtitle and audio artifacts.
- Provider abstraction for translation and voice engines.
- Multi-tenant SaaS isolation at the account and project layer.

## 5. Chrome Extension Architecture

### Required Modules
- Popup UI
- Content Script
- Background Service Worker
- Video Detection Engine
- Audio Synchronization Engine
- Subtitle Manager
- Translation Manager
- Voice Manager
- Cache Manager

### Extension Responsibilities
- Detect supported video players and page contexts.
- Capture playback state and synchronization events.
- Surface target language, voice, and subtitle controls.
- Request processed subtitle and audio chunks from backend.
- Inject translated audio into playback flow.
- Handle local caching for immediate resume and offline continuity.

### Extension Communication Model
- Content script observes page video element and player events.
- Background worker maintains session state and API tokens.
- Popup provides user controls and selected preferences.
- Local storage holds non-sensitive settings only.
- Server-issued tokens handle authenticated API calls.

## 6. Backend Architecture

### Recommended Stack
- Node.js
- NestJS
- PostgreSQL
- Redis
- Cloudflare R2 or AWS S3

### Services
- Authentication Service
- Subscription Service
- Translation Service
- Subtitle Service
- Dubbing Service
- Speaker Detection Service
- Analytics Service

### Backend Responsibilities
- User authentication and authorization.
- Subscription enforcement and quota management.
- Job orchestration and retry handling.
- Media metadata and artifact storage.
- Translation, transcription, and TTS orchestration.
- Usage analytics and billing events.

### Service Boundaries
- Auth owns identity, OAuth, and JWT issuance.
- Subscription owns plans, entitlements, quotas, and Stripe webhooks.
- Processing owns all media jobs and workflow state.
- Translation abstracts all translation providers.
- Voice abstracts all TTS providers.
- Analytics owns usage aggregation and reporting.

## 7. AI Pipeline Architecture

### Pipeline Stages
1. Video ingestion.
2. Subtitle detection.
3. Speech recognition.
4. Translation.
5. Speaker detection.
6. Text-to-speech generation.
7. Audio synchronization.
8. Audio streaming.
9. User playback.

### Processing Modes
- Fast path: existing subtitle track available.
- Full path: no subtitles, full ASR required.
- Edit path: user modified subtitles trigger partial regeneration.

### Chunking Strategy
- Generate audio in 2 to 5 second chunks.
- Preserve timestamps per chunk.
- Rebuild playback windows around seek and speed changes.
- Keep audio chunks idempotent and cacheable.

### Synchronization Rules
- Pause and resume retain chunk index and playback offset.
- Seek recalculates active chunk window immediately.
- Forward and rewind shift the chunk window without full restart.
- Speed changes adjust chunk scheduling and local buffer duration.

## 8. Data Model

### Core Tables
- users
- organizations
- memberships
- oauth_accounts
- sessions
- subscription_plans
- subscriptions
- usage_ledger
- videos
- video_sources
- subtitle_tracks
- subtitle_versions
- dubbing_jobs
- dubbing_chunks
- audio_assets
- voice_profiles
- language_preferences
- processing_events
- analytics_events
- api_keys
- notifications

### Important Entity Notes
- users store identity and profile data.
- organizations support business and team plans.
- videos represent ingested media references.
- subtitle_versions preserve user edits and regeneration history.
- dubbing_jobs track pipeline execution and status.
- dubbing_chunks store timestamped audio segments.
- audio_assets point to object storage locations.
- usage_ledger supports plan enforcement and billing reconciliation.

### Example Relationships
- A user belongs to zero or more organizations.
- An organization owns many subscriptions and many videos.
- A video can have many subtitle versions.
- A dubbing job belongs to one video and one target language.
- A dubbing job produces many chunks and one or more audio assets.

## 9. API Specification

### Authentication
- POST /auth/signup
- POST /auth/login
- POST /auth/oauth/:provider
- POST /auth/refresh
- POST /auth/logout

### User and Profile
- GET /me
- PATCH /me
- GET /me/preferences
- PATCH /me/preferences

### Video Processing
- POST /videos/submit
- GET /videos/:id
- GET /videos/:id/status
- POST /videos/:id/process
- POST /videos/:id/seek
- POST /videos/:id/pause
- POST /videos/:id/resume

### Subtitles
- GET /videos/:id/subtitles
- POST /videos/:id/subtitles/edit
- POST /videos/:id/subtitles/version
- POST /videos/:id/subtitles/regenerate

### Dubbing
- GET /videos/:id/audio-stream
- POST /videos/:id/dub
- GET /videos/:id/chunks
- POST /videos/:id/chunks/rebuild

### Voices and Languages
- GET /languages
- GET /voices
- GET /voices/:id
- POST /voice-preferences
- PATCH /voice-preferences/:id

### Subscription and Billing
- GET /billing/plans
- GET /billing/subscription
- POST /billing/checkout
- POST /billing/portal
- POST /billing/webhook

### Analytics
- GET /analytics/overview
- GET /analytics/usage
- GET /analytics/revenue

### Response Standards
- Use JSON consistently.
- Include request IDs.
- Include job status enums.
- Return chunk timestamps for sync.
- Return signed URLs for protected media.

## 10. Frontend Architecture

### Web App Stack
- React
- TypeScript
- Vite
- TailwindCSS
- shadcn/ui

### Main Screens
- Landing page
- Authentication
- Dashboard
- Video history
- Processing detail view
- Subtitle editor
- Voice and language preferences
- Billing and subscription management
- Usage analytics
- Team management for business plans

### UI Principles
- Modern SaaS visual style.
- Dark mode support.
- Responsive layout.
- Clear job progress states.
- Dense but readable dashboard for power users.

### Frontend State Domains
- Session and auth state.
- User preferences.
- Active dubbing jobs.
- Subtitle editing state.
- Billing and plan state.
- Analytics and usage state.

## 11. Subscription System

### Free Plan
- Limited daily dubbing.
- Standard voices.

### Pro Plan
- Unlimited dubbing.
- Premium voices.
- Speaker detection.
- Background audio preservation.

### Business Plan
- Team access.
- Bulk processing.
- Shared libraries.
- API access.

### Billing Rules
- Use Stripe for checkout, invoicing, upgrades, downgrades, and webhooks.
- Enforce daily and monthly usage quotas.
- Gate premium voice and speaker features by entitlement.
- Separate individual and organization billing.

## 12. Security Architecture

### Security Controls
- JWT authentication.
- OAuth login.
- Google login.
- Stripe billing integration.
- Rate limiting.
- Encryption at rest.
- Secure API gateway.

### Additional Controls
- Signed URLs for media access.
- Short-lived access tokens for streaming.
- Role-based access control for teams.
- Audit logs for subscription and processing events.
- Input validation and file-type restrictions for uploads.

## 13. Analytics Architecture

### Tracked Metrics
- Active users.
- Videos dubbed.
- Languages used.
- Voice selections.
- Processing time.
- Revenue metrics.

### Event Model
- User signup.
- Login.
- Video submitted.
- Job started.
- Job completed.
- Job failed.
- Audio chunk streamed.
- Subscription upgraded.
- Subscription downgraded.
- Billing payment succeeded.

## 14. Deployment Architecture

### AWS Reference Stack
- CloudFront for CDN.
- S3 for frontend assets and media storage.
- ECS or EKS for backend services.
- RDS PostgreSQL for relational data.
- ElastiCache Redis for queues and caching.
- SQS or Kafka for background jobs.
- Lambda for lightweight webhook and event tasks.
- CloudWatch for observability.
- Secrets Manager for credentials.

### Deployment Layers
- Public web app deployed behind CDN.
- Backend APIs behind load balancer and WAF.
- Worker services for media processing.
- Object storage for media and subtitle artifacts.
- Database and cache in private subnets.

## 15. AWS Deployment Guide

### Minimum Production Environment
- One VPC with public and private subnets.
- Load balancer for API traffic.
- ECS service for NestJS API.
- ECS worker service for pipeline jobs.
- RDS PostgreSQL with automated backups.
- Redis for session and job coordination.
- S3 bucket for uploads and generated media.
- CloudFront for static and streaming delivery.
- WAF and rate limiting at the edge.

### Recommended Operational Practices
- Separate dev, staging, and production accounts or environments.
- Use infrastructure as code.
- Enable database backups and point-in-time recovery.
- Store secrets in managed secret storage.
- Use blue-green or rolling deployments.

## 16. CI/CD Pipeline

### Pipeline Stages
1. Lint.
2. Type check.
3. Unit tests.
4. Integration tests.
5. Build extension.
6. Build backend.
7. Security scan.
8. Deploy to staging.
9. Smoke test.
10. Deploy to production.

### Quality Gates
- Fail on type errors.
- Fail on lint errors.
- Fail on contract test regressions.
- Require approval for production deployment.

## 17. Full Source Code Structure

```text
repo/
  apps/
    web/
    extension/
    admin/
  services/
    api/
    auth/
    billing/
    processing/
    translation/
    subtitles/
    dubbing/
    speaker-detection/
    analytics/
    notifications/
  packages/
    ui/
    shared-types/
    config/
    logger/
    sdk/
  infra/
    terraform/
    helm/
    docker/
  docs/
    architecture/
    api/
    runbooks/
  tests/
    e2e/
    contract/
    load/
```

## 18. MVP Roadmap

### MVP Goal
Deliver a working system for YouTube and Bilibili with subtitle-based dubbing, login, billing, voice selection, and dashboard history.

### MVP Scope
- Chrome extension.
- Web app dashboard.
- Authentication.
- Billing.
- Subtitle detection and translation.
- TTS generation.
- Timestamp-based audio streaming.
- Basic analytics.

### MVP Exclusions
- Mobile apps.
- Netflix and other protected platforms.
- Advanced team management.
- Bulk processing.
- Advanced customization for every voice provider.

## 19. Production Roadmap

### Phase 1
- Ship YouTube and Bilibili support.
- Prove sync quality.
- Stabilize subtitle-to-dubbing workflow.

### Phase 2
- Add more platforms.
- Add speaker diarization.
- Add background audio separation.
- Add subtitle editing and regeneration.

### Phase 3
- Add business plans, API access, and team features.
- Add enterprise observability and compliance controls.
- Add mobile and broader platform support.

## 20. Scalability Strategy for 1 Million Users

### Scaling Principles
- Decouple ingestion, transcription, translation, and TTS.
- Make all processing asynchronous.
- Store artifacts once and reuse via cache.
- Use horizontal scaling for API and worker tiers.
- Partition queues by tenant, priority, and media size.

### Performance Measures
- CDN for static assets and streamed chunks.
- Redis caching for active sessions and hot metadata.
- Precomputed subtitle and audio artifacts.
- Provider fallback for translation and TTS.
- Backpressure and quota enforcement during peak usage.

### Reliability Measures
- Job retries with idempotency keys.
- Dead-letter queues.
- Health checks and autoscaling.
- Circuit breakers around external AI providers.
- Multi-region recovery plan for critical services.

### Cost Controls
- Prefer subtitle path over full ASR when possible.
- Cache translated subtitles and audio chunks.
- Tier heavy jobs to premium plans.
- Batch low-priority offline processing.

## 21. Working Plan for Another AI

### Objective
Build the application in phases and keep every deliverable production-oriented from the start.

### Step 1
Confirm the final scope for MVP and choose the first supported platform set: YouTube and Bilibili.

### Step 2
Create the monorepo structure with web app, extension, backend services, shared packages, and infra.

### Step 3
Implement authentication, billing, and user preference storage before AI processing.

### Step 4
Build the processing pipeline with subtitle detection first, then add ASR fallback.

### Step 5
Implement timestamped chunk generation, audio sync, and media streaming.

### Step 6
Build the browser extension UI and video event bridge.

### Step 7
Add subtitle editing, voice selection, caching, and job history.

### Step 8
Add analytics, observability, rate limiting, and security hardening.

### Step 9
Prepare deployment automation, staging, load testing, and production rollout.

### Step 10
Expand platform support, speaker detection, background audio separation, and business features.

## 22. Implementation Notes

- Prefer a monorepo with shared types and contracts.
- Use a job queue for all media processing.
- Keep provider adapters isolated behind interfaces.
- Store timestamps with every generated subtitle and audio segment.
- Make subtitle edits versioned and reversible.
- Design the system so cached results can be reused across users when permitted.

## 23. Deliverable Checklist

- Complete system architecture.
- Database schema.
- API specification.
- Chrome extension architecture.
- Backend architecture.
- Frontend architecture.
- AI pipeline architecture.
- Subscription system.
- Deployment architecture.
- AWS deployment guide.
- CI/CD pipeline.
- Full source code structure.
- MVP roadmap.
- Production roadmap.
- Scalability strategy for 1 million users.

## 24. Next Execution Prompt For Another AI

Use this plan as the implementation blueprint:
- Build the monorepo skeleton.
- Implement auth and subscription first.
- Create the media job pipeline.
- Add subtitle detection and translation.
- Add TTS and sync playback.
- Integrate the extension with the backend.
- Add dashboards, analytics, and deployment automation.

The first code milestone should be a working end-to-end path for a single YouTube video with subtitle-based dubbing, user login, and a basic dashboard.