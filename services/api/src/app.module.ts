import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { APP_GUARD } from "@nestjs/core";

import { AuthModule } from "./modules/auth/auth.module";
import { UsersModule } from "./modules/users/users.module";
import { VideosModule } from "./modules/videos/videos.module";
import { SubtitlesModule } from "./modules/subtitles/subtitles.module";
import { DubbingModule } from "./modules/dubbing/dubbing.module";
import { VoicesModule } from "./modules/voices/voices.module";
import { BillingModule } from "./modules/billing/billing.module";
import { AnalyticsModule } from "./modules/analytics/analytics.module";
import { HealthModule } from "./modules/health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { QueueModule } from "./queue/queue.module";
import { StorageModule } from "./storage/storage.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [".env", "../../.env"] }),
    ThrottlerModule.forRoot([
      { ttl: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000), limit: Number(process.env.RATE_LIMIT_MAX ?? 100) },
    ]),
    PrismaModule,
    QueueModule,
    StorageModule,
    AuthModule,
    UsersModule,
    VideosModule,
    SubtitlesModule,
    DubbingModule,
    VoicesModule,
    BillingModule,
    AnalyticsModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
