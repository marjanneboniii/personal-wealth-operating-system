"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FinancialSnapshot } from "@/features/assistant/snapshot";
import { fmtToman } from "@/features/assistant/analysis";
import { addMonthsIso, daysUntilIso, formatShortDate, toFaDigits, todayIso } from "@/lib/format";
import Icon from "@/components/ui/Icon";
import AmountInput from "@/components/ui/AmountInput";
import { amountToWords } from "@/lib/numberToWords";
import { createFundingFlowAction } from "@/app/actions/liquidity";
import type { LiquidityFlowItem, LiquidityOverview } from "@/features/liquidity/service";
import type { PurchaseCaseView } from "@/features/budgets/purchaseCaseService";
import { PlannerTabLogo, PresetItemLogo, resolvePresetVisual } from "./PresetItemLogo";

const short = (n: number) => fmtToman(n).replace(/ تومان$/, "");
const full = (n: number) => `${Math.round(n).toLocaleString("fa-IR")} تومان`;
const num = (n: number) => Math.round(n).toLocaleString("fa-IR");

function normalizePurchaseTitle(raw: string): string {
  return raw
    .trim()
    .replace(/\u200c/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .replace(/^(خرید|بودجه)\s+/u, "")
    .trim()
    .toLowerCase();
}

function SignedToman({ sign, amount, compact = false }: { sign: "+" | "−"; amount: number; compact?: boolean }) {
  if (compact) {
    const absShort = short(Math.abs(amount));
    const spaceIdx = absShort.indexOf(" ");
    const numPart = spaceIdx === -1 ? absShort : absShort.slice(0, spaceIdx);
    const unitPart = spaceIdx === -1 ? "" : absShort.slice(spaceIdx + 1);
    return (
      <span className="inline-flex items-baseline gap-1">
        <span dir="ltr" className="num ltr-isolate">
          {sign}
          {numPart}
        </span>
        {unitPart && <span>{unitPart}</span>}
        <span>تومان</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-baseline gap-1">
      <span dir="ltr" className="num ltr-isolate">
        {sign}
        {Math.round(Math.abs(amount)).toLocaleString("fa-IR")}
      </span>
      <span>تومان</span>
    </span>
  );
}

interface Props {
  s: FinancialSnapshot;
  isOwner?: boolean;
  liquidityOverview?: LiquidityOverview | null;
  liquidityFlows?: LiquidityFlowItem[];
  purchaseCases?: PurchaseCaseView[];
  plannedTransactions?: { id: string; title: string; plannedDate: string; direction: string; amountBase: number | string; status: string }[];
}

type Horizon = 1 | 2 | 3 | 6;
type PlannerTab = "coverage" | "installments" | "purchases" | "scenarios";

export interface CategoryMeta {
  key: string;
  label: string;
  icon: import("@/components/ui/Icon").IconName;
  color?: string;
  bg?: string;
  border?: string;
  badgeBg?: string;
  natureLabel?: string;
}

/**
 * دسته‌بندی خریدهای آینده با توکن‌های بومی سیستم دیزاین توازن/دارینو (Kashi 2.0):
 * بدون استفاده از رنگ‌های بنفش (purple/indigo).
 * تفکیک بصری از طریق کلاس‌های توکن‌محور `.ai-cat-tone-*`، آیکون اختصاصی و برچسب ماهیت مالی انجام می‌شود.
 */
export const KNOWN_PURCHASE_CATEGORIES: Record<
  string,
  {
    label: string;
    icon: import("@/components/ui/Icon").IconName;
    color: string;
    bg: string;
    border: string;
    badgeBg: string;
    natureLabel: string;
  }
> = {
  home: {
    label: "لوازم خانه و جهیزیه",
    icon: "home",
    color: "ai-cat-tone-home ai-cat-icon",
    bg: "ai-cat-tone-home ai-cat-icon",
    border: "border-[var(--border-strong)]",
    badgeBg: "ai-cat-tone-home ai-cat-badge",
    natureLabel: "تجهیزات بادوام",
  },
  ceremony: {
    label: "مراسم عقد و محضر",
    icon: "ring",
    color: "ai-cat-tone-ceremony ai-cat-icon",
    bg: "ai-cat-tone-ceremony ai-cat-icon",
    border: "border-[var(--border-strong)]",
    badgeBg: "ai-cat-tone-ceremony ai-cat-badge",
    natureLabel: "اولویت فاز ۱",
  },
  wedding: {
    label: "طلا و مراسم عروسی",
    icon: "sparkle",
    color: "ai-cat-tone-wedding ai-cat-icon",
    bg: "ai-cat-tone-wedding ai-cat-icon",
    border: "border-[var(--border-strong)]",
    badgeBg: "ai-cat-tone-wedding ai-cat-badge",
    natureLabel: "فاز ۳ · تشریفات و طلا",
  },
  gold: {
    label: "طلا و سرمایه‌گذاری",
    icon: "coins",
    color: "ai-cat-tone-gold ai-cat-icon",
    bg: "ai-cat-tone-gold ai-cat-icon",
    border: "border-[var(--border-strong)]",
    badgeBg: "ai-cat-tone-gold ai-cat-badge",
    natureLabel: "حفظ ارزش سرمایه",
  },
  apparel: {
    label: "پوشاک و ملزومات",
    icon: "shirt",
    color: "ai-cat-tone-apparel ai-cat-icon",
    bg: "ai-cat-tone-apparel ai-cat-icon",
    border: "border-[var(--border-strong)]",
    badgeBg: "ai-cat-tone-apparel ai-cat-badge",
    natureLabel: "ملزومات مصرفی",
  },
  digital: {
    label: "کالای دیجیتال",
    icon: "phone",
    color: "ai-cat-tone-digital ai-cat-icon",
    bg: "ai-cat-tone-digital ai-cat-icon",
    border: "border-[var(--border-strong)]",
    badgeBg: "ai-cat-tone-digital ai-cat-badge",
    natureLabel: "ابزار و تکنولوژی",
  },
  transport: {
    label: "خودرو و حمل‌ونقل",
    icon: "car",
    color: "ai-cat-tone-transport ai-cat-icon",
    bg: "ai-cat-tone-transport ai-cat-icon",
    border: "border-[var(--border-strong)]",
    badgeBg: "ai-cat-tone-transport ai-cat-badge",
    natureLabel: "دارایی مصرفی",
  },
  other: {
    label: "سایر خریدهای احتمالی",
    icon: "gift",
    color: "ai-cat-tone-other ai-cat-icon",
    bg: "ai-cat-tone-other ai-cat-icon",
    border: "border-[var(--border-strong)]",
    badgeBg: "ai-cat-tone-other ai-cat-badge",
    natureLabel: "سایر اقلام",
  },
};

export interface QuickPresetPurchase {
  title: string;
  category: string;
  defaultToman: number;
  icon: import("@/components/ui/Icon").IconName;
}

export const QUICK_SELECTABLE_PURCHASES: QuickPresetPurchase[] = [
  { title: "لوستر پذیرایی", category: "home", defaultToman: 14_000_000, icon: "home" },
  { title: "اتو بخار", category: "home", defaultToman: 4_500_000, icon: "home" },
  { title: "بخاری / سیستم گرمایشی", category: "home", defaultToman: 8_500_000, icon: "home" },
  { title: "جاروبرقی", category: "home", defaultToman: 12_000_000, icon: "home" },
  { title: "پرده سالن پذیرایی", category: "home", defaultToman: 15_000_000, icon: "home" },
  { title: "کنسول و آینه", category: "home", defaultToman: 18_000_000, icon: "home" },
  { title: "کافه بار خانگی", category: "home", defaultToman: 10_000_000, icon: "home" },
  { title: "سرویس خواب کامل", category: "home", defaultToman: 32_000_000, icon: "home" },
  { title: "جاکفشی مدرن", category: "home", defaultToman: 6_500_000, icon: "home" },
  { title: "حلقه طلا / نشان", category: "ceremony", defaultToman: 35_000_000, icon: "ring" },
  { title: "خرید طلای عروس (سرویس)", category: "wedding", defaultToman: 160_000_000, icon: "sparkle" },
  { title: "ست کت‌وشلوار و لباس", category: "apparel", defaultToman: 12_000_000, icon: "shirt" },
  { title: "گوشی / لپ‌تاپ", category: "digital", defaultToman: 45_000_000, icon: "phone" },
];

let purchaseCounter = 0;
function getNextPurchaseId(prefix: string): string {
  purchaseCounter += 1;
  return `${prefix}-${purchaseCounter}`;
}

export interface PurchaseItem {
  id: string;
  title: string;
  category: string;
  categoryLabel?: string;
  estimatedToman: number;
  selected: boolean;
}

const INITIAL_PURCHASES: PurchaseItem[] = [
  // ── مراسم عقد و محضر ──
  { id: "c-dress", title: "لباس دوشیزه", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 10_000_000, selected: true },
  { id: "c-makeup", title: "آرایش دوشیزه", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 12_000_000, selected: true },
  { id: "c-shoes", title: "کفش دوشیزه", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 3_500_000, selected: true },
  { id: "c-flower", title: "دسته گل عقد", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 2_500_000, selected: true },
  { id: "c-ring-bride", title: "حلقه طلا / نشان", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 35_000_000, selected: true },
  { id: "c-ring-groom", title: "حلقه نقره مردانه", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 3_000_000, selected: true },
  { id: "c-photo-notary", title: "عکاسی سالن عقد + محضر + ثبت سیستمی عقد", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 15_000_000, selected: true },
  { id: "c-groom-suit", title: "ست لباس داماد (کفش، شلوار، پیراهن، کمربند)", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 12_000_000, selected: true },
  { id: "c-sweets", title: "شیرینی و پذیرایی عقد", category: "ceremony", categoryLabel: "مراسم عقد", estimatedToman: 5_000_000, selected: true },

  // ── طلا، تالار و عروسی ──
  { id: "w-gold", title: "خرید طلای عروس (سرویس طلا)", category: "wedding", categoryLabel: "طلا و عروسی", estimatedToman: 160_000_000, selected: true },
  { id: "w-hall", title: "تالار عروسی و ورودی سالن", category: "wedding", categoryLabel: "طلا و عروسی", estimatedToman: 70_000_000, selected: true },
  { id: "w-dinner", title: "شام و پذیرایی مراسم عروسی", category: "wedding", categoryLabel: "طلا و عروسی", estimatedToman: 110_000_000, selected: true },
  { id: "w-studio", title: "آتلیه، فیلمبرداری و عکس‌برداری حرفه‌ای", category: "wedding", categoryLabel: "طلا و عروسی", estimatedToman: 45_000_000, selected: true },
  { id: "w-groom-makeup", title: "گریم و اصلاح داماد", category: "wedding", categoryLabel: "طلا و عروسی", estimatedToman: 6_000_000, selected: true },
  { id: "w-groom-wedding-suit", title: "لباس مراسم عروسی داماد", category: "wedding", categoryLabel: "طلا و عروسی", estimatedToman: 20_000_000, selected: true },
  { id: "w-decor", title: "تشریفات و گل‌آرایی ماشین عروس و سالن", category: "wedding", categoryLabel: "طلا و عروسی", estimatedToman: 18_000_000, selected: true },

  // ── لوازم خانگی و تجهیز خانه (جهیزیه) ──
  { id: "h-vacuum", title: "جاروبرقی", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 12_000_000, selected: true },
  { id: "h-heater", title: "بخاری / سیستم گرمایشی", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 8_500_000, selected: true },
  { id: "h-curtain-hall", title: "پرده سالن پذیرایی", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 15_000_000, selected: true },
  { id: "h-curtain-bed", title: "پرده اتاق خواب", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 7_000_000, selected: true },
  { id: "h-iron", title: "اتو بخار", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 4_500_000, selected: true },
  { id: "h-console", title: "کنسول و آینه", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 18_000_000, selected: true },
  { id: "h-shoe-rack", title: "جاکفشی", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 6_500_000, selected: true },
  { id: "h-coffee-bar", title: "کافه بار", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 10_000_000, selected: true },
  { id: "h-chandelier", title: "لوستر پذیرایی و اتاق خواب", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 14_000_000, selected: true },
  { id: "h-bedroom-set", title: "سرویس خواب کامل", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 32_000_000, selected: true },
  { id: "h-cloth-rack", title: "رگال لباس", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 3_500_000, selected: true },
  { id: "h-bride-luggage", title: "چمدان عروس، لباس زیر و ملزومات شخصی", category: "home", categoryLabel: "لوازم خانه و جهیزیه", estimatedToman: 16_000_000, selected: true },
];

export type JobScenario = "unemployed" | "contract_3m" | "contract_renewed" | "stable";

export const HIGH_INFLATION_PRESET_RATES = [
  320_000,
  370_000,
  420_000,
  450_000,
  500_000,
  550_000,
];

export const OWNER_QUICK_QUESTIONS = [
  {
    title: "قرارداد ۳ ماهه و ریسک بیکاری مجدد",
    badge: "امنیت شغلی",
    desc: "برنامه‌ریزی مالی با فرض قرارداد ۳ ماهه و سناریوی اتمام قرارداد بدون تمدید یا تمدید مجدد",
    prompt: "وضعیت شغلی من فعلاً ممکن است یک قرارداد موقت ۳ ماهه باشد و بعد از ۳ ماه ممکن است دوباره بیکار شوم یا تمدید شود. با توجه به کل بدهی ۴۵٫۹ میلیونی، اقساط ۶ ماه آینده (> ۲ م.ت) و هزینه‌های عقد و جهیزیه، چطور تترها و حقوق ۳ ماهه را فازبندی کنم که اگر تمدید نشد به بحران نخورم و تترهایم نسوزد؟",
  },
  {
    title: "سناریوی جهش تتر به ۳۲۰ تا ۵۵۰ هزار تومان",
    badge: "تورم و تتر",
    desc: "بررسی تأثیر صعود قیمت تتر تا سال آینده به ۳۲۰، ۴۲۰ یا ۵۵۰ هزار تومان بر بدهی‌ها و حفظ سرمایه",
    prompt: "ممکن است تا سال آینده قیمت تتر در ایران از ۳۲۰،۰۰۰ تومان فراتر رفته و به ۳۷۰،۰۰۰، ۴۲۰،۰۰۰، ۴۵۰،۰۰۰، ۵۰۰،۰۰۰ یا ۵۵۰،۰۰۰ تومان یا بین این ارقام برسد. این جهش تورمی دلار چه تأثیری بر توان تسویه بدهی ۴۵٫۹ میلیونی و هزینه‌های من دارد و استراتژی بهینه برای زمان‌بندی فروش پله‌ای تتر چیست؟",
  },
  {
    title: "فازبندی خریدهای عقد، جهیزیه و طلا",
    badge: "خریدهای آینده",
    desc: "دسته‌بندی ۲۸ قلم خرید ضروری، تفکیک سرمایه‌گذاری طلا از هزینه‌های مصرفی جشن و تالار",
    prompt: "من در پیش‌رو خریدهای بزرگی (عقد، جهیزیه، لوازم خانه، طلا و مراسم عروسی) دارم. چطور این خریدها را فازبندی کنم تا طلای عروس به عنوان حفظ ارزش دارایی حفظ شود و هزینه‌های مصرفی تالار و تشریفات باعث فروش عجولانه تتر در کف قیمتی نشود؟",
  },
  {
    title: "به‌روزرسانی تحلیل با تغییر درآمد و مخارج",
    badge: "تحلیل پویا",
    desc: "چگونه با دریافت درآمد جدید، تغییر هزینه‌ها یا تغییر نرخ، تحلیل و پیشنهادهای دستیار آپدیت شود؟",
    prompt: "اگر در ماه‌های آینده وضعیت شغلی‌ام تغییر کرد، درآمد جدیدی ایجاد شد یا هزینه‌های غیرمنتظره‌ای اضافه شد، چطور این اطلاعات را به تو بدهم تا تحلیل ترازنامه، صندوق تتر و استراتژی بقای مالی مرا مجدداً به‌روزرسانی کنی؟",
  },
  {
    title: "جبران تترهای مصرف‌شده و مثبت کردن PnL دلاری سبد",
    badge: "جبران تتر و PnL",
    desc: "محاسبه تترهای فروخته‌شده در بیت‌پین برای تنقلات و اقساط، استراتژی بازخرید و مثبت کردن سود دلاری",
    prompt: "تترهایی که تاکنون برای هزینه‌های جاری زندگی، خریدهای روزمره، تنقلات و اقساط فروخته شده و از تومان-بیت‌پین به حساب‌های بانکی منتقل شده را بررسی کن. چطور این تترهای سوخته را جبران کنم و چه برنامه‌ای برای بازخرید آن‌ها داشته باشم؟ همچنین برای سود و زیان تحقق‌نیافته دلاری سبد که هم‌اکنون منفی است، چه استراتژی مهندسی‌شده‌ای پیاده کنم تا در چرخه‌های بعدی مثبت شود؟",
  },
];

export function buildDynamicPlannerQuestions(s: FinancialSnapshot, isOwner: boolean = false) {
  if (isOwner) return OWNER_QUICK_QUESTIONS;

  const accounts = Array.isArray(s?.accounts) ? s.accounts : [];
  const byClass = Array.isArray(s?.netWorth?.byClass) ? s.netWorth.byClass : [];
  const topAssets = Array.isArray(s?.topAssets) ? s.topAssets : [];
  const debts = Array.isArray(s?.debts) ? s.debts : [];

  const actualUsdtHoldings = accounts
    .filter((a) => a && (["USDT", "USDC", "DAI"].includes(a.currency ?? "") || (typeof a.name === "string" && a.name.includes("تتر"))))
    .reduce((sum, a) => sum + (a && a.balance > 0 ? a.balance : 0), 0);
  const stablecoinToman = s?.netWorth?.stablecoinToman ?? 0;
  const hasTether = actualUsdtHoldings > 0 || stablecoinToman > 0;
  const hasCrypto =
    hasTether ||
    byClass.some((c) => c?.name?.includes("رمزارز") || c?.name?.toLowerCase().includes("crypto")) ||
    topAssets.some((a) => a?.className?.includes("رمزارز") || a?.className?.toLowerCase().includes("crypto"));

  const hasGold =
    byClass.some((c) => c?.name?.includes("طلا") || c?.name?.toLowerCase().includes("gold")) ||
    topAssets.some((a) => a?.className?.includes("طلا") || a?.className?.toLowerCase().includes("gold"));

  const hasStocks =
    byClass.some((c) => c?.name?.includes("سهام") || c?.name?.includes("بورس") || c?.name?.toLowerCase().includes("stock")) ||
    topAssets.some((a) => a?.className?.includes("سهام") || a?.className?.includes("بورس") || a?.className?.toLowerCase().includes("stock"));

  const hasDebts = debts.length > 0 || (s?.netWorth?.totalDebtToman ?? 0) > 0;
  const avgIncome = s?.cashflow?.avgMonthlyIncomeToman ?? 0;
  const hasIncome = avgIncome > 0 || (s?.cashflow?.currentMonth?.incomeToman ?? 0) > 0;

  const questions = [];

  if (hasTether || hasCrypto) {
    questions.push({
      title: "برنامه‌ریزی صندوق تتر و تاب‌آوری نقدینگی",
      badge: "صندوق تتر",
      desc: "تحلیل پوشش هزینه‌های ماهانه و تعهدات بر اساس موجودی نقد و استیبل‌کوین",
      prompt: "بر اساس موجودی نقدینگی بانک، صرافی و تتر و هزینه‌های جاری، نقدینگی من تا چند ماه پاسخگوی مخارج است و چه زمان‌بندی برای تبدیل پله‌ای تتر به تومان پیشنهاد می‌کنی؟",
    });
  } else {
    questions.push({
      title: "برنامه‌ریزی نقدینگی بانکی و تاب‌آوری مالی",
      badge: "جریان نقدینگی",
      desc: "تحلیل پوشش هزینه‌های ماهانه و تعهدات بر اساس موجودی حساب‌های بانکی",
      prompt: "بر اساس موجودی حساب‌های بانکی و هزینه‌های جاری، نقدینگی ریالی من تا چند ماه پاسخگوی مخارج است و چگونه می‌توانم تاب‌آوری مالی‌ام را افزایش دهم؟",
    });
    questions.push({
      title: "ساخت صندوق اضطراری و سپر مالی",
      badge: "صندوق اضطراری",
      desc: "راهکار تامین ۳ تا ۶ ماه مخارج ضروری در حساب‌های بانکی برای آرامش فکری",
      prompt: "با توجه به مخارج ماهانه و نقدینگی در دسترس من، چطور یک صندوق اضطراری ۳ تا ۶ ماهه در حساب‌های بانکی ایجاد کنم که در برابر شوک‌های ناگهانی مالی در امان باشم؟",
    });
  }

  if (hasDebts) {
    questions.push({
      title: "مدیریت تسویه بدهی‌ها و اقساط",
      badge: "بدهی و اقساط",
      desc: "مقایسه تسویه یکجای بدهی در برابر پرداخت پله‌ای اقساط سررسیددار",
      prompt: "با توجه به بدهی‌ها و اقساط پیش‌رو، آیا تسویه کامل یکجا برای وضعیت مالی من مناسب‌تر است یا پرداخت پله‌ای در موعد سررسید؟ لطفاً ریسک‌های هر دو حالت را تحلیل کن.",
    });
  }

  if (hasTether || hasCrypto) {
    questions.push({
      title: "پوشش ریسک تورم و نوسان نرخ ارز",
      badge: "پوشش تورم",
      desc: "تاثیر جهش‌های قیمتی ارز بر هزینه‌ها و نحوه تبدیل بهینه تتر به تومان",
      prompt: "اگر نرخ ارز و تورم در ماه‌های آینده افزایش یابد، چه تاثیری بر هزینه‌ها و ارزش بدهی‌های من خواهد داشت و زمان‌بندی بهینه برای تبدیل دارایی‌های تتری به تومان چیست؟",
    });
  } else if (hasGold) {
    questions.push({
      title: "پوشش تورم با طلا و دارایی‌های امن",
      badge: "طلا و تورم",
      desc: "بررسی نقش ذخایر طلا در حفظ ارزش پول و شرایط تبدیل احتمالی به نقدینگی",
      prompt: "با توجه به دارایی‌های طلای من، در شرایط تورمی چه سهمی از دارایی‌ها باید در طلا باقی بماند و آیا تبدیل طلا برای مخارج ضروری پیشنهاد می‌شود؟",
    });
  } else if (hasStocks) {
    questions.push({
      title: "مدیریت ریسک سبد سهام در برابر تورم",
      badge: "بازار سرمایه",
      desc: "بررسی بازدهی سبد بورسی و استراتژی نقدشوندگی در صورت نیاز نقدی",
      prompt: "پورتفوی سهام من در برابر تورم چه عملکردی دارد و در صورت نیاز به نقدینگی، چه استراتژی خروج یا کسب سود تقسیمی را پیشنهاد می‌دهی؟",
    });
  } else {
    questions.push({
      title: "پوشش تورم با پس‌انداز و سرمایه‌گذاری کم‌ریسک",
      badge: "پوشش تورم",
      desc: "روش‌های حفظ قدرت خرید نقدینگی در شرایط تورمی بدون ورود به بازارهای پرریسک",
      prompt: "با توجه به اینکه در بازارهای پرریسک فعال نیستم، چطور قدرت خرید پس‌انداز ریالی و درآمد ماهانه‌ام را در برابر تورم حفظ کنم؟",
    });
  }

  if (hasIncome) {
    questions.push({
      title: "بودجه‌بندی هوشمند درآمد و پس‌انداز",
      badge: "بودجه‌بندی",
      desc: "فرمول بهینه تقسیم درآمد ماهانه میان مخارج، پس‌انداز و اهداف مالی",
      prompt: "چگونه جریان ورودی درآمد ماهانه‌ام را برای مخارج جاری، پس‌انداز و خریدهای آینده بودجه‌بندی کنم تا همیشه مازاد نقدی پایدار داشته باشم؟",
    });
  }

  questions.push({
    title: "فازبندی و بودجه‌بندی خریدهای پیش‌رو",
    badge: "خریدهای آینده",
    desc: "برنامه‌ریزی خرید اقلام ضروری و سرمایه‌ای بدون ایجاد کسری نقدینگی",
    prompt: "چطور خریدهای پیش‌بینی‌شده‌ام را فازبندی و اولویت‌بندی کنم تا هزینه‌های جاری با فشار نقدینگی مواجه نشوند و ارزش سرمایه حفظ شود؟",
  });

  questions.push({
    title: "به‌روزرسانی تحلیل با تغییر درآمد و مخارج",
    badge: "تحلیل پویا",
    desc: "چگونه با دریافت درآمد جدید یا تغییر هزینه‌ها، تحلیل و پیشنهادهای دستیار آپدیت شود؟",
    prompt: "اگر در ماه‌های آینده وضعیت شغلی‌ام تغییر کرد، درآمد جدیدی ایجاد شد یا هزینه‌های غیرمنتظره‌ای اضافه شد، چطور این اطلاعات را به تو بدهم تا تحلیل ترازنامه و جریان نقدینگی مرا مجدداً به‌روزرسانی کنی؟",
  });

  return questions;
}

export const GENERAL_QUICK_QUESTIONS = [
  {
    title: "برنامه‌ریزی نقدینگی و تاب‌آوری",
    badge: "جریان نقدینگی",
    desc: "تحلیل پوشش هزینه‌های ماهانه و تعهدات بر اساس موجودی نقد و درآمد",
    prompt: "بر اساس موجودی نقدینگی بانک و هزینه‌های جاری، نقدینگی من تا چند ماه پاسخگوی مخارج است و چگونه می‌توانم تاب‌آوری مالی‌ام را افزایش دهم؟",
  },
  {
    title: "مدیریت تسویه بدهی‌ها و اقساط",
    badge: "بدهی و اقساط",
    desc: "مقایسه تسویه یکجای بدهی در برابر پرداخت پله‌ای اقساط سررسیددار",
    prompt: "با توجه به بدهی‌ها و اقساط پیش‌رو، آیا تسویه کامل یکجا برای وضعیت مالی من مناسب‌تر است یا پرداخت پله‌ای در موعد سررسید؟ لطفاً ریسک‌های هر دو حالت را تحلیل کن.",
  },
  {
    title: "پوشش ریسک تورم و مدیریت دارایی‌ها",
    badge: "پوشش تورم",
    desc: "تاثیر تورم بر هزینه‌ها و نحوه حفظ ارزش دارایی‌ها",
    prompt: "اگر تورم در ماه‌های آینده افزایش یابد، چه تاثیری بر هزینه‌ها و ارزش بدهی‌های من خواهد داشت و بهترین استراتژی مالی چیست؟",
  },
  {
    title: "فازبندی و بودجه‌بندی خریدهای پیش‌رو",
    badge: "خریدهای آینده",
    desc: "برنامه‌ریزی خرید اقلام ضروری و سرمایه‌ای بدون ایجاد کسری نقدینگی",
    prompt: "چطور خریدهای پیش‌بینی‌شده‌ام را فازبندی و اولویت‌بندی کنم تا هزینه‌های جاری با فشار نقدینگی مواجه نشوند و ارزش سرمایه حفظ شود؟",
  },
  {
    title: "به‌روزرسانی تحلیل با تغییر درآمد و مخارج",
    badge: "تحلیل پویا",
    desc: "چگونه با دریافت درآمد جدید یا تغییر هزینه‌ها، تحلیل و پیشنهادهای دستیار آپدیت شود؟",
    prompt: "اگر در ماه‌های آینده وضعیت شغلی‌ام تغییر کرد، درآمد جدیدی ایجاد شد یا هزینه‌های غیرمنتظره‌ای اضافه شد، چطور این اطلاعات را به تو بدهم تا تحلیل ترازنامه و جریان نقدینگی مرا مجدداً به‌روزرسانی کنی؟",
  },
  {
    title: "بهینه‌سازی بازدهی و سودآوری دارایی‌ها",
    badge: "سرمایه‌گذاری",
    desc: "استراتژی مدیریت ریسک، حفظ ارزش دارایی‌ها و سودآوری پایدار",
    prompt: "وضعیت سبد دارایی‌های مرا بررسی کن. چه استراتژی‌ای پیاده کنم تا در نوسانات بازار سودآوری دارایی‌ها حفظ و تقویت شود؟",
  },
];

export const ASSISTANT_QUICK_QUESTIONS = OWNER_QUICK_QUESTIONS;

const PURCHASES_STORAGE_KEY = "tavazon:cashloop:purchases";
const INCLUDE_PURCHASES_STORAGE_KEY = "tavazon:cashloop:includePurchases";
const CASHLOOP_STORAGE_EVENT = "tavazon:cashloop:storage";
const EMPTY_PURCHASES: PurchaseItem[] = [];

let cachedPurchasesRaw: string | null | undefined = undefined;
let cachedPurchasesValue: PurchaseItem[] = EMPTY_PURCHASES;

function subscribeCashloopStorage(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === PURCHASES_STORAGE_KEY || e.key === INCLUDE_PURCHASES_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CASHLOOP_STORAGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CASHLOOP_STORAGE_EVENT, listener);
  };
}

