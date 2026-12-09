/**
 * Deterministic Purchase Advisor Engine (مشاور خرید کالاهای ثبت‌نشده در بودجه).
 *
 * PURE: no database, no network, no LLM. Every calculation (runway, liquidity,
 * USDT/USDC wallet prioritization, fee estimates, budget deduplication, data
 * completeness & confidence) is computed deterministically from the user's
 * FinancialSnapshot so numbers are reproducible, testable, and never invented.
 */

import { isStablecoinSymbol } from "@/lib/stablecoins";
import { fmtToman } from "./analysis";
import type { FinancialSnapshot, FundingSourceSnapshot } from "./snapshot";

export type PurchaseUrgency = "critical" | "high" | "medium" | "low";
export type PurchaseVerdict = "buy_now" | "buy_cheaper_or_repair" | "defer" | "do_not_buy" | "insufficient_data";
export type ConfidenceLevel = "high" | "medium" | "low";

export type CommodityPriceHistory = {
  itemName: string;
  latestPriceToman: number;
  earliestPriceToman: number;
  annualizedInflationPct: number | null;
  recordCount: number;
  latestDate: string;
};

export type PurchaseAdviceInput = {
  title: string;
  estimatedToman: number | null;
  urgency?: PurchaseUrgency;
  reason?: string | null;
  currentItemBroken?: boolean | null;
  repairCostToman?: number | null;
  cheaperAlternativeToman?: number | null;
  canDeferMonths?: number | null;
  customUsdRateToman?: number | null;
  commodityHistory?: CommodityPriceHistory | null;
};

export type BudgetMatchResult = {
  alreadyRegistered: boolean;
  matchType: "budget" | "budget_item" | "event" | "planned_tx" | "saved_decision" | null;
  matchId: string | null;
  matchTitle: string | null;
  registeredAmountToman: number | null;
  remainingBudgetToman: number | null;
  note: string;
};

export type FundingStep = {
  accountId: string;
  sourceName: string;
  walletName: string | null;
  walletKind: string;
  networkName: string | null;
  symbol: string;
  currentBalance: number;
  currentBalanceToman: number;
  useQty: number;
  grossToman: number;
  estimatedFeeToman: number;
  estimatedFeeUsd: number;
  netProceedsToman: number;
  remainingBalance: number;
  isStablecoinSale: boolean;
  isFeeEstimated: boolean;
  rationale: string;
};

export type StablecoinHoldingRow = {
  accountId: string;
  sourceName: string;
  walletName: string | null;
  walletKind: string;
  networkName: string | null;
  symbol: string;
  balance: number;
  balanceToman: number;
  spendFrom: boolean;
  isTradingMargin: boolean;
  lastActivity: string | null;
};

export type PurchaseAdviceResult = {
  title: string;
  estimatedToman: number | null;
  urgency: PurchaseUrgency;
  reason: string | null;
  suggestedCategory: string;

  budgetCheck: BudgetMatchResult;

  dataHealth: {
    confidence: ConfidenceLevel;
    confidenceLabel: string;
    cashflowStatus: "complete" | "partial" | "incomplete";
    cashflowLabel: string;
    employmentStatus: string;
    employmentLabel: string;
    activeMonthlyIncomeToman: number;
    fxRateToman: number;
    fxIsEstimated: boolean;
    fxIsStale: boolean;
    missingItems: string[];
    stalenessWarnings: string[];
    canRecommendAssetSale: boolean;
  };

  necessityAnalysis: {
    isEssential: boolean;
    repairViable: boolean;
    cheaperOptionViable: boolean;
    inflationNote: string;
    points: string[];
  };

  liquidityImpact: {
    purchaseAmountToman: number;
    totalFeesToman: number;
    totalCashOutToman: number;
    freeBankToman: number;
    exchangeToman: number;
    spendableStablecoinToman: number;
    totalLiquidBeforeToman: number;
    obligationsNext30Toman: number;
    obligationsNext90Toman: number;
    earmarkedGoalsToman: number;
    essentialMonthlyExpenseToman: number;
    liquidAfterPurchaseToman: number;
    runwayBeforeMonths: number | null;
    runwayAfterMonths: number | null;
    reserveDropPct: number | null;
    threatensObligations: boolean;
    goalImpactNote: string | null;
  };

  fundingPlan: {
    needsStablecoinSale: boolean;
    totalNeededToman: number;
    shortfallToman: number;
    totalStablecoinToSellUsd: number;
    totalEstimatedFeeToman: number;
    netProceedsToman: number;
    remainingStablecoinUsd: number;
    steps: FundingStep[];
    availableStablecoins: StablecoinHoldingRow[];
    summaryText: string;
  };

  verdict: PurchaseVerdict;
  verdictLabel: string;
  verdictTone: "pos" | "warn" | "neg" | "info";
  reasoningBullets: string[];
  summaryParagraph: string;

  actions: {
    canAddToBudget: boolean;
    canSaveForLater: boolean;
    needsCashflowCompletion: boolean;
    needsEmploymentUpdate: boolean;
  };
};

const EXCHANGE_CONVERSION_FEE_RATE = 0.0025; // ~0.25% typical Iranian exchange maker/taker blend (estimated)
const PAYA_WITHDRAWAL_FEE_TOMAN = 10_000;

const normalizeText = (s: string) =>
  s
    .replace(/[0-9۰-۹٠-٩]+/g, " ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function tokenOverlap(a: string, b: string): boolean {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const ta = na.split(" ").filter((w) => w.length >= 3);
  const tb = new Set(nb.split(" ").filter((w) => w.length >= 3));
  if (!ta.length || !tb.size) return false;
  const shared = ta.filter((w) => tb.has(w)).length;
  return shared >= 2 || (ta.length === 1 && shared === 1);
}

