/**
 * Canonical catalog and pure app-level rules for Digital Subscriptions,
 * Payment Intermediaries, and Sunrate Virtual Card usage restrictions.
 *
 * IMPORTANT: The Sunrate virtual card restriction enforced here is strictly an
 * application-level payment-source rule inside Tavazon. It does NOT block or
 * alter real transactions on the Visa network.
 */

import { findSetupBankByName } from "@/features/setup/bankCatalog";

export type SubscriptionCycle = "monthly" | "quarterly" | "annual";
export type SubscriptionPaymentKind = "new" | "renewal";

export const SUBSCRIPTION_CYCLE_LABELS: Record<SubscriptionCycle, string> = {
  monthly: "ماهانه",
  quarterly: "سه‌ماهه",
  annual: "سالانه",
};

export const SUBSCRIPTION_PAYMENT_KIND_LABELS: Record<SubscriptionPaymentKind, string> = {
  new: "خرید اشتراک جدید",
  renewal: "تمدید اشتراک موجود",
};

export const SUBSCRIPTION_GROUP_CODE = "COM";
export const SUBSCRIPTION_GROUP_NAME = "اشتراک‌ها و خدمات دیجیتال";

/** Category codes eligible for Sunrate virtual card payments in-app. */
export const SUBSCRIPTION_CATEGORY_CODES = new Set([
  "COM-SUB",
  "COM-AI",
  "COM-SOFTWARE",
  "COM-CLOUD",
  "COM-NEWS",
]);

export const SUNRATE_RESTRICTION_MESSAGE =
  "کارت مجازی سان‌رایت در اپلیکیشن فقط برای پرداخت اشتراک‌ها و خدمات دیجیتال مجاز است.";

export type PresetSubscriptionService = {
  slug: string;
  nameFa: string;
  defaultCurrency: "USD" | "IRT";
  logoUrl: string;
  bgColor: string;
  accentColor: string;
  monogram: string;
};

export const PRESET_SUBSCRIPTION_SERVICES: readonly PresetSubscriptionService[] = [
  {
    slug: "chatgpt-plus",
    nameFa: "چت‌جی‌پی‌تی پلاس",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/chatgpt.svg",
    bgColor: "#ecfdf5",
    accentColor: "#047857",
    monogram: "چ",
  },
  {
    slug: "claude-pro",
    nameFa: "کلاد پرو پلن",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/claude.svg",
    bgColor: "#fff7ed",
    accentColor: "#c2410c",
    monogram: "ک",
  },
  {
    slug: "claude-max",
    nameFa: "کلاد مکس پلن",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/claude.svg",
    bgColor: "#ffedd5",
    accentColor: "#9a3412",
    monogram: "ک",
  },
  {
    slug: "claude-ultra",
    nameFa: "کلاد اولترا پلن",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/claude.svg",
    bgColor: "#fef3c7",
    accentColor: "#92400e",
    monogram: "ک",
  },
  {
    slug: "google-ai-plus",
    nameFa: "گوگل ای‌آی پلاس",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/google-ai.svg",
    bgColor: "#eff6ff",
    accentColor: "#1d4ed8",
    monogram: "گ",
  },
  {
    slug: "google-ai-pro",
    nameFa: "گوگل ای‌آی پرو",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/google-ai.svg",
    bgColor: "#eef2ff",
    accentColor: "#3730a3",
    monogram: "گ",
  },
  {
    slug: "google-ai-ultra",
    nameFa: "گوگل ای‌آی اولترا",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/google-ai.svg",
    bgColor: "#f5f3ff",
    accentColor: "#5b21b6",
    monogram: "گ",
  },
  {
    slug: "grok",
    nameFa: "گروک",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/grok.svg",
    bgColor: "#f4f4f5",
    accentColor: "#18181b",
    monogram: "گ",
  },
  {
    slug: "x-premium",
    nameFa: "ایکس پریمیوم",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/x-premium.svg",
    bgColor: "#f1f5f9",
    accentColor: "#0f172a",
    monogram: "ا",
  },
  {
    slug: "netflix",
    nameFa: "نتفلیکس",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/netflix.svg",
    bgColor: "#fef2f2",
    accentColor: "#b91c1c",
    monogram: "ن",
  },
  {
    slug: "apple-music",
    nameFa: "اپل موزیک",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/apple-music.svg",
    bgColor: "#fff1f2",
    accentColor: "#be123c",
    monogram: "م",
  },
  {
    slug: "playstation",
    nameFa: "پلی‌استیشن",
    defaultCurrency: "USD",
    logoUrl: "/icons/subscriptions/playstation.svg",
    bgColor: "#eff6ff",
    accentColor: "#1e40af",
    monogram: "پ",
  },
];

