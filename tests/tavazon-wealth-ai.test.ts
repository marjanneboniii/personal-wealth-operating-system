/**
 * TAVAZON WEALTH AI — deterministic unit & integration tests for:
 * 1. Central Orchestrator (`detectWealthIntent`) across all 9 specialties + composite queries
 * 2. Wealth Strategy (`computeWealthStrategy`)
 * 3. Debt Optimization (`computeDebtOptimization` across 5 strategies)
 * 4. Smart Financing (`computeSmartFinancingOptions` across 6 options)
 * 5. Financial Scenario Studio (`runScenarioSimulation` & `compareFinancialScenarios`)
 * 6. Tool declarations & non-mutating execution against a real database user
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { users } from "../src/db/schema";
import type { FinancialSnapshot } from "../src/features/assistant/snapshot";
import { detectWealthIntent } from "../src/features/assistant/orchestrator";
import {
  computeDebtOptimization,
  computeSmartFinancingOptions,
  computeWealthStrategy,
} from "../src/features/assistant/wealthEngine";
import {
  compareFinancialScenarios,
  runScenarioSimulation,
} from "../src/features/assistant/scenarioStudio";
import { TOOL_DECLARATIONS, runTool, type ToolContext } from "../src/features/assistant/tools";

function makeSnapshot(over: Partial<FinancialSnapshot> = {}): FinancialSnapshot {
  return {
    asOf: "2026-12-01",
    asOfJalali: "۱۰ آذر ۱۴۰۵",
    usdToToman: 100_000,
    employment: { status: "stable", activeMonthlyIncomeToman: 45_000_000, verifiedAt: "2026-11-01" },
    financialProfile: {
      emergencyCashFloorToman: 60_000_000,
      riskTolerance: "moderate",
      liquidationPriority: ["bank_cash", "stablecoin", "gold"],
    },
    netWorth: {
      totalAssetsToman: 1_500_000_000,
      accountingLiabilitiesToman: 200_000_000,
      totalDebtToman: 200_000_000,
      receivablesToman: 0,
      netWorthToman: 1_300_000_000,
      liquidToman: 450_000_000,
      availableCashToman: 150_000_000,
      convertibleToman: 300_000_000,
      stablecoinToman: 300_000_000,
      exchangeTomanToman: 0,
      futureObligationsToman: 200_000_000,
      byClass: [
        { name: "نقد بانکی", sharePct: 10, valueToman: 150_000_000 },
        { name: "استیبل‌کوین", sharePct: 20, valueToman: 300_000_000 },
        { name: "طلا و سکه", sharePct: 20, valueToman: 300_000_000 },
        { name: "رمزارز", sharePct: 50, valueToman: 750_000_000 },
      ],
      history: [{ label: "ماه گذشته", asOf: "2026-11-01", netWorthUsd: 12_500, changeUsd: 500, changePct: 4 }],
      currentNetWorthUsd: 13_000,
      unrealizedPnlUsd: 1_200,
      unrealizedPnlToman: 120_000_000,
    },
    accounts: [],
    topAssets: [
      { name: "اتریوم", className: "رمزارز", valueToman: 600_000_000, costToman: 500_000_000, unrealizedPnlToman: 100_000_000, priceAsOf: "2026-12-01", valuation: "market" },
      { name: "تتر", className: "استیبل‌کوین", valueToman: 300_000_000, costToman: 280_000_000, unrealizedPnlToman: 20_000_000, priceAsOf: "2026-12-01", valuation: "market" },
      { name: "طلا", className: "طلا و سکه", valueToman: 300_000_000, costToman: 250_000_000, unrealizedPnlToman: 50_000_000, priceAsOf: "2026-12-01", valuation: "market" },
    ],
    cashflow: {
      months: [{ label: "آذر ۱۴۰۵", start: "2026-11-22", incomeToman: 45_000_000, expenseToman: 25_000_000, netToman: 20_000_000 }],
      currentMonth: { label: "آذر ۱۴۰۵", start: "2026-11-22", incomeToman: 45_000_000, expenseToman: 25_000_000, netToman: 20_000_000, daysElapsed: 15, daysInMonth: 30 },
      avgMonthlyIncomeToman: 45_000_000,
      avgMonthlyExpenseToman: 25_000_000,
      savingsRatePct: 44.4,
    },
    categories: { currentMonth: [], trends: [], incomeCurrentMonth: [] },
    budgets: [],
    debts: [
      {
        title: "وام بانکی ۲۴٪",
        creditor: "بانک سامان",
        outstandingToman: 150_000_000,
        interestRatePct: 24,
        paidCount: 6,
        totalCount: 24,
        nextDueDate: "2026-12-10",
        nextDueToman: 8_000_000,
        installmentToman: 8_000_000,
        overdueCount: 0,
        state: "active",
      },
      {
        title: "قرض‌الحسنه بدون بهره",
        creditor: "صندوق",
        outstandingToman: 50_000_000,
        interestRatePct: 0,
        paidCount: 2,
        totalCount: 12,
        nextDueDate: "2026-12-05",
        nextDueToman: 5_000_000,
        installmentToman: 5_000_000,
        overdueCount: 1,
        state: "active",
      },
    ],
    receivables: [],
    obligations: {
      next30Toman: 13_000_000,
      overdue: { count: 1, toman: 5_000_000 },
      upcoming: [],
      monthly: [{ label: "آذر ۱۴۰۵", totalToman: 13_000_000, installment: 13_000_000, premium: 0, subscription: 0 }],
    },
    projection: [],
    goals: [{ name: "صندوق خودرو", targetToman: 500_000_000, savedToman: 150_000_000, progressPct: 30, targetDate: "2027-06-01", status: "active" }],
    recurring: [],
    dataQuality: { unreviewedImports: 0, reconcileMismatches: 0, uncategorizedSharePct: 0, transactionsLast30: 10 },
    findings: [],
    ...over,
  };
}

test("detectWealthIntent routes all 9 specialties and composite cross-module queries", () => {
  assert.ok(detectWealthIntent("استراتژی تخصیص ثروت و بازتوازن من چطور باشد؟").specialties.includes("wealth_strategy"));
  assert.ok(detectWealthIntent("عملکرد پرتفوی و بازدهی دلاری رمزارز من چطور است؟").specialties.includes("portfolio_intelligence"));
  assert.ok(detectWealthIntent("بهترین روش تسویه بدهی و اقساط چیست؟").specialties.includes("debt_optimization"));
  assert.ok(detectWealthIntent("می‌خواهم یک لپ‌تاپ بخرم، نقدی بهتر است یا قسطی؟").specialties.includes("smart_financing"));
  assert.ok(detectWealthIntent("اگر ۶ ماه بیکار شوم و دلار ۳۰ درصد رشد کند چه می‌شود؟").specialties.includes("scenario_studio"));
  assert.ok(detectWealthIntent("هشدار کسری نقدینگی و چک‌های سررسید چیست؟").specialties.includes("proactive_wealth"));
  assert.ok(detectWealthIntent("برنامه تأمین اهداف مالی و صندوق خانواده را بده").specialties.includes("goal_funding"));
  assert.ok(detectWealthIntent("گزارش جامع ماهانه سلامت مالی را بساز").specialties.includes("monthly_review"));
  assert.ok(detectWealthIntent("تصمیم‌های مالی قبلی و نتیجه بازبینی را نشان بده").specialties.includes("decision_intelligence"));

  const composite = detectWealthIntent("آیا فروش اتریوم برای تسویه بدهی وام منطقی است؟");
  assert.ok(composite.specialties.includes("portfolio_intelligence"));
  assert.ok(composite.specialties.includes("debt_optimization"));
  assert.ok(composite.specialties.includes("wealth_strategy"));
  assert.equal(composite.isComplexAnalysis, true);
});

test("computeWealthStrategy computes asset tiers, USD dependency, and allocation buckets", () => {
  const s = makeSnapshot();
  const report = computeWealthStrategy(s);

  assert.equal(report.netWorthToman, 1_300_000_000);
  assert.equal(report.liquidityTiers.liquidBankToman, 150_000_000);
  assert.equal(report.liquidityTiers.convertibleToman, 300_000_000);
  assert.equal(report.assetToDebtRatio, 7.5);
  assert.equal(report.runwayMonths, 18); // (150M + 300M) / 25M
  assert.ok(report.usdDependencyPct >= 85);
  assert.equal(report.allocations.length, 5);
  assert.ok(report.concentrationAlerts.some((a) => a.includes("اتریوم")));
});

test("computeDebtOptimization evaluates all 5 strategies and prioritizes overdue/high-rate debts", () => {
  const s = makeSnapshot();
  const report = computeDebtOptimization(s);

  assert.equal(report.totalOutstandingToman, 200_000_000);
  assert.equal(report.interestBearingToman, 150_000_000);
  assert.equal(report.zeroInterestToman, 50_000_000);
  assert.equal(report.strategies.length, 5);
  assert.equal(report.prioritizedDebts[0].overdueCount, 1);
  assert.equal(report.prioritizedDebts[1].interestRatePct, 24);
  assert.equal(report.recommendedStrategy, "partial_payoff");
});

test("computeSmartFinancingOptions compares all 6 financing methods with downpayment and cheques", () => {
  const s = makeSnapshot();
  const report = computeSmartFinancingOptions(s, {
    title: "خرید خودرو یا کالا",
    amountToman: 120_000_000,
    downPaymentToman: 40_000_000,
    installmentMonths: 6,
    annualInterestPct: 24,
    chequeCount: 4,
  });

  assert.equal(report.options.length, 6);
  assert.equal(report.safeFreeBankToman, 90_000_000); // 150M - 60M floor
  assert.equal(report.recommendedMethod, "hybrid_split");
  const cheque = report.options.find((o) => o.method === "sayad_cheque")!;
  assert.equal(cheque.installmentCount, 4);
  assert.equal(cheque.installmentAmountToman, 30_000_000);
});

test("Scenario Studio simulates 6-month unemployment + portfolio drop and compares presets", () => {
  const s = makeSnapshot();
  const stress = runScenarioSimulation(s, {
    title: "تست استرس بیکاری ۶ ماهه و افت ۳۰٪ رمزارز",
    horizonMonths: 6,
    unemploymentMonths: 6,
    cryptoShiftPct: -30,
    usdRateShiftPct: 10,
  });

  assert.equal(stress.horizonMonths, 6);
  assert.equal(stress.timeline.length, 6);
  assert.ok(stress.projected.liquidityToman < stress.baseline.liquidityToman);

  const comp = compareFinancialScenarios(s);
  assert.equal(comp.scenarios.length, 3);
  assert.ok(comp.bestNetWorthTitle.length > 0);
  assert.ok(comp.safestLiquidityTitle.length > 0);
});

test("all 8 new TAVAZON WEALTH AI tools are declared and execute without mutating ledger", async () => {
  const expectedTools = [
    "get_wealth_strategy",
    "get_advanced_portfolio_intelligence",
    "optimize_debt_repayment",
    "compare_financing_options",
    "compare_financial_scenarios",
    "analyze_goal_funding",
    "generate_monthly_wealth_review",
    "manage_financial_decision",
  ];
  const declaredNames = new Set(TOOL_DECLARATIONS.map((t) => t.name));
  for (const name of expectedTools) {
    assert.ok(declaredNames.has(name), `Tool ${name} should be in TOOL_DECLARATIONS`);
  }

  const { db } = await import("../src/db");
  const { createSchemaIfNotExists } = await import("../src/db/init-schema");
  const { buildFinancialSnapshot } = await import("../src/features/assistant/snapshot");
  await createSchemaIfNotExists();

  const [u] = await db
    .insert(users)
    .values({ name: "tw-test", username: `tw-${Math.random().toString(36).slice(2, 8)}`, role: "user" } as any)
    .returning();
  const snap = await buildFinancialSnapshot(u.id, { fresh: true });
  const ctx: ToolContext = { userId: u.id, snapshot: snap, proposals: [], actionProposals: [], memoryChanged: false };

  for (const [name, args] of [
    ["get_wealth_strategy", {}],
    ["get_advanced_portfolio_intelligence", {}],
    ["optimize_debt_repayment", { extra_monthly_payment_toman: 5_000_000 }],
    ["compare_financing_options", { title: "تست", amount_toman: 50_000_000 }],
    ["compare_financial_scenarios", { scenarios: [{ title: "پایه", horizon_months: 6 }, { title: "استرس", horizon_months: 6, unemployment_months: 3 }] }],
    ["analyze_goal_funding", {}],
    ["generate_monthly_wealth_review", {}],
    ["manage_financial_decision", { action: "list" }],
  ] as const) {
    const out = await runTool(name, args as Record<string, unknown>, ctx);
    assert.equal(out.error, undefined, `${name} should run without error: ${JSON.stringify(out)}`);
  }

  assert.equal(ctx.proposals.length, 0);
  assert.equal(ctx.actionProposals?.length ?? 0, 0);
});
