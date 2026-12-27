/**
 * بانک استاندارد کالاهای غذایی خانوار ایرانی برای ماژول «ردیاب تورم شخصی».
 *
 * منبع واحد (Single Source of Truth) برای:
 * - ترتیب دقیق ۸ دسته‌بندی اصلی و ۱۱۴ قلم غذایی
 * - واحدهای اندازه‌گیری استاندارد و ضرایب تبدیل بسته‌بندی به واحد پایه
 * - نرمال‌سازی نام کالاها جهت جلوگیری از ثبت تکراری (مثلاً عنبربو / عنبر بو)
 * - حفظ استقلال کامل انواع برنج (به‌ویژه عنبربو و پاکستانی)
 */

import { D } from "@/domain/decimal";

export type FoodCatalogItem = {
  key: string;
  name: string;
  categoryName: string;
  unit: string;
  /** نشان می‌دهد آیا کالا مشمول یادداشت فصلی/کیفیتی است (میوه و سبزی). */
  seasonal?: boolean;
  /** نام‌های جایگزین صرفاً برای جلوگیری از ثبت تکراری (نه ادغام با کالاهای دیگر). */
  aliases?: readonly string[];
  /** توضیح کوتاه واحد استاندارد بسته‌بندی. */
  packHint?: string;
  /** ترتیب ثابت نمایش در دسته */
  sortOrder: number;
};

export type FoodCatalogCategory = {
  key: string;
  name: string;
  sortOrder: number;
  seasonal?: boolean;
  items: readonly FoodCatalogItem[];
};

type RawItem = {
  name: string;
  unit?: string;
  aliases?: readonly string[];
  packHint?: string;
};

function buildCategory(
  key: string,
  name: string,
  sortOrder: number,
  defaultUnit: string,
  rawItems: readonly (string | RawItem)[],
  seasonal = false,
): FoodCatalogCategory {
  return {
    key,
    name,
    sortOrder,
    seasonal,
    items: rawItems.map((entry, idx) => {
      const obj: RawItem = typeof entry === "string" ? { name: entry } : entry;
      return {
        key: `${key}_${idx + 1}`,
        name: obj.name,
        categoryName: name,
        unit: obj.unit ?? defaultUnit,
        seasonal,
        aliases: obj.aliases,
        packHint: obj.packHint,
        sortOrder: sortOrder * 100 + (idx + 1),
      };
    }),
  };
}

