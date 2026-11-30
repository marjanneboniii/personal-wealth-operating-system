import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePurchase } from "../src/features/assistant/purchaseAdvisor";
import type { FinancialSnapshot } from "../src/features/assistant/snapshot";

function makeSnapshot(overrides: Partial<FinancialSnapshot> = {}): FinancialSnapshot {
  return {
    asOf: "2026-11-30",
    asOfJalali: "۹ آذر ۱۴۰۵",
    usdToToman: 100_000,
    fx: {
      rate: 100_000,
      source: "user_settings",
      effectiveDate: "2026-11-30",
      lastUpdatedAt: "2026-11-30T10:00:00.000Z",
      isPlaceholder: false,
      isStale: false,
    },
    employment: {
      status: "unemployed",
      activeMonthlyIncomeToman: 0,
      verifiedAt: "2026-11-29T10:00:00.000Z",
    },
    netWorth: {
      totalAssetsToman: 500_000_000,
      accountingLiabilitiesToman: 0,
      totalDebtToman: 45_000_000,
      receivablesToman: 0,
      netWorthToman: 500_000_000,
      liquidToman: 220_000_000,
      availableCashToman: 20_000_000,
      convertibleToman: 200_000_000,
      stablecoinToman: 200_000_000,
      exchangeTomanToman: 0,
      futureObligationsToman: 45_000_000,
      earmarkedToman: 10_000_000,
      byClass: [{ name: "استیبل‌کوین", sharePct: 40, valueToman: 200_000_000 }],
      history: [],
      currentNetWorthUsd: 5000,
    },
    accounts: [],
    fundingSources: [
      {
        accountId: "bank-1",
        name: "بلوبانک",
        walletName: "بلوبانک",
        walletKind: "bank",
        networkCode: null,
        networkName: null,
        symbol: "IRT",
        balance: 20_000_000,
        balanceToman: 20_000_000,
        spendFrom: true,
        isTradingMargin: false,
        restrictedToman: 0,
        lastActivity: "2026-11-28",
      },
      {
        accountId: "ex-usdt",
        name: "تتر بیت‌پین",
        walletName: "بیت‌پین",
        walletKind: "exchange",
        networkCode: null,
        networkName: null,
        symbol: "USDT",
        balance: 1000,
        balanceToman: 100_000_000,
        spendFrom: true,
        isTradingMargin: false,
        restrictedToman: 0,
        lastActivity: "2026-11-25",
      },
      {
        accountId: "hot-usdc-arb",
        name: "USDC آربیتروم",
        walletName: "تراست‌ولت",
        walletKind: "hot",
        networkCode: "ARB",
        networkName: "Arbitrum",
        symbol: "USDC",
        balance: 600,
        balanceToman: 60_000_000,
        spendFrom: false,
        isTradingMargin: false,
        restrictedToman: 0,
        lastActivity: "2026-11-20",
      },
      {
        accountId: "cold-usdt-eth",
        name: "تتر لجر",
        walletName: "لجر سرد",
        walletKind: "cold",
        networkCode: "ETH",
        networkName: "Ethereum ERC20",
        symbol: "USDT",
        balance: 400,
        balanceToman: 40_000_000,
        spendFrom: false,
        isTradingMargin: false,
        restrictedToman: 0,
        lastActivity: "2026-11-15",
      },
    ],
    topAssets: [],
    cashflow: {
      months: [{ label: "آذر ۱۴۰۵", start: "2026-11-22", incomeToman: 0, expenseToman: 15_000_000, netToman: -15_000_000 }],
      currentMonth: { label: "آذر ۱۴۰۵", start: "2026-11-22", incomeToman: 0, expenseToman: 8_000_000, netToman: -8_000_000, daysElapsed: 10, daysInMonth: 30 },
      avgMonthlyIncomeToman: 0,
      avgMonthlyExpenseToman: 25_000_000,
      savingsRatePct: null,
    },
    categories: { currentMonth: [], trends: [], incomeCurrentMonth: [] },
    budgets: [
      {
        name: "مخارج ماهانه",
        limitToman: 25_000_000,
        spentToman: 8_000_000,
        periodStart: "2026-11-22",
        periodEnd: "2026-12-21",
        usagePct: 32,
        projectedToman: 24_000_000,
        projectedPct: 96,
        daysLeft: 20,
        exhaustDate: null,
        status: "ok",
      },
    ],
    budgetDetails: [
      {
        id: "bud-1",
        name: "جهیزیه و خانه",
        tag: "جهیزیه",
        periodStart: "2026-11-01",
        periodEnd: "2027-03-01",
        limitToman: 100_000_000,
        spentToman: 0,
        items: [{ id: "bi-1", title: "جاروبرقی", tag: "جاروبرقی", amountToman: 12_000_000, spentToman: 0 }],
      },
    ],
    events: [],
    plannedOutflows: [{ id: "pl-1", title: "اجاره خانه", plannedDate: "2026-12-10", amountToman: 10_000_000, recurrence: "monthly", status: "pending" }],
    purchaseDecisions: [],
    debts: [],
    receivables: [],
    obligations: {
      next30Toman: 10_000_000,
      overdue: { count: 0, toman: 0 },
      upcoming: [{ date: "2026-12-10", title: "قسط وام", toman: 10_000_000, kind: "installment" }],
      monthly: [{ label: "آذر ۱۴۰۵", totalToman: 10_000_000, installment: 10_000_000, premium: 0, subscription: 0 }],
    },
    projection: [{ month: "آذر ۱۴۰۵", inflowToman: 0, outflowToman: 20_000_000, netToman: -20_000_000, cumulativeToman: 180_000_000, deficit: false }],
    goals: [{ name: "صندوق سفر", targetToman: 30_000_000, savedToman: 10_000_000, progressPct: 33, targetDate: null, status: "active" }],
    funds: [{ name: "صندوق اضطراری", kind: "emergency", targetToman: 100_000_000, savedToman: 60_000_000 }],
    recurring: [],
    dataQuality: { unreviewedImports: 0, reconcileMismatches: 0, uncategorizedSharePct: 5, transactionsLast30: 20 },
    findings: [],
    ...overrides,
  };
}

