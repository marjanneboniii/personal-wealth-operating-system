"use client";

/**
 * ردیاب تورم شخصی — Kashi 2.0 colorful tracker & searchable price-entry sheet:
 *
 *   header      title and one «+ ثبت قیمت جدید» button
 *   hero        basket inflation (6m / 1m / 12m) and the item count
 *   کالاهای من  one row per item with dedicated minimal pastel logo, latest price,
 *               and 6-month growth; tap opens growth windows & price history
 *   تحلیل       fastest / slowest risers · full growth comparison
 *
 * Adding a price happens in a searchable, colorful Kashi 2.0 sheet:
 *   کالا        always-on search across user items + rich catalog presets
 *               (auto oils, tires, groceries, saffron, pistachios, iPhone, brands…)
 *   قیمت        Toman or USD entry with live two-way conversion & % change
 *   تاریخ       today / yesterday / custom date
 *   جزئیات      store, region, brand/quality note
 */
import { useActionState, useCallback, useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  saveInflationPriceAction,
  toggleInflationItemActiveAction,
  updateInflationItemAction,
  updateInflationItemWeightAction,
  updateInflationPriceAction,
  type InflationResult,
} from "@/app/actions/inflation";
import AdvancedFilter from "@/components/ui/AdvancedFilter";
import AmountInput from "@/components/ui/AmountInput";
import DualDateInput from "@/components/ui/DualDateInput";
import Icon from "@/components/ui/Icon";
import Sheet from "@/components/ui/Sheet";
import { EmptyState, PageHeader } from "@/components/ui/Card";
import InflationItemMark, {
  INFLATION_CATALOG_GROUPS,
  INFLATION_CATALOG_PRESETS,
  type InflationCatalogGroup,
  type InflationCatalogPreset,
  type InflationEmblemKind,
} from "@/components/inflation/InflationItemMark";
import { faCount, formatJalaliIso, formatMoney, formatPct, formatPercent, getDualDate } from "@/lib/format";
import {
  INFLATION_COMPARISON_WINDOWS,
  INFLATION_DEFAULT_UNIT,
  INFLATION_NO_CATEGORY_LABEL,
  INFLATION_UNIT_SUGGESTIONS,
} from "@/features/inflation/constants";
import {
  getFoodCategorySortOrder,
  getPackUnitOptionsForBase,
  isProduceCategory,
  normalizePriceToBaseUnit,
} from "@/features/inflation/foodCatalog";
import type {
  InflationDashboard,
  InflationHistoryPoint,
  InflationItemComparison,
  InflationItemRow,
  InflationJalaliIndex,
} from "@/features/inflation/service";

type Props = {
  items: InflationItemRow[];
  histories: Record<string, InflationHistoryPoint[]>;
  dashboard: InflationDashboard;
  categories: { id: string; name: string }[];
  today: string;
  usdRate?: number | null;
};

type View = "items" | "analysis" | "compare";

const VIEWS: { key: View; label: string }[] = [
  { key: "items", label: "کالاهای من" },
  { key: "analysis", label: "تحلیل تورم" },
  { key: "compare", label: "مقایسه رشد کالاها" },
];

/** Extra units frequently used for tires, saffron, and packaged goods. */
const QUICK_UNITS: readonly string[] = Array.from(
  new Set([...INFLATION_UNIT_SUGGESTIONS, "جفت", "مثقال"]),
);

/** Persian search: Arabic ي/ك, half-spaces and case never block a match. */
const norm = (s: string) =>
  s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, " ").trim().toLowerCase();

function shiftIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatUsdCompact(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return "۰";
  const decimals = usd >= 100 ? 0 : usd >= 10 ? 1 : 2;
  return usd.toLocaleString("fa-IR", { minimumFractionDigits: 0, maximumFractionDigits: decimals });
}

/** «+۴۰٪» / «−۸٪» / «—» — inflation growth in Persian digits. */
function faGrowth(g: string | null): string {
  if (g === null || g === undefined) return "—";
  const n = Number(g);
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return formatPct(0, 1);
  return formatPercent(n.toFixed(1));
}

/** Rising prices are bad news for the household: up = negative tone. */
function growthColor(g: string | null): string {
  if (g === null) return "var(--text-3)";
  const n = Number(g);
  if (!Number.isFinite(n) || n === 0) return "var(--text-3)";
  return n > 0 ? "var(--negative)" : "var(--positive)";
}

function growthTone(g: string | null): "neutral" | "up" | "down" {
  const n = g === null ? 0 : Number(g);
  if (!Number.isFinite(n) || n === 0) return "neutral";
  return n > 0 ? "down" : "up";
}

function methodLabel(idx: InflationJalaliIndex): string {
  if (idx.method === "weighted_basket") {
    return `تورم وزنی سبد (${faCount(idx.weightedItemsCount)} کالا)`;
  }
  if (idx.method === "simple_average") {
    return "میانگین ساده رشد قیمت اقلام";
  }
  return "اطلاعات کافی نیست";
}

function coverageLabel(idx: InflationJalaliIndex): string {
  if (idx.totalActiveItems <= 0) return "کالایی فعال نیست";
  return `${faCount(idx.coveredItems)} از ${faCount(idx.totalActiveItems)} کالا · ${formatPct(idx.coveragePercent, 1)} پوشش`;
}

function GrowthBadge({ value, pill = false }: { value: string | null; pill?: boolean }) {
  const tone = growthTone(value);
  if (pill) {
    return (
      <span className="infl-delta-pill num" data-tone={tone} dir="rtl">
        {faGrowth(value)}
      </span>
    );
  }
  return (
    <b className="num" style={{ color: growthColor(value) }} dir="rtl">
      {faGrowth(value)}
    </b>
  );
}

const CAT_TILE_TONES = [
  "#0f8a7c",
  "#0284c7",
  "#d97706",
  "#059669",
  "#e11d48",
  "#0e7490",
  "#b45309",
  "#2563eb",
] as const;

function categoryTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return CAT_TILE_TONES[hash % CAT_TILE_TONES.length];
}

function Check() {
  return (
    <span className="expense-check" aria-hidden="true">
      <Icon name="check" size={11} strokeWidth={3} />
    </span>
  );
}

function Result({ state }: { state: InflationResult | null }) {
  if (!state || state.ok) return null;
  return (
    <p className="expense-note" role="alert" style={{ color: "var(--negative)" }}>
      {state.message}
    </p>
  );
}

/* ── «ثبت قیمت جدید» sheet ── */

function NewPriceSheet({
  open,
  onClose,
  items,
  categories,
  today,
  initialItemId,
  usdRate,
}: {
  open: boolean;
  onClose: () => void;
  items: InflationItemRow[];
  categories: { id: string; name: string }[];
  today: string;
  initialItemId: string;
  usdRate: number | null;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="ثبت قیمت جدید" wide>
      {open && (
        <NewPriceForm
          items={items}
          categories={categories}
          today={today}
          initialItemId={initialItemId}
          usdRate={usdRate}
          onDone={onClose}
        />
      )}
    </Sheet>
  );
}

