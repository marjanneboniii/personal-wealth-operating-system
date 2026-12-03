"use client";

/**
 * Dedicated minimal pastel-circle line-SVG logo system for Personal Inflation Tracker items.
 * Follows the exact Tavazon circular pastel grammar (soft pastel circle + crisp 1.75px
 * single-color stroke SVG, zero multi-part painted illustrations, zero purple).
 */

export type InflationEmblemKind =
  | "engine_oil"
  | "hydraulic_oil"
  | "gearbox_oil"
  | "tire_pair"
  | "iphone"
  | "appliance"
  | "rice"
  | "flour"
  | "saffron"
  | "pistachio_green"
  | "pistachio_yellow"
  | "walnut"
  | "nuts"
  | "edible_oil"
  | "dairy"
  | "protein"
  | "produce"
  | "beverage"
  | "cleaning"
  | "tech"
  | "brand"
  | "generic";

export type InflationCatalogGroup = "auto" | "grocery" | "nuts" | "tech_home";

export type InflationCatalogPreset = {
  key: string;
  name: string;
  categoryName: string;
  unit: string;
  group: InflationCatalogGroup;
  emblem: InflationEmblemKind;
  keywords: string;
  brandHint?: string;
};

export const INFLATION_CATALOG_GROUPS: { key: InflationCatalogGroup; label: string }[] = [
  { key: "auto", label: "خودرو و روغن" },
  { key: "grocery", label: "خواروبار و لبنیات" },
  { key: "nuts", label: "زعفران، پسته و آجیل" },
  { key: "tech_home", label: "موبایل، برند و خانه" },
];

