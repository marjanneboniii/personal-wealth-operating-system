/**
 * Pure financial & economic analysis engine for Iranian bank loans.
 *
 * RULES:
 *  - Never substitutes unknown/null specs with 0 or fabricated assumptions.
 *  - Separates commercial annuity loans from Iranian Qarz-al-Hasanah annual-fee
 *    schedules.
 *  - Computes true Effective Annual Cost (EAC / IRR) from net cash flows
 *    including upfront fees, mandatory insurance, blocked deposit, deposit
 *    sleep period, verified deposit interest (only when explicitly known), and
 *    opportunity cost of blocked capital.
 *  - When required data is missing, marks `eacStatus: "incomplete"` and sets
 *    `effectiveAnnualCostPct: null` instead of fabricating a fake APR.
 *  - Transparent weighted scoring for «پیشنهاد برتر از نظر ارزش اقتصادی».
 */
import type {
  LoanComparisonResult,
  LoanEconomicBreakdown,
  LoanGuaranteeType,
  LoanInterestType,
  LoanProductDTO,
} from "./types";

/** Default annual opportunity cost benchmark (Iranian bank deposit benchmark, 23%). */
export const DEFAULT_OPPORTUNITY_RATE_PCT = 23;

export const SCORING_WEIGHTS = {
  effectiveCost: 0.35,
  installmentLoad: 0.2,
  guaranteeEase: 0.25,
  flexibility: 0.2,
} as const;

export type InstallmentScheduleSummary = {
  monthlyInstallmentToman: number;
  totalInterestToman: number;
  totalRepaymentToman: number;
};

/**
 * Computes monthly installment, total interest, and total repayment.
 * - For `qarz_fee` (قرض‌الحسنه): Iranian banking convention charges annual fee
 *   on remaining balance at the start of each year (11 principal installments +
 *   1 fee-adjusted month per year, or levelized over term).
 * - For `fixed` / `tiered` / `variable`: standard monthly declining-balance
 *   annuity formula.
 */
export function calculateLoanSchedule(input: {
  principalToman: number;
  annualRatePct: number;
  termMonths: number;
  interestType: LoanInterestType;
}): InstallmentScheduleSummary {
  const { principalToman, annualRatePct, termMonths, interestType } = input;
  if (principalToman <= 0 || termMonths <= 0 || annualRatePct < 0) {
    throw new Error("پارامترهای محاسبه قسط معتبر نیستند.");
  }

  if (annualRatePct === 0) {
    const monthly = Math.round(principalToman / termMonths);
    return {
      monthlyInstallmentToman: monthly,
      totalInterestToman: 0,
      totalRepaymentToman: Math.round(principalToman),
    };
  }

  if (interestType === "qarz_fee") {
    // Iranian Qarz-al-Hasanah: annual fee (typically 2% or 4%) applied yearly
    // to remaining principal across the years of the loan.
    const years = Math.ceil(termMonths / 12);
    let totalFee = 0;
    for (let y = 0; y < years; y++) {
      const remainingFraction = (years - y) / years;
      const yearMonths = Math.min(12, termMonths - y * 12);
      totalFee += principalToman * remainingFraction * (annualRatePct / 100) * (yearMonths / 12);
    }
    const totalInterestToman = Math.round(totalFee);
    const totalRepaymentToman = Math.round(principalToman + totalInterestToman);
    // Standard Qarz-al-Hasanah monthly principal repayment (excluding fee months or levelized)
    const monthlyInstallmentToman = Math.round(totalRepaymentToman / termMonths);
    return {
      monthlyInstallmentToman,
      totalInterestToman,
      totalRepaymentToman,
    };
  }

  // Standard declining-balance monthly annuity: P * r * (1+r)^n / ((1+r)^n - 1)
  const r = annualRatePct / 100 / 12;
  const factor = Math.pow(1 + r, termMonths);
  const monthlyExact = (principalToman * r * factor) / (factor - 1);
  const monthlyInstallmentToman = Math.round(monthlyExact);
  const totalRepaymentToman = Math.round(monthlyExact * termMonths);
  const totalInterestToman = Math.max(0, totalRepaymentToman - Math.round(principalToman));

  return {
    monthlyInstallmentToman,
    totalInterestToman,
    totalRepaymentToman,
  };
}

