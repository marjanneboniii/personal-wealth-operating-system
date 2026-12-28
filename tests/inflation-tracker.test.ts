/**
 * ردیاب تورم شخصی (`/inflation`) — independent analytical module.
 *
 * LOCKED RULES (asserted here, must never regress):
 *
 *   1. MIGRATION SAFETY — 0012 is purely additive: legacy rows (no user_id,
 *      no region) survive and stay readable; new columns accept values.
 *   2. PER-USER ISOLATION — tenant A never sees tenant B's items/prices;
 *      both see shared (`user_id IS NULL`) legacy/catalog rows.
 *   3. GROWTH MATH — latest observation vs the nearest observation on/before
 *      (now − N days); no interpolation, no invented baselines. Worked
 *      example (the product scenario):
 *        برنج ایرانی — ۲۰۰٬۰۰۰ تومان (۶ ماه پیش) → ۲۸۰٬۰۰۰ تومان (امروز)
 *        ⇒ رشد ۶ ماهه دقیقاً ‎+40.00٪.
 *   4. FORM CONTRACT — a price observation is NOT a purchase: quantity is
 *      always 1, total == unit price, «تاریخ ثبت قیمت» is stored as the
 *      observation date, «منطقه یا شهر» is persisted.
 *   5. ACCOUNTING ISOLATION — the module never imports ledger / portfolio /
 *      valuation / accounting / FIFO / transaction code and never references
 *      their tables; the commodity tables hold no FK into the financial core.
 *   6. UI SEPARATION — `/inflation` renders the five tracker sections and
 *      never the real-asset workspace.
 */
import assert from "node:assert/strict";
import { test, mock } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createElement } from "react";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const src = (p: string) => readFileSync(join(root, p), "utf-8");

/* ── static isolation guards (no DB needed) ─────────────────────────── */

const FORBIDDEN_IMPORTS = [
  "features/ledger",
  "features/portfolio",
  "features/valuation",
  "features/accounts",
  "domain/fifo",
  "domain/accounting",
  "app/actions/registry",
  "features/registry/loadAssetRegistryData",
];

const FORBIDDEN_TABLES = ["journal_entries", "postings", "lot_consumptions", '"lots"', "portfolio_valuations", "portfolio_snapshots"];

for (const file of [
  "src/features/inflation/service.ts",
  "src/features/inflation/constants.ts",
  "src/app/actions/inflation.ts",
  "src/app/inflation/page.tsx",
  "src/components/inflation/InflationTracker.tsx",
]) {
  test(`isolation: ${file} never touches accounting/portfolio/ledger code or tables`, () => {
    const body = src(file);
    for (const needle of [...FORBIDDEN_IMPORTS, ...FORBIDDEN_TABLES]) {
      assert.ok(!body.includes(needle), `${file} must not reference ${needle}`);
    }
  });
}

test("isolation: commodity tables hold no FK into the financial core", () => {
  const body = src("src/features/commodities/schema.ts")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  assert.ok(!body.includes("accounts"), "no FK to accounts");
  assert.ok(!body.includes("journal"), "no FK to journal_entries");
  assert.ok(!body.includes("postings"), "no FK to postings");
  assert.ok(!body.includes("lots"), "no FK to lots");
  assert.ok(!body.includes("assets"), "no FK to assets");
  // …but they do carry tenancy + region now.
  assert.ok(body.includes("user_id"), "tenancy column present");
  assert.ok(body.includes("region"), "region column present");
});

/* ── functional tests (isolated in-memory database) ─────────────────── */

let db: any;
let schema: any;
let createSchemaIfNotExists: any;
let ensureInflationModuleReady: any;
let listInflationItems: any;
let recordInflationPrice: any;
let getInflationHistory: any;
let getInflationDashboard: any;
let createSession: any;

async function loadModules() {
  ({ db } = await import("../src/db"));
  schema = await import("../src/db/schema");
  ({ createSchemaIfNotExists } = await import("../src/db/init-schema"));
  ({
    ensureInflationModuleReady,
    listInflationItems,
    recordInflationPrice,
    getInflationHistory,
    getInflationDashboard,
  } = await import("../src/features/inflation/service"));
  ({ createSession } = await import("../src/lib/auth"));
}
const modulesReady = loadModules();