export const INFLATION_CATALOG_PRESETS: InflationCatalogPreset[] = [
  // خودرو و مصرفی
  {
    key: "engine_oil",
    name: "روغن موتور",
    categoryName: "سوخت و نگهداری خودرو",
    unit: "لیتر",
    group: "auto",
    emblem: "engine_oil",
    keywords: "روغن موتور بهران ایرانول اسپیدی پارس کاسترول توتال شل موبیل لیکومولی 10w40 5w30",
    brandHint: "مثلاً ایرانول رویال، بهران سوپر پیشتاز یا کاسترول",
  },
  {
    key: "hydraulic_oil",
    name: "روغن هیدرولیک",
    categoryName: "سوخت و نگهداری خودرو",
    unit: "لیتر",
    group: "auto",
    emblem: "hydraulic_oil",
    keywords: "روغن هیدرولیک فرمان ATF بهران ایرانول پارس",
    brandHint: "مثلاً بهران هیدرولیک یا ATF",
  },
  {
    key: "gearbox_oil",
    name: "روغن گیربکس",
    categoryName: "سوخت و نگهداری خودرو",
    unit: "لیتر",
    group: "auto",
    emblem: "gearbox_oil",
    keywords: "روغن گیربکس واسکازین دنده اتوماتیک دستی CVT",
    brandHint: "مثلاً واسکازین 75W80 یا روغن گیربکس اتومات",
  },
  {
    key: "tire_pair",
    name: "لاستیک خودرو (جفت)",
    categoryName: "سوخت و نگهداری خودرو",
    unit: "جفت",
    group: "auto",
    emblem: "tire_pair",
    keywords: "لاستیک تایر جفت بارز کویر یزد میشلن هانکوک کومهو نکسن یوکوهاما رینگ",
    brandHint: "مثلاً بارز، کویر تایر، هانکوک یا میشلن",
  },

  // خواروبار و لبنیات
  {
    key: "rice",
    name: "برنج ایرانی",
    categoryName: "نان و غلات",
    unit: "کیلوگرم",
    group: "grocery",
    emblem: "rice",
    keywords: "برنج طارم هاشمی دمسیاه فجر عنبربو گیلان مازندران گلستان طبیعت",
    brandHint: "مثلاً هاشمی گیلان، طارم فریدونکنار یا گلستان",
  },
  {
    key: "flour",
    name: "آرد",
    categoryName: "نان و غلات",
    unit: "کیلوگرم",
    group: "grocery",
    emblem: "flour",
    keywords: "آرد گندم سفید سبوس‌دار قنادی نول زر ماکارون رشد",
    brandHint: "مثلاً آرد گندم سفید یا سبوس‌دار",
  },
  {
    key: "edible_oil",
    name: "روغن خوراکی",
    categoryName: "روغن",
    unit: "لیتر",
    group: "grocery",
    emblem: "edible_oil",
    keywords: "روغن خوراکی آفتابگردان سرخ‌کردنی پخت‌وپز زیتون لادن بهار اویلا غنچه",
    brandHint: "مثلاً لادن، اویلا یا بهار",
  },
  {
    key: "dairy",
    name: "شیر و لبنیات",
    categoryName: "لبنیات",
    unit: "بسته",
    group: "grocery",
    emblem: "dairy",
    keywords: "شیر ماست پنیر کره خامه کاله رامک میهن دامداران پگاه",
    brandHint: "مثلاً کاله، میهن یا پگاه",
  },
  {
    key: "protein",
    name: "گوشت و مرغ",
    categoryName: "پروتئین",
    unit: "کیلوگرم",
    group: "grocery",
    emblem: "protein",
    keywords: "گوشت قرمز گوسفندی گوساله مرغ فیله ماهی تخم‌مرغ",
    brandHint: "مثلاً ران گوسفندی یا مرغ تازه",
  },
  {
    key: "beverage",
    name: "چای و قهوه",
    categoryName: "نوشیدنی و تنقلات",
    unit: "بسته",
    group: "grocery",
    emblem: "beverage",
    keywords: "چای قهوه نسکافه دمنوش گلستان دوغزال لاهیجان لاوازا ایلی",
    brandHint: "مثلاً چای لاهیجان یا قهوه اسپرسو",
  },
  {
    key: "cleaning",
    name: "شوینده و بهداشتی",
    categoryName: "شوینده و بهداشتی",
    unit: "عدد",
    group: "grocery",
    emblem: "cleaning",
    keywords: "مایع ظرفشویی لباسشویی پودر شامپو صابون دستمال کاغذی پرسیل تاید اکتیو",
    brandHint: "مثلاً پرسیل، اکتیو یا تاژ",
  },

  // زعفران، پسته و آجیل
  {
    key: "saffron",
    name: "زعفران",
    categoryName: "مواد غذایی",
    unit: "مثقال",
    group: "nuts",
    emblem: "saffron",
    keywords: "زعفران سرگل نگین قائنات سحرخیز مصطفوی بهرامن مثقال گرم",
    brandHint: "مثلاً سرگل قائنات یا سحرخیز (مثقال / گرم)",
  },
  {
    key: "pistachio_green",
    name: "پسته سبز",
    categoryName: "نوشیدنی و تنقلات",
    unit: "کیلوگرم",
    group: "nuts",
    emblem: "pistachio_green",
    keywords: "پسته سبز رفسنجان دامغان اکبری احمدآقایی کله‌قوچی فندقی مغز پسته",
    brandHint: "مثلاً پسته سبز اکبری یا احمدآقایی",
  },
  {
    key: "pistachio_yellow",
    name: "پسته زرد",
    categoryName: "نوشیدنی و تنقلات",
    unit: "کیلوگرم",
    group: "nuts",
    emblem: "pistachio_yellow",
    keywords: "پسته زرد زعفرانی شور برشته کله‌قوچی فندقی",
    brandHint: "مثلاً پسته زرد زعفرانی یا برشته",
  },
  {
    key: "walnut",
    name: "گردو",
    categoryName: "نوشیدنی و تنقلات",
    unit: "کیلوگرم",
    group: "nuts",
    emblem: "walnut",
    keywords: "گردو مغز گردو تویسرکان پوست‌کاغذی",
    brandHint: "مثلاً گردو تویسرکان یا مغز گردو سفید",
  },
  {
    key: "nuts",
    name: "آجیل مخلوط",
    categoryName: "نوشیدنی و تنقلات",
    unit: "کیلوگرم",
    group: "nuts",
    emblem: "nuts",
    keywords: "آجیل چهارمغز بادام هندی فندق تخمه خشکبار تواضع",
    brandHint: "مثلاً آجیل چهارمغز شیرین یا شور",
  },

  // موبایل، برند و لوازم خانه
  {
    key: "iphone17",
    name: "آیفون ۱۷",
    categoryName: "ارتباطات و اینترنت",
    unit: "عدد",
    group: "tech_home",
    emblem: "iphone",
    keywords: "آیفون 17 ۱۷ اپل Apple iPhone Pro Max گوشی موبایل",
    brandHint: "مثلاً iPhone 17 Pro Max 256GB",
  },
  {
    key: "iphone18",
    name: "آیفون ۱۸",
    categoryName: "ارتباطات و اینترنت",
    unit: "عدد",
    group: "tech_home",
    emblem: "iphone",
    keywords: "آیفون 18 ۱۸ اپل Apple iPhone Pro Max گوشی موبایل",
    brandHint: "مثلاً iPhone 18 Pro Max 256GB",
  },
  {
    key: "appliance",
    name: "لوازم خانه",
    categoryName: "لوازم خانه",
    unit: "عدد",
    group: "tech_home",
    emblem: "appliance",
    keywords: "لوازم خانگی یخچال فریزر ماشین لباسشویی ظرفشویی تلویزیون کولر گازی جاروبرقی بوش ال‌جی سامسونگ اسنوا دوو",
    brandHint: "مثلاً یخچال سامسونگ، لباسشویی بوش یا تلویزیون ال‌جی",
  },
  {
    key: "brand_item",
    name: "کالای برند / دیجیتال",
    categoryName: "لوازم خانه",
    unit: "عدد",
    group: "tech_home",
    emblem: "brand",
    keywords: "برند سامسونگ سونی شیائومی لپ‌تاپ مک‌بوک تبلت ساعت هوشمند ایرپاد",
    brandHint: "نام برند و مدل دقیق را در عنوان یا یادداشت بنویسید",
  },
];

