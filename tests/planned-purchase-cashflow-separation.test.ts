/**
 * Cash Loop verification: Planned / capital budget purchases (Option 1 + Option 2)
 *
 * Verifies that:
 * 1. A budget-funded heavy purchase linked to `budget_purchase_cases` +
 *    `budget_funding_sources` remains a real `expense` in the double-entry
 *    ledger (reducing Net Worth accurately).
 * 2. In Cash Flow (`getCashflow`), Lifetime Totals (`getExpenseIncomeTotals`),
 *    and Monthly Report (`buildMonthlyReport`), it is separated from recurring
 *    operating living expenses (`outflow` / `expense`) and disclosed under
 *    `plannedPurchaseOutflow` / `plannedPurchases` with its funding source label.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { db } from "../src/db";
import { createSchemaIfNotExists } from "../src/db/init-schema";
import {
  accounts,
  assetClasses,
  assets,
  budgetFundingSources,
  budgetPurchaseCases,
  budgets,
  entryFxSnapshots,
  userFxSettings,
  users,
} from "../src/db/schema";
import {
  getCashflow,
  getExpenseIncomeTotals,
  getNetWorth,
  getTransactions,
} from "../src/features/ledger/queries";
import { buildMonthlyReport } from "../src/features/ledger/monthlyReport";
import { recordExpense, recordIncome } from "../src/features/ledger/service";
import { getFlowByCategory, listCategoryTree } from "../src/features/categories/service";
import { D } from "../src/domain/decimal";
import { toJalali, todayIso } from "../src/lib/format";

test("Planned budget purchase separates from operating cash flow while keeping Net Worth exact", async () => {
  await createSchemaIfNotExists();

  const suffix = Date.now();
  const [user] = await db
    .insert(users)
    .values({ name: "کاربر تست بودجه", username: `plan-u-${suffix}`, role: "user" })
    .returning();
  await db.insert(userFxSettings).values({ userId: user.id, currentRate: "100000" });

  let irtRow = (await db.select().from(assets)).find((a) => a.symbol === "IRT");
  if (!irtRow) {
    const [cashCls] = await db
      .insert(assetClasses)
      .values({ code: `cash-plan-${suffix}`, name: "نقد" })
      .onConflictDoNothing()
      .returning();
    const cls = cashCls ?? (await db.select().from(assetClasses))[0];
    const [ins] = await db
      .insert(assets)
      .values({ symbol: "IRT", name: "تومان", classId: cls.id, decimals: 0 })
      .onConflictDoNothing()
      .returning();
    irtRow = ins ?? (await db.select().from(assets)).find((a) => a.symbol === "IRT");
  }
  assert.ok(irtRow);
  const [bankAccount] = await db
    .insert(accounts)
    .values({
      userId: user.id,
      code: `BANK-TEST-${suffix}`,
      name: "بانک ملت تست",
      type: "asset",
      assetId: irtRow.id,
      isActive: true,
    })
    .returning();
  const [incomeAccount] = await db
    .insert(accounts)
    .values({
      userId: user.id,
      code: `INC-TEST-${suffix}`,
      name: "درآمد تست",
      type: "income",
      assetId: irtRow.id,
      isActive: true,
    })
    .returning();
  const [expenseAccount] = await db
    .insert(accounts)
    .values({
      userId: user.id,
      code: `EXP-TEST-${suffix}`,
      name: "هزینه تست",
      type: "expense",
      assetId: irtRow.id,
      isActive: true,
    })
    .returning();

  const today = todayIso();
  const catTree = await listCategoryTree(user.id, "expense");
  const cashLeaves = catTree.flatMap((g) => g.children).filter((c) => c.nature !== "non_cash");
  const foodCat = cashLeaves[0];
  const homeCat = cashLeaves[1] ?? cashLeaves[0];

  const snap = async (entryId: string, irtAmount: string, usdAmount: string) => {
    await db.insert(entryFxSnapshots).values({
      entryId,
      irtAmount,
      usdAmount,
      fxRate: "100000",
      rateSource: "manual",
      rateDate: today,
    });
  };

  // 1. Monthly salary: 40,000,000 Toman ($400)
  const inc = await recordIncome({
    userId: user.id,
    entryDate: today,
    description: "حقوق ماهانه",
    cashAccountId: bankAccount.id,
    categoryAccountId: incomeAccount.id,
    assetId: irtRow.id,
    quantity: "40000000",
    baseValue: "400",
  });
  await snap(inc.id, "40000000", "400");

  // 2. Operating living expense: 10,000,000 Toman ($100)
  const opExp = await recordExpense({
    userId: user.id,
    entryDate: today,
    description: "خرید خواربار",
    cashAccountId: bankAccount.id,
    categoryAccountId: expenseAccount.id,
    assetId: irtRow.id,
    quantity: "10000000",
    baseValue: "100",
    categoryId: foodCat?.id,
  });
  await snap(opExp.id, "10000000", "100");

  const nwBeforeHeavy = await getNetWorth(user.id);

  // 3. Heavy planned budget purchase: 55,000,000 Toman ($550, funded by USDC asset sale)
  const heavyEntry = await recordExpense({
    userId: user.id,
    entryDate: today,
    description: "خرید جاروبرقی",
    cashAccountId: bankAccount.id,
    categoryAccountId: expenseAccount.id,
    assetId: irtRow.id,
    quantity: "55000000",
    baseValue: "550",
    categoryId: homeCat?.id,
  });
  await snap(heavyEntry.id, "55000000", "550");

  const [budget] = await db
    .insert(budgets)
    .values({
      userId: user.id,
      name: "خرید جاروبرقی",
      periodStart: today,
      periodEnd: today,
      tag: "خرید_لوازم_خانگی",
      amountBase: "600",
    })
    .returning();

  const [purchaseCase] = await db
    .insert(budgetPurchaseCases)
    .values({
      userId: user.id,
      budgetId: budget.id,
      title: "خرید جاروبرقی",
      estimatedToman: "60000000",
      actualPurchaseToman: "55000000",
      purchaseDate: today,
      budgetPlanStatus: "completed",
      fundingStatus: "fully_funded",
      purchaseStatus: "purchased",
    })
    .returning();

  await db.insert(budgetFundingSources).values([
    {
      userId: user.id,
      caseId: purchaseCase.id,
      sourceType: "asset_sale",
      paymentMethod: "bank_card_transfer",
      label: "فروش یو اس دی سی",
      amountToman: "55000000",
      status: "applied",
    },
    {
      userId: user.id,
      caseId: purchaseCase.id,
      sourceType: "bank_cash",
      paymentMethod: "bank_card_transfer",
      label: "پرداخت از بانک",
      amountToman: "55000000",
      cashPaidToman: "55000000",
      status: "applied",
      entryId: heavyEntry.id,
    },
  ]);

  // Net Worth MUST reflect the full 55M Toman ($550) reduction
  const nwAfterHeavy = await getNetWorth(user.id);
  const nwDrop = D(nwBeforeHeavy.netWorth).sub(nwAfterHeavy.netWorth);
  assert.ok(nwDrop.sub(550).abs().lt("0.01"), `Net worth dropped by $550, got ${nwDrop.toString()}`);

  // Cash flow: operating outflow = 10M (NOT 65M!), plannedPurchaseOutflow = 55M!
  const cf = await getCashflow(1, user.id);
  assert.equal(cf.length, 1);
  assert.equal(cf[0].inflowToman, "40000000");
  assert.equal(cf[0].outflowToman, "10000000");
  assert.equal(cf[0].plannedPurchaseOutflowToman, "55000000");

  // Lifetime totals: operating expense = $100, plannedPurchases = $550
  const totals = await getExpenseIncomeTotals(user.id);
  assert.equal(D(totals.income).toFixed(0), "400");
  assert.equal(D(totals.expense).toFixed(0), "100");
  assert.equal(D(totals.plannedPurchases).toFixed(0), "550");
  assert.equal(totals.plannedPurchasesToman, "55000000");

  // Category flow with excludePlannedPurchases = true excludes the 55M purchase
  const catFlows = await getFlowByCategory(6, user.id, "expense", undefined, true);
  assert.equal(catFlows.length, 1);
  assert.equal(catFlows[0].totalToman, "10000000");

  // Monthly report separates operating expense (10M) from plannedPurchase (55M) and tags funding source
  const txs = await getTransactions({ userId: user.id, limit: 50 });
  const j = toJalali(today);
  const report = buildMonthlyReport(txs, { y: j.y, m: j.m }, "100000");
  assert.equal(report.income, "40000000");
  assert.equal(report.expense, "10000000");
  assert.equal(report.net, "30000000"); // +30M operating savings, NOT -25M!
  assert.equal(report.plannedPurchase, "55000000");
  assert.equal(report.plannedPurchaseCount, 1);
  assert.equal(report.plannedPurchases[0].fundingLabel, "تأمین از فروش دارایی");
});