type GroupFilter = "all" | "mine" | InflationCatalogGroup;

function NewPriceForm({
  items,
  categories,
  today,
  initialItemId,
  usdRate,
  onDone,
}: {
  items: InflationItemRow[];
  categories: { id: string; name: string }[];
  today: string;
  initialItemId: string;
  usdRate: number | null;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveInflationPriceAction, null);

  const [itemId, setItemId] = useState(initialItemId);
  const [creating, setCreating] = useState(false);
  const [browsing, setBrowsing] = useState(!initialItemId);
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");

  const [itemName, setItemName] = useState("");
  const [selectedEmblem, setSelectedEmblem] = useState<InflationEmblemKind | undefined>(undefined);
  const [brandHint, setBrandHint] = useState<string>("");
  const [categoryId, setCategoryId] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [categoryQuery, setCategoryQuery] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [unit, setUnit] = useState<string>(() => {
    const found = items.find((x) => x.id === initialItemId);
    return found ? found.latestUnit || found.unit : INFLATION_DEFAULT_UNIT;
  });
  const [customUnit, setCustomUnit] = useState(false);

  // Toman price entry with live USD equivalent
  const [priceToman, setPriceToman] = useState("");
  const [activeUsdRate, setActiveUsdRate] = useState<string>(usdRate && usdRate > 0 ? String(Math.round(usdRate)) : "");
  const [editingRate, setEditingRate] = useState(false);

  const [packSize, setPackSize] = useState("");
  const [packUnit, setPackUnit] = useState<string>("");

  const [recordedAt, setRecordedAt] = useState(today);
  const [pickingDate, setPickingDate] = useState(false);

  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  const selected = items.find((x) => x.id === itemId) ?? null;
  const q = norm(query);

  const userItemNames = useMemo(() => new Set(items.map((x) => norm(x.name))), [items]);

  const matchedMyItems = useMemo(() => {
    if (groupFilter !== "all" && groupFilter !== "mine") return [];
    if (!q) return items;
    return items.filter((x) => norm(`${x.name} ${x.categoryName ?? ""} ${x.unit}`).includes(q));
  }, [items, q, groupFilter]);

  const matchedPresets = useMemo(() => {
    if (groupFilter === "mine") return [];
    return INFLATION_CATALOG_PRESETS.filter((preset) => {
      if (userItemNames.has(norm(preset.name))) return false;
      if (groupFilter !== "all" && preset.group !== groupFilter) return false;
      if (!q) return true;
      return norm(`${preset.name} ${preset.categoryName} ${preset.keywords} ${preset.unit}`).includes(q);
    });
  }, [q, groupFilter, userItemNames]);

  const pickExistingItem = (id: string) => {
    const item = items.find((x) => x.id === id);
    setItemId(id);
    setCreating(false);
    setBrowsing(false);
    setSelectedEmblem(undefined);
    setBrandHint("");
    setQuery("");
    if (item) { const u = item.latestUnit || item.unit; setUnit(u); setPackUnit(u); setPackSize(""); }
  };

  const pickPreset = (preset: InflationCatalogPreset) => {
    // If user already tracks an item with this exact name, select it directly.
    const existing = items.find((x) => norm(x.name) === norm(preset.name));
    if (existing) {
      pickExistingItem(existing.id);
      return;
    }
    setItemId("");
    setCreating(true);
    setBrowsing(false);
    setItemName(preset.name);
    setSelectedEmblem(preset.emblem);
    setBrandHint(preset.brandHint ?? "");
    setUnit(preset.unit);
    setPackUnit(preset.unit);
    setPackSize("");
    setCustomUnit(!(QUICK_UNITS as readonly string[]).includes(preset.unit));
    setQuery("");

    const matchedCat = categories.find((c) => norm(c.name) === norm(preset.categoryName));
    if (matchedCat) {
      setCategoryId(matchedCat.id);
      setAddingCategory(false);
      setNewCategory("");
    } else {
      setCategoryId("");
      setAddingCategory(true);
      setNewCategory(preset.categoryName);
    }
  };

  const startCreatingCustom = () => {
    setItemId("");
    setCreating(true);
    setBrowsing(false);
    setSelectedEmblem(undefined);
    setBrandHint("");
    setItemName(query.trim());
    setQuery("");
    setUnit(INFLATION_DEFAULT_UNIT);
    setCustomUnit(false);
  };

  const rateNum = Number(activeUsdRate);
  const hasValidRate = Number.isFinite(rateNum) && rateNum > 0;

  // Canonical Toman price submitted to saveInflationPriceAction
  const canonicalTomanNum = useMemo(() => {
    const n = Number(priceToman);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }, [priceToman]);

  const computedUsdEquiv = useMemo(() => {
    if (!hasValidRate || canonicalTomanNum <= 0) return 0;
    return canonicalTomanNum / rateNum;
  }, [hasValidRate, canonicalTomanNum, rateNum]);

  const packUnitOptions = useMemo(() => getPackUnitOptionsForBase(unit), [unit]);
  const effectivePackUnit = packUnit || unit;
  const packConversion = useMemo(() => {
    if (canonicalTomanNum <= 0) return null;
    if (!packSize && effectivePackUnit === unit) return null;
    return normalizePriceToBaseUnit({
      rawPrice: canonicalTomanNum,
      packSize: packSize || "1",
      packUnit: effectivePackUnit,
      baseUnit: unit,
    });
  }, [canonicalTomanNum, packSize, effectivePackUnit, unit]);
  const effectivePriceForCompare = packConversion ? Number(packConversion.normalizedUnitPrice) : canonicalTomanNum;

  const lastPrice = selected?.latestPrice ? Number(selected.latestPrice) : null;
  const change =
    lastPrice && lastPrice > 0 && effectivePriceForCompare > 0
      ? (((effectivePriceForCompare - lastPrice) / lastPrice) * 100).toFixed(2)
      : null;

  const yesterday = shiftIso(today, -1);
  const dateChoice = recordedAt === today ? "today" : recordedAt === yesterday ? "yesterday" : "other";

  const ready = (selected || (creating && itemName.trim())) && canonicalTomanNum > 0 && !!recordedAt;
  const knownUnit = QUICK_UNITS.includes(unit);

  const selectedCatName = selected
    ? selected.categoryName || INFLATION_NO_CATEGORY_LABEL
    : addingCategory
      ? newCategory || INFLATION_NO_CATEGORY_LABEL
      : categories.find((c) => c.id === categoryId)?.name || INFLATION_NO_CATEGORY_LABEL;

  return (
    <form action={action} className="expense-form infl-form p-3 sm:p-4" dir="rtl">
      <input type="hidden" name="commodityId" value={selected ? selected.id : ""} />
      {creating && (
        <>
          <input type="hidden" name="itemName" value={itemName} />
          <input type="hidden" name="categoryId" value={addingCategory ? "" : categoryId} />
          <input type="hidden" name="newCategory" value={addingCategory ? newCategory : ""} />
        </>
      )}
      <input type="hidden" name="unit" value={unit} />
      <input type="hidden" name="packSize" value={packSize} />
      <input type="hidden" name="packUnit" value={packUnit || unit} />
      <input type="hidden" name="recordedAt" value={recordedAt} />
      <input type="hidden" name="unitPrice" value={canonicalTomanNum > 0 ? String(canonicalTomanNum) : ""} />

      {/* ── Item Picker / Searcher Card ── */}
      <section className="card expense-card infl-form-card" aria-labelledby="infl-item-title">
        <header className="expense-head">
          <div className="flex items-center gap-2">
            <span className="infl-card-step" aria-hidden="true">۱</span>
            <h2 id="infl-item-title">کالا یا خدمت</h2>
          </div>
          {!browsing && (
            <button type="button" className="infl-change-pill" onClick={() => setBrowsing(true)}>
              <Icon name="search" size={13} />
              جست‌وجو و تغییر کالا
            </button>
          )}
          {browsing && (selected || creating) && (
            <button type="button" className="expense-link" onClick={() => setBrowsing(false)}>
              بستن فهرست
            </button>
          )}
        </header>

        {browsing ? (
          <div className="space-y-3">
            {/* Always-active search bar */}
            <div className="infl-search-box">
              <Icon name="search" size={17} />
              <input
                type="search"
                className="infl-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جست‌وجو: روغن موتور، لاستیک، آیفون ۱۷، برنج، زعفران، پسته…"
                aria-label="جست‌وجوی کالا"
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  className="infl-search-clear"
                  onClick={() => setQuery("")}
                  aria-label="پاک کردن جست‌وجو"
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>

            {/* Category/Group filter pills */}
            <div className="infl-group-pills" role="tablist" aria-label="گروه‌های کالا">
              <button
                type="button"
                role="tab"
                aria-selected={groupFilter === "all"}
                className="infl-group-pill"
                data-on={groupFilter === "all" || undefined}
                onClick={() => setGroupFilter("all")}
              >
                همه کالاها
              </button>
              {items.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={groupFilter === "mine"}
                  className="infl-group-pill"
                  data-on={groupFilter === "mine" || undefined}
                  onClick={() => setGroupFilter("mine")}
                >
                  کالاهای من ({faCount(items.length)})
                </button>
              )}
              {INFLATION_CATALOG_GROUPS.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  role="tab"
                  aria-selected={groupFilter === g.key}
                  className="infl-group-pill"
                  data-on={groupFilter === g.key || undefined}
                  onClick={() => setGroupFilter(g.key)}
                >
                  {g.label}
                </button>
              ))}
            </div>

            {/* User's own tracked items */}
            {matchedMyItems.length > 0 && (
              <div className="space-y-1.5">
                <p className="infl-picker-subhead">کالاهای ثبت‌شده من</p>
                <div className="infl-preset-grid" role="radiogroup" aria-label="کالاهای من">
                  {matchedMyItems.map((x) => {
                    const on = x.id === itemId;
                    return (
                      <button
                        key={x.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className="infl-item-tile"
                        data-on={on || undefined}
                        onClick={() => pickExistingItem(x.id)}
                      >
                        <InflationItemMark name={x.name} categoryName={x.categoryName} size={36} />
                        <span className="min-w-0 flex-1 text-right">
                          <b className="block truncate text-[length:var(--fs-xs)]">{x.name}</b>
                          <span className="expense-sub block truncate">
                            {x.latestPrice ? formatMoney(x.latestPrice, "IRT") : x.categoryName || INFLATION_NO_CATEGORY_LABEL}
                          </span>
                        </span>
                        {on && <Check />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Curated searchable presets */}
            {matchedPresets.length > 0 && (
              <div className="space-y-1.5">
                <p className="infl-picker-subhead">فهرست پیشنهادی سریع</p>
                <div className="infl-preset-grid">
                  {matchedPresets.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      className="infl-item-tile"
                      onClick={() => pickPreset(preset)}
                    >
                      <InflationItemMark emblem={preset.emblem} name={preset.name} size={36} />
                      <span className="min-w-0 flex-1 text-right">
                        <b className="block truncate text-[length:var(--fs-xs)]">{preset.name}</b>
                        <span className="expense-sub block truncate">
                          {preset.categoryName} · {preset.unit}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Create custom item / brand button */}
            <button type="button" className="infl-custom-add-btn" onClick={startCreatingCustom}>
              <span className="infl-custom-add-icon" aria-hidden="true">
                <Icon name="plus" size={16} />
              </span>
              <span className="min-w-0 flex-1 text-right">
                <b className="block text-[length:var(--fs-xs)]">
                  {q ? `ثبت «${query.trim()}» به عنوان کالای جدید` : "افزودن کالا یا برند دلخواه"}
                </b>
                <span className="expense-sub block">هر کالا، برند، مدل یا خدمتی را می‌توانید دستی وارد کنید</span>
              </span>
            </button>

            {q && matchedMyItems.length === 0 && matchedPresets.length === 0 && (
              <p className="expense-empty">
                در فهرست آماده پیدا نشد؛ روی دکمه بالا بزنید تا «{query.trim()}» را بسازید.
              </p>
            )}
          </div>
        ) : selected ? (
          <div className="infl-picked-hero">
            <InflationItemMark name={selected.name} categoryName={selected.categoryName} size={44} />
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[length:var(--fs-sm)]">{selected.name}</b>
              <span className="expense-sub block truncate">
                {selected.categoryName || INFLATION_NO_CATEGORY_LABEL} · {faCount(selected.recordCount)} ثبت
              </span>
            </span>
            {selected.latestPrice && (
              <span className="shrink-0 text-left">
                <span className="expense-sub block">آخرین قیمت</span>
                <b className="num block text-[length:var(--fs-xs)] money-nowrap" dir="rtl">
                  {formatMoney(selected.latestPrice, "IRT")}
                </b>
                {hasValidRate && (
                  <span className="expense-sub num block" dir="rtl">
                    ≈ {formatUsdCompact(Number(selected.latestPrice) / rateNum)} <small>دلار</small>
                  </span>
                )}
              </span>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="infl-picked-hero is-new">
              <InflationItemMark
                emblem={selectedEmblem}
                name={itemName || "کالای جدید"}
                categoryName={selectedCatName}
                size={44}
              />
              <div className="min-w-0 flex-1">
                <label htmlFor="infl-item-name" className="label !mb-1">
                  نام کالا یا برند و مدل
                </label>
                <input
                  id="infl-item-name"
                  className="field"
                  value={itemName}
                  autoFocus
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder={brandHint || "مثلاً روغن موتور بهران، برنج هاشمی، آیفون ۱۷"}
                  maxLength={200}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="expense-sub !m-0">دسته‌بندی کالا</p>
                <span className="infl-cat-selected-badge">{selectedCatName}</span>
              </div>
              <div className="infl-search-box infl-category-search">
                <Icon name="search" size={16} />
                <input
                  className="infl-search-input"
                  type="search"
                  value={categoryQuery}
                  onChange={(e) => setCategoryQuery(e.target.value)}
                  placeholder="جستجوی دسته هزینه…"
                  aria-label="جستجوی دسته هزینه"
                />
                {categoryQuery && (
                  <button
                    type="button"
                    className="infl-search-clear"
                    onClick={() => setCategoryQuery("")}
                    aria-label="پاک کردن جستجوی دسته"
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </div>
              <div className="infl-category-picker" role="radiogroup" aria-label="دسته‌بندی کالا">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!categoryId && !addingCategory}
                  className="infl-cat-tile"
                  style={{ "--cat-tone": "#64748b" } as React.CSSProperties}
                  data-on={(!categoryId && !addingCategory) || undefined}
                  onClick={() => {
                    setCategoryId("");
                    setAddingCategory(false);
                  }}
                >
                  <span className="infl-cat-dot" aria-hidden="true" />
                  <span className="infl-cat-label">{INFLATION_NO_CATEGORY_LABEL}</span>
                </button>
                {categories
                  .filter((c) => norm(c.name).includes(norm(categoryQuery)))
                  .map((c) => {
                    const on = !addingCategory && c.id === categoryId;
                    const tone = categoryTone(c.name);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className="infl-cat-tile"
                        style={{ "--cat-tone": tone } as React.CSSProperties}
                        data-on={on || undefined}
                        onClick={() => {
                          setCategoryId(c.id);
                          setAddingCategory(false);
                        }}
                      >
                        <span className="infl-cat-dot" aria-hidden="true" />
                        <span className="infl-cat-label">{c.name}</span>
                        {on && <Check />}
                      </button>
                    );
                  })}
                <button
                  type="button"
                  className="infl-cat-tile is-add"
                  data-on={addingCategory || undefined}
                  aria-expanded={addingCategory}
                  onClick={() => setAddingCategory((v) => !v)}
                >
                  <Icon name="plus" size={14} />
                  <span className="infl-cat-label">دسته جدید</span>
                </button>
              </div>
              {addingCategory && (
                <input
                  className="field"
                  value={newCategory}
                  autoFocus
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="نام دسته جدید، مثلاً لوازم دیجیتال"
                  maxLength={100}
                />
              )}
            </div>
          </div>
        )}

        {(selected || creating) && !browsing && (
          <div className="expense-row !p-0">
            <span className="expense-row-label">واحد اندازه‌گیری</span>
            <div className="infl-units" role="radiogroup" aria-label="واحد اندازه‌گیری">
              {QUICK_UNITS.map((u) => {
                const on = !customUnit && unit === u;
                return (
                  <button
                    key={u}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className="infl-unit-pill"
                    data-on={on || undefined}
                    onClick={() => {
                      setUnit(u);
                      setCustomUnit(false);
                    }}
                  >
                    {u}
                  </button>
                );
              })}
              <button
                type="button"
                className="infl-unit-pill is-other"
                data-on={customUnit || !knownUnit || undefined}
                aria-expanded={customUnit}
                onClick={() => {
                  setCustomUnit(true);
                  if (knownUnit) setUnit("");
                }}
              >
                {!customUnit && !knownUnit && unit ? unit : "سایر"}
              </button>
            </div>
            {customUnit && (
              <input
                className="field"
                value={unit}
                autoFocus
                onChange={(e) => setUnit(e.target.value)}
                placeholder="مثلاً شانه، بطری، کارتن"
                maxLength={50}
              />
            )}
          </div>
        )}
      </section>

      {/* ── Price Card: Toman + Live USD Equivalent ── */}
      <section className="card expense-card infl-price-card" aria-labelledby="infl-price-title">
        <header className="expense-head">
          <div className="flex items-center gap-2">
            <span className="infl-card-step" aria-hidden="true">۲</span>
            <h2 id="infl-price-title">قیمت هر {unit || "واحد"}</h2>
          </div>
          <span className="infl-optional-badge">تومان</span>
        </header>

        <AmountInput
          id="infl-price"
          name="unitPricePreview"
          value={priceToman}
          onValueChange={setPriceToman}
          placeholder="۰"
          className="field num infl-price-input"
          unit="toman"
          aria-labelledby="infl-price-title"
        />

        {/* Optional pack-size normalization for packaged goods */}
        {packUnitOptions.length > 0 && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label htmlFor="infl-pack-size" className="expense-sub mb-1 block">
                وزن یا حجم بسته (اختیاری)
              </label>
              <input
                id="infl-pack-size"
                type="number"
                step="any"
                min="0"
                className="field num"
                value={packSize}
                onChange={(e) => setPackSize(e.target.value)}
                placeholder="مثلاً ۵۰۰"
              />
            </div>
            <div>
              <label htmlFor="infl-pack-unit" className="expense-sub mb-1 block">
                واحد بسته
              </label>
              <select
                id="infl-pack-unit"
                className="field"
                value={effectivePackUnit}
                onChange={(e) => setPackUnit(e.target.value)}
              >
                {packUnitOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {packConversion && packConversion.converted && (
          <p className="infl-pack-preview num" dir="rtl">
            قیمت نرمال‌شده هر {packConversion.baseUnit}:{" "}
            <b>{formatMoney(packConversion.normalizedUnitPrice, "IRT")}</b>
          </p>
        )}

        {/* Live Toman -> USD Equivalent Strip (no $ symbol) */}
        <div className="infl-fx-strip">
          <div className="infl-fx-equiv">
            <span className="infl-fx-badge" aria-hidden="true">
              <Icon name="wallet" size={13} />
            </span>
            <span>معادل دلاری</span>
            <b className="num" dir="rtl">
              {hasValidRate ? (
                <>
                  {formatUsdCompact(computedUsdEquiv)}{" "}
                  <small className="text-[11px] font-semibold text-[var(--text-3)]">دلار</small>
                </>
              ) : (
                "نرخ دلار ثبت نشده"
              )}
            </b>
          </div>

          <button
            type="button"
            className="infl-fx-rate-btn"
            onClick={() => setEditingRate((v) => !v)}
            aria-expanded={editingRate}
          >
            <Icon name="edit" size={12} />
            <span className="num">
              {hasValidRate ? `نرخ دلار: ${rateNum.toLocaleString("fa-IR")} تومان` : "تنظیم نرخ دلار"}
            </span>
          </button>
        </div>

        {editingRate && (
          <div className="infl-fx-rate-edit">
            <label htmlFor="infl-fx-rate-input" className="expense-sub">
              نرخ مبنای هر دلار (تومان)
            </label>
            <AmountInput
              id="infl-fx-rate-input"
              name="fxRatePreview"
              value={activeUsdRate}
              onValueChange={setActiveUsdRate}
              placeholder="مثلاً ۸۵۰۰۰"
              className="field num"
              unit="toman"
              aria-label="نرخ مبنای هر دلار به تومان"
            />
          </div>
        )}

        {change !== null && (
          <p className="expense-note" role="status">
            نسبت به آخرین قیمت ({formatJalaliIso(selected!.latestDate ?? today)}): <GrowthBadge value={change} pill />
          </p>
        )}
      </section>

      {/* ── Date & details ── */}
      <section className="card expense-card infl-details-card" aria-labelledby="infl-details-title">
        <header className="expense-head">
          <div className="flex items-center gap-2">
            <span className="infl-card-step" aria-hidden="true">۳</span>
            <h2 id="infl-details-title">تاریخ و جزئیات</h2>
          </div>
          <span className="infl-optional-badge">اختیاری</span>
        </header>

        <div className="infl-details-list">
          <div className="infl-detail-row">
            <span className="infl-detail-label">تاریخ ثبت</span>
            <div className="infl-date-seg" role="group" aria-label="تاریخ ثبت قیمت">
              {(
                [
                  ["today", "امروز", today],
                  ["yesterday", "دیروز", yesterday],
                ] as const
              ).map(([key, label, iso]) => {
                const on = dateChoice === key && !pickingDate;
                return (
                  <button
                    key={key}
                    type="button"
                    data-on={on || undefined}
                    aria-pressed={on}
                    onClick={() => {
                      setRecordedAt(iso);
                      setPickingDate(false);
                    }}
                  >
                    {label}
                  </button>
                );
              })}
              <button
                type="button"
                data-on={dateChoice === "other" || pickingDate || undefined}
                aria-expanded={pickingDate}
                onClick={() => setPickingDate((v) => !v)}
              >
                <Icon name="calendar" size={14} />
                {dateChoice === "other" && recordedAt ? getDualDate(recordedAt).jalali : "تاریخ دیگر"}
              </button>
            </div>
          </div>
          {pickingDate && (
            <div className="infl-detail-picker">
              <DualDateInput name="recordedAtPicker" value={recordedAt} onChange={setRecordedAt} label="تاریخ ثبت قیمت" required showGregorian={false} />
            </div>
          )}
          <div className="infl-detail-row">
            <label htmlFor="infl-merchant" className="infl-detail-label">
              فروشگاه / برند
            </label>
            <input
              id="infl-merchant"
              name="merchant"
              className="infl-detail-input"
              placeholder="مثلاً دیجی‌کالا، تعویض‌روغنی، هایپرمارکت"
              maxLength={200}
            />
          </div>
          <div className="infl-detail-row">
            <label htmlFor="infl-region" className="infl-detail-label">
              منطقه یا شهر
            </label>
            <input id="infl-region" name="region" className="infl-detail-input" placeholder="مثلاً تهران، سعادت‌آباد" maxLength={200} />
          </div>
          <div className="infl-detail-row">
            <label htmlFor="infl-notes" className="infl-detail-label">
              یادداشت
            </label>
            <input
              id="infl-notes"
              name="notes"
              className="infl-detail-input"
              placeholder={isProduceCategory(selectedCatName) ? "کیفیت، فصل (مثلاً نوبرانه، درجه‌یک، گلخانه‌ای)" : (brandHint || "برند، مدل، کیفیت یا گارانتی")}
              maxLength={1000}
            />
          </div>
        </div>
      </section>

      <Result state={state} />

      <div className="sheet-submit">
        <button type="submit" className="btn btn-primary w-full disabled:opacity-40" disabled={pending || !ready}>
          {pending ? "در حال ثبت…" : "ثبت قیمت"}
        </button>
        <p className="expense-sub mt-2 text-center">ثبت قیمت، مشاهده بازار است — نه خرید؛ هیچ سندی در سوابق مالی ایجاد نمی‌شود.</p>
      </div>
    </form>
  );
}

/* ── inline editors (own rows only; the server refuses shared rows) ── */

function ItemEdit({ item }: { item: InflationItemRow }) {
  const [mode, setMode] = useState(false);
  const [state, action, pending] = useActionState(updateInflationItemAction, null);
  if (!mode)
    return (
      <button type="button" className="infl-action-pill" onClick={() => setMode(true)}>
        <Icon name="edit" size={13} />
        ویرایش کالا
      </button>
    );
  return (
    <form action={action} className="infl-inline-edit">
      <input type="hidden" name="id" value={item.id} />
      <input name="name" defaultValue={item.name} className="field" aria-label="نام کالا" />
      <input name="unit" defaultValue={item.unit} className="field" aria-label="واحد" list="inflation-unit-suggestions" />
      <button className="btn btn-primary shrink-0" disabled={pending}>
        ذخیره
      </button>
      <button type="button" className="btn btn-ghost shrink-0" onClick={() => setMode(false)}>
        بستن
      </button>
      {state && <span className="expense-sub basis-full">{state.message}</span>}
    </form>
  );
}

function ItemWeightEdit({ item }: { item: InflationItemRow }) {
  const [mode, setMode] = useState(false);
  const [state, action, pending] = useActionState(updateInflationItemWeightAction, null);
  if (!mode)
    return (
      <button type="button" className="infl-action-pill is-subtle" onClick={() => setMode(true)}>
        {item.householdWeight ? `مصرف ماهانه: ${faCount(Number(item.householdWeight))} ${item.unit}` : "مقدار مصرف ماهانه"}
      </button>
    );
  return (
    <form action={action} className="infl-inline-edit">
      <input type="hidden" name="id" value={item.id} />
      <input
        name="householdWeight"
        type="number"
        step="any"
        min="0"
        defaultValue={item.householdWeight ?? ""}
        className="field num"
        placeholder={`مصرف ماهانه (${item.unit})`}
        aria-label="مقدار مصرف ماهانه در سبد خانوار"
      />
      <button className="btn btn-primary shrink-0" disabled={pending}>
        ذخیره
      </button>
      <button type="button" className="btn btn-ghost shrink-0" onClick={() => setMode(false)}>
        بستن
      </button>
      {state && <span className="expense-sub basis-full">{state.message}</span>}
    </form>
  );
}

function ItemActiveToggle({ item }: { item: InflationItemRow }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const onToggle = async () => {
    setBusy(true);
    setMsg(null);
    const res = await toggleInflationItemActiveAction(item.id, !item.isActive);
    setBusy(false);
    if (!res.ok) setMsg(res.message);
  };
  return (
    <>
      <button
        type="button"
        className="infl-action-pill is-subtle"
        disabled={busy}
        onClick={onToggle}
      >
        {item.isActive ? "غیرفعال کردن" : "فعال کردن"}
      </button>
      {msg && <span className="expense-sub basis-full" style={{ color: "var(--negative)" }}>{msg}</span>}
    </>
  );
}

function PriceEdit({ price }: { price: InflationHistoryPoint }) {
  const [mode, setMode] = useState(false);
  const [state, action, pending] = useActionState(updateInflationPriceAction, null);
  if (!mode)
    return (
      <button type="button" className="infl-action-pill is-subtle" onClick={() => setMode(true)} aria-label="ویرایش این قیمت">
        ویرایش
      </button>
    );
  return (
    <form action={action} className="infl-inline-edit basis-full">
      <input type="hidden" name="id" value={price.id} />
      <AmountInput name="unitPrice" defaultValue={price.unitPrice} className="field" unit="toman" hintClassName="!mt-1 !text-[length:var(--fs-xs)]" />
      <input name="merchant" defaultValue={price.merchantName || ""} className="field" placeholder="فروشگاه" />
      <input name="region" defaultValue={price.region || ""} className="field" placeholder="منطقه/شهر" />
      <button className="btn btn-primary shrink-0" disabled={pending}>
        ذخیره
      </button>
      <button type="button" className="btn btn-ghost shrink-0" onClick={() => setMode(false)}>
        بستن
      </button>
      {state && <span className="expense-sub basis-full">{state.message}</span>}
    </form>
  );
}

/* ── lists ── */

function growthIntensity(g: string | null): "high" | "mid" | "low" | "flat" {
  if (g === null) return "flat";
  const n = Number(g);
  if (!Number.isFinite(n) || n === 0) return "flat";
  if (n >= 25) return "high";
  if (n > 0) return "mid";
  return "low";
}

function ItemRow({
  item,
  comparison,
  history,
  open,
  onToggle,
  onAddPrice,
}: {
  item: InflationItemRow;
  comparison: InflationItemComparison | undefined;
  history: InflationHistoryPoint[];
  open: boolean;
  onToggle: () => void;
  onAddPrice: () => void;
}) {
  const g6 = comparison?.growth["6m"] ?? null;
  const intensity = growthIntensity(g6);
  return (
    <li className={`infl-row ${open ? "is-open" : ""} ${!item.isActive ? "infl-item-inactive" : ""}`} data-intensity={intensity}>
      <button type="button" className="infl-row-head" aria-expanded={open} onClick={onToggle}>
        <InflationItemMark name={item.name} categoryName={item.categoryName} size={36} />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[length:var(--fs-sm)]">{item.name}</b>
          <span className="expense-sub flex flex-wrap items-center gap-1.5">
            <span>{faCount(item.recordCount)} ثبت</span>
            {item.latestDate && <span>· {formatJalaliIso(item.latestDate)}</span>}
            {!item.isActive && <span className="infl-impact-chip">غیرفعال</span>}
            <span className="infl-weight-badge" data-known={Boolean(item.householdWeight) || undefined}>
              {item.householdWeight ? `وزن ${faCount(Number(item.householdWeight))}` : "وزن نامشخص"}
            </span>
            {comparison?.impact6m !== null && comparison?.impact6m !== undefined && (
              <span className="infl-impact-chip num" dir="rtl">
                اثر: {faGrowth(comparison.impact6m)}
              </span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-left">
          <span className="num block text-[length:var(--fs-sm)] font-semibold money-nowrap" dir="rtl">
            {item.latestPrice ? formatMoney(item.latestPrice, "IRT") : "—"}
          </span>
          <span className="expense-sub block">
            هر {item.latestUnit || item.unit}
            {g6 !== null && (
              <>
                {" · "}
                <span className="infl-growth-pill" data-intensity={intensity}>
                  <GrowthBadge value={g6} /> <span>در ۶ ماه</span>
                </span>
              </>
            )}
          </span>
        </span>
        <span className="infl-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div className="infl-row-body">
          <dl className="infl-windows">
            {INFLATION_COMPARISON_WINDOWS.map((w) => (
              <div key={w.key} data-tone={growthTone(comparison?.growth[w.key] ?? null)}>
                <dt>نسبت به {w.label}</dt>
                <dd>
                  <GrowthBadge value={comparison?.growth[w.key] ?? null} pill />
                </dd>
              </div>
            ))}
          </dl>

          <div className="infl-history-head">
            <h3>تاریخچه قیمت</h3>
            <div className="infl-history-actions">
              <ItemWeightEdit item={item} />
              <ItemActiveToggle item={item} />
              <ItemEdit item={item} />
              <button type="button" className="infl-action-pill is-primary" onClick={onAddPrice}>
                <Icon name="plus" size={13} />
                قیمت تازه
              </button>
            </div>
          </div>

          {history.length === 0 ? (
            <p className="expense-empty">برای این کالا هنوز قیمتی ثبت نشده است.</p>
          ) : (
            <ul className="infl-history">
              {history.map((h, i) => {
                const prev = history[i + 1];
                const step =
                  prev && Number(prev.unitPrice) > 0
                    ? (((Number(h.unitPrice) - Number(prev.unitPrice)) / Number(prev.unitPrice)) * 100).toFixed(2)
                    : null;
                const meta = [h.merchantName, h.region, h.notes].filter(Boolean).join(" · ");
                return (
                  <li key={h.id}>
                    <span className="infl-history-dot" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5 text-[length:var(--fs-xs)]">
                        <b className="num money-nowrap" dir="rtl">
                          {formatMoney(h.unitPrice, "IRT")}
                        </b>
                        <span className="infl-unit-tag">هر {h.unit}</span>
                        {step !== null && <GrowthBadge value={step} pill />}
                      </span>
                      <span className="expense-sub block truncate">
                        {formatJalaliIso(h.recordedAt)}
                        {meta ? ` · ${meta}` : ""}
                      </span>
                    </span>
                    <PriceEdit price={h} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function RiserList({ rows, variant }: { rows: InflationItemComparison[]; variant: "hot" | "cool" }) {
  if (rows.length === 0) return <p className="expense-empty">هنوز برای این بازه داده کافی ثبت نشده است.</p>;
  return (
    <ul className="infl-history">
      {rows.map((r, idx) => (
        <li key={r.itemId} className="flex items-center gap-2.5">
          <span className={`infl-rank-badge ${variant === "hot" ? "is-hot" : "is-cool"}`}>{faCount(idx + 1)}</span>
          <InflationItemMark name={r.name} categoryName={r.categoryName} size={34} />
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[length:var(--fs-sm)]">{r.name}</b>
            <span className="expense-sub block truncate">
              {r.categoryName || INFLATION_NO_CATEGORY_LABEL} · هر {r.unit} {r.latestPrice ? formatMoney(r.latestPrice, "IRT") : "—"}
            </span>
          </span>
          <GrowthBadge value={r.growth["6m"]} pill />
        </li>
      ))}
    </ul>
  );
}

export default function InflationTracker({ items, histories, dashboard, categories, today, usdRate = null }: Props) {
  const router = useRouter();
  const [view, setView] = useState<View>("items");
  const tabId = useId();
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const visibleItems = useMemo(() => {
    const q = norm(query);
    return items.filter((item) => (!categoryFilter || item.categoryId === categoryFilter) &&
      (!q || norm(`${item.name} ${item.categoryName || ""} ${item.unit}`).includes(q)));
  }, [items, query, categoryFilter]);
  const [openId, setOpenId] = useState("");
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const toggleCategory = (catKey: string) =>
    setCollapsedCats((prev) => ({ ...prev, [catKey]: !prev[catKey] }));

  const groupedItems = useMemo(() => {
    const map = new Map<string, { key: string; name: string; items: InflationItemRow[] }>();
    for (const item of visibleItems) {
      const catName = item.categoryName || INFLATION_NO_CATEGORY_LABEL;
      const catKey = item.categoryId || catName;
      let group = map.get(catKey);
      if (!group) {
        group = { key: catKey, name: catName, items: [] };
        map.set(catKey, group);
      }
      group.items.push(item);
    }
    return Array.from(map.values()).sort(
      (a, b) => getFoodCategorySortOrder(a.name) - getFoodCategorySortOrder(b.name),
    );
  }, [visibleItems]);
  const [sheet, setSheet] = useState<{ open: boolean; itemId: string }>({ open: false, itemId: "" });

  const comparisons = useMemo(() => new Map(dashboard.items.map((r) => [r.itemId, r])), [dashboard.items]);
  const addPrice = (itemId = "") => setSheet({ open: true, itemId });
  const closeSheet = useCallback(() => setSheet((s) => ({ ...s, open: false })), []);

  const { mom, yoy, cumulative } = dashboard.indices;
  const handleBaseMonthChange = (nextKey: string) => {
    const slug = nextKey.replace(/\//g, "-");
    router.replace(`/inflation?baseMonth=${encodeURIComponent(slug)}`, { scroll: false });
  };

  return (
    <div className="finance-page inflation-page space-y-5">
      <PageHeader
        title="ردیاب تورم شخصی"
        subtitle="این کالاها در ارزش خالص حساب نمی‌شوند."
        action={
          <button type="button" className="btn btn-primary" onClick={() => addPrice()} aria-haspopup="dialog">
            <Icon name="plus" size={16} strokeWidth={2.2} />
            ثبت قیمت جدید
          </button>
        }
      />

      <section className="card ink-stage infl-hero" aria-label="شاخص‌های اصلی تورم شخصی">
        <div className="infl-indices-header">
          <span className="infl-hero-kicker">تورم سبد کالا · {dashboard.currentMonthLabel}</span>
          {dashboard.availableBaseMonths.length > 0 && (
            <label className="infl-base-select-wrap">
              <span>ماه پایه:</span>
              <select
                className="infl-base-select"
                value={dashboard.selectedBaseMonth}
                onChange={(e) => handleBaseMonthChange(e.target.value)}
                aria-label="انتخاب ماه پایه برای تورم تجمعی"
              >
                {dashboard.availableBaseMonths.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="infl-indices-grid">
          {[mom, yoy, cumulative].map((idx) => (
            <article key={idx.key} className="infl-index-card">
              <div className="infl-index-top">
                <span className="infl-index-label">{idx.label}</span>
                <small className="infl-index-period">نسبت به {idx.baseMonthLabel}</small>
              </div>
              <b className="num infl-index-val" dir="rtl" data-tone={growthTone(idx.growthPercent)}>
                {faGrowth(idx.growthPercent)}
              </b>
              <div className="infl-index-meta">
                <span className="infl-hero-badge" data-method={idx.method}>
                  {methodLabel(idx)}
                </span>
                <small className="infl-index-cov">{coverageLabel(idx)}</small>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="expense-seg infl-views" role="tablist" aria-label="بخش‌های ردیاب تورم">
        {VIEWS.map((v) => (
          <button key={v.key} id={`${tabId}-${v.key}`} type="button" role="tab"
            aria-selected={view === v.key} aria-controls={`${tabId}-panel`} tabIndex={view === v.key ? 0 : -1}
            data-on={view === v.key || undefined} onClick={() => setView(v.key)}
            onKeyDown={(event) => {
              const index = VIEWS.findIndex((item) => item.key === v.key);
              const next = event.key === "ArrowLeft" ? (index + 1) % VIEWS.length
                : event.key === "ArrowRight" ? (index + VIEWS.length - 1) % VIEWS.length
                : event.key === "Home" ? 0 : event.key === "End" ? VIEWS.length - 1 : null;
              if (next === null) return;
              event.preventDefault();
              setView(VIEWS[next].key);
              document.getElementById(`${tabId}-${VIEWS[next].key}`)?.focus();
            }}>
            {v.label}
          </button>
        ))}
      </div>

      <div id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${view}`} tabIndex={0}>
      {view === "items" &&
        (items.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="trend-up"
              title="هنوز کالایی ثبت نشده است"
              body="قیمت چند کالای پرمصرف را ثبت کنید و با ثبت‌های بعدی، تورم سبد خودتان را ببینید."
              action={
                <button type="button" className="btn btn-primary" onClick={() => addPrice()}>
                  <Icon name="plus" size={16} strokeWidth={2.2} />
                  ثبت اولین قیمت
                </button>
              }
            />
          </div>
        ) : (
          <section className="space-y-2">
            <div className="infl-category-strip" aria-label="دسته‌های سبد من">
              <button type="button" className="infl-category-chip" aria-pressed={!categoryFilter} onClick={() => setCategoryFilter("")}>همه کالاها <span className="num">{faCount(items.length)}</span></button>
              {categories.map((c) => ({ ...c, count: items.filter((item) => item.categoryId === c.id).length })).filter((c) => c.count > 0).map((c) => <button key={c.id} type="button" className="infl-category-chip" aria-pressed={categoryFilter === c.id} onClick={() => setCategoryFilter(categoryFilter === c.id ? "" : c.id)}>{c.name} <span className="num">{faCount(c.count)}</span></button>)}
            </div>
            <div className="card infl-filter-panel">
              <AdvancedFilter
                search={{ value: query, placeholder: "جستجوی کالا یا دسته…", ariaLabel: "جستجوی کالاهای تورم شخصی", onChange: setQuery }}
                selects={[{ key: "category", label: "دسته", value: categoryFilter, placeholder: "همه دسته‌ها",
                  options: categories.map((category) => ({ value: category.id, label: category.name })), onChange: setCategoryFilter }]}
                isFiltered={!!query || !!categoryFilter} onClear={() => { setQuery(""); setCategoryFilter(""); }} />
              <p className="expense-sub">{faCount(visibleItems.length)} کالا · برای تاریخچه قیمت و ثبت قیمت تازه، روی کالا بزنید.</p>
            </div>
            {visibleItems.length === 0 && <div className="card"><EmptyState icon="search" title="کالایی پیدا نشد" body="عبارت جستجو یا دسته را تغییر دهید." action={<button type="button" className="btn btn-soft" onClick={() => { setQuery(""); setCategoryFilter(""); }}>حذف فیلترها</button>} /></div>}
            <div className="space-y-3" hidden={visibleItems.length === 0}>
              {groupedItems.map((group) => {
                const isOpen = !collapsedCats[group.key] || !!query.trim() || !!categoryFilter;
                return (
                  <section key={group.key} className="infl-cat-section">
                    <button
                      type="button"
                      className="infl-cat-header"
                      aria-expanded={isOpen}
                      onClick={() => toggleCategory(group.key)}
                    >
                      <span>{group.name}</span>
                      <span className="infl-cat-header-meta">
                        <span className="num">{faCount(group.items.length)} کالا</span>
                        <span className={`infl-cat-chev ${isOpen ? "is-open" : ""}`} aria-hidden="true">
                          <Icon name="chevron-down" size={16} />
                        </span>
                      </span>
                    </button>
                    {isOpen && (
                      <ul className="infl-list infl-cat-body">
                        {group.items.map((x) => (
                          <ItemRow
                            key={x.id}
                            item={x}
                            comparison={comparisons.get(x.id)}
                            history={histories[x.id] ?? []}
                            open={openId === x.id}
                            onToggle={() => setOpenId((cur) => (cur === x.id ? "" : x.id))}
                            onAddPrice={() => addPrice(x.id)}
                          />
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          </section>
        ))}

      {view === "analysis" && (
        <div className="space-y-3">
          {cumulative.method === "weighted_basket" && cumulative.baseBasketCost && cumulative.currentBasketCost && (
            <section className="card expense-card">
              <div className="infl-basket-summary">
                <div>
                  <span className="expense-sub block">هزینه سبد ثابت در {cumulative.baseMonthLabel}</span>
                  <b className="num text-[length:var(--fs-sm)]" dir="rtl">
                    {formatMoney(cumulative.baseBasketCost, "IRT")}
                  </b>
                </div>
                <div>
                  <span className="expense-sub block">هزینه همان سبد در {cumulative.currentMonthLabel}</span>
                  <b className="num text-[length:var(--fs-sm)]" dir="rtl">
                    {formatMoney(cumulative.currentBasketCost, "IRT")}
                  </b>
                </div>
                <div>
                  <span className="expense-sub block">تغییر هزینه سبد</span>
                  <GrowthBadge value={cumulative.growthPercent} pill />
                </div>
              </div>
            </section>
          )}
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <section className="card expense-card infl-risers-hot">
              <header className="expense-head">
                <h2>بیشترین افزایش قیمت</h2>
                <span className="infl-riser-tag is-hot">۶ ماه اخیر</span>
              </header>
              <RiserList rows={dashboard.topRisers} variant="hot" />
            </section>
            <section className="card expense-card infl-risers-cool">
              <header className="expense-head">
                <h2>کمترین افزایش قیمت</h2>
                <span className="infl-riser-tag is-cool">۶ ماه اخیر</span>
              </header>
              <RiserList rows={dashboard.leastRisers} variant="cool" />
            </section>
          </div>
        </div>
      )}

      {view === "compare" && (
        <section className="card expense-card infl-comparison">
          <header className="expense-head">
            <div>
              <h2>مقایسه رشد کالاها</h2>
              <p className="expense-sub mt-0.5">قیمت امروز هر کالا در برابر یک ماه، سه ماه، شش ماه و یک سال قبل.</p>
            </div>
            {dashboard.items.length > 0 && (
              <span className="infl-compare-count num">{faCount(dashboard.items.length)} کالا · ۴ بازه</span>
            )}
          </header>
          {dashboard.items.length === 0 ? (
            <p className="expense-empty">هنوز کالایی ثبت نشده است.</p>
          ) : (
            <>
              <div className="infl-compare-mobile">
                {dashboard.items.map((r) => (
                  <article key={r.itemId} className="infl-compare-item">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <InflationItemMark name={r.name} categoryName={r.categoryName} size={36} />
                        <div className="min-w-0">
                          <h3 className="truncate">{r.name}</h3>
                          <p className="expense-sub truncate">{r.categoryName || INFLATION_NO_CATEGORY_LABEL}</p>
                        </div>
                      </div>
                      <div className="shrink-0 text-left">
                        <b className="num block text-[length:var(--fs-xs)] money-nowrap" dir="rtl">
                          {r.latestPrice ? formatMoney(r.latestPrice, "IRT") : "—"}
                        </b>
                        <span className="infl-unit-tag">هر {r.unit}</span>
                      </div>
                    </div>
                    <dl className="infl-windows mt-3">
                      {INFLATION_COMPARISON_WINDOWS.map((w) => (
                        <div key={w.key} data-tone={growthTone(r.growth[w.key])}>
                          <dt>{w.label}</dt>
                          <dd>
                            <GrowthBadge value={r.growth[w.key]} pill />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                ))}
              </div>
              <div className="infl-compare-desktop">
                <table className="infl-compare-table w-full min-w-[640px] text-[length:var(--fs-xs)]">
                  <thead>
                    <tr className="text-right">
                      <th scope="col">کالا</th>
                      <th scope="col">قیمت امروز</th>
                      {INFLATION_COMPARISON_WINDOWS.map((w) => (
                        <th key={w.key} scope="col">
                          {w.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.items.map((r) => (
                      <tr key={r.itemId}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <InflationItemMark name={r.name} categoryName={r.categoryName} size={32} />
                            <div className="min-w-0">
                              <b className="block truncate text-[length:var(--fs-sm)]">{r.name}</b>
                              <small className="muted block truncate">{r.categoryName || INFLATION_NO_CATEGORY_LABEL}</small>
                            </div>
                          </div>
                        </td>
                        <td className="num" dir="rtl">
                          <b className="money-nowrap">{r.latestPrice ? formatMoney(r.latestPrice, "IRT") : "—"}</b>
                          <span className="infl-unit-tag mt-0.5 block w-fit">هر {r.unit}</span>
                        </td>
                        {INFLATION_COMPARISON_WINDOWS.map((w) => (
                          <td key={w.key}>
                            <GrowthBadge value={r.growth[w.key]} pill />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      </div>
      <datalist id="inflation-unit-suggestions">
        {QUICK_UNITS.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>


      <NewPriceSheet
        open={sheet.open}
        onClose={closeSheet}
        items={items}
        categories={categories}
        today={today}
        initialItemId={sheet.itemId}
        usdRate={usdRate}
      />
    </div>
  );
}
