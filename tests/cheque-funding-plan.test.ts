/**
 * Cheque Stablecoin Funding Plan & Hybrid Down-Payment + Multi-Cheque Tests.
 *
 * Verifies against the real in-memory PostgreSQL (PGlite) schema:
 *  1. Saving a USDT/USDC funding plan for an issued cheque computes plannedSellQty
 *     accurately and updates fundingStatus to "planned".
 *  2. Linking real posted journal entries (sell/fx -> "sold", transfer -> "transferred")
 *     provides full traceability in listCheques() and rejects mismatched entry types.
 *  3. Multi-tenant isolation: another user cannot edit or link entries to a cheque.
 *  4. Hybrid purchase (down payment + 3 Sayad cheques) creates 3 independent cheques
 *     and 3 linked installments without double-counting in pendingChequesForForecast().
 */
import assert from "node:assert/strict";
import { test, mock } from "node:test";

const cookieJar: { value: string | null } = { value: null };
mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      get: (name: string) =>
        name === "pwos_session" && cookieJar.value ? { value: cookieJar.value } : undefined,
      set: () => {},
      delete: () => {},
    }),
    headers: async () => new Headers(),
  },
});
mock.module("next/cache", { namedExports: { revalidatePath: () => {} } });

let db: any, createSchemaIfNotExists: any, schema: any, createSession: any;
let eq: any;
let chequeSvc: typeof import("../src/features/cheques/service");
let purchaseSvc: typeof import("../src/features/budgets/purchaseCaseService");
let seedIfEmpty: any;

async function loadModules() {
  ({ eq } = await import("drizzle-orm"));
  ({ db } = await import("../src/db"));
  ({ createSchemaIfNotExists } = await import("../src/db/init-schema"));
  ({ seedIfEmpty } = await import("../src/db/seed"));
  schema = await import("../src/db/schema");
  ({ createSession } = await import("../src/lib/auth"));
  chequeSvc = await import("../src/features/cheques/service");
  purchaseSvc = await import("../src/features/budgets/purchaseCaseService");
  await createSchemaIfNotExists();
  await seedIfEmpty();
}

async function createTestUserWithBank(name: string, balanceToman = "100000000") {
  const [user] = await db.insert(schema.users).values({ name } as any).returning();
  await db.insert(schema.userFxSettings).values({ userId: user.id, currentRate: "100000" } as any);

  let [irtAsset] = await db
    .select()
    .from(schema.assets)
    .where(eq(schema.assets.symbol, "IRT"))
    .limit(1);
  if (!irtAsset) {
    let [cashClass] = await db
      .select()
      .from(schema.assetClasses)
      .where(eq(schema.assetClasses.code, "cash"))
      .limit(1);
    if (!cashClass) {
      [cashClass] = await db
        .insert(schema.assetClasses)
        .values({ code: "cash", name: "نقد و بانک" } as any)
        .returning();
    }
    [irtAsset] = await db
      .insert(schema.assets)
      .values({
        symbol: "IRT",
        name: "تومان",
        classId: cashClass.id,
        decimals: 0,
      } as any)
      .returning();
  }
  assert.ok(irtAsset, "IRT asset must exist");

  const [bankWallet] = await db
    .insert(schema.wallets)
    .values({ userId: user.id, name: "بانک سامان", kind: "bank" } as any)
    .returning();

  const [bankAccount] = await db
    .insert(schema.accounts)
    .values({
      userId: user.id,
      code: `1100-${Math.random().toString(36).slice(2, 6)}`,
      name: "حساب دسته‌چک سامان",
      bankName: "بانک سامان",
      type: "asset",
      assetId: irtAsset.id,
      walletId: bankWallet.id,
    } as any)
    .returning();

  const [eqAccount] = await db
    .insert(schema.accounts)
    .values({
      userId: user.id,
      code: `3000-${Math.random().toString(36).slice(2, 6)}`,
      name: "سرمایه اولیه",
      type: "equity",
      assetId: irtAsset.id,
    } as any)
    .returning();

  // Seed opening balance so down payment does not overdraft
  const [openingEntry] = await db
    .insert(schema.journalEntries)
    .values({
      userId: user.id,
      entryDate: "2026-12-01",
      type: "opening",
      description: "موجودی اولیه",
      status: "posted",
    } as any)
    .returning();

  const baseVal = String(Number(balanceToman) / 100000);
  await db.insert(schema.postings).values([
    {
      entryId: openingEntry.id,
      accountId: bankAccount.id,
      assetId: irtAsset.id,
      quantity: balanceToman,
      baseValue: baseVal,
    },
    {
      entryId: openingEntry.id,
      accountId: eqAccount.id,
      assetId: irtAsset.id,
      quantity: `-${balanceToman}`,
      baseValue: `-${baseVal}`,
    },
  ] as any);

  return { user, bankAccount, irtAsset };
}

