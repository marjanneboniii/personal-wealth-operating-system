import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { journalEntries } from "@/db/schema";
import { getAnalyticsSummary } from "@/features/analytics/service";
import { getPortfolioValuation } from "@/features/portfolio/service";
import { listDebts, listFunds, listGoals } from "@/features/planning/service";
import { JALALI_MONTHS, recentJalaliMonths, todayIso, toJalali } from "@/lib/format";
import { isStablecoinSymbol } from "@/lib/stablecoins";
import type { FinancialSnapshot } from "./snapshot";

const round = (v: number) => (Number.isFinite(v) ? Math.round(v) : 0);
const pct = (part: number, total: number) =>
  total > 0 && Number.isFinite(part) ? Math.round((part / total) * 1000) / 10 : 0;

/* ------------------------------------------------------------------ */
/* 1. Wealth Strategy Agent                                            */
/* ------------------------------------------------------------------ */

export type AllocationBucket = {
  key: "emergency_cash" | "convertible_liquidity" | "inflation_hedge" | "growth_investments" | "real_assets";
  label: string;
  currentToman: number;
  currentPct: number;
  targetPct: number;
  deltaPct: number;
  deltaToman: number;
  action: "hold" | "increase" | "reduce";
};

export type WealthStrategyReport = {
  asOf: string;
  netWorthToman: number;
  totalAssetsToman: number;
  totalDebtToman: number;
  assetToDebtRatio: number | null;
  liquidityTiers: {
    liquidBankToman: number;
    convertibleToman: number;
    investedFinancialToman: number;
    illiquidPhysicalToman: number;
  };
  runwayMonths: number | null;
  emergencyTargetToman: number;
  emergencyGapToman: number;
  usdDependencyPct: number;
  concentrationAlerts: string[];
  allocations: AllocationBucket[];
  rebalanceSummary: {
    needed: boolean;
    methodComparison: string;
    topOverweight: string | null;
    topUnderweight: string | null;
  };
  strategicPriorities: string[];
};

