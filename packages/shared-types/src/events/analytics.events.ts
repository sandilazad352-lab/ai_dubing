export const ANALYTICS_TOPIC = "analytics-events";

export interface AnalyticsEvent {
  type:
    | "user_signup"
    | "user_login"
    | "video_submitted"
    | "job_started"
    | "job_completed"
    | "job_failed"
    | "chunk_streamed"
    | "subscription_upgraded"
    | "subscription_downgraded"
    | "billing_payment_succeeded";
  userId?: string;
  properties: Record<string, unknown>;
  timestamp: string;
}