function suggestCategory(title: string): string {
  const t = normalizeText(title);
  if (/لباسشویی|یخچال|جاروبرقی|بخاری|اتو|پرده|لوستر|مبل|سرویس خواب|لوازم خانه|آشپزخانه|ظرفشویی|اجاق|کولر/.test(t)) return "لوازم خانه و تجهیزات";
  if (/گوشی|موبایل|لپ تاپ|لپتاپ|تبلت|کامپیوتر|مانیتور|هدفون|ساعت هوشمند|دیجیتال/.test(t)) return "کالای دیجیتال و الکترونیک";
  if (/خودرو|ماشین|لاستیک|تعمیر خودرو|باتری|موتور/.test(t)) return "خودرو و حمل‌ونقل";
  if (/دندان|پزشک|دارو|عمل|درمان|عینک/.test(t)) return "درمان و سلامت";
  if (/لباس|کفش|پوشاک|کت|شلوار/.test(t)) return "پوشاک و ملزومات";
  if (/طلا|سکه|حلقه/.test(t)) return "طلا و حفظ ارزش";
  return "خرید کالا و تجهیزات";
}

function estimateNetworkFeeUsd(networkCode: string | null, networkName: string | null): { feeUsd: number; label: string } {
  const raw = `${networkCode ?? ""} ${networkName ?? ""}`.toLowerCase();
  if (/arb|arbitrum|op|optimism|base|matic|polygon|bsc|bep20|bnb|sol|solana|ton/.test(raw)) {
    return { feeUsd: 0.4, label: networkName || networkCode || "شبکه کم‌کارمزد" };
  }
  if (/trc|tron/.test(raw)) {
    return { feeUsd: 1.5, label: networkName || "TRC20 (ترون)" };
  }
  if (/erc|eth|ethereum/.test(raw)) {
    return { feeUsd: 5.0, label: networkName || "ERC20 (اتریوم)" };
  }
  return { feeUsd: 1.5, label: networkName || networkCode || "شبکه ثبت‌نشده (تخمین میانگین)" };
}

function walletKindLabel(kind: string): string {
  switch (kind) {
    case "bank":
      return "حساب بانکی";
    case "cash":
      return "نقد";
    case "exchange":
      return "صرافی";
    case "hot":
      return "کیف‌پول نرم‌افزاری";
    case "cold":
      return "کیف‌پول سرد";
    case "fund":
      return "صندوق";
    default:
      return "حساب";
  }
}

function daysSince(iso: string | null | undefined, today: string): number | null {
  if (!iso) return null;
  const t = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  const d = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t) || !Number.isFinite(d)) return null;
  return Math.floor((t - d) / 86_400_000);
}

/** Checks budgets, budget_items, events, planned_transactions, and saved purchase_decisions for duplicates. */
export function checkBudgetRegistration(title: string, s: FinancialSnapshot): BudgetMatchResult {
  for (const b of s.budgetDetails ?? []) {
    for (const item of b.items ?? []) {
      if (tokenOverlap(title, item.title)) {
        return {
          alreadyRegistered: true,
          matchType: "budget_item",
          matchId: item.id,
          matchTitle: `${item.title} (در بودجه‌ی «${b.name}»)`,
          registeredAmountToman: item.amountToman,
          remainingBudgetToman: Math.max(0, item.amountToman - item.spentToman),
          note: `این خرید قبلاً در ریز اقلام بودجه‌ی «${b.name}» با سقف ${fmtToman(item.amountToman)} ثبت شده است؛ نیازی به ثبت دوباره نیست.`,
        };
      }
    }
    if (tokenOverlap(title, b.name)) {
      return {
        alreadyRegistered: true,
        matchType: "budget",
        matchId: b.id,
        matchTitle: b.name,
        registeredAmountToman: b.limitToman,
        remainingBudgetToman: Math.max(0, b.limitToman - b.spentToman),
        note: `بودجه‌ای با عنوان «${b.name}» (سقف ${fmtToman(b.limitToman)}) هم‌اکنون ثبت شده است.`,
      };
    }
  }

  for (const b of s.budgets ?? []) {
    if (tokenOverlap(title, b.name)) {
      return {
        alreadyRegistered: true,
        matchType: "budget",
        matchId: null,
        matchTitle: b.name,
        registeredAmountToman: b.limitToman,
        remainingBudgetToman: Math.max(0, b.limitToman - b.spentToman),
        note: `بودجه‌ی فعال «${b.name}» با سقف ${fmtToman(b.limitToman)} قبلاً ثبت شده است.`,
      };
    }
  }

  for (const ev of s.events ?? []) {
    if (ev.status === "planned" && tokenOverlap(title, ev.name)) {
      return {
        alreadyRegistered: true,
        matchType: "event",
        matchId: ev.id,
        matchTitle: ev.name,
        registeredAmountToman: ev.budgetToman,
        remainingBudgetToman: ev.budgetToman,
        note: `این مورد قبلاً به‌عنوان رویداد برنامه‌ریزی‌شده «${ev.name}» (${fmtToman(ev.budgetToman)}) ثبت شده است.`,
      };
    }
  }

  for (const p of s.plannedOutflows ?? []) {
    if (p.status === "pending" && tokenOverlap(title, p.title)) {
      return {
        alreadyRegistered: true,
        matchType: "planned_tx",
        matchId: p.id,
        matchTitle: p.title,
        registeredAmountToman: p.amountToman,
        remainingBudgetToman: p.amountToman,
        note: `این خرید در برنامه‌ی جریان نقدی («${p.title}» برای تاریخ ${p.plannedDate}) ثبت شده است.`,
      };
    }
  }

  for (const d of s.purchaseDecisions ?? []) {
    if (["considering", "deferred", "budgeted"].includes(d.status) && tokenOverlap(title, d.title)) {
      return {
        alreadyRegistered: d.status === "budgeted",
        matchType: "saved_decision",
        matchId: d.id,
        matchTitle: d.title,
        registeredAmountToman: d.estimatedToman,
        remainingBudgetToman: d.estimatedToman,
        note:
          d.status === "budgeted"
            ? `این خرید قبلاً تأیید و به بودجه اضافه شده است («${d.title}»).`
            : `این کالا قبلاً به‌عنوان «خرید در انتظار تصمیم» (${fmtToman(d.estimatedToman)}) ذخیره شده است.`,
      };
    }
  }

  return {
    alreadyRegistered: false,
    matchType: null,
    matchId: null,
    matchTitle: null,
    registeredAmountToman: null,
    remainingBudgetToman: null,
    note: "این خرید قبلاً در بخش بودجه یا برنامه‌ی جریان نقدی ثبت نشده است (خرید خارج از بودجه).",
  };
}