test("سناریو ۱: کاربر بیکار بدون درآمد و خرید خارج از بودجه — بررسی اثر بر ذخایر و Runway", () => {
  const res = evaluatePurchase({ title: "ماشین لباسشویی", estimatedToman: 30_000_000, urgency: "medium" }, makeSnapshot());
  assert.equal(res.budgetCheck.alreadyRegistered, false);
  assert.equal(res.dataHealth.activeMonthlyIncomeToman, 0);
  assert.ok(res.liquidityImpact.runwayBeforeMonths != null && res.liquidityImpact.runwayAfterMonths != null);
  assert.ok(res.liquidityImpact.runwayAfterMonths! < res.liquidityImpact.runwayBeforeMonths!);
  assert.equal(res.verdict, "defer");
});

test("سناریو ۲: خرید ضروری با خرابی وسیله فعلی و امکان تعمیر یا گزینه ارزان‌تر", () => {
  const res = evaluatePurchase(
    {
      title: "ماشین لباسشویی",
      estimatedToman: 35_000_000,
      urgency: "critical",
      currentItemBroken: true,
      repairCostToman: 5_000_000,
      cheaperAlternativeToman: 20_000_000,
    },
    makeSnapshot(),
  );
  assert.equal(res.necessityAnalysis.isEssential, true);
  assert.equal(res.necessityAnalysis.repairViable, true);
  assert.equal(res.verdict, "buy_cheaper_or_repair");
});

test("سناریو ۳: خرید اختیاری سنگین که نقدینگی را تهدید می‌کند — توصیه به عدم خرید یا تعویق", () => {
  const res = evaluatePurchase(
    { title: "گوشی پرچمدار", estimatedToman: 160_000_000, urgency: "low" },
    makeSnapshot(),
  );
  assert.equal(res.verdict, "do_not_buy");
  assert.ok(res.liquidityImpact.runwayAfterMonths != null && res.liquidityImpact.runwayAfterMonths < 2.5);
});