async function reset() {
  await modulesReady;
  await createSchemaIfNotExists();
  await db.delete(schema.commodityPriceRecords);
  await db.delete(schema.commodityItems);
  await db.delete(schema.commodityCategories);
  await db.delete(schema.sessions);
  await db.delete(schema.userSetupState);
  await db.delete(schema.users);
}

async function seedUser(name: string, username: string) {
  const [user] = await db.insert(schema.users).values({ name, username, role: "user" }).returning();
  // Initial setup is mandatory before app pages render.
  await db.insert(schema.userSetupState).values({ userId: user.id, completed: true, currentStep: 7 });
  return user as { id: string };
}

const daysAgoIso = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

test("migration safety: legacy rows survive and stay readable; new columns work", async () => {
  await reset();
  // Legacy-style row: no user_id, no region (as written before 0012).
  const [cat] = await db.insert(schema.commodityCategories).values({ name: "لبنیات" }).returning();
  const [item] = await db
    .insert(schema.commodityItems)
    .values({ name: "شیر", categoryId: cat.id, defaultUnit: "لیتر" })
    .returning();
  await db.insert(schema.commodityPriceRecords).values({
    commodityId: item.id,
    unitPrice: "50000",
    unit: "لیتر",
    quantity: "2",
    totalAmount: "100000",
    purchasedAt: new Date("2025-01-01"),
  });

  const items = await listInflationItems(undefined);
  assert.equal(items.length, 1);
  assert.equal(items[0].name, "شیر");
  assert.equal(Number(items[0].latestPrice), 50000);

  // New columns accept values on the same tables.
  const user = await seedUser("کاربر", "user-legacy");
  const created = await recordInflationPrice(
    { itemName: "پنیر", unit: "کیلوگرم", unitPrice: "300000", region: "تهران", merchantName: "فروشگاه" },
    user.id,
  );
  const history = await getInflationHistory(created.commodityId, user.id);
  assert.equal(history[0].region, "تهران");
});

test("tenancy: tenants are isolated; shared rows stay visible to everyone", async () => {
  await reset();
  const seed = await import("../src/features/commodities/service");
  const a = await seedUser("الف", "user-a");
  const b = await seedUser("ب", "user-b");

  await recordInflationPrice({ itemName: "برنج ایرانی", unit: "کیلوگرم", unitPrice: "200000" }, a.id);

  const seenByA = await listInflationItems(a.id);
  const seenByB = await listInflationItems(b.id);
  assert.ok(seenByA.some((x: any) => x.name === "برنج ایرانی"), "owner sees own item");
  assert.ok(!seenByB.some((x: any) => x.name === "برنج ایرانی"), "other tenant must not see it");

  // Same label may exist once per tenant (no cross-tenant unique clash).
  await recordInflationPrice({ itemName: "برنج ایرانی", unit: "کیلوگرم", unitPrice: "210000" }, b.id);
  const seenByB2 = await listInflationItems(b.id);
  assert.ok(seenByB2.some((x: any) => x.name === "برنج ایرانی"), "second tenant owns the same label");

  // Shared (legacy NULL) rows are visible to every tenant.
  await db.insert(schema.commodityItems).values({ name: "روغن", defaultUnit: "لیتر" });
  assert.ok((await listInflationItems(a.id)).some((x: any) => x.name === "روغن"));
  assert.ok((await listInflationItems(b.id)).some((x: any) => x.name === "روغن"));

  // Suggested catalog seeds idempotently as shared rows.
  await ensureInflationModuleReady();
  await ensureInflationModuleReady();
  const cats = await seed.commodityAnalyticsService.listCategories(a.id);
  for (const name of ["مواد غذایی", "پروتئین", "لبنیات", "حبوبات", "نان و غلات", "روغن", "شوینده و بهداشتی", "سایر"]) {
    assert.ok(cats.some((c: any) => c.name === name), `catalog contains ${name}`);
  }
});