function getPurchasesSnapshot(): PurchaseItem[] {
  if (typeof window === "undefined") return EMPTY_PURCHASES;
  try {
    const raw = window.localStorage.getItem(PURCHASES_STORAGE_KEY);
    if (raw === cachedPurchasesRaw) return cachedPurchasesValue;
    cachedPurchasesRaw = raw;
    if (!raw) {
      cachedPurchasesValue = EMPTY_PURCHASES;
      return cachedPurchasesValue;
    }
    const parsed = JSON.parse(raw);
    cachedPurchasesValue = Array.isArray(parsed) ? (parsed as PurchaseItem[]) : EMPTY_PURCHASES;
    return cachedPurchasesValue;
  } catch {
    return EMPTY_PURCHASES;
  }
}

function getPurchasesServerSnapshot(): PurchaseItem[] {
  return EMPTY_PURCHASES;
}

function getIncludePurchasesSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(INCLUDE_PURCHASES_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

function getIncludePurchasesServerSnapshot(): boolean {
  return true;
}

const JOB_SCENARIO_OPTIONS: {
  key: JobScenario;
  title: string;
  shortLabel: string;
  desc: string;
  tone: "rose" | "amber" | "cobalt" | "mint";
  icon: import("@/components/ui/Icon").IconName;
}[] = [
  {
    key: "unemployed",
    title: "بدون شغل فعلی",
    shortLabel: "بدون شغل",
    desc: "اتکای کامل به موجودی نقد و صندوق تتر",
    tone: "rose",
    icon: "shield",
  },
  {
    key: "contract_3m",
    title: "قرارداد ۳ ماهه",
    shortLabel: "قرارداد ۳ ماهه",
    desc: "پوشش موقت با ریسک بیکاری پس از اتمام",
    tone: "amber",
    icon: "clock",
  },
  {
    key: "contract_renewed",
    title: "قرارداد با تمدید",
    shortLabel: "تمدید قرارداد",
    desc: "تمدید دوره‌ای و جریان نقدی مستمرتر",
    tone: "cobalt",
    icon: "refresh",
  },
  {
    key: "stable",
    title: "استخدام دائم",
    shortLabel: "استخدام دائم",
    desc: "جریان حقوقی پایدار در کل افق برنامه",
    tone: "mint",
    icon: "briefcase",
  },
];

export default function CashLoopPlanner({
  s,
  isOwner = false,
  liquidityOverview = null,
  liquidityFlows = [],
  purchaseCases = [],
  plannedTransactions = [],
}: Props) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const lastRefreshAtRef = useRef<number>(0);

  const handleLiveRefresh = () => {
    lastRefreshAtRef.current = Date.now();
    startRefresh(() => {
      router.refresh();
    });
  };

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastRefreshAtRef.current > 30_000) {
        lastRefreshAtRef.current = now;
        startRefresh(() => {
          router.refresh();
        });
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [router]);

  // ── Active Planner Sub-Tab ──
  const [activeTab, setActiveTab] = useState<PlannerTab>("coverage");
  const [excludedDbIds, setExcludedDbIds] = useState<string[]>([]);
  const toggleDbPurchase = (id: string) => {
    setExcludedDbIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // ── Existing accounts & liquid positions (live DB, free bank after cheques/earmarks) ──
  const bankToman = liquidityOverview ? Number(liquidityOverview.freeBankToman || 0) : (s?.netWorth?.availableCashToman ?? 0);
  const pendingChequesToman = liquidityOverview ? Number(liquidityOverview.pendingIssuedChequesToman || 0) : 0;
  const earmarkedToman = liquidityOverview ? Number(liquidityOverview.earmarkedToman || 0) : 0;
  const reservedBankToman = pendingChequesToman + earmarkedToman;
  const exchangeToman = liquidityOverview ? Number(liquidityOverview.totalExchangeToman || 0) : (s?.netWorth?.exchangeTomanToman ?? 0);
  const stablecoinToman = liquidityOverview ? Number(liquidityOverview.totalStablecoinToman || 0) : (s?.netWorth?.stablecoinToman ?? 0);
  const ovRate = liquidityOverview ? Number(liquidityOverview.rateIrtPerUsd || 0) : 0;
  const baseRate = ovRate > 0 ? ovRate : s?.usdToToman && s.usdToToman > 0 ? s.usdToToman : 70000;

  const accounts = Array.isArray(s?.accounts) ? s.accounts : [];
  const bankAccounts = accounts.filter(
    (a) => a && (a.kind === "bank" || (["IRT", "IRR"].includes(a.currency ?? "") && a.kind !== "exchange")),
  );
  const stablecoinAccounts = accounts.filter(
    (a) =>
      a &&
      (["USDT", "USDC", "DAI"].includes(a.currency ?? "") ||
        (typeof a.name === "string" && a.name.includes("تتر"))),
  );

  const actualUsdtHoldings = stablecoinAccounts.reduce((sum, a) => sum + (a && a.balance > 0 ? a.balance : 0), 0);
  const totalUsdt = actualUsdtHoldings > 0 ? Math.round(actualUsdtHoldings) : Math.round(stablecoinToman / Math.max(1, baseRate));

  const hasTether = actualUsdtHoldings > 0 || stablecoinToman > 0;
  const hasCrypto =
    hasTether ||
    (s?.netWorth?.byClass ?? []).some((c) => c?.name?.includes("رمزارز") || c?.name?.toLowerCase().includes("crypto")) ||
    (s?.topAssets ?? []).some((a) => a?.className?.includes("رمزارز") || a?.className?.toLowerCase().includes("crypto"));
  const hasTetherOrCrypto = hasTether || hasCrypto;

  const quickQuestions = useMemo(() => buildDynamicPlannerQuestions(s, isOwner), [s, isOwner]);

  // Debts details (purely from live snapshot)
  const debtsList = Array.isArray(s?.debts) ? s.debts : [];
  const totalDebtFromNetWorth = s?.netWorth?.totalDebtToman ?? 0;
  const totalDebtFromDebts = debtsList.reduce((sum, d) => sum + (d?.outstandingToman ?? 0), 0);
  const totalOutstandingDebt = Math.max(totalDebtFromNetWorth, totalDebtFromDebts);

  const defaultMonthlyExpense =
    s?.cashflow?.avgMonthlyExpenseToman && s.cashflow.avgMonthlyExpenseToman > 0
      ? s.cashflow.avgMonthlyExpenseToman
      : s?.cashflow?.currentMonth?.expenseToman && s.cashflow.currentMonth.expenseToman > 0
        ? s.cashflow.currentMonth.expenseToman
        : 18_000_000;

  const avgMonthlyIncome = s?.cashflow?.avgMonthlyIncomeToman ?? s?.cashflow?.currentMonth?.incomeToman ?? 0;
  const netMonthlyCashflow = avgMonthlyIncome - defaultMonthlyExpense;

  // ── Interactive user controls ──
  const [horizon, setHorizon] = useState<Horizon>(6);
  const [monthlyExpense, setMonthlyExpense] = useState<number>(defaultMonthlyExpense);
  const [rate, setRate] = useState<number>(baseRate);
  const [bufferPct, setBufferPct] = useState<number>(5);
  const [tradingPortionPct, setTradingPortionPct] = useState<number>(10);
  const [flowCreating, setFlowCreating] = useState(false);
  const [flowNotice, setFlowNotice] = useState<string | null>(null);

  // ── Debt Strategy ──
  const [debtStrategy, setDebtStrategy] = useState<"schedule" | "full">("schedule");

  // ── Job Scenario Controls (derived from live employment profile) ──
  const empStatus = s?.employment?.status;
  const initialJobScenario: JobScenario =
    empStatus === "unemployed"
      ? "unemployed"
      : empStatus === "temporary_contract"
        ? "contract_3m"
        : empStatus === "stable" || empStatus === "self_employed"
          ? "stable"
          : avgMonthlyIncome > 0
            ? "stable"
            : "unemployed";
  const liveSalary =
    s?.employment?.activeMonthlyIncomeToman && s.employment.activeMonthlyIncomeToman > 0
      ? s.employment.activeMonthlyIncomeToman
      : avgMonthlyIncome > 0
        ? Math.round(avgMonthlyIncome)
        : 25_000_000;

  const [jobScenario, setJobScenario] = useState<JobScenario>(initialJobScenario);
  const [contractMonths, setContractMonths] = useState<number>(3);
  const [monthlySalary, setMonthlySalary] = useState<number>(liveSalary);
  const [customQuestion, setCustomQuestion] = useState("");

  // همگام‌سازی پارامترهای پایه با رفرش داده‌های سرور (بدون setState در useEffect)
  const [prevDefaultMonthlyExpense, setPrevDefaultMonthlyExpense] = useState<number>(defaultMonthlyExpense);
  if (defaultMonthlyExpense !== prevDefaultMonthlyExpense) {
    setPrevDefaultMonthlyExpense(defaultMonthlyExpense);
    setMonthlyExpense(defaultMonthlyExpense);
  }

  const [prevBaseRate, setPrevBaseRate] = useState<number>(baseRate);
  if (baseRate !== prevBaseRate) {
    setPrevBaseRate(baseRate);
    setRate(baseRate);
  }

  const [prevInitialJobScenario, setPrevInitialJobScenario] = useState<JobScenario>(initialJobScenario);
  if (initialJobScenario !== prevInitialJobScenario) {
    setPrevInitialJobScenario(initialJobScenario);
    setJobScenario(initialJobScenario);
  }

  const [prevLiveSalary, setPrevLiveSalary] = useState<number>(liveSalary);
  if (liveSalary !== prevLiveSalary) {
    setPrevLiveSalary(liveSalary);
    setMonthlySalary(liveSalary);
  }

  // ── Future Purchases (ذخیره در localStorage با useSyncExternalStore) ──
  const purchases = useSyncExternalStore(
    subscribeCashloopStorage,
    getPurchasesSnapshot,
    getPurchasesServerSnapshot,
  );
  const includePurchases = useSyncExternalStore(
    subscribeCashloopStorage,
    getIncludePurchasesSnapshot,
    getIncludePurchasesServerSnapshot,
  );

  const setPurchases = (updater: PurchaseItem[] | ((prev: PurchaseItem[]) => PurchaseItem[])) => {
    if (typeof window === "undefined") return;
    const current = getPurchasesSnapshot();
    const next = typeof updater === "function" ? updater(current) : updater;
    try {
      window.localStorage.setItem(PURCHASES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // نادیده گرفتن خطای حافظه محلی
    }
    window.dispatchEvent(new Event(CASHLOOP_STORAGE_EVENT));
  };

  const setIncludePurchases = (next: boolean) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(INCLUDE_PURCHASES_STORAGE_KEY, String(next));
    } catch {
      // نادیده گرفتن خطای حافظه محلی
    }
    window.dispatchEvent(new Event(CASHLOOP_STORAGE_EVENT));
  };
  const [purchaseFilter, setPurchaseFilter] = useState<string>("all");
  const [newTitle, setNewTitle] = useState("");
  const [newAmount, setNewAmount] = useState<number>(10_000_000);
  const [newCategory, setNewCategory] = useState<string>("home");
  const [selectedPresetTitle, setSelectedPresetTitle] = useState<string | null>(null);

  // Inline editing state
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState<number>(0);
  const [editCategory, setEditCategory] = useState<string>("home");

  // ── Obligations within selected horizon (including overdue) ──
  const today = s?.asOf || todayIso();
  const horizonEnd = addMonthsIso(today, horizon);
  const maxDays = daysUntilIso(horizonEnd, today);

  const closedBudgetTitles = s?.closedBudgetTitles;
  const budgetDetails = s?.budgetDetails;
  const plannedOutflows = s?.plannedOutflows;
  const purchaseDecisions = s?.purchaseDecisions;

  // ── Completed / Inactive Budgets & Purchases Exclusion + Live DB Sync ──
  const completedTitlesSet = useMemo(() => {
    const set = new Set<string>();
    for (const t of closedBudgetTitles ?? []) {
      const norm = normalizePurchaseTitle(t);
      if (norm) set.add(norm);
    }
    for (const c of purchaseCases) {
      const isClosedCase =
        c.budgetPlanStatus === "completed" ||
        c.budgetPlanStatus === "cancelled" ||
        c.purchaseStatus === "fully_paid" ||
        c.purchaseStatus === "purchased" ||
        c.purchaseStatus === "returned";
      if (isClosedCase && c.title) {
        const norm = normalizePurchaseTitle(c.title);
        if (norm) set.add(norm);
      }
    }
    const CLOSED_DECISION_STATUSES = new Set([
      "bought",
      "purchased",
      "completed",
      "cancelled",
      "skipped",
      "rejected",
      "archived",
      "paid",
    ]);
    for (const d of purchaseDecisions ?? []) {
      if (CLOSED_DECISION_STATUSES.has(String(d.status || "").toLowerCase()) && d.title) {
        const norm = normalizePurchaseTitle(d.title);
        if (norm) set.add(norm);
      }
    }
    for (const pt of plannedTransactions) {
      if ((pt.status === "executed" || pt.status === "cancelled") && pt.title) {
        const norm = normalizePurchaseTitle(pt.title);
        if (norm) set.add(norm);
      }
    }
    return set;
  }, [closedBudgetTitles, purchaseDecisions, purchaseCases, plannedTransactions]);

  const availableQuickPresets = useMemo(
    () => QUICK_SELECTABLE_PURCHASES.filter((preset) => !completedTitlesSet.has(normalizePurchaseTitle(preset.title))),
    [completedTitlesSet],
  );

  const activePersonalPurchases = useMemo(
    () => purchases.filter((p) => !completedTitlesSet.has(normalizePurchaseTitle(p.title))),
    [purchases, completedTitlesSet],
  );

  const hiddenCompletedCount = purchases.length - activePersonalPurchases.length;

  const activeDbPurchases = useMemo(() => {
    const items: {
      id: string;
      title: string;
      remainingToman: number;
      sourceLabel: string;
      sourceTone: "cobalt" | "mint" | "amber" | "emerald";
      category: string;
      metaText: string;
    }[] = [];
    const seenBudgetIds = new Set<string>();
    const seenTitles = new Set<string>();

    for (const c of purchaseCases) {
      const isClosedCase =
        c.budgetPlanStatus === "completed" ||
        c.budgetPlanStatus === "cancelled" ||
        c.purchaseStatus === "fully_paid" ||
        c.purchaseStatus === "purchased" ||
        c.purchaseStatus === "returned";
      if (isClosedCase) continue;
      if (c.budgetId) seenBudgetIds.add(c.budgetId);
      const norm = normalizePurchaseTitle(c.title);
      if (norm) seenTitles.add(norm);
      const est = Number(c.estimatedToman || 0);
      const paid = Number(c.totalCashPaidToman || 0);
      const rem = Math.max(0, Math.round(est - paid));
      if (rem <= 0) continue;
      items.push({
        id: `case-${c.id}`,
        title: c.title,
        remainingToman: rem,
        sourceLabel: "پرونده خرید فعال",
        sourceTone: "cobalt",
        category: "home",
        metaText: paid > 0 ? `پرداخت‌شده: ${short(paid)} ت` : "در حال تأمین مالی",
      });
    }

    for (const b of budgetDetails ?? []) {
      if (b.periodEnd && b.periodEnd < today) continue;
      if (seenBudgetIds.has(b.id)) continue;
      const activeSubItems = (b.items ?? []).filter((it) => it.amountToman > 0 && it.spentToman < it.amountToman);
      if (activeSubItems.length > 0) {
        for (const it of activeSubItems) {
          const norm = normalizePurchaseTitle(it.title);
          if (completedTitlesSet.has(norm) || seenTitles.has(norm)) continue;
          if (norm) seenTitles.add(norm);
          const rem = Math.max(0, Math.round(it.amountToman - it.spentToman));
          if (rem <= 0) continue;
          items.push({
            id: `budget-item-${it.id}`,
            title: it.title,
            remainingToman: rem,
            sourceLabel: `بودجه «${b.name}»`,
            sourceTone: "mint",
            category: "home",
            metaText: it.spentToman > 0 ? `مصرف‌شده: ${short(it.spentToman)} ت` : "بودجه فعال",
          });
        }
      } else {
        const norm = normalizePurchaseTitle(b.name);
        if (completedTitlesSet.has(norm) || seenTitles.has(norm)) continue;
        const rem = Math.max(0, Math.round(b.limitToman - b.spentToman));
        if (rem <= 0) continue;
        if (norm) seenTitles.add(norm);
        items.push({
          id: `budget-${b.id}`,
          title: b.name,
          remainingToman: rem,
          sourceLabel: "بودجه فعال",
          sourceTone: "mint",
          category: "home",
          metaText: b.spentToman > 0 ? `مصرف‌شده: ${short(b.spentToman)} ت` : "سقف فعال دوره",
        });
      }
    }

    const outflowSource = Array.isArray(plannedOutflows) && plannedOutflows.length > 0 ? plannedOutflows : null;
    if (outflowSource) {
      for (const pt of outflowSource) {
        if (pt.status !== "pending" || (pt.plannedDate && pt.plannedDate > horizonEnd)) continue;
        const norm = normalizePurchaseTitle(pt.title);
        if (completedTitlesSet.has(norm) || seenTitles.has(norm)) continue;
        const rem = Math.max(0, Math.round(pt.amountToman));
        if (rem <= 0) continue;
        if (norm) seenTitles.add(norm);
        items.push({
          id: `planned-${pt.id}`,
          title: pt.title,
          remainingToman: rem,
          sourceLabel: "تراکنش برنامه‌ریزی‌شده",
          sourceTone: "amber",
          category: "other",
          metaText: pt.plannedDate ? `موعد: ${formatShortDate(pt.plannedDate)}` : "در انتظار اجرا",
        });
      }
    } else {
      for (const pt of plannedTransactions) {
        if (pt.direction !== "outflow" || pt.status !== "pending") continue;
        if (pt.plannedDate && pt.plannedDate > horizonEnd) continue;
        const norm = normalizePurchaseTitle(pt.title);
        if (completedTitlesSet.has(norm) || seenTitles.has(norm)) continue;
        const rem = Math.max(0, Math.round(Number(pt.amountBase || 0)));
        if (rem <= 0) continue;
        if (norm) seenTitles.add(norm);
        items.push({
          id: `planned-${pt.id}`,
          title: pt.title,
          remainingToman: rem,
          sourceLabel: "تراکنش برنامه‌ریزی‌شده",
          sourceTone: "amber",
          category: "other",
          metaText: pt.plannedDate ? `موعد: ${formatShortDate(pt.plannedDate)}` : "در انتظار اجرا",
        });
      }
    }

    const ACTIVE_DECISION_STATUSES = new Set(["pending", "planned", "considering", "approved", "active"]);
    for (const d of purchaseDecisions ?? []) {
      const st = String(d.status || "pending").toLowerCase();
      if (!ACTIVE_DECISION_STATUSES.has(st)) continue;
      if (d.plannedDate && d.plannedDate > horizonEnd) continue;
      const norm = normalizePurchaseTitle(d.title);
      if (completedTitlesSet.has(norm) || seenTitles.has(norm)) continue;
      const rem = Math.max(0, Math.round(d.estimatedToman || 0));
      if (rem <= 0) continue;
      if (norm) seenTitles.add(norm);
      items.push({
        id: `decision-${d.id}`,
        title: d.title,
        remainingToman: rem,
        sourceLabel: "مشاور خرید",
        sourceTone: "emerald",
        category: "other",
        metaText: d.plannedDate ? `زمان‌بندی: ${formatShortDate(d.plannedDate)}` : "تصمیم فعال",
      });
    }

    return items;
  }, [purchaseCases, budgetDetails, plannedOutflows, purchaseDecisions, plannedTransactions, today, horizonEnd, completedTitlesSet]);

  const dynamicCategories = useMemo(() => {
    const map = new Map<
      string,
      {
        label: string;
        icon: import("@/components/ui/Icon").IconName;
        color: string;
        bg: string;
        border: string;
        badgeBg: string;
        natureLabel: string;
        count: number;
        totalToman: number;
      }
    >();
    for (const p of activePersonalPurchases) {
      const meta = KNOWN_PURCHASE_CATEGORIES[p.category];
      const label = meta?.label ?? p.categoryLabel ?? p.category;
      const icon = meta?.icon ?? "gift";
      const color = meta?.color ?? "ai-cat-tone-other ai-cat-icon";
      const bg = meta?.bg ?? "ai-cat-tone-other ai-cat-icon";
      const border = meta?.border ?? "border-[var(--border-strong)]";
      const badgeBg = meta?.badgeBg ?? "ai-cat-tone-other ai-cat-badge";
      const natureLabel = meta?.natureLabel ?? "سایر اقلام";
      const existing = map.get(p.category) ?? { label, icon, color, bg, border, badgeBg, natureLabel, count: 0, totalToman: 0 };
      existing.count += 1;
      if (p.selected) existing.totalToman += p.estimatedToman;
      map.set(p.category, existing);
    }
    return Array.from(map.entries()).map(([key, data]) => ({ key, ...data }));
  }, [activePersonalPurchases]);

  const visiblePurchases = useMemo(() => {
    if (purchaseFilter === "all") return activePersonalPurchases;
    return activePersonalPurchases.filter((p) => p.category === purchaseFilter);
  }, [activePersonalPurchases, purchaseFilter]);

  const totalSelectedPersonalPurchasesToman = useMemo(() => {
    return activePersonalPurchases.filter((p) => p.selected).reduce((sum, p) => sum + p.estimatedToman, 0);
  }, [activePersonalPurchases]);

  const totalSelectedDbPurchasesToman = useMemo(() => {
    return activeDbPurchases
      .filter((item) => !excludedDbIds.includes(item.id))
      .reduce((sum, item) => sum + item.remainingToman, 0);
  }, [activeDbPurchases, excludedDbIds]);

  const totalSelectedPurchasesToman = totalSelectedPersonalPurchasesToman + totalSelectedDbPurchasesToman;

  const selectedPurchasesCount = useMemo(
    () =>
      activePersonalPurchases.filter((p) => p.selected).length +
      activeDbPurchases.filter((item) => !excludedDbIds.includes(item.id)).length,
    [activePersonalPurchases, activeDbPurchases, excludedDbIds],
  );

  const togglePurchase = (id: string) => {
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p)));
  };

  const updatePurchaseAmount = (id: string, amount: number) => {
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, estimatedToman: Math.max(0, amount) } : p)));
  };

  const startEditPurchase = (item: PurchaseItem) => {
    setEditingPurchaseId(item.id);
    setEditTitle(item.title);
    setEditAmount(item.estimatedToman);
    setEditCategory(item.category);
  };

  const saveEditPurchase = () => {
    if (!editingPurchaseId || !editTitle.trim()) return;
    setPurchases((prev) =>
      prev.map((p) => {
        if (p.id !== editingPurchaseId) return p;
        const meta = KNOWN_PURCHASE_CATEGORIES[editCategory];
        return {
          ...p,
          title: editTitle.trim(),
          estimatedToman: Math.max(0, editAmount),
          category: editCategory,
          categoryLabel: meta?.label ?? editCategory,
        };
      }),
    );
    setEditingPurchaseId(null);
  };

  const cancelEditPurchase = () => {
    setEditingPurchaseId(null);
  };

  const deletePurchase = (id: string) => {
    setPurchases((prev) => prev.filter((p) => p.id !== id));
    if (editingPurchaseId === id) setEditingPurchaseId(null);
  };

  const resetPurchases = () => {
    setPurchases([]);
    setEditingPurchaseId(null);
    setSelectedPresetTitle(null);
  };

  const addNewPurchase = () => {
    if (!newTitle.trim()) return;
    const meta = KNOWN_PURCHASE_CATEGORIES[newCategory];
    const newItem: PurchaseItem = {
      id: getNextPurchaseId("custom"),
      title: newTitle.trim(),
      category: newCategory,
      categoryLabel: meta?.label ?? newCategory,
      estimatedToman: newAmount,
      selected: true,
    };
    setPurchases((prev) => [newItem, ...prev]);
    setNewTitle("");
    setSelectedPresetTitle(null);
  };

  const addQuickPreset = (preset: QuickPresetPurchase) => {
    const meta = KNOWN_PURCHASE_CATEGORIES[preset.category];
    const newItem: PurchaseItem = {
      id: getNextPurchaseId("preset"),
      title: preset.title,
      category: preset.category,
      categoryLabel: meta?.label ?? preset.category,
      estimatedToman: preset.defaultToman,
      selected: true,
    };
    setPurchases((prev) => [newItem, ...prev]);
  };

  const selectQuickPreset = (preset: QuickPresetPurchase) => {
    setNewTitle(preset.title);
    setNewAmount(preset.defaultToman);
    setNewCategory(preset.category);
    setSelectedPresetTitle(preset.title);
  };
  const obligationsInWindow = useMemo(() => {
    const upcoming = Array.isArray(s?.obligations?.upcoming) ? s.obligations.upcoming : [];
    return upcoming.filter((u) => {
      if (!u || !u.date) return false;
      const days = daysUntilIso(u.date, today);
      return days <= maxDays;
    });
  }, [s, today, maxDays]);

  const scheduledInstallmentsToman = useMemo(() => {
    return obligationsInWindow.reduce((acc, u) => acc + (u.toman || 0), 0);
  }, [obligationsInWindow]);

  const activeDebtBurdenToman = debtStrategy === "full" ? totalOutstandingDebt : scheduledInstallmentsToman;

  // ── Base Scenario Calculations ──
  const totalLivingToman = monthlyExpense * horizon;
  const purchasesToman = includePurchases ? totalSelectedPurchasesToman : 0;
  const baseNeedToman = totalLivingToman + activeDebtBurdenToman + purchasesToman;
  const bufferToman = Math.round(baseNeedToman * (bufferPct / 100));
  const grossNeedToman = baseNeedToman + bufferToman;

  const readyToman = bankToman + exchangeToman;
  const deficitTomanBase = Math.max(0, grossNeedToman - readyToman);
  const neededUsdtBase = deficitTomanBase > 0 ? Math.ceil(deficitTomanBase / Math.max(1, rate)) : 0;
  const remainingUsdtBase = Math.max(0, totalUsdt - neededUsdtBase);

  // ── Job Scenario Calculations ──
  const activeSalaryMonths = useMemo(() => {
    if (jobScenario === "unemployed") return 0;
    if (jobScenario === "contract_3m") return Math.min(contractMonths, horizon);
    if (jobScenario === "contract_renewed") return Math.min(contractMonths * 2, horizon);
    return horizon;
  }, [jobScenario, contractMonths, horizon]);

  const isJobActive = jobScenario !== "unemployed";
  const totalSalaryInHorizon = isJobActive ? monthlySalary * activeSalaryMonths : 0;
  const monthsAtRisk = Math.max(0, horizon - activeSalaryMonths);

  const deficitTomanJob = Math.max(0, grossNeedToman - readyToman - totalSalaryInHorizon);
  const neededUsdtJob = deficitTomanJob > 0 ? Math.ceil(deficitTomanJob / Math.max(1, rate)) : 0;
  const remainingUsdtJob = Math.max(0, totalUsdt - neededUsdtJob);

  const activeDeficitToman = isJobActive ? deficitTomanJob : deficitTomanBase;
  const activeNeededUsdt = isJobActive ? neededUsdtJob : neededUsdtBase;
  const activeRemainingUsdt = isJobActive ? remainingUsdtJob : remainingUsdtBase;
  const savedUsdtWithJob = Math.max(0, neededUsdtBase - activeNeededUsdt);
  const surplusToman = Math.max(0, readyToman + totalSalaryInHorizon - grossNeedToman);

  // Runway calculation
  const totalLiquidNetWorthToman = readyToman + totalUsdt * rate;
  const monthlyBurnBase = monthlyExpense + (horizon > 0 ? activeDebtBurdenToman / horizon : 0);
  const runwayMonthsBase =
    monthlyBurnBase > 0 ? Math.round((totalLiquidNetWorthToman / monthlyBurnBase) * 10) / 10 : 0;

  const monthlyNetBurnJob = Math.max(
    0,
    monthlyBurnBase - (activeSalaryMonths > 0 ? totalSalaryInHorizon / horizon : 0),
  );
  const runwayMonthsJob =
    monthlyNetBurnJob > 0
      ? Math.round((totalLiquidNetWorthToman / monthlyNetBurnJob) * 10) / 10
      : Infinity;

  const activeRunwayMonths = isJobActive ? runwayMonthsJob : runwayMonthsBase;

  const safeTradingUsdt = Math.round((totalUsdt * tradingPortionPct) / 100);
  const emergencyReserveUsdt = Math.max(0, totalUsdt - safeTradingUsdt);

  const sensitivityRates = useMemo(() => {
    const set = new Set<number>([Math.round(baseRate), Math.round(rate), ...HIGH_INFLATION_PRESET_RATES]);
    return Array.from(set).sort((a, b) => a - b);
  }, [baseRate, rate]);

  const activeJobOption = JOB_SCENARIO_OPTIONS.find((j) => j.key === jobScenario) ?? JOB_SCENARIO_OPTIONS[0];

  const askAssistantQuestion = (question: string) => {
    const jobDescription =
      jobScenario === "unemployed"
        ? hasTetherOrCrypto
          ? "بدون شغل فعلی / اتکای کامل به صندوق تتر"
          : "بدون شغل فعلی / اتکای کامل به موجودی نقد و پس‌انداز"
        : jobScenario === "contract_3m"
          ? `قرارداد موقت ۳ ماهه با حقوق ماهانه ${full(monthlySalary)} (ریسک بازگشت به بیکاری در ماه ۴ به بعد)`
          : jobScenario === "contract_renewed"
            ? `قرارداد ۳ ماهه با تمدید دوره‌ای با حقوق ماهانه ${full(monthlySalary)}`
            : `استخدام دائم و باثبات با حقوق ماهانه ${full(monthlySalary)}`;

    const text = hasTetherOrCrypto
      ? `من برنامه‌ریزی جامع مالی و جریان نقدینگی را بررسی کردم:
۱. وضعیت بدهی‌ها:
- کل بدهی‌های باقی‌مانده: ${full(totalOutstandingDebt)}
- اقساط ۶ ماه آینده (آبان تا اردیبهشت): ${full(scheduledInstallmentsToman)}
- استراتژی انتخابی بدهی: ${debtStrategy === "full" ? (isOwner && totalOutstandingDebt === 45_900_000 ? "تسویه کامل کل بدهی ۴۵٫۹ میلیونی" : "تسویه کامل کل بدهی") : "پرداخت اقساط ۶ ماهه در سررسید"}

۲. خریدهای پیش‌رو${isOwner ? " و مراسم عقد، عروسی و تجهیز خانه" : ""}:
- جمع بودجه برنامه‌ریزی‌شده خریدهای آینده: ${full(totalSelectedPurchasesToman)}
- وضعیت اعمال در محاسبات نقدینگی: ${includePurchases ? "لحاظ‌شده در نیاز نقدی" : "صرفاً برآورد جداگانه"}

۳. نقدینگی و سناریوی شغلی و نرخ تتر:
- افق انتخابی: ${toFaDigits(String(horizon))} ماهه
- مخارج زندگی ماهانه: ${full(monthlyExpense)}
- نیاز کل نقدینگی این دوره: ${full(grossNeedToman)}
- موجودی ریالی آماده در بانک و صرافی: ${full(readyToman)}
- وضعیت شغلی: ${jobDescription}
- ماه‌های پوشش با حقوق: ${toFaDigits(String(activeSalaryMonths))} ماه | ماه‌های در معرض ریسک بیکاری: ${toFaDigits(String(monthsAtRisk))} ماه
- نرخ تتر مبنا: ${num(rate)} تومان (با پیش‌بینی جهش‌های احتمالی تا ۵۵۰ هزار تومان)
- کسری خالص نهایی این دوره: ${full(activeDeficitToman)}
- تتر مورد نیاز برای فروش در بیت‌پین: ${num(activeNeededUsdt)} تتر (به نرخ ${num(rate)} تومان)
- مانده تتر پس از تأمین: ${num(activeRemainingUsdt)} تتر

پرسش تخصصی کاربر از دستیار هوشمند:
${question}`
      : `من برنامه‌ریزی جامع جریان نقدینگی و تاب‌آوری مالی را بررسی کردم:
۱. وضعیت بدهی‌ها و اقساط:
- کل بدهی‌های باقی‌مانده: ${full(totalOutstandingDebt)}
- اقساط دوره (${toFaDigits(String(horizon))} ماهه): ${full(scheduledInstallmentsToman)}
- استراتژی انتخابی: ${debtStrategy === "full" ? "تسویه کامل کل بدهی" : "پرداخت اقساط دوره در سررسید"}

۲. خریدهای پیش‌بینی‌شده آینده:
- جمع بودجه خریدهای برنامه‌ریزی‌شده: ${full(totalSelectedPurchasesToman)}
- وضعیت اعمال در محاسبات: ${includePurchases ? "لحاظ‌شده در نیاز نقدی" : "صرفاً برآورد جداگانه"}

۳. جریان نقدینگی و وضعیت شغلی:
- افق انتخابی: ${toFaDigits(String(horizon))} ماهه
- مخارج زندگی ماهانه: ${full(monthlyExpense)}
- نیاز کل نقدینگی دوره: ${full(grossNeedToman)}
- موجودی نقد در بانک‌ها: ${full(readyToman)}
- وضعیت شغلی و درآمدی: ${jobDescription}
- درآمد پیش‌بینی‌شده در این افق: ${full(totalSalaryInHorizon)}
- ${activeDeficitToman > 0 ? `کسری نقدینگی ریالی دوره: ${full(activeDeficitToman)}` : `مازاد نقدینگی ریالی دوره: ${full(surplusToman)}`}

پرسش تخصصی کاربر از دستیار هوشمند:
${question}`;

    window.dispatchEvent(new CustomEvent("assistant:ask", { detail: text }));
  };

  const askAssistantWithScenario = () => {
    askAssistantQuestion(
      isOwner
        ? "لطفاً یک تحلیل جامع، دقیق و مهندسی‌شده بدهید: با توجه به وضعیت شغلی (قرارداد ۳ ماهه یا بیکاری) و سناریوی صعود نرخ تتر تا ۵۵۰ هزار تومان، چطور هزینه‌های مراسم عقد، خرید لوازم منزل و اقساط ۶ ماه آینده را فازبندی کنم تا کمترین فشار به دارایی‌های تتر و سرمایه ترید وارد شود و چطور با تغییرات آینده این تحلیل را آپدیت کنم؟"
        : hasTetherOrCrypto
          ? "لطفاً یک تحلیل جامع، دقیق و مهندسی‌شده بدهید: با توجه به وضعیت شغلی، تعهدات و سناریوهای نوسان نرخ ارز و تورم، چطور هزینه‌ها و اقساط آینده را فازبندی کنم تا کمترین فشار به دارایی‌ها وارد شود و چطور با تغییرات آینده این تحلیل را آپدیت کنم؟"
          : "لطفاً یک تحلیل جامع، دقیق و کاربردی بدهید: با توجه به وضعیت درآمد و جریان نقدینگی بانکی، چطور هزینه‌ها، اقساط و خریدهای آینده را فازبندی کنم تا صندوق اضطراری تامین شده و دچار کسری نقدینگی نشوم و با تغییر درآمد چطور تحلیل‌ها آپدیت شوند؟",
    );
  };

  return (
    <div className="ai-loop cl-root" dir="rtl">
      {/* ── هدر Kashi 2.0 + نوار زنده ۴ شاخص کلیدی ── */}
      <section className="cl-hero">
        <div className="cl-hero-top">
          <div className="cl-hero-copy">
            <div className="cl-hero-badges">
              <span className="cl-hero-pill is-mint">
                <Icon name="sparkle" size={13} />
                اجرای عملیاتی نقدینگی (۱ تا ۶ ماه)
              </span>
              <span className="cl-hero-pill">افق {toFaDigits(String(horizon))} ماهه</span>
              <span className="cl-hero-pill">{activeJobOption.shortLabel}</span>
              {s?.asOfJalali && <span className="cl-hero-pill num">به‌روز تا {s.asOfJalali}</span>}
              <button
                type="button"
                onClick={handleLiveRefresh}
                disabled={isRefreshing}
                className="cl-hero-pill hover:border-[var(--action)] transition-colors cursor-pointer disabled:opacity-60"
                title="دریافت آخرین موجودی‌ها، بدهی‌ها و بودجه‌ها از دیتابیس"
              >
                <Icon name="refresh" size={12} className={isRefreshing ? "animate-spin" : ""} />
                <span>{isRefreshing ? "در حال همگام‌سازی…" : "به‌روزرسانی لحظه‌ای"}</span>
              </button>
            </div>
            <h2 className="cl-hero-title">برنامه‌ریزی جریان نقدینگی، پوشش اقساط و خریدهای آینده</h2>
            <p className="cl-hero-sub">
              {hasTetherOrCrypto
                ? isOwner
                  ? `برنامه عملیاتی کوتاه‌مدت (متمایز از ترازنامه کلان میز کار ثروت): بالانس زنده بدهی‌ها (${short(totalOutstandingDebt)} ت)، اقساط دوره، بودجه‌ها و خریدهای فعال و تبدیل پله‌ای تتر.`
                  : `برنامه عملیاتی کوتاه‌مدت (متمایز از میز کار ثروت): بالانس زنده بدهی‌ها (${short(totalOutstandingDebt)} ت)، اقساط، خریدهای فعال و نقدینگی بانکی و تتری.`
                : `برنامه عملیاتی کوتاه‌مدت (متمایز از میز کار ثروت): بالانس زنده بدهی‌ها (${short(totalOutstandingDebt)} ت)، اقساط سررسیددار، خریدهای فعال و موجودی آزاد بانکی.`}
            </p>
          </div>

          <div className="cl-runway">
            <span className="cl-runway-label">
              {isJobActive
                ? jobScenario === "contract_3m"
                  ? "تاب‌آوری (قرارداد ۳ ماهه)"
                  : "تاب‌آوری با اشتغال"
                : hasTetherOrCrypto
                  ? "تاب‌آوری بدون شغل"
                  : "تاب‌آوری نقدینگی"}
            </span>
            <strong className="cl-runway-val num">
              {isJobActive && runwayMonthsJob === Infinity
                ? "پایدار"
                : `${toFaDigits(activeRunwayMonths.toFixed(1))} ماه`}
            </strong>
            <span className="cl-runway-note">
              {isJobActive && runwayMonthsJob === Infinity
                ? "حقوق هزینه‌ها را کامل پوشش می‌دهد"
                : isJobActive
                  ? hasTetherOrCrypto
                    ? `${toFaDigits(String(activeSalaryMonths))} ماه حقوق + ${toFaDigits(String(monthsAtRisk))} ماه تتر`
                    : `${toFaDigits(String(activeSalaryMonths))} ماه حقوق + پس‌انداز`
                  : hasTetherOrCrypto
                    ? "پوشش مخارج و اقساط از تتر"
                    : "پوشش مخارج از موجودی نقد"}
            </span>
          </div>
        </div>

        {/* نوار ۴ شاخص زنده در هدر (در تمام تب‌ها قابل مشاهده) */}
        <div className="cl-hero-kpis">
          <div className="cl-hkpi">
            <span className="cl-hkpi-label">کل نیاز نقدی ({toFaDigits(String(horizon))} ماه)</span>
            <strong className="cl-hkpi-val num">{short(grossNeedToman)} <small>تومان</small></strong>
          </div>
          <div className="cl-hkpi">
            <span className="cl-hkpi-label">نقدینگی + درآمد دوره</span>
            <strong className="cl-hkpi-val is-mint num">{short(readyToman + totalSalaryInHorizon)} <small>تومان</small></strong>
          </div>
          <div className="cl-hkpi">
            <span className="cl-hkpi-label">{debtStrategy === "full" ? "تسویه کل بدهی" : "اقساط دوره"}</span>
            <strong className="cl-hkpi-val is-amber num">{short(activeDebtBurdenToman)} <small>تومان</small></strong>
          </div>
          <div className="cl-hkpi">
            <span className="cl-hkpi-label">
              {activeDeficitToman > 0 ? (hasTetherOrCrypto ? "تتر لازم برای فروش" : "کسری دوره") : "مازاد نقدینگی"}
            </span>
            <strong className={`cl-hkpi-val num ${activeDeficitToman > 0 ? "is-rose" : "is-mint"}`}>
              {activeDeficitToman > 0 ? (
                hasTetherOrCrypto ? (
                  <>{num(activeNeededUsdt)} <small>تتر</small></>
                ) : (
                  <>{short(activeDeficitToman)} <small>تومان</small></>
                )
              ) : (
                <>{short(surplusToman)} <small>تومان</small></>
              )}
            </strong>
          </div>
        </div>
      </section>

      {/* ── ۴ تب رنگی و روشن Kashi 2.0: پوشش | اقساط | خریدها | سناریوها ── */}
      <nav className="cl-tabs" role="tablist" aria-label="بخش‌های برنامه‌ریزی جریان نقدینگی">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "coverage"}
          data-tone="mint"
          className={`cl-tab ${activeTab === "coverage" ? "is-on" : ""}`}
          onClick={() => setActiveTab("coverage")}
        >
          <PlannerTabLogo tab="coverage" size={36} />
          <span className="cl-tab-copy">
            <span className="cl-tab-title">پوشش نقدینگی</span>
            <span className="cl-tab-sub">حساب‌ها، افق و نقشه اجرا</span>
          </span>
          <span className="cl-tab-badge num">{toFaDigits(String(horizon))} ماهه</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "installments"}
          data-tone="rose"
          className={`cl-tab ${activeTab === "installments" ? "is-on" : ""}`}
          onClick={() => setActiveTab("installments")}
        >
          <PlannerTabLogo tab="installments" size={36} />
          <span className="cl-tab-copy">
            <span className="cl-tab-title">اقساط و بدهی</span>
            <span className="cl-tab-sub">استراتژی و سررسیدها</span>
          </span>
          <span className="cl-tab-badge num">{short(activeDebtBurdenToman)} ت</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "purchases"}
          data-tone="cyan"
          className={`cl-tab ${activeTab === "purchases" ? "is-on" : ""}`}
          onClick={() => setActiveTab("purchases")}
        >
          <PlannerTabLogo tab="purchases" size={36} />
          <span className="cl-tab-copy">
            <span className="cl-tab-title">خریدهای آینده</span>
            <span className="cl-tab-sub">اقلام پیشنهادی و بودجه</span>
          </span>
          <span className="cl-tab-badge num">{toFaDigits(String(selectedPurchasesCount))} قلم</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "scenarios"}
          data-tone="cobalt"
          className={`cl-tab ${activeTab === "scenarios" ? "is-on" : ""}`}
          onClick={() => setActiveTab("scenarios")}
        >
          <PlannerTabLogo tab="scenarios" size={36} />
          <span className="cl-tab-copy">
            <span className="cl-tab-title">سناریوها و مشاوره</span>
            <span className="cl-tab-sub">اشتغال، نرخ ارز و دستیار</span>
          </span>
          <span className="cl-tab-badge">{activeJobOption.shortLabel}</span>
        </button>
      </nav>

      {/* ═══════════════════════════════════════════════════════════════════════
          تب ۱: پوشش نقدینگی (حساب‌ها، تنظیمات افق، خروجی محاسبه، گام‌ها و فازبندی)
         ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "coverage" && (
        <div className="cl-panel space-y-5" role="tabpanel">
          {/* ۴ کاشی روشن اتصال زنده به حساب‌ها */}
          <div className="cl-acc-grid">
            {hasTetherOrCrypto ? (
              <>
                <div className="cl-acc-tile" data-tone="emerald">
                  <div className="cl-acc-head">
                    <span className="cl-acc-label">موجودی آزاد بانک</span>
                    <span className="cl-acc-dot is-pos" title="متصل" />
                  </div>
                  <p className="cl-acc-val num">
                    {short(bankToman)} <small>تومان</small>
                  </p>
                  <p className="cl-acc-sub">
                    {reservedBankToman > 0
                      ? `رزرو چک/هدف: ${short(reservedBankToman)} ت`
                      : bankAccounts.length > 0
                        ? bankAccounts.map((a) => a.name).join(" · ")
                        : "حساب‌های بانکی متصل"}
                  </p>
                </div>

                <div className="cl-acc-tile" data-tone="mint">
                  <div className="cl-acc-head">
                    <span className="cl-acc-label">تومان در بیت‌پین / صرافی</span>
                    <span className="cl-acc-dot is-mint" title="آماده تسویه پایا" />
                  </div>
                  <p className="cl-acc-val num">
                    {short(exchangeToman)} <small>تومان</small>
                  </p>
                  <p className="cl-acc-sub">آماده تسویه پایا به بانک</p>
                </div>

                <div className="cl-acc-tile" data-tone="cyan">
                  <div className="cl-acc-head">
                    <span className="cl-acc-label">کل موجودی تتر</span>
                    <Icon name="crypto" size={15} className="text-[var(--lc-flow-ink)]" />
                  </div>
                  <p className="cl-acc-val num">
                    {num(totalUsdt)} <small>تتر</small>
                  </p>
                  <p className="cl-acc-sub">ارزش ریالی: {short(totalUsdt * rate)} تومان</p>
                </div>

                <div className="cl-acc-tile" data-tone="amber">
                  <div className="cl-acc-head">
                    <span className="cl-acc-label">نرخ تبدیل تتر (تومان)</span>
                    <span className="cl-mini-tag">قابل ویرایش</span>
                  </div>
                  <AmountInput
                    value={rate}
                    onValueChange={(val) => setRate(Math.max(1000, Number(val) || baseRate))}
                    className="cl-rate-input num"
                    unit="toman"
                    showWords={true}
                  />
                  <div className="cl-rate-chips">
                    <button
                      type="button"
                      onClick={() => setRate(baseRate)}
                      className={`cl-chip-sm num ${rate === baseRate ? "is-on" : ""}`}
                    >
                      روز ({short(baseRate)})
                    </button>
                    {HIGH_INFLATION_PRESET_RATES.map((pr) => (
                      <button
                        key={pr}
                        type="button"
                        onClick={() => setRate(pr)}
                        className={`cl-chip-sm num ${rate === pr ? "is-on" : ""}`}
                      >
                        {short(pr)}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="cl-acc-tile" data-tone="emerald">
                  <div className="cl-acc-head">
                    <span className="cl-acc-label">موجودی آزاد در بانک</span>
                    <span className="cl-acc-dot is-pos" />
                  </div>
                  <p className="cl-acc-val num">
                    {short(bankToman)} <small>تومان</small>
                  </p>
                  <p className="cl-acc-sub">
                    {reservedBankToman > 0
                      ? `رزرو چک/هدف: ${short(reservedBankToman)} ت`
                      : bankAccounts.length > 0
                        ? bankAccounts.map((a) => a.name).join(" · ")
                        : "حساب‌های بانکی متصل"}
                  </p>
                </div>

                <div className="cl-acc-tile" data-tone="cobalt">
                  <div className="cl-acc-head">
                    <span className="cl-acc-label">میانگین درآمد ماهانه</span>
                    <span className="cl-acc-dot is-mint" />
                  </div>
                  <p className="cl-acc-val num">
                    {short(avgMonthlyIncome)} <small>تومان</small>
                  </p>
                  <p className="cl-acc-sub">بر اساس گردش واریزهای ترازنامه</p>
                </div>

                <div className="cl-acc-tile" data-tone="amber">
                  <div className="cl-acc-head">
                    <span className="cl-acc-label">مخارج ماهانه زندگی</span>
                    <span className="cl-mini-tag">پایه محاسبه</span>
                  </div>
                  <p className="cl-acc-val num">
                    {short(monthlyExpense)} <small>تومان</small>
                  </p>
                  <p className="cl-acc-sub">میانگین هزینه‌های جاری و قبوض</p>
                </div>

                <div className="cl-acc-tile" data-tone={netMonthlyCashflow >= 0 ? "mint" : "rose"}>
                  <div className="cl-acc-head">
                    <span className="cl-acc-label">خالص جریان نقد ماهانه</span>
                    <span className={`cl-acc-dot ${netMonthlyCashflow >= 0 ? "is-pos" : "is-neg"}`} />
                  </div>
                  <p className={`cl-acc-val num ${netMonthlyCashflow >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}`}>
                    {short(Math.abs(netMonthlyCashflow))} <small>تومان</small>
                  </p>
                  <p className="cl-acc-sub">
                    {netMonthlyCashflow >= 0 ? "مازاد نقدی ماهانه" : "کسری جریان نقد ماهانه"}
                  </p>
                </div>
              </>
            )}
          </div>

          {/* پنل محاسباتی ۲ ستونه: تنظیمات افق | خروجی نهایی */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7">
              <section className="cl-section-card space-y-4">
                <div className="cl-section-head">
                  <span className="cl-section-icon" data-tone="mint">
                    <Icon name="overview" size={18} />
                  </span>
                  <div>
                    <h3 className="cl-section-title">تنظیمات افق زمانی و مخارج زندگی</h3>
                    <p className="cl-section-sub">پارامترها را تغییر دهید تا محاسبات تمام تب‌ها زنده به‌روزرسانی شود</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--text-2)] mb-2">افق زمانی برنامه‌ریزی نقدینگی:</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { key: 1, label: "۱ ماهه", sub: "۳۰ روز" },
                      { key: 2, label: "۲ ماهه", sub: "۶۰ روز" },
                      { key: 3, label: "۳ ماهه", sub: "فصلی" },
                      { key: 6, label: "۶ ماهه", sub: "پیش‌فرض" },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setHorizon(item.key as Horizon)}
                        className={`cl-choice-tile ${horizon === item.key ? "is-on" : ""}`}
                      >
                        <strong className="text-xs font-extrabold">{item.label}</strong>
                        <span className="text-[10px] opacity-80">{item.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="cl-field-box">
                    <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">مخارج ماهانه زندگی (تومان):</label>
                    <AmountInput
                      value={monthlyExpense}
                      onValueChange={(val) => setMonthlyExpense(Math.max(0, Number(val) || 0))}
                      className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm text-[var(--text)] num font-bold focus:border-[var(--action)] outline-none"
                      unit="toman"
                      showWords={true}
                    />
                    <span className="text-[11px] text-[var(--text-3)] mt-1.5 block">
                      میانگین واقعی سیستم: <strong className="num">{short(defaultMonthlyExpense)} تومان</strong>
                    </span>
                  </div>

                  <div className="cl-field-box">
                    <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">حاشیه اطمینان نوسان و فورس‌ماژور:</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[0, 5, 10, 15].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setBufferPct(pct)}
                          className={`cl-pill-btn num ${bufferPct === pct ? "is-on" : ""}`}
                        >
                          {toFaDigits(String(pct))}٪
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-[var(--text-3)] mt-1.5 block">
                      مبلغ حاشیه: <strong className="num">{short(bufferToman)} تومان</strong>
                    </span>
                  </div>
                </div>

                {/* لینک سریع به تب‌های دیگر */}
                <div className="cl-quick-jumps">
                  <button type="button" onClick={() => setActiveTab("installments")} className="cl-jump-chip" data-tone="rose">
                    <span>اقساط فعال: <strong className="num">{short(activeDebtBurdenToman)} ت</strong></span>
                    <Icon name="chevron-left" size={14} />
                  </button>
                  <button type="button" onClick={() => setActiveTab("purchases")} className="cl-jump-chip" data-tone="cyan">
                    <span>خریدهای آینده: <strong className="num">{includePurchases ? `${short(totalSelectedPurchasesToman)} ت` : "غیرفعال"}</strong></span>
                    <Icon name="chevron-left" size={14} />
                  </button>
                  <button type="button" onClick={() => setActiveTab("scenarios")} className="cl-jump-chip" data-tone="cobalt">
                    <span>سناریو: <strong>{activeJobOption.shortLabel}</strong></span>
                    <Icon name="chevron-left" size={14} />
                  </button>
                </div>
              </section>
            </div>

            <div className="lg:col-span-5">
              <section className="cl-result-card space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--action)]">
                    نتیجه نهایی ({activeJobOption.shortLabel})
                  </span>
                  <span className="cl-mini-tag is-mint">افق {toFaDigits(String(horizon))} ماهه</span>
                </div>

                <div className="space-y-2 text-xs text-[var(--text-2)]">
                  <div className="flex justify-between gap-2">
                    <span>مخارج زندگی ({toFaDigits(String(horizon))} ماه):</span>
                    <span className="font-bold text-[var(--text)] num">{full(totalLivingToman)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{debtStrategy === "full" ? "تسویه کامل کل بدهی‌ها:" : `اقساط دوره (${toFaDigits(String(horizon))} ماه):`}</span>
                    <span className="font-bold text-[var(--negative)] num">{full(activeDebtBurdenToman)}</span>
                  </div>
                  {includePurchases && totalSelectedPurchasesToman > 0 && (
                    <div className="flex justify-between gap-2 text-[var(--text)] font-semibold">
                      <span>خریدهای آینده{isOwner ? " (عقد، عروسی و خانه)" : ""}:</span>
                      <SignedToman sign="+" amount={totalSelectedPurchasesToman} />
                    </div>
                  )}
                  {bufferPct > 0 && (
                    <div className="flex justify-between gap-2 text-[var(--text-3)]">
                      <span>حاشیه اطمینان ({toFaDigits(String(bufferPct))}٪):</span>
                      <SignedToman sign="+" amount={bufferToman} compact />
                    </div>
                  )}
                  <div className="flex justify-between gap-2 pt-2.5 border-t border-[var(--border)] font-extrabold text-sm text-[var(--text)]">
                    <span>کل خروجی نقدی مورد نیاز:</span>
                    <span className="num">{full(grossNeedToman)}</span>
                  </div>
                  <div className="flex justify-between gap-2 text-[var(--positive)]">
                    <span>موجودی تومان نقد (بانک + صرافی):</span>
                    <span className="font-bold">
                      <SignedToman sign="−" amount={readyToman} />
                    </span>
                  </div>
                  {isJobActive && totalSalaryInHorizon > 0 && (
                    <div className="flex justify-between gap-2 text-[var(--positive)] font-bold">
                      <span>درآمد حقوقی ({toFaDigits(String(activeSalaryMonths))} ماه):</span>
                      <SignedToman sign="−" amount={totalSalaryInHorizon} />
                    </div>
                  )}
                </div>

                <div className={`cl-verdict-tile ${activeDeficitToman > 0 ? "is-neg" : "is-pos"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      {activeDeficitToman > 0
                        ? "کسری نقدینگی ریالی نهایی"
                        : hasTetherOrCrypto
                          ? "پوشش کامل ریالی (بدون فروش تتر)"
                          : "پوشش کامل نقدینگی ریالی"}
                    </span>
                    <span className="text-sm font-black num">
                      {activeDeficitToman > 0 ? full(activeDeficitToman) : `${full(surplusToman)} مازاد`}
                    </span>
                  </div>

                  {activeDeficitToman > 0 ? (
                    hasTetherOrCrypto ? (
                      <div className="mt-3 pt-3 border-t border-black/10 dark:border-white/10">
                        <p className="text-[11px] text-[var(--text-2)] mb-1">تتر مورد نیاز جهت فروش در بیت‌پین:</p>
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-3xl font-black text-[var(--text)] num">{num(activeNeededUsdt)}</span>
                          <span className="text-sm font-bold text-[var(--text)]">تتر</span>
                          {isJobActive && savedUsdtWithJob > 0 && (
                            <span className="text-[11px] text-[var(--positive)] mr-auto font-bold">
                              ({num(savedUsdtWithJob)} تتر صرفه‌جویی)
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-3)] mt-1.5">
                          مانده تتر پس از تبدیل: <strong className="num text-[var(--text)]">{num(activeRemainingUsdt)} تتر</strong>
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--text-2)] mt-2 leading-relaxed">
                        پیشنهاد می‌شود خریدهای غیرضروری را به دوره‌های بعد موکول کرده یا پس‌انداز ماهانه را افزایش دهید.
                      </p>
                    )
                  ) : (
                    <p className="text-[11px] text-[var(--text-2)] mt-2 leading-relaxed">
                      {hasTetherOrCrypto
                        ? isJobActive
                          ? "با درآمد این سناریو، تمام هزینه‌ها و اقساط پوشش داده می‌شود و نیازی به فروش تتر ندارید."
                          : "موجودی تومان بانک و بیت‌پین برای این دوره کافی است."
                        : "موجودی بانکی و درآمد ماهانه پاسخگوی تمام مخارج و اقساط این افق است."}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={askAssistantWithScenario}
                  className="w-full py-2.5 px-3 rounded-xl bg-[var(--action)] text-[var(--on-ink)] font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
                >
                  <Icon name="sparkle" size={14} />
                  تحلیل تخصصی این سناریو با دستیار
                </button>
                {activeDeficitToman > 0 && (
                  <button
                    type="button"
                    disabled={flowCreating}
                    onClick={async () => {
                      setFlowCreating(true);
                      setFlowNotice(null);
                      try {
                        const res = await createFundingFlowAction({
                          title: `تأمین نقدینگی ${toFaDigits(String(horizon))} ماهه (${activeJobOption.shortLabel})`,
                          sourceAccountId: liquidityOverview?.stablecoinAccounts?.[0]?.id ?? null,
                          exchangeTomanAccountId: liquidityOverview?.exchangeTomanAccounts?.[0]?.id ?? null,
                          destBankAccountId: liquidityOverview?.bankAccounts?.[0]?.id ?? null,
                          targetToman: String(Math.round(activeDeficitToman)),
                          bankShortfallToman: String(Math.round(activeDeficitToman)),
                          targetKind: debtStrategy === "full" ? "installment" : "expense",
                          exchangeRateToman: String(Math.round(rate)),
                          plannedSellQty: activeNeededUsdt > 0 ? String(activeNeededUsdt) : null,
                        });
                        setFlowNotice(res.message);
                        if (res.ok) router.refresh();
                      } catch {
                        setFlowNotice("خطا در ایجاد جریان تأمین نقدینگی.");
                      } finally {
                        setFlowCreating(false);
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--sunken)] text-[var(--text)] font-bold text-xs flex items-center justify-center gap-1.5 hover:border-[var(--action)] transition-colors disabled:opacity-50"
                  >
                    <Icon name="swap" size={14} />
                    {flowCreating ? "در حال ثبت مسیر تأمین…" : "ایجاد جریان تأمین نقدینگی از این کسری"}
                  </button>
                )}
                {flowNotice && (
                  <p className="text-[11px] font-semibold text-[var(--positive)] text-center">{flowNotice}</p>
                )}
              </section>
            </div>
          </div>
          {(liquidityFlows.some((f) => f.status !== "cancelled" && f.status !== "paid") ||
            purchaseCases.some(
              (c) =>
                c.budgetPlanStatus !== "completed" &&
                c.budgetPlanStatus !== "cancelled" &&
                c.purchaseStatus !== "fully_paid" &&
                c.purchaseStatus !== "purchased" &&
                c.purchaseStatus !== "returned",
            ) ||
            plannedTransactions.length > 0) && (
            <section className="cl-section-card space-y-3">
              <div className="cl-section-head">
                <span className="cl-section-icon" data-tone="cyan">
                  <Icon name="swap" size={18} />
                </span>
                <div>
                  <h3 className="cl-section-title">جریان‌های فعال، پرونده‌های خرید و تراکنش‌های برنامه‌ریزی‌شده</h3>
                  <p className="cl-section-sub">داده‌های زنده متصل از دیتابیس توازن</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="cl-acc-tile" data-tone="mint">
                  <span className="cl-acc-label">جریان‌های تأمین فعال</span>
                  <p className="cl-acc-val num">{num(liquidityFlows.filter((f) => f.status !== "cancelled" && f.status !== "paid").length)} <small>جریان</small></p>
                  <p className="cl-acc-sub truncate">
                    {liquidityFlows.filter((f) => f.status !== "cancelled" && f.status !== "paid").slice(0, 2).map((f) => f.title).join(" · ") || "بدون جریان فعال"}
                  </p>
                </div>
                <div className="cl-acc-tile" data-tone="cobalt">
                  <span className="cl-acc-label">پرونده‌های خرید چندمنبعی</span>
                  {(() => {
                    const activeCases = purchaseCases.filter(
                      (c) =>
                        c.budgetPlanStatus !== "completed" &&
                        c.budgetPlanStatus !== "cancelled" &&
                        c.purchaseStatus !== "fully_paid" &&
                        c.purchaseStatus !== "purchased" &&
                        c.purchaseStatus !== "returned",
                    );
                    return (
                      <>
                        <p className="cl-acc-val num">{num(activeCases.length)} <small>پرونده</small></p>
                        <p className="cl-acc-sub truncate">
                          {activeCases.slice(0, 2).map((c) => c.title).join(" · ") || "بدون پرونده فعال"}
                        </p>
                      </>
                    );
                  })()}
                </div>
                <div className="cl-acc-tile" data-tone="amber">
                  <span className="cl-acc-label">تراکنش‌های برنامه‌ریزی‌شده</span>
                  <p className="cl-acc-val num">{num(plannedTransactions.length)} <small>مورد</small></p>
                  <p className="cl-acc-sub truncate">
                    {plannedTransactions.slice(0, 2).map((t) => t.title).join(" · ") || "بدون مورد در انتظار"}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* مراحل ۳ گانه اجرایی با کاشی‌های روشن رنگی */}
          <section className="cl-section-card space-y-4">
            <div className="cl-section-head">
              <span className="cl-section-icon" data-tone="cobalt">
                <Icon name="swap" size={18} />
              </span>
              <div>
                <h3 className="cl-section-title">
                  {hasTetherOrCrypto
                    ? "مراحل اجرایی تأمین نقدینگی (بیت‌پین → بانک → اقساط و خریدها)"
                    : "مراحل اجرایی مدیریت جریان نقدینگی و انضباط مالی"}
                </h3>
                <p className="cl-section-sub">
                  {hasTetherOrCrypto
                    ? "اجرای گام‌به‌گام برای کاهش کارمزد و حذف استرس سررسید"
                    : "چرخه ۳ مرحله‌ای برای حفظ پایداری مالی و پیشگیری از کسری"}
                </p>
              </div>
            </div>

            {hasTetherOrCrypto ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="cl-step-card" data-tone="amber">
                  <div className="flex items-center gap-2">
                    <span className="cl-step-num num">۱</span>
                    <span className="text-xs font-extrabold text-[var(--text)]">فروش تتر در بیت‌پین</span>
                  </div>
                  <p className="text-xs text-[var(--text-2)] leading-relaxed">
                    تعداد <strong className="num text-[var(--text)]">{num(activeNeededUsdt)} تتر</strong> را در بازار تتر/تومان بیت‌پین با سفارش عادی (Maker) بفروشید.
                  </p>
                  <div className="cl-step-foot">
                    ارزش ریالی: <strong className="num text-[var(--text)]">{short(activeNeededUsdt * rate)} تومان</strong>
                  </div>
                </div>

                <div className="cl-step-card" data-tone="cobalt">
                  <div className="flex items-center gap-2">
                    <span className="cl-step-num num">۲</span>
                    <span className="text-xs font-extrabold text-[var(--text)]">تسویه پایا به حساب بانکی</span>
                  </div>
                  <p className="text-xs text-[var(--text-2)] leading-relaxed">
                    مبلغ <strong className="num text-[var(--text)]">{short(activeDeficitToman)} تومان</strong> را از کیف پول ریالی بیت‌پین به حساب بانکی اصلی برداشت کنید.
                  </p>
                  <div className="cl-step-foot">سیکل‌های پایا (حدود ۳:۴۵ یا ۱۳:۴۵ کاری)</div>
                </div>

                <div className="cl-step-card" data-tone="mint">
                  <div className="flex items-center gap-2">
                    <span className="cl-step-num num">۳</span>
                    <span className="text-xs font-extrabold text-[var(--text)]">تسویه اقساط و فازبندی خریدها</span>
                  </div>
                  <p className="text-xs text-[var(--text-2)] leading-relaxed">
                    {isOwner
                      ? "اقساط ۶ ماه آینده را سررسید پرداخت کنید و خریدهای خانه و عقد را پله‌ای اجرا نمایید."
                      : "اقساط آینده را در سررسید تسویه کنید و خریدهای پیش‌رو را طبق برنامه مدیریت نمایید."}
                  </p>
                  <div className="cl-step-foot">حذف استرس روزمره از سرمایه و معاملات</div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="cl-step-card" data-tone="mint">
                  <div className="flex items-center gap-2">
                    <span className="cl-step-num num">۱</span>
                    <span className="text-xs font-extrabold text-[var(--text)]">تفکیک درآمد و پس‌انداز اضطراری</span>
                  </div>
                  <p className="text-xs text-[var(--text-2)] leading-relaxed">
                    حداقل ۲۰٪ درآمد ماهانه را ابتدای ماه به حساب سپرده اضطراری منتقل کنید.
                  </p>
                  <div className="cl-step-foot">هدف: سپر امن مالی ۳ تا ۶ ماه</div>
                </div>

                <div className="cl-step-card" data-tone="cobalt">
                  <div className="flex items-center gap-2">
                    <span className="cl-step-num num">۲</span>
                    <span className="text-xs font-extrabold text-[var(--text)]">تسویه اقساط و هزینه‌های ثابت</span>
                  </div>
                  <p className="text-xs text-[var(--text-2)] leading-relaxed">
                    اقساط وام‌ها و قبوض سررسیدشده را در روزهای اول ماه پرداخت کنید.
                  </p>
                  <div className="cl-step-foot">اقساط دوره: {short(scheduledInstallmentsToman)} تومان</div>
                </div>

                <div className="cl-step-card" data-tone="emerald">
                  <div className="flex items-center gap-2">
                    <span className="cl-step-num num">۳</span>
                    <span className="text-xs font-extrabold text-[var(--text)]">اجرای فازبندی خریدهای آینده</span>
                  </div>
                  <p className="text-xs text-[var(--text-2)] leading-relaxed">
                    خریدهای برنامه‌ریزی‌شده را از مازاد پس‌انداز و با اولویت اقلام ضروری انجام دهید.
                  </p>
                  <div className="cl-step-foot">پیشگیری از ایجاد بدهی جدید</div>
                </div>
              </div>
            )}
          </section>

          {/* نقشه راه ۳ فازی + سهم ترید */}
          <section className="cl-section-card space-y-4">
            <div className="cl-section-head">
              <span className="cl-section-icon" data-tone="emerald">
                <Icon name="shield" size={18} />
              </span>
              <div>
                <h3 className="cl-section-title">
                  {isOwner
                    ? "نقشه راه ۳ مرحله‌ای خریدهای زندگی و مدیریت ریسک"
                    : "نقشه راه ۳ مرحله‌ای بودجه‌بندی و مدیریت ریسک"}
                </h3>
                <p className="cl-section-sub">اولویت‌بندی هوشمند هزینه‌ها بدون وارد کردن شوک به ثروت</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="cl-phase-card" data-tone="rose">
                <span className="cl-phase-badge">فاز ۱ · اولویت فوری</span>
                <h4 className="text-xs font-extrabold text-[var(--text)]">
                  {isOwner ? "مراسم عقد و محضر" : "تعهدات فوری و ضروری"}
                </h4>
                <p className="text-xs text-[var(--text-2)] leading-relaxed">
                  {isOwner
                    ? "هزینه‌های ضروری (لباس، آرایش، حلقه، محضر، عکاسی) که باید از ریال نقد و تبدیل پله‌ای تتر تأمین شود."
                    : "هزینه‌ها و اقساط با اولویت زمانی بالا که ابتدا از نقدینگی بانکی و درآمد ورودی تأمین می‌شوند."}
                </p>
              </div>

              <div className="cl-phase-card" data-tone="cobalt">
                <span className="cl-phase-badge">فاز ۲ · میان‌مدت</span>
                <h4 className="text-xs font-extrabold text-[var(--text)]">
                  {isOwner ? "تجهیزات ضروری خانه" : "اقلام میان‌مدت و تجهیزات"}
                </h4>
                <p className="text-xs text-[var(--text-2)] leading-relaxed">
                  {isOwner
                    ? "جاروبرقی، بخاری، پرده‌ها، اتو و سرویس خواب؛ خرید تدریجی برای جلوگیری از خروج یکجای نقدینگی."
                    : "خریدهای مهم قابل زمان‌بندی که به‌تدریج و پس از تثبیت جریان نقدی انجام می‌شوند."}
                </p>
              </div>

              <div className="cl-phase-card" data-tone="emerald">
                <span className="cl-phase-badge">فاز ۳ · حفظ سرمایه</span>
                <h4 className="text-xs font-extrabold text-[var(--text)]">
                  {isOwner ? "طلای عروس و تالار عروسی" : "سرمایه‌گذاری و اهداف بلندمدت"}
                </h4>
                <p className="text-xs text-[var(--text-2)] leading-relaxed">
                  {isOwner
                    ? "طلا دارایی ضدتورم است؛ اما هزینه‌های مصرفی تالار و شام را پس از تثبیت درآمد یا سود ترید اجرا کنید."
                    : "دارایی‌های ضدتورم را اولویت دهید و هزینه‌های مصرفی بزرگ را پس از ثبات درآمدی اجرا کنید."}
                </p>
              </div>
            </div>

            {hasTetherOrCrypto && (
              <div className="cl-trading-bar">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-[var(--text)]">سهم سرمایه اختصاص‌یافته به ترید فعال:</p>
                  <p className="text-[11px] text-[var(--text-2)]">
                    از کل <strong className="num">{num(totalUsdt)} تتر</strong>: معادل{" "}
                    <strong className="num text-[var(--text)]">{num(safeTradingUsdt)} تتر</strong> در ترید و{" "}
                    <strong className="num text-[var(--positive)]">{num(emergencyReserveUsdt)} تتر</strong> در صندوق امنیت
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {[5, 10, 15, 20].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setTradingPortionPct(p)}
                      className={`cl-pill-btn num ${tradingPortionPct === p ? "is-on" : ""}`}
                    >
                      {toFaDigits(String(p))}٪
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          تب ۲: اقساط و بدهی (استراتژی تسویه، ۴ شاخص رنگی و جدول سررسیدها)
         ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "installments" && (
        <div className="cl-panel space-y-5" role="tabpanel">
          <section className="cl-section-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="cl-section-head">
                <span className="cl-section-icon" data-tone="rose">
                  <Icon name="installments" size={18} />
                </span>
                <div>
                  <h3 className="cl-section-title">
                    مدیریت کل بدهی‌ها ({short(totalOutstandingDebt)} تومان) و اقساط {toFaDigits(String(horizon))} ماهه
                  </h3>
                  <p className="cl-section-sub">
                    {isOwner
                      ? `اقساط وام‌ها و بیمه شخص ثالث در بازه ۶ ماهه: ${short(scheduledInstallmentsToman)} تومان`
                      : `اقساط و تعهدات سررسیددار در افق انتخابی: ${short(scheduledInstallmentsToman)} تومان`}
                  </p>
                </div>
              </div>

              <div className="cl-strategy-switch">
                <button
                  type="button"
                  onClick={() => setDebtStrategy("schedule")}
                  className={`cl-strategy-btn ${debtStrategy === "schedule" ? "is-on-mint" : ""}`}
                >
                  پوشش اقساط سررسیدشده ({short(scheduledInstallmentsToman)})
                </button>
                <button
                  type="button"
                  onClick={() => setDebtStrategy("full")}
                  className={`cl-strategy-btn ${debtStrategy === "full" ? "is-on-rose" : ""}`}
                >
                  تسویه کامل کل بدهی ({short(totalOutstandingDebt)})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="cl-acc-tile" data-tone="rose">
                <span className="cl-acc-label">کل مانده بدهی‌ها</span>
                <p className="cl-acc-val text-[var(--negative)] num">{full(totalOutstandingDebt)}</p>
                <span className="cl-acc-sub">شامل کلیه وام‌ها و تعهدات</span>
              </div>

              <div className="cl-acc-tile" data-tone="amber">
                <span className="cl-acc-label">
                  {isOwner ? "اقساط ۶ ماه آینده (آبان-اردیبهشت)" : `اقساط ${toFaDigits(String(horizon))} ماه آینده`}
                </span>
                <p className="cl-acc-val num">{full(scheduledInstallmentsToman)}</p>
                <span className="cl-acc-sub">
                  {isOwner ? "وام‌ها + قسط ۹۰۹٬۰۹۰ ت بیمه" : "تعهدات و اقساط ثبت‌شده"}
                </span>
              </div>

              <div className="cl-acc-tile" data-tone="cobalt">
                <span className="cl-acc-label">استراتژی فعال در حسابگر</span>
                <p className="text-sm font-extrabold text-[var(--text)] mt-1">
                  {debtStrategy === "full" ? "تسویه یکجای کل بدهی" : "تأمین پله‌ای اقساط سررسید"}
                </p>
                <span className="cl-acc-sub">مبلغ منظور شده: {short(activeDebtBurdenToman)} تومان</span>
              </div>

              <div className="cl-acc-tile" data-tone="mint">
                {hasTetherOrCrypto ? (
                  <>
                    <span className="cl-acc-label">معادل تتری اقساط دوره</span>
                    <p className="cl-acc-val text-[var(--action)] num">
                      {num(Math.ceil(scheduledInstallmentsToman / rate))} <small>تتر</small>
                    </p>
                    <span className="cl-acc-sub">
                      فقط {toFaDigits(((scheduledInstallmentsToman / (totalUsdt * rate || 1)) * 100).toFixed(1))}٪ از کل تترها
                    </span>
                  </>
                ) : (
                  <>
                    <span className="cl-acc-label">نسبت اقساط به درآمد دوره</span>
                    <p className="cl-acc-val text-[var(--action)] num">
                      {avgMonthlyIncome > 0
                        ? `${toFaDigits(((scheduledInstallmentsToman / (avgMonthlyIncome * horizon || 1)) * 100).toFixed(1))}٪`
                        : "—"}
                    </p>
                    <span className="cl-acc-sub">
                      {avgMonthlyIncome > 0 ? "سهم اقساط از درآمد دوره" : "مدیریت با نقدینگی بانکی"}
                    </span>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* لیست اقساط سررسیددار در افق انتخابی */}
          <section className="cl-section-card space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="cl-section-head">
                <span className="cl-section-icon" data-tone="amber">
                  <Icon name="calendar" size={18} />
                </span>
                <div>
                  <h3 className="cl-section-title">
                    جدول سررسید اقساط در افق {toFaDigits(String(horizon))} ماهه ({toFaDigits(String(obligationsInWindow.length))} مورد)
                  </h3>
                  <p className="cl-section-sub">فهرست تعهدات ثبت‌شده در بازه زمانی انتخابی شما</p>
                </div>
              </div>
              <span className="cl-mini-tag is-rose num">جمع: {full(scheduledInstallmentsToman)}</span>
            </div>

            {obligationsInWindow.length > 0 ? (
              <ul className="cl-ob-list">
                {obligationsInWindow.map((o, idx) => (
                  <li key={`${o.date}-${o.title}-${idx}`} className="cl-ob-row">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="cl-ob-date num">{formatShortDate(o.date)}</span>
                      <span className="text-xs font-bold text-[var(--text)] truncate">{o.title}</span>
                    </div>
                    <span className="text-xs font-black text-[var(--negative)] num shrink-0">{full(o.toman)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="cl-empty-box">
                <Icon name="check" size={22} className="text-[var(--positive)] mx-auto" />
                <p className="text-xs font-bold text-[var(--text)]">در این بازه زمانی قسط سررسیددار ثبت‌شده‌ای وجود ندارد.</p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          تب ۳: خریدهای آینده + بازطراحی کامل «انتخاب سریع اقلام پیشنهادی»
         ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "purchases" && (
        <div className="cl-panel space-y-5" role="tabpanel">
          {/* هدر و کنترل‌های اصلی خریدها */}
          <section className="cl-section-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
              <div className="cl-section-head">
                <span className="cl-section-icon" data-tone="mint">
                  <Icon name="gift" size={18} />
                </span>
                <div>
                  <h3 className="cl-section-title">
                    {isOwner ? "بودجه‌بندی خریدهای آینده: خانه، عقد و عروسی" : "بودجه‌بندی هوشمند خریدهای آینده"}
                  </h3>
                  <p className="cl-section-sub">
                    پیش‌بینی شخصی اقلام آینده با قابلیت افزودن سریع، ویرایش مبلغ و اعمال زنده در جریان نقدینگی
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={resetPurchases}
                  className="cl-soft-btn"
                  title="بازگرداندن اقلام پیش‌فرض"
                >
                  <Icon name="refresh" size={13} />
                  <span>بازنشانی پیش‌فرض</span>
                </button>

                <label className={`cl-toggle-pill ${includePurchases ? "is-on" : ""}`}>
                  <input
                    type="checkbox"
                    checked={includePurchases}
                    onChange={(e) => setIncludePurchases(e.target.checked)}
                    className="w-4 h-4 accent-[var(--action)] rounded cursor-pointer"
                  />
                  <span>
                    اعمال در نقدینگی ({short(totalSelectedPurchasesToman)} ت)
                  </span>
                </label>
              </div>
            </div>

            {/* بنر شفاف‌سازی فشرده و روشن */}
            <div className="cl-info-strip">
              <span className="cl-info-icon">
                <Icon name="info" size={16} />
              </span>
              <p className="text-xs text-[var(--text-2)] leading-relaxed">
                <strong className="text-[var(--text)]">همگام‌سازی خودکار:</strong> بودجه‌ها، پرونده‌های خرید و تراکنش‌های فعال از دیتابیس به‌صورت زنده لحاظ می‌شوند و بودجه‌ها یا خریدهای تکمیل‌شده به‌طور خودکار از این لیست حذف می‌شوند.
              </p>
            </div>

            {hiddenCompletedCount > 0 && (
              <div className="cl-info-strip">
                <span className="cl-info-icon">
                  <Icon name="check" size={16} />
                </span>
                <p className="text-xs text-[var(--text-2)] leading-relaxed">
                  تعداد <strong className="num text-[var(--text)]">{toFaDigits(String(hiddenCompletedCount))} قلم</strong> به‌دلیل تکمیل یا بسته‌شدن بودجه به‌طور خودکار از خریدهای آینده مخفی شد.
                </p>
              </div>
            )}

            {/* بودجه‌ها و خریدهای فعال متصل به دیتابیس */}
            {activeDbPurchases.length > 0 && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-[var(--sunken)] border border-[var(--border)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="cl-section-icon is-sm" data-tone="cobalt">
                      <Icon name="budgets" size={15} />
                    </span>
                    <div>
                      <h4 className="text-xs font-extrabold text-[var(--text)]">بودجه‌ها و خریدهای فعال متصل به دیتابیس</h4>
                      <p className="text-[11px] text-[var(--text-3)]">اقلام زنده با مانده فعال (بدون دوباره‌شماری و بدون موارد تکمیل‌شده)</p>
                    </div>
                  </div>
                  <span className="cl-mini-tag is-mint num">
                    {short(totalSelectedDbPurchasesToman)} ت
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {activeDbPurchases.map((item) => {
                    const included = !excludedDbIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`cl-acc-tile transition-opacity ${included ? "" : "opacity-55"}`}
                        data-tone={item.sourceTone}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={() => toggleDbPurchase(item.id)}
                              className="w-4 h-4 mt-0.5 accent-[var(--action)] rounded cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[var(--text)] truncate">{item.title}</p>
                              <p className="text-[10.5px] text-[var(--text-3)]">{item.sourceLabel} · {item.metaText}</p>
                            </div>
                          </label>
                        </div>
                        <p className="cl-acc-val num text-sm mt-2">
                          {short(item.remainingToman)} <small>تومان مانده</small>
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── بازطراحی کامل: انتخاب سریع اقلام پیشنهادی با لوگوهای روشن اختصاصی ── */}
            <div className="cl-presets-box">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="cl-section-icon is-sm" data-tone="mint">
                    <Icon name="sparkle" size={16} />
                  </span>
                  <div>
                    <h4 className="text-sm font-extrabold text-[var(--text)]">
                      انتخاب سریع اقلام پیشنهادی (افزودن مستقیم یا انتخاب جهت ویرایش)
                    </h4>
                    <p className="text-[11px] text-[var(--text-3)]">
                      برای پر شدن در فرم روی کارت بزنید، یا دکمه «+ افزودن» را برای ثبت فوری بزنید
                    </p>
                  </div>
                </div>
                <span className="cl-mini-tag is-mint num">
                  {toFaDigits(String(availableQuickPresets.length))} قلم آماده
                </span>
              </div>

              <div className="cl-preset-grid">
                {availableQuickPresets.map((preset, idx) => {
                  const isAlreadyAdded = activePersonalPurchases.some((p) => p.title === preset.title);
                  const isSelectedForEdit = selectedPresetTitle === preset.title;
                  const { tone } = resolvePresetVisual(preset.title, preset.category);
                  const catLabel = KNOWN_PURCHASE_CATEGORIES[preset.category]?.label ?? preset.category;

                  return (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      data-tone={tone}
                      onClick={() => selectQuickPreset(preset)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          selectQuickPreset(preset);
                        }
                      }}
                      className={`cl-preset-card ${isSelectedForEdit ? "is-selected" : ""} ${isAlreadyAdded ? "is-added" : ""}`}
                    >
                      <div className="cl-preset-top">
                        <PresetItemLogo title={preset.title} category={preset.category} size={44} />
                        {isAlreadyAdded ? (
                          <span className="cl-preset-status is-added">
                            <Icon name="check" size={11} />
                            در لیست
                          </span>
                        ) : (
                          <span className="cl-preset-cat">{catLabel.split(" ")[0]}</span>
                        )}
                      </div>

                      <div className="cl-preset-body">
                        <p className="cl-preset-title">{preset.title}</p>
                        <p className="cl-preset-price num">
                          {toFaDigits(preset.defaultToman.toLocaleString("fa-IR"))} <small>تومان</small>
                        </p>
                        <p className="cl-preset-words" title={amountToWords(preset.defaultToman, "toman") ?? ""}>
                          {amountToWords(preset.defaultToman, "toman")}
                        </p>
                      </div>

                      <div className="cl-preset-actions">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addQuickPreset(preset);
                          }}
                          className={`cl-preset-add-btn ${isAlreadyAdded ? "is-more" : ""}`}
                          title="افزودن فوری به لیست خریدها"
                        >
                          <Icon name="plus" size={12} />
                          <span>{isAlreadyAdded ? "افزودن مجدد" : "افزودن فوری"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* فرم افزودن دستی یا ویرایش قلم انتخاب‌شده با انتخابگر کاشی دسته‌بندی */}
              <div className="cl-add-form">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--text)] flex items-center gap-1.5">
                    <Icon name="plus" size={14} className="text-[var(--action)]" />
                    {selectedPresetTitle ? `تنظیم و افزودن «${selectedPresetTitle}»` : "افزودن خرید جدید یا سفارشی"}
                  </span>
                  {selectedPresetTitle && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPresetTitle(null);
                        setNewTitle("");
                      }}
                      className="text-[11px] text-[var(--text-3)] hover:text-[var(--text)]"
                    >
                      پاک کردن فرم
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
                  <div className="md:col-span-5">
                    <input
                      type="text"
                      placeholder="عنوان خرید (مثلاً لوستر، اتو بخار، سرویس خواب...)"
                      value={newTitle}
                      onChange={(e) => {
                        setNewTitle(e.target.value);
                        if (!e.target.value) setSelectedPresetTitle(null);
                      }}
                      className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-xs font-semibold text-[var(--text)] outline-none focus:border-[var(--action)] transition-colors"
                    />
                  </div>
                  <div className="md:col-span-4 space-y-1">
                    <AmountInput
                      value={newAmount}
                      onValueChange={(val) => setNewAmount(Math.max(0, Number(val) || 0))}
                      className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-xs text-[var(--text)] num font-bold outline-none focus:border-[var(--action)] text-right"
                      unit="toman"
                      showWords={false}
                      placeholder="مبلغ (تومان)"
                    />
                    {newAmount > 0 && (
                      <p className="text-[10px] text-[var(--text-2)] font-semibold truncate px-1">
                        {amountToWords(newAmount, "toman")}
                      </p>
                    )}
                  </div>
                  <div className="md:col-span-3">
                    <button
                      type="button"
                      onClick={addNewPurchase}
                      disabled={!newTitle.trim()}
                      className="w-full py-2.5 px-4 rounded-xl bg-[var(--action)] text-[var(--on-ink)] font-bold text-xs hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Icon name="plus" size={14} /> افزودن به لیست
                    </button>
                  </div>
                </div>

                {/* انتخابگر روشن دسته‌بندی (جایگزین select بومی) */}
                <div className="cl-cat-picker" role="radiogroup" aria-label="انتخاب دسته‌بندی خرید">
                  {Object.entries(KNOWN_PURCHASE_CATEGORIES).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={newCategory === key}
                      onClick={() => setNewCategory(key)}
                      className={`cl-cat-pill ai-cat-tone-${key} ${newCategory === key ? "is-on" : ""}`}
                    >
                      <Icon name={meta.icon} size={13} />
                      <span>{meta.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* نوار تفکیک سهم بودجه هر دسته */}
            {dynamicCategories.length > 0 && totalSelectedPurchasesToman > 0 && (
              <div className="p-3.5 rounded-2xl bg-[var(--sunken)] border border-[var(--border)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[var(--text-2)]">سهم هر دسته از کل بودجه خریدهای تیک‌خورده:</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num font-black text-[var(--text)]">{full(totalSelectedPurchasesToman)}</span>
                    <span className="cl-mini-tag is-mint">{amountToWords(totalSelectedPurchasesToman, "toman")}</span>
                  </div>
                </div>
                <div className="ai-cat-bar" aria-hidden="true">
                  {dynamicCategories
                    .filter((cat) => cat.totalToman > 0)
                    .map((cat) => (
                      <span
                        key={cat.key}
                        className={`ai-cat-tone-${cat.key}`}
                        style={{ flexGrow: cat.totalToman }}
                        title={`${cat.label}: ${full(cat.totalToman)}`}
                      />
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--text-2)]">
                  {dynamicCategories.map((cat) => {
                    const sharePct =
                      totalSelectedPurchasesToman > 0 ? Math.round((cat.totalToman / totalSelectedPurchasesToman) * 100) : 0;
                    return (
                      <span key={cat.key} className={`inline-flex items-center gap-1.5 ai-cat-tone-${cat.key}`}>
                        <i className="inline-block w-2 h-2 rounded-full" style={{ background: "var(--cat-ink, var(--action))" }} />
                        <strong className="text-[var(--text)]">{cat.label}:</strong>
                        <span className="num">{short(cat.totalToman)} ت</span>
                        <span className="text-[var(--text-3)] num">({toFaDigits(String(sharePct))}٪)</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* فیلتر دسته‌بندی‌ها */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPurchaseFilter("all")}
                className={`cl-filter-pill ${purchaseFilter === "all" ? "is-on" : ""}`}
              >
                <Icon name="receipt" size={13} />
                <span>همه اقلام</span>
                <span className="cl-filter-cnt num">{toFaDigits(String(activePersonalPurchases.length))}</span>
              </button>
              {dynamicCategories.map((cat) => {
                const active = purchaseFilter === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setPurchaseFilter(cat.key)}
                    className={`cl-filter-pill ai-cat-tone-${cat.key} ${active ? "is-on" : "ai-cat-badge"}`}
                  >
                    <Icon name={cat.icon} size={13} />
                    <span>{cat.label}</span>
                    <span className="cl-filter-cnt num">{toFaDigits(String(cat.count))}</span>
                  </button>
                );
              })}
            </div>

            {/* فهرست کارت‌های خرید */}
            {activePersonalPurchases.length === 0 ? (
              <div className="cl-empty-box">
                <PresetItemLogo title="هدیه" category="other" size={48} className="mx-auto" />
                <p className="font-bold text-sm text-[var(--text)]">هنوز خریدی اضافه نکرده‌اید</p>
                <p className="text-xs text-[var(--text-3)] max-w-md mx-auto leading-relaxed">
                  از کاشی‌های «انتخاب سریع اقلام پیشنهادی» بالا یا فرم سفارشی استفاده کنید تا بودجه خریدها در نقدینگی محاسبه شود.
                </p>
              </div>
            ) : visiblePurchases.length === 0 ? (
              <div className="cl-empty-box">
                <p className="text-xs text-[var(--text-3)]">هیچ خریدی در این دسته‌بندی یافت نشد.</p>
              </div>
            ) : (
              <div className="cl-purchase-grid">
                {visiblePurchases.map((item) => {
                  const isEditing = editingPurchaseId === item.id;
                  const catMeta = KNOWN_PURCHASE_CATEGORIES[item.category];
                  const catLabel = catMeta?.label ?? item.categoryLabel ?? item.category;
                  const natureLabel = catMeta?.natureLabel ?? "برنامه‌ریزی";

                  if (isEditing) {
                    return (
                      <div key={item.id} className="cl-purchase-card is-editing">
                        <div className="flex items-center justify-between text-xs font-extrabold text-[var(--text)]">
                          <span className="flex items-center gap-1.5 text-[var(--action)]">
                            <Icon name="edit" size={14} /> ویرایش قلم خرید
                          </span>
                          <button type="button" onClick={cancelEditPurchase} className="cl-p-icon-btn" aria-label="بستن">
                            <Icon name="x" size={14} />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full text-xs font-bold bg-[var(--sunken)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-[var(--text)] outline-none focus:border-[var(--action)]"
                          placeholder="عنوان خرید"
                        />

                        <div className="space-y-1">
                          <label className="text-[11px] text-[var(--text-3)] block font-semibold">مبلغ برآوردی (تومان):</label>
                          <AmountInput
                            value={editAmount}
                            onValueChange={(val) => setEditAmount(Math.max(0, Number(val) || 0))}
                            className="w-full text-xs font-bold bg-[var(--sunken)] border border-[var(--border)] rounded-xl px-3 py-2 text-[var(--text)] num focus:border-[var(--action)] outline-none"
                            unit="toman"
                            showWords={false}
                            placeholder="۰"
                          />
                          {editAmount > 0 && (
                            <p className="text-[10.5px] text-[var(--text-2)] font-semibold px-1">
                              {amountToWords(editAmount, "toman")}
                            </p>
                          )}
                        </div>

                        <div className="cl-cat-picker is-compact">
                          {Object.entries(KNOWN_PURCHASE_CATEGORIES).map(([key, meta]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setEditCategory(key)}
                              className={`cl-cat-pill ai-cat-tone-${key} ${editCategory === key ? "is-on" : ""}`}
                            >
                              <span>{meta.label}</span>
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={cancelEditPurchase}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--sunken)] text-[var(--text-2)] hover:text-[var(--text)]"
                          >
                            انصراف
                          </button>
                          <button
                            type="button"
                            onClick={saveEditPurchase}
                            className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--action)] text-[var(--on-ink)] flex items-center gap-1.5 shadow-sm"
                          >
                            <Icon name="check" size={13} /> ذخیره تغییرات
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <article
                      key={item.id}
                      className={`cl-purchase-card ai-cat-tone-${item.category} ${item.selected ? "" : "is-muted"}`}
                    >
                      {/* ردیف اول: تیک، لوگوی دایره‌ای، عنوان کامل و دکمه‌های عملیات */}
                      <div className="cl-purchase-head">
                        <label className="cl-purchase-check">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={() => togglePurchase(item.id)}
                            className="w-4 h-4 accent-[var(--action)] rounded cursor-pointer"
                            aria-label={`انتخاب ${item.title}`}
                          />
                        </label>
                        <PresetItemLogo title={item.title} category={item.category} size={42} />
                        <div className="cl-purchase-id">
                          <h5 className="cl-purchase-title">{item.title}</h5>
                          <div className="cl-purchase-meta">
                            <span className="cl-purchase-badge ai-cat-badge">{catLabel}</span>
                            <span className="cl-purchase-nature">{natureLabel}</span>
                          </div>
                        </div>
                        <div className="cl-purchase-actions">
                          <button
                            type="button"
                            onClick={() =>
                              window.dispatchEvent(
                                new CustomEvent("assistant:ask", {
                                  detail: `می‌خواهم «${item.title}» با مبلغ تقریبی ${num(item.estimatedToman)} تومان بخرم. لطفاً با مشاور خرید بررسی کن آیا الان زمان مناسبی است و از کدام منبع تأمین شود؟`,
                                }),
                              )
                            }
                            className="cl-p-icon-btn is-ask"
                            title="تحلیل با مشاور خرید"
                          >
                            <Icon name="sparkle" size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditPurchase(item)}
                            className="cl-p-icon-btn"
                            title="ویرایش قلم خرید"
                          >
                            <Icon name="edit" size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePurchase(item.id)}
                            className="cl-p-icon-btn is-del"
                            title="حذف قلم خرید"
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </div>
                      </div>

                      {/* ردیف دوم: باکس مبلغ برآوردی و نمایش به حروف با فضای کافی */}
                      <div className="cl-purchase-footer">
                        <div className="cl-purchase-amount-row">
                          <span className="cl-purchase-amount-label">مبلغ برآوردی</span>
                          <div className="cl-purchase-input-wrap">
                            <AmountInput
                              value={item.estimatedToman}
                              onValueChange={(val) => updatePurchaseAmount(item.id, Number(val) || 0)}
                              disabled={!item.selected}
                              className="cl-purchase-input num"
                              unit="toman"
                              showWords={false}
                              placeholder="۰"
                            />
                            <span className="cl-purchase-unit">تومان</span>
                          </div>
                        </div>
                        {item.estimatedToman > 0 && (
                          <p className="cl-purchase-words" title={amountToWords(item.estimatedToman, "toman") ?? ""}>
                            {amountToWords(item.estimatedToman, "toman")}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          تب ۴: سناریوها و مشاوره (وضعیت اشتغال، ماتریس نرخ ارز و گفتگوی تخصصی)
         ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "scenarios" && (
        <div className="cl-panel space-y-5" role="tabpanel">
          {/* ۴ کاشی رنگی انتخاب سناریوی اشتغال */}
          <section className="cl-section-card space-y-4">
            <div className="cl-section-head">
              <span className="cl-section-icon" data-tone="cobalt">
                <Icon name="briefcase" size={18} />
              </span>
              <div>
                <h3 className="cl-section-title">سناریوسازی وضعیت اشتغال، قرارداد موقت و حقوق</h3>
                <p className="cl-section-sub">تأثیر مستقیم درآمد و ریسک تمدید قرارداد بر تاب‌آوری و فروش تتر</p>
              </div>
            </div>

            <div className="cl-job-grid">
              {JOB_SCENARIO_OPTIONS.map((opt) => {
                const active = jobScenario === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    data-tone={opt.tone}
                    onClick={() => setJobScenario(opt.key)}
                    className={`cl-job-tile ${active ? "is-on" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="cl-job-icon">
                        <Icon name={opt.icon} size={15} />
                      </span>
                      {active && (
                        <span className="cl-job-check">
                          <Icon name="check" size={12} />
                        </span>
                      )}
                    </div>
                    <strong className="text-xs font-extrabold text-[var(--text)]">{opt.title}</strong>
                    <span className="text-[11px] text-[var(--text-3)] leading-snug">{opt.desc}</span>
                  </button>
                );
              })}
            </div>

            {isJobActive ? (
              <div className="space-y-3.5 pt-1">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
                  <div className="md:col-span-5 cl-field-box">
                    <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">
                      حقوق ماهانه قرارداد / شغل (تومان):
                    </label>
                    <AmountInput
                      value={monthlySalary}
                      onValueChange={(val) => setMonthlySalary(Math.max(0, Number(val) || 0))}
                      className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm text-[var(--text)] num font-bold focus:border-[var(--action)] outline-none"
                      unit="toman"
                      showWords={true}
                    />
                  </div>

                  <div className="md:col-span-7 cl-field-box">
                    <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">
                      انتخاب سریع سطح حقوق ماهانه:
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[15_000_000, 20_000_000, 25_000_000, 35_000_000, 50_000_000].map((sal) => (
                        <button
                          key={sal}
                          type="button"
                          onClick={() => setMonthlySalary(sal)}
                          className={`cl-pill-btn num ${monthlySalary === sal ? "is-on" : ""}`}
                        >
                          {short(sal)} تومان
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {(jobScenario === "contract_3m" || jobScenario === "contract_renewed") && (
                  <div className="p-3.5 rounded-2xl bg-[var(--sunken)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[var(--text)]">مدت قرارداد اولیه:</span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 6].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setContractMonths(m)}
                            className={`cl-pill-btn num ${contractMonths === m ? "is-on" : ""}`}
                          >
                            {toFaDigits(String(m))} ماهه
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-2)]">
                      <span>
                        پوشش با حقوق: <strong className="num text-[var(--positive)]">{toFaDigits(String(activeSalaryMonths))} ماه</strong>
                      </span>
                      {monthsAtRisk > 0 && (
                        <span>
                          ماه‌های در ریسک: <strong className="num text-[var(--negative)]">{toFaDigits(String(monthsAtRisk))} ماه</strong>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="cl-verdict-tile is-pos flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[220px]">
                    <p className="font-extrabold flex items-center gap-1.5 text-sm">
                      <Icon name="check" size={16} />
                      {hasTetherOrCrypto
                        ? `نجات ${num(savedUsdtWithJob)} تتر از فروش اجباری در این دوره!`
                        : `تأمین ${short(totalSalaryInHorizon)} تومان جریان نقدی ورودی در این دوره`}
                    </p>
                    <p className="text-[11px] opacity-90 leading-relaxed">
                      {hasTetherOrCrypto
                        ? jobScenario === "contract_3m"
                          ? `در طول ${toFaDigits(String(activeSalaryMonths))} ماه قرارداد، حقوق دریافتی (${short(totalSalaryInHorizon)} ت) مخارج را پوشش می‌دهد و برای ${toFaDigits(String(monthsAtRisk))} ماه ریسک، معادل ${num(activeNeededUsdt)} تتر برنامه‌ریزی شده است.`
                          : `با این حقوق، فروش تتر از ${num(neededUsdtBase)} تتر به ${num(activeNeededUsdt)} تتر کاهش می‌یابد.`
                        : `با حقوق ماهانه ${short(monthlySalary)} تومان، کل ورودی دوره به ${short(totalSalaryInHorizon)} تومان می‌رسد.`}
                    </p>
                  </div>
                  <div className="text-right num font-black text-base shrink-0 flex items-baseline gap-1">
                    <SignedToman sign="+" amount={hasTetherOrCrypto ? savedUsdtWithJob * rate : totalSalaryInHorizon} compact />
                  </div>
                </div>
              </div>
            ) : (
              <div className="cl-info-strip">
                <span className="cl-info-icon">
                  <Icon name="shield" size={16} />
                </span>
                <p className="text-xs text-[var(--text-2)] leading-relaxed">
                  {hasTetherOrCrypto
                    ? "در حالت بدون شغل، تمام مخارج، اقساط و خریدهای آینده از صندوق تتری و موجودی ریالی تأمین می‌شود تا سرمایه اصلی ترید حفظ گردد."
                    : "در حالت بدون شغل، تمام مخارج، اقساط و خریدهای آینده از موجودی نقد و پس‌انداز بانکی تأمین می‌شود."}
                </p>
              </div>
            )}
          </section>

          {/* ماتریس حساسیت نرخ ارز (جدول دسکتاپ + کارت‌های موبایل PWA) */}
          {hasTetherOrCrypto && (
            <section className="cl-section-card space-y-3.5">
              <div className="cl-section-head">
                <span className="cl-section-icon" data-tone="amber">
                  <Icon name="reports" size={18} />
                </span>
                <div>
                  <h3 className="cl-section-title">ماتریس تحلیل حساسیت نرخ تتر (۳۲۰ تا ۵۵۰ هزار تومان)</h3>
                  <p className="cl-section-sub">
                    روی هر نرخ کلیک کنید تا مبنای محاسبات کل برنامه روی آن تنظیم شود · کسری فعال: <strong className="num">{short(activeDeficitToman)} تومان</strong>
                  </p>
                </div>
              </div>

              {/* نمای جدول دسکتاپ */}
              <div className="cl-fx-table-wrap">
                <table className="w-full text-xs text-right border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--text-3)] bg-[var(--sunken)]">
                      <th className="py-2.5 px-3">سناریوی نرخ تتر</th>
                      <th className="py-2.5 px-3">نرخ هر تتر</th>
                      <th className="py-2.5 px-3">تتر لازم جهت فروش</th>
                      <th className="py-2.5 px-3">مانده تتر</th>
                      <th className="py-2.5 px-3">حفظ سرمایه</th>
                      <th className="py-2.5 px-3">ارزیابی</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {sensitivityRates.map((r) => {
                      const req = activeDeficitToman > 0 ? Math.ceil(activeDeficitToman / r) : 0;
                      const rem = Math.max(0, totalUsdt - req);
                      const preservedPct = totalUsdt > 0 ? Math.round((rem / totalUsdt) * 100) : 100;
                      const isCurrent = r === rate;
                      const label =
                        r === Math.round(baseRate)
                          ? "نرخ روز بازار"
                          : r >= 320_000
                            ? `جهش تورمی ${short(r)}`
                            : isCurrent
                              ? "نرخ انتخابی فعلی"
                              : `سناریوی ${short(r)}`;
                      const savedComparedToBase =
                        baseRate > 0 && activeDeficitToman > 0
                          ? Math.max(0, Math.ceil(activeDeficitToman / baseRate) - req)
                          : 0;

                      return (
                        <tr
                          key={r}
                          onClick={() => setRate(r)}
                          className={`cursor-pointer transition-colors ${
                            isCurrent ? "bg-[var(--accent-soft)] font-bold" : "hover:bg-[var(--sunken)]"
                          }`}
                        >
                          <td className="py-2.5 px-3 flex items-center gap-1.5">
                            {isCurrent && <span className="w-2 h-2 rounded-full bg-[var(--action)] shrink-0" />}
                            <span>{label}</span>
                          </td>
                          <td className="py-2.5 px-3 num font-semibold">{num(r)} تومان</td>
                          <td className="py-2.5 px-3 num text-[var(--negative)] font-black">{num(req)} تتر</td>
                          <td className="py-2.5 px-3 num text-[var(--positive)] font-semibold">{num(rem)} تتر</td>
                          <td className="py-2.5 px-3 num">{toFaDigits(String(preservedPct))}٪</td>
                          <td className="py-2.5 px-3 text-[var(--text-3)]">
                            {r >= 320_000 ? (
                              <span className="text-[var(--positive)] font-semibold">
                                صرفه‌جویی {num(savedComparedToBase)} تتر
                              </span>
                            ) : isCurrent ? (
                              "مبنای فعلی"
                            ) : (
                              "تنظیم با کلیک"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* نمای کارت‌های واکنش‌گرا برای PWA موبایل */}
              <div className="cl-fx-cards">
                {sensitivityRates.map((r) => {
                  const req = activeDeficitToman > 0 ? Math.ceil(activeDeficitToman / r) : 0;
                  const rem = Math.max(0, totalUsdt - req);
                  const preservedPct = totalUsdt > 0 ? Math.round((rem / totalUsdt) * 100) : 100;
                  const isCurrent = r === rate;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRate(r)}
                      className={`cl-fx-card ${isCurrent ? "is-on" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-xs font-extrabold text-[var(--text)] num">{num(r)} تومان</strong>
                        <span className="cl-mini-tag is-mint num">حفظ {toFaDigits(String(preservedPct))}٪</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[var(--negative)] font-bold num">فروش: {num(req)} تتر</span>
                        <span className="text-[var(--positive)] font-bold num">مانده: {num(rem)} تتر</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* گفتگوی مستقیم و سوالات تخصصی با دستیار هوشمند */}
          <section className="cl-section-card space-y-4">
            <div className="cl-section-head">
              <span className="cl-section-icon" data-tone="mint">
                <Icon name="sparkle" size={18} />
              </span>
              <div>
                <h3 className="cl-section-title">گفتگوی مستقیم و مشاوره تخصصی با دستیار هوشمند</h3>
                <p className="cl-section-sub">
                  ارسال خودکار تمام اعداد و سناریوهای فعال شما همراه با پرسش انتخابی به گفتگوی دستیار
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {quickQuestions.map((q, idx) => {
                const tones = ["mint", "cobalt", "amber", "emerald", "rose"] as const;
                const tone = tones[idx % tones.length];
                return (
                  <button
                    key={q.title}
                    type="button"
                    data-tone={tone}
                    onClick={() => askAssistantQuestion(q.prompt)}
                    className="cl-q-card"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <strong className="text-xs font-extrabold text-[var(--text)]">{q.title}</strong>
                      <span className="cl-q-badge">{q.badge}</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-3)] line-clamp-2 leading-relaxed">{q.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-3 border-t border-[var(--border)]">
              <label className="block text-xs font-bold text-[var(--text-2)]">
                یا سوال اختصاصی خود را مستقیماً بپرسید:
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  rows={2}
                  value={customQuestion}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                  placeholder={
                    isOwner
                      ? "مثال: اگر قراردادم تمدید نشد و تتر تا ۴۵۰ هزار بالا رفت، قسط‌ها و خرید جهیزیه را چطور هماهنگ کنم؟"
                      : "مثال: اگر تورم افزایش یابد یا درآمد تغییر کند، موجودی نقد تا چند ماه پاسخگو است؟"
                  }
                  className="flex-1 bg-[var(--sunken)] border border-[var(--border)] rounded-xl p-3 text-xs text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:border-[var(--action)] resize-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customQuestion.trim()) {
                      askAssistantQuestion(customQuestion.trim());
                      setCustomQuestion("");
                    }
                  }}
                  disabled={!customQuestion.trim()}
                  className="py-2.5 px-4 rounded-xl bg-[var(--action)] text-[var(--on-ink)] font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50 shrink-0 sm:self-stretch"
                >
                  <Icon name="sparkle" size={14} />
                  ارسال سوال به دستیار
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={askAssistantWithScenario}
                className="text-xs font-semibold text-[var(--action)] hover:underline flex items-center gap-1.5"
              >
                <Icon name="reports" size={13} />
                ارسال گزارش کامل اعداد این سناریو به دستیار
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
