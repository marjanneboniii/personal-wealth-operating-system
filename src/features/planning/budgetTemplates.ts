/**
 * الگوهای بودجه رویداد و پروژه — خرید کالا، لوازم خانه، عقد، عروسی، تعویض ماشین…
 *
 * PURE and shared by the form and the page. A template only pre-fills a tag
 * budget (name, tag, suggested lines) and gives it a colour and an icon; the
 * money rules are the tag budget's own.
 */
import type { IconName } from "@/components/ui/Icon";

export type BudgetTemplateKey =
  | "appliances"
  | "tech"
  | "dowry"
  | "engagement"
  | "wedding"
  | "car"
  | "car_service"
  | "house"
  | "renovation"
  | "trip"
  | "education"
  | "medical"
  | "celebration"
  | "fashion"
  | "custom";

export type BudgetTemplate = {
  key: BudgetTemplateKey;
  title: string;
  /** One line under the title in the picker. */
  hint: string;
  icon: IconName;
  /** Accent colour; the soft tints are derived from it in CSS. */
  tone: string;
  name: string;
  tag: string;
  /** Suggested lines (ریز اقلام) — the user keeps the ones they need. */
  items: string[];
  /** Months from today to the default end of the period. */
  months: number;
  /** Mostly a matter of SAVING money first — point to «هدف مالی» as well. */
  savings?: boolean;
};