test("سناریو ۴: چند کیف‌پول USDT و USDC — اولویت‌بندی صرافی ایرانی قبل از کیف‌پول گرم و سرد با محاسبه کارمزد", () => {
  const res = evaluatePurchase({ title: "لپ‌تاپ کاری", estimatedToman: 130_000_000, urgency: "high" }, makeSnapshot());
  assert.equal(res.fundingPlan.needsStablecoinSale, true);
  assert.equal(res.fundingPlan.availableStablecoins.length, 3);
  const stableSteps = res.fundingPlan.steps.filter((st) => st.isStablecoinSale);
  // باید ابتدا تتر بیت‌پین (صرافی با spendFrom) و سپس USDC آربیتروم (کیف‌پول گرم کم‌کارمزد) انتخاب شوند، نه لجر سرد ERC20
  assert.equal(stableSteps[0].accountId, "ex-usdt");
  assert.equal(stableSteps[1].accountId, "hot-usdc-arb");
  assert.ok(res.fundingPlan.totalEstimatedFeeToman > 0);
  assert.ok(res.fundingPlan.remainingStablecoinUsd > 0);
});

test("سناریو ۵: برنامه جریان نقدی ناقص — اعلام محدودیت و خودداری از توصیه قطعی فروش دارایی", () => {
  const incompleteSnap = makeSnapshot({
    budgets: [],
    budgetDetails: [],
    plannedOutflows: [],
    projection: [],
    cashflow: {
      months: [],
      currentMonth: { label: "آذر ۱۴۰۵", start: "2026-11-22", incomeToman: 0, expenseToman: 0, netToman: 0, daysElapsed: 10, daysInMonth: 30 },
      avgMonthlyIncomeToman: 0,
      avgMonthlyExpenseToman: 0,
      savingsRatePct: null,
    },
  });
  const res = evaluatePurchase({ title: "ماشین لباسشویی", estimatedToman: 30_000_000, urgency: "medium" }, incompleteSnap);
  assert.equal(res.dataHealth.cashflowStatus, "incomplete");
  assert.equal(res.dataHealth.confidence, "low");
  assert.equal(res.dataHealth.canRecommendAssetSale, false);
  assert.equal(res.verdict, "insufficient_data");
});

test("سناریو ۶: خرید قبلاً در بودجه ثبت شده است — شناسایی و جلوگیری از ثبت تکراری", () => {
  const res = evaluatePurchase({ title: "جاروبرقی", estimatedToman: 12_000_000, urgency: "medium" }, makeSnapshot());
  assert.equal(res.budgetCheck.alreadyRegistered, true);
  assert.equal(res.budgetCheck.matchType, "budget_item");
  assert.equal(res.actions.canAddToBudget, false);
});

test("سناریو ۷: قیمت کالا مشخص نیست — عدم حدس عدد و بازگشت verdict=insufficient_data", () => {
  const res = evaluatePurchase({ title: "ماشین لباسشویی", estimatedToman: null, urgency: "medium" }, makeSnapshot());
  assert.equal(res.estimatedToman, null);
  assert.equal(res.verdict, "insufficient_data");
  assert.equal(res.actions.canAddToBudget, false);
  assert.equal(res.actions.canSaveForLater, true);
});

test("سناریو ۸: نرخ تبدیل یا موجودی کیف‌پول قدیمی است — هشدار تازگی داده و کاهش سطح اطمینان", () => {
  const staleSnap = makeSnapshot({
    fx: {
      rate: 90_000,
      source: "fallback",
      effectiveDate: "2026-10-01",
      lastUpdatedAt: "2026-10-01T00:00:00.000Z",
      isPlaceholder: true,
      isStale: true,
    },
  });
  const res = evaluatePurchase({ title: "یخچال", estimatedToman: 40_000_000, urgency: "high" }, staleSnap);
  assert.equal(res.dataHealth.fxIsStale, true);
  assert.equal(res.dataHealth.fxIsEstimated, true);
  assert.equal(res.dataHealth.canRecommendAssetSale, false);
  assert.ok(res.dataHealth.stalenessWarnings.length > 0);
});
