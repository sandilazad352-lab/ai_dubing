export interface AnalyticsOverview {
  activeUsers: number;
  videosProcessed: number;
  totalDurationSec: number;
  revenueMonthToDate: number;
}

export interface UsageStat {
  date: string;
  videos: number;
  minutes: number;
  errors: number;
}

export interface RevenueStat {
  date: string;
  amount: number;
  currency: string;
  newSubscribers: number;
  churned: number;
}