export const BUDGET_TEMPLATES: BudgetTemplate[] = [
  {
    key: "appliances",
    title: "خرید کالا و لوازم خانه",
    hint: "لوازم برقی، مبلمان، فرش و وسایل منزل",
    icon: "home",
    tone: "#0f8a7c",
    name: "خرید لوازم خانه",
    tag: "لوازم_خانه",
    items: [
      "یخچال و فریزر",
      "ماشین لباسشویی",
      "جاروبرقی",
      "تلویزیون",
      "مبلمان",
      "فرش و قالی",
      "کولر و تهویه",
      "لوازم آشپزخانه",
    ],
    months: 3,
  },
  {
    key: "tech",
    title: "دیجیتال و گجت",
    hint: "موبایل، لپ‌تاپ، تبلت و تجهیزات کاری",
    icon: "phone",
    tone: "#2d64b3",
    name: "خرید دیجیتال",
    tag: "دیجیتال",
    items: [
      "موبایل",
      "لپ‌تاپ",
      "تبلت",
      "ساعت هوشمند",
      "هدفون",
      "لوازم جانبی و گارانتی",
    ],
    months: 3,
  },
  {
    key: "dowry",
    title: "جهیزیه",
    hint: "لوازم اصلی، ظروف، فرش و چیدمان",
    icon: "bag",
    tone: "#b8552a",
    name: "جهیزیه",
    tag: "جهیزیه",
    items: [
      "لوازم برقی بزرگ",
      "وسایل آشپزخانه",
      "فرش و پرده",
      "مبلمان و سرویس خواب",
      "ظروف و پذیرایی",
      "خرده‌ریز خانه",
    ],
    months: 9,
  },
  {
    key: "engagement",
    title: "مراسم عقد",
    hint: "حلقه، طلا، لباس و محضر",
    icon: "ring",
    tone: "#c0841a",
    name: "مراسم عقد",
    tag: "عقد",
    items: ["حلقه", "سرویس طلا", "لباس", "آینه و شمعدان", "محضر", "تالار و پذیرایی", "عکس و فیلم", "خرید عقد"],
    months: 6,
  },
  {
    key: "wedding",
    title: "عروسی",
    hint: "تالار، لباس، آرایشگاه و تشریفات",
    icon: "heart",
    tone: "#d9577a",
    name: "عروسی",
    tag: "عروسی",
    items: ["تالار و پذیرایی", "لباس عروس و داماد", "آرایشگاه", "عکس و فیلم", "کارت دعوت", "ماشین عروس", "گل‌آرایی", "موسیقی", "جهیزیه"],
    months: 9,
  },
  {
    key: "car",
    title: "تعویض یا خرید ماشین",
    hint: "مابه‌التفاوت، کارشناسی و انتقال سند",
    icon: "car",
    tone: "#1e5fa8",
    name: "تعویض ماشین",
    tag: "تعویض_ماشین",
    items: ["مابه‌التفاوت خرید", "کارشناسی", "انتقال سند و مالیات", "بیمه", "کمیسیون", "لوازم جانبی"],
    months: 6,
    savings: true,
  },
  {
    key: "car_service",
    title: "سرویس و نگهداری خودرو",
    hint: "بیمه، لاستیک، تعمیرات و سرویس دوره‌ای",
    icon: "shield",
    tone: "#3b6fd8",
    name: "سرویس خودرو",
    tag: "سرویس_خودرو",
    items: ["بیمه شخص ثالث و بدنه", "لاستیک", "سرویس و روغن", "لوازم یدکی", "صافکاری و نقاشی", "کارواش و دیتیلینگ"],
    months: 3,
  },
  {
    key: "house",
    title: "خانه بزرگ‌تر و جابه‌جایی",
    hint: "پیش‌پرداخت، کمیسیون، اسباب‌کشی",
    icon: "accounts",
    tone: "#1f9d7a",
    name: "خانه بزرگ‌تر",
    tag: "خانه_جدید",
    items: ["پیش‌پرداخت", "کمیسیون مشاور املاک", "اسباب‌کشی", "نقاشی و تعمیرات", "وسایل جدید", "هزینه انتقال سند"],
    months: 12,
    savings: true,
  },
  {
    key: "renovation",
    title: "بازسازی و دکوراسیون",
    hint: "مصالح، دستمزد، کابینت و نقاشی",
    icon: "hammer",
    tone: "#b8651f",
    name: "بازسازی خانه",
    tag: "بازسازی",
    items: ["مصالح", "دستمزد", "کابینت", "نقاشی", "کف‌پوش", "لوازم برقی", "روشنایی و لوستر"],
    months: 4,
  },
  {
    key: "trip",
    title: "سفر و تفریح",
    hint: "بلیت، اقامت، خوراک و گشت",
    icon: "plane",
    tone: "#0f93b8",
    name: "سفر",
    tag: "سفر",
    items: ["بلیت", "اقامت", "خوراک", "گشت و تفریح", "سوغاتی", "بیمه و عوارض"],
    months: 2,
  },
  {
    key: "education",
    title: "تحصیل و آموزش",
    hint: "شهریه، دوره تخصصی، کتاب و آزمون",
    icon: "book",
    tone: "#2c6b4f",
    name: "آموزش و دوره",
    tag: "آموزش",
    items: ["شهریه دانشگاه یا مدرسه", "دوره آموزشی", "کتاب و جزوه", "ثبت‌نام آزمون", "لوازم‌التحریر"],
    months: 6,
  },
  {
    key: "medical",
    title: "سلامت و درمان",
    hint: "دندانپزشکی، آزمایش، دارو و عمل",
    icon: "heart",
    tone: "#d04246",
    name: "سلامت و درمان",
    tag: "سلامت",
    items: ["دندانپزشکی", "ویزیت و آزمایش", "دارو", "عینک یا تجهیزات", "بیمه تکمیلی"],
    months: 3,
  },
  {
    key: "celebration",
    title: "جشن، تولد و هدیه",
    hint: "تولد، سالگرد، مهمانی و کادو",
    icon: "gift",
    tone: "#c2691b",
    name: "جشن و هدیه",
    tag: "جشن_تولد",
    items: ["کیک و شیرینی", "پذیرایی و شام", "هدیه", "تزیینات و گل", "عکاسی"],
    months: 1,
  },
  {
    key: "fashion",
    title: "پوشاک و استایل",
    hint: "لباس، کفش، کیف و خرید فصلی",
    icon: "shirt",
    tone: "#0f889e",
    name: "خرید پوشاک",
    tag: "پوشاک",
    items: ["لباس مجلسی یا رسمی", "لباس روزمره", "کفش و کتانی", "کیف و اکسسوری"],
    months: 2,
  },
  {
    key: "custom",
    title: "بودجه دلخواه",
    hint: "هر رویداد یا پروژه دیگری",
    icon: "sparkle",
    tone: "#0f8a7c",
    name: "",
    tag: "",
    items: [],
    months: 3,
  },
];

const BY_KEY = new Map(BUDGET_TEMPLATES.map((t) => [t.key, t]));

export function budgetTemplate(key: string | null | undefined): BudgetTemplate | null {
  return (key && BY_KEY.get(key as BudgetTemplateKey)) || null;
}

export function isBudgetTemplateKey(key: string | null | undefined): key is BudgetTemplateKey {
  return !!key && BY_KEY.has(key as BudgetTemplateKey);
}
