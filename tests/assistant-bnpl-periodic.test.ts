import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { db } from "../src/db";
import { createSchemaIfNotExists } from "../src/db/init-schema";
import { users } from "../src/db/schema";
import { createReadySession } from "./support/ready-session";
import { detectWealthIntent } from "../src/features/assistant/orchestrator";
import { buildSystemInstruction } from "../src/features/assistant/prompt";
import { buildFinancialSnapshot, invalidateSnapshot } from "../src/features/assistant/snapshot";
import { runTool, TOOL_DECLARATIONS, type ToolContext } from "../src/features/assistant/tools";
import { upsertBnplCreditLine, recordBnplPurchase } from "../src/features/planning/bnplCreditService";

let cookie: string | null = null;
mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      get: () => (cookie ? { value: cookie } : undefined),
      set: () => {},
      delete: () => {},
    }),
    headers: async () => new Headers(),
  },
});
mock.module("next/cache", { namedExports: { revalidatePath: () => {} } });

test("orchestrator routes BNPL and periodic financial report queries to the right tools", () => {
  const bnplIntent = detectWealthIntent("سقف اعتبار اسنپ‌پی و دیجی‌پی چقدره؟");
  assert.ok(
    bnplIntent.recommendedTools.includes("get_bnpl_credit_lines"),
    `expected get_bnpl_credit_lines in ${JSON.stringify(bnplIntent.recommendedTools)}`,
  );

  const reportIntent = detectWealthIntent("گزارش دوره‌ای ۶ ماهه و قدرت خرید دلاری رو تحلیل کن");
  assert.ok(reportIntent.specialties.includes("periodic_report"));
  assert.ok(
    reportIntent.recommendedTools.includes("get_periodic_financial_report"),
    `expected get_periodic_financial_report in ${JSON.stringify(reportIntent.recommendedTools)}`,
  );
});

test("TOOL_DECLARATIONS expose BNPL & periodic report capabilities", () => {
  const names = new Set(TOOL_DECLARATIONS.map((t) => t.name));
  assert.ok(names.has("get_bnpl_credit_lines"));
  assert.ok(names.has("get_periodic_financial_report"));

  const proposeDecl = TOOL_DECLARATIONS.find((t) => t.name === "propose_financial_action");
  const actionEnum = (proposeDecl?.parameters?.properties?.action_type as { enum?: string[] } | undefined)?.enum ?? [];
  assert.ok(actionEnum.includes("record_bnpl_purchase"));
});

test("assistant snapshot, system prompt, get_bnpl_credit_lines, get_periodic_financial_report, and record_bnpl_purchase validation", async () => {
  await createSchemaIfNotExists();
  const [u] = await db
    .insert(users)
    .values({ name: "bnpl-test", username: `ai-bnpl-${Math.random().toString(36).slice(2, 8)}`, role: "user" } as never)
    .returning();
  cookie = (await createReadySession(u.id)).token;
  const userId = u.id;
  invalidateSnapshot(userId);

  const line = await upsertBnplCreditLine(userId, {
    providerCode: "snapppay",
    providerName: "اسنپ‌پی",
    title: "کیف اعتباری اسنپ‌پی",
    creditLimitToman: "20000000",
  });
  await recordBnplPurchase(userId, {
    creditLineId: line.id,
    providerName: "اسنپ‌پی",
    title: "خرید هدفون",
    totalAmountToman: "8000000",
    downPaymentToman: "0",
    installmentCount: 4,
    purchaseDate: "2026-12-01",
    firstDueDate: "2027-01-01",
  });

  const snapshot = await buildFinancialSnapshot(userId, { fresh: true });
  assert.ok(snapshot.bnplSummary);
  assert.equal(snapshot.bnplSummary.activeLinesCount, 1);
  assert.equal(snapshot.bnplSummary.totalLimitToman, 20_000_000);
  assert.equal(snapshot.bnplSummary.totalUsedToman, 8_000_000);
  assert.equal(snapshot.bnplSummary.totalAvailableToman, 12_000_000);
  assert.equal(snapshot.bnplCreditLines?.length, 1);
  assert.equal(snapshot.bnplCreditLines?.[0]?.utilizationPct, 40);

  const prompt = buildSystemInstruction(snapshot, [], {
    intent: {
      specialties: ["periodic_report", "debt_optimization"],
      isComplexAnalysis: true,
      recommendedTools: ["get_periodic_financial_report", "get_bnpl_credit_lines"],
      routingNote: "test",
    },
  });
  assert.ok(prompt.includes("get_bnpl_credit_lines"));
  assert.ok(prompt.includes("get_periodic_financial_report"));
  assert.ok(prompt.includes("record_bnpl_purchase"));

  const ctx: ToolContext = {
    userId,
    snapshot,
    proposals: [],
    purchaseCards: [],
    actionProposals: [],
    memoryChanged: false,
  };

  const bnplRes = await runTool("get_bnpl_credit_lines", {}, ctx);
  assert.equal(bnplRes.count, 1);
  assert.equal((bnplRes.summary as { totalAvailableToman: number }).totalAvailableToman, 12_000_000);

  const reportRes = await runTool("get_periodic_financial_report", { period_months: 3 }, ctx);
  assert.equal(reportRes.periodMonths, 3);
  assert.ok("aggregate" in reportRes);
  assert.ok("monthlySeries" in reportRes);
  assert.ok("expenseTrajectory" in reportRes);
  assert.ok("bankEngineering" in reportRes);
  assert.ok("stablecoinEngineering" in reportRes);
  assert.ok("fxMacroEngineering" in reportRes);
  assert.ok("groupPurchasingPower" in reportRes);
  assert.equal("rows" in (reportRes.aggregate as Record<string, unknown>), false);

  const badValidation = await runTool(
    "propose_financial_action",
    {
      action_type: "record_bnpl_purchase",
      title: "ثبت خرید",
      summary: "تست اعتبارسنجی",
      payload: {
        title: "خرید تست",
        totalAmountToman: 5_000_000,
        downPaymentToman: 5_000_000,
      },
    },
    ctx,
  );
  assert.ok(typeof badValidation.error === "string" && badValidation.error.includes("downPaymentToman"));
  cookie = null;
});

