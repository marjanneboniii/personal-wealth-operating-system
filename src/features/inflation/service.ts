/**
 * Personal-Inflation Tracker («ردیاب تورم شخصی») — independent analytical module.
 *
 * SINGLE AUTHORITATIVE CALCULATION ENGINE for `/inflation`:
 *   • Real Jalali calendar months (never rolling 30/90/180/365-day offsets)
 *     for the 3 main indices: MoM (تورم ماهانه), YoY (تورم نقطه‌به‌نقطه), and
 *     Cumulative (تورم تجمعی vs user-selectable base month).
 *   • Fixed-quantity Laspeyres basket cost ratio for weighted baskets:
 *       Σ(qty_i × price_curr_i) / Σ(qty_i × price_base_i) − 1
 *   • Distinctly-labeled simple average of per-item growth percentages when
 *     no item has an explicit monthly consumption quantity (`household_weight`).
 *   • Unit compatibility guard reusing `foodCatalog.ts` normalization so
 *     incompatible units are never combined.
 *
 * SCOPE CONTRACT (never violate):
 *   • Price Tracking + Inflation Analysis ONLY.
 *   • Reads/writes ONLY the isolated `commodity_*` tables.
 *   • NEVER imports accounting / ledger / portfolio / valuation / transaction
 *     code, NEVER creates a journal entry, posting, lot, account or asset, and
 *     NEVER feeds Net Worth, Portfolio or P&L.
 *
 * TENANCY: rows with `user_id = NULL` are shared/global (legacy data + the
 * suggested catalog) and readable by every tenant; rows with `user_id` set
 * belong to one tenant. Reads scope to (owner OR shared); writes stamp the
 * author when authenticated.
 */

import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { commodityCategories, commodityItems, commodityPriceRecords } from "@/features/commodities/schema";
import { D, Decimal } from "@/domain/decimal";
import { jalaliMonthKey, jalaliMonthLabel, todayIso } from "@/lib/format";
import {
  INFLATION_CATEGORY_SUGGESTIONS,
  INFLATION_COMPARISON_WINDOWS,
  INFLATION_DEFAULT_UNIT,
  type InflationComparisonWindowKey,
} from "./constants";
import {
  findFoodCatalogItem,
  getCanonicalFoodName,
  getFoodCategorySortOrder,
  getFoodItemSortOrder,
  normalizeFoodName,
  normalizePriceToBaseUnit,
} from "./foodCatalog";
import { commodityAnalyticsService, type TenantId } from "@/features/commodities/service";
import { ensureInflationSchema } from "./ensureSchema";

export type InflationItemRow = {
  id: string;
  name: string;
  categoryId: string | null;
  categoryName: string | null;
  unit: string;
  isActive: boolean;
  householdWeight: string | null;
  sortOrder: number | null;
  latestPrice: string | null;
  latestUnit: string | null;
  latestDate: string | null;
  recordCount: number;
};

export type InflationHistoryPoint = {
  id: string;
  unitPrice: string;
  unit: string;
  recordedAt: string;
  merchantName: string | null;
  region: string | null;
  notes: string | null;
};

export type InflationItemComparison = {
  itemId: string;
  name: string;
  categoryName: string | null;
  unit: string;
  isActive: boolean;
  householdWeight: string | null;
  sortOrder: number | null;
  latestPrice: string | null;
  latestDate: string | null;
  /** Contribution (in percentage points) to 6-month weighted basket inflation; null if weight is unknown. */
  impact6m: string | null;
  growth: Record<InflationComparisonWindowKey, string | null>;
};

export type InflationBasketWindow = {
  key: InflationComparisonWindowKey;
  label: string;
  days: number;
  /**
   * Weighted basket growth % = Σ(weight × itemGrowth) / Σ(weight).
   * Strictly null when no active item with baseline data has an explicit
   * household weight — never silently falls back to equal-weight averaging.
   */
  growthPercent: string | null;
  itemsWithBaseline: number;
  itemsWithCurrent: number;
  weightingMode: "weighted" | "unknown";
  weightedItemsCount: number;
  unweightedItemsCount: number;
};

export type InflationIndexMethod = "weighted_basket" | "simple_average" | "insufficient_data";

export type InflationJalaliIndex = {
  key: "mom" | "yoy" | "cumulative";
  label: string;
  currentMonth: string; // e.g. "1405/09"
  currentMonthLabel: string; // e.g. "آذر ۱۴۰۵"
  baseMonth: string; // e.g. "1405/08"
  baseMonthLabel: string; // e.g. "آبان ۱۴۰۵"
  growthPercent: string | null;
  method: InflationIndexMethod;
  coveredItems: number;
  totalActiveItems: number;
  coveragePercent: string; // e.g. "62.5"
  weightedItemsCount: number;
  unweightedItemsCount: number;
  /** Total fixed-quantity basket cost in base & current months (only when method === "weighted_basket"). */
  baseBasketCost: string | null;
  currentBasketCost: string | null;
};

