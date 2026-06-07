import { SubscriptionTier } from "../enums/subscription-tier.enum.js";

export interface SubscriptionPlan {
  id: SubscriptionTier;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  features: string[];
  dailyDubbingQuota: number | null;
  monthlyDubbingQuota: number | null;
  premiumVoices: boolean;
  speakerDetection: boolean;
  backgroundAudioPreservation: boolean;
  teamSeats: number | null;
}

export interface UserSubscription {
  tier: SubscriptionTier;
  status: "active" | "trialing" | "past_due" | "canceled" | "incomplete";
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

export interface CheckoutRequest {
  planId: SubscriptionTier;
  billingPeriod: "monthly" | "yearly";
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutResponse {
  url: string;
  sessionId: string;
}