test("growth math: 200,000 → 280,000 over six months is exactly +40.00%", async () => {
  await reset();
  const user = await seedUser("کاربر", "user-growth");

  const first = await recordInflationPrice(
    { itemName: "برنج ایرانی", unit: "کیلوگرم", unitPrice: "200000", recordedAt: daysAgoIso(185) },
    user.id,
  );
  await recordInflationPrice(
    { commodityId: first.commodityId, unit: "کیلوگرم", unitPrice: "280000", recordedAt: new Date().toISOString() },
    user.id,
  );

  // A second item observed only today: every window baseline must stay null.
  await recordInflationPrice(
    { itemName: "گوشت", unit: "کیلوگرم", unitPrice: "800000", recordedAt: new Date().toISOString() },
    user.id,
  );

  const dashboard = await getInflationDashboard(user.id);
  assert.equal(dashboard.totalItems, 2);
  assert.equal(dashboard.headline.key, "6m");
  // When no consumption weight is set, basket headline must stay null (never silent equal-weight averaging).
  assert.equal(dashboard.headline.weightingMode, "unknown");
  assert.equal(dashboard.headline.growthPercent, null);
  assert.equal(dashboard.topRisers[0].name, "برنج ایرانی");
  assert.equal(dashboard.topRisers[0].growth["6m"], "40.00");
  const byName = Object.fromEntries(dashboard.items.map((x: any) => [x.name, x]));
  // The old observation doubles as the baseline of every window it covers.
  assert.equal(byName["برنج ایرانی"].growth["1m"], "40.00");
  assert.equal(byName["برنج ایرانی"].growth["3m"], "40.00");
  assert.equal(byName["برنج ایرانی"].growth["6m"], "40.00");
  // 185 days of history cannot cover the 12-month window — null, never invented.
  assert.equal(byName["برنج ایرانی"].growth["12m"], null);
  // گوشت has no observation on/before any cutoff — null, never invented.
  for (const key of ["1m", "3m", "6m", "12m"]) {
    assert.equal(byName["گوشت"].growth[key], null);
  }
});

test("form contract: observation defaults (qty 1, total = unit price, recordedAt, region)", async () => {
  await reset();
  const user = await seedUser("کاربر", "user-contract");
  const at = daysAgoIso(10);
  const { commodityId } = await recordInflationPrice(
    {
      itemName: "تخم مرغ",
      unit: "عدد",
      unitPrice: "5000",
      recordedAt: at,
      merchantName: "بازار",
      region: "اصفهان",
      notes: "شانه‌ای",
    },
    user.id,
  );
  const [row] = await db
    .select()
    .from(schema.commodityPriceRecords)
    .where((await import("drizzle-orm")).eq(schema.commodityPriceRecords.commodityId, commodityId));
  assert.equal(Number(row.quantity), 1);
  assert.equal(Number(row.totalAmount), 5000);
  assert.equal(row.region, "اصفهان");
  assert.equal(row.merchantName, "بازار");
  assert.ok(Math.abs(new Date(row.purchasedAt).getTime() - new Date(at).getTime()) < 1000);
});

/* ── page render (real server component, isolated DB, real session) ──── */

let sessionToken: string | null = null;
mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      get: (name: string) => (name === "pwos_session" && sessionToken ? { value: sessionToken } : undefined),
      set: () => {},
      delete: () => {},
    }),
    headers: async () => new Headers(),
  },
});
mock.module("next/cache", { namedExports: { revalidatePath: () => {} } });
mock.module("next/navigation", {
  namedExports: {
    redirect: (url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    },
    useRouter: () => ({ replace: () => {}, push: () => {}, refresh: () => {} }),
  },
});

let InflationPage: any;
let renderToReadableStream: any;

async function loadPageModules() {
  await modulesReady;
  ({ default: InflationPage } = await import("../src/app/inflation/page"));
  ({ renderToReadableStream } = await import("react-dom/server"));
}
const pageReady = loadPageModules();