export type InflationDashboard = {
  generatedAt: string;
  totalItems: number;
  activeItems: number;
  totalObservations: number;
  currentMonth: string;
  currentMonthLabel: string;
  selectedBaseMonth: string;
  selectedBaseMonthLabel: string;
  availableBaseMonths: { key: string; label: string }[];
  indices: {
    mom: InflationJalaliIndex;
    yoy: InflationJalaliIndex;
    cumulative: InflationJalaliIndex;
  };
  headline: InflationBasketWindow; // 6-month rolling window (legacy compatibility)
  windows: InflationBasketWindow[];
  topRisers: InflationItemComparison[]; // بیشترین افزایش قیمت (۶ ماهه)
  leastRisers: InflationItemComparison[]; // کمترین افزایش قیمت (۶ ماهه)
  items: InflationItemComparison[]; // full «مقایسه رشد کالاها» table
};

export type RecordInflationPriceInput = {
  /** Existing item id, or omit to create by name. */
  commodityId?: string;
  itemName?: string;
  categoryId?: string | null;
  newCategory?: string | null;
  unit?: string;
  unitPrice: string;
  /** Optional pack size (e.g. 500 for 500g) to normalize to base unit before storing. */
  packSize?: string | null;
  /** Optional pack unit (e.g. گرم, میلی‌لیتر, شانه, مثقال). */
  packUnit?: string | null;
  /** «تاریخ ثبت قیمت» — Gregorian ISO (the form submits it via JalaliDateInput). */
  recordedAt?: string;
  merchantName?: string | null;
  region?: string | null;
  notes?: string | null;
};

export type InflationDashboardOptions = {
  /** User-selected Jalali base month ("YYYY/MM" or "YYYY-MM") for cumulative inflation. */
  baseMonth?: string | null;
  /** Optional Gregorian ISO date anchor (defaults to today in Tehran). */
  referenceIso?: string | null;
};

function visibleTo(userIdColumn: AnyPgColumn, userId: TenantId) {
  return userId ? or(eq(userIdColumn, userId), isNull(userIdColumn)) : isNull(userIdColumn);
}

function compareItemsStable(
  a: { name: string; categoryName: string | null; sortOrder: number | null },
  b: { name: string; categoryName: string | null; sortOrder: number | null },
): number {
  const catA = getFoodCategorySortOrder(a.categoryName);
  const catB = getFoodCategorySortOrder(b.categoryName);
  if (catA !== catB) return catA - catB;

  const ordA = a.sortOrder ?? getFoodItemSortOrder(a.name, a.categoryName);
  const ordB = b.sortOrder ?? getFoodItemSortOrder(b.name, b.categoryName);
  if (ordA !== ordB) return ordA - ordB;

  return a.name.localeCompare(b.name, "fa");
}

/* ── Jalali calendar month helpers ── */

/** Normalize "YYYY-MM" or "YYYY/MM" to canonical "YYYY/MM", or return null if invalid. */
export function normalizeJalaliMonthKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/-/g, "/");
  const m = /^(\d{4})\/(\d{1,2})$/.exec(cleaned);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (!Number.isInteger(y) || y < 1300 || y > 1550) return null;
  if (!Number.isInteger(mo) || mo < 1 || mo > 12) return null;
  return `${String(y).padStart(4, "0")}/${String(mo).padStart(2, "0")}`;
}

/** Shift a canonical Jalali month key "YYYY/MM" by `delta` calendar months. */
export function shiftJalaliMonthKey(key: string, delta: number): string {
  const [yRaw, mRaw] = key.split("/").map(Number);
  const total = yRaw * 12 + (mRaw - 1) + delta;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return `${String(y).padStart(4, "0")}/${String(m).padStart(2, "0")}`;
}

/* ── Unit compatibility guard (never mix incompatible units) ── */

const UNIT_FAMILY_WEIGHT = new Set(["کیلوگرم", "کیلو", "kg", "گرم", "g"]);
const UNIT_FAMILY_VOLUME = new Set(["لیتر", "l", "liter", "میلیلیتر", "ml", "سیسی"]);
const UNIT_FAMILY_COUNT = new Set(["عدد", "قرص", "شانه"]);
const UNIT_FAMILY_SAFFRON = new Set(["گرم", "g", "مثقال", "میلیگرم"]);