test("buildPeriodicReviewInsight generates actionable prescriptions from PeriodFinancialReport", async () => {
  const { buildPeriodicReviewInsight } = await import("../src/features/assistant/periodicReviewEngine");
  const mockReport = {
    periodMonths: 6 as const,
    periodLabel: "۶ ماهه",
    startMonth: { y: 1405, m: 4 },
    endMonth: { y: 1405, m: 9 },
    from: "2026-06-22",
    to: "2026-12-21",
    totalDays: 180,
    aggregate: {
      rows: [],
      income: "120000000",
      expense: "135000000",
      nonCash: "0",
      debtPaid: "18000000",
      plannedPurchase: "0",
      plannedPurchaseCount: 0,
      plannedPurchases: [],
      net: "-15000000",
      savingsRate: -12.5,
      expenseCount: 40,
      incomeCount: 6,
      approxCount: 0,
      missingCount: 0,
      expenseByGroup: [],
      incomeByCategory: [],
      accountFlows: [],
      stablecoinLiquidity: {} as never,
      creditSummary: {} as never,
      dailyExpense: [],
      topExpenses: [],
    },
    monthlySeries: [
      {
        key: "1405-09",
        label: "آذر ۱۴۰۵",
        shortLabel: "آذر ۰۵",
        income: "20000000",
        expense: "25000000",
        net: "-5000000",
        debtPaid: "3000000",
        plannedPurchase: "0",
        savingsRate: -25,
        expenseDeltaToman: null,
        expenseDeltaPct: null,
        stablecoinTomanOut: "10000000",
        stablecoinBankNetToman: "10000000",
      },
    ],
    expenseTrajectory: {
      direction: "increasing" as const,
      slopeTomanPerMonth: "2000000",
      firstHalfAvgExpense: "20000000",
      secondHalfAvgExpense: "25000000",
      halfShiftPct: 25,
      avgMonthlyExpense: "22500000",
      avgDailyExpense: "750000",
      peakMonth: { label: "آذر ۱۴۰۵", expense: "25000000" },
      troughMonth: { label: "تیر ۱۴۰۵", expense: "18000000" },
      volatilityPct: 12,
      increasingCategories: [
        { name: "خوراک و خرید روزمره", code: "food", totalToman: "60000000", share: 44.4, firstHalfAvg: "8000000", secondHalfAvg: "12000000", deltaPct: 50, direction: "up" as const },
      ],
      decreasingCategories: [],
    },
    bankEngineering: {
      totalInflow: "120000000",
      totalOutflow: "135000000",
      netFlow: "-15000000",
      concentrationPct: 80,
      topOutflowBank: "بانک ملت",
      accounts: [],
    },
    stablecoinEngineering: {
      totalTomanOut: "50000000",
      totalBankNetToman: "49500000",
      totalTransferFeeToman: "500000",
      totalSoldCoins: "500",
      totalBoughtCoins: "100",
      netCoins: "-400",
      replacementRatioPct: 20,
      liquidationTrend: "increasing" as const,
      liquidationHalfShiftPct: 30,
      feeRatioPct: 1,
      fundingDependencyPct: 37,
      weightedAvgUsdRate: "100000",
      fxOpportunityDeltaToman: null,
      realizedPnlToman: null,
      netCoinFlowLabel: "liquidation" as const,
      purposeTotals: {
        operatingToman: "35000000",
        debtToman: "10000000",
        budgetToman: "0",
        reserveToman: "5000000",
        operatingPct: 70,
        debtPct: 20,
        budgetPct: 0,
        reservePct: 10,
      },
      purposeTrend: {} as never,
      items: [],
      paths: [],
      byMonth: [],
    },
    fxMacroEngineering: {
      startRate: "85000",
      endRate: "100000",
      currentRate: "100000",
      tetherGrowthPct: 17.6,
      totalIncomeUsd: "1200",
      totalExpenseUsd: "1350",
      nominalExpenseHalfShiftPct: 25,
      realExpenseUsdHalfShiftPct: 6,
      nominalIncomeHalfShiftPct: 0,
      realIncomeUsdHalfShiftPct: -15,
      fxPriceEffectToman: "12000000",
      realVolumeEffectToman: "3000000",
      fxPassThroughElasticity: 1.4,
      incomePurchasingPowerDeltaToman: "-18000000",
      dsrPct: 15,
      expenseCoveragePct: 88.9,
      incomeCoverageWithDebtPct: 78.4,
      hasActiveIncome: true,
      avgMonthlyBurnUsd: "225",
      avgMonthlyNeedToman: "25500000",
      liquidToman: "40000000",
      runwayMonths: 1.6,
      stress20ExtraMonthlyToman: "4000000",
      stress20ExtraMonthlyUsd: "33",
      stress40ExtraMonthlyToman: "8000000",
      stress40ExtraMonthlyUsd: "66",
      byMonth: [],
    },
    groupPurchasingPower: {
      hasComparison: true,
      items: [],
      priceInflationGroups: [
        { name: "خوراک و خرید روزمره", code: "food", totalToman: "60000000", totalUsd: "600", share: 44.4, tomanDeltaPct: 50, usdDeltaPct: 27, priceInflationPct: 23, status: "price_inflation" as const },
      ],
      reducedConsumptionGroups: [],
      expandedGroups: [],
    },
    executiveSummary: {
      headline: "تست خلاصه مدیریتی",
      status: "warning" as const,
      highlights: [],
      alerts: [],
    },
    periodComparison: {
      hasData: false,
      prevFrom: "2025-12-22",
      prevTo: "2026-06-21",
      prevIncome: "0",
      prevExpense: "0",
      prevNet: "0",
      prevDebtPaid: "0",
      incomeDeltaToman: "0",
      incomeDeltaPct: null,
      expenseDeltaToman: "0",
      expenseDeltaPct: null,
      netDeltaToman: "0",
      debtPaidDeltaToman: "0",
    },
    costStructure: {
      essentialToman: "0",
      discretionaryToman: "0",
      essentialPct: 0,
      discretionaryPct: 0,
      fixedToman: "0",
      variableToman: "0",
      fixedPct: 0,
      variablePct: 0,
      unclassifiedCount: 0,
    },
    dataQuality: {
      totalFetchedCount: 0,
      inWindowCount: 0,
      mayBeTruncated: false,
      missingFxCount: 0,
      uncategorizedExpenseCount: 0,
      nonCashCount: 0,
      scoreLabel: "کامل و معتبر",
    },
    budgetReport: {
      hasData: false,
      totalLimitToman: "0",
      totalSpentToman: "0",
      usagePct: 0,
      overCount: 0,
      items: [],
    },
    goalsReport: {
      hasData: false,
      totalTargetToman: "0",
      totalSavedToman: "0",
      avgProgressPct: 0,
      items: [],
    },
    upcomingReport: null,
    recurringReport: null,
    netWorthBridge: {
      hasData: false,
      totalAssetsToman: "0",
      totalLiabilitiesToman: "0",
      netWorthToman: "0",
      liquidToman: "0",
      availableCashToman: "0",
      periodNetCashflowToman: "-15000000",
      debtPaidToman: "18000000",
      impliedStartNetWorthApproxToman: "0",
    },
  };

  const insight = buildPeriodicReviewInsight(mockReport);
  assert.equal(insight.periodMonths, 6);
  assert.equal(insight.kpis.netSavingsToman, -15_000_000);
  const ids = new Set(insight.prescriptions.map((p) => p.id));
  assert.ok(ids.has("period-deficit"));
  assert.ok(ids.has("stablecoin-operating-erosion"));
  assert.ok(ids.has("expense-trajectory-up"));
  assert.ok(ids.has("group-price-inflation"));
  assert.ok(ids.has("low-runway"));
});