test("«ردیاب تورم شخصی» renders its five sections and never the real-asset workspace", async () => {
  await pageReady;
  await reset();
  const user = await seedUser("کاربر تورم", "inflation-owner");
  sessionToken = (await createSession(user.id)).token;
  await recordInflationPrice(
    { itemName: "برنج ایرانی", unit: "کیلوگرم", unitPrice: "200000", recordedAt: daysAgoIso(185) },
    user.id,
  );
  await recordInflationPrice({ itemName: "گوشت", unit: "کیلوگرم", unitPrice: "800000" }, user.id);

  const errors: unknown[] = [];
  const stream = await renderToReadableStream(createElement(InflationPage, {}), {
    onError(error: unknown) {
      errors.push(error);
    },
  });
  const html = await new Response(stream).text();
  assert.deepEqual(
    errors.map((e) => (e as Error)?.message ?? String(e)),
    [],
    "the inflation page must render without server errors",
  );
  for (const label of [
    "ردیاب تورم شخصی",
    "کالاهای من",
    "ثبت قیمت جدید",
    "تاریخچه قیمت",
    "تحلیل تورم",
    "مقایسه رشد کالاها",
    "تورم سبد کالا",
    "برنج ایرانی",
  ]) {
    assert.ok(html.includes(label), `page must contain «${label}»`);
  }
  assert.ok(html.includes('aria-label="جستجوی کالاهای تورم شخصی"'), "tracked items can be searched");
  assert.ok(html.includes('role="tabpanel"'), "view tabs have an associated content panel");
  const selectedTab = html.match(/id="([^"]+)"[^>]*role="tab"[^>]*aria-selected="true"[^>]*aria-controls="([^"]+)"/);
  assert.ok(selectedTab, "selected tab references its panel");
  assert.ok(html.includes(`id="${selectedTab[2]}" role="tabpanel" aria-labelledby="${selectedTab[1]}"`), "tab and panel IDs agree");
  assert.ok(!html.includes("املاک من"), "the real-asset workspace must not render here");
  assert.ok(!html.includes("تعداد / وزن"), "warehouse-style quantity must be gone from the form");
  assert.ok(!html.includes("تاریخ خرید"), "purchase-date semantics must be gone from the form");
});


test("food bank catalog: exact 8 categories, 114 items, exact order, independent rice varieties, and pack-size normalization", async () => {
  const {
    FOOD_BANK_CATEGORIES,
    FOOD_BANK_ITEMS,
    getCanonicalFoodName,
    normalizeFoodName,
    normalizePriceToBaseUnit,
  } = await import("../src/features/inflation/foodCatalog");

  assert.equal(FOOD_BANK_CATEGORIES.length, 8);
  assert.deepEqual(
    FOOD_BANK_CATEGORIES.map((c) => c.items.length),
    [22, 20, 12, 10, 18, 10, 8, 14],
  );
  assert.equal(FOOD_BANK_ITEMS.length, 114);

  // Duplicate normalization: عنبر بو == عنبربو, independent from برنج ایرانی / برنج خارجی
  assert.equal(normalizeFoodName("عنبر بو"), normalizeFoodName("عنبربو"));
  assert.equal(getCanonicalFoodName("برنج عنبر بو"), "برنج عنبربو");
  assert.notEqual(normalizeFoodName("برنج عنبربو"), normalizeFoodName("برنج ایرانی درجه یک"));
  assert.notEqual(normalizeFoodName("برنج پاکستانی"), normalizeFoodName("برنج خارجی"));

  // Pack-size normalization: 500g at 100,000 => 200,000 per kg
  const kgNorm = normalizePriceToBaseUnit({
    rawPrice: "100000",
    packSize: "500",
    packUnit: "گرم",
    baseUnit: "کیلوگرم",
  });
  assert.equal(kgNorm.baseUnit, "کیلوگرم");
  assert.equal(kgNorm.normalizedUnitPrice, "200000");

  // Egg tray normalization: 1 شانه (30 eggs) at 150,000 => 5,000 per egg
  const eggNorm = normalizePriceToBaseUnit({
    rawPrice: "150000",
    packSize: "1",
    packUnit: "شانه",
    baseUnit: "عدد",
  });
  assert.equal(eggNorm.baseUnit, "عدد");
  assert.equal(eggNorm.normalizedUnitPrice, "5000");
});

