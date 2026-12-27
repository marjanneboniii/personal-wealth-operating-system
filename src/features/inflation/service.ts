/**
 * Personal-Inflation Tracker («ردیاب تورم شخصی») — independent analytical module.
 *
 * SCOPE CONTRACT (never violate):
 *   • Price Tracking + Inflation Analysis ONLY.
 *   • Reads/writes ONLY the isolated `commodity_*` tables.
 *   • NEVER imports accounting / ledger / portfolio / valuation / transaction
 *     code, NEVER creates a journal entry, posting, lot, account or asset, and
 *     NEVER feeds Net Worth, Portfolio or P&L. The dashboard is read-only with
 *     respect to every other domain: the only writes here land in the
 *     module's own tables.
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
import {
  INFLATION_CATEGORY_SUGGESTIONS,
  INFLATION_COMPARISON_WINDOWS,
  INFLATION_DEFAULT_UNIT,
  type InflationComparisonWindowKey,
} from "./constants";
import {
  FOOD_BANK_CATEGORIES,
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

export type InflationDashboard = {
  generatedAt: string;
  totalItems: number;
  activeItems: number;
  totalObservations: number;
  headline: InflationBasketWindow; // 6-month basket — «تورم کل سبد کالا»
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

/**
 * Idempotent module bootstrap (memory-DB / dev path; production PostgreSQL is
 * seeded by migration 0012). Inserts the suggested Persian categories and the
 * 8-category / 114-item Iranian food bank as shared rows only when missing —
 * never destructive, never deletes non-listed items, never duplicated.
 */