type PastelCirclePalette = {
  bg: string;
  ink: string;
};

const PALETTE_BY_EMBLEM: Record<InflationEmblemKind, PastelCirclePalette> = {
  engine_oil: { bg: "#fef3c7", ink: "#b45309" },
  hydraulic_oil: { bg: "#e0f2fe", ink: "#0369a1" },
  gearbox_oil: { bg: "#e0f4ff", ink: "#0e7490" },
  tire_pair: { bg: "#eef1f4", ink: "#334155" },
  iphone: { bg: "#eaf2fb", ink: "#1d4ed8" },
  appliance: { bg: "#f5ebe4", ink: "#8b4c24" },
  rice: { bg: "#fef3c7", ink: "#a16207" },
  flour: { bg: "#f5ebe4", ink: "#92400e" },
  saffron: { bg: "#ffe4e6", ink: "#be123c" },
  pistachio_green: { bg: "#dcfce7", ink: "#15803d" },
  pistachio_yellow: { bg: "#fef9c3", ink: "#a16207" },
  walnut: { bg: "#f5ebe4", ink: "#78350f" },
  nuts: { bg: "#ffedd5", ink: "#c2410c" },
  edible_oil: { bg: "#fef9c3", ink: "#ca8a04" },
  dairy: { bg: "#e0f2fe", ink: "#0284c7" },
  protein: { bg: "#fee2e2", ink: "#b91c1c" },
  produce: { bg: "#dcfce7", ink: "#166534" },
  beverage: { bg: "#ffedd5", ink: "#9a3412" },
  cleaning: { bg: "#ccfbf1", ink: "#0f766e" },
  tech: { bg: "#e0f2fe", ink: "#1e40af" },
  brand: { bg: "#ecfdf5", ink: "#047857" },
  generic: { bg: "#f1f5f9", ink: "#475569" },
};

function normMatch(raw?: string | null): string {
  return (raw ?? "")
    .replace(/[\u064A\u0649]/g, "\u06CC")
    .replace(/\u0643/g, "\u06A9")
    .replace(/[\u200c\u200f\u200e\u200b]/g, " ")
    .trim()
    .toLowerCase();
}

export function detectInflationEmblem(name?: string | null, categoryName?: string | null): InflationEmblemKind {
  const combined = normMatch(`${name ?? ""} ${categoryName ?? ""}`);
  if (!combined) return "generic";

  if (/هیدرولیک|فرمان|atf/.test(combined)) return "hydraulic_oil";
  if (/گیربکس|واسکازین|دنده/.test(combined)) return "gearbox_oil";
  if (/روغن موتور|بهران|ایرانول|کاسترول|توتال|موتور/.test(combined)) return "engine_oil";
  if (/لاستیک|تایر|رینگ/.test(combined)) return "tire_pair";

  if (/آیفون|iphone|گوشی|موبایل|سامسونگ|شیائومی|اپل/.test(combined)) return "iphone";
  if (/لپ|مک‌بوک|مک بوک|تبلت|کامپیوتر|مانیتور|ایرپاد|کنسول/.test(combined)) return "tech";
  if (/لوازم خانه|لوازم خانگی|یخچال|لباسشویی|ظرفشویی|تلویزیون|کولر|جارو|اجاق|فرش|مبل/.test(combined)) {
    return "appliance";
  }

  if (/زعفران/.test(combined)) return "saffron";
  if (/پسته سبز|مغز پسته/.test(combined)) return "pistachio_green";
  if (/پسته زرد|پسته/.test(combined)) return "pistachio_yellow";
  if (/گردو/.test(combined)) return "walnut";
  if (/آجیل|بادام|فندق|تخمه|خشکبار/.test(combined)) return "nuts";

  if (/برنج|طارم|هاشمی|دمسیاه/.test(combined)) return "rice";
  if (/آرد|گندم|نان/.test(combined)) return "flour";
  if (/روغن/.test(combined)) return "edible_oil";
  if (/شیر|ماست|پنیر|کره|لبنیات|خامه|دوغ/.test(combined)) return "dairy";
  if (/گوشت|مرغ|ماهی|تخم|پروتئین/.test(combined)) return "protein";
  if (/میوه|سبزی|سیب|گوجه|خیار|پیاز/.test(combined)) return "produce";
  if (/چای|قهوه|نسکافه|دمنوش|نوشیدنی/.test(combined)) return "beverage";
  if (/شوینده|شامپو|صابون|پودر|مایع|بهداشتی/.test(combined)) return "cleaning";
  if (/برند|سونی|بوش|ال‌جی|دوو/.test(combined)) return "brand";

  return "generic";
}