test("weighted basket inflation & active/inactive toggle preserving history", async () => {
  await reset();
  const { toggleInflationItemActive, updateInflationItemWeight } = await import("../src/features/inflation/service");
  const user = await seedUser("کاربر وزن", "user-weighted");

  // Item A: +40% with weight 2
  const a = await recordInflationPrice(
    { itemName: "برنج طارم", unit: "کیلوگرم", unitPrice: "200000", recordedAt: daysAgoIso(185) },
    user.id,
  );
  await recordInflationPrice(
    { commodityId: a.commodityId, unit: "کیلوگرم", unitPrice: "280000", recordedAt: new Date().toISOString() },
    user.id,
  );
  await updateInflationItemWeight(a.commodityId, "2", user.id);

  // Item B: +10% with weight 1
  const b = await recordInflationPrice(
    { itemName: "عدس", unit: "کیلوگرم", unitPrice: "100000", recordedAt: daysAgoIso(185) },
    user.id,
  );
  await recordInflationPrice(
    { commodityId: b.commodityId, unit: "کیلوگرم", unitPrice: "110000", recordedAt: new Date().toISOString() },
    user.id,
  );
  await updateInflationItemWeight(b.commodityId, "1", user.id);

  // Weighted average = (2*40 + 1*10) / 3 = 30.00% (NOT simple average 25.00%)
  const dashWeighted = await getInflationDashboard(user.id);
  assert.equal(dashWeighted.headline.weightingMode, "weighted");
  assert.equal(dashWeighted.headline.growthPercent, "30.00");

  // Disabling item B excludes it from basket inflation while keeping all price history intact
  await toggleInflationItemActive(b.commodityId, false, user.id);
  const historyB = await getInflationHistory(b.commodityId, user.id);
  assert.equal(historyB.length, 2, "disabling an item must never delete its price history");
  const dashAfterDisable = await getInflationDashboard(user.id);
  assert.equal(dashAfterDisable.headline.growthPercent, "40.00");
});