export const FOOD_BANK_CATEGORIES: readonly FoodCatalogCategory[] = [
  buildCategory(
    "fruits",
    "میوه‌ها",
    1,
    "کیلوگرم",
    [
      "سیب",
      "پرتقال",
      "موز",
      "نارنگی",
      "هندوانه",
      "خربزه",
      "طالبی",
      "انگور",
      "انار",
      "هلو",
      "شلیل",
      "کیوی",
      "خرما",
      "گیلاس",
      "آلبالو",
      "گلابی",
      "زردآلو",
      "لیموشیرین",
      "توت‌فرنگی",
      "گریپ‌فروت",
      "آلو",
      "شابلون",
    ],
    true,
  ),
  buildCategory(
    "vegetables",
    "سبزیجات و صیفی‌جات",
    2,
    "کیلوگرم",
    [
      "سیب‌زمینی",
      "پیاز",
      "گوجه‌فرنگی",
      "خیار",
      "بادمجان",
      "هویج",
      "کاهو",
      "فلفل دلمه‌ای",
      "کدو سبز",
      "سیر",
      "لوبیا سبز",
      "کلم سفید",
      "کلم قرمز",
      "گل‌کلم",
      "کرفس",
      "قارچ",
      "کدو حلوایی",
      "تربچه",
      "شلغم",
      "چغندر",
    ],
    true,
  ),
  buildCategory(
    "herbs",
    "سبزی‌های خوردن و سبزی‌های آشپزی",
    3,
    "کیلوگرم",
    [
      "سبزی خوردن مخلوط",
      "جعفری",
      "گشنیز",
      "تره",
      "شوید",
      "ریحان",
      "نعناع",
      "پیازچه",
      "شاهی",
      "اسفناج",
      "برگ چغندر",
      "شنبلیله",
    ],
    true,
  ),
  buildCategory(
    "legumes",
    "حبوبات",
    4,
    "کیلوگرم",
    [
      "عدس",
      "لوبیا چیتی",
      "نخود",
      "لوبیا قرمز",
      "لپه",
      "لوبیا سفید",
      "ماش",
      "لوبیا چشم‌بلبلی",
      "باقلا خشک",
      "دال عدس",
    ],
  ),
  buildCategory(
    "rice_grains_bread",
    "برنج، غلات و نان",
    5,
    "کیلوگرم",
    [
      "برنج ایرانی درجه یک",
      "برنج ایرانی درجه دو",
      "برنج هاشمی",
      "برنج طارم",
      {
        name: "برنج عنبربو",
        aliases: ["عنبر بو", "برنج عنبر بو", "عنبربو", "برنج عنبربو (عنبر بو)"],
      },
      {
        name: "برنج پاکستانی",
        aliases: ["برنج پاكستانی", "پاکستانی"],
      },
      "برنج خارجی",
      { name: "نان سنگک", unit: "عدد", packHint: "وزن استاندارد یک قرص سنگک" },
      { name: "نان بربری", unit: "عدد", packHint: "وزن استاندارد یک قرص بربری" },
      { name: "نان لواش", unit: "عدد", packHint: "هر عدد لواش" },
      { name: "نان تافتون", unit: "عدد", packHint: "هر عدد تافتون" },
      { name: "ماکارونی", unit: "کیلوگرم", packHint: "معمولاً بسته‌های ۵۰۰ یا ۷۰۰ گرمی" },
      { name: "رشته آش", unit: "کیلوگرم", packHint: "معمولاً بسته‌های ۵۰۰ گرمی" },
      { name: "رشته پلویی", unit: "کیلوگرم", packHint: "معمولاً بسته‌های ۵۰۰ گرمی" },
      "آرد گندم",
      "بلغور گندم",
      "جو",
      "جوپرک",
    ],
  ),
  buildCategory(
    "protein",
    "گوشت و محصولات پروتئینی",
    6,
    "کیلوگرم",
    [
      "گوشت گوسفندی",
      "گوشت گوساله",
      "گوشت چرخ‌کرده",
      "مرغ کامل",
      "ران مرغ",
      "سینه مرغ",
      "ماهی",
      "میگو",
      { name: "تخم‌مرغ", unit: "عدد", packHint: "هر شانه معادل ۳۰ عدد محاسبه می‌شود" },
      "گوشت بوقلمون",
    ],
  ),
  buildCategory(
    "dairy",
    "لبنیات",
    7,
    "کیلوگرم",
    [
      { name: "شیر پاستوریزه", unit: "لیتر", packHint: "پاکت یا بطری ۱ لیتری" },
      { name: "ماست", unit: "کیلوگرم", packHint: "وزن خالص سطل یا دبه" },
      { name: "پنیر سفید", unit: "کیلوگرم", packHint: "معمولاً بسته‌های ۴۰۰ یا ۵۰۰ گرمی" },
      { name: "دوغ", unit: "لیتر", packHint: "بطری ۱ یا ۱٫۵ لیتری" },
      { name: "کره", unit: "کیلوگرم", packHint: "معمولاً بسته‌های ۱۰۰ یا ۵۰ گرمی" },
      { name: "خامه", unit: "کیلوگرم", packHint: "معمولاً بسته‌های ۱۰۰ یا ۲۰۰ گرمی" },
      { name: "کشک", unit: "کیلوگرم", packHint: "وزن خالص شیشه یا بسته" },
      { name: "ماست چکیده", unit: "کیلوگرم", packHint: "وزن خالص بسته" },
    ],
  ),
  buildCategory(
    "oils_sugar_other",
    "روغن، قند، شکر و سایر مواد غذایی",
    8,
    "کیلوگرم",
    [
      { name: "روغن مایع", unit: "لیتر", packHint: "بطری ۸۱۰، ۹۰۰ یا ۱۳۵۰ میلی‌لیتری" },
      { name: "روغن جامد", unit: "کیلوگرم", packHint: "قوطی یا حلب بر اساس وزن خالص" },
      { name: "رب گوجه‌فرنگی", unit: "کیلوگرم", packHint: "قوطی معمولاً ۸۰۰ گرمی" },
      "قند",
      "شکر",
      "چای",
      "عسل",
      "گردو",
      "بادام",
      "پسته",
      "کشمش",
      "ادویه‌جات",
      { name: "زعفران", unit: "گرم", packHint: "هر مثقال معادل ۴٫۶۰۸ گرم" },
      "نمک",
    ],
  ),
];

export const FOOD_BANK_ITEMS: readonly FoodCatalogItem[] = FOOD_BANK_CATEGORIES.flatMap((c) => c.items);