function normalizeObservationUnitPrice(
  unitPrice: string | number,
  obsUnit: string | null | undefined,
  baseUnit: string,
): Decimal | null {
  const normObs = normalizeFoodName(obsUnit || baseUnit);
  const normBase = normalizeFoodName(baseUnit);
  if (!normObs || normObs === normBase) {
    return D(unitPrice);
  }

  const sameFamily =
    (UNIT_FAMILY_WEIGHT.has(normBase) && UNIT_FAMILY_WEIGHT.has(normObs)) ||
    (UNIT_FAMILY_VOLUME.has(normBase) && UNIT_FAMILY_VOLUME.has(normObs)) ||
    (UNIT_FAMILY_COUNT.has(normBase) && UNIT_FAMILY_COUNT.has(normObs)) ||
    (UNIT_FAMILY_SAFFRON.has(normBase) && UNIT_FAMILY_SAFFRON.has(normObs));

  if (!sameFamily) return null;

  const converted = normalizePriceToBaseUnit({
    rawPrice: unitPrice,
    packSize: "1",
    packUnit: obsUnit || baseUnit,
    baseUnit,
  });
  return D(converted.normalizedUnitPrice);
}

/**
 * Hide legacy shared (`user_id IS NULL`) food-bank catalog rows that were seeded
 * by an older bootstrap and have zero price observations. Users must explicitly
 * add catalog items from «ثبت قیمت جدید» / «جستجوی کالاها» before they appear
 * in «کالاهای من» or affect coverage metrics.
 */
function isUnrecordedCatalogSeedRow(
  item: { userId: string | null; name: string; sortOrder: number | null },
  recordCount: number,
): boolean {
  if (item.userId !== null || recordCount > 0) return false;
  return (item.sortOrder !== null && item.sortOrder >= 100) || findFoodCatalogItem(item.name) !== null;
}

/**
 * Idempotent module bootstrap (memory-DB / dev path; production PostgreSQL is
 * seeded by migration 0012). Inserts ONLY the suggested Persian categories as
 * shared rows — NEVER inserts the 114 food-bank items into «کالاهای من».
 * Catalog items stay strictly in «ثبت قیمت جدید» / «جستجوی کالاها» until a
 * user explicitly adds them by recording a price.
 */
export async function ensureInflationModuleReady(): Promise<void> {
  await ensureInflationSchema();

  for (const name of INFLATION_CATEGORY_SUGGESTIONS) {
    const [existing] = await db
      .select({ id: commodityCategories.id })
      .from(commodityCategories)
      .where(and(eq(commodityCategories.name, name), isNull(commodityCategories.userId)))
      .limit(1);
    if (existing) continue;
    try {
      await db.insert(commodityCategories).values({ name, userId: null });
    } catch {
      // Concurrent bootstrap race — safe to ignore.
    }
  }
}

/** All items visible to this tenant, in stable catalog order (unaffected by new price entries). */
export async function listInflationItems(userId?: TenantId): Promise<InflationItemRow[]> {
  await ensureInflationSchema();
  const owner = userId ?? null;
  const items = await db
    .select({
      id: commodityItems.id,
      userId: commodityItems.userId,
      name: commodityItems.name,
      categoryId: commodityItems.categoryId,
      categoryName: commodityCategories.name,
      unit: commodityItems.defaultUnit,
      isActive: commodityItems.isActive,
      householdWeight: commodityItems.householdWeight,
      sortOrder: commodityItems.sortOrder,
    })
    .from(commodityItems)
    .leftJoin(commodityCategories, eq(commodityCategories.id, commodityItems.categoryId))
    .where(visibleTo(commodityItems.userId, owner));

  const rows: InflationItemRow[] = [];
  for (const item of items) {
    const records = await db
      .select({
        unitPrice: commodityPriceRecords.unitPrice,
        unit: commodityPriceRecords.unit,
        purchasedAt: commodityPriceRecords.purchasedAt,
      })
      .from(commodityPriceRecords)
      .where(
        and(
          eq(commodityPriceRecords.commodityId, item.id),
          visibleTo(commodityPriceRecords.userId, owner),
        ),
      )
      .orderBy(desc(commodityPriceRecords.purchasedAt))
      .limit(1);
    const latest = records[0];
    const countRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(commodityPriceRecords)
      .where(
        and(
          eq(commodityPriceRecords.commodityId, item.id),
          visibleTo(commodityPriceRecords.userId, owner),
        ),
      );
    const count = countRes[0]?.count ?? 0;
    if (isUnrecordedCatalogSeedRow(item, count)) continue;
    rows.push({
      id: item.id,
      name: item.name,
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      unit: item.unit,
      isActive: item.isActive ?? true,
      householdWeight: item.householdWeight ? item.householdWeight.toString() : null,
      sortOrder: item.sortOrder ?? null,
      latestPrice: latest ? latest.unitPrice.toString() : null,
      latestUnit: latest ? latest.unit : null,
      latestDate: latest?.purchasedAt ? latest.purchasedAt.toISOString() : null,
      recordCount: count,
    });
  }
  rows.sort(compareItemsStable);
  return rows;
}