test("jalali indices: MoM, YoY, cumulative, fixed-basket Laspeyres cost ratio, missing data & immutability", async () => {
  await reset();
  const { jalaliToIso } = await import("../src/lib/format");
  const { updateInflationItemWeight } = await import("../src/features/inflation/service");
  const user = await seedUser("کاربر شمسی", "user-jalali-indices");

  // Anchor: 15 Azar 1405 (current Jalali month = 1405/09)
  const refIso = jalaliToIso(1405, 9, 15);
  const d1404_09 = `${jalaliToIso(1404, 9, 10)}T12:00:00Z`; // YoY base: 1404/09
  const d1405_01 = `${jalaliToIso(1405, 1, 10)}T12:00:00Z`; // Cumulative base: 1405/01
  const d1405_08 = `${jalaliToIso(1405, 8, 20)}T12:00:00Z`; // MoM base: 1405/08
  const d1405_09 = `${jalaliToIso(1405, 9, 10)}T12:00:00Z`; // Current: 1405/09

  // Item A: Rice (qty 10 kg/month)
  const rice = await recordInflationPrice(
    { itemName: "برنج هاشمی", unit: "کیلوگرم", unitPrice: "100000", recordedAt: d1404_09 },
    user.id,
  );
  await recordInflationPrice({ commodityId: rice.commodityId, unit: "کیلوگرم", unitPrice: "120000", recordedAt: d1405_01 }, user.id);
  await recordInflationPrice({ commodityId: rice.commodityId, unit: "کیلوگرم", unitPrice: "150000", recordedAt: d1405_08 }, user.id);
  await recordInflationPrice({ commodityId: rice.commodityId, unit: "کیلوگرم", unitPrice: "180000", recordedAt: d1405_09 }, user.id);

  // Item B: Lentils (qty 2 kg/month) — missing 1404/09 (excluded from YoY!)
  const lentil = await recordInflationPrice(
    { itemName: "عدس", unit: "کیلوگرم", unitPrice: "50000", recordedAt: d1405_01 },
    user.id,
  );
  await recordInflationPrice({ commodityId: lentil.commodityId, unit: "کیلوگرم", unitPrice: "50000", recordedAt: d1405_08 }, user.id);
  await recordInflationPrice({ commodityId: lentil.commodityId, unit: "کیلوگرم", unitPrice: "50000", recordedAt: d1405_09 }, user.id);

  // Item C: Only in 1405/09 — missing all bases (excluded from every index, reduces coverage)
  await recordInflationPrice({ itemName: "زعفران", unit: "گرم", unitPrice: "90000", recordedAt: d1405_09 }, user.id);

  // 1. WITHOUT consumption weights -> simple_average (distinct from weighted_basket!)
  const dashUnweighted = await getInflationDashboard(user.id, { referenceIso: refIso, baseMonth: "1405/01" });
  assert.equal(dashUnweighted.indices.mom.method, "simple_average");
  // Rice MoM: +20%, Lentil MoM: 0% => simple avg = +10.00%
  assert.equal(dashUnweighted.indices.mom.growthPercent, "10.00");
  assert.equal(dashUnweighted.indices.mom.coveredItems, 2);
  assert.equal(dashUnweighted.indices.mom.totalActiveItems, 3);
  assert.equal(dashUnweighted.indices.mom.coveragePercent, "66.7");

  // YoY: only Rice has 1404/09 (100k -> 180k = +80.00%), coverage 1/3 = 33.3%
  assert.equal(dashUnweighted.indices.yoy.growthPercent, "80.00");
  assert.equal(dashUnweighted.indices.yoy.coveredItems, 1);
  assert.equal(dashUnweighted.indices.yoy.coveragePercent, "33.3");

  // 2. WITH monthly consumption weights -> Laspeyres fixed-quantity basket cost ratio!
  await updateInflationItemWeight(rice.commodityId, "10", user.id);
  await updateInflationItemWeight(lentil.commodityId, "2", user.id);

  const dashWeighted = await getInflationDashboard(user.id, { referenceIso: refIso, baseMonth: "1405/01" });
  assert.equal(dashWeighted.indices.mom.method, "weighted_basket");
  // MoM base basket: 10*150,000 + 2*50,000 = 1,600,000
  // MoM curr basket: 10*180,000 + 2*50,000 = 1,900,000
  // Cost ratio growth = (1,900,000 - 1,600,000) / 1,600,000 * 100 = 18.75% (NOT 10.00% simple avg!)
  assert.equal(dashWeighted.indices.mom.baseBasketCost, "1600000");
  assert.equal(dashWeighted.indices.mom.currentBasketCost, "1900000");
  assert.equal(dashWeighted.indices.mom.growthPercent, "18.75");

  // Cumulative vs 1405/01: base = 10*120k + 2*50k = 1,300,000; curr = 1,900,000
  assert.equal(dashWeighted.indices.cumulative.baseMonth, "1405/01");
  assert.equal(dashWeighted.indices.cumulative.baseBasketCost, "1300000");
  assert.equal(dashWeighted.indices.cumulative.currentBasketCost, "1900000");
  assert.equal(dashWeighted.indices.cumulative.growthPercent, "46.15");

  // Changing baseMonth never mutates historical price records
  const dashBase08 = await getInflationDashboard(user.id, { referenceIso: refIso, baseMonth: "1405/08" });
  assert.equal(dashBase08.indices.cumulative.growthPercent, "18.75");
  const riceHistoryAfter = await getInflationHistory(rice.commodityId, user.id);
  assert.equal(riceHistoryAfter.length, 4, "changing base month must never delete historical prices");

  // Insufficient data when baseMonth has no observations
  const dashMissing = await getInflationDashboard(user.id, { referenceIso: refIso, baseMonth: "1403/01" });
  assert.equal(dashMissing.indices.cumulative.method, "insufficient_data");
  assert.equal(dashMissing.indices.cumulative.growthPercent, null);
  assert.equal(dashMissing.indices.cumulative.coveredItems, 0);
});