export async function ensureInflationModuleReady(): Promise<void> {
  // Additive self-heal FIRST: on a database where migration 0012 has not run
  // yet, every read below filters on `user_id` and would throw, blanking the
  // whole «ردیاب تورم شخصی» page. See ./ensureSchema.ts for the safety contract.
  await ensureInflationSchema();

  const categoryIdByName = new Map<string, string>();
  for (const name of INFLATION_CATEGORY_SUGGESTIONS) {
    const [existing] = await db
      .select({ id: commodityCategories.id })
      .from(commodityCategories)
      .where(and(eq(commodityCategories.name, name), isNull(commodityCategories.userId)))
      .limit(1);
    if (existing) {
      categoryIdByName.set(name, existing.id);
      continue;
    }
    try {
      const [created] = await db
        .insert(commodityCategories)
        .values({ name, userId: null })
        .returning({ id: commodityCategories.id });
      if (created) categoryIdByName.set(name, created.id);
    } catch {
      const [raced] = await db
        .select({ id: commodityCategories.id })
        .from(commodityCategories)
        .where(and(eq(commodityCategories.name, name), isNull(commodityCategories.userId)))
        .limit(1);
      if (raced) categoryIdByName.set(name, raced.id);
    }
  }

  // Seed/complete the 8 categories & 114 standard food items as shared rows
  // without deleting or duplicating any existing item.
  const existingSharedItems = await db
    .select({
      id: commodityItems.id,
      name: commodityItems.name,
      categoryId: commodityItems.categoryId,
      defaultUnit: commodityItems.defaultUnit,
      sortOrder: commodityItems.sortOrder,
    })
    .from(commodityItems)
    .where(isNull(commodityItems.userId));

  const sharedByNorm = new Map<string, (typeof existingSharedItems)[number]>();
  for (const row of existingSharedItems) {
    sharedByNorm.set(normalizeFoodName(row.name), row);
  }

  for (const cat of FOOD_BANK_CATEGORIES) {
    const catId = categoryIdByName.get(cat.name) ?? null;
    for (const item of cat.items) {
      const normKey = normalizeFoodName(item.name);
      const existing = sharedByNorm.get(normKey);
      if (existing) {
        if (
          existing.categoryId !== catId ||
          existing.defaultUnit !== item.unit ||
          existing.sortOrder !== item.sortOrder
        ) {
          try {
            await db
              .update(commodityItems)
              .set({
                categoryId: catId,
                defaultUnit: item.unit,
                sortOrder: item.sortOrder,
              })
              .where(and(eq(commodityItems.id, existing.id), isNull(commodityItems.userId)));
          } catch {
            // Best-effort update for concurrent bootstrap.
          }
        }
        continue;
      }

      try {
        const [inserted] = await db
          .insert(commodityItems)
          .values({
            userId: null,
            name: item.name,
            categoryId: catId,
            defaultUnit: item.unit,
            isActive: true,
            sortOrder: item.sortOrder,
          })
          .returning({
            id: commodityItems.id,
            name: commodityItems.name,
            categoryId: commodityItems.categoryId,
            defaultUnit: commodityItems.defaultUnit,
            sortOrder: commodityItems.sortOrder,
          });
        if (inserted) sharedByNorm.set(normKey, inserted);
      } catch {
        // Concurrent bootstrap race — safe to ignore.
      }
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

    // Duplicate prevention: reuse any existing visible item whose normalized name matches
    // (e.g. «عنبر بو» matches «برنج عنبربو», while «برنج پاکستانی» stays independent).
    const existingVisible = await db
      .select({
        id: commodityItems.id,
        name: commodityItems.name,
        defaultUnit: commodityItems.defaultUnit,
        userId: commodityItems.userId,
      })
      .from(commodityItems)
      .where(visibleTo(commodityItems.userId, owner));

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

/** Update household consumption/expenditure weight of an item. */
export async function updateInflationItemWeight(
  commodityId: string,
  householdWeight: string | null,
  userId?: TenantId,
): Promise<void> {
  await ensureInflationSchema();
  const owner = userId ?? null;
  if (!owner) throw new Error("برای ویرایش وزن مصرف ابتدا وارد شوید.");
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
    throw new Error("وزن مصرف نمی‌تواند منفی باشد.");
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

/** Growth % of `current` vs `baseline` via D(), two decimals. Null-safe. */
function growthOf(current: Decimal, baseline: Decimal): string | null {
  if (baseline.isZero()) return null;
  return current.sub(baseline).div(baseline).mul("100").toFixed(2);
}

/**
 * Dashboard («تحلیل تورم» + «مقایسه رشد کالاها»).
 * Per item: latest observation vs the nearest observation on/before
 * (now − N days) for N ∈ {30, 90, 180, 365}.
 *
 * Basket growth per window is strictly WEIGHTED by household consumption/expenditure
 * weights: Σ(weight × growth) / Σ(weight). When no active item with baseline data
 * has an explicit weight, `growthPercent` is `null` and `weightingMode` is `"unknown"`
 * — equal weights are never silently assumed.
 */
export async function getInflationDashboard(userId?: TenantId): Promise<InflationDashboard> {
  await ensureInflationSchema();
  const owner = userId ?? null;
  const now = Date.now();

  const items = await db
    .select({
      id: commodityItems.id,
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
        purchasedAt: commodityPriceRecords.purchasedAt,
      })
      .from(commodityPriceRecords)
      .where(
        and(eq(commodityPriceRecords.commodityId, item.id), visibleTo(commodityPriceRecords.userId, owner)),
      )
      .orderBy(asc(commodityPriceRecords.purchasedAt));

    if (records.length === 0) {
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
    const obs: Observation[] = records.map((r) => ({
      price: D(r.unitPrice),
      at: r.purchasedAt ? r.purchasedAt.getTime() : now,
    }));
    const latest = obs[obs.length - 1];
    const latestRec = records[records.length - 1];

    const growth = {} as Record<InflationComparisonWindowKey, string | null>;
    for (const w of INFLATION_COMPARISON_WINDOWS) {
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

  const activeItems = items.filter((i) => i.isActive ?? true).length;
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
    totalItems: items.length,
    activeItems,
    totalObservations,
    headline,
    windows,
    topRisers,
    leastRisers,
    items: comparisons,
  };
}