export default function InflationItemMark({
  name,
  categoryName,
  emblem,
  size = 34,
}: {
  name?: string | null;
  categoryName?: string | null;
  emblem?: InflationEmblemKind;
  size?: number;
}) {
  const kind = emblem ?? detectInflationEmblem(name, categoryName);
  const p = PALETTE_BY_EMBLEM[kind];
  const iconPx = Math.round(size * 0.52);

  return (
    <span
      className="infl-item-mark"
      style={{
        width: size,
        height: size,
        backgroundColor: p.bg,
        color: p.ink,
      }}
      aria-hidden="true"
    >
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        xmlns="http://www.w3.org/2000/svg"
      >
        {kind === "engine_oil" && (
          <>
            <path d="M8 5h4v2.5l4.5 3V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V9.5L8 7.5V5Z" />
            <path d="M12 12.5c1.4 1.6 2.1 2.7 2.1 3.7a2.1 2.1 0 1 1-4.2 0c0-1 .7-2.1 2.1-3.7Z" />
          </>
        )}

        {kind === "hydraulic_oil" && (
          <>
            <rect x="6.5" y="7" width="11" height="13" rx="2" />
            <path d="M9.5 4h5v3h-5z" />
            <path d="M12 11v5M9.5 13.5h5" />
          </>
        )}

        {kind === "gearbox_oil" && (
          <>
            <circle cx="12" cy="12" r="3.2" />
            <path d="M12 4.5v2M12 17.5v2M4.5 12h2M17.5 12h2M6.7 6.7l1.4 1.4M15.9 15.9l1.4 1.4M17.3 6.7l-1.4 1.4M8.1 15.9l-1.4 1.4" />
          </>
        )}

        {kind === "tire_pair" && (
          <>
            <circle cx="10" cy="13" r="6" />
            <circle cx="10" cy="13" r="2.2" />
            <path d="M14.5 7.2A6 6 0 0 1 19 13a6 6 0 0 1-3.4 5.4" />
          </>
        )}

        {kind === "iphone" && (
          <>
            <rect x="7" y="3.5" width="10" height="17" rx="2.4" />
            <path d="M10.5 6.2h3" />
            <path d="M10.5 17.8h3" />
          </>
        )}

        {kind === "appliance" && (
          <>
            <rect x="5" y="4.5" width="14" height="15" rx="2.2" />
            <path d="M5 8.5h14" />
            <circle cx="12" cy="14" r="2.8" />
          </>
        )}

        {kind === "rice" && (
          <>
            <path d="M4.5 12.5h15a7.5 7.5 0 0 1-15 0Z" />
            <path d="M8.5 20h7" />
            <path d="M8.5 9c0-1.3.7-2 .7-3M12 9c0-1.3.7-2 .7-3M15.5 9c0-1.3.7-2 .7-3" />
          </>
        )}

        {kind === "flour" && (
          <>
            <path d="M8 7.5h8l1.8 10.5a2 2 0 0 1-2 2H8.2a2 2 0 0 1-2-2L8 7.5Z" />
            <path d="M9 4.5 10.5 7.5h3L15 4.5" />
            <path d="M12 11v5M10.2 12.8l1.8-1.3 1.8 1.3" />
          </>
        )}

        {kind === "saffron" && (
          <>
            <path d="M12 19V11" />
            <path d="M12 11c-2.5-1.2-4-3.6-4-6.2 2.2.8 3.6 2.7 4 6.2Z" />
            <path d="M12 11c2.5-1.2 4-3.6 4-6.2-2.2.8-3.6 2.7-4 6.2Z" />
            <path d="M12 11V4.5" />
          </>
        )}

        {(kind === "pistachio_green" || kind === "pistachio_yellow") && (
          <>
            <path d="M12 5c4 0 6.5 3.3 6.5 7.2 0 3.8-2.6 6.8-6.5 6.8s-6.5-3-6.5-6.8C5.5 8.3 8 5 12 5Z" />
            <path d="M12 5.2c-1.5 2.5-1.5 9.8 0 13.6" />
            <path d="M12 7.5c1.8 1.6 2.3 4.8 1 7.8" />
          </>
        )}

        {kind === "walnut" && (
          <>
            <ellipse cx="12" cy="12" rx="6.8" ry="7.8" />
            <path d="M12 4.5v15" />
            <path d="M8.5 9.5c1.2.4 2 .2 2.5-.5M15.5 9.5c-1.2.4-2 .2-2.5-.5M8.5 14.5c1.2-.4 2-.2 2.5.5M15.5 14.5c-1.2-.4-2-.2-2.5.5" />
          </>
        )}

        {kind === "nuts" && (
          <>
            <path d="M8.5 6.5c2.6 0 4.2 2.8 4.2 5.8s-1.6 5.2-4.2 5.2-4.2-2.2-4.2-5.2 1.6-5.8 4.2-5.8Z" />
            <path d="M15.2 7.5c2.4.4 3.8 3 3.4 5.7-.4 2.7-2 4.6-4.4 4.3" />
          </>
        )}

        {kind === "edible_oil" && (
          <>
            <path d="M9.5 4.5h5v2.5l2.5 3v8.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 18.5V10l2.5-3V4.5Z" />
            <path d="M12 12c1.2 1.4 1.8 2.4 1.8 3.2a1.8 1.8 0 1 1-3.6 0c0-.8.6-1.8 1.8-3.2Z" />
          </>
        )}

        {kind === "dairy" && (
          <>
            <path d="M9 4.5h6v2.5l2 3v9a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-9l2-3V4.5Z" />
            <path d="M7.5 12h9" />
          </>
        )}

        {kind === "protein" && (
          <>
            <path d="M6.5 14.5c0-4.2 3.5-7.5 8-7.5 2.5 0 4 1.5 4 3.6 0 3.7-3.8 7.4-8.2 7.4-2.3 0-3.8-1.4-3.8-3.5Z" />
            <circle cx="14" cy="11" r="1.3" />
          </>
        )}

        {kind === "produce" && (
          <>
            <path d="M12 7c2.8-2.2 6.5-.3 6.5 3.6 0 4-2.5 7.9-5 7.9-.8 0-1.1-.3-1.5-.3s-.7.3-1.5.3c-2.5 0-5-3.9-5-7.9C5.5 6.7 9.2 4.8 12 7Z" />
            <path d="M12 7c0-1.8 1-3 2.5-3.3" />
          </>
        )}

        {kind === "beverage" && (
          <>
            <path d="M5.5 9.5h10v5.5a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4V9.5Z" />
            <path d="M15.5 10.5h2a2 2 0 0 1 0 4h-2" />
            <path d="M8.5 6.5c0-1 .6-1.5.6-2.2M12 6.5c0-1 .6-1.5.6-2.2" />
          </>
        )}

        {kind === "cleaning" && (
          <>
            <path d="M9 5h5v2.5l2 2.5v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-9l1-2.5V5Z" />
            <path d="M14 5.5h3.5" />
            <path d="M18.5 5v2M17.5 6h2" />
          </>
        )}

        {kind === "tech" && (
          <>
            <rect x="4.5" y="6" width="15" height="10" rx="1.8" />
            <path d="M3 18.5h18" />
          </>
        )}

        {kind === "brand" && (
          <>
            <path d="M12 4.5 19 8v4c0 4-2.8 6.8-7 8-4.2-1.2-7-4-7-8V8l7-3.5Z" />
            <path d="m9.5 12.2 1.8 1.8 3.5-3.6" />
          </>
        )}

        {kind === "generic" && (
          <>
            <path d="M4.5 10.5h15l-1.3 8H5.8l-1.3-8Z" />
            <path d="M8.5 10.5 12 5.5l3.5 5" />
          </>
        )}
      </svg>
    </span>
  );
}