/**
 * Record a new market-price observation («ثبت قیمت جدید کالا»).
 * Supports optional pack-size normalization (e.g. 500g -> 1kg, 1 شانه = 30 عدد)
 * so packaged goods are always compared apples-to-apples against their base unit.
 * When no pack-size conversion is provided, keeps quantity = 1 and total = unit price.
 */
export async function recordInflationPrice(
  input: RecordInflationPriceInput,
  userId?: TenantId,
): Promise<{ id: string; commodityId: string; normalizedUnitPrice: string; baseUnit: string }> {
  await ensureInflationSchema();
  const owner = userId ?? null;
  const rawPriceDec = D(input.unitPrice);
  if (rawPriceDec.lte(0)) throw new Error("قیمت باید بزرگ‌تر از صفر باشد.");

  let commodityId = input.commodityId?.trim() || undefined;
  let itemBaseUnit = input.unit?.trim().slice(0, 50) || INFLATION_DEFAULT_UNIT;

  if (!commodityId) {
    const rawName = input.itemName?.trim();
    if (!rawName) throw new Error("نام کالا الزامی است.");
    if (rawName.length > 200) throw new Error("نام کالا بیش از حد طولانی است.");

    const canonicalName = getCanonicalFoodName(rawName);
    const targetNorm = normalizeFoodName(canonicalName);

    const existingVisible = await db
      .select({
        id: commodityItems.id,
        name: commodityItems.name,
        defaultUnit: commodityItems.defaultUnit,
        userId: commodityItems.userId,
      })
      .from(commodityItems)
      .where(owner ? eq(commodityItems.userId, owner) : isNull(commodityItems.userId));

    const matched = existingVisible.find((row) => normalizeFoodName(row.name) === targetNorm);
    if (matched) {
      commodityId = matched.id;
      itemBaseUnit = matched.defaultUnit || itemBaseUnit;
    } else {
      let categoryId = input.categoryId?.trim() || undefined;
      const newCategory = input.newCategory?.trim();
      if (newCategory) {
        categoryId = (await commodityAnalyticsService.createCategory(newCategory, owner)).id;
      }
      const created = await commodityAnalyticsService.createCommodityItem(
        canonicalName,
        categoryId,
        itemBaseUnit,
        owner,
      );
      commodityId = created.id;
    }
  } else {
    const [existingItem] = await db
      .select({ defaultUnit: commodityItems.defaultUnit })
      .from(commodityItems)
      .where(and(eq(commodityItems.id, commodityId), visibleTo(commodityItems.userId, owner)))
      .limit(1);
    if (existingItem?.defaultUnit) {
      itemBaseUnit = existingItem.defaultUnit;
    }
  }

  const packUnit = input.packUnit?.trim() || input.unit?.trim() || itemBaseUnit;
  const converted = normalizePriceToBaseUnit({
    rawPrice: rawPriceDec.toString(),
    packSize: input.packSize,
    packUnit,
    baseUnit: itemBaseUnit,
  });

  const recordedAt = input.recordedAt ? new Date(input.recordedAt) : new Date();
  if (isNaN(recordedAt.getTime())) throw new Error("تاریخ ثبت قیمت معتبر نیست.");

  const baseNote = input.notes?.trim() || "";
  const conversionNote = converted.converted
    ? `تبدیل از ${input.packSize ?? "1"} ${packUnit} (${rawPriceDec.toString()} تومان)`
    : "";
  const combinedNotes = [baseNote, conversionNote].filter(Boolean).join(" · ") || undefined;

  const { id } = await commodityAnalyticsService.recordPricePoint(
    {
      commodityId,
      unitPrice: converted.normalizedUnitPrice,
      unit: converted.baseUnit,
      quantity: "1",
      purchasedAt: recordedAt,
      merchantName: input.merchantName?.trim() || undefined,
      region: input.region?.trim() || undefined,
      notes: combinedNotes,
    },
    owner,
  );
  return {
    id,
    commodityId,
    normalizedUnitPrice: converted.normalizedUnitPrice,
    baseUnit: converted.baseUnit,
  };
}