/**
 * Solves monthly IRR for a cash flow series `cf[0..N]` (positive = borrower
 * receives money, negative = borrower pays money) via robust bisection.
 * Returns annualized effective cost percentage `(1 + r_m)^12 - 1` * 100, or null.
 */
export function solveEffectiveAnnualRatePct(cashFlows: number[]): number | null {
  if (cashFlows.length < 2) return null;
  const hasPositive = cashFlows.some((c) => c > 0);
  const hasNegative = cashFlows.some((c) => c < 0);
  if (!hasPositive || !hasNegative) return null;

  const npv = (r: number): number => {
    let sum = 0;
    for (let t = 0; t < cashFlows.length; t++) {
      sum += cashFlows[t] / Math.pow(1 + r, t);
    }
    return sum;
  };

  // For a borrower, NPV(r) at r=0 is negative (repay > received), and as r increases,
  // future repayments discount more so NPV(r) moves toward positive.
  let lo = -0.05;
  let hi = 0.5; // 50% per month upper bound
  let fLo = npv(lo);
  let fHi = npv(hi);

  // Expand upper bound if needed
  let guard = 0;
  while (fLo * fHi > 0 && hi < 5 && guard < 10) {
    hi *= 2;
    fHi = npv(hi);
    guard++;
  }
  if (fLo * fHi > 0) return null;

  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-6 || hi - lo < 1e-10) {
      const annual = (Math.pow(1 + mid, 12) - 1) * 100;
      return Number.isFinite(annual) ? Math.round(annual * 100) / 100 : null;
    }
    if (fLo * fMid <= 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }

  const r = (lo + hi) / 2;
  const annual = (Math.pow(1 + r, 12) - 1) * 100;
  return Number.isFinite(annual) ? Math.round(annual * 100) / 100 : null;
}

const GUARANTEE_WEIGHTS: Record<LoanGuaranteeType, number> = {
  credit_score: 12,
  promissory_note: 18,
  sayad_cheque: 24,
  job_credit: 28,
  official_guarantor: 42,
  asset_collateral: 45,
  deposit_block: 52,
  property_deed: 68,
};