/** Derives funding sources even when snapshot.fundingSources was omitted by a minimal test fixture. */
function resolveFundingSources(s: FinancialSnapshot, rate: number): FundingSourceSnapshot[] {
  if (s.fundingSources && s.fundingSources.length > 0) return s.fundingSources;
  return (s.accounts ?? []).map((a, idx) => ({
    accountId: `acc-${idx}`,
    name: a.name,
    walletName: a.name,
    walletKind: a.kind,
    networkCode: null,
    networkName: null,
    symbol: (a.currency || "IRT").toUpperCase(),
    balance: a.balance,
    balanceToman: a.balanceToman > 0 ? a.balanceToman : isStablecoinSymbol(a.currency) ? Math.round(a.balance * rate) : a.balance,
    spendFrom: false,
    isTradingMargin: false,
    restrictedToman: 0,
    lastActivity: a.lastActivity,
  }));
}

function sourcePriorityScore(src: FundingSourceSnapshot): number {
  const sym = src.symbol.toUpperCase();
  const isToman = sym === "IRT" || sym === "IRR";
  const isStable = isStablecoinSymbol(sym);

  if (isToman && (src.walletKind === "bank" || src.walletKind === "cash")) return 10;
  if (isToman && src.walletKind === "exchange") return 20;
  if (isStable && src.walletKind === "exchange") {
    // Prefer sources explicitly marked spendFrom, and prefer USDT slightly over USDC on Iranian exchanges
    let score = 30;
    if (!src.spendFrom) score += 5;
    if (sym === "USDC") score += 2;
    return score;
  }
  if (isStable && src.walletKind === "hot") {
    const net = estimateNetworkFeeUsd(src.networkCode, src.networkName);
    let score = 50 + Math.round(net.feeUsd * 2);
    if (!src.spendFrom) score += 4;
    if (sym === "USDC") score += 1;
    return score;
  }
  if (isStable && src.walletKind === "cold") {
    return 80 + Math.round(estimateNetworkFeeUsd(src.networkCode, src.networkName).feeUsd * 2);
  }
  return 100;
}

const ESSENTIAL_CATEGORY_RE = /مسکن|اجاره|خوراک|سوپرمارکت|درمان|پزشک|دارو|قبض|قبوض|آب|برق|گاز|اینترنت|حمل|بنزین|بیمه|قسط|اقساط|آموزش/;

function estimateEssentialMonthlyExpense(s: FinancialSnapshot): number {
  const currentEssential = (s.categories?.currentMonth ?? [])
    .filter((c) => ESSENTIAL_CATEGORY_RE.test(`${c.group} ${c.name}`))
    .reduce((sum, c) => sum + c.toman, 0);
  const progress = Math.max(0.25, (s.cashflow.currentMonth.daysElapsed || 1) / Math.max(1, s.cashflow.currentMonth.daysInMonth || 30));
  const pacedEssential = currentEssential > 0 ? Math.round(currentEssential / progress) : 0;
  const avgExp = s.cashflow.avgMonthlyExpenseToman || s.cashflow.currentMonth.expenseToman || 0;
  const recurringMonthly = s.obligations.monthly?.[0]?.totalToman ?? 0;

  // Conservative floor: at least recurring obligations + 65% of average expense if essential breakdown is sparse
  if (pacedEssential > 0 && avgExp > 0) {
    return Math.max(recurringMonthly, Math.min(avgExp, Math.max(pacedEssential, Math.round(avgExp * 0.65))));
  }
  return Math.max(recurringMonthly, avgExp);
}

const faNum = (n: number, maxDecimals = 2) => n.toLocaleString("fa-IR", { maximumFractionDigits: maxDecimals });

