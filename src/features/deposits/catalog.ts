/**
 * کاتالوگ سپرده‌های بانکی و صندوق‌های درآمد ثابت بورسی برای بخش ثبت سپرده.
 * بدون وابستگی به دیتابیس یا شبکه — داده‌های مرجع جهت انتخاب سریع، جستجو و پیش‌فرض‌گذاری نرخ سود.
 */

import { FUND_CATALOG } from "@/features/funds/catalogData";

export type BankDepositCategory =
  | "long_term"
  | "short_term"
  | "certificate"
  | "plan"
  | "qarz";

export type BankDepositTypeOption = {
  id: string;
  label: string;
  category: BankDepositCategory;
  categoryLabel: string;
  defaultRate: string;
  rateRangeLabel: string;
  termMonths: number | null;
  hasMonthlyInterest: boolean;
  tone: string;
  hint: string;
};

export const BANK_DEPOSIT_TYPES: readonly BankDepositTypeOption[] = [
  {
    id: "long-1y",
    label: "سپرده بلندمدت یک‌ساله",
    category: "long_term",
    categoryLabel: "بلندمدت",
    defaultRate: "20.5",
    rateRangeLabel: "۲۰.۵٪ (تا ۲۹٪ در برخی طرح‌ها)",
    termMonths: 12,
    hasMonthlyInterest: true,
    tone: "#0f8a7c",
    hint: "سود ماهانهٔ ثابت تا سررسید ۱ ساله",
  },
  {
    id: "long-2y",
    label: "سپرده بلندمدت دوساله",
    category: "long_term",
    categoryLabel: "بلندمدت",
    defaultRate: "21.5",
    rateRangeLabel: "۲۱.۵٪ سالانه",
    termMonths: 24,
    hasMonthlyInterest: true,
    tone: "#0f889e",
    hint: "نرخ بالاتر برای دورهٔ ۲ ساله",
  },
  {
    id: "long-3y",
    label: "سپرده بلندمدت سه‌ساله",
    category: "long_term",
    categoryLabel: "بلندمدت",
    defaultRate: "22.5",
    rateRangeLabel: "۲۲.۵٪ سالانه",
    termMonths: 36,
    hasMonthlyInterest: true,
    tone: "#2d64b3",
    hint: "بالاترین نرخ مصوب بلندمدت بانکی",
  },
  {
    id: "short-regular",
    label: "سپرده کوتاه‌مدت عادی",
    category: "short_term",
    categoryLabel: "کوتاه‌مدت",
    defaultRate: "5",
    rateRangeLabel: "۵٪ تا ۱۷٪ (روزشمار/ماهشمار)",
    termMonths: null,
    hasMonthlyInterest: true,
    tone: "#0284c7",
    hint: "دسترسی آزاد به پول + واریز سود ماهانه",
  },
  {
    id: "short-special",
    label: "سپرده کوتاه‌مدت ویژه (۳ یا ۶ ماهه)",
    category: "short_term",
    categoryLabel: "کوتاه‌مدت",
    defaultRate: "17",
    rateRangeLabel: "۱۲٪ تا ۱۷٪",
    termMonths: 6,
    hasMonthlyInterest: true,
    tone: "#059669",
    hint: "سود بیشتر از کوتاه‌مدت عادی با دورهٔ کوتاه",
  },
  {
    id: "certificate",
    label: "اوراق گواهی سپرده",
    category: "certificate",
    categoryLabel: "گواهی سپرده",
    defaultRate: "23",
    rateRangeLabel: "۲۰.۵٪ تا ۳۰٪",
    termMonths: 12,
    hasMonthlyInterest: true,
    tone: "#b87a1a",
    hint: "اوراق بانکی با سود بالا و سررسید مشخص",
  },
  {
    id: "plan",
    label: "سپرده طرح‌دار بانکی",
    category: "plan",
    categoryLabel: "طرح‌دار",
    defaultRate: "15",
    rateRangeLabel: "متغیر (همراه امتیاز تسهیلات)",
    termMonths: null,
    hasMonthlyInterest: true,
    tone: "#8b4c24",
    hint: "طرح‌های ویژه بانک‌ها (وام + سود)",
  },
  {
    id: "qarz-savings",
    label: "قرض‌الحسنه پس‌انداز",
    category: "qarz",
    categoryLabel: "قرض‌الحسنه",
    defaultRate: "0",
    rateRangeLabel: "۰٪ (بدون سود ماهانه)",
    termMonths: null,
    hasMonthlyInterest: false,
    tone: "#64748b",
    hint: "بدون سود نقدی؛ ویژه قرعه‌کشی و امتیاز وام",
  },
  {
    id: "qarz-current",
    label: "قرض‌الحسنه جاری",
    category: "qarz",
    categoryLabel: "قرض‌الحسنه",
    defaultRate: "0",
    rateRangeLabel: "۰٪ (بدون سود ماهانه)",
    termMonths: null,
    hasMonthlyInterest: false,
    tone: "#475569",
    hint: "حساب جاری و دسته‌چک بدون سود ماهانه",
  },
];