export const FOOD_BANK_CATEGORY_NAMES: readonly string[] = FOOD_BANK_CATEGORIES.map((c) => c.name);

/**
 * نرمال‌سازی فارسی برای تشخیص دقیق کالاهای تکراری.
 * مثال: «عنبر بو» و «عنبربو» هر دو به یک کلید تبدیل می‌شوند،
 * ولی «برنج عنبربو» و «برنج ایرانی» کلیدهای متفاوت دارند.
 */
export function normalizeFoodName(raw: string | null | undefined): string {
  return (raw ?? "")
    .replace(/[\u064A\u0649]/g, "\u06CC") // ي / ى -> ی
    .replace(/\u0643/g, "\u06A9") // ك -> ک
    .replace(/[\u200c\u200f\u200e\u200b]/g, "") // حذف نیم‌فاصله برای تطابق یکتا
    .replace(/\s*\([^)]*\)\s*/g, "") // حذف پرانتز توضیحی مثل «(عنبر بو)»
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
}

/** نگاشت نام‌های جایگزین شناخته‌شده به نام استاندارد کالا */
const CANONICAL_NAME_BY_KEY = new Map<string, string>();
const ITEM_ORDER_BY_KEY = new Map<string, number>();
const ITEM_BY_KEY = new Map<string, FoodCatalogItem>();
const CATEGORY_ORDER_BY_KEY = new Map<string, number>();
const CATEGORY_BY_KEY = new Map<string, FoodCatalogCategory>();

for (const cat of FOOD_BANK_CATEGORIES) {
  const cKey = normalizeFoodName(cat.name);
  CATEGORY_ORDER_BY_KEY.set(cKey, cat.sortOrder);
  CATEGORY_BY_KEY.set(cKey, cat);

  for (const item of cat.items) {
    const iKey = normalizeFoodName(item.name);
    CANONICAL_NAME_BY_KEY.set(iKey, item.name);
    ITEM_ORDER_BY_KEY.set(iKey, item.sortOrder);
    ITEM_BY_KEY.set(iKey, item);

    if (item.aliases) {
      for (const alias of item.aliases) {
        const aKey = normalizeFoodName(alias);
        CANONICAL_NAME_BY_KEY.set(aKey, item.name);
      }
    }
  }
}

export function findFoodCatalogItem(name: string | null | undefined): FoodCatalogItem | null {
  const key = normalizeFoodName(name);
  if (!key) return null;
  const canonical = CANONICAL_NAME_BY_KEY.get(key);
  if (canonical) return ITEM_BY_KEY.get(normalizeFoodName(canonical)) ?? null;
  return ITEM_BY_KEY.get(key) ?? null;
}

export function getCanonicalFoodName(name: string): string {
  const key = normalizeFoodName(name);
  return CANONICAL_NAME_BY_KEY.get(key) ?? name.trim();
}

export function getFoodCategorySortOrder(categoryName: string | null | undefined): number {
  const key = normalizeFoodName(categoryName);
  return CATEGORY_ORDER_BY_KEY.get(key) ?? 900;
}

export function getFoodItemSortOrder(itemName: string | null | undefined, categoryName?: string | null): number {
  const item = findFoodCatalogItem(itemName);
  if (item) return item.sortOrder;
  const catOrder = getFoodCategorySortOrder(categoryName);
  return catOrder * 100 + 99;
}

export function isProduceCategory(categoryName: string | null | undefined): boolean {
  const key = normalizeFoodName(categoryName);
  return Boolean(CATEGORY_BY_KEY.get(key)?.seasonal);
}

/**
 * تبدیل واحدهای بسته‌بندی به واحد استاندارد پایه جهت جلوگیری از خطای تورم
 * (مثلاً مقایسه بسته ۵۰۰ گرمی با ۱ کیلوگرم یا شانه ۳۰ تایی تخم‌مرغ با عدد).
 */
export type UnitConversionResult = {
  /** قیمت نرمال‌شده بر اساس واحد پایه */
  normalizedUnitPrice: string;
  /** واحد استاندارد پایه */
  baseUnit: string;
  /** ضریب تبدیل استفاده‌شده (مقدار واحد پایه معادل یک بسته واردشده) */
  baseFactor: string;
  /** آیا تبدیل واحد انجام شده است؟ */
  converted: boolean;
};

type PackRule = {
  targetUnit: string;
  factor: string;
};