export function evaluatePurchase(input: PurchaseAdviceInput, s: FinancialSnapshot): PurchaseAdviceResult {
  const title = input.title.trim() || "کالای موردنظر";
  const urgency: PurchaseUrgency = input.urgency ?? (input.currentItemBroken ? "high" : "medium");
  const estimatedToman = input.estimatedToman != null && Number.isFinite(input.estimatedToman) && input.estimatedToman > 0 ? Math.round(input.estimatedToman) : null;
  const suggestedCategory = suggestCategory(title);

  /* ── 1. Budget & Plan Deduplication ── */
  const budgetCheck = checkBudgetRegistration(title, s);

  /* ── 2. FX Rate, Employment & Data Completeness ── */
  const customRate = input.customUsdRateToman != null && input.customUsdRateToman > 0 ? Math.round(input.customUsdRateToman) : null;
  const fxRateToman = customRate ?? (s.fx?.rate || s.usdToToman || 0);
  const fxIsEstimated = customRate == null && Boolean(s.fx?.isPlaceholder || fxRateToman <= 0);
  const fxIsStale = customRate == null && Boolean(s.fx?.isStale || fxIsEstimated);

  const emp = s.employment ?? { status: "unknown" as const, activeMonthlyIncomeToman: null, verifiedAt: null };
  let activeMonthlyIncomeToman = 0;
  let employmentLabel = "نامشخص (تأییدنشده)";

  if (emp.status === "unemployed") {
    activeMonthlyIncomeToman = 0;
    employmentLabel = "بدون درآمد فعال (بیکار — تأییدشده)";
  } else if (emp.status === "stable" || emp.status === "temporary_contract" || emp.status === "self_employed") {
    activeMonthlyIncomeToman = emp.activeMonthlyIncomeToman ?? s.cashflow.currentMonth.incomeToman ?? 0;
    employmentLabel =
      emp.status === "temporary_contract"
        ? `قرارداد موقت (${fmtToman(activeMonthlyIncomeToman)} در ماه)`
        : emp.status === "self_employed"
          ? `درآمد آزاد (${fmtToman(activeMonthlyIncomeToman)} در ماه)`
          : `شاغل با درآمد فعال (${fmtToman(activeMonthlyIncomeToman)} در ماه)`;
  } else {
    // Unknown employment: never blindly trust old historical avgMonthlyIncome when current month has zero income
    if (s.cashflow.currentMonth.incomeToman > 0) {
      activeMonthlyIncomeToman = s.cashflow.currentMonth.incomeToman;
      employmentLabel = `درآمد ثبت‌شده در این ماه: ${fmtToman(activeMonthlyIncomeToman)} (وضعیت شغلی تأییدنشده)`;
    } else {
      activeMonthlyIncomeToman = 0;
      employmentLabel = "بدون درآمد فعال در این ماه (وضعیت شغلی تأییدنشده)";
    }
  }

  const hasPlannedFlow = (s.plannedOutflows?.length ?? 0) > 0 || s.projection.some((p) => p.outflowToman > 0 || p.inflowToman > 0);
  const hasBudgets = s.budgets.length > 0 || (s.budgetDetails?.length ?? 0) > 0;
  const hasExpenseHistory = s.cashflow.avgMonthlyExpenseToman > 0 || s.cashflow.currentMonth.expenseToman > 0;

  let cashflowStatus: "complete" | "partial" | "incomplete" = "complete";
  let cashflowLabel = "برنامه‌ی جریان نقدی و سوابق هزینه ثبت شده است.";
  if (!hasPlannedFlow && !hasBudgets && !hasExpenseHistory) {
    cashflowStatus = "incomplete";
    cashflowLabel = "برنامه‌ی جریان نقدی و هزینه‌های ماهانه هنوز تکمیل نشده است.";
  } else if (!hasPlannedFlow && !hasBudgets) {
    cashflowStatus = "incomplete";
    cashflowLabel = "برنامه‌ی جریان نقدی آینده و بودجه‌ها هنوز تکمیل نشده است.";
  } else if (!hasPlannedFlow || !hasExpenseHistory) {
    cashflowStatus = "partial";
    cashflowLabel = "بخشی از اطلاعات جریان نقدی کامل نیست (برخی هزینه‌های آتی ثبت نشده‌اند).";
  }

  const missingItems: string[] = [];
  const stalenessWarnings: string[] = [];

  if (estimatedToman == null) missingItems.push("مبلغ تقریبی کالا مشخص نشده است.");
  if (cashflowStatus === "incomplete") missingItems.push("برنامه‌ریزی جریان نقدی و هزینه‌های آتی هنوز تکمیل نشده است.");
  if (!hasExpenseHistory) missingItems.push("میانگین هزینه‌های ضروری ماهانه در تراکنش‌ها ثبت نشده است.");
  if (emp.status === "unknown") missingItems.push("وضعیت اشتغال و درآمد فعال فعلی تأیید نشده است.");

  if (fxIsEstimated) {
    stalenessWarnings.push("نرخ لحظه‌ای دلار/تتر در دسترس نیست و از نرخ جایگزین (تخمینی) استفاده شده است.");
  } else if (fxIsStale) {
    stalenessWarnings.push(`نرخ تبدیل دلار (${faNum(fxRateToman, 0)} تومان) بیش از ۷ روز به‌روزرسانی نشده است.`);
  }
  if (s.dataQuality.reconcileMismatches > 0) {
    stalenessWarnings.push(`مانده‌ی ${faNum(s.dataQuality.reconcileMismatches, 0)} حساب با بانک تطبیق داده نشده است.`);
  }
  if (s.dataQuality.unreviewedImports > 0) {
    stalenessWarnings.push(`${faNum(s.dataQuality.unreviewedImports, 0)} تراکنش درون‌ریزی‌شده هنوز بازبینی نشده‌اند.`);
  }

  const allSources = resolveFundingSources(s, fxRateToman);
  const staleWalletNames: string[] = [];
  for (const src of allSources) {
    if (isStablecoinSymbol(src.symbol) && src.balance > 0) {
      const age = daysSince(src.lastActivity, s.asOf);
      if (age != null && age > 45) staleWalletNames.push(src.walletName || src.name);
    }
  }
  if (staleWalletNames.length > 0) {
    stalenessWarnings.push(`آخرین به‌روزرسانی موجودی کیف‌پول‌های ${staleWalletNames.slice(0, 3).join("، ")} قدیمی است؛ پیش از تصمیم، موجودی واقعی را بررسی کنید.`);
  }

  let confidence: ConfidenceLevel = "high";
  if (estimatedToman == null || cashflowStatus === "incomplete" || (!hasExpenseHistory && activeMonthlyIncomeToman === 0)) {
    confidence = "low";
  } else if (cashflowStatus === "partial" || fxIsStale || emp.status === "unknown" || s.dataQuality.reconcileMismatches > 0) {
    confidence = "medium";
  }
  const confidenceLabel = confidence === "high" ? "اطمینان بالا" : confidence === "medium" ? "اطمینان متوسط (نیاز به توجه به هشدارها)" : "اطمینان پایین (اطلاعات مالی ناقص است)";
  const canRecommendAssetSale = confidence !== "low" && estimatedToman != null && !fxIsEstimated;

  /* ── 3. Available Stablecoins & Liquidity ── */
  const availableStablecoins: StablecoinHoldingRow[] = allSources
    .filter((src) => isStablecoinSymbol(src.symbol) && src.balance > 0)
    .map((src) => ({
      accountId: src.accountId,
      sourceName: src.name,
      walletName: src.walletName,
      walletKind: src.walletKind,
      networkName: src.networkName ?? src.networkCode,
      symbol: src.symbol,
      balance: src.balance,
      balanceToman: fxRateToman > 0 ? Math.round(src.balance * fxRateToman) : src.balanceToman,
      spendFrom: src.spendFrom,
      isTradingMargin: src.isTradingMargin,
      lastActivity: src.lastActivity,
    }));

  const earmarkedGoalsToman = s.netWorth.earmarkedToman ?? 0;
  const restrictedTotal = allSources.reduce((sum, src) => sum + (src.restrictedToman || 0), 0);
  const freeBankToman = Math.max(0, s.netWorth.availableCashToman - earmarkedGoalsToman - restrictedTotal);
  const exchangeToman = Math.max(0, s.netWorth.exchangeTomanToman);
  const spendableStablecoinToman = availableStablecoins
    .filter((st) => !st.isTradingMargin)
    .reduce((sum, st) => sum + st.balanceToman, 0);
  const totalLiquidBeforeToman = freeBankToman + exchangeToman + spendableStablecoinToman;

  const obligationsNext30Toman = s.obligations.next30Toman;
  const day90Cutoff = new Date(Date.parse(`${s.asOf}T00:00:00Z`) + 90 * 86_400_000).toISOString().slice(0, 10);
  const obligationsNext90Toman =
    s.obligations.overdue.toman +
    s.obligations.upcoming.filter((u) => u.date >= s.asOf && u.date <= day90Cutoff).reduce((sum, u) => sum + u.toman, 0);

  const essentialMonthlyExpenseToman = estimateEssentialMonthlyExpense(s);
  const monthlyNetBurn = Math.max(0, essentialMonthlyExpenseToman - activeMonthlyIncomeToman);

  /* ── 4. Funding Source Prioritization & USDT/USDC Plan ── */
  const purchaseAmountToman = estimatedToman ?? 0;
  const eligibleSources = allSources
    .filter((src) => !src.isTradingMargin && src.balance > 0)
    .filter((src) => {
      const sym = src.symbol.toUpperCase();
      return sym === "IRT" || sym === "IRR" || isStablecoinSymbol(sym);
    })
    .sort((a, b) => sourcePriorityScore(a) - sourcePriorityScore(b));

  const steps: FundingStep[] = [];
  let remainingNeedToman = purchaseAmountToman;
  let bankEarmarkLeft = earmarkedGoalsToman + restrictedTotal;

  // Keep near-term 30-day obligations buffered in bank cash before spending bank cash on an optional purchase
  let bankObligationReserveLeft = obligationsNext30Toman;

  for (const src of eligibleSources) {
    if (remainingNeedToman <= 0) break;
    const sym = src.symbol.toUpperCase();
    const isToman = sym === "IRT" || sym === "IRR";
    const isStable = isStablecoinSymbol(sym);

    if (isToman && (src.walletKind === "bank" || src.walletKind === "cash")) {
      let usable = src.balanceToman;
      const deductEarmark = Math.min(usable, bankEarmarkLeft);
      usable -= deductEarmark;
      bankEarmarkLeft -= deductEarmark;

      const deductObl = Math.min(usable, bankObligationReserveLeft);
      usable -= deductObl;
      bankObligationReserveLeft -= deductObl;

      if (usable <= 0) continue;
      const take = Math.min(usable, remainingNeedToman);
      steps.push({
        accountId: src.accountId,
        sourceName: src.name,
        walletName: src.walletName,
        walletKind: src.walletKind,
        networkName: null,
        symbol: "IRT",
        currentBalance: src.balanceToman,
        currentBalanceToman: src.balanceToman,
        useQty: take,
        grossToman: take,
        estimatedFeeToman: 0,
        estimatedFeeUsd: 0,
        netProceedsToman: take,
        remainingBalance: Math.max(0, src.balanceToman - take),
        isStablecoinSale: false,
        isFeeEstimated: false,
        rationale: "مازاد نقد بانکی پس از کنار گذاشتن تعهدات ۳۰ روزه (بدون کارمزد تبدیل).",
      });
      remainingNeedToman -= take;
    } else if (isToman && src.walletKind === "exchange") {
      if (src.balanceToman <= PAYA_WITHDRAWAL_FEE_TOMAN) continue;
      const maxNet = src.balanceToman - PAYA_WITHDRAWAL_FEE_TOMAN;
      const net = Math.min(maxNet, remainingNeedToman);
      const gross = net + PAYA_WITHDRAWAL_FEE_TOMAN;
      steps.push({
        accountId: src.accountId,
        sourceName: src.name,
        walletName: src.walletName,
        walletKind: src.walletKind,
        networkName: null,
        symbol: "IRT",
        currentBalance: src.balanceToman,
        currentBalanceToman: src.balanceToman,
        useQty: gross,
        grossToman: gross,
        estimatedFeeToman: PAYA_WITHDRAWAL_FEE_TOMAN,
        estimatedFeeUsd: fxRateToman > 0 ? Math.round((PAYA_WITHDRAWAL_FEE_TOMAN / fxRateToman) * 100) / 100 : 0,
        netProceedsToman: net,
        remainingBalance: Math.max(0, src.balanceToman - gross),
        isStablecoinSale: false,
        isFeeEstimated: true,
        rationale: "تومان آماده در صرافی؛ بدون نیاز به فروش ارز، فقط انتقال پایا (۱ تا ۲ روز کاری).",
      });
      remainingNeedToman -= net;
    } else if (isStable && fxRateToman > 0) {
      const isExchange = src.walletKind === "exchange";
      const netFeeInfo = isExchange ? { feeUsd: 0, label: "بستر داخلی صرافی" } : estimateNetworkFeeUsd(src.networkCode, src.networkName);
      const networkFeeUsd = netFeeInfo.feeUsd;
      const maxSellableQty = Math.max(0, src.balance - networkFeeUsd);
      if (maxSellableQty <= 0) continue;

      // Net Toman per 1 stablecoin sold = rate * (1 - conversionFeeRate)
      const netPerUnitToman = fxRateToman * (1 - EXCHANGE_CONVERSION_FEE_RATE);
      const requiredUnitsForNet = (remainingNeedToman + PAYA_WITHDRAWAL_FEE_TOMAN) / Math.max(1, netPerUnitToman);
      const sellQty = Math.min(maxSellableQty, Math.ceil(requiredUnitsForNet * 100) / 100);
      const totalUsedQty = Math.min(src.balance, Math.round((sellQty + networkFeeUsd) * 100) / 100);
      const grossToman = Math.round(totalUsedQty * fxRateToman);
      const conversionFeeToman = Math.round(sellQty * fxRateToman * EXCHANGE_CONVERSION_FEE_RATE);
      const networkFeeToman = Math.round(networkFeeUsd * fxRateToman);
      const totalFeeToman = conversionFeeToman + networkFeeToman + PAYA_WITHDRAWAL_FEE_TOMAN;
      const netProceedsToman = Math.max(0, Math.round(sellQty * fxRateToman) - conversionFeeToman - PAYA_WITHDRAWAL_FEE_TOMAN);
      const remainingBalance = Math.max(0, Math.round((src.balance - totalUsedQty) * 100) / 100);

      const rationale = isExchange
        ? `${sym} آماده در صرافی «${src.walletName || src.name}»${src.spendFrom ? " (علامت‌گذاری‌شده به‌عنوان منبع خرج)" : ""}؛ بدون کارمزد انتقال شبکه.`
        : `${sym} در ${walletKindLabel(src.walletKind)} «${src.walletName || src.name}» روی ${netFeeInfo.label}؛ نیازمند انتقال به صرافی و تبدیل به تومان.`;

      steps.push({
        accountId: src.accountId,
        sourceName: src.name,
        walletName: src.walletName,
        walletKind: src.walletKind,
        networkName: isExchange ? "داخلی صرافی" : netFeeInfo.label,
        symbol: sym,
        currentBalance: src.balance,
        currentBalanceToman: Math.round(src.balance * fxRateToman),
        useQty: totalUsedQty,
        grossToman,
        estimatedFeeToman: totalFeeToman,
        estimatedFeeUsd: Math.round((totalFeeToman / fxRateToman) * 100) / 100,
        netProceedsToman,
        remainingBalance,
        isStablecoinSale: true,
        isFeeEstimated: true,
        rationale,
      });
      remainingNeedToman = Math.max(0, remainingNeedToman - netProceedsToman);
    }
  }

  const totalEstimatedFeeToman = steps.reduce((sum, st) => sum + st.estimatedFeeToman, 0);
  const netProceedsToman = steps.reduce((sum, st) => sum + st.netProceedsToman, 0);
  const totalStablecoinToSellUsd = Math.round(steps.filter((st) => st.isStablecoinSale).reduce((sum, st) => sum + st.useQty, 0) * 100) / 100;
  const totalStablecoinBeforeUsd = availableStablecoins.filter((st) => !st.isTradingMargin).reduce((sum, st) => sum + st.balance, 0);
  const remainingStablecoinUsd = Math.max(0, Math.round((totalStablecoinBeforeUsd - totalStablecoinToSellUsd) * 100) / 100);
  const needsStablecoinSale = totalStablecoinToSellUsd > 0;
  const shortfallToman = Math.max(0, remainingNeedToman);

  let fundingSummaryText = "برای محاسبه‌ی منبع تأمین وجه، ابتدا مبلغ خرید باید مشخص شود.";
  if (estimatedToman != null) {
    if (!canRecommendAssetSale && needsStablecoinSale) {
      fundingSummaryText = "به‌دلیل ناقص بودن اطلاعات جریان نقدی یا نامعتبر بودن نرخ تبدیل، در این مرحله توصیه‌ی قطعی برای فروش استیبل‌کوین صادر نمی‌شود.";
    } else if (steps.length === 0) {
      fundingSummaryText = "منبع نقدشونده‌ی آزادی (پس از کسر تعهدات نزدیک و مبالغ کنارگذاشته‌شده) برای تأمین این خرید شناسایی نشد.";
    } else if (!needsStablecoinSale) {
      fundingSummaryText = `این خرید از محل موجودی ریالی آماده (${steps.map((st) => st.sourceName).join(" و ")}) قابل تأمین است و نیازی به فروش استیبل‌کوین‌ها نیست.`;
    } else {
      const stableSteps = steps.filter((st) => st.isStablecoinSale);
      const lead = stableSteps[0];
      const rateTag = fxIsEstimated ? " (با نرخ تخمینی)" : "";
      fundingSummaryText = `برای تأمین این خرید، فروش ${faNum(lead.useQty)} ${lead.symbol} از «${lead.walletName || lead.sourceName}»${lead.networkName ? ` (${lead.networkName})` : ""}${stableSteps.length > 1 ? ` به‌همراه ${faNum(stableSteps.length - 1, 0)} منبع دیگر` : ""} پیشنهاد می‌شود. پس از کسر کارمزد تخمینی (${fmtToman(totalEstimatedFeeToman)})، مبلغ خالص دریافتی حدوداً ${fmtToman(netProceedsToman)}${rateTag} و موجودی استیبل‌کوین باقی‌مانده شما حدود ${faNum(remainingStablecoinUsd)} دلار خواهد بود. این صرفاً پیشنهاد است و هیچ فروشی بدون تأیید شما انجام نمی‌شود.`;
    }
  }

  /* ── 5. Liquidity & Runway Impact ── */
  const totalCashOutToman = purchaseAmountToman + totalEstimatedFeeToman;
  const liquidAfterPurchaseToman = Math.max(0, totalLiquidBeforeToman - totalCashOutToman);
  const runwayBeforeMonths = monthlyNetBurn > 0 ? Math.round((totalLiquidBeforeToman / monthlyNetBurn) * 10) / 10 : null;
  const runwayAfterMonths = monthlyNetBurn > 0 ? Math.round((liquidAfterPurchaseToman / monthlyNetBurn) * 10) / 10 : null;
  const reserveDropPct = totalLiquidBeforeToman > 0 ? Math.round((totalCashOutToman / totalLiquidBeforeToman) * 1000) / 10 : null;

  const threatensObligations =
    estimatedToman != null &&
    (liquidAfterPurchaseToman < obligationsNext30Toman ||
      (activeMonthlyIncomeToman === 0 && liquidAfterPurchaseToman < obligationsNext90Toman));

  const emergencySaved = (s.funds ?? []).filter((f) => f.kind === "emergency").reduce((sum, f) => sum + f.savedToman, 0);
  let goalImpactNote: string | null = null;
  if (earmarkedGoalsToman > 0 && shortfallToman > 0) {
    goalImpactNote = `مبلغ ${fmtToman(earmarkedGoalsToman)} برای اهداف مالی شما کنار گذاشته شده است؛ تأمین این خرید ممکن است به ذخایر اهداف آسیب بزند.`;
  } else if (emergencySaved > 0 && liquidAfterPurchaseToman < emergencySaved) {
    goalImpactNote = `نقدینگی باقی‌مانده پس از خرید کمتر از سقف صندوق اضطراری شما (${fmtToman(emergencySaved)}) خواهد شد.`;
  }

  /* ── 6. Necessity, Repair & Inflation Analysis ── */
  const isEssential = urgency === "critical" || urgency === "high" || Boolean(input.currentItemBroken);
  const repairViable =
    Boolean(input.currentItemBroken) &&
    input.repairCostToman != null &&
    input.repairCostToman > 0 &&
    estimatedToman != null &&
    input.repairCostToman <= estimatedToman * 0.4;
  const cheaperOptionViable =
    input.cheaperAlternativeToman != null &&
    input.cheaperAlternativeToman > 0 &&
    estimatedToman != null &&
    input.cheaperAlternativeToman <= estimatedToman * 0.75;

  let inflationNote: string;
  if (input.commodityHistory && input.commodityHistory.recordCount >= 2) {
    const hist = input.commodityHistory;
    inflationNote = `بر اساس ${faNum(hist.recordCount, 0)} رکورد واقعی ثبت‌شده برای «${hist.itemName}» (آخرین قیمت ${fmtToman(hist.latestPriceToman)} در ${hist.latestDate})، رشد سالانه‌ی ثبت‌شده حدود ${hist.annualizedInflationPct != null ? `${faNum(hist.annualizedInflationPct, 1)}٪` : "نامشخص"} بوده است. با این حال، نگهداری دارایی دلاری (استیبل‌کوین‌ها) بخش مهمی از ریسک تورم ریالی را پوشش می‌دهد و تورم به‌تنهایی دلیل کافی برای خرید فوری نیست.`;
  } else {
    inflationNote =
      "داده‌ی تاریخی واقعی برای قیمت این کالا در اپ ثبت نشده است. احتمال افزایش قیمت ریالی در ماه‌های آینده وجود دارد (پیش‌بینی، نه قطعیت)، اما چون بخشی از ذخایر شما به شکل استیبل‌کوین‌ها (مبتنی بر دلار) است، حفظ استیبل‌کوین تا حد زیادی قدرت خرید شما را در برابر تورم ریالی حفظ می‌کند.";
  }

  const necessityPoints: string[] = [];
  necessityPoints.push(isEssential ? "ماهیت خرید: ضروری یا جایگزینی وسیله‌ی ازکارافتاده." : "ماهیت خرید: غیرفوری / قابل زمان‌بندی.");
  if (repairViable && input.repairCostToman) {
    necessityPoints.push(`تعمیر وسیله‌ی فعلی با حدود ${fmtToman(input.repairCostToman)} بسیار کم‌هزینه‌تر از خرید نو (${fmtToman(estimatedToman!)}) است.`);
  }
  if (cheaperOptionViable && input.cheaperAlternativeToman) {
    necessityPoints.push(`گزینه‌ی جایگزین با مبلغ ${fmtToman(input.cheaperAlternativeToman)} فشار نقدینگی را ${fmtToman(estimatedToman! - input.cheaperAlternativeToman)} کاهش می‌دهد.`);
  }
  if (input.canDeferMonths && input.canDeferMonths > 0) {
    necessityPoints.push(`امکان تعویق خرید تا حدود ${faNum(input.canDeferMonths, 0)} ماه وجود دارد.`);
  }

  /* ── 7. Final Deterministic Verdict ── */
  let verdict: PurchaseVerdict;
  let verdictLabel: string;
  let verdictTone: "pos" | "warn" | "neg" | "info";
  const reasoningBullets: string[] = [];

  if (estimatedToman == null || (confidence === "low" && (needsStablecoinSale || activeMonthlyIncomeToman === 0))) {
    verdict = "insufficient_data";
    verdictLabel = "اطلاعات کافی نیست";
    verdictTone = "info";
    if (estimatedToman == null) reasoningBullets.push("مبلغ تقریبی کالا مشخص نشده است؛ بدون قیمت دقیق نمی‌توان اثر خرید بر نقدینگی را سنجید.");
    if (cashflowStatus === "incomplete") reasoningBullets.push("برنامه‌ی جریان نقدی و هزینه‌های آتی شما هنوز کامل نیست؛ پیش از توصیه به فروش دارایی باید تعهدات و هزینه‌های ضروری مشخص شوند.");
    if (fxIsEstimated) reasoningBullets.push("نرخ لحظه‌ای دلار/تتر در دسترس نیست و محاسبه‌ی مقدار فروش استیبل‌کوین صرفاً تخمینی است.");
  } else if (threatensObligations || shortfallToman > 0 || (activeMonthlyIncomeToman === 0 && runwayAfterMonths != null && runwayAfterMonths < 2.5 && !isEssential)) {
    verdict = "do_not_buy";
    verdictLabel = "فعلاً خرید نکن";
    verdictTone = "neg";
    if (shortfallToman > 0) reasoningBullets.push(`نقدینگی آزاد شما برای این خرید حدود ${fmtToman(shortfallToman)} کسری دارد.`);
    if (threatensObligations) reasoningBullets.push("انجام این خرید پوشش تعهدات نزدیک (اقساط، چک‌ها و هزینه‌های ضروری) را به خطر می‌اندازد.");
    if (runwayAfterMonths != null && runwayAfterMonths < 3) reasoningBullets.push(`تاب‌آوری نقدینگی پس از خرید به حدود ${faNum(runwayAfterMonths, 1)} ماه کاهش می‌یابد که در شرایط نبود درآمد فعال پرریسک است.`);
  } else if (repairViable || (cheaperOptionViable && (activeMonthlyIncomeToman === 0 || (reserveDropPct != null && reserveDropPct >= 20)))) {
    verdict = "buy_cheaper_or_repair";
    verdictLabel = "خرید با مبلغ کمتر یا گزینه جایگزین";
    verdictTone = "warn";
    if (repairViable && input.repairCostToman) {
      reasoningBullets.push(`هزینه‌ی تعمیر (${fmtToman(input.repairCostToman)}) به شکل محسوسی کمتر از خرید کالای نو است و ذخایر نقدشونده‌ی شما را حفظ می‌کند.`);
    }
    if (cheaperOptionViable && input.cheaperAlternativeToman) {
      reasoningBullets.push(`گزینه‌ی ارزان‌تر (${fmtToman(input.cheaperAlternativeToman)}) نیاز شما را با فشار بسیار کمتر بر نقدینگی و فروش تتر کمتر برطرف می‌کند.`);
    }
  } else if (
    !isEssential &&
    (activeMonthlyIncomeToman === 0 ||
      (reserveDropPct != null && reserveDropPct >= 25) ||
      (runwayAfterMonths != null && runwayAfterMonths < 4))
  ) {
    verdict = "defer";
    verdictLabel = "به تعویق انداختن خرید";
    verdictTone = "warn";
    if (activeMonthlyIncomeToman === 0) reasoningBullets.push("در شرایط نبود درآمد فعال، حفظ نقدینگی و استیبل‌کوین برای پوشش مخارج ضروری ماه‌های آینده اولویت دارد.");
    if (reserveDropPct != null) reasoningBullets.push(`این خرید حدود ${faNum(reserveDropPct, 1)}٪ از کل نقدینگی آزاد شما را مصرف می‌کند.`);
    if (runwayBeforeMonths != null && runwayAfterMonths != null) {
      reasoningBullets.push(`تاب‌آوری مالی شما از ${faNum(runwayBeforeMonths, 1)} ماه به ${faNum(runwayAfterMonths, 1)} ماه کاهش می‌یابد.`);
    }
  } else {
    verdict = "buy_now";
    verdictLabel = "خرید در حال حاضر منطقی است";
    verdictTone = "pos";
    if (isEssential) reasoningBullets.push("کالا ضروری است و تعویق آن می‌تواند هزینه‌ی جانبی یا اختلال جدی ایجاد کند.");
    if (runwayAfterMonths != null) reasoningBullets.push(`پس از انجام خرید، همچنان حدود ${faNum(runwayAfterMonths, 1)} ماه پوشش هزینه‌های ضروری باقی می‌ماند.`);
    if (reserveDropPct != null) reasoningBullets.push(`سهم این خرید از کل نقدینگی آزاد حدود ${faNum(reserveDropPct, 1)}٪ است و تعهدات نزدیک شما همچنان پوشش داده می‌شوند.`);
  }

  if (budgetCheck.alreadyRegistered) {
    reasoningBullets.unshift(budgetCheck.note);
  }
  if (stalenessWarnings.length > 0) {
    reasoningBullets.push(stalenessWarnings[0]);
  }

  const summaryParagraph = (() => {
    if (verdict === "insufficient_data") {
      return `برای تصمیم‌گیری قابل اتکا درباره‌ی «${title}»، هنوز اطلاعات مالی شما کامل نیست (${missingItems.slice(0, 2).join(" ")}). تا تکمیل این موارد، فروش دارایی یا ثبت خرید قطعی پیشنهاد نمی‌شود.`;
    }
    if (verdict === "do_not_buy") {
      return `با توجه به ${employmentLabel} و تعهدات پیش‌رو (${fmtToman(obligationsNext30Toman)} در ۳۰ روز آینده)، خرید «${title}» با مبلغ ${fmtToman(estimatedToman!)} ذخایر لازم برای مخارج ضروری شما را تهدید می‌کند. حفظ نقدینگی در شرایط فعلی اولویت دارد.`;
    }
    if (verdict === "buy_cheaper_or_repair") {
      return `با توجه به نیاز شما به «${title}» و حساسیت نقدینگی در شرایط فعلی، به‌جای پرداخت کامل ${fmtToman(estimatedToman!)}، بررسی ${repairViable ? `تعمیر وسیله‌ی فعلی (${fmtToman(input.repairCostToman!)})` : `گزینه‌ی ارزان‌تر (${fmtToman(input.cheaperAlternativeToman!)})`} فشار مالی بسیار کمتری به ذخایر شما وارد می‌کند.`;
    }
    if (verdict === "defer") {
      return `چون «${title}» فوریت حیاتی ندارد و ${activeMonthlyIncomeToman === 0 ? "در حال حاضر درآمد فعالی ثبت نشده است" : "سهم قابل توجهی از نقدینگی آزاد را مصرف می‌کند"}، به تعویق انداختن خرید به مدت ۱ تا ۳ ماه و ذخیره کردن آن برای بررسی بعدی تصمیم کم‌ریسک‌تری است.`;
    }
    return `با توجه به ${isEssential ? "ضرورت خرید" : "توان مالی فعلی"}، پوشش تعهدات پیش‌رو و باقی ماندن ${fmtToman(liquidAfterPurchaseToman)} نقدینگی پس از خرید، انجام خرید «${title}» در شرایط فعلی منطقی ارزیابی می‌شود.`;
  })();

  return {
    title,
    estimatedToman,
    urgency,
    reason: input.reason ?? null,
    suggestedCategory,
    budgetCheck,
    dataHealth: {
      confidence,
      confidenceLabel,
      cashflowStatus,
      cashflowLabel,
      employmentStatus: emp.status,
      employmentLabel,
      activeMonthlyIncomeToman,
      fxRateToman,
      fxIsEstimated,
      fxIsStale,
      missingItems,
      stalenessWarnings,
      canRecommendAssetSale,
    },
    necessityAnalysis: {
      isEssential,
      repairViable,
      cheaperOptionViable,
      inflationNote,
      points: necessityPoints,
    },
    liquidityImpact: {
      purchaseAmountToman,
      totalFeesToman: totalEstimatedFeeToman,
      totalCashOutToman,
      freeBankToman,
      exchangeToman,
      spendableStablecoinToman,
      totalLiquidBeforeToman,
      obligationsNext30Toman,
      obligationsNext90Toman,
      earmarkedGoalsToman,
      essentialMonthlyExpenseToman,
      liquidAfterPurchaseToman,
      runwayBeforeMonths,
      runwayAfterMonths,
      reserveDropPct,
      threatensObligations,
      goalImpactNote,
    },
    fundingPlan: {
      needsStablecoinSale,
      totalNeededToman: purchaseAmountToman,
      shortfallToman,
      totalStablecoinToSellUsd,
      totalEstimatedFeeToman,
      netProceedsToman,
      remainingStablecoinUsd,
      steps,
      availableStablecoins,
      summaryText: fundingSummaryText,
    },
    verdict,
    verdictLabel,
    verdictTone,
    reasoningBullets,
    summaryParagraph,
    actions: {
      canAddToBudget: estimatedToman != null && !budgetCheck.alreadyRegistered,
      canSaveForLater: !budgetCheck.alreadyRegistered || budgetCheck.matchType !== "saved_decision",
      needsCashflowCompletion: cashflowStatus !== "complete",
      needsEmploymentUpdate: emp.status === "unknown",
    },
  };
}