/** Toggle active/inactive state in personal basket without deleting price history. */
export async function toggleInflationItemActive(
  commodityId: string,
  isActive: boolean,
  userId?: TenantId,
): Promise<void> {
  await ensureInflationSchema();
  const owner = userId ?? null;
  if (!owner) throw new Error("برای تغییر وضعیت ابتدا وارد شوید.");
  const [existing] = await db
    .select({ id: commodityItems.id, userId: commodityItems.userId })
    .from(commodityItems)
    .where(and(eq(commodityItems.id, commodityId), visibleTo(commodityItems.userId, owner)))
    .limit(1);
  if (!existing) throw new Error("قلم کالا یافت نشد یا در دسترس نیست.");
  if (existing.userId !== owner) {
    throw new Error("برای تغییر وضعیت اقلام مشترک کاتالوگ، ابتدا یک قیمت برای این کالا ثبت کنید.");
  }
  await db
    .update(commodityItems)
    .set({ isActive })
    .where(and(eq(commodityItems.id, commodityId), eq(commodityItems.userId, owner)));
}

/** Update monthly household consumption quantity of an item (stored on item, never on price rows). */
export async function updateInflationItemWeight(
  commodityId: string,
  householdWeight: string | null,
  userId?: TenantId,
): Promise<void> {
  await ensureInflationSchema();
  const owner = userId ?? null;
  if (!owner) throw new Error("برای ویرایش مقدار مصرف ابتدا وارد شوید.");
  const [existing] = await db
    .select({ id: commodityItems.id, userId: commodityItems.userId })
    .from(commodityItems)
    .where(and(eq(commodityItems.id, commodityId), visibleTo(commodityItems.userId, owner)))
    .limit(1);
  if (!existing) throw new Error("قلم کالا یافت نشد یا در دسترس نیست.");
  if (existing.userId !== owner) {
    throw new Error("این کالا جزو کاتالوگ مشترک است.");
  }
  const cleanWeight = householdWeight?.trim();
  const weightValue = cleanWeight ? D(cleanWeight) : null;
  if (weightValue && weightValue.lt(0)) {
    throw new Error("مقدار مصرف نمی‌تواند منفی باشد.");
  }
  await db
    .update(commodityItems)
    .set({ householdWeight: weightValue && weightValue.gt(0) ? weightValue.toString() : null })
    .where(and(eq(commodityItems.id, commodityId), eq(commodityItems.userId, owner)));
}

/** Full price history of one item, newest first («تاریخچه قیمت»). */
export async function getInflationHistory(
  commodityId: string,
  userId?: TenantId,
  limit = 200,
): Promise<InflationHistoryPoint[]> {
  await ensureInflationSchema();
  const owner = userId ?? null;
  const [item] = await db
    .select({ id: commodityItems.id })
    .from(commodityItems)
    .where(and(eq(commodityItems.id, commodityId), visibleTo(commodityItems.userId, owner)))
    .limit(1);
  if (!item) throw new Error("کالا یافت نشد.");

  const rows = await db
    .select({
      id: commodityPriceRecords.id,
      unitPrice: commodityPriceRecords.unitPrice,
      unit: commodityPriceRecords.unit,
      purchasedAt: commodityPriceRecords.purchasedAt,
      merchantName: commodityPriceRecords.merchantName,
      region: commodityPriceRecords.region,
      notes: commodityPriceRecords.notes,
    })
    .from(commodityPriceRecords)
    .where(
      and(eq(commodityPriceRecords.commodityId, commodityId), visibleTo(commodityPriceRecords.userId, owner)),
    )
    .orderBy(desc(commodityPriceRecords.purchasedAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    unitPrice: r.unitPrice.toString(),
    unit: r.unit,
    recordedAt: r.purchasedAt?.toISOString() ?? new Date().toISOString(),
    merchantName: r.merchantName,
    region: r.region,
    notes: r.notes,
  }));
}

type Observation = { price: Decimal; at: number };

type ActiveMonthlySeries = {
  itemId: string;
  isActive: boolean;
  weight: Decimal | null;
  monthlyPrices: Map<string, Decimal>; // Jalali "YYYY/MM" -> latest compatible normalized price
};

/** Growth % of `current` vs `baseline` via D(), two decimals. Null-safe. */
function growthOf(current: Decimal, baseline: Decimal): string | null {
  if (baseline.isZero()) return null;
  return current.sub(baseline).div(baseline).mul("100").toFixed(2);
}

