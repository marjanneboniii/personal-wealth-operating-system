import assert from "node:assert/strict";
import { test } from "node:test";
import { eq, sql } from "drizzle-orm";
import {
  accounts,
  assetClasses,
  assets,
  budgets,
  journalEntries,
  postings,
  userFxSettings,
  users,
  wallets,
} from "../src/db/schema";

test("Budget Liquidity Funding Flow (Cash Loop): double-entry integrity, 4 variance cases, reversal, and tenant isolation", async () => {
  const { db } = await import("../src/db");
  const { createSchemaIfNotExists } = await import("../src/db/init-schema");
  const { postEntry } = await import("../src/features/ledger/service");
  const { getAccountBalances } = await import("../src/features/ledger/queries");
  const { listBudgets } = await import("../src/features/planning/service");
  const {
    cancelFundingFlow,
    correctFlowStep,
    createFundingFlow,
    executeExpenseStep,
    executeFxStep,
    executeTransferStep,
    getLiquidityOverview,
  } = await import("../src/features/liquidity/service");
  const { todayIso } = await import("../src/lib/format");

  await createSchemaIfNotExists();
  const today = todayIso();
  const suffix = Math.random().toString(36).slice(2, 8);

  const [u1] = await db
    .insert(users)
    .values({ name: "Milad", username: `liq-u1-${suffix}`, role: "user" } as any)
    .returning();
  const [u2] = await db
    .insert(users)
    .values({ name: "Other", username: `liq-u2-${suffix}`, role: "user" } as any)
    .returning();

  for (const u of [u1, u2]) {
    await db.insert(userFxSettings).values({ userId: u.id, currentRate: "100000" } as any);
  }

  const [cashCls] = await db
    .insert(assetClasses)
    .values({ code: `cash-liq-${suffix}`, name: "نقد" } as any)
    .returning();

  const ensureAsset = async (symbol: string, name: string, decimals: number) => {
    const [ins] = await db
      .insert(assets)
      .values({ symbol, name, classId: cashCls.id, decimals } as any)
      .onConflictDoNothing()
      .returning();
    if (ins) return ins;
    const all = await db.select().from(assets);
    return all.find((a) => a.symbol === symbol && !a.deletedAt)!;
  };

  const irt = await ensureAsset("IRT", "تومان", 0);
  const usdt = await ensureAsset("USDT", "تتر", 2);

  const [bankWallet] = await db
    .insert(wallets)
    .values({ userId: u1.id, name: "بانک ملت", kind: "bank" } as any)
    .returning();
  const [exchWallet] = await db
    .insert(wallets)
    .values({ userId: u1.id, name: "صرافی نوبیتکس", kind: "exchange" } as any)
    .returning();

  const [bankAcc] = await db
    .insert(accounts)
    .values({
      userId: u1.id,
      code: "1010",
      name: "کارت ملت",
      type: "asset",
      assetId: irt.id,
      walletId: bankWallet.id,
    } as any)
    .returning();
  const [exchIrtAcc] = await db
    .insert(accounts)
    .values({
      userId: u1.id,
      code: "1020",
      name: "تومان صرافی",
      type: "asset",
      assetId: irt.id,
      walletId: exchWallet.id,
    } as any)
    .returning();
  const [usdtAcc] = await db
    .insert(accounts)
    .values({
      userId: u1.id,
      code: "1110",
      name: "تتر صرافی",
      type: "asset",
      assetId: usdt.id,
      walletId: exchWallet.id,
    } as any)
    .returning();
  const [equityAcc] = await db
    .insert(accounts)
    .values({
      userId: u1.id,
      code: "3010",
      name: "سرمایه افتتاحیه",
      type: "equity",
      assetId: usdt.id,
    } as any)
    .returning();
  await db.insert(accounts).values({
    userId: u1.id,
    code: "5900",
    name: "هزینه متفرقه",
    type: "expense",
    assetId: irt.id,
  } as any);

  // Seed opening balances: Bank = 20,000,000 IRT ($200), USDT = 1,500 USDT ($1,500)
  await postEntry({
    entryDate: today,
    type: "opening",
    description: "موجودی افتتاحیه بانک",
    userId: u1.id,
    postings: [
      { accountId: bankAcc.id, assetId: irt.id, quantity: "20000000", baseValue: "200" },
      { accountId: equityAcc.id, assetId: usdt.id, quantity: "-200", baseValue: "-200" },
    ],
  });
  await postEntry({
    entryDate: today,
    type: "opening",
    description: "موجودی افتتاحیه تتر",
    userId: u1.id,
    postings: [
      { accountId: usdtAcc.id, assetId: usdt.id, quantity: "1500", baseValue: "1500" },
      { accountId: equityAcc.id, assetId: usdt.id, quantity: "-1500", baseValue: "-1500" },
    ],
  });

  // 1) Overview reflects live Bank Toman & Stablecoin reserves
  const overview = await getLiquidityOverview(u1.id, "100000");
  assert.equal(overview.totalBankToman, "20000000");
  assert.equal(overview.totalStablecoinToman, "150000000");

  // Create a 60,000,000 Toman budget ("خرید جاروبرقی")
  const [vacuumBudget] = await db
    .insert(budgets)
    .values({
      userId: u1.id,
      name: "خرید جاروبرقی",
      periodStart: today,
      periodEnd: today,
      tag: "خرید_جاروبرقی",
      template: "custom",
      amountBase: "60000000",
      priority: "urgent",
      itemStatus: "registered",
    } as any)
    .returning();

  // 2) Create Liquidity Flow: Target 60M, Bank 20M -> Shortfall 40M -> Planned 400 USDT
  const flow = await createFundingFlow(u1.id, {
    title: "خرید جاروبرقی",
    targetToman: "60000000",
    budgetId: vacuumBudget.id,
    budgetTag: "خرید_جاروبرقی",
    sourceAccountId: usdtAcc.id,
    exchangeTomanAccountId: exchIrtAcc.id,
    destBankAccountId: bankAcc.id,
    exchangeRateToman: "100000",
  });
  assert.equal(flow.status, "planned");
  assert.equal(flow.bankShortfallToman, "40000000");
  assert.equal(Number(flow.plannedSellQty), 400);

  // Tenant isolation: u2 cannot touch u1's flow
  await assert.rejects(
    () =>
      executeFxStep(u2.id, flow.id, {
        actualSellQty: "400",
        exchangeRateToman: "100000",
      }),
    /پیدا نشد/,
  );
  await assert.rejects(() => cancelFundingFlow(u2.id, flow.id), /پیدا نشد/);

  // 3) Variance Case 2 (Undersell) + Supplementary Sale:
  // User first sells only 300 USDT (net 29,900,000 after 100k trade fee) -> shortfall remains
  const afterFx1 = await executeFxStep(u1.id, flow.id, {
    actualSellQty: "300",
    exchangeRateToman: "100000",
    tradeFeeToman: "100000",
    entryDate: today,
  });
  assert.equal(afterFx1.status, "converted");
  assert.equal(afterFx1.netTomanFromFx, "29900000");
  assert.equal(Number(afterFx1.fxSurplusOrShortfallToman), -10100000);

  // Supplementary sale: user sells 150 USDT more -> total 450 USDT (Variance Case 1: Oversell surplus!)
  const afterFx2 = await executeFxStep(u1.id, flow.id, {
    actualSellQty: "150",
    exchangeRateToman: "100000",
    tradeFeeToman: "0",
    entryDate: today,
    isSupplementary: true,
  });
  assert.equal(Number(afterFx2.actualSellQty), 450);
  assert.equal(afterFx2.netTomanFromFx, "44900000");
  assert.equal(Number(afterFx2.fxSurplusOrShortfallToman), 4900000, "surplus of 4.9M Toman tracked cleanly");

  // Verify zero income entries exist after FX sales
  const incomeAfterFx = await db
    .select()
    .from(journalEntries)
    .where(sql`${journalEntries.userId} = ${u1.id} and ${journalEntries.type} = 'income' and ${journalEntries.status} = 'posted'`);
  assert.equal(incomeAfterFx.length, 0, "Selling stablecoin must NEVER create an income entry");

  // 4) Step 2: Transfer 44,050,000 Toman from Exchange to Bank (50,000 Toman fee deducted from withdrawal -> 44,000,000 net to bank)
  const afterTransfer = await executeTransferStep(u1.id, flow.id, {
    actualTransferToman: "44050000",
    transferFeeToman: "50000",
    entryDate: today,
  });
  assert.equal(afterTransfer.status, "transferred");
  assert.equal(afterTransfer.actualTransferToman, "44000000");
  assert.equal(afterTransfer.transferFeeToman, "50000");

  // Verify budget spend is STILL 0 before Step 3 (FX & Transfer must NOT count as budget spend!)
  let [bState] = await listBudgets(u1.id);
  assert.equal(bState.spentToman, "0", "FX and Transfer must never count as budget spend");
  assert.equal(bState.itemStatus, "funded");

  // 5) Step 3 — Variance Case 3 (Underspend): actual cost is 55,000,000 (5M savings vs 60M ceiling)
  // First test partial payment (closeItem: false)
  const partialPaid = await executeExpenseStep(u1.id, flow.id, {
    payAccountId: bankAcc.id,
    actualExpenseToman: "30000000",
    entryDate: today,
    closeItem: false,
  });
  assert.equal(partialPaid.status, "transferred", "partial payment keeps flow open");
  assert.equal(partialPaid.actualExpenseToman, "30000000");

  // Complete remaining 25,000,000 and close item (total 55,000,000 < 60,000,000)
  const fullPaid = await executeExpenseStep(u1.id, flow.id, {
    payAccountId: bankAcc.id,
    actualExpenseToman: "25000000",
    entryDate: today,
    closeItem: true,
  });
  assert.equal(fullPaid.status, "paid");
  assert.equal(fullPaid.actualExpenseToman, "55000000");
  assert.equal(fullPaid.expenseVarianceToman, "-5000000", "5M Toman savings vs budget");

  // Check listBudgets: exact 55,000,000 spent, status paid, zero double counting
  [bState] = await listBudgets(u1.id);
  assert.equal(bState.spentToman, "55000000");
  assert.equal(bState.remainingToman, "5000000");
  assert.equal(bState.itemStatus, "paid");

  // Check final account balances:
  // USDT: 1500 - 450 = 1050
  // Exchange IRT: 44,900,000 - 44,050,000 = 850,000
  // Bank IRT: 20,000,000 + 44,000,000 - 55,000,000 = 9,000,000 (surplus + savings stay as free bank cash!)
  const balances = await getAccountBalances(u1.id);
  const qtyOf = (id: string) => Math.round(Number(balances.find((b) => b.accountId === id)?.quantity ?? 0));
  assert.equal(qtyOf(usdtAcc.id), 1050);
  assert.equal(qtyOf(exchIrtAcc.id), 850000);
  assert.equal(qtyOf(bankAcc.id), 9000000);

  // 6) Step Correction via reverseEntry(): reverse the last expense entry
  const afterRevExpense = await correctFlowStep(u1.id, flow.id, "expense");
  assert.equal(afterRevExpense.status, "transferred");
  assert.equal(afterRevExpense.expenseEntryId, null);

  // Re-post with Variance Case 4 (Overspend): actual expense is 34,000,000 (making total 64M > 60M ceiling!)
  const overspent = await executeExpenseStep(u1.id, flow.id, {
    payAccountId: bankAcc.id,
    actualExpenseToman: "34000000",
    entryDate: today,
    closeItem: true,
  });
  assert.equal(overspent.status, "paid");
  [bState] = await listBudgets(u1.id);
  assert.equal(bState.spentToman, "64000000", "Exact actual expense recorded without clamping to 60M ceiling");
  assert.equal(bState.over, true);

  // Verify double-entry balance (SUM(base_value) == 0) across EVERY journal entry created
  const allEntries = await db
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(eq(journalEntries.userId, u1.id));
  for (const e of allEntries) {
    const res = await db.execute(
      sql`select coalesce(sum(base_value), 0)::text as s from postings where entry_id = ${e.id}`,
    );
    assert.ok(Math.abs(Number((res.rows[0] as { s: string }).s)) < 1e-6, `Entry ${e.id} must be balanced`);
  }
});
