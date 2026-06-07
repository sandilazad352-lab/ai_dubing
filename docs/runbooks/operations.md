# Runbooks

## API returns 5xx in burst traffic

1. Check the Bull board (port 3001) for queue lag.
2. Inspect CloudWatch logs for the `processing-events` log group.
3. If TTS provider is throttling, enable the `cartesia` provider fallback in `services/api/src/modules/dubbing/dubbing.service.ts`.
4. If translation is throttling, raise `RATE_LIMIT_MAX` and lower `MAX_PARALLEL_JOBS`.

## A job is stuck in AWAITING_CHUNKS

1. Check the chunk queue depth. If workers are dead, scale ECS service desired count.
2. Look at the most recent `processingEvent` for the job to see which stage failed.
3. If TTS provider is returning 5xx, BullMQ will retry with exponential backoff; the DLQ will hold permanent failures.
4. Use the admin endpoint (TODO) to manually re-enqueue failed chunks.

## Stripe webhook is not delivering events

1. In the Stripe dashboard, copy the latest signing secret into `STRIPE_WEBHOOK_SECRET` and redeploy.
2. Verify the endpoint URL matches the route `https://api.example.com/api/v1/billing/webhook`.
3. Check API logs for `Stripe signature verification failed`.

## Voice profile not appearing

1. Confirm the seed completed: `pnpm --filter @avd/database run seed`.
2. The voice table is also seeded automatically by `voices.service.ts` on first run if empty.
3. Premium voices are gated by the user's subscription tier; check `users.tier`.
