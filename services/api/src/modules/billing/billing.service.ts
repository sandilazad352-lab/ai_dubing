import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../prisma/prisma.service";
import { ApiError, ErrorCodes, SubscriptionTierEnum, CheckoutRequest, CheckoutResponse, SubscriptionPlan, UserSubscription, SubscriptionStatusEnum } from "@avd/shared-types";
import Stripe from "stripe";

const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: SubscriptionTierEnum.FREE,
    name: "Free",
    description: "Try AI dubbing on a handful of videos per day.",
    priceMonthly: 0,
    priceYearly: 0,
    currency: "usd",
    features: ["5 dubbing minutes per day", "Standard voices", "1 device"],
    dailyDubbingQuota: 5,
    monthlyDubbingQuota: 30,
    premiumVoices: false,
    speakerDetection: false,
    backgroundAudioPreservation: false,
    teamSeats: null,
  },
  {
    id: SubscriptionTierEnum.PRO,
    name: "Pro",
    description: "Unlimited dubbing with premium voices and full control.",
    priceMonthly: 1200,
    priceYearly: 11500,
    currency: "usd",
    features: ["Unlimited dubbing minutes", "Premium voices", "Speaker detection", "Background audio preservation", "3 devices"],
    dailyDubbingQuota: null,
    monthlyDubbingQuota: null,
    premiumVoices: true,
    speakerDetection: true,
    backgroundAudioPreservation: true,
    teamSeats: null,
  },
  {
    id: SubscriptionTierEnum.BUSINESS,
    name: "Business",
    description: "Team access, bulk processing, and shared voice libraries.",
    priceMonthly: 4900,
    priceYearly: 49000,
    currency: "usd",
    features: ["Everything in Pro", "Team seats (10)", "Bulk processing", "Shared voice library", "Priority support", "API access"],
    dailyDubbingQuota: null,
    monthlyDubbingQuota: null,
    premiumVoices: true,
    speakerDetection: true,
    backgroundAudioPreservation: true,
    teamSeats: 10,
  },
];

@Injectable()
export class BillingService implements OnModuleInit {
  private readonly logger = new Logger(BillingService.name);
  private stripe: Stripe | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    // Seed plans
    for (const plan of DEFAULT_PLANS) {
      await this.prisma.subscriptionPlan.upsert({
        where: { id: plan.id },
        update: {},
        create: plan as unknown as object,
      });
    }
    const key = this.config.get<string>("STRIPE_SECRET_KEY");
    if (key) {
      this.stripe = new Stripe(key, { apiVersion: "2024-06-20" });
    } else {
      this.logger.warn("Stripe not configured; checkout endpoints will be disabled");
    }
  }

  listPlans() {
    return this.prisma.subscriptionPlan.findMany({ orderBy: { priceMonthly: "asc" } });
  }

  async getUserSubscription(userId: string): Promise<UserSubscription> {
    const sub = await this.prisma.subscription.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
    if (!sub) {
      return {
        tier: SubscriptionTierEnum.FREE,
        status: SubscriptionStatusEnum.ACTIVE,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      };
    }
    return {
      tier: sub.tier,
      status: sub.status,
      currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      stripeCustomerId: sub.stripeCustomerId,
      stripeSubscriptionId: sub.stripeSubscriptionId,
    };
  }

  async createCheckout(userId: string, body: CheckoutRequest): Promise<CheckoutResponse> {
    if (!this.stripe) throw new ApiError(503, ErrorCodes.PROVIDER_ERROR, "Billing provider not configured");
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new ApiError(404, ErrorCodes.NOT_FOUND, "User not found");
    const priceMap: Record<string, string | undefined> = {
      [`${SubscriptionTierEnum.PRO}_monthly`]: this.config.get<string>("STRIPE_PRICE_PRO"),
      [`${SubscriptionTierEnum.PRO}_yearly`]: this.config.get<string>("STRIPE_PRICE_PRO_YEARLY"),
      [`${SubscriptionTierEnum.BUSINESS}_monthly`]: this.config.get<string>("STRIPE_PRICE_BUSINESS"),
      [`${SubscriptionTierEnum.BUSINESS}_yearly`]: this.config.get<string>("STRIPE_PRICE_BUSINESS_YEARLY"),
    };
    const priceId = priceMap[`${body.planId}_${body.billingPeriod}`];
    if (!priceId) throw new ApiError(400, ErrorCodes.VALIDATION, "Price not configured for selected plan");

    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: body.successUrl,
      cancel_url: body.cancelUrl,
      customer_email: user.email,
      client_reference_id: userId,
      metadata: { userId, planId: body.planId, billingPeriod: body.billingPeriod },
    });
    return { url: session.url ?? "", sessionId: session.id };
  }

  async createPortalSession(userId: string, returnUrl: string) {
    if (!this.stripe) throw new ApiError(503, ErrorCodes.PROVIDER_ERROR, "Billing provider not configured");
    const sub = await this.prisma.subscription.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
    if (!sub?.stripeCustomerId) throw new ApiError(404, ErrorCodes.NOT_FOUND, "No Stripe customer for this user");
    const session = await this.stripe.billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: returnUrl,
    });
    return { url: session.url };
  }

  async handleWebhook(rawBody: Buffer, signature: string) {
    if (!this.stripe) throw new ApiError(503, ErrorCodes.PROVIDER_ERROR, "Billing provider not configured");
    const secret = this.config.get<string>("STRIPE_WEBHOOK_SECRET");
    if (!secret) throw new ApiError(500, ErrorCodes.INTERNAL, "Webhook secret not configured");
    const event = this.stripe.webhooks.constructEvent(rawBody, signature, secret);
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.userId;
        if (!userId) break;
        await this.applySubscription(userId, session.customer as string, session.subscription as string, session.metadata?.planId as SubscriptionTierEnum);
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        await this.prisma.subscription.updateMany({
          where: { stripeSubscriptionId: sub.id },
          data: { status: SubscriptionStatusEnum.CANCELED, cancelAtPeriodEnd: true },
        });
        break;
      }
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        await this.prisma.subscription.updateMany({
          where: { stripeSubscriptionId: sub.id },
          data: {
            status: sub.status as SubscriptionStatusEnum,
            currentPeriodEnd: sub.current_period_end ? new Date(sub.current_period_end * 1000) : null,
            cancelAtPeriodEnd: sub.cancel_at_period_end,
          },
        });
        break;
      }
      default:
        this.logger.debug(`Unhandled Stripe event: ${event.type}`);
    }
    return { received: true };
  }

  private async applySubscription(userId: string, customerId: string, subscriptionId: string, planId?: SubscriptionTierEnum) {
    if (!this.stripe) return;
    const sub = await this.stripe.subscriptions.retrieve(subscriptionId);
    const tier = planId ?? SubscriptionTierEnum.PRO;
    await this.prisma.subscription.upsert({
      where: { stripeSubscriptionId: subscriptionId },
      update: {
        status: sub.status as SubscriptionStatusEnum,
        currentPeriodStart: new Date(sub.current_period_start * 1000),
        currentPeriodEnd: new Date(sub.current_period_end * 1000),
        cancelAtPeriodEnd: sub.cancel_at_period_end,
        tier,
      },
      create: {
        userId,
        tier,
        status: sub.status as SubscriptionStatusEnum,
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscriptionId,
        currentPeriodStart: new Date(sub.current_period_start * 1000),
        currentPeriodEnd: new Date(sub.current_period_end * 1000),
        cancelAtPeriodEnd: sub.cancel_at_period_end,
      },
    });
    await this.prisma.user.update({ where: { id: userId }, data: { tier } });
  }
}