test("catalog isolation: ensureInflationModuleReady never populates «کالاهای من», and user selection owns the item", async () => {
  await reset();
  await ensureInflationModuleReady();
  await ensureInflationModuleReady();

  const a = await seedUser("کاربر الف", "catalog-iso-a");
  const b = await seedUser("کاربر ب", "catalog-iso-b");

  // Neither user sees any pre-seeded food bank items in «کالاهای من»
  assert.deepEqual(await listInflationItems(a.id), []);
  assert.deepEqual(await listInflationItems(b.id), []);
  const dashEmpty = await getInflationDashboard(a.id);
  assert.equal(dashEmpty.totalItems, 0);
  assert.equal(dashEmpty.activeItems, 0);

  // Even if an older DB already contains an unrecorded shared food-bank seed row, hide it
  await db.insert(schema.commodityItems).values({
    userId: null,
    name: "برنج عنبربو",
    defaultUnit: "کیلوگرم",
    sortOrder: 505,
    isActive: true,
  });
  assert.deepEqual(await listInflationItems(a.id), []);
  assert.equal((await getInflationDashboard(a.id)).totalItems, 0);

  // User A explicitly records a price from catalog -> creates user-owned row ONLY for A
  const created = await recordInflationPrice(
    { itemName: "برنج عنبربو", unit: "کیلوگرم", unitPrice: "180000" },
    a.id,
  );
  const itemsA = await listInflationItems(a.id);
  const itemsB = await listInflationItems(b.id);
  assert.equal(itemsA.length, 1);
  assert.equal(itemsA[0].name, "برنج عنبربو");
  assert.equal(itemsA[0].id, created.commodityId);
  assert.deepEqual(itemsB, []);
});

test("item marks: every catalog item (114 food + non-food presets) has a unique, non-generic, accurate logo", async () => {
  const { FOOD_BANK_ITEMS } = await import("../src/features/inflation/foodCatalog");
  const { INFLATION_CATALOG_PRESETS, detectInflationEmblem } = await import(
    "../src/components/inflation/InflationItemMark"
  );

  const seenFood = new Set<string>();
  for (const item of FOOD_BANK_ITEMS) {
    const key = detectInflationEmblem(item.name, item.categoryName);
    assert.notEqual(key, "generic", `food item «${item.name}» must not use generic logo`);
    assert.ok(!seenFood.has(key), `duplicate logo key «${key}» on food item «${item.name}»`);
    seenFood.add(key);
  }
  assert.equal(seenFood.size, 114);

  const seenPresets = new Set<string>();
  for (const preset of INFLATION_CATALOG_PRESETS) {
    assert.notEqual(preset.emblem, "generic", `preset «${preset.name}» must not use generic logo`);
    assert.ok(!seenPresets.has(preset.emblem), `duplicate logo key «${preset.emblem}» on preset «${preset.name}»`);
    seenPresets.add(preset.emblem);
  }

  // Spot-check critical accuracy pairs
  assert.notEqual(detectInflationEmblem("سیر", "سبزیجات و صیفی‌جات"), detectInflationEmblem("سیب", "میوه‌ها"));
  assert.notEqual(detectInflationEmblem("پیاز", "سبزیجات و صیفی‌جات"), detectInflationEmblem("گوجه‌فرنگی", "سبزیجات و صیفی‌جات"));
  assert.notEqual(detectInflationEmblem("روغن موتور", "سوخت و نگهداری خودرو"), detectInflationEmblem("روغن مایع", "روغن، قند، شکر و سایر مواد غذایی"));
  assert.notEqual(detectInflationEmblem("برنج عنبربو", "برنج، غلات و نان"), detectInflationEmblem("برنج پاکستانی", "برنج، غلات و نان"));
  assert.notEqual(detectInflationEmblem("مرغ کامل", "گوشت و محصولات پروتئینی"), detectInflationEmblem("ران مرغ", "گوشت و محصولات پروتئینی"));
  assert.notEqual(detectInflationEmblem("ران مرغ", "گوشت و محصولات پروتئینی"), detectInflationEmblem("سینه مرغ", "گوشت و محصولات پروتئینی"));
});