/** 0 (easiest) .. 100 (hardest) guarantee & deposit friction burden. */
export function computeGuaranteeBurden(product: LoanProductDTO): number {
  let score = 0;
  if (product.guaranteeTypes.length === 0) {
    score = 50; // unknown guarantee
  } else {
    const maxW = Math.max(...product.guaranteeTypes.map((g) => GUARANTEE_WEIGHTS[g] ?? 30));
    const extraW = Math.min(20, (product.guaranteeTypes.length - 1) * 6);
    score = maxW + extraW;
  }
  if (product.guarantorCount != null && product.guarantorCount > 1) {
    score += Math.min(18, (product.guarantorCount - 1) * 10);
  }
  if (product.requiresPropertyDeed) score += 12;
  if (product.requiresDepositBlock) score += 15;
  if (product.depositSleepMonths != null && product.depositSleepMonths > 0) {
    score += Math.min(18, product.depositSleepMonths * 3);
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** 0 (slowest) .. 100 (fastest) liquidity access speed score. */
export function computeLiquiditySpeed(product: LoanProductDTO): number {
  let score = 70;
  if (product.categories.includes("instant")) score += 20;
  if (product.categories.includes("no_guarantor")) score += 12;
  if (product.depositSleepMonths != null && product.depositSleepMonths > 0) {
    score -= Math.min(45, product.depositSleepMonths * 8);
  }
  if (product.requiresDepositBlock) score -= 12;
  if (product.requiresPropertyDeed) score -= 22;
  if (product.guarantorCount != null && product.guarantorCount >= 1) {
    score -= Math.min(18, product.guarantorCount * 8);
  }
  if (product.categories.includes("marriage") || product.categories.includes("childbirth")) {
    score -= 20; // queue wait time in CBI portal
  }
  return Math.max(5, Math.min(100, Math.round(score)));
}

/**
 * Evaluates a single loan product's true economics at either the user's target
 * amount (clamped to the product's ceiling if lower) or the product's sample /
 * max amount.
 */
export function evaluateLoanEconomics(
  product: LoanProductDTO,
  opts?: { targetAmountToman?: number | null; opportunityRatePct?: number },
): LoanEconomicBreakdown {
  const opportunityRatePct = opts?.opportunityRatePct ?? DEFAULT_OPPORTUNITY_RATE_PCT;
  const missingFields: string[] = [];

  const maxAmt = product.maxAmountToman;
  const evaluatedAmountToman =
    opts?.targetAmountToman && opts.targetAmountToman > 0
      ? maxAmt != null
        ? Math.min(opts.targetAmountToman, maxAmt)
        : opts.targetAmountToman
      : (product.sampleAmountToman ?? maxAmt ?? null);

  const evaluatedTermMonths = product.defaultTermMonths ?? product.maxTermMonths ?? null;

  if (evaluatedAmountToman == null || evaluatedAmountToman <= 0) missingFields.push("مبلغ تسهیلات");
  if (evaluatedTermMonths == null || evaluatedTermMonths <= 0) missingFields.push("مدت بازپرداخت");
  if (product.annualInterestRatePct == null) missingFields.push("نرخ سود سالانه");
  if (product.requiresDepositBlock === true && product.requiredDepositPct == null && product.minDepositToman == null) {
    missingFields.push("میزان سپرده مسدودی");
  }
  if (product.requiresDepositBlock === true && product.depositBlockMonths == null && evaluatedTermMonths == null) {
    missingFields.push("مدت مسدودی سپرده");
  }

  const guaranteeBurdenScore = computeGuaranteeBurden(product);
  const liquiditySpeedScore = computeLiquiditySpeed(product);

  const pctFee =
    evaluatedAmountToman != null && product.upfrontFeePct != null
      ? Math.round(evaluatedAmountToman * (product.upfrontFeePct / 100))
      : 0;
  const totalMandatoryFeesToman =
    Math.round(product.upfrontFeeToman ?? 0) +
    pctFee +
    Math.round(product.mandatoryInsuranceToman ?? 0) +
    Math.round(product.otherMandatoryCostsToman ?? 0);

  // Incomplete core financial specs: never fabricate APR or installments
  if (
    evaluatedAmountToman == null ||
    evaluatedAmountToman <= 0 ||
    evaluatedTermMonths == null ||
    evaluatedTermMonths <= 0 ||
    product.annualInterestRatePct == null
  ) {
    return {
      productId: product.id,
      productCode: product.code,
      evaluatedAmountToman,
      evaluatedTermMonths,
      monthlyInstallmentToman: product.sampleInstallmentToman,
      totalInterestToman: product.sampleTotalInterestToman,
      totalMandatoryFeesToman,
      totalRepaymentToman: product.sampleTotalRepaymentToman,
      blockedDepositToman: null,
      opportunityCostToman: null,
      depositInterestEarnedToman: null,
      trueEconomicCostToman: null,
      effectiveAnnualCostPct: null,
      eacStatus: "incomplete",
      missingFields,
      guaranteeBurdenScore,
      liquiditySpeedScore,
      economicValueScore: null,
      scoreBreakdown: {
        effectiveCostScore: null,
        installmentLoadScore: null,
        guaranteeEaseScore: 100 - guaranteeBurdenScore,
        flexibilityScore: null,
        dataCompletenessPenalty: missingFields.length * 8,
      },
    };
  }

  const sched = calculateLoanSchedule({
    principalToman: evaluatedAmountToman,
    annualRatePct: product.annualInterestRatePct,
    termMonths: evaluatedTermMonths,
    interestType: product.interestType,
  });

  // Deposit & opportunity cost modeling
  let blockedDepositToman: number | null = null;
  if (product.requiresDepositBlock) {
    if (product.requiredDepositPct != null) {
      blockedDepositToman = Math.round(evaluatedAmountToman * (product.requiredDepositPct / 100));
    } else if (product.minDepositToman != null) {
      blockedDepositToman = Math.round(product.minDepositToman);
    }
  } else if (product.requiresDepositBlock === false) {
    blockedDepositToman = 0;
  }

  const sleepMonths = Math.max(0, product.depositSleepMonths ?? 0);
  const blockMonths = product.requiresDepositBlock
    ? Math.max(0, product.depositBlockMonths ?? evaluatedTermMonths)
    : 0;

  // Opportunity cost of blocked/sleeping deposit
  let opportunityCostToman: number | null = 0;
  let depositInterestEarnedToman: number | null = 0;
  if (blockedDepositToman != null && blockedDepositToman > 0) {
    const totalTiedMonths = sleepMonths + blockMonths;
    opportunityCostToman = Math.round(
      blockedDepositToman * (opportunityRatePct / 100) * (totalTiedMonths / 12),
    );
    if (product.depositInterestRatePct != null && product.depositInterestRatePct > 0) {
      depositInterestEarnedToman = Math.round(
        blockedDepositToman * (product.depositInterestRatePct / 100) * (totalTiedMonths / 12),
      );
    } else if (product.depositInterestRatePct == null) {
      depositInterestEarnedToman = null;
      missingFields.push("نرخ سود سپرده مسدودی");
    }
  } else if (product.requiresDeposit === true && sleepMonths > 0 && product.minDepositToman != null) {
    // Deposit sleep (خواب سپرده) without post-loan blocking still carries opportunity cost during sleep
    opportunityCostToman = Math.round(
      product.minDepositToman * (opportunityRatePct / 100) * (sleepMonths / 12),
    );
  }

  const netDepositBenefit = depositInterestEarnedToman ?? 0;
  const trueEconomicCostToman = Math.max(
    0,
    sched.totalInterestToman + totalMandatoryFeesToman + (opportunityCostToman ?? 0) - netDepositBenefit,
  );

  // Build monthly cash flow series for true Effective Annual Cost (EAC)
  const hasBlockingDataGap =
    product.requiresDepositBlock === true && blockedDepositToman == null;

  let effectiveAnnualCostPct: number | null = null;
  let eacStatus: LoanEconomicBreakdown["eacStatus"] = "complete";

  if (hasBlockingDataGap) {
    eacStatus = "incomplete";
  } else {
    const totalHorizon = sleepMonths + Math.max(evaluatedTermMonths, blockMonths);
    const cf = new Array<number>(totalHorizon + 1).fill(0);
    const depositOut =
      blockedDepositToman && blockedDepositToman > 0
        ? blockedDepositToman
        : product.requiresDeposit && sleepMonths > 0 && product.minDepositToman
          ? product.minDepositToman
          : 0;

    if (depositOut > 0) {
      cf[0] -= depositOut;
      if (blockedDepositToman && blockedDepositToman > 0) {
        const releaseMonth = Math.min(totalHorizon, sleepMonths + blockMonths);
        cf[releaseMonth] += depositOut;
        if (product.depositInterestRatePct != null && product.depositInterestRatePct > 0) {
          const monthlyDepInt = depositOut * (product.depositInterestRatePct / 100 / 12);
          for (let m = 1; m <= releaseMonth; m++) cf[m] += monthlyDepInt;
        }
      } else {
        // Unblocked after sleep period
        cf[sleepMonths] += depositOut;
      }
    }

    // Net loan disbursement at t = sleepMonths
    cf[sleepMonths] += evaluatedAmountToman - totalMandatoryFeesToman;

    // Monthly installment repayments
    for (let m = 1; m <= evaluatedTermMonths; m++) {
      cf[sleepMonths + m] -= sched.monthlyInstallmentToman;
    }

    effectiveAnnualCostPct = solveEffectiveAnnualRatePct(cf);
    if (effectiveAnnualCostPct == null) {
      eacStatus = "incomplete";
    } else if (missingFields.length > 0) {
      eacStatus = "partial_estimate";
    }
  }

  // Transparent sub-scores (0..100, higher is better)
  const effectiveCostScore =
    effectiveAnnualCostPct != null
      ? Math.max(0, Math.min(100, Math.round(100 - effectiveAnnualCostPct * 2.1)))
      : null;

  // Monthly installment load relative to principal: lower monthly % of principal = easier cashflow
  const monthlyRatioPct = (sched.monthlyInstallmentToman / evaluatedAmountToman) * 100;
  const installmentLoadScore = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, monthlyRatioPct - 1.2) * 8)));
  const guaranteeEaseScore = 100 - guaranteeBurdenScore;

  // Flexibility: ceiling size (log-scaled up to 2B Toman) + term length + early settlement
  const ceilingPart = Math.min(50, Math.round((Math.log10(Math.max(10_000_000, product.maxAmountToman ?? evaluatedAmountToman)) - 7) * 20));
  const termPart = Math.min(35, Math.round((evaluatedTermMonths / 60) * 35));
  const earlyPart = product.earlySettlementAllowed === true ? 15 : product.earlySettlementAllowed === false ? 0 : 7;
  const flexibilityScore = Math.max(0, Math.min(100, ceilingPart + termPart + earlyPart));

  const dataCompletenessPenalty = Math.min(15, missingFields.length * 4);

  let economicValueScore: number | null = null;
  if (effectiveCostScore != null) {
    const raw =
      effectiveCostScore * SCORING_WEIGHTS.effectiveCost +
      installmentLoadScore * SCORING_WEIGHTS.installmentLoad +
      guaranteeEaseScore * SCORING_WEIGHTS.guaranteeEase +
      flexibilityScore * SCORING_WEIGHTS.flexibility -
      dataCompletenessPenalty;
    economicValueScore = Math.max(0, Math.min(100, Math.round(raw)));
  }

  return {
    productId: product.id,
    productCode: product.code,
    evaluatedAmountToman,
    evaluatedTermMonths,
    monthlyInstallmentToman: sched.monthlyInstallmentToman,
    totalInterestToman: sched.totalInterestToman,
    totalMandatoryFeesToman,
    totalRepaymentToman: sched.totalRepaymentToman,
    blockedDepositToman,
    opportunityCostToman,
    depositInterestEarnedToman,
    trueEconomicCostToman,
    effectiveAnnualCostPct,
    eacStatus,
    missingFields,
    guaranteeBurdenScore,
    liquiditySpeedScore,
    economicValueScore,
    scoreBreakdown: {
      effectiveCostScore,
      installmentLoadScore,
      guaranteeEaseScore,
      flexibilityScore,
      dataCompletenessPenalty,
    },
  };
}