export type DepositBankOption = {
  id: string;
  name: string;
  logo: string;
};

export const DEPOSIT_BANKS: readonly DepositBankOption[] = [
  { id: "mellat", name: "بانک ملت", logo: "/ir-icons/banks/mellat.svg" },
  { id: "melli", name: "بانک ملی ایران", logo: "/ir-icons/banks/melli.svg" },
  { id: "saderat", name: "بانک صادرات", logo: "/ir-icons/banks/saderat.svg" },
  { id: "tejarat", name: "بانک تجارت", logo: "/ir-icons/banks/tejarat.svg" },
  { id: "sepah", name: "بانک سپه", logo: "/ir-icons/banks/sepah.svg" },
  { id: "pasargad", name: "بانک پاسارگاد", logo: "/ir-icons/banks/pasargad.svg" },
  { id: "saman", name: "بانک سامان", logo: "/ir-icons/banks/saman.svg" },
  { id: "blubank", name: "بلوبانک", logo: "/ir-icons/banks/blubank.svg" },
  { id: "parsian", name: "بانک پارسیان", logo: "/ir-icons/banks/parsian.svg" },
  { id: "keshavarzi", name: "بانک کشاورزی", logo: "/ir-icons/banks/keshavarzi.svg" },
  { id: "maskan", name: "بانک مسکن", logo: "/ir-icons/banks/maskan.svg" },
  { id: "refah", name: "بانک رفاه کارگران", logo: "/ir-icons/banks/refah.svg" },
  { id: "shahr", name: "بانک شهر", logo: "/ir-icons/banks/shahr.svg" },
  { id: "eghtesad-novin", name: "بانک اقتصاد نوین", logo: "/ir-icons/banks/eghtesad-novin.svg" },
  { id: "sina", name: "بانک سینا", logo: "/ir-icons/banks/sina.svg" },
  { id: "ayandeh", name: "بانک آینده", logo: "/ir-icons/banks/ayandeh.svg" },
  { id: "karafarin", name: "بانک کارآفرین", logo: "/ir-icons/banks/karafarin.svg" },
  { id: "dey", name: "بانک دی", logo: "/ir-icons/banks/dey.svg" },
  { id: "sarmayeh", name: "بانک سرمایه", logo: "/ir-icons/banks/sarmayeh.svg" },
  { id: "gardeshgari", name: "بانک گردشگری", logo: "/ir-icons/banks/gardeshgari.svg" },
  { id: "iran-zamin", name: "بانک ایران زمین", logo: "/ir-icons/banks/iran-zamin.svg" },
  { id: "khavar-mianeh", name: "بانک خاورمیانه", logo: "/ir-icons/banks/khavar-mianeh.svg" },
  { id: "sanat-madan", name: "بانک صنعت و معدن", logo: "/ir-icons/banks/sanat-madan.svg" },
  { id: "tosee-saderat", name: "بانک توسعه صادرات", logo: "/ir-icons/banks/tosee-saderat.svg" },
  { id: "tosee-taavon", name: "بانک توسعه تعاون", logo: "/ir-icons/banks/tosee-taavon.svg" },
  { id: "postbank", name: "پست بانک ایران", logo: "/ir-icons/banks/postbank.svg" },
  { id: "mehr-iran", name: "بانک قرض‌الحسنه مهر ایران", logo: "/ir-icons/banks/mehr-iran.svg" },
  { id: "resalat", name: "بانک قرض‌الحسنه رسالت", logo: "/ir-icons/banks/resalat.svg" },
  { id: "melal", name: "موسسه اعتباری ملل", logo: "/ir-icons/banks/melall.svg" },
];

export type FundPayoutMode = "monthly" | "compound";

export type FixedIncomeFundOption = {
  symbol: string;
  name: string;
  manager: string;
  payoutMode: FundPayoutMode;
  estimatedRate: string;
  tone: string;
};

