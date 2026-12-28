/**
 * A valid, all-empty «تحلیل تورم» dashboard.
 *
 * Used as the fail-soft fallback of `/inflation`: if the dashboard query
 * cannot be computed (e.g. a database that has not run migration 0012 yet),
 * the page still renders its normal empty state — «داده‌ای برای تحلیل نیست» —
 * instead of a blank screen. It contains NO fabricated figures: every growth
 * value is `null` and every count is zero.
 */

import { jalaliMonthKey, jalaliMonthLabel, todayIso } from "@/lib/format";
import { INFLATION_COMPARISON_WINDOWS } from "./constants";
import { shiftJalaliMonthKey, type InflationBasketWindow, type InflationDashboard, type InflationJalaliIndex } from "./service";

const windows: InflationBasketWindow[] = INFLATION_COMPARISON_WINDOWS.map((w) => ({
  key: w.key,
  label: w.label,
  days: w.days,
  growthPercent: null,
  itemsWithBaseline: 0,
  itemsWithCurrent: 0,
  weightingMode: "unknown",
  weightedItemsCount: 0,
  unweightedItemsCount: 0,
}));

function emptyIndex(key: "mom" | "yoy" | "cumulative", label: string, currentMonth: string, baseMonth: string): InflationJalaliIndex {
  return {
    key,
    label,
    currentMonth,
    currentMonthLabel: jalaliMonthLabel(currentMonth),
    baseMonth,
    baseMonthLabel: jalaliMonthLabel(baseMonth),
    growthPercent: null,
    method: "insufficient_data",
    coveredItems: 0,
    totalActiveItems: 0,
    coveragePercent: "0.0",
    weightedItemsCount: 0,
    unweightedItemsCount: 0,
    baseBasketCost: null,
    currentBasketCost: null,
  };
}

const defaultCurrentMonth = jalaliMonthKey(todayIso());
const defaultPrevMonth = shiftJalaliMonthKey(defaultCurrentMonth, -1);
const defaultPrevYearMonth = shiftJalaliMonthKey(defaultCurrentMonth, -12);

export const EMPTY_INFLATION_DASHBOARD: InflationDashboard = {
  generatedAt: new Date(0).toISOString(),
  totalItems: 0,
  activeItems: 0,
  totalObservations: 0,
  currentMonth: defaultCurrentMonth,
  currentMonthLabel: jalaliMonthLabel(defaultCurrentMonth),
  selectedBaseMonth: defaultPrevMonth,
  selectedBaseMonthLabel: jalaliMonthLabel(defaultPrevMonth),
  availableBaseMonths: [],
  indices: {
    mom: emptyIndex("mom", "تورم ماهانه", defaultCurrentMonth, defaultPrevMonth),
    yoy: emptyIndex("yoy", "تورم نقطه‌به‌نقطه", defaultCurrentMonth, defaultPrevYearMonth),
    cumulative: emptyIndex("cumulative", "تورم تجمعی", defaultCurrentMonth, defaultPrevMonth),
  },
  headline: windows.find((w) => w.key === "6m") ?? windows[0],
  windows,
  topRisers: [],
  leastRisers: [],
  items: [],
};