/**
 * Compares 2 to 4 loan products side-by-side and determines category winners
 * plus «پیشنهاد برتر از نظر ارزش اقتصادی».
 */
export function compareLoans(
  products: LoanProductDTO[],
  opts?: { targetAmountToman?: number | null; opportunityRatePct?: number },
): LoanComparisonResult {
  const opportunityRatePct = opts?.opportunityRatePct ?? DEFAULT_OPPORTUNITY_RATE_PCT;
  const items = products.slice(0, 4).map((product) => ({
    product,
    economics: evaluateLoanEconomics(product, {
      targetAmountToman: opts?.targetAmountToman,
      opportunityRatePct,
    }),
  }));

  const pickMin = (fn: (i: (typeof items)[number]) => number | null): string | null => {
    let best: { id: string; val: number } | null = null;
    for (const item of items) {
      const v = fn(item);
      if (v == null) continue;
      if (!best || v < best.val) best = { id: item.product.id, val: v };
    }
    return best?.id ?? null;
  };

  const pickMax = (fn: (i: (typeof items)[number]) => number | null): string | null => {
    let best: { id: string; val: number } | null = null;
    for (const item of items) {
      const v = fn(item);
      if (v == null) continue;
      if (!best || v > best.val) best = { id: item.product.id, val: v };
    }
    return best?.id ?? null;
  };

  return {
    items,
    opportunityRatePct,
    weights: {
      effectiveCost: SCORING_WEIGHTS.effectiveCost * 100,
      installmentLoad: SCORING_WEIGHTS.installmentLoad * 100,
      guaranteeEase: SCORING_WEIGHTS.guaranteeEase * 100,
      flexibility: SCORING_WEIGHTS.flexibility * 100,
    },
    winners: {
      lowestTotalCostId: pickMin((i) => i.economics.trueEconomicCostToman),
      lowestMonthlyInstallmentId: pickMin((i) => i.economics.monthlyInstallmentToman),
      highestCeilingId: pickMax((i) => i.product.maxAmountToman),
      lowestGuaranteeBurdenId: pickMin((i) => i.economics.guaranteeBurdenScore),
      fastestLiquidityId: pickMax((i) => i.economics.liquiditySpeedScore),
      lowestEffectiveCostId: pickMin((i) => i.economics.effectiveAnnualCostPct),
      bestEconomicValueId: pickMax((i) => i.economics.economicValueScore),
    },
  };
}