const FUND_META: Record<string, { manager: string; payoutMode: FundPayoutMode; estimatedRate: string; tone: string }> = {
  "کمند": { manager: "سبدگردان کاریزما", payoutMode: "monthly", estimatedRate: "32", tone: "#2d64b3" },
  "همای": { manager: "گروه مالی آگاه", payoutMode: "monthly", estimatedRate: "31", tone: "#0f889e" },
  "اعتماد": { manager: "تامین سرمایه لوتوس پارسیان", payoutMode: "monthly", estimatedRate: "30", tone: "#0f8a7c" },
  "سپر": { manager: "سبدگردان بیدار", payoutMode: "monthly", estimatedRate: "31", tone: "#0284c7" },
  "پارند": { manager: "تامین سرمایه سپهر", payoutMode: "monthly", estimatedRate: "30", tone: "#059669" },
  "آوند": { manager: "سبدگردان مفید", payoutMode: "compound", estimatedRate: "33", tone: "#2d64b3" },
  "افران": { manager: "مشاور سرمایه‌گذاری ترنج", payoutMode: "compound", estimatedRate: "34", tone: "#0f8a7c" },
  "یاقوت": { manager: "گروه مالی آگاه", payoutMode: "compound", estimatedRate: "33", tone: "#be123c" },
  "لبخند": { manager: "سبدگردان فارابی", payoutMode: "compound", estimatedRate: "34", tone: "#0f889e" },
  "کارا": { manager: "تامین سرمایه کاردان", payoutMode: "compound", estimatedRate: "34", tone: "#b87a1a" },
  "کیان": { manager: "مدیریت دارایی کیان", payoutMode: "compound", estimatedRate: "33", tone: "#2d64b3" },
  "ثبات": { manager: "سبدگردان ویستا", payoutMode: "compound", estimatedRate: "33", tone: "#0284c7" },
  "فردا": { manager: "اکسیر", payoutMode: "monthly", estimatedRate: "30", tone: "#059669" },
  "گنجینه": { manager: "آینده روشن", payoutMode: "monthly", estimatedRate: "30", tone: "#b87a1a" },
  "خاتم": { manager: "ایساتیس پویا", payoutMode: "monthly", estimatedRate: "29", tone: "#0f889e" },
  "سپیدما": { manager: "سبدگردان دماوند", payoutMode: "monthly", estimatedRate: "29", tone: "#2d64b3" },
  "مانی": { manager: "کارگزاری بورس", payoutMode: "monthly", estimatedRate: "29", tone: "#0f8a7c" },
  "نوین": { manager: "تامین سرمایه نوین", payoutMode: "monthly", estimatedRate: "30", tone: "#0284c7" },
  "امین‌یکم": { manager: "تامین سرمایه امین", payoutMode: "monthly", estimatedRate: "30", tone: "#059669" },
  "دارا": { manager: "سبدگردان الگوریتم", payoutMode: "compound", estimatedRate: "32", tone: "#b87a1a" },
  "صایند": { manager: "آینده درخشان", payoutMode: "monthly", estimatedRate: "30", tone: "#0f889e" },
};

const EXTRA_FIXED_INCOME_FUNDS: readonly FixedIncomeFundOption[] = [
  { symbol: "کارآمد", name: "صندوق درآمد ثابت کارآمد", manager: "تامین سرمایه کارآمد", payoutMode: "monthly", estimatedRate: "31", tone: "#0f8a7c" },
  { symbol: "پاسارگاد", name: "صندوق درآمد ثابت پاسارگاد", manager: "گروه مالی پاسارگاد", payoutMode: "monthly", estimatedRate: "31", tone: "#b87a1a" },
  { symbol: "تداوم", name: "صندوق تداوم اطمینان تمدن", manager: "تامین سرمایه تمدن", payoutMode: "compound", estimatedRate: "33", tone: "#2d64b3" },
  { symbol: "آرامش", name: "صندوق درآمد ثابت آرامش", manager: "سبدگردان آرامش", payoutMode: "compound", estimatedRate: "32", tone: "#0f889e" },
  { symbol: "سهند", name: "صندوق درآمد ثابت آسمان سهند", manager: "سبدگردان آسمان", payoutMode: "monthly", estimatedRate: "32", tone: "#0284c7" },
  { symbol: "هدیه", name: "صندوق درآمد ثابت هدیه فارابی", manager: "سبدگردان فارابی", payoutMode: "monthly", estimatedRate: "30", tone: "#059669" },
];

export const FIXED_INCOME_FUNDS: readonly FixedIncomeFundOption[] = [
  ...FUND_CATALOG.filter((f) => f.kind === "fixed_income").map((f) => {
    const meta = FUND_META[f.symbol] ?? {
      manager: "صندوق بورسی",
      payoutMode: "monthly" as FundPayoutMode,
      estimatedRate: "30",
      tone: "#2d64b3",
    };
    return {
      symbol: f.symbol,
      name: f.name,
      manager: meta.manager,
      payoutMode: meta.payoutMode,
      estimatedRate: meta.estimatedRate,
      tone: meta.tone,
    };
  }),
  ...EXTRA_FIXED_INCOME_FUNDS,
].sort((a, b) => {
  // Monthly cash-dividend funds first, then compound NAV funds
  if (a.payoutMode !== b.payoutMode) return a.payoutMode === "monthly" ? -1 : 1;
  return a.symbol.localeCompare(b.symbol, "fa");
});