export type PresetIntermediary = {
  slug: string;
  nameFa: string;
  logoUrl: string;
  websiteUrl?: string;
  bgColor: string;
  accentColor: string;
  monogram: string;
};

export const PRESET_INTERMEDIARIES: readonly PresetIntermediary[] = [
  {
    slug: "gemino-shop",
    nameFa: "جمینو شاپ",
    logoUrl: "/icons/intermediaries/gemino-shop.svg",
    websiteUrl: "https://mygemino.ir",
    bgColor: "#ecfeff",
    accentColor: "#0e7490",
    monogram: "ج",
  },
  {
    slug: "iranicard",
    nameFa: "ایرانیکارت",
    logoUrl: "/icons/intermediaries/iranicard.svg",
    bgColor: "#eff6ff",
    accentColor: "#1d4ed8",
    monogram: "ا",
  },
];

export function findPresetServiceBySlug(slug: string | null | undefined): PresetSubscriptionService | null {
  if (!slug) return null;
  return PRESET_SUBSCRIPTION_SERVICES.find((s) => s.slug === slug) ?? null;
}

export function findPresetServiceByName(name: string | null | undefined): PresetSubscriptionService | null {
  if (!name) return null;
  const clean = name.trim();
  return PRESET_SUBSCRIPTION_SERVICES.find((s) => s.nameFa === clean) ?? null;
}

export function findPresetIntermediaryBySlug(slug: string | null | undefined): PresetIntermediary | null {
  if (!slug) return null;
  return PRESET_INTERMEDIARIES.find((p) => p.slug === slug) ?? null;
}

export function isSubscriptionCategoryCode(
  code: string | null | undefined,
  parentCode?: string | null | undefined,
): boolean {
  const c = (code ?? "").trim().toUpperCase();
  if (SUBSCRIPTION_CATEGORY_CODES.has(c)) return true;
  // Exclude mobile bill & mobile data even though they live under COM.
  if (c === "COM-MOBILE" || c === "COM-INTERNET" || c === "COM-OTHER") return false;
  if (c.startsWith("SUB-")) return true;
  if ((parentCode ?? "").trim().toUpperCase() === "SUB") return true;
  return false;
}

export type AccountLike = {
  name?: string | null;
  bankName?: string | null;
  walletName?: string | null;
};

/** Detects the Sunrate virtual card account using bankCatalog as the single source of truth. */
export function isSunrateAccount(account: AccountLike | null | undefined): boolean {
  if (!account) return false;
  for (const candidate of [account.bankName, account.walletName, account.name]) {
    if (!candidate) continue;
    const bank = findSetupBankByName(candidate);
    if (bank?.value === "sunrate") return true;
    const lower = candidate.toLowerCase();
    if (lower.includes("sunrate") || candidate.includes("سان‌رایت") || candidate.includes("سان رایت")) {
      return true;
    }
  }
  return false;
}

/** App-level check: true only when Sunrate is allowed as the payment source for a transaction. */
export function canUseSunrateForTransaction(input: {
  type: string;
  categoryCode?: string | null;
  parentCategoryCode?: string | null;
}): boolean {
  if (input.type !== "expense") return false;
  return isSubscriptionCategoryCode(input.categoryCode, input.parentCategoryCode);
}

/** Adds billing-cycle months cleanly in ISO YYYY-MM-DD (UTC, avoiding TZ shift). */
export function addCycleMonths(startDateIso: string, cycle: SubscriptionCycle): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDateIso);
  if (!match) return startDateIso;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m, d));
  if (cycle === "monthly") dt.setUTCMonth(dt.getUTCMonth() + 1);
  else if (cycle === "quarterly") dt.setUTCMonth(dt.getUTCMonth() + 3);
  else dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  return dt.toISOString().slice(0, 10);
}

/** Days remaining from `todayIso` until `targetDateIso` (negative when overdue). */
export function daysRemainingUntil(targetDateIso: string | null | undefined, todayIso: string): number | null {
  if (!targetDateIso) return null;
  const t = Date.parse(`${targetDateIso}T00:00:00Z`);
  const now = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(t) || Number.isNaN(now)) return null;
  return Math.round((t - now) / 86_400_000);
}