test("Cheque Funding Plan — saves USDT/USDC plan, links sale & transfer entries, enforces isolation", async () => {
  await loadModules();
  const { user: u1, bankAccount } = await createTestUserWithBank("Chq-Ali");
  const { user: u2 } = await createTestUserWithBank("Chq-Sara");
  cookieJar.value = (await createSession(u1.id)).cookieValue;

  const chequeId = await chequeSvc.createCheque(u1.id, {
    direction: "issued",
    counterparty: "فروشگاه تجهیزات",
    amountToman: "20000000",
    dueDate: "2027-01-15",
    accountId: bankAccount.id,
    sayadId: "1234567890123456",
  });

  // 1. Save USDT funding plan (20,000,000 Toman at 100,000 Toman/USDT = 200.00 USDT)
  const saved = await chequeSvc.saveChequeFundingPlan(u1.id, chequeId, {
    assetSymbol: "USDT",
    targetToman: "20000000",
    rateIrtPerUsd: "100000",
    destBankAccountId: bankAccount.id,
    note: "فروش ۳ روز قبل از سررسید",
  });
  assert.equal(saved.fundingStatus, "planned");
  assert.equal(saved.fundingPlan.assetSymbol, "USDT");
  assert.equal(saved.fundingPlan.plannedSellQty, "200.00");

  // 2. Multi-tenant isolation: u2 cannot edit u1's cheque funding plan
  await assert.rejects(
    () =>
      chequeSvc.saveChequeFundingPlan(u2.id, chequeId, {
        assetSymbol: "USDC",
        targetToman: "20000000",
        rateIrtPerUsd: "100000",
      }),
    /چک پیدا نشد/,
  );

  // 3. Create real posted sell & transfer entries and link them
  const [saleEntry] = await db
    .insert(schema.journalEntries)
    .values({
      userId: u1.id,
      entryDate: "2027-01-12",
      type: "sell",
      description: "فروش ۲۰۰ تتر در صرافی",
      status: "posted",
    } as any)
    .returning();

  const [transferEntry] = await db
    .insert(schema.journalEntries)
    .values({
      userId: u1.id,
      entryDate: "2027-01-13",
      type: "transfer",
      description: "انتقال ۲۰ میلیون به بانک سامان",
      status: "posted",
    } as any)
    .returning();

  const [expenseEntry] = await db
    .insert(schema.journalEntries)
    .values({
      userId: u1.id,
      entryDate: "2027-01-13",
      type: "expense",
      description: "خرید روزمره",
      status: "posted",
    } as any)
    .returning();

  // Reject wrong entry type
  await assert.rejects(
    () => chequeSvc.linkChequeFundingEntry(u1.id, chequeId, "sale", expenseEntry.id),
    /فروش یا تبدیل ارز/,
  );
  await assert.rejects(
    () => chequeSvc.linkChequeFundingEntry(u1.id, chequeId, "transfer", saleEntry.id),
    /تراکنش انتقال/,
  );

  // Link sale -> status advances to "sold"
  const afterSale = await chequeSvc.linkChequeFundingEntry(u1.id, chequeId, "sale", saleEntry.id);
  assert.equal(afterSale.fundingStatus, "sold");

  // Link transfer -> status advances to "transferred"
  const afterTransfer = await chequeSvc.linkChequeFundingEntry(
    u1.id,
    chequeId,
    "transfer",
    transferEntry.id,
  );
  assert.equal(afterTransfer.fundingStatus, "transferred");

  // Verify full traceability in listCheques()
  const rows = await chequeSvc.listCheques(u1.id);
  const found = rows.find((r) => r.id === chequeId);
  assert.ok(found, "cheque must appear in listCheques");
  assert.equal(found!.fundingStatus, "transferred");
  assert.equal(found!.fundingPlan?.plannedSellQty, "200.00");
  assert.equal(found!.saleEntryId, saleEntry.id);
  assert.equal(found!.saleEntryDescription, "فروش ۲۰۰ تتر در صرافی");
  assert.equal(found!.transferEntryId, transferEntry.id);
  assert.equal(found!.transferEntryDescription, "انتقال ۲۰ میلیون به بانک سامان");
});

test("Hybrid Down-Payment + 3 Sayad Cheques — registers 3 independent obligations without forecast double-count", async () => {
  await loadModules();
  const { user, bankAccount } = await createTestUserWithBank("Hybrid-Reza", "50000000");
  cookieJar.value = (await createSession(user.id)).cookieValue;

  // 90M total: 30M cash down payment + three 20M Sayad cheques
  await purchaseSvc.recordUnifiedPurchase(user.id, {
    title: "خرید لپ‌تاپ کاری",
    merchantName: "فروشگاه دیجیتال",
    estimatedToman: "90000000",
    actualPurchaseToman: "90000000",
    purchaseDate: "2026-12-01",
    legs: [
      {
        sourceType: "sayad_cheque",
        providerName: "فروشگاه دیجیتال",
        amountToman: "90000000",
        downPaymentToman: "30000000",
        accountId: bankAccount.id,
        installmentCount: 3,
        firstDueDate: "2027-01-01",
        cheques: [
          { dueDate: "2027-01-01", amountToman: "20000000", sayadId: "1111222233334444" },
          { dueDate: "2027-02-01", amountToman: "20000000", sayadId: "1111222233334445" },
          { dueDate: "2027-03-01", amountToman: "20000000", sayadId: "1111222233334446" },
        ],
      },
    ],
  });

  const userCheques = await chequeSvc.listCheques(user.id);
  assert.equal(userCheques.length, 3, "exactly 3 independent cheques created");
  const totalCheques = userCheques.reduce((s, c) => s + Number(c.amountToman), 0);
  assert.equal(totalCheques, 60000000, "3 × 20M = 60M total cheque obligations");
  assert.ok(
    userCheques.every((c) => Boolean(c.installmentId) && Boolean(c.debtId)),
    "each cheque is linked to its own installment",
  );

  // Forecast must NOT double-count cheques already represented by active installments
  const forecastCheques = await chequeSvc.pendingChequesForForecast(user.id);
  assert.equal(
    forecastCheques.length,
    0,
    "installment-backed cheques are counted via installments, not duplicated in forecast",
  );
});