const WEIGHT_TO_KG: Record<string, PackRule> = {
  کیلوگرم: { targetUnit: "کیلوگرم", factor: "1" },
  کیلو: { targetUnit: "کیلوگرم", factor: "1" },
  kg: { targetUnit: "کیلوگرم", factor: "1" },
  گرم: { targetUnit: "کیلوگرم", factor: "0.001" },
  g: { targetUnit: "کیلوگرم", factor: "0.001" },
};

const VOLUME_TO_LITER: Record<string, PackRule> = {
  لیتر: { targetUnit: "لیتر", factor: "1" },
  l: { targetUnit: "لیتر", factor: "1" },
  liter: { targetUnit: "لیتر", factor: "1" },
  میلیلیتر: { targetUnit: "لیتر", factor: "0.001" },
  ml: { targetUnit: "لیتر", factor: "0.001" },
  سیسی: { targetUnit: "لیتر", factor: "0.001" },
};

const COUNT_TO_PIECE: Record<string, PackRule> = {
  عدد: { targetUnit: "عدد", factor: "1" },
  قرص: { targetUnit: "عدد", factor: "1" },
  شانه: { targetUnit: "عدد", factor: "30" },
};

const SAFFRON_TO_GRAM: Record<string, PackRule> = {
  گرم: { targetUnit: "گرم", factor: "1" },
  g: { targetUnit: "گرم", factor: "1" },
  مثقال: { targetUnit: "گرم", factor: "4.608" },
  میلیگرم: { targetUnit: "گرم", factor: "0.001" },
};

export function normalizePriceToBaseUnit(input: {
  rawPrice: string | number;
  packSize?: string | number | null;
  packUnit: string;
  baseUnit?: string | null;
}): UnitConversionResult {
  const priceDec = D(String(input.rawPrice));
  const rawPackSize = input.packSize !== null && input.packSize !== undefined && String(input.packSize).trim() !== ""
    ? D(String(input.packSize))
    : D("1");
  const safePackSize = rawPackSize.gt(0) ? rawPackSize : D("1");

  const packKey = normalizeFoodName(input.packUnit);
  const baseKey = normalizeFoodName(input.baseUnit || input.packUnit);

  let rule: PackRule | undefined;
  if (baseKey === "کیلوگرم" || baseKey === "کیلو" || baseKey === "kg") {
    rule = WEIGHT_TO_KG[packKey];
  } else if (baseKey === "لیتر" || baseKey === "l" || baseKey === "liter") {
    rule = VOLUME_TO_LITER[packKey];
  } else if (baseKey === "عدد") {
    rule = COUNT_TO_PIECE[packKey];
  } else if (baseKey === "گرم" || baseKey === "g") {
    rule = SAFFRON_TO_GRAM[packKey];
  }

  if (!rule) {
    // اگر واحد بسته با واحد پایه در یک گروه تبدیل شناخته‌شده نیست، قیمت تقسیم بر تعداد بسته می‌شود
    const totalBase = safePackSize;
    const normalized = priceDec.div(totalBase);
    return {
      normalizedUnitPrice: normalized.toFixed(6).replace(/\.?0+$/, "") || "0",
      baseUnit: input.baseUnit?.trim() || input.packUnit.trim(),
      baseFactor: totalBase.toString(),
      converted: totalBase.cmp(1) !== 0,
    };
  }

  const totalBaseQty = safePackSize.mul(D(rule.factor));
  const normalizedPrice = priceDec.div(totalBaseQty);
  return {
    normalizedUnitPrice: normalizedPrice.toFixed(6).replace(/\.?0+$/, "") || "0",
    baseUnit: rule.targetUnit,
    baseFactor: totalBaseQty.toFixed(6).replace(/\.?0+$/, "") || "1",
    converted: totalBaseQty.cmp(1) !== 0 || normalizeFoodName(input.packUnit) !== normalizeFoodName(rule.targetUnit),
  };
}

/** واحدهای پیشنهادی بسته‌بندی بر اساس واحد پایه کالا */
export function getPackUnitOptionsForBase(baseUnit: string | null | undefined): string[] {
  const key = normalizeFoodName(baseUnit);
  if (key === "کیلوگرم" || key === "کیلو" || key === "kg") return ["کیلوگرم", "گرم"];
  if (key === "لیتر" || key === "l" || key === "liter") return ["لیتر", "میلی‌لیتر"];
  if (key === "گرم" || key === "g") return ["گرم", "مثقال"];
  if (key === "عدد") return ["عدد", "شانه"];
  return [baseUnit?.trim() || "عدد"];
}