/**
 * Compute one Jalali-month inflation index across active items.
 *
 * Rules:
 *   1. An item is included ONLY if it has a valid unit-compatible price in BOTH
 *      `baseMonth` and `currentMonth`. Missing items are excluded and reflected
 *      in `coveredItems` / `coveragePercent`.
 *   2. If at least one covered item has an explicit monthly consumption quantity
 *      (`weight > 0`), compute the Laspeyres fixed-quantity basket cost ratio:
 *        growth = (Σ(qty_i × p_curr_i) − Σ(qty_i × p_base_i)) / Σ(qty_i × p_base_i) × 100
 *      (`method = "weighted_basket"`).
 *   3. Otherwise, if at least one active item is covered without consumption weights,
 *      compute the simple average of item price growth percentages
 *      (`method = "simple_average"`), clearly distinct from weighted basket inflation.
 *   4. Otherwise return `growthPercent: null`, `method: "insufficient_data"`.
 */
function computeJalaliBasketIndex(params: {
  key: "mom" | "yoy" | "cumulative";
  label: string;
  series: ActiveMonthlySeries[];
  totalActiveItems: number;
  currentMonth: string;
  baseMonth: string;
}): InflationJalaliIndex {
  const { key, label, series, totalActiveItems, currentMonth, baseMonth } = params;

  let coveredItems = 0;
  let weightedItemsCount = 0;
  let unweightedItemsCount = 0;

  let baseBasketCost = Decimal.zero();
  let currentBasketCost = Decimal.zero();
  let simpleGrowthSum = Decimal.zero();

  for (const s of series) {
    if (!s.isActive) continue;
    const basePrice = s.monthlyPrices.get(baseMonth);
    const currPrice = s.monthlyPrices.get(currentMonth);
    if (!basePrice || !currPrice || basePrice.lte(0) || currPrice.lte(0)) continue;

    coveredItems += 1;
    const itemGrowth = currPrice.sub(basePrice).div(basePrice).mul("100");
    simpleGrowthSum = simpleGrowthSum.add(itemGrowth);

    if (s.weight && s.weight.gt(0)) {
      baseBasketCost = baseBasketCost.add(s.weight.mul(basePrice));
      currentBasketCost = currentBasketCost.add(s.weight.mul(currPrice));
      weightedItemsCount += 1;
    } else {
      unweightedItemsCount += 1;
    }
  }

  const coveragePercent =
    totalActiveItems > 0 ? ((coveredItems / totalActiveItems) * 100).toFixed(1) : "0.0";

  let method: InflationIndexMethod = "insufficient_data";
  let growthPercent: string | null = null;
  let outBaseCost: string | null = null;
  let outCurrCost: string | null = null;

  if (weightedItemsCount > 0 && baseBasketCost.gt(0)) {
    method = "weighted_basket";
    growthPercent = currentBasketCost.sub(baseBasketCost).div(baseBasketCost).mul("100").toFixed(2);
    outBaseCost = baseBasketCost.toFixed(0);
    outCurrCost = currentBasketCost.toFixed(0);
  } else if (coveredItems > 0) {
    method = "simple_average";
    growthPercent = simpleGrowthSum.div(String(coveredItems)).toFixed(2);
  }

  return {
    key,
    label,
    currentMonth,
    currentMonthLabel: jalaliMonthLabel(currentMonth),
    baseMonth,
    baseMonthLabel: jalaliMonthLabel(baseMonth),
    growthPercent,
    method,
    coveredItems,
    totalActiveItems,
    coveragePercent,
    weightedItemsCount,
    unweightedItemsCount,
    baseBasketCost: outBaseCost,
    currentBasketCost: outCurrCost,
  };
}

/**
 * Dashboard («تحلیل تورم» + «مقایسه رشد کالاها»).
 * Single authoritative calculation engine for `/inflation`.
 */
