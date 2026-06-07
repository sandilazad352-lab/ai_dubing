import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { AnalyticsOverview, UsageStat, RevenueStat } from "@avd/shared-types";

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(): Promise<AnalyticsOverview> {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [videos, users, dur, mrr] = await Promise.all([
      this.prisma.dubbingJob.count({ where: { createdAt: { gte: since } } }),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.dubbingJob.aggregate({ where: { createdAt: { gte: since } }, _sum: {} }),
      this.prisma.subscription.count({ where: { status: "ACTIVE" } }),
    ]);
    return {
      activeUsers: users,
      videosProcessed: videos,
      totalDurationSec: 0,
      revenueMonthToDate: mrr * 1200,
    };
  }

  async usage(days = 30): Promise<UsageStat[]> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const rows = await this.prisma.dubbingJob.findMany({ where: { createdAt: { gte: since } } });
    const buckets = new Map<string, { videos: number; minutes: number; errors: number }>();
    for (let i = 0; i < days; i++) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      buckets.set(d, { videos: 0, minutes: 0, errors: 0 });
    }
    for (const r of rows) {
      const key = r.createdAt.toISOString().slice(0, 10);
      const b = buckets.get(key) ?? { videos: 0, minutes: 0, errors: 0 };
      b.videos += 1;
      b.minutes += Math.round((r.totalChunks * 3) / 60);
      if (r.status === "FAILED") b.errors += 1;
      buckets.set(key, b);
    }
    return Array.from(buckets.entries())
      .map(([date, b]) => ({ date, ...b }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  async revenue(days = 30): Promise<RevenueStat[]> {
    // Without a payments ledger we approximate from active subscriptions per day.
    const subs = await this.prisma.subscription.findMany({ where: { createdAt: { gte: new Date(Date.now() - days * 86400_000) } } });
    const buckets = new Map<string, { amount: number; newSubscribers: number; churned: number }>();
    for (let i = 0; i < days; i++) {
      const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
      buckets.set(d, { amount: 0, newSubscribers: 0, churned: 0 });
    }
    for (const s of subs) {
      const key = s.createdAt.toISOString().slice(0, 10);
      const b = buckets.get(key);
      if (!b) continue;
      b.newSubscribers += 1;
      b.amount += s.tier === "PRO" ? 1200 : s.tier === "BUSINESS" ? 4900 : 0;
    }
    return Array.from(buckets.entries())
      .map(([date, b]) => ({ date, amount: b.amount, currency: "usd", newSubscribers: b.newSubscribers, churned: b.churned }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  }
}
