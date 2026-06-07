// Seed default subscription plans and a small voice catalog. Run with:
//   pnpm --filter @avd/api run seed
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PLANS = [
  {
    id: "FREE" as const,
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
    id: "PRO" as const,
    name: "Pro",
    description: "Unlimited dubbing with premium voices and full control.",
    priceMonthly: 1200,
    priceYearly: 11500,
    currency: "usd",
    features: ["Unlimited dubbing", "Premium voices", "Speaker detection", "Background audio preservation", "3 devices"],
    dailyDubbingQuota: null,
    monthlyDubbingQuota: null,
    premiumVoices: true,
    speakerDetection: true,
    backgroundAudioPreservation: true,
    teamSeats: null,
  },
  {
    id: "BUSINESS" as const,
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

const VOICES = [
  { id: "seed-aria", name: "Aria", provider: "ELEVENLABS" as const, language: "en", gender: "FEMALE" as const, style: "CONVERSATIONAL" as const, accent: "american", premium: false },
  { id: "seed-atlas", name: "Atlas", provider: "ELEVENLABS" as const, language: "en", gender: "MALE" as const, style: "PROFESSIONAL" as const, accent: "american", premium: false },
  { id: "seed-riya", name: "Riya", provider: "ELEVENLABS" as const, language: "bn", gender: "FEMALE" as const, style: "CONVERSATIONAL" as const, accent: "south_asian", premium: false },
  { id: "seed-arjun", name: "Arjun", provider: "ELEVENLABS" as const, language: "hi", gender: "MALE" as const, style: "PROFESSIONAL" as const, accent: "south_asian", premium: false },
  { id: "seed-hana", name: "Hana", provider: "ELEVENLABS" as const, language: "ja", gender: "FEMALE" as const, style: "CONVERSATIONAL" as const, accent: "standard", premium: false },
];

async function main() {
  for (const plan of PLANS) {
    await prisma.subscriptionPlan.upsert({ where: { id: plan.id }, update: plan, create: plan });
  }
  for (const v of VOICES) {
    await prisma.voiceProfile.upsert({ where: { id: v.id }, update: v, create: v });
  }
  console.log("Seed complete: plans + voices");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