export async function getInflationDashboard(
  userId?: TenantId,
  options?: InflationDashboardOptions,
): Promise<InflationDashboard> {
  await ensureInflationSchema();
  const owner = userId ?? null;
  const refIso = options?.referenceIso?.slice(0, 10) || todayIso();
  const refDateMs = Date.parse(`${refIso}T23:59:59.999Z`);
  const now = Number.isFinite(refDateMs) ? refDateMs : Date.now();
  const currentMonth = jalaliMonthKey(refIso);

  const items = await db
    .select({
      id: commodityItems.id,
      userId: commodityItems.userId,
      name: commodityItems.name,
      categoryName: commodityCategories.name,
      unit: commodityItems.defaultUnit,
      isActive: commodityItems.isActive,
      householdWeight: commodityItems.householdWeight,
      sortOrder: commodityItems.sortOrder,
    })
    .from(commodityItems)
    .leftJoin(commodityCategories, eq(commodityCategories.id, commodityItems.categoryId))
    .where(visibleTo(commodityItems.userId, owner));

  const comparisons: InflationItemComparison[] = [];
  const monthlySeries: ActiveMonthlySeries[] = [];
  const availableMonthSet = new Set<string>();
  let totalObservations = 0;

  const weightedSums: Record<InflationComparisonWindowKey, Decimal> = {
    "1m": Decimal.zero(),
    "3m": Decimal.zero(),
    "6m": Decimal.zero(),
    "12m": Decimal.zero(),
  };
  const weightTotals: Record<InflationComparisonWindowKey, Decimal> = {
    "1m": Decimal.zero(),
    "3m": Decimal.zero(),
    "6m": Decimal.zero(),
    "12m": Decimal.zero(),
  };
  const weightedCounts: Record<InflationComparisonWindowKey, number> = { "1m": 0, "3m": 0, "6m": 0, "12m": 0 };
  const unweightedCounts: Record<InflationComparisonWindowKey, number> = { "1m": 0, "3m": 0, "6m": 0, "12m": 0 };
  const baselineCounts: Record<InflationComparisonWindowKey, number> = { "1m": 0, "3m": 0, "6m": 0, "12m": 0 };

  for (const item of items) {
    const active = item.isActive ?? true;
    const weightStr = item.householdWeight ? item.householdWeight.toString() : null;
    const weightDec = weightStr ? D(weightStr) : null;
    const hasPositiveWeight = Boolean(weightDec && weightDec.gt(0));

    const records = await db
      .select({
        unitPrice: commodityPriceRecords.unitPrice,
        unit: commodityPriceRecords.unit,
        purchasedAt: commodityPriceRecords.purchasedAt,
      })
      .from(commodityPriceRecords)
      .where(
        and(eq(commodityPriceRecords.commodityId, item.id), visibleTo(commodityPriceRecords.userId, owner)),
      )
      .orderBy(asc(commodityPriceRecords.purchasedAt));

    if (records.length === 0) {
      if (isUnrecordedCatalogSeedRow(item, 0)) continue;
      monthlySeries.push({
        itemId: item.id,
        isActive: active,
        weight: hasPositiveWeight ? weightDec : null,
        monthlyPrices: new Map(),
      });
      comparisons.push({
        itemId: item.id,
        name: item.name,
        categoryName: item.categoryName,
        unit: item.unit,
        isActive: active,
        householdWeight: weightStr,
        sortOrder: item.sortOrder ?? null,
        latestPrice: null,
        latestDate: null,
        impact6m: null,
        growth: { "1m": null, "3m": null, "6m": null, "12m": null },
      });
      continue;
    }

    totalObservations += records.length;

    const obs: Observation[] = [];
    const monthlyPrices = new Map<string, Decimal>();

    for (const r of records) {
      const normalizedPrice = normalizeObservationUnitPrice(r.unitPrice.toString(), r.unit, item.unit);
      if (!normalizedPrice || normalizedPrice.lte(0)) continue;

      const atDate = r.purchasedAt ?? new Date(now);
      obs.push({ price: normalizedPrice, at: atDate.getTime() });

      // Records are ordered ascending by purchasedAt, so setting overwrites with the latest
      // observation inside each real Jalali calendar month (without mutating stored rows).
      const mKey = jalaliMonthKey(atDate.toISOString().slice(0, 10));
      monthlyPrices.set(mKey, normalizedPrice);
      if (active) availableMonthSet.add(mKey);
    }

    monthlySeries.push({
      itemId: item.id,
      isActive: active,
      weight: hasPositiveWeight ? weightDec : null,
      monthlyPrices,
    });

    const latestRec = records[records.length - 1];
    const latest = obs.length > 0 ? obs[obs.length - 1] : null;

    const growth = {} as Record<InflationComparisonWindowKey, string | null>;
    for (const w of INFLATION_COMPARISON_WINDOWS) {
      if (!latest) {
        growth[w.key] = null;
        continue;
      }
      const cutoff = now - w.days * 24 * 60 * 60 * 1000;
      let baseline: Observation | null = null;
      for (const o of obs) {
        if (o.at <= cutoff) baseline = o;
        else break;
      }
      if (!baseline) {
        growth[w.key] = null;
        continue;
      }
      const g = growthOf(latest.price, baseline.price);
      growth[w.key] = g;
      if (g !== null && active) {
        baselineCounts[w.key] += 1;
        if (hasPositiveWeight && weightDec) {
          weightedSums[w.key] = weightedSums[w.key].add(D(g).mul(weightDec));
          weightTotals[w.key] = weightTotals[w.key].add(weightDec);
          weightedCounts[w.key] += 1;
        } else {
          unweightedCounts[w.key] += 1;
        }
      }
    }

    comparisons.push({
      itemId: item.id,
      name: item.name,
      categoryName: item.categoryName,
      unit: item.unit,
      isActive: active,
      householdWeight: weightStr,
      sortOrder: item.sortOrder ?? null,
      latestPrice: latestRec.unitPrice.toString(),
      latestDate: latestRec.purchasedAt?.toISOString() ?? null,
      impact6m: null,
      growth,
    });
  }

  // Build available Jalali months for base-month selector (oldest -> newest).
  const availableKeys = Array.from(availableMonthSet).sort();
  const availableBaseMonths = availableKeys.map((key) => ({ key, label: jalaliMonthLabel(key) }));

  const requestedBase = normalizeJalaliMonthKey(options?.baseMonth);
  const selectedBaseMonth =
    requestedBase ?? (availableKeys.length > 0 ? availableKeys[0] : shiftJalaliMonthKey(currentMonth, -1));

  const activeItems = comparisons.filter((i) => i.isActive).length;

  const indices = {
    mom: computeJalaliBasketIndex({
      key: "mom",
      label: "تورم ماهانه",
      series: monthlySeries,
      totalActiveItems: activeItems,
      currentMonth,
      baseMonth: shiftJalaliMonthKey(currentMonth, -1),
    }),
    yoy: computeJalaliBasketIndex({
      key: "yoy",
      label: "تورم نقطه‌به‌نقطه",
      series: monthlySeries,
      totalActiveItems: activeItems,
      currentMonth,
      baseMonth: shiftJalaliMonthKey(currentMonth, -12),
    }),
    cumulative: computeJalaliBasketIndex({
      key: "cumulative",
      label: "تورم تجمعی",
      series: monthlySeries,
      totalActiveItems: activeItems,
      currentMonth,
      baseMonth: selectedBaseMonth,
    }),
  };

  // Compute each active item's contribution (percentage points) to 6m weighted basket inflation.
  const totalWeight6m = weightTotals["6m"];
  if (totalWeight6m.gt(0)) {
    for (const c of comparisons) {
      if (c.isActive && c.householdWeight && c.growth["6m"] !== null) {
        const w = D(c.householdWeight);
        if (w.gt(0)) {
          c.impact6m = w.div(totalWeight6m).mul(D(c.growth["6m"])).toFixed(2);
        }
      }
    }
  }

  const itemsWithCurrent = comparisons.filter((c) => c.isActive && c.latestPrice !== null).length;

  const windows: InflationBasketWindow[] = INFLATION_COMPARISON_WINDOWS.map((w) => {
    const hasWeights = weightTotals[w.key].gt(0);
    return {
      key: w.key,
      label: w.label,
      days: w.days,
      growthPercent: hasWeights ? weightedSums[w.key].div(weightTotals[w.key]).toFixed(2) : null,
      itemsWithBaseline: baselineCounts[w.key],
      itemsWithCurrent,
      weightingMode: hasWeights ? "weighted" : "unknown",
      weightedItemsCount: weightedCounts[w.key],
      unweightedItemsCount: unweightedCounts[w.key],
    };
  });

  const headline = windows.find((w) => w.key === "6m") ?? windows[0];

  const with6m = comparisons.filter((c) => c.isActive && c.growth["6m"] !== null);
  const topRisers = [...with6m].sort((a, b) => Number(b.growth["6m"]) - Number(a.growth["6m"])).slice(0, 5);
  const leastRisers = [...with6m].sort((a, b) => Number(a.growth["6m"]) - Number(b.growth["6m"])).slice(0, 5);

  comparisons.sort((a, b) => {
    const ga = a.growth["6m"];
    const gb = b.growth["6m"];
    if (ga === null && gb === null) return compareItemsStable(a, b);
    if (ga === null) return 1;
    if (gb === null) return -1;
    return Number(gb) - Number(ga);
  });

  return {
    generatedAt: new Date().toISOString(),
    totalItems: comparisons.length,
    activeItems,
    totalObservations,
    currentMonth,
    currentMonthLabel: jalaliMonthLabel(currentMonth),
    selectedBaseMonth,
    selectedBaseMonthLabel: jalaliMonthLabel(selectedBaseMonth),
    availableBaseMonths,
    indices,
    headline,
    windows,
    topRisers,
    leastRisers,
    items: comparisons,
  };
}