export function computeWealthStrategy(s: FinancialSnapshot): WealthStrategyReport {
  const totalAssets = Math.max(0, s.netWorth.totalAssetsToman);
  const totalDebt = Math.max(0, s.netWorth.totalDebtToman);
  const liquidBank = Math.max(0, s.netWorth.availableCashToman);
  const convertible = Math.max(0, s.netWorth.convertibleToman);

  let physicalToman = 0;
  let goldToman = 0;
  let growthToman = 0;
  let usdLinkedToman = convertible;

  for (const c of s.netWorth.byClass) {
    const name = c.name.toLowerCase();
    if (name.includes("ملک") || name.includes("خودرو") || name.includes("فیزیکی") || name.includes("property") || name.includes("vehicle")) {
      physicalToman += c.valueToman;
    } else if (name.includes("طلا") || name.includes("سکه") || name.includes("gold")) {
      goldToman += c.valueToman;
      usdLinkedToman += c.valueToman;
    } else if (name.includes("رمزارز") || name.includes("crypto") || name.includes("سهام") || name.includes("stock") || name.includes("صندوق") || name.includes("fund")) {
      growthToman += c.valueToman;
      if (name.includes("رمزارز") || name.includes("crypto") || name.includes("خارجی")) {
        usdLinkedToman += c.valueToman;
      }
    }
  }

  const investedFinancial = Math.max(0, totalAssets - liquidBank - convertible - physicalToman);
  const assetToDebtRatio = totalDebt > 0 ? Math.round((totalAssets / totalDebt) * 100) / 100 : null;

  const monthlyBurn = Math.max(s.cashflow.avgMonthlyExpenseToman, s.cashflow.currentMonth.expenseToman, 1);
  const isUnemployed = s.employment?.status === "unemployed" || s.employment?.status === "temporary_contract";
  const desiredEmergencyMonths = isUnemployed ? 6 : s.financialProfile?.riskTolerance === "aggressive" ? 3 : 4;
  const emergencyTargetToman = Math.max(
    s.financialProfile?.emergencyCashFloorToman ?? 0,
    round(monthlyBurn * desiredEmergencyMonths),
  );
  const totalReachable = liquidBank + convertible;
  const runwayMonths = monthlyBurn > 0 ? Math.round((totalReachable / monthlyBurn) * 10) / 10 : null;
  const emergencyGapToman = Math.max(0, emergencyTargetToman - totalReachable);

  // Dynamic target allocation % based on user's employment, debt, and risk appetite
  const risk = s.financialProfile?.riskTolerance ?? "moderate";
  const debtRatio = totalAssets > 0 ? totalDebt / totalAssets : 0;
  let targetEmergencyPct = totalAssets > 0 ? Math.min(35, Math.max(8, round((emergencyTargetToman / totalAssets) * 100))) : 20;
  let targetConvertiblePct = isUnemployed ? 18 : risk === "conservative" ? 15 : 12;
  let targetGoldPct = risk === "conservative" ? 25 : 18;
  let targetGrowthPct = risk === "aggressive" ? 40 : risk === "conservative" ? 20 : 30;
  if (debtRatio > 0.35) {
    targetGrowthPct = Math.max(12, targetGrowthPct - 10);
    targetEmergencyPct = Math.min(38, targetEmergencyPct + 5);
  }
  const targetRealPct = Math.max(0, 100 - (targetEmergencyPct + targetConvertiblePct + targetGoldPct + targetGrowthPct));

  const buckets: Array<Omit<AllocationBucket, "currentPct" | "deltaPct" | "deltaToman" | "action">> = [
    { key: "emergency_cash", label: "نقدینگی بانکی و اضطراری", currentToman: liquidBank, targetPct: targetEmergencyPct },
    { key: "convertible_liquidity", label: "استیبل‌کوین و صرافی", currentToman: convertible, targetPct: targetConvertiblePct },
    { key: "inflation_hedge", label: "طلا و پوشش تورم", currentToman: goldToman, targetPct: targetGoldPct },
    { key: "growth_investments", label: "سرمایه‌گذاری رشد (رمزارز/سهام/صندوق)", currentToman: growthToman, targetPct: targetGrowthPct },
    { key: "real_assets", label: "دارایی‌های فیزیکی (ملک/خودرو)", currentToman: physicalToman, targetPct: targetRealPct },
  ];

  const allocations: AllocationBucket[] = buckets.map((b) => {
    const currentPct = pct(b.currentToman, totalAssets);
    const deltaPct = Math.round((b.targetPct - currentPct) * 10) / 10;
    const deltaToman = round((deltaPct / 100) * totalAssets);
    const action: AllocationBucket["action"] =
      Math.abs(deltaPct) < 3 ? "hold" : deltaPct > 0 ? "increase" : "reduce";
    return { ...b, currentPct, deltaPct, deltaToman, action };
  });

  const concentrationAlerts: string[] = [];
  for (const a of s.topAssets) {
    const share = pct(a.valueToman, totalAssets);
    if (share >= 35) {
      concentrationAlerts.push(`تمرکز بالا روی «${a.name}» (${share.toLocaleString("fa-IR")}٪ از کل دارایی‌ها)`);
    }
  }
  const usdDependencyPct = pct(usdLinkedToman, totalAssets);
  if (usdDependencyPct >= 75) {
    concentrationAlerts.push(`وابستگی ${usdDependencyPct.toLocaleString("fa-IR")}٪ ثروت به نرخ دلار و دارایی‌های ارزی`);
  }
  if (emergencyGapToman > 0) {
    concentrationAlerts.push(`ذخیره اضطراری ${emergencyGapToman.toLocaleString("fa-IR")} تومان کمتر از هدف ${desiredEmergencyMonths} ماهه است.`);
  }

  const overweight = allocations.filter((a) => a.deltaPct <= -5).sort((a, b) => a.deltaPct - b.deltaPct)[0] ?? null;
  const underweight = allocations.filter((a) => a.deltaPct >= 5).sort((a, b) => b.deltaPct - a.deltaPct)[0] ?? null;
  const needed = Boolean(overweight || underweight);

  const strategicPriorities: string[] = [];
  if (s.obligations.overdue.count > 0) {
    strategicPriorities.push(`تسویه فوری ${s.obligations.overdue.count.toLocaleString("fa-IR")} تعهد معوق به مبلغ ${s.obligations.overdue.toman.toLocaleString("fa-IR")} تومان.`);
  }
  if (emergencyGapToman > 0) {
    strategicPriorities.push(`تکمیل ذخیره نقدینگی و اضطراری تا سقف ${emergencyTargetToman.toLocaleString("fa-IR")} تومان پیش از سرمایه‌گذاری پرریسک جدید.`);
  }
  if (overweight && underweight) {
    strategicPriorities.push(`اصلاح ترکیب پرتفوی: کاهش وزن «${overweight.label}» یا هدایت جریان ورودی جدید به «${underweight.label}».`);
  }
  if (strategicPriorities.length === 0) {
    strategicPriorities.push("توازن فعلی ثروت مناسب است؛ جریان پس‌انداز ماهانه را مطابق اهداف بلندمدت تخصیص دهید.");
  }

  return {
    asOf: s.asOf,
    netWorthToman: s.netWorth.netWorthToman,
    totalAssetsToman: totalAssets,
    totalDebtToman: totalDebt,
    assetToDebtRatio,
    liquidityTiers: {
      liquidBankToman: liquidBank,
      convertibleToman: convertible,
      investedFinancialToman: investedFinancial,
      illiquidPhysicalToman: physicalToman,
    },
    runwayMonths,
    emergencyTargetToman,
    emergencyGapToman,
    usdDependencyPct,
    concentrationAlerts,
    allocations,
    rebalanceSummary: {
      needed,
      methodComparison:
        s.cashflow.currentMonth.netToman > 0
          ? "با توجه به مازاد نقدی ماهانه، اصلاح ترکیب پرتفوی از طریق سرمایه‌گذاری جدید (بدون کارمزد فروش و تحقق سود) کم‌هزینه‌تر از فروش دارایی است."
          : "در نبود مازاد ماهانه، تعدیل تدریجی دارایی‌های با وزن بیش‌ازحد و انتقال به ذخیره نقدینگی پیشنهاد می‌شود.",
      topOverweight: overweight ? `${overweight.label} (+${Math.abs(overweight.deltaPct).toLocaleString("fa-IR")}٪ مازاد)` : null,
      topUnderweight: underweight ? `${underweight.label} (${underweight.deltaPct.toLocaleString("fa-IR")}٪ کسری)` : null,
    },
    strategicPriorities,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Advanced Portfolio Intelligence (Dual-Currency USD & Toman)      */
/* ------------------------------------------------------------------ */

export type PortfolioHoldingAnalysis = {
  symbol: string;
  name: string;
  market: "crypto" | "stablecoin" | "gold" | "foreign_stock" | "iran_market" | "physical" | "cash";
  marketLabel: string;
  sharePct: number;
  usdValue: number;
  usdCostBasis: number;
  usdPnl: number;
  usdReturnPct: number | null;
  tomanValue: number;
  tomanCostBasis: number;
  tomanPnl: number;
  tomanReturnPct: number | null;
  /** Decomposition: pure asset price change vs FX rate effect */
  assetPriceEffectToman: number;
  fxRateEffectToman: number;
  explanation: string;
};

export type AdvancedPortfolioReport = {
  asOf: string;
  rateIrtPerUsd: number;
  totalValueUsd: number;
  totalValueToman: number;
  totalUnrealizedPnlUsd: number;
  totalUnrealizedPnlToman: number;
  adjustedReturnPct: string | null;
  riskScore: string;
  largestAssetSymbol: string | null;
  largestAssetPct: number;
  maxDrawdownPct: number;
  marketBreakdown: Array<{ market: string; label: string; valueToman: number; sharePct: number }>;
  holdings: PortfolioHoldingAnalysis[];
  benchmarks: Array<{ symbol: string; name: string; portfolioReturnPct: string; benchmarkReturnPct: string; differencePct: string }>;
  recommendations: string[];
};

function classifyMarket(symbol: string, className: string, name = ""): { market: PortfolioHoldingAnalysis["market"]; label: string } {
  const sym = symbol.trim().toUpperCase();
  const cls = className.toLowerCase();
  const nm = name.toLowerCase();
  if (isStablecoinSymbol(sym) || cls.includes("استیبل") || cls.includes("stable")) {
    return { market: "stablecoin", label: "استیبل‌کوین" };
  }
  if (["XAUT", "PAXG", "GOLD", "EMAMI", "BAHAR", "NIM", "ROB"].includes(sym) || cls.includes("طلا") || cls.includes("سکه")) {
    return { market: "gold", label: "طلا و سکه" };
  }
  if (
    /^[0-9۰-۹]{2,4}$/.test(symbol.trim()) ||
    /ملک|املاک|خانه|آپارتمان|زمین|خودرو|ماشین|پراید|پژو|سمند|دنا|تیبا|کوییک|ساینا|تارا|شاهین|فیزیکی|property|vehicle/.test(`${cls} ${nm}`)
  ) {
    return { market: "physical", label: "دارایی فیزیکی" };
  }
  if (cls.includes("سهام خارجی") || cls.includes("آمریکا") || ["NVDA", "AAPL", "TSLA", "MSFT", "AMZN", "SPY", "QQQ"].includes(sym)) {
    return { market: "foreign_stock", label: "سهام خارجی و توکنیزه" };
  }
  if (cls.includes("بورس") || cls.includes("صندوق") || cls.includes("سپرده") || cls.includes("ایران")) {
    return { market: "iran_market", label: "بازار سرمایه ایران و صندوق‌ها" };
  }
  if (cls.includes("نقد") || sym === "IRT" || sym === "IRR" || sym === "USD") {
    return { market: "cash", label: "نقد و ارز" };
  }
  return { market: "crypto", label: "رمزارز" };
}

export async function computeAdvancedPortfolioIntelligence(
  userId: string,
  s: FinancialSnapshot,
): Promise<AdvancedPortfolioReport> {
  const [valuation, analytics] = await Promise.all([
    getPortfolioValuation(undefined, userId),
    getAnalyticsSummary(userId).catch(() => null),
  ]);

  const rate = Number(valuation.currentFxRate) || s.usdToToman || 1;
  const items = valuation.assetValuations ?? [];
  const totalToman = items.reduce((sum, a) => sum + Math.max(0, Number(a.currentValueToman) || 0), 0);
  const totalUsd = Number(valuation.totalNetWorth) || 0;

  const marketTotals = new Map<string, { label: string; valueToman: number }>();
  const holdings: PortfolioHoldingAnalysis[] = items
    .filter((a) => Number(a.currentValueToman) > 0)
    .map((a) => {
      const usdVal = Number(a.currentValue) || 0;
      const usdCost = Number(a.costBasis) || 0;
      const usdPnl = Number(a.unrealizedPnl) || 0;
      const tomanVal = round(Number(a.currentValueToman) || usdVal * rate);
      const tomanCost = round(Number(a.costBasisToman) || usdCost * rate);
      const tomanPnl = round(Number(a.unrealizedPnlToman) || tomanVal - tomanCost);
      const usdReturnPct = usdCost > 0 ? Math.round((usdPnl / usdCost) * 1000) / 10 : null;
      const tomanReturnPct = tomanCost > 0 ? Math.round((tomanPnl / tomanCost) * 1000) / 10 : null;

      // Decompose Toman P&L into pure asset price effect (evaluated at current rate) vs FX rate effect
      const assetPriceEffectToman = round(usdPnl * rate);
      const fxRateEffectToman = round(tomanPnl - assetPriceEffectToman);

      const { market, label } = classifyMarket(a.symbol, a.className, a.name);
      const prevM = marketTotals.get(market) ?? { label, valueToman: 0 };
      prevM.valueToman += tomanVal;
      marketTotals.set(market, prevM);

      let explanation = "عملکرد متعادل دلاری و تومانی.";
      if (usdReturnPct != null && tomanReturnPct != null) {
        if (usdReturnPct < 0 && tomanReturnPct > 0) {
          explanation = "بازدهی دلاری منفی است، اما رشد نرخ دلار باعث مثبت شدن بازدهی تومانی شده است.";
        } else if (usdReturnPct > 5) {
          explanation = "رشد واقعی قیمت دارایی به دلار مثبت بوده و اثر نرخ ارز هم آن را تقویت کرده است.";
        } else if (usdReturnPct < -10) {
          explanation = "افت قیمتی دارایی به دلار قابل‌توجه است؛ نیازمند بررسی بنیادین و سهم از پرتفوی.";
        }
      }

      return {
        symbol: a.symbol,
        name: a.name,
        market,
        marketLabel: label,
        sharePct: pct(tomanVal, totalToman),
        usdValue: Math.round(usdVal * 100) / 100,
        usdCostBasis: Math.round(usdCost * 100) / 100,
        usdPnl: Math.round(usdPnl * 100) / 100,
        usdReturnPct,
        tomanValue: tomanVal,
        tomanCostBasis: tomanCost,
        tomanPnl,
        tomanReturnPct,
        assetPriceEffectToman,
        fxRateEffectToman,
        explanation,
      };
    })
    .sort((a, b) => b.tomanValue - a.tomanValue);

  const marketBreakdown = Array.from(marketTotals.entries())
    .map(([market, v]) => ({
      market,
      label: v.label,
      valueToman: round(v.valueToman),
      sharePct: pct(v.valueToman, totalToman),
    }))
    .sort((a, b) => b.valueToman - a.valueToman);

  const recommendations: string[] = [];
  const largest = holdings[0] ?? null;
  if (largest && largest.sharePct >= 35) {
    recommendations.push(`سهم «${largest.name}» (${largest.sharePct.toLocaleString("fa-IR")}٪) بالاست؛ در خریدهای جدید وزن سایر بازارها را افزایش دهید.`);
  }
  const laggards = holdings.filter((h) => h.usdReturnPct != null && h.usdReturnPct <= -15 && h.sharePct >= 5);
  for (const lag of laggards.slice(0, 2)) {
    recommendations.push(`«${lag.name}» بازدهی دلاری ${lag.usdReturnPct?.toLocaleString("fa-IR")}٪ دارد؛ بررسی کنید آیا نگهداری آن با افق سرمایه‌گذاری شما هم‌خوانی دارد یا خیر.`);
  }
  if (analytics?.growth.calculationStatus === "missing_data") {
    recommendations.push("برای محاسبه دقیق TWR و افت سرمایه (Drawdown) تاریخی، ثبت منظم اسنپ‌شات پرتفوی توصیه می‌شود.");
  }

  return {
    asOf: valuation.valuationDate,
    rateIrtPerUsd: round(rate),
    totalValueUsd: Math.round(totalUsd * 100) / 100,
    totalValueToman: round(totalToman),
    totalUnrealizedPnlUsd: Math.round(Number(valuation.totalUnrealizedPnl ?? 0) * 100) / 100,
    totalUnrealizedPnlToman: round(Number(valuation.totalUnrealizedPnlToman ?? 0)),
    adjustedReturnPct: analytics?.growth.calculationStatus === "missing_data" ? null : analytics?.growth.adjustedWealthReturnPercentage ?? null,
    riskScore: analytics?.risk.riskScore ?? "moderate",
    largestAssetSymbol: analytics?.risk.largestAssetSymbol ?? largest?.symbol ?? null,
    largestAssetPct: Number(analytics?.risk.largestAssetPercentage ?? largest?.sharePct ?? 0),
    maxDrawdownPct: Number(analytics?.risk.maxDrawdownPercentage ?? 0),
    marketBreakdown,
    holdings: holdings.slice(0, 25),
    benchmarks: (analytics?.benchmarks ?? []).map((b) => ({
      symbol: b.symbol,
      name: b.name,
      portfolioReturnPct: b.portfolioReturnPercentage,
      benchmarkReturnPct: b.benchmarkReturnPercentage,
      differencePct: b.alphaPercentage,
    })),
    recommendations,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Debt Optimization Agent                                          */
/* ------------------------------------------------------------------ */

export type DebtStrategyComparison = {
  strategy: "avalanche" | "snowball" | "current_schedule" | "partial_payoff" | "hold_usd_pay_installments";
  title: string;
  totalPaymentToman: number;
  financingCostToman: number;
  estimatedMonthsToFree: number;
  monthlyPressureToman: number;
  freedCapitalToman: number;
  riskLevel: "low" | "medium" | "high";
  summary: string;
};

export type DebtOptimizationReport = {
  asOf: string;
  totalOutstandingToman: number;
  interestBearingToman: number;
  zeroInterestToman: number;
  monthlyObligationsToman: number;
  debtToLiquidRatio: number | null;
  canAffordNewLoan: boolean;
  newLoanCapacityNote: string;
  prioritizedDebts: Array<{
    title: string;
    creditor: string;
    outstandingToman: number;
    interestRatePct: number;
    monthlyInstallmentToman: number;
    overdueCount: number;
    priorityReason: string;
  }>;
  strategies: DebtStrategyComparison[];
  recommendedStrategy: DebtStrategyComparison["strategy"];
  recommendationReason: string;
};

export function computeDebtOptimization(
  s: FinancialSnapshot,
  extraMonthlyPaymentToman = 0,
): DebtOptimizationReport {
  const debts = s.debts.filter((d) => d.outstandingToman > 0 || d.overdueCount > 0);
  const totalOutstanding = debts.reduce((sum, d) => sum + d.outstandingToman, 0);
  const interestBearing = debts.filter((d) => (d.interestRatePct ?? 0) > 0).reduce((sum, d) => sum + d.outstandingToman, 0);
  const zeroInterest = Math.max(0, totalOutstanding - interestBearing);

  const monthlyObligations = debts.reduce((sum, d) => sum + (d.installmentToman ?? d.nextDueToman ?? 0), 0);
  const reachable = s.netWorth.availableCashToman + s.netWorth.convertibleToman;
  const debtToLiquidRatio = reachable > 0 ? Math.round((totalOutstanding / reachable) * 100) / 100 : null;

  const avgIncome = Math.max(s.employment?.activeMonthlyIncomeToman ?? 0, s.cashflow.avgMonthlyIncomeToman);
  const avgExpense = Math.max(s.cashflow.avgMonthlyExpenseToman, s.cashflow.currentMonth.expenseToman);
  const freeMonthly = avgIncome - avgExpense - monthlyObligations;
  const canAffordNewLoan = avgIncome > 0 && freeMonthly > avgIncome * 0.15;
  const newLoanCapacityNote =
    avgIncome <= 0
      ? "با توجه به نبود درآمد فعال مستمر، دریافت وام جدید فشار ریسک نقدینگی را بالا می‌برد."
      : canAffordNewLoan
        ? `مازاد ماهانه حدود ${round(freeMonthly).toLocaleString("fa-IR")} تومان است و امکان پذیرش تعهد قسط جدید محدود وجود دارد.`
        : "تعهدات فعلی بخش عمده جریان آزاد ماهانه را مصرف می‌کنند؛ دریافت وام جدید توصیه نمی‌شود.";

  const prioritizedDebts = [...debts]
    .map((d) => {
      const rate = d.interestRatePct ?? 0;
      const inst = d.installmentToman ?? d.nextDueToman ?? 0;
      const priorityReason =
        d.overdueCount > 0
          ? "دارای قسط معوق (جلوگیری از جریمه دیرکرد)"
          : rate >= 20
            ? `نرخ بهره بالا (${rate.toLocaleString("fa-IR")}٪)`
            : rate > 0
              ? `بدهی بهره‌دار (${rate.toLocaleString("fa-IR")}٪)`
              : "بدون بهره (نگهداری طبق سررسید به نفع نقدینگی است)";
      return {
        title: d.title,
        creditor: d.creditor,
        outstandingToman: d.outstandingToman,
        interestRatePct: rate,
        monthlyInstallmentToman: inst,
        overdueCount: d.overdueCount,
        priorityReason,
      };
    })
    .sort((a, b) => b.overdueCount - a.overdueCount || b.interestRatePct - a.interestRatePct || a.outstandingToman - b.outstandingToman);

  // Estimate financing costs across the 5 strategies
  const avgRate =
    totalOutstanding > 0
      ? debts.reduce((sum, d) => sum + d.outstandingToman * (d.interestRatePct ?? 0), 0) / totalOutstanding
      : 0;
  const baseMonths = monthlyObligations > 0 ? Math.max(1, Math.ceil(totalOutstanding / monthlyObligations)) : 12;
  const baseInterest = round(totalOutstanding * (avgRate / 100) * (baseMonths / 24));
  const extra = Math.max(0, extraMonthlyPaymentToman, Math.max(0, round(freeMonthly * 0.5)));

  const avMonths = monthlyObligations + extra > 0 ? Math.max(1, Math.ceil(totalOutstanding / (monthlyObligations + extra))) : baseMonths;
  const avInterest = round(baseInterest * (avMonths / Math.max(1, baseMonths)) * 0.85);

  const sbMonths = monthlyObligations + extra > 0 ? Math.max(1, Math.ceil(totalOutstanding / (monthlyObligations + extra))) : baseMonths;
  const sbInterest = round(baseInterest * (sbMonths / Math.max(1, baseMonths)) * 0.93);

  const emergencyFloor = s.financialProfile?.emergencyCashFloorToman ?? round(avgExpense * 3);
  const deployableBank = Math.max(0, s.netWorth.availableCashToman - emergencyFloor);
  const partialPayAmount = Math.min(totalOutstanding, deployableBank);
  const partialRemaining = Math.max(0, totalOutstanding - partialPayAmount);
  const partialMonths = monthlyObligations > 0 ? Math.max(0, Math.ceil(partialRemaining / monthlyObligations)) : 0;
  const partialInterest = round(baseInterest * (partialRemaining / Math.max(1, totalOutstanding)));

  const strategies: DebtStrategyComparison[] = [
    {
      strategy: "avalanche",
      title: "روش بهمن (Avalanche — بالاترین نرخ بهره اول)",
      totalPaymentToman: totalOutstanding + avInterest,
      financingCostToman: avInterest,
      estimatedMonthsToFree: avMonths,
      monthlyPressureToman: monthlyObligations + extra,
      freedCapitalToman: Math.max(0, baseInterest - avInterest),
      riskLevel: extra > freeMonthly && avgIncome > 0 ? "medium" : "low",
      summary: "تمام پرداخت مازاد روی گران‌ترین بدهی متمرکز می‌شود و کمترین هزینه مالی را دارد.",
    },
    {
      strategy: "snowball",
      title: "روش گلوله برفی (Snowball — کوچک‌ترین بدهی اول)",
      totalPaymentToman: totalOutstanding + sbInterest,
      financingCostToman: sbInterest,
      estimatedMonthsToFree: sbMonths,
      monthlyPressureToman: monthlyObligations + extra,
      freedCapitalToman: Math.max(0, baseInterest - sbInterest),
      riskLevel: "low",
      summary: "با بستن سریع‌تر بدهی‌های کوچک، اقساط ماهانه زودتر آزاد می‌شوند.",
    },
    {
      strategy: "current_schedule",
      title: "ادامه طبق برنامه فعلی اقساط",
      totalPaymentToman: totalOutstanding + baseInterest,
      financingCostToman: baseInterest,
      estimatedMonthsToFree: baseMonths,
      monthlyPressureToman: monthlyObligations,
      freedCapitalToman: 0,
      riskLevel: monthlyObligations > avgIncome && avgIncome > 0 ? "high" : "low",
      summary: "بدون فشار اضافه به نقدینگی؛ مناسب برای بدهی‌های با نرخ پایین یا قرض‌الحسنه.",
    },
    {
      strategy: "partial_payoff",
      title: "تسویه بخشی از بدهی با نقدینگی مازاد بانکی",
      totalPaymentToman: totalOutstanding + partialInterest,
      financingCostToman: partialInterest,
      estimatedMonthsToFree: partialMonths,
      monthlyPressureToman: partialRemaining > 0 ? monthlyObligations : 0,
      freedCapitalToman: Math.max(0, baseInterest - partialInterest),
      riskLevel: deployableBank > 0 ? "low" : "medium",
      summary:
        partialPayAmount > 0
          ? `استفاده از ${partialPayAmount.toLocaleString("fa-IR")} تومان مازاد بانکی بدون دست‌زدن به ذخیره اضطراری.`
          : "در حال حاضر نقدینگی مازاد بالای کف اضطراری برای تسویه زودهنگام وجود ندارد.",
    },
    {
      strategy: "hold_usd_pay_installments",
      title: "حفظ دارایی دلاری و پرداخت تدریجی اقساط",
      totalPaymentToman: totalOutstanding + baseInterest,
      financingCostToman: baseInterest,
      estimatedMonthsToFree: baseMonths,
      monthlyPressureToman: monthlyObligations,
      freedCapitalToman: 0,
      riskLevel: s.netWorth.availableCashToman < monthlyObligations ? "medium" : "low",
      summary: "حفظ سپر تورمی استیبل‌کوین‌ها و تبدیل به‌موقع (JIT) فقط به اندازه کسری اقساط تومانی.",
    },
  ];

  const hasHighRateDebt = prioritizedDebts.some((d) => d.interestRatePct >= 22);
  const recommendedStrategy: DebtStrategyComparison["strategy"] =
    prioritizedDebts.length === 0
      ? "current_schedule"
      : hasHighRateDebt && deployableBank > 0
        ? "partial_payoff"
        : hasHighRateDebt
          ? "avalanche"
          : s.netWorth.convertibleToman > 0
            ? "hold_usd_pay_installments"
            : "current_schedule";

  const recommendationReason =
    recommendedStrategy === "partial_payoff"
      ? "بدهی با نرخ بهره بالا وجود دارد و نقدینگی بانکی مازاد بر کف اضطراری می‌تواند هزینه بهره را کاهش دهد."
      : recommendedStrategy === "avalanche"
        ? "تمرکز پرداخت اضافه روی بدهی با بیشترین نرخ بهره، کمترین هزینه کل را ایجاد می‌کند."
        : recommendedStrategy === "hold_usd_pay_installments"
          ? "نرخ بدهی‌ها پایین‌تر از ریسک تورمی است؛ حفظ دارایی دلاری و پرداخت منظم اقساط به‌صرفه‌تر است."
          : "ادامه برنامه فعلی با کمترین فشار نقدینگی همراه است.";

  return {
    asOf: s.asOf,
    totalOutstandingToman: totalOutstanding,
    interestBearingToman: interestBearing,
    zeroInterestToman: zeroInterest,
    monthlyObligationsToman: monthlyObligations,
    debtToLiquidRatio,
    canAffordNewLoan,
    newLoanCapacityNote,
    prioritizedDebts,
    strategies,
    recommendedStrategy,
    recommendationReason,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Smart Financing Agent                                            */
/* ------------------------------------------------------------------ */

export type FinancingOption = {
  method: "bank_cash" | "stablecoin_sale" | "other_asset_sale" | "sayad_cheque" | "installments_bnpl" | "hybrid_split";
  title: string;
  feasible: boolean;
  upfrontToman: number;
  installmentCount: number;
  installmentAmountToman: number;
  extraFeeOrInterestToman: number;
  totalFinalCostToman: number;
  monthlyPressureToman: number;
  assetSoldToman: number;
  newDebtCreatedToman: number;
  emergencyBufferAfterToman: number;
  riskLevel: "low" | "medium" | "high";
  notes: string;
};

export type SmartFinancingReport = {
  title: string;
  amountToman: number;
  availableBankToman: number;
  emergencyFloorToman: number;
  safeFreeBankToman: number;
  convertibleToman: number;
  options: FinancingOption[];
  recommendedMethod: FinancingOption["method"];
  recommendationSummary: string;
};

export function computeSmartFinancingOptions(
  s: FinancialSnapshot,
  input: {
    title: string;
    amountToman: number;
    downPaymentToman?: number;
    installmentMonths?: number;
    annualInterestPct?: number;
    chequeCount?: number;
  },
): SmartFinancingReport {
  const amount = Math.max(0, round(input.amountToman));
  const availBank = Math.max(0, s.netWorth.availableCashToman);
  const avgExp = Math.max(s.cashflow.avgMonthlyExpenseToman, s.cashflow.currentMonth.expenseToman, 1);
  const emergencyFloor = s.financialProfile?.emergencyCashFloorToman ?? round(avgExp * 3);
  const safeFreeBank = Math.max(0, availBank - emergencyFloor);
  const convertible = Math.max(0, s.netWorth.convertibleToman);
  const rate = Math.max(1, s.usdToToman || 1);

  const instMonths = Math.max(2, Math.min(36, input.installmentMonths ?? 6));
  const instRate = Math.max(0, input.annualInterestPct ?? 24);
  const downPct = input.downPaymentToman != null ? Math.min(amount, Math.max(0, round(input.downPaymentToman))) : round(amount * 0.3);
  const financedPrincipal = Math.max(0, amount - downPct);
  const instInterest = round(financedPrincipal * (instRate / 100) * (instMonths / 12) * 0.55);
  const instMonthly = instMonths > 0 ? round((financedPrincipal + instInterest) / instMonths) : 0;

  const chequeCount = Math.max(1, Math.min(6, input.chequeCount ?? 3));
  const chequeAmountEach = round(amount / chequeCount);

  const stableFee = round(amount * 0.005); // ~0.5% exchange trade + transfer friction
  const stableSoldQty = Math.round(((amount + stableFee) / rate) * 100) / 100;

  const nonStableInvested = s.topAssets
    .filter((a) => !a.className.includes("نقد") && !a.className.includes("استیبل") && !a.className.includes("ملک") && !a.className.includes("خودرو"))
    .reduce((sum, a) => sum + a.valueToman, 0);

  const options: FinancingOption[] = [
    {
      method: "bank_cash",
      title: "پرداخت نقدی از موجودی بانکی",
      feasible: availBank >= amount,
      upfrontToman: amount,
      installmentCount: 0,
      installmentAmountToman: 0,
      extraFeeOrInterestToman: 0,
      totalFinalCostToman: amount,
      monthlyPressureToman: 0,
      assetSoldToman: 0,
      newDebtCreatedToman: 0,
      emergencyBufferAfterToman: availBank - amount,
      riskLevel: availBank - amount >= emergencyFloor ? "low" : availBank >= amount ? "high" : "high",
      notes:
        safeFreeBank >= amount
          ? "موجودی آزاد بانکی کافی است و بدون دست‌زدن به ذخیره اضطراری یا فروش دارایی قابل پرداخت است."
          : availBank >= amount
            ? "از نظر نقدی ممکن است، اما موجودی بانکی به زیر کف اضطراری می‌رسد."
            : "موجودی بانکی به‌تنهایی برای پرداخت نقدی کافی نیست.",
    },
    {
      method: "stablecoin_sale",
      title: "فروش استیبل‌کوین (USDT/USDC) و تبدیل به تومان",
      feasible: convertible >= amount + stableFee,
      upfrontToman: amount + stableFee,
      installmentCount: 0,
      installmentAmountToman: 0,
      extraFeeOrInterestToman: stableFee,
      totalFinalCostToman: amount + stableFee,
      monthlyPressureToman: 0,
      assetSoldToman: amount + stableFee,
      newDebtCreatedToman: 0,
      emergencyBufferAfterToman: availBank,
      riskLevel: safeFreeBank >= amount ? "medium" : convertible >= amount + stableFee ? "low" : "high",
      notes:
        safeFreeBank >= amount
          ? "نقدینگی بانکی کافی است؛ فروش پیش‌فرض استیبل‌کوین و از دست دادن پوشش ارزی توصیه نمی‌شود."
          : convertible >= amount + stableFee
            ? `نیاز به فروش حدود ${stableSoldQty.toLocaleString("fa-IR")} تتر (با حدود ${stableFee.toLocaleString("fa-IR")} تومان کارمزد تبدیل).`
            : "موجودی استیبل‌کوین به‌تنهایی کافی نیست.",
    },
    {
      method: "other_asset_sale",
      title: "فروش بخشی از سایر دارایی‌های قابل‌نقدشوندگی",
      feasible: nonStableInvested >= amount,
      upfrontToman: amount,
      installmentCount: 0,
      installmentAmountToman: 0,
      extraFeeOrInterestToman: round(amount * 0.01),
      totalFinalCostToman: amount + round(amount * 0.01),
      monthlyPressureToman: 0,
      assetSoldToman: amount,
      newDebtCreatedToman: 0,
      emergencyBufferAfterToman: availBank,
      riskLevel: "medium",
      notes: nonStableInvested >= amount ? "باعث کاهش سهم سرمایه‌گذاری در پرتفوی و هزینه معاملاتی حدود ۱٪ می‌شود." : "دارایی غیرتومانی قابل‌فروش کافی ثبت نشده است.",
    },
    {
      method: "sayad_cheque",
      title: `پرداخت با ${chequeCount.toLocaleString("fa-IR")} فقره چک صیادی`,
      feasible: availBank + convertible >= chequeAmountEach,
      upfrontToman: 0,
      installmentCount: chequeCount,
      installmentAmountToman: chequeAmountEach,
      extraFeeOrInterestToman: 0,
      totalFinalCostToman: amount,
      monthlyPressureToman: chequeAmountEach,
      assetSoldToman: 0,
      newDebtCreatedToman: amount,
      emergencyBufferAfterToman: availBank,
      riskLevel: availBank < chequeAmountEach ? "high" : "medium",
      notes: "بدون کارمزد بهره در صورت چک بدون کارمزد؛ اما ریسک برگشت چک در صورت کسری نقدینگی سررسید بالاست.",
    },
    {
      method: "installments_bnpl",
      title: `اقساط یا اعتبار (${instMonths.toLocaleString("fa-IR")} ماهه با پیش‌پرداخت)`,
      feasible: availBank >= downPct,
      upfrontToman: downPct,
      installmentCount: instMonths,
      installmentAmountToman: instMonthly,
      extraFeeOrInterestToman: instInterest,
      totalFinalCostToman: amount + instInterest,
      monthlyPressureToman: instMonthly,
      assetSoldToman: 0,
      newDebtCreatedToman: financedPrincipal,
      emergencyBufferAfterToman: availBank - downPct,
      riskLevel: instMonthly > Math.max(1, s.cashflow.avgMonthlyIncomeToman - avgExp) ? "high" : "low",
      notes: `مجموع هزینه مالی اضافی حدود ${instInterest.toLocaleString("fa-IR")} تومان و فشار ماهانه ${instMonthly.toLocaleString("fa-IR")} تومان.`,
    },
    {
      method: "hybrid_split",
      title: "تأمین ترکیبی (نقدینگی آزاد بانکی + باقی‌مانده از استیبل‌کوین/قسط)",
      feasible: safeFreeBank + convertible >= amount || safeFreeBank + financedPrincipal >= amount,
      upfrontToman: Math.min(amount, safeFreeBank),
      installmentCount: amount > safeFreeBank ? (convertible >= amount - safeFreeBank ? 0 : instMonths) : 0,
      installmentAmountToman: amount > safeFreeBank && convertible < amount - safeFreeBank ? round((amount - safeFreeBank) / instMonths) : 0,
      extraFeeOrInterestToman: amount > safeFreeBank ? round((amount - safeFreeBank) * 0.005) : 0,
      totalFinalCostToman: amount + (amount > safeFreeBank ? round((amount - safeFreeBank) * 0.005) : 0),
      monthlyPressureToman: amount > safeFreeBank && convertible < amount - safeFreeBank ? round((amount - safeFreeBank) / instMonths) : 0,
      assetSoldToman: amount > safeFreeBank ? Math.min(convertible, amount - safeFreeBank) : 0,
      newDebtCreatedToman: amount > safeFreeBank + convertible ? amount - safeFreeBank - convertible : 0,
      emergencyBufferAfterToman: Math.max(emergencyFloor, availBank - Math.min(amount, safeFreeBank)),
      riskLevel: "low",
      notes: "ذخیره اضطراری بانکی را دست‌نخورده نگه می‌دارد و تنها کسری را از حداقل دارایی یا قسط پوشش می‌دهد.",
    },
  ];

  let recommendedMethod: FinancingOption["method"] = "hybrid_split";
  if (safeFreeBank >= amount) recommendedMethod = "bank_cash";
  else if (options.find((o) => o.method === "hybrid_split")?.feasible) recommendedMethod = "hybrid_split";
  else if (options.find((o) => o.method === "installments_bnpl")?.feasible) recommendedMethod = "installments_bnpl";
  else if (options.find((o) => o.method === "stablecoin_sale")?.feasible) recommendedMethod = "stablecoin_sale";

  const rec = options.find((o) => o.method === recommendedMethod)!;
  return {
    title: input.title,
    amountToman: amount,
    availableBankToman: availBank,
    emergencyFloorToman: emergencyFloor,
    safeFreeBankToman: safeFreeBank,
    convertibleToman: convertible,
    options,
    recommendedMethod,
    recommendationSummary: `${rec.title} به دلیل تعادل بین هزینه نهایی (${rec.totalFinalCostToman.toLocaleString("fa-IR")} تومان) و حفظ ذخیره اضطراری مناسب‌ترین گزینه است.`,
  };
}

/* ------------------------------------------------------------------ */
/* 5. Goal & Family Funding Optimizer                                  */
/* ------------------------------------------------------------------ */

export type GoalFundingPlanItem = {
  id: string;
  name: string;
  kind: "goal" | "emergency" | "reserve" | "family_support";
  horizon: "short_term" | "medium_term" | "long_term";
  priority: number;
  targetToman: number;
  savedToman: number;
  shortfallToman: number;
  progressPct: number;
  recommendedSource: string;
  allocatedMonthlyToman: number;
  estimatedMonthsToReach: number | null;
  targetDate: string | null;
};

export type GoalAndFamilyFundingReport = {
  asOf: string;
  totalShortfallToman: number;
  monthlyFreeSurplusToman: number;
  safeFreeBankToman: number;
  familyFundsTotalSavedToman: number;
  conflicts: string[];
  items: GoalFundingPlanItem[];
  jointPlanSummary: string;
};

export async function computeGoalAndFamilyFunding(
  userId: string,
  s: FinancialSnapshot,
): Promise<GoalAndFamilyFundingReport> {
  const [goalsRaw, fundsRaw] = await Promise.all([
    listGoals(userId).catch(() => []),
    listFunds(userId).catch(() => []),
  ]);

  const today = s.asOf;
  const avgIncome = Math.max(s.employment?.activeMonthlyIncomeToman ?? 0, s.cashflow.avgMonthlyIncomeToman);
  const avgExpense = Math.max(s.cashflow.avgMonthlyExpenseToman, s.cashflow.currentMonth.expenseToman);
  const monthlyOblig = s.obligations.monthly[0]?.totalToman ?? 0;
  const monthlySurplus = Math.max(0, round(avgIncome - avgExpense - monthlyOblig));
  const emergencyFloor = s.financialProfile?.emergencyCashFloorToman ?? round(avgExpense * 3);
  const safeFreeBank = Math.max(0, s.netWorth.availableCashToman - emergencyFloor);

  const combined = [
    ...(goalsRaw as Array<Record<string, any>>).map((g) => ({
      id: String(g.id),
      name: String(g.name),
      kind: (String(g.kind || "goal") as GoalFundingPlanItem["kind"]),
      priority: Number(g.priority ?? 2),
      targetToman: round(Number(g.targetToman ?? 0)),
      savedToman: round(Number(g.savedToman ?? 0)),
      targetDate: g.targetDate ? String(g.targetDate) : null,
      status: String(g.status ?? "active"),
    })),
    ...(fundsRaw as Array<Record<string, any>>).map((f) => ({
      id: String(f.id),
      name: String(f.name),
      kind: (String(f.kind || "reserve") as GoalFundingPlanItem["kind"]),
      priority: f.kind === "family_support" || f.kind === "emergency" ? 1 : 2,
      targetToman: round(Number(f.targetToman ?? 0)),
      savedToman: round(Number(f.savedToman ?? 0)),
      targetDate: f.targetDate ? String(f.targetDate) : null,
      status: String(f.status ?? "active"),
    })),
  ].filter((x) => x.status === "active" && x.targetToman > 0);

  // Deduplicate by id if listGoals already includes funds
  const deduped = Array.from(new Map(combined.map((item) => [item.id, item])).values()).sort(
    (a, b) => a.priority - b.priority || (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999"),
  );

  let remainingSurplus = monthlySurplus;
  let remainingSafeBank = safeFreeBank;
  const conflicts: string[] = [];

  const items: GoalFundingPlanItem[] = deduped.map((g) => {
    const shortfall = Math.max(0, g.targetToman - g.savedToman);
    const monthsUntilTarget =
      g.targetDate && g.targetDate > today
        ? Math.max(1, Math.round((Date.parse(g.targetDate) - Date.parse(today)) / (30 * 86_400_000)))
        : 12;
    const horizon: GoalFundingPlanItem["horizon"] =
      monthsUntilTarget <= 6 ? "short_term" : monthsUntilTarget <= 24 ? "medium_term" : "long_term";

    const neededMonthly = shortfall > 0 ? round(shortfall / monthsUntilTarget) : 0;
    let allocatedMonthly = 0;
    let source = "تخصیص تدریجی از درآمد فعال";

    if (shortfall === 0) {
      source = "تکمیل‌شده";
    } else if (remainingSafeBank >= shortfall && g.priority === 1) {
      remainingSafeBank -= shortfall;
      source = "نقدینگی آزاد بانکی (بدون آسیب به ذخیره اضطراری)";
      allocatedMonthly = shortfall;
    } else if (remainingSurplus > 0) {
      allocatedMonthly = Math.min(remainingSurplus, Math.max(neededMonthly, round(remainingSurplus * 0.5)));
      remainingSurplus -= allocatedMonthly;
      if (allocatedMonthly < neededMonthly) {
        conflicts.push(`هدف «${g.name}» ماهانه ${neededMonthly.toLocaleString("fa-IR")} تومان نیاز دارد اما سهم قابل‌تخصیص فعلی ${allocatedMonthly.toLocaleString("fa-IR")} تومان است.`);
      }
      if (g.kind === "family_support") source = "جریان ماهانه + صندوق حمایت خانواده";
    } else if (s.netWorth.convertibleToman >= shortfall && horizon === "short_term") {
      source = "فروش هدفمند بخشی از استیبل‌کوین‌ها";
    } else {
      source = "در انتظار مازاد نقدینگی یا بازنگری زمان‌بندی";
      if (shortfall > 0) {
        conflicts.push(`برای هدف «${g.name}» در حال حاضر مازاد ماهانه آزاد وجود ندارد.`);
      }
    }

    const eta =
      shortfall === 0
        ? 0
        : allocatedMonthly > 0
          ? Math.ceil(shortfall / allocatedMonthly)
          : null;

    return {
      id: g.id,
      name: g.name,
      kind: g.kind,
      horizon,
      priority: g.priority,
      targetToman: g.targetToman,
      savedToman: g.savedToman,
      shortfallToman: shortfall,
      progressPct: pct(g.savedToman, g.targetToman),
      recommendedSource: source,
      allocatedMonthlyToman: allocatedMonthly,
      estimatedMonthsToReach: eta,
      targetDate: g.targetDate,
    };
  });

  const totalShortfallToman = items.reduce((sum, i) => sum + i.shortfallToman, 0);
  const familyFundsTotalSavedToman = items
    .filter((i) => i.kind === "family_support" || i.kind === "emergency" || i.kind === "reserve")
    .reduce((sum, i) => sum + i.savedToman, 0);

  return {
    asOf: today,
    totalShortfallToman,
    monthlyFreeSurplusToman: monthlySurplus,
    safeFreeBankToman: safeFreeBank,
    familyFundsTotalSavedToman,
    conflicts: conflicts.slice(0, 5),
    items,
    jointPlanSummary:
      items.length === 0
        ? "هنوز هدف مالی یا صندوق فعالی ثبت نشده است."
        : `مجموع کسری ${items.length.toLocaleString("fa-IR")} هدف/صندوق برابر ${totalShortfallToman.toLocaleString("fa-IR")} تومان است که با مازاد ماهانه ${monthlySurplus.toLocaleString("fa-IR")} تومان اولویت‌بندی شده است.`,
  };
}

/* ------------------------------------------------------------------ */
/* 6. Monthly Wealth Review (7 Sections + Top 3 Actions)               */
/* ------------------------------------------------------------------ */

export type MonthlyWealthReviewReport = {
  monthLabel: string;
  monthStart: string;
  availableMonths: Array<{ label: string; start: string }>;
  wealthSection: {
    currentNetWorthToman: number;
    monthlyNetCashflowToman: number;
    monthlyChangeUsd: number | null;
    monthlyChangePct: number | null;
    attributionNote: string;
  };
  incomeExpenseSection: {
    incomeToman: number;
    expenseToman: number;
    prevExpenseToman: number;
    expenseDeltaPct: number | null;
    savingsToman: number;
    savingsRatePct: number | null;
    topCategories: Array<{ name: string; group: string; toman: number }>;
    unusualSpikes: Array<{ category: string; deltaPct: number }>;
  };
  budgetSection: {
    totalBudgets: number;
    avgUsagePct: number;
    overspent: Array<{ name: string; usagePct: number; overToman: number }>;
    underBudget: Array<{ name: string; usagePct: number; remainingToman: number }>;
  };
  portfolioSection: {
    totalValueToman: number;
    unrealizedPnlUsd: number;
    unrealizedPnlToman: number;
    bestAsset: { name: string; pnlToman: number } | null;
    worstAsset: { name: string; pnlToman: number } | null;
  };
  debtSection: {
    totalDebtToman: number;
    paidCountTotal: number;
    remainingInstallmentsCount: number;
    nextMonthObligationsToman: number;
  };
  goalsSection: {
    activeCount: number;
    reachedCount: number;
    laggingGoals: string[];
  };
  nextMonthForecastSection: {
    expectedOutflowToman: number;
    reachableLiquidityToman: number;
    shortfallRisk: boolean;
    deficitToman: number;
  };
  topThreeActions: string[];
};

export async function computeMonthlyWealthReview(
  userId: string,
  s: FinancialSnapshot,
  targetMonthStart?: string,
): Promise<MonthlyWealthReviewReport> {
  const today = s.asOf;
  const months = recentJalaliMonths(6, today).filter((m): m is { start: string; end: string } => typeof m !== "string" && Boolean(m));
  const selected = (targetMonthStart ? months.find((m) => m.start === targetMonthStart) : undefined) ?? months[months.length - 1];
  const selIdx = months.findIndex((m) => m.start === selected.start);
  const prevMonth = selIdx > 0 ? months[selIdx - 1] : null;

  const selFlow = s.cashflow.months.find((m) => m.start === selected.start) ?? s.cashflow.currentMonth;
  const prevFlow = prevMonth ? s.cashflow.months.find((m) => m.start === prevMonth.start) ?? null : null;

  const expDeltaPct =
    prevFlow && prevFlow.expenseToman > 0
      ? Math.round(((selFlow.expenseToman - prevFlow.expenseToman) / prevFlow.expenseToman) * 1000) / 10
      : null;

  const monthAgoHist = s.netWorth.history.find((h) => h.label === "ماه گذشته") ?? null;

  const topCategories = [...s.categories.currentMonth]
    .sort((a, b) => b.toman - a.toman)
    .slice(0, 6)
    .map((c) => ({ name: c.name, group: c.group, toman: c.toman }));

  const unusualSpikes = s.categories.trends
    .filter((t) => (t.changePct ?? 0) >= 25)
    .slice(0, 4)
    .map((t) => ({ category: t.name, deltaPct: Math.round(t.changePct ?? 0) }));

  const overspent = s.budgets
    .filter((b) => b.spentToman > b.limitToman)
    .map((b) => ({ name: b.name, usagePct: Math.round(b.usagePct), overToman: b.spentToman - b.limitToman }));

  const underBudget = s.budgets
    .filter((b) => b.spentToman <= b.limitToman)
    .map((b) => ({ name: b.name, usagePct: Math.round(b.usagePct), remainingToman: Math.max(0, b.limitToman - b.spentToman) }));

  const avgUsagePct =
    s.budgets.length > 0
      ? Math.round(s.budgets.reduce((sum, b) => sum + b.usagePct, 0) / s.budgets.length)
      : 0;

  const sortedByPnl = [...s.topAssets].sort((a, b) => b.unrealizedPnlToman - a.unrealizedPnlToman);
  const bestAsset = sortedByPnl[0] ? { name: sortedByPnl[0].name, pnlToman: sortedByPnl[0].unrealizedPnlToman } : null;
  const worstAsset = sortedByPnl.length > 1 ? { name: sortedByPnl[sortedByPnl.length - 1].name, pnlToman: sortedByPnl[sortedByPnl.length - 1].unrealizedPnlToman } : null;

  const paidCountTotal = s.debts.reduce((sum, d) => sum + d.paidCount, 0);
  const remainingInstallmentsCount = s.debts.reduce((sum, d) => sum + Math.max(0, d.totalCount - d.paidCount), 0);
  const nextMonthOblig = s.obligations.monthly[0]?.totalToman ?? s.obligations.next30Toman;

  const reachedCount = s.goals.filter((g) => g.progressPct >= 100 || g.status === "reached").length;
  const laggingGoals = s.goals.filter((g) => g.status === "active" && g.progressPct < 50).map((g) => g.name).slice(0, 3);

  const reachable = s.netWorth.availableCashToman + s.netWorth.convertibleToman;
  const deficitToman = Math.max(0, nextMonthOblig - reachable);

  // Also count how many real ledger entries occurred in selected month
  const monthEntriesRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(journalEntries)
    .where(
      and(
        eq(journalEntries.userId, userId),
        eq(journalEntries.status, "posted"),
        gte(journalEntries.entryDate, selected.start),
        lte(journalEntries.entryDate, selected.end),
      ),
    )
    .catch(() => [{ count: 0 }]);
  const txCount = monthEntriesRes[0]?.count ?? 0;

  const topThreeActions: string[] = [];
  if (deficitToman > 0) {
    topThreeActions.push(`تأمین کسری نقدینگی ${deficitToman.toLocaleString("fa-IR")} تومانی برای پوشش تعهدات ماه آینده.`);
  }
  if (overspent.length > 0) {
    topThreeActions.push(`بازنگری سقف یا کنترل هزینه در بودجه «${overspent[0].name}» (${overspent[0].overToman.toLocaleString("fa-IR")} تومان مازاد مصرف).`);
  }
  if (s.obligations.overdue.count > 0) {
    topThreeActions.push(`پرداخت فوری ${s.obligations.overdue.count.toLocaleString("fa-IR")} تعهد معوق برای جلوگیری از جریمه.`);
  }
  if (topThreeActions.length < 3 && selFlow.netToman > 0) {
    topThreeActions.push(`تخصیص مازاد ${selFlow.netToman.toLocaleString("fa-IR")} تومانی ماه به ذخیره اضطراری یا اهداف اولویت‌دار.`);
  }
  if (topThreeActions.length < 3) {
    topThreeActions.push("ثبت اسنپ‌شات ماهانه پرتفوی برای ردیابی دقیق‌تر بازدهی دلاری و تومانی.");
  }

  return {
    monthLabel: selFlow.label,
    monthStart: selected.start,
    availableMonths: months.map((m) => {
      const { y, m: jm } = toJalali(m.start);
      return { label: `${JALALI_MONTHS[jm - 1]} ${y}`, start: m.start };
    }),
    wealthSection: {
      currentNetWorthToman: s.netWorth.netWorthToman,
      monthlyNetCashflowToman: selFlow.netToman,
      monthlyChangeUsd: monthAgoHist?.changeUsd ?? null,
      monthlyChangePct: monthAgoHist?.changePct != null ? Math.round(monthAgoHist.changePct * 10) / 10 : null,
      attributionNote: `در این ماه ${txCount.toLocaleString("fa-IR")} سند ثبت شده؛ جریان نقدی خالص ${selFlow.netToman.toLocaleString("fa-IR")} تومان و سود/زیان تحقق‌نیافته کل ${(s.netWorth.unrealizedPnlToman ?? 0).toLocaleString("fa-IR")} تومان است.`,
    },
    incomeExpenseSection: {
      incomeToman: selFlow.incomeToman,
      expenseToman: selFlow.expenseToman,
      prevExpenseToman: prevFlow?.expenseToman ?? 0,
      expenseDeltaPct: expDeltaPct,
      savingsToman: selFlow.netToman,
      savingsRatePct: selFlow.incomeToman > 0 ? Math.round((selFlow.netToman / selFlow.incomeToman) * 1000) / 10 : null,
      topCategories,
      unusualSpikes,
    },
    budgetSection: {
      totalBudgets: s.budgets.length,
      avgUsagePct,
      overspent,
      underBudget,
    },
    portfolioSection: {
      totalValueToman: s.topAssets.reduce((sum, a) => sum + a.valueToman, 0),
      unrealizedPnlUsd: s.netWorth.unrealizedPnlUsd ?? 0,
      unrealizedPnlToman: s.netWorth.unrealizedPnlToman ?? 0,
      bestAsset,
      worstAsset,
    },
    debtSection: {
      totalDebtToman: s.netWorth.totalDebtToman,
      paidCountTotal,
      remainingInstallmentsCount,
      nextMonthObligationsToman: nextMonthOblig,
    },
    goalsSection: {
      activeCount: s.goals.filter((g) => g.status === "active").length,
      reachedCount,
      laggingGoals,
    },
    nextMonthForecastSection: {
      expectedOutflowToman: nextMonthOblig,
      reachableLiquidityToman: reachable,
      shortfallRisk: deficitToman > 0,
      deficitToman,
    },
    topThreeActions: topThreeActions.slice(0, 3),
  };
}
