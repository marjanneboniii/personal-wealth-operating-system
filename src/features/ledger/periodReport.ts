import { D, Decimal } from "@/domain/decimal";
import type { TxRow } from "@/features/ledger/queries";
import {
  buildMonthlyReport,
  reportMonthKey,
  reportMonthRange,
  shiftReportMonth,
  type MonthlyReport,
  type ReportMonth,
  type StablecoinConversionPath,
  type StablecoinOutflowItem,
} from "@/features/ledger/monthlyReport";
import { JALALI_MONTHS, jalaliMonthLength, jalaliToIso, persianAssetName, toFaDigits, toJalali } from "@/lib/format";
import { plainAccountName } from "@/lib/tx";

export type ReportPeriodMonths = 1 | 3 | 6 | 9 | 12;

export const REPORT_PERIOD_OPTIONS: { months: ReportPeriodMonths; label: string; shortLabel: string }[] = [
  { months: 1, label: "گزارش ماهانه", shortLabel: "۱ ماهه" },
  { months: 3, label: "گزارش سه‌ماهه", shortLabel: "۳ ماهه" },
  { months: 6, label: "گزارش شش‌ماهه", shortLabel: "۶ ماهه" },
  { months: 9, label: "گزارش نه‌ماهه", shortLabel: "۹ ماهه" },
  { months: 12, label: "گزارش یک‌ساله", shortLabel: "۱۲ ماهه" },
];

export function parseReportPeriod(raw: string | string[] | undefined): ReportPeriodMonths {
  const val = typeof raw === "string" ? raw : "";
  if (val === "3" || val === "3m") return 3;
  if (val === "6" || val === "6m") return 6;
  if (val === "9" || val === "9m") return 9;
  if (val === "12" || val === "12m") return 12;
  return 1;
}

export function reportPeriodWindow(
  endMonth: ReportMonth,
  periodMonths: ReportPeriodMonths,
): {
  startMonth: ReportMonth;
  endMonth: ReportMonth;
  months: ReportMonth[];
  from: string;
  to: string;
  totalDays: number;
} {
  const months: ReportMonth[] = [];
  for (let i = periodMonths - 1; i >= 0; i--) {
    months.push(shiftReportMonth(endMonth, -i));
  }
  const startMonth = months[0];
  const from = jalaliToIso(startMonth.y, startMonth.m, 1);
  const endDays = jalaliMonthLength(endMonth.y, endMonth.m);
  const to = jalaliToIso(endMonth.y, endMonth.m, endDays);
  const totalDays = months.reduce((sum, m) => sum + jalaliMonthLength(m.y, m.m), 0);
  return { startMonth, endMonth, months, from, to, totalDays };
}

export type MonthlySeriesPoint = {
  key: string;
  label: string;
  shortLabel: string;
  income: string;
  expense: string;
  net: string;
  debtPaid: string;
  plannedPurchase: string;
  savingsRate: number | null;
  expenseDeltaToman: string | null;
  expenseDeltaPct: number | null;
  stablecoinTomanOut: string;
  stablecoinBankNetToman: string;
};

export type CategoryTrendItem = {
  name: string;
  code: string | null;
  totalToman: string;
  share: number;
  firstHalfAvg: string;
  secondHalfAvg: string;
  deltaPct: number | null;
  direction: "up" | "down" | "flat";
};

export type ExpenseTrajectoryAnalysis = {
  direction: "increasing" | "decreasing" | "stable" | "insufficient";
  slopeTomanPerMonth: string;
  firstHalfAvgExpense: string;
  secondHalfAvgExpense: string;
  halfShiftPct: number | null;
  avgMonthlyExpense: string;
  avgDailyExpense: string;
  peakMonth: { label: string; expense: string } | null;
  troughMonth: { label: string; expense: string } | null;
  volatilityPct: number | null;
  increasingCategories: CategoryTrendItem[];
  decreasingCategories: CategoryTrendItem[];
};

export type BankMonthlyBreakdown = {
  monthKey: string;
  monthLabel: string;
  inflow: string;
  outflow: string;
  net: string;
};

export type BankEngineeringAccount = {
  name: string;
  inflow: string;
  outflow: string;
  net: string;
  count: number;
  inflowShare: number;
  outflowShare: number;
  avgOutflowTicket: string;
  retentionPct: number | null;
  role: "accumulation" | "pass-through" | "spending";
  monthly: BankMonthlyBreakdown[];
};

export type BankEngineeringSummary = {
  totalInflow: string;
  totalOutflow: string;
  netFlow: string;
  concentrationPct: number;
  topOutflowBank: string | null;
  accounts: BankEngineeringAccount[];
};

export type StablecoinPurposeSplit = {
  operatingToman: string;
  debtToman: string;
  budgetToman: string;
  reserveToman: string;
  operatingPct: number;
  debtPct: number;
  budgetPct: number;
  reservePct: number;
};

export type StablecoinMonthlyRow = {
  monthKey: string;
  monthLabel: string;
  shortLabel: string;
  soldCoins: string;
  boughtCoins: string;
  netCoins: string;
  soldToman: string;
  bankNetToman: string;
  transferFeeToman: string;
  sellCount: number;
  impliedRate: string | null;
  sellCoinsDeltaPct: number | null;
  purpose: StablecoinPurposeSplit;
};

export type StablecoinPurposeTrend = {
  operatingDirection: "increasing" | "decreasing" | "stable" | "insufficient";
  debtDirection: "increasing" | "decreasing" | "stable" | "insufficient";
  budgetDirection: "increasing" | "decreasing" | "stable" | "insufficient";
  operatingHalfShiftPct: number | null;
  debtHalfShiftPct: number | null;
  budgetHalfShiftPct: number | null;
};

export type StablecoinEngineeringSummary = {
  totalTomanOut: string;
  totalBankNetToman: string;
  totalTransferFeeToman: string;
  totalSoldCoins: string;
  totalBoughtCoins: string;
  netCoins: string;
  replacementRatioPct: number | null;
  liquidationTrend: "increasing" | "decreasing" | "stable" | "insufficient";
  liquidationHalfShiftPct: number | null;
  feeRatioPct: number | null;
  fundingDependencyPct: number | null;
  weightedAvgUsdRate: string | null;
  fxOpportunityDeltaToman: string | null;
  realizedPnlToman: string | null;
  netCoinFlowLabel: "liquidation" | "accumulation" | "balanced";
  purposeTotals: StablecoinPurposeSplit;
  purposeTrend: StablecoinPurposeTrend;
  items: StablecoinOutflowItem[];
  paths: StablecoinConversionPath[];
  byMonth: StablecoinMonthlyRow[];
};

export type FxMacroMonthlyRow = {
  monthKey: string;
  monthLabel: string;
  shortLabel: string;
  tetherRate: string | null;
  tetherMoMPct: number | null;
  incomeToman: string;
  incomeUsd: string;
  expenseToman: string;
  expenseUsd: string;
  debtPaidToman: string;
  plannedPurchaseToman: string;
  dsrPct: number | null;
};

export type FxMacroEngineeringSummary = {
  startRate: string | null;
  endRate: string | null;
  currentRate: string | null;
  tetherGrowthPct: number | null;
  totalIncomeUsd: string;
  totalExpenseUsd: string;
  nominalExpenseHalfShiftPct: number | null;
  realExpenseUsdHalfShiftPct: number | null;
  nominalIncomeHalfShiftPct: number | null;
  realIncomeUsdHalfShiftPct: number | null;
  fxPriceEffectToman: string | null;
  realVolumeEffectToman: string | null;
  fxPassThroughElasticity: number | null;
  incomePurchasingPowerDeltaToman: string | null;
  dsrPct: number | null;
  expenseCoveragePct: number | null;
  incomeCoverageWithDebtPct: number | null;
  hasActiveIncome: boolean;
  avgMonthlyBurnUsd: string;
  avgMonthlyNeedToman: string;
  liquidToman: string | null;
  runwayMonths: number | null;
  stress20ExtraMonthlyToman: string | null;
  stress20ExtraMonthlyUsd: string | null;
  stress40ExtraMonthlyToman: string | null;
  stress40ExtraMonthlyUsd: string | null;
  byMonth: FxMacroMonthlyRow[];
};

export type GroupPurchasingPowerStatus =
  | "price_inflation"
  | "reduced_consumption"
  | "expanded"
  | "stable";

export type GroupPurchasingPowerItem = {
  name: string;
  code: string | null;
  totalToman: string;
  totalUsd: string;
  share: number;
  tomanDeltaPct: number | null;
  usdDeltaPct: number | null;
  priceInflationPct: number | null;
  status: GroupPurchasingPowerStatus;
};

export type GroupPurchasingPowerSummary = {
  hasComparison: boolean;
  items: GroupPurchasingPowerItem[];
  priceInflationGroups: GroupPurchasingPowerItem[];
  reducedConsumptionGroups: GroupPurchasingPowerItem[];
  expandedGroups: GroupPurchasingPowerItem[];
};

export type BudgetSnapshotInput = {
  name: string;
  limitToman: string;
  spentToman: string;
  remainingToman: string;
  usagePct: number;
  over: boolean;
  periodStart: string;
  periodEnd: string;
};

export type GoalSnapshotInput = {
  name: string;
  targetToman: string;
  savedToman: string;
  remainingToman: string;
  progressPct: number;
  targetDate: string | null;
};

export type UpcomingCommitmentItem = {
  id: string;
  title: string;
  dueDate: string;
  amountToman: string;
  kind: string;
};

export type UpcomingCommitmentsInput = {
  realBankBalanceToman: string;
  pendingIssuedChequesToman: string;
  pendingIssuedChequesCount: number;
  freeBankBalanceToman: string;
  next30DaysObligationsToman: string;
  next30DaysCount: number;
  freeBalanceShortfallToman: string;
  hasFreeBalanceWarning: boolean;
  items: UpcomingCommitmentItem[];
};

export type RecurringItemSummary = {
  label: string;
  monthlyToman: string;
  category: string;
  kind: "recurring" | "installment" | "premium";
};

export type RecurringSummaryInput = {
  monthlyTotalToman: string;
  next12Toman: string;
  subscriptionsCount: number;
  installmentsCount: number;
  premiumsCount: number;
  topItems: RecurringItemSummary[];
};

export type AssetClassMixItem = {
  className: string;
  color: string;
  valueToman: string;
  sharePct: number;
};

export type SubscriptionSummaryInput = {
  periodTotalToman: string;
  annualTotalToman: string;
  paymentCount: number;
  topServices: { name: string; count: number; totalToman: string }[];
};

export type AssetTradeItem = {
  symbol: string;
  persianName: string;
  buyCount: number;
  sellCount: number;
  buyQty: string;
  sellQty: string;
  buyToman: string;
  sellToman: string;
  realizedPnlToman: string | null;
};

export type AssetTradesSummary = {
  hasActivity: boolean;
  totalBuyToman: string;
  totalSellToman: string;
  tradeCount: number;
  totalRealizedPnlToman: string | null;
  items: AssetTradeItem[];
};

export type TagExpenseItem = {
  tag: string;
  count: number;
  totalToman: string;
  sharePct: number;
};

export type NetWorthSnapshotInput = {
  totalAssetsToman: string;
  totalLiabilitiesToman: string;
  netWorthToman: string;
  liquidToman: string;
  availableCashToman: string;
  byClass?: AssetClassMixItem[];
};

export type ExecutiveSummary = {
  headline: string;
  status: "positive" | "warning" | "negative";
  highlights: string[];
  alerts: string[];
};

export type PeriodComparisonSummary = {
  hasData: boolean;
  prevFrom: string;
  prevTo: string;
  prevIncome: string;
  prevExpense: string;
  prevNet: string;
  prevDebtPaid: string;
  incomeDeltaToman: string;
  incomeDeltaPct: number | null;
  expenseDeltaToman: string;
  expenseDeltaPct: number | null;
  netDeltaToman: string;
  debtPaidDeltaToman: string;
};

export type CostStructureSummary = {
  essentialToman: string;
  discretionaryToman: string;
  essentialPct: number;
  discretionaryPct: number;
  fixedToman: string;
  variableToman: string;
  fixedPct: number;
  variablePct: number;
  unclassifiedCount: number;
};

export type DataQualitySummary = {
  totalFetchedCount: number;
  inWindowCount: number;
  mayBeTruncated: boolean;
  missingFxCount: number;
  uncategorizedExpenseCount: number;
  nonCashCount: number;
  scoreLabel: string;
};

export type BudgetReportSummary = {
  hasData: boolean;
  totalLimitToman: string;
  totalSpentToman: string;
  usagePct: number;
  overCount: number;
  items: BudgetSnapshotInput[];
};

export type GoalsReportSummary = {
  hasData: boolean;
  totalTargetToman: string;
  totalSavedToman: string;
  avgProgressPct: number;
  items: GoalSnapshotInput[];
};

export type NetWorthBridgeSummary = {
  hasData: boolean;
  totalAssetsToman: string;
  totalLiabilitiesToman: string;
  netWorthToman: string;
  liquidToman: string;
  availableCashToman: string;
  periodNetCashflowToman: string;
  debtPaidToman: string;
  impliedStartNetWorthApproxToman: string;
  debtToAssetPct?: number | null;
  assetClassMix?: AssetClassMixItem[];
};

export type PeriodReportContext = {
  fxHistory?: { effectiveDate: string; rate: string }[];
  liquidToman?: string | null;
  totalLiabilitiesToman?: string | null;
  realizedStablecoinPnlToman?: string | null;
  realizedPnlBySymbol?: { symbol: string; pnlToman: string }[];
  previousPeriodTxs?: TxRow[];
  budgetSummary?: BudgetSnapshotInput[] | null;
  goalsSummary?: GoalSnapshotInput[] | null;
  upcomingCommitments?: UpcomingCommitmentsInput | null;
  recurringSummary?: RecurringSummaryInput | null;
  subscriptionSummary?: SubscriptionSummaryInput | null;
  netWorthSnapshot?: NetWorthSnapshotInput | null;
  totalFetchedCount?: number;
  fetchLimit?: number;
};

export type PeriodFinancialReport = {
  periodMonths: ReportPeriodMonths;
  periodLabel: string;
  startMonth: ReportMonth;
  endMonth: ReportMonth;
  from: string;
  to: string;
  totalDays: number;
  /** Aggregated report data across the selected period (compatible with all standard sections). */
  aggregate: MonthlyReport;
  /** Month-by-month series across the selected period. */
  monthlySeries: MonthlySeriesPoint[];
  /** Expense trajectory (increasing / decreasing path + category drivers). */
  expenseTrajectory: ExpenseTrajectoryAnalysis;
  /** Deep financial engineering of bank & cash accounts (monthly + cumulative). */
  bankEngineering: BankEngineeringSummary;
  /** Deep financial engineering of stablecoins (monthly + cumulative + purpose split). */
  stablecoinEngineering: StablecoinEngineeringSummary;
  /** Non-stablecoin capital asset buy/sell/swap activity & realized P&L summary. */
  assetTrades?: AssetTradesSummary;
  /** Macro Tether/FX impact on expenses, real USD purchasing power & financial ratios. */
  fxMacroEngineering: FxMacroEngineeringSummary;
  /** Group-by-group purchasing power, consumption shift & price inflation analysis. */
  groupPurchasingPower: GroupPurchasingPowerSummary;
  /** High-level executive summary with key highlights and alerts. */
  executiveSummary: ExecutiveSummary;
  /** Comparison against the immediately preceding equivalent period. */
  periodComparison: PeriodComparisonSummary;
  /** Cost structure split (essential/discretionary and fixed/variable). */
  costStructure: CostStructureSummary;
  /** Project / hashtag expense totals across the period. */
  expenseByTag?: TagExpenseItem[];
  /** Data completeness & quality indicators. */
  dataQuality: DataQualitySummary;
  /** Budget vs. actual summary (when provided). */
  budgetReport: BudgetReportSummary;
  /** Financial goals progress summary (when provided). */
  goalsReport: GoalsReportSummary;
  /** Upcoming 30-day obligations & free bank cash (when provided). */
  upcomingReport: UpcomingCommitmentsInput | null;
  /** Active recurring payments / subscriptions / installments (when provided). */
  recurringReport: RecurringSummaryInput | null;
  /** Paid subscriptions summary included inside the PDF sheet (when provided). */
  subscriptionReport?: SubscriptionSummaryInput | null;
  /** Balance sheet snapshot & approximate net worth bridge. */
  netWorthBridge: NetWorthBridgeSummary;
};

function shortMonthLabel(m: ReportMonth): string {
  return `${JALALI_MONTHS[m.m - 1]} ${toFaDigits(String(m.y).slice(-2))}`;
}

function fullMonthLabel(m: ReportMonth): string {
  return `${JALALI_MONTHS[m.m - 1]} ${toFaDigits(String(m.y))}`;
}

export function buildPeriodFinancialReport(
  txs: TxRow[],
  endMonth: ReportMonth,
  periodMonths: ReportPeriodMonths,
  rate: string | null,
  context?: PeriodReportContext,
): PeriodFinancialReport {
  const window = reportPeriodWindow(endMonth, periodMonths);
  const periodMeta =
    REPORT_PERIOD_OPTIONS.find((p) => p.months === periodMonths) ?? REPORT_PERIOD_OPTIONS[0];

  // Bucket transactions by Jalali month key.
  // If an installment repayment was paid early (e.g. late Shahrivar for a 1 Mehr due date),
  // attribute it to its `installmentDueDate` month when that due date also falls inside
  // the report window so early payments don't show up as debt for the prior month.
  const byMonthTx = new Map<string, TxRow[]>();
  for (const m of window.months) {
    byMonthTx.set(reportMonthKey(m), []);
  }
  const inWindowTxs: TxRow[] = [];
  for (const tx of txs) {
    if (tx.entryDate < window.from || tx.entryDate > window.to) continue;
    inWindowTxs.push(tx);
    const useDueDate =
      (tx.type === "debt_repayment" || tx.type === "installment") &&
      Boolean(tx.installmentDueDate) &&
      tx.installmentDueDate! >= window.from &&
      tx.installmentDueDate! <= window.to;
    const j = toJalali(useDueDate ? tx.installmentDueDate! : tx.entryDate);
    const key = reportMonthKey({ y: j.y, m: j.m });
    const bucket = byMonthTx.get(key);
    if (bucket) bucket.push(tx);
  }

  // Build individual monthly reports + aggregate report
  const consumedTransferGross = new Map<string, Decimal>();
  const perMonthReports: { month: ReportMonth; key: string; report: MonthlyReport }[] =
    window.months.map((m) => {
      const key = reportMonthKey(m);
      return {
        month: m,
        key,
        report: buildMonthlyReport(byMonthTx.get(key) ?? [], m, rate, {
          contextTxs: inWindowTxs,
          consumedTransferGross,
        }),
      };
    });

  // For 1m, aggregate is just that month's report; for multi-month, buildMonthlyReport over all window txs
  // and preserve exact total sums across months.
  const aggregate =
    periodMonths === 1
      ? perMonthReports[0].report
      : buildMonthlyReport(inWindowTxs, endMonth, rate);

  // Override dailyExpense for 1m only; for multi-month keep daily empty so UI shows monthly comparison
  const monthlySeries: MonthlySeriesPoint[] = perMonthReports.map((entry, idx) => {
    const prev = idx > 0 ? perMonthReports[idx - 1].report : null;
    const exp = D(entry.report.expense);
    const prevExp = prev ? D(prev.expense) : null;
    const delta = prevExp ? exp.sub(prevExp) : null;
    const deltaPct =
      prevExp && prevExp.gt(0) && delta ? Number(delta.div(prevExp).mul(100).toFixed(1)) : null;

    return {
      key: entry.key,
      label: fullMonthLabel(entry.month),
      shortLabel: shortMonthLabel(entry.month),
      income: entry.report.income,
      expense: entry.report.expense,
      net: entry.report.net,
      debtPaid: entry.report.debtPaid,
      plannedPurchase: entry.report.plannedPurchase,
      savingsRate: entry.report.savingsRate,
      expenseDeltaToman: delta ? delta.toFixed(0) : null,
      expenseDeltaPct: deltaPct,
      stablecoinTomanOut: entry.report.stablecoinLiquidity.totalTomanOut,
      stablecoinBankNetToman: entry.report.stablecoinLiquidity.totalBankNetToman,
    };
  });

  // ── 1. Expense Trajectory & Cost Path Analysis ──
  const expValues = perMonthReports.map((m) => Number(m.report.expense));
  const totalExpDec = D(aggregate.expense);
  const avgMonthlyExp = totalExpDec.div(periodMonths);
  const avgDailyExp = window.totalDays > 0 ? totalExpDec.div(window.totalDays) : Decimal.zero();

  // Linear regression slope (Toman/month) over months with activity
  let slope = 0;
  const n = expValues.length;
  if (n >= 2) {
    const meanX = (n - 1) / 2;
    const meanY = expValues.reduce((s, v) => s + v, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (i - meanX) * (expValues[i] - meanY);
      den += (i - meanX) * (i - meanX);
    }
    slope = den > 0 ? num / den : 0;
  }

  const splitIdx = Math.max(1, Math.floor(n / 2));
  const firstHalf = perMonthReports.slice(0, splitIdx);
  const secondHalf = perMonthReports.slice(splitIdx);
  const firstHalfAvg =
    firstHalf.length > 0
      ? firstHalf.reduce((s, m) => s.add(m.report.expense), Decimal.zero()).div(firstHalf.length)
      : Decimal.zero();
  const secondHalfAvg =
    secondHalf.length > 0
      ? secondHalf.reduce((s, m) => s.add(m.report.expense), Decimal.zero()).div(secondHalf.length)
      : Decimal.zero();
  const halfShiftPct =
    n >= 2 && firstHalfAvg.gt(0)
      ? Number(secondHalfAvg.sub(firstHalfAvg).div(firstHalfAvg).mul(100).toFixed(1))
      : null;

  let direction: ExpenseTrajectoryAnalysis["direction"] = "insufficient";
  const nonZeroMonths = expValues.filter((v) => v > 0);
  if (n >= 2 && nonZeroMonths.length >= 2) {
    const avgNum = Number(avgMonthlyExp.toFixed(0));
    const relSlope = avgNum > 0 ? (slope / avgNum) * 100 : 0;
    if (relSlope >= 4 || (halfShiftPct !== null && halfShiftPct >= 5)) {
      direction = "increasing";
    } else if (relSlope <= -4 || (halfShiftPct !== null && halfShiftPct <= -5)) {
      direction = "decreasing";
    } else {
      direction = "stable";
    }
  }

  const activeMonthly = perMonthReports.filter((m) => D(m.report.expense).gt(0));
  const sortedByExp = [...activeMonthly].sort((a, b) => D(b.report.expense).cmp(D(a.report.expense)));
  const peakMonth = sortedByExp[0]
    ? { label: fullMonthLabel(sortedByExp[0].month), expense: sortedByExp[0].report.expense }
    : null;
  const troughMonth =
    sortedByExp.length > 1
      ? {
          label: fullMonthLabel(sortedByExp[sortedByExp.length - 1].month),
          expense: sortedByExp[sortedByExp.length - 1].report.expense,
        }
      : null;

  let volatilityPct: number | null = null;
  if (activeMonthly.length >= 2) {
    const vals = activeMonthly.map((m) => Number(m.report.expense));
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    if (mean > 0) {
      const variance = vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length;
      volatilityPct = Number(((Math.sqrt(variance) / mean) * 100).toFixed(1));
    }
  }

  // Category drivers across first half vs second half
  const categoryTrends: CategoryTrendItem[] = aggregate.expenseByGroup.map((grp) => {
    const firstSum = firstHalf.reduce((s, m) => {
      const hit = m.report.expenseByGroup.find((g) => g.name === grp.name);
      return hit ? s.add(hit.toman) : s;
    }, Decimal.zero());
    const secondSum = secondHalf.reduce((s, m) => {
      const hit = m.report.expenseByGroup.find((g) => g.name === grp.name);
      return hit ? s.add(hit.toman) : s;
    }, Decimal.zero());
    const fAvg = firstHalf.length > 0 ? firstSum.div(firstHalf.length) : Decimal.zero();
    const sAvg = secondHalf.length > 0 ? secondSum.div(secondHalf.length) : Decimal.zero();
    const deltaPct =
      n >= 2 && fAvg.gt(0) ? Number(sAvg.sub(fAvg).div(fAvg).mul(100).toFixed(1)) : null;
    const catDir: CategoryTrendItem["direction"] =
      deltaPct === null
        ? "flat"
        : deltaPct >= 5
          ? "up"
          : deltaPct <= -5
            ? "down"
            : "flat";
    return {
      name: grp.name,
      code: grp.code,
      totalToman: grp.toman,
      share: grp.share,
      firstHalfAvg: fAvg.toFixed(0),
      secondHalfAvg: sAvg.toFixed(0),
      deltaPct,
      direction: catDir,
    };
  });

  const increasingCategories = categoryTrends
    .filter((c) => c.direction === "up")
    .sort((a, b) => (b.deltaPct ?? 0) - (a.deltaPct ?? 0))
    .slice(0, 4);
  const decreasingCategories = categoryTrends
    .filter((c) => c.direction === "down")
    .sort((a, b) => (a.deltaPct ?? 0) - (b.deltaPct ?? 0))
    .slice(0, 4);

  // ── 2. Deep Financial Engineering of Bank & Cash Accounts ──
  const totalBankInflow = aggregate.accountFlows.reduce((s, a) => s.add(a.inflow), Decimal.zero());
  const totalBankOutflow = aggregate.accountFlows.reduce((s, a) => s.add(a.outflow), Decimal.zero());

  // Herfindahl concentration index for outflows across accounts (0..100%)
  let hhi = 0;
  if (totalBankOutflow.gt(0)) {
    for (const a of aggregate.accountFlows) {
      const share = D(a.outflow).div(totalBankOutflow).toNumber();
      hhi += share * share;
    }
  }
  const concentrationPct = Number((hhi * 100).toFixed(0));

  const bankAccounts: BankEngineeringAccount[] = aggregate.accountFlows.map((acct) => {
    const inf = D(acct.inflow);
    const out = D(acct.outflow);
    const net = inf.sub(out);
    const inflowShare = totalBankInflow.gt(0) ? Number(inf.div(totalBankInflow).mul(100).toFixed(1)) : 0;
    const outflowShare = totalBankOutflow.gt(0) ? Number(out.div(totalBankOutflow).mul(100).toFixed(1)) : 0;
    const retentionPct = inf.gt(0) ? Number(net.div(inf).mul(100).toFixed(1)) : null;
    const avgOutflowTicket = acct.count > 0 ? out.div(acct.count).toFixed(0) : "0";
    const role: BankEngineeringAccount["role"] =
      net.gt(0) && (retentionPct ?? 0) >= 15
        ? "accumulation"
        : out.gt(inf) && inf.gt(0) && out.sub(inf).div(out).gt(0.25)
          ? "spending"
          : out.gt(0) && inf.isZero()
            ? "spending"
            : "pass-through";

    const monthly: BankMonthlyBreakdown[] = perMonthReports.map((m) => {
      const match = m.report.accountFlows.find(
        (x) => plainAccountName(x.name) === plainAccountName(acct.name),
      );
      const mIn = match ? D(match.inflow) : Decimal.zero();
      const mOut = match ? D(match.outflow) : Decimal.zero();
      return {
        monthKey: m.key,
        monthLabel: shortMonthLabel(m.month),
        inflow: mIn.toFixed(0),
        outflow: mOut.toFixed(0),
        net: mIn.sub(mOut).toFixed(0),
      };
    });

    return {
      name: acct.name,
      inflow: acct.inflow,
      outflow: acct.outflow,
      net: net.toFixed(0),
      count: acct.count,
      inflowShare,
      outflowShare,
      avgOutflowTicket,
      retentionPct,
      role,
      monthly,
    };
  });

  const topOutflowAcct = [...bankAccounts].sort((a, b) => D(b.outflow).cmp(D(a.outflow)))[0];

  // ── 3. Deep Financial Engineering of Stablecoins (Monthly + Cumulative) ──
  const totalCashNeeds = D(aggregate.expense)
    .add(aggregate.debtPaid)
    .add(aggregate.plannedPurchase);

  const totalSoldCoins = aggregate.stablecoinLiquidity.items.reduce(
    (s, item) => s.add(item.soldQty),
    Decimal.zero(),
  );

  const STABLE_SET = new Set(["USDT", "USDC", "USDS", "USDE", "USDG", "PYUSD"]);
  const classifyTrend = (
    vals: number[],
  ): { direction: "increasing" | "decreasing" | "stable" | "insufficient"; halfShiftPct: number | null } => {
    if (vals.length < 2) return { direction: "insufficient", halfShiftPct: null };
    const nonZero = vals.filter((v) => v > 0);
    if (nonZero.length < 2) return { direction: "insufficient", halfShiftPct: null };
    const mid = Math.max(1, Math.floor(nonZero.length / 2));
    const f = nonZero.slice(0, mid);
    const s = nonZero.slice(mid);
    const fAvg = f.reduce((a, b) => a + b, 0) / f.length;
    const sAvg = s.reduce((a, b) => a + b, 0) / s.length;
    const halfShift = fAvg > 0 ? Number((((sAvg - fAvg) / fAvg) * 100).toFixed(1)) : null;
    if (halfShift !== null && halfShift >= 5) return { direction: "increasing", halfShiftPct: halfShift };
    if (halfShift !== null && halfShift <= -5) return { direction: "decreasing", halfShiftPct: halfShift };
    return { direction: "stable", halfShiftPct: halfShift };
  };

  // Monthly stablecoin quantities, implied rates, and purpose attribution
  // Carry forward unspent stablecoin bank reserve (`reserveToman`) from each month into the next month
  // so expenses/installments paid in later months from earlier stablecoin sales are properly attributed.
  let carryoverReserve = Decimal.zero();
  const stablecoinByMonthRaw = perMonthReports.map((m) => {
    const mTxs = byMonthTx.get(m.key) ?? [];
    let boughtCoins = Decimal.zero();
    let directBudget = Decimal.zero();
    let directDebt = Decimal.zero();
    let directGeneral = Decimal.zero();

    for (const tx of mTxs) {
      if (tx.type === "buy") {
        for (const l of tx.lines) {
          const sym = (l.symbol || "").toUpperCase();
          if (l.accountType === "asset" && STABLE_SET.has(sym) && D(l.quantity).gt(0)) {
            boughtCoins = boughtCoins.add(l.quantity);
          }
        }
      } else if (tx.type === "sell" || tx.type === "fx" || tx.type === "fx_convert") {
        const outLines = tx.lines.filter((l) => {
          const sym = (l.symbol || "").toUpperCase();
          return l.accountType === "asset" && sym !== "" && sym !== "IRT" && sym !== "IRR" && D(l.quantity).lt(0);
        });
        const irtLeg = tx.lines.find(
          (l) => l.accountType === "asset" && (l.symbol === "IRT" || l.symbol === "IRR") && D(l.quantity).gt(0),
        );
        if (outLines.length > 0 && irtLeg) {
          const legToman = irtLeg.symbol === "IRR" ? D(irtLeg.quantity).div(10) : D(irtLeg.quantity);
          const desc = tx.description ?? "";
          const tagsStr = (tx.tags ?? []).join(" ");
          if (/بودجه|خرید کلان|خرید بودجه/i.test(desc) || /budget|planned/i.test(tagsStr)) {
            directBudget = directBudget.add(legToman);
          } else if (/قسط|اقساط|بدهی|وام|تسهیلات/i.test(desc) || /debt|installment/i.test(tagsStr)) {
            directDebt = directDebt.add(legToman);
          } else {
            directGeneral = directGeneral.add(legToman);
          }
        }
      }
    }

    const soldCoins = m.report.stablecoinLiquidity.items.reduce(
      (s, it) => s.add(it.soldQty),
      Decimal.zero(),
    );
    const soldToman = D(m.report.stablecoinLiquidity.totalTomanOut);
    const bankNet = D(m.report.stablecoinLiquidity.totalBankNetToman);
    const impliedRate = soldCoins.gt(0) && soldToman.gt(0) ? soldToman.div(soldCoins).toFixed(0) : null;

    // Scale direct attributions to bankNet ratio, then cap at actual settled spend when present
    // so excess liquidity sold for a budget/debt stays in generalPool / reserveToman.
    const rawSum = directBudget.add(directDebt).add(directGeneral);
    const scale = rawSum.gt(0) && bankNet.gt(0) ? bankNet.div(rawSum) : Decimal.zero();
    const rawScaledBudget = D(directBudget.mul(scale).toFixed(0));
    const rawScaledDebt = D(directDebt.mul(scale).toFixed(0));
    const plannedPurchaseDec = D(m.report.plannedPurchase);
    const debtPaidDec = D(m.report.debtPaid);
    const scaledDirectBudget =
      plannedPurchaseDec.gt(0) && rawScaledBudget.gt(plannedPurchaseDec) ? plannedPurchaseDec : rawScaledBudget;
    const scaledDirectDebt =
      debtPaidDec.gt(0) && rawScaledDebt.gt(debtPaidDec) ? debtPaidDec : rawScaledDebt;
    const generalPool = bankNet.sub(scaledDirectBudget).sub(scaledDirectDebt).add(carryoverReserve);

    const remBudgetRaw = plannedPurchaseDec.sub(scaledDirectBudget);
    const remBudget = remBudgetRaw.gt(0) ? remBudgetRaw : Decimal.zero();
    const remDebtRaw = debtPaidDec.sub(scaledDirectDebt);
    const remDebt = remDebtRaw.gt(0) ? remDebtRaw : Decimal.zero();
    const remOp = D(m.report.expense);
    const totalRem = remBudget.add(remDebt).add(remOp);

    let allocOp = Decimal.zero();
    let allocDebt = Decimal.zero();
    let allocBudget = Decimal.zero();
    let allocReserve = Decimal.zero();

    if (generalPool.gt(0)) {
      if (totalRem.gt(0)) {
        if (generalPool.lte(totalRem)) {
          // Priority waterfall: contractual budget & debt/installment obligations are funded first
          // from the stablecoin bank pool, with any remainder covering operating expenses.
          allocBudget = generalPool.gte(remBudget) ? D(remBudget.toFixed(0)) : D(generalPool.toFixed(0));
          const afterBudget = generalPool.sub(allocBudget);
          allocDebt = afterBudget.gte(remDebt) ? D(remDebt.toFixed(0)) : afterBudget;
          allocOp = afterBudget.sub(allocDebt);
        } else {
          allocBudget = D(remBudget.toFixed(0));
          allocDebt = D(remDebt.toFixed(0));
          allocOp = D(remOp.toFixed(0));
          allocReserve = generalPool.sub(allocBudget).sub(allocDebt).sub(allocOp);
        }
      } else {
        allocReserve = generalPool;
      }
    }

    const opToman = allocOp;
    const debtToman = scaledDirectDebt.add(allocDebt);
    const budgetToman = scaledDirectBudget.add(allocBudget);
    const resToman = allocReserve;
    carryoverReserve = resToman;
    const pTotal = opToman.add(debtToman).add(budgetToman).add(resToman);

    const purpose: StablecoinPurposeSplit = {
      operatingToman: opToman.toFixed(0),
      debtToman: debtToman.toFixed(0),
      budgetToman: budgetToman.toFixed(0),
      reserveToman: resToman.toFixed(0),
      operatingPct: pTotal.gt(0) ? Number(opToman.div(pTotal).mul(100).toFixed(1)) : 0,
      debtPct: pTotal.gt(0) ? Number(debtToman.div(pTotal).mul(100).toFixed(1)) : 0,
      budgetPct: pTotal.gt(0) ? Number(budgetToman.div(pTotal).mul(100).toFixed(1)) : 0,
      reservePct: pTotal.gt(0) ? Number(resToman.div(pTotal).mul(100).toFixed(1)) : 0,
    };

    return {
      monthKey: m.key,
      monthLabel: fullMonthLabel(m.month),
      shortLabel: shortMonthLabel(m.month),
      soldCoins: soldCoins.toFixed(2).replace(/\.?0+$/, "") || "0",
      boughtCoins: boughtCoins.toFixed(2).replace(/\.?0+$/, "") || "0",
      netCoins: boughtCoins.sub(soldCoins).toFixed(2).replace(/\.?0+$/, "") || "0",
      soldToman: m.report.stablecoinLiquidity.totalTomanOut,
      bankNetToman: m.report.stablecoinLiquidity.totalBankNetToman,
      transferFeeToman: m.report.stablecoinLiquidity.totalTransferFeeToman,
      sellCount: m.report.stablecoinLiquidity.items.reduce((s, it) => s + it.sellCount, 0),
      impliedRate,
      purpose,
    };
  });

  const stablecoinByMonth: StablecoinMonthlyRow[] = stablecoinByMonthRaw.map((row, idx) => {
    const prev = idx > 0 ? stablecoinByMonthRaw[idx - 1] : null;
    const curCoins = D(row.soldCoins);
    const prevCoins = prev ? D(prev.soldCoins) : Decimal.zero();
    const sellCoinsDeltaPct =
      prev && prevCoins.gt(0)
        ? Number(curCoins.sub(prevCoins).div(prevCoins).mul(100).toFixed(1))
        : null;
    return { ...row, sellCoinsDeltaPct };
  });

  const totalBoughtCoinsAll = stablecoinByMonth.reduce((s, r) => s.add(r.boughtCoins), Decimal.zero());
  const netCoinsAll = totalBoughtCoinsAll.sub(totalSoldCoins);
  const replacementRatioPct = totalSoldCoins.gt(0)
    ? Number(totalBoughtCoinsAll.div(totalSoldCoins).mul(100).toFixed(1))
    : null;

  const liqTrend = classifyTrend(stablecoinByMonth.map((m) => Number(m.soldCoins)));
  const opPurposeTrend = classifyTrend(stablecoinByMonth.map((m) => Number(m.purpose.operatingToman)));
  const debtPurposeTrend = classifyTrend(stablecoinByMonth.map((m) => Number(m.purpose.debtToman)));
  const budgetPurposeTrend = classifyTrend(stablecoinByMonth.map((m) => Number(m.purpose.budgetToman)));

  const sumOp = stablecoinByMonth.reduce((s, m) => s.add(m.purpose.operatingToman), Decimal.zero());
  const sumDebt = stablecoinByMonth.reduce((s, m) => s.add(m.purpose.debtToman), Decimal.zero());
  const sumBudget = stablecoinByMonth.reduce((s, m) => s.add(m.purpose.budgetToman), Decimal.zero());
  const sumReserve = carryoverReserve;
  const sumPurposeTotal = sumOp.add(sumDebt).add(sumBudget).add(sumReserve);

  const purposeTotals: StablecoinPurposeSplit = {
    operatingToman: sumOp.toFixed(0),
    debtToman: sumDebt.toFixed(0),
    budgetToman: sumBudget.toFixed(0),
    reserveToman: sumReserve.toFixed(0),
    operatingPct: sumPurposeTotal.gt(0) ? Number(sumOp.div(sumPurposeTotal).mul(100).toFixed(1)) : 0,
    debtPct: sumPurposeTotal.gt(0) ? Number(sumDebt.div(sumPurposeTotal).mul(100).toFixed(1)) : 0,
    budgetPct: sumPurposeTotal.gt(0) ? Number(sumBudget.div(sumPurposeTotal).mul(100).toFixed(1)) : 0,
    reservePct: sumPurposeTotal.gt(0) ? Number(sumReserve.div(sumPurposeTotal).mul(100).toFixed(1)) : 0,
  };

  const stTotalOut = stablecoinByMonth.reduce((s, m) => s.add(m.soldToman), Decimal.zero());
  const stBankNet = stablecoinByMonth.reduce((s, m) => s.add(m.bankNetToman), Decimal.zero());
  const stFee = stablecoinByMonth.reduce((s, m) => s.add(m.transferFeeToman), Decimal.zero());
  const feeRatioPct = stTotalOut.gt(0) ? Number(stFee.div(stTotalOut).mul(100).toFixed(2)) : null;
  const fundingDependencyPct =
    totalCashNeeds.gt(0) && stBankNet.gt(0)
      ? Number(stBankNet.div(totalCashNeeds).mul(100).toFixed(1))
      : null;
  const weightedAvgUsdRate =
    totalSoldCoins.gt(0) && stTotalOut.gt(0) ? stTotalOut.div(totalSoldCoins).toFixed(0) : null;

  const fxOpportunityDeltaToman =
    rate && D(rate).gt(0) && totalSoldCoins.gt(0)
      ? stTotalOut.sub(totalSoldCoins.mul(rate)).toFixed(0)
      : null;

  // ── 4. Macro Tether/FX Impact & Real Purchasing Power Engineering ──
  const sortedFxHistory = [...(context?.fxHistory ?? [])]
    .filter((f) => Number(f.rate) > 0)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  const lookupHistoricalRate = (isoDate: string): string | null => {
    let best: string | null = null;
    for (const h of sortedFxHistory) {
      if (h.effectiveDate <= isoDate) best = D(h.rate).toFixed(0);
      else break;
    }
    return best;
  };

  const fxByMonthRaw = perMonthReports.map((m, idx) => {
    const mTxs = byMonthTx.get(m.key) ?? [];
    let incomeUsd = Decimal.zero();
    let expenseUsd = Decimal.zero();

    for (const tx of mTxs) {
      if (tx.type === "income") {
        const assetPos = tx.lines
          .filter((l) => l.accountType === "asset" && D(l.baseValue).gt(0))
          .reduce((s, l) => s.add(l.baseValue), Decimal.zero());
        if (assetPos.gt(0)) {
          incomeUsd = incomeUsd.add(assetPos);
        } else {
          const incAbs = tx.lines
            .filter((l) => l.accountType === "income")
            .reduce((s, l) => s.add(D(l.baseValue).abs()), Decimal.zero());
          incomeUsd = incomeUsd.add(incAbs);
        }
      } else if (tx.type === "expense" && !tx.categoryNonCash && !tx.isPlannedPurchase) {
        const expPos = tx.lines
          .filter((l) => l.accountType === "expense" && D(l.baseValue).gt(0))
          .reduce((s, l) => s.add(l.baseValue), Decimal.zero());
        if (expPos.gt(0)) {
          expenseUsd = expenseUsd.add(expPos);
        } else {
          const outAbs = tx.lines
            .filter((l) => l.accountType === "asset" || l.accountType === "liability")
            .reduce((s, l) => s.add(D(l.baseValue).abs()), Decimal.zero());
          expenseUsd = expenseUsd.add(outAbs);
        }
      }
    }

    const stImplied = stablecoinByMonth[idx]?.impliedRate;
    const expToman = D(m.report.expense);
    const incToman = D(m.report.income);
    const mRange = reportMonthRange(m.month);
    const histRate = lookupHistoricalRate(mRange.to);
    const isLastMonth = idx === perMonthReports.length - 1;
    let tetherRate: string | null = stImplied;
    if (!tetherRate && expenseUsd.gt(0) && expToman.gt(0)) {
      tetherRate = expToman.div(expenseUsd).toFixed(0);
    } else if (!tetherRate && incomeUsd.gt(0) && incToman.gt(0)) {
      tetherRate = incToman.div(incomeUsd).toFixed(0);
    } else if (!tetherRate && isLastMonth && rate && D(rate).gt(0)) {
      tetherRate = D(rate).toFixed(0);
    } else if (!tetherRate && histRate) {
      tetherRate = histRate;
    } else if (!tetherRate && (expToman.gt(0) || incToman.gt(0)) && rate && D(rate).gt(0)) {
      tetherRate = D(rate).toFixed(0);
    }

    const debtPaidToman = D(m.report.debtPaid);
    const dsrPct = incToman.gt(0) ? Number(debtPaidToman.div(incToman).mul(100).toFixed(1)) : null;

    return {
      monthKey: m.key,
      monthLabel: fullMonthLabel(m.month),
      shortLabel: shortMonthLabel(m.month),
      tetherRate,
      incomeToman: m.report.income,
      incomeUsd: incomeUsd.toFixed(2),
      expenseToman: m.report.expense,
      expenseUsd: expenseUsd.toFixed(2),
      debtPaidToman: m.report.debtPaid,
      plannedPurchaseToman: m.report.plannedPurchase,
      dsrPct,
    };
  });

  const fxByMonth: FxMacroMonthlyRow[] = fxByMonthRaw.map((row, idx) => {
    const prevRate = idx > 0 ? fxByMonthRaw[idx - 1].tetherRate : null;
    const tetherMoMPct =
      row.tetherRate && prevRate && D(prevRate).gt(0)
        ? Number(D(row.tetherRate).sub(prevRate).div(prevRate).mul(100).toFixed(1))
        : null;
    return { ...row, tetherMoMPct };
  });

  const ratedMonths = fxByMonth.filter((m) => m.tetherRate && D(m.tetherRate).gt(0));
  const startHistRate = lookupHistoricalRate(window.from);
  const startRate = startHistRate ?? ratedMonths[0]?.tetherRate ?? null;
  const endRate = rate && D(rate).gt(0) ? D(rate).toFixed(0) : (ratedMonths[ratedMonths.length - 1]?.tetherRate ?? null);
  const tetherGrowthPct =
    startRate && endRate && D(startRate).gt(0) && (ratedMonths.length >= 2 || startHistRate !== null)
      ? Number(D(endRate).sub(startRate).div(startRate).mul(100).toFixed(1))
      : null;

  const totalIncomeUsd = fxByMonth.reduce((s, m) => s.add(m.incomeUsd), Decimal.zero());
  const totalExpenseUsd = fxByMonth.reduce((s, m) => s.add(m.expenseUsd), Decimal.zero());

  const activeFx = fxByMonth.filter(
    (m) => D(m.expenseUsd).gt(0) && m.tetherRate && D(m.tetherRate).gt(0),
  );
  const fxSource = activeFx.length >= 2 ? activeFx : fxByMonth;
  const fxSplitIdx = Math.max(1, Math.floor(fxSource.length / 2));
  const fxFirstHalf = fxSource.slice(0, fxSplitIdx);
  const fxSecondHalf = fxSource.slice(fxSplitIdx);

  const avgDec = (arr: FxMacroMonthlyRow[], pick: (r: FxMacroMonthlyRow) => string) =>
    arr.length > 0 ? arr.reduce((s, r) => s.add(pick(r)), Decimal.zero()).div(arr.length) : Decimal.zero();

  const expUsd1 = avgDec(fxFirstHalf, (r) => r.expenseUsd);
  const expUsd2 = avgDec(fxSecondHalf, (r) => r.expenseUsd);
  const expToman1 = avgDec(fxFirstHalf, (r) => r.expenseToman);
  const expToman2 = avgDec(fxSecondHalf, (r) => r.expenseToman);

  const activeIncFx = fxByMonth.filter(
    (m) => D(m.incomeUsd).gt(0) || D(m.incomeToman).gt(0),
  );
  const incSource = activeIncFx.length >= 2 ? activeIncFx : fxByMonth;
  const incSplitIdx = Math.max(1, Math.floor(incSource.length / 2));
  const incFirstHalf = incSource.slice(0, incSplitIdx);
  const incSecondHalf = incSource.slice(incSplitIdx);
  const incUsd1 = avgDec(incFirstHalf, (r) => r.incomeUsd);
  const incUsd2 = avgDec(incSecondHalf, (r) => r.incomeUsd);
  const incToman1 = avgDec(incFirstHalf, (r) => r.incomeToman);
  const incToman2 = avgDec(incSecondHalf, (r) => r.incomeToman);

  const activeNominalExpHalfShiftPct =
    fxSource.length >= 2 && expToman1.gt(0)
      ? Number(expToman2.sub(expToman1).div(expToman1).mul(100).toFixed(1))
      : null;
  const effectiveNominalExpHalfShiftPct = halfShiftPct ?? activeNominalExpHalfShiftPct;

  const realExpenseUsdHalfShiftPct =
    fxSource.length >= 2 && expUsd1.gt(0)
      ? Number(expUsd2.sub(expUsd1).div(expUsd1).mul(100).toFixed(1))
      : null;
  const nominalIncomeHalfShiftPct =
    incSource.length >= 2 && incToman1.gt(0)
      ? Number(incToman2.sub(incToman1).div(incToman1).mul(100).toFixed(1))
      : null;
  const realIncomeUsdHalfShiftPct =
    incSource.length >= 2 && incUsd1.gt(0)
      ? Number(incUsd2.sub(incUsd1).div(incUsd1).mul(100).toFixed(1))
      : null;

  const rate1 =
    fxFirstHalf.filter((r) => r.tetherRate).length > 0
      ? fxFirstHalf
          .filter((r) => r.tetherRate)
          .reduce((s, r) => s.add(r.tetherRate!), Decimal.zero())
          .div(fxFirstHalf.filter((r) => r.tetherRate).length)
      : Decimal.zero();
  const rate2 =
    fxSecondHalf.filter((r) => r.tetherRate).length > 0
      ? fxSecondHalf
          .filter((r) => r.tetherRate)
          .reduce((s, r) => s.add(r.tetherRate!), Decimal.zero())
          .div(fxSecondHalf.filter((r) => r.tetherRate).length)
      : Decimal.zero();

  const fxPriceEffectToman =
    fxSource.length >= 2 && expUsd1.gt(0) && rate1.gt(0) && rate2.gt(0)
      ? expUsd1.mul(rate2.sub(rate1)).toFixed(0)
      : null;
  const realVolumeEffectToman =
    fxSource.length >= 2 && expUsd1.gt(0) && rate2.gt(0)
      ? expUsd2.sub(expUsd1).mul(rate2).toFixed(0)
      : null;

  const fxPassThroughElasticity =
    effectiveNominalExpHalfShiftPct !== null &&
    tetherGrowthPct !== null &&
    Math.abs(tetherGrowthPct) >= 1
      ? Number((effectiveNominalExpHalfShiftPct / tetherGrowthPct).toFixed(2))
      : null;

  const refRate = rate && D(rate).gt(0) ? D(rate) : endRate ? D(endRate) : null;
  const incomePurchasingPowerDeltaToman =
    refRate && totalIncomeUsd.gt(0) && D(aggregate.income).gt(0)
      ? D(aggregate.income).sub(totalIncomeUsd.mul(refRate)).toFixed(0)
      : null;

  const totalIncDec = D(aggregate.income);
  const hasActiveIncome = totalIncDec.gt(0);
  const dsrPct = totalIncDec.gt(0) ? Number(D(aggregate.debtPaid).div(totalIncDec).mul(100).toFixed(1)) : null;
  const expenseCoveragePct = totalExpDec.gt(0)
    ? Number(totalIncDec.div(totalExpDec).mul(100).toFixed(1))
    : null;
  const totalOutflowWithDebt = totalExpDec.add(aggregate.debtPaid);
  const incomeCoverageWithDebtPct = totalOutflowWithDebt.gt(0)
    ? Number(totalIncDec.div(totalOutflowWithDebt).mul(100).toFixed(1))
    : null;
  const avgMonthlyBurnUsd = totalExpenseUsd.div(periodMonths).toFixed(1);
  const avgMonthlyNeedTomanDec = totalOutflowWithDebt.div(periodMonths);
  const avgMonthlyNeedToman = avgMonthlyNeedTomanDec.toFixed(0);

  const liquidTomanVal = context?.liquidToman && D(context.liquidToman).gte(0) ? D(context.liquidToman) : null;
  const runwayMonths =
    liquidTomanVal && avgMonthlyNeedTomanDec.gt(0)
      ? Number(liquidTomanVal.div(avgMonthlyNeedTomanDec).toFixed(1))
      : null;

  const stressFactor =
    fxPassThroughElasticity !== null && fxPassThroughElasticity > 0 && fxPassThroughElasticity <= 1.5
      ? Math.max(0.25, fxPassThroughElasticity)
      : 0.7;
  const avgMonthlyExpTomanDec = totalExpDec.div(periodMonths);
  const stress20Extra = avgMonthlyExpTomanDec.gt(0) ? avgMonthlyExpTomanDec.mul(0.2 * stressFactor) : null;
  const stress40Extra = avgMonthlyExpTomanDec.gt(0) ? avgMonthlyExpTomanDec.mul(0.4 * stressFactor) : null;
  const stress20ExtraMonthlyToman = stress20Extra ? stress20Extra.toFixed(0) : null;
  const stress40ExtraMonthlyToman = stress40Extra ? stress40Extra.toFixed(0) : null;
  const stress20ExtraMonthlyUsd =
    stress20Extra && refRate ? stress20Extra.div(refRate.mul(1.2)).toFixed(1) : null;
  const stress40ExtraMonthlyUsd =
    stress40Extra && refRate ? stress40Extra.div(refRate.mul(1.4)).toFixed(1) : null;

  // ── 5. Group-by-Group Purchasing Power, Consumption Shift & Price Inflation ──
  const txUsdValue = (tx: TxRow): Decimal => {
    const expPos = tx.lines
      .filter((l) => l.accountType === "expense" && D(l.baseValue).gt(0))
      .reduce((s, l) => s.add(l.baseValue), Decimal.zero());
    if (expPos.gt(0)) return expPos;
    return tx.lines
      .filter((l) => l.accountType === "asset" || l.accountType === "liability")
      .reduce((s, l) => s.add(D(l.baseValue).abs()), Decimal.zero());
  };

  const txTomanValue = (tx: TxRow): Decimal => {
    if (tx.fxIrtAmount && D(tx.fxIrtAmount).gt(0)) return D(tx.fxIrtAmount);
    const irtLeg = tx.lines.find(
      (l) => (l.symbol === "IRT" || l.symbol === "IRR") && D(l.quantity).lt(0),
    );
    if (irtLeg) return irtLeg.symbol === "IRR" ? D(irtLeg.quantity).abs().div(10) : D(irtLeg.quantity).abs();
    const usd = txUsdValue(tx);
    return refRate ? usd.mul(refRate) : usd;
  };

  // Split into half1 and half2 for group purchasing power: if the calendar first half
  // has zero expenses (e.g. 6m window where only the last 3 months have data),
  // split the active months with expenses into first half vs second half.
  let grpFirstKeys: Set<string>;
  let grpSecondKeys: Set<string>;
  let grpFDiv: number;
  let grpSDiv: number;
  if (periodMonths > 1) {
    const firstHalfHasExp = firstHalf.some((m) => D(m.report.expense).gt(0));
    if (firstHalfHasExp) {
      grpFirstKeys = new Set(firstHalf.map((m) => m.key));
      grpSecondKeys = new Set(secondHalf.map((m) => m.key));
      grpFDiv = Math.max(1, firstHalf.length);
      grpSDiv = Math.max(1, secondHalf.length);
    } else if (activeMonthly.length >= 2) {
      const aSplit = Math.max(1, Math.floor(activeMonthly.length / 2));
      const aFirst = activeMonthly.slice(0, aSplit);
      const aSecond = activeMonthly.slice(aSplit);
      grpFirstKeys = new Set(aFirst.map((m) => m.key));
      grpSecondKeys = new Set(aSecond.map((m) => m.key));
      grpFDiv = Math.max(1, aFirst.length);
      grpSDiv = Math.max(1, aSecond.length);
    } else {
      grpFirstKeys = new Set();
      grpSecondKeys = new Set();
      grpFDiv = 1;
      grpSDiv = 1;
    }
  } else {
    grpFirstKeys = new Set();
    grpSecondKeys = new Set();
    grpFDiv = 1;
    grpSDiv = 1;
  }

  const groupStats = new Map<
    string,
    {
      name: string;
      code: string | null;
      totalToman: Decimal;
      totalUsd: Decimal;
      firstToman: Decimal;
      secondToman: Decimal;
      firstUsd: Decimal;
      secondUsd: Decimal;
    }
  >();

  for (const tx of inWindowTxs) {
    if (tx.type !== "expense" || tx.categoryNonCash || tx.isPlannedPurchase) continue;
    const grpName = tx.categoryParentName ?? tx.categoryName ?? "سایر هزینه‌ها";
    const grpCode = tx.categoryParentCode ?? tx.categoryCode ?? null;
    const j = toJalali(tx.entryDate);
    const mKey = reportMonthKey({ y: j.y, m: j.m });
    const usdVal = txUsdValue(tx);
    const tomanVal = txTomanValue(tx);

    const cur = groupStats.get(grpName) ?? {
      name: grpName,
      code: grpCode,
      totalToman: Decimal.zero(),
      totalUsd: Decimal.zero(),
      firstToman: Decimal.zero(),
      secondToman: Decimal.zero(),
      firstUsd: Decimal.zero(),
      secondUsd: Decimal.zero(),
    };
    cur.totalToman = cur.totalToman.add(tomanVal);
    cur.totalUsd = cur.totalUsd.add(usdVal);
    if (periodMonths > 1) {
      if (grpFirstKeys.has(mKey)) {
        cur.firstToman = cur.firstToman.add(tomanVal);
        cur.firstUsd = cur.firstUsd.add(usdVal);
      } else if (grpSecondKeys.has(mKey)) {
        cur.secondToman = cur.secondToman.add(tomanVal);
        cur.secondUsd = cur.secondUsd.add(usdVal);
      }
    } else {
      if (j.d <= 15) {
        cur.firstToman = cur.firstToman.add(tomanVal);
        cur.firstUsd = cur.firstUsd.add(usdVal);
      } else {
        cur.secondToman = cur.secondToman.add(tomanVal);
        cur.secondUsd = cur.secondUsd.add(usdVal);
      }
    }
    groupStats.set(grpName, cur);
  }

  const fDiv = grpFDiv;
  const sDiv = grpSDiv;
  const groupItems: GroupPurchasingPowerItem[] = [...groupStats.values()]
    .map((g) => {
      const fT = g.firstToman.div(fDiv);
      const sT = g.secondToman.div(sDiv);
      const fU = g.firstUsd.div(fDiv);
      const sU = g.secondUsd.div(sDiv);
      const tomanDeltaPct = fT.gt(0) && sT.gt(0) ? Number(sT.sub(fT).div(fT).mul(100).toFixed(1)) : null;
      const usdDeltaPct = fU.gt(0) && sU.gt(0) ? Number(sU.sub(fU).div(fU).mul(100).toFixed(1)) : null;
      const fRate = fU.gt(0) ? fT.div(fU) : Decimal.zero();
      const sRate = sU.gt(0) ? sT.div(sU) : Decimal.zero();
      const priceInflationPct =
        fRate.gt(0) && sRate.gt(0) ? Number(sRate.sub(fRate).div(fRate).mul(100).toFixed(1)) : null;

      let status: GroupPurchasingPowerStatus = "stable";
      if (usdDeltaPct !== null && usdDeltaPct <= -8) {
        status = "reduced_consumption";
      } else if (
        priceInflationPct !== null &&
        priceInflationPct >= 8 &&
        (usdDeltaPct === null || usdDeltaPct < 8 || (tomanDeltaPct ?? 0) > usdDeltaPct + 8)
      ) {
        status = "price_inflation";
      } else if (usdDeltaPct !== null && usdDeltaPct >= 8) {
        status = "expanded";
      } else if (tomanDeltaPct !== null && tomanDeltaPct >= 10) {
        status = "price_inflation";
      }

      return {
        name: g.name,
        code: g.code,
        totalToman: g.totalToman.toFixed(0),
        totalUsd: g.totalUsd.toFixed(2),
        share: totalExpDec.gt(0) ? Number(g.totalToman.div(totalExpDec).toFixed(4)) : 0,
        tomanDeltaPct,
        usdDeltaPct,
        priceInflationPct,
        status,
      };
    })
    .sort((a, b) => D(b.totalToman).cmp(D(a.totalToman)));

  const hasGroupComparison = groupItems.some((g) => g.tomanDeltaPct !== null || g.usdDeltaPct !== null);
  const priceInflationGroups = groupItems.filter((g) => g.status === "price_inflation").slice(0, 5);
  const reducedConsumptionGroups = groupItems.filter((g) => g.status === "reduced_consumption").slice(0, 5);
  const expandedGroups = groupItems.filter((g) => g.status === "expanded").slice(0, 5);

  return {
    periodMonths,
    periodLabel: periodMeta.label,
    startMonth: window.startMonth,
    endMonth: window.endMonth,
    from: window.from,
    to: window.to,
    totalDays: window.totalDays,
    aggregate,
    monthlySeries,
    expenseTrajectory: {
      direction,
      slopeTomanPerMonth: Math.round(slope).toString(),
      firstHalfAvgExpense: firstHalfAvg.toFixed(0),
      secondHalfAvgExpense: secondHalfAvg.toFixed(0),
      halfShiftPct,
      avgMonthlyExpense: avgMonthlyExp.toFixed(0),
      avgDailyExpense: avgDailyExp.toFixed(0),
      peakMonth,
      troughMonth,
      volatilityPct,
      increasingCategories,
      decreasingCategories,
    },
    bankEngineering: {
      totalInflow: totalBankInflow.toFixed(0),
      totalOutflow: totalBankOutflow.toFixed(0),
      netFlow: totalBankInflow.sub(totalBankOutflow).toFixed(0),
      concentrationPct,
      topOutflowBank: topOutflowAcct ? plainAccountName(topOutflowAcct.name) : null,
      accounts: bankAccounts,
    },
    stablecoinEngineering: {
      totalTomanOut: stTotalOut.toFixed(0),
      totalBankNetToman: stBankNet.toFixed(0),
      totalTransferFeeToman: stFee.toFixed(0),
      totalSoldCoins: totalSoldCoins.toFixed(2).replace(/\.?0+$/, "") || "0",
      totalBoughtCoins: totalBoughtCoinsAll.toFixed(2).replace(/\.?0+$/, "") || "0",
      netCoins: netCoinsAll.toFixed(2).replace(/\.?0+$/, "") || "0",
      replacementRatioPct,
      liquidationTrend: liqTrend.direction,
      liquidationHalfShiftPct: liqTrend.halfShiftPct,
      feeRatioPct,
      fundingDependencyPct,
      weightedAvgUsdRate,
      fxOpportunityDeltaToman,
      realizedPnlToman: context?.realizedStablecoinPnlToman ?? null,
      netCoinFlowLabel: totalSoldCoins.gt(totalBoughtCoinsAll)
        ? "liquidation"
        : totalBoughtCoinsAll.gt(totalSoldCoins)
          ? "accumulation"
          : "balanced",
      purposeTotals,
      purposeTrend: {
        operatingDirection: opPurposeTrend.direction,
        debtDirection: debtPurposeTrend.direction,
        budgetDirection: budgetPurposeTrend.direction,
        operatingHalfShiftPct: opPurposeTrend.halfShiftPct,
        debtHalfShiftPct: debtPurposeTrend.halfShiftPct,
        budgetHalfShiftPct: budgetPurposeTrend.halfShiftPct,
      },
      items: aggregate.stablecoinLiquidity.items,
      paths: aggregate.stablecoinLiquidity.paths,
      byMonth: stablecoinByMonth,
    },
    fxMacroEngineering: {
      startRate,
      endRate,
      currentRate: rate ? D(rate).toFixed(0) : null,
      tetherGrowthPct,
      totalIncomeUsd: totalIncomeUsd.toFixed(2),
      totalExpenseUsd: totalExpenseUsd.toFixed(2),
      nominalExpenseHalfShiftPct: halfShiftPct,
      realExpenseUsdHalfShiftPct,
      nominalIncomeHalfShiftPct,
      realIncomeUsdHalfShiftPct,
      fxPriceEffectToman,
      realVolumeEffectToman,
      fxPassThroughElasticity,
      incomePurchasingPowerDeltaToman,
      dsrPct,
      expenseCoveragePct,
      incomeCoverageWithDebtPct,
      hasActiveIncome,
      avgMonthlyBurnUsd,
      avgMonthlyNeedToman,
      liquidToman: liquidTomanVal ? liquidTomanVal.toFixed(0) : null,
      runwayMonths,
      stress20ExtraMonthlyToman,
      stress20ExtraMonthlyUsd,
      stress40ExtraMonthlyToman,
      stress40ExtraMonthlyUsd,
      byMonth: fxByMonth,
    },
    groupPurchasingPower: {
      hasComparison: hasGroupComparison,
      items: groupItems,
      priceInflationGroups,
      reducedConsumptionGroups,
      expandedGroups,
    },
    ...buildExtendedReportSections({
      inWindowTxs,
      aggregate,
      endMonth,
      periodMonths,
      rate,
      windowFrom: window.from,
      windowTo: window.to,
      direction,
      halfShiftPct,
      runwayMonths,
      fundingDependencyPct,
      context,
    }),
  };
}

function buildExtendedReportSections(args: {
  inWindowTxs: TxRow[];
  aggregate: MonthlyReport;
  endMonth: ReportMonth;
  periodMonths: ReportPeriodMonths;
  rate: string | null;
  windowFrom: string;
  windowTo: string;
  direction: ExpenseTrajectoryAnalysis["direction"];
  halfShiftPct: number | null;
  runwayMonths: number | null;
  fundingDependencyPct: number | null;
  context?: PeriodReportContext;
}): Pick<
  PeriodFinancialReport,
  | "executiveSummary"
  | "periodComparison"
  | "costStructure"
  | "expenseByTag"
  | "assetTrades"
  | "dataQuality"
  | "budgetReport"
  | "goalsReport"
  | "upcomingReport"
  | "recurringReport"
  | "subscriptionReport"
  | "netWorthBridge"
> {
  const {
    inWindowTxs,
    aggregate,
    endMonth,
    periodMonths,
    rate,
    direction,
    halfShiftPct,
    runwayMonths,
    fundingDependencyPct,
    context,
  } = args;

  // ── 6. Period-over-Period Comparison ──
  const prevEndMonth = shiftReportMonth(endMonth, -periodMonths);
  const prevWindow = reportPeriodWindow(prevEndMonth, periodMonths);
  const prevTxsRaw = context?.previousPeriodTxs ?? [];
  const prevInWindow = prevTxsRaw.filter(
    (tx) => tx.entryDate >= prevWindow.from && tx.entryDate <= prevWindow.to,
  );
  const hasPrevData = prevInWindow.length > 0;
  const prevAgg = hasPrevData
    ? buildMonthlyReport(prevInWindow, prevEndMonth, rate)
    : null;

  const curInc = D(aggregate.income);
  const curExp = D(aggregate.expense);
  const curNet = D(aggregate.net);
  const curDebt = D(aggregate.debtPaid);
  const prevInc = prevAgg ? D(prevAgg.income) : Decimal.zero();
  const prevExp = prevAgg ? D(prevAgg.expense) : Decimal.zero();
  const prevNet = prevAgg ? D(prevAgg.net) : Decimal.zero();
  const prevDebt = prevAgg ? D(prevAgg.debtPaid) : Decimal.zero();

  const incDelta = curInc.sub(prevInc);
  const expDelta = curExp.sub(prevExp);
  const incDeltaPct =
    hasPrevData && prevInc.gt(0) ? Number(incDelta.div(prevInc).mul(100).toFixed(1)) : null;
  const expDeltaPct =
    hasPrevData && prevExp.gt(0) ? Number(expDelta.div(prevExp).mul(100).toFixed(1)) : null;

  const periodComparison: PeriodComparisonSummary = {
    hasData: hasPrevData,
    prevFrom: prevWindow.from,
    prevTo: prevWindow.to,
    prevIncome: prevInc.toFixed(0),
    prevExpense: prevExp.toFixed(0),
    prevNet: prevNet.toFixed(0),
    prevDebtPaid: prevDebt.toFixed(0),
    incomeDeltaToman: incDelta.toFixed(0),
    incomeDeltaPct: incDeltaPct,
    expenseDeltaToman: expDelta.toFixed(0),
    expenseDeltaPct: expDeltaPct,
    netDeltaToman: curNet.sub(prevNet).toFixed(0),
    debtPaidDeltaToman: curDebt.sub(prevDebt).toFixed(0),
  };

  // ── 7. Cost Structure (Essential/Discretionary & Fixed/Variable) ──
  const ESSENTIAL_RE = /مسکن|اجاره|شارژ|قبض|آب|برق|گاز|تلفن|اینترنت|موبایل|خوراک|خواربار|نان|لبنیات|گوشت|مرغ|میوه|تره‌بار|درمان|دارو|پزشک|بیمه|بهداشت|حمل|بنزین|سوخت|مالیات|آموزش|شهریه|خانه|تعمیر/;
  const FIXED_RE = /مسکن|اجاره|شارژ|بیمه|شهریه|اشتراک|اینترنت|قبض|قسط|وام|مالیات|باشگاه|مدرسه|دانشگاه/;

  let essentialToman = Decimal.zero();
  let discretionaryToman = Decimal.zero();
  let fixedToman = Decimal.zero();
  let variableToman = Decimal.zero();
  let unclassifiedCount = 0;

  for (const tx of inWindowTxs) {
    if (tx.type !== "expense" || tx.categoryNonCash || tx.isPlannedPurchase) continue;
    const rawIrt = tx.fxIrtAmount && D(tx.fxIrtAmount).gt(0) ? D(tx.fxIrtAmount) : null;
    const irtLeg = !rawIrt
      ? tx.lines.find((l) => (l.symbol === "IRT" || l.symbol === "IRR") && D(l.quantity).lt(0))
      : null;
    const amount = rawIrt
      ? rawIrt
      : irtLeg
        ? irtLeg.symbol === "IRR"
          ? D(irtLeg.quantity).abs().div(10)
          : D(irtLeg.quantity).abs()
        : Decimal.zero();
    if (!amount.gt(0)) continue;

    const label = `${tx.categoryParentName ?? ""} ${tx.categoryName ?? ""} ${tx.description ?? ""}`;
    if (!tx.categoryName && !tx.categoryParentName) unclassifiedCount += 1;

    if (ESSENTIAL_RE.test(label)) {
      essentialToman = essentialToman.add(amount);
    } else {
      discretionaryToman = discretionaryToman.add(amount);
    }

    if (FIXED_RE.test(label)) {
      fixedToman = fixedToman.add(amount);
    } else {
      variableToman = variableToman.add(amount);
    }
  }

  const csTotal = essentialToman.add(discretionaryToman);
  const fvTotal = fixedToman.add(variableToman);
  const costStructure: CostStructureSummary = {
    essentialToman: essentialToman.toFixed(0),
    discretionaryToman: discretionaryToman.toFixed(0),
    essentialPct: csTotal.gt(0) ? Number(essentialToman.div(csTotal).mul(100).toFixed(1)) : 0,
    discretionaryPct: csTotal.gt(0) ? Number(discretionaryToman.div(csTotal).mul(100).toFixed(1)) : 0,
    fixedToman: fixedToman.toFixed(0),
    variableToman: variableToman.toFixed(0),
    fixedPct: fvTotal.gt(0) ? Number(fixedToman.div(fvTotal).mul(100).toFixed(1)) : 0,
    variablePct: fvTotal.gt(0) ? Number(variableToman.div(fvTotal).mul(100).toFixed(1)) : 0,
    unclassifiedCount,
  };

  // ── 8. Data Quality & Coverage ──
  const totalFetchedCount = context?.totalFetchedCount ?? inWindowTxs.length;
  const fetchLimit = context?.fetchLimit ?? 5000;
  const mayBeTruncated = totalFetchedCount >= fetchLimit;
  const missingFxCount = inWindowTxs.filter(
    (tx) =>
      (tx.type === "expense" || tx.type === "income") &&
      !tx.categoryNonCash &&
      (!tx.fxIrtAmount || D(tx.fxIrtAmount).lte(0)),
  ).length;
  const nonCashCount = inWindowTxs.filter((tx) => tx.categoryNonCash).length;
  const scoreLabel =
    mayBeTruncated
      ? "احتمال برش داده"
      : missingFxCount > 5 || unclassifiedCount > 5
        ? "نیازمند تکمیل دسته‌بندی یا نرخ"
        : "کامل و معتبر";

  const dataQuality: DataQualitySummary = {
    totalFetchedCount,
    inWindowCount: inWindowTxs.length,
    mayBeTruncated,
    missingFxCount,
    uncategorizedExpenseCount: unclassifiedCount,
    nonCashCount,
    scoreLabel,
  };

  // ── 9. Budget & Goals Summaries ──
  const bItems = context?.budgetSummary ?? [];
  const bLimit = bItems.reduce((s, b) => s.add(b.limitToman), Decimal.zero());
  const bSpent = bItems.reduce((s, b) => s.add(b.spentToman), Decimal.zero());
  const budgetReport: BudgetReportSummary = {
    hasData: bItems.length > 0,
    totalLimitToman: bLimit.toFixed(0),
    totalSpentToman: bSpent.toFixed(0),
    usagePct: bLimit.gt(0) ? Number(bSpent.div(bLimit).mul(100).toFixed(1)) : 0,
    overCount: bItems.filter((b) => b.over).length,
    items: bItems,
  };

  const gItems = context?.goalsSummary ?? [];
  const gTarget = gItems.reduce((s, g) => s.add(g.targetToman), Decimal.zero());
  const gSaved = gItems.reduce((s, g) => s.add(g.savedToman), Decimal.zero());
  const goalsReport: GoalsReportSummary = {
    hasData: gItems.length > 0,
    totalTargetToman: gTarget.toFixed(0),
    totalSavedToman: gSaved.toFixed(0),
    avgProgressPct: gTarget.gt(0) ? Math.min(100, Number(gSaved.div(gTarget).mul(100).toFixed(1))) : 0,
    items: gItems,
  };

  const upcomingReport = context?.upcomingCommitments ?? null;
  const recurringReport = context?.recurringSummary ?? null;
  const subscriptionReport = context?.subscriptionSummary ?? null;

  // ── 9b. Project / Hashtag Expense Summary (#tags) ──
  const tagStats = new Map<string, { count: number; totalToman: Decimal }>();
  const fallbackRate = rate && D(rate).gt(0) ? D(rate) : null;
  for (const tx of inWindowTxs) {
    if (tx.type !== "expense" || tx.categoryNonCash || tx.isPlannedPurchase) continue;
    if (!Array.isArray(tx.tags) || tx.tags.length === 0) continue;
    const rawIrt = tx.fxIrtAmount && D(tx.fxIrtAmount).gt(0) ? D(tx.fxIrtAmount) : null;
    const irtLeg = !rawIrt
      ? tx.lines.find((l) => (l.symbol === "IRT" || l.symbol === "IRR") && D(l.quantity).lt(0))
      : null;
    const usdLeg = !rawIrt && !irtLeg
      ? tx.lines
          .filter((l) => l.accountType === "expense" && D(l.baseValue).gt(0))
          .reduce((s, l) => s.add(l.baseValue), Decimal.zero())
      : Decimal.zero();
    const amount = rawIrt
      ? rawIrt
      : irtLeg
        ? irtLeg.symbol === "IRR"
          ? D(irtLeg.quantity).abs().div(10)
          : D(irtLeg.quantity).abs()
        : fallbackRate && usdLeg.gt(0)
          ? usdLeg.mul(fallbackRate)
          : Decimal.zero();
    if (!amount.gt(0)) continue;
    const seenTags = new Set<string>();
    for (const rawTag of tx.tags) {
      const clean = String(rawTag ?? "").replace(/^#/, "").trim();
      // Keep only Persian tags: exclude any tag containing English/Latin letters or lacking Persian letters.
      if (!clean || /[A-Za-z]/.test(clean) || !/[\u0600-\u06FF]/.test(clean) || seenTags.has(clean)) continue;
      seenTags.add(clean);
      const cur = tagStats.get(clean) ?? { count: 0, totalToman: Decimal.zero() };
      cur.count += 1;
      cur.totalToman = cur.totalToman.add(amount);
      tagStats.set(clean, cur);
    }
  }
  const expenseByTag: TagExpenseItem[] = [...tagStats.entries()]
    .map(([tag, st]) => ({
      tag,
      count: st.count,
      totalToman: st.totalToman.toFixed(0),
      sharePct: curExp.gt(0) ? Number(st.totalToman.div(curExp).mul(100).toFixed(1)) : 0,
    }))
    .sort((a, b) => D(b.totalToman).cmp(D(a.totalToman)))
    .slice(0, 6);

  // ── 9c. Non-Stablecoin Capital Asset Trades & Realized P&L Summary ──
  const EXCLUDED_TRADE_SYMBOLS = new Set(["IRT", "IRR", "USD", "USDT", "USDC", "USDS", "USDE", "USDG", "PYUSD"]);
  const pnlMap = new Map<string, string>();
  for (const row of context?.realizedPnlBySymbol ?? []) {
    const sym = (row.symbol || "").toUpperCase();
    if (!sym || EXCLUDED_TRADE_SYMBOLS.has(sym)) continue;
    pnlMap.set(sym, D(row.pnlToman).toFixed(0));
  }
  const tradeStats = new Map<
    string,
    {
      symbol: string;
      buyCount: number;
      sellCount: number;
      buyQty: Decimal;
      sellQty: Decimal;
      buyToman: Decimal;
      sellToman: Decimal;
    }
  >();
  let totalTradeCount = 0;
  for (const tx of inWindowTxs) {
    if (tx.type !== "buy" && tx.type !== "sell" && tx.type !== "fx" && tx.type !== "fx_convert") continue;
    const nonStableAssetLines = tx.lines.filter((l) => {
      const sym = (l.symbol || "").toUpperCase();
      return l.accountType === "asset" && sym !== "" && !EXCLUDED_TRADE_SYMBOLS.has(sym) && !D(l.quantity).isZero();
    });
    if (nonStableAssetLines.length === 0) continue;
    totalTradeCount += 1;
    const txIrt = tx.fxIrtAmount && D(tx.fxIrtAmount).gt(0) ? D(tx.fxIrtAmount) : null;
    const irtLeg = !txIrt
      ? tx.lines.find((l) => l.accountType === "asset" && (l.symbol === "IRT" || l.symbol === "IRR") && !D(l.quantity).isZero())
      : null;
    const txFallbackToman = txIrt
      ? txIrt
      : irtLeg
        ? irtLeg.symbol === "IRR"
          ? D(irtLeg.quantity).abs().div(10)
          : D(irtLeg.quantity).abs()
        : null;
    for (const line of nonStableAssetLines) {
      const sym = line.symbol.toUpperCase();
      const qty = D(line.quantity);
      const legToman =
        nonStableAssetLines.length === 1 && txFallbackToman
          ? txFallbackToman
          : fallbackRate && D(line.baseValue).abs().gt(0)
            ? D(line.baseValue).abs().mul(fallbackRate)
            : txFallbackToman ?? Decimal.zero();
      const cur = tradeStats.get(sym) ?? {
        symbol: sym,
        buyCount: 0,
        sellCount: 0,
        buyQty: Decimal.zero(),
        sellQty: Decimal.zero(),
        buyToman: Decimal.zero(),
        sellToman: Decimal.zero(),
      };
      if (qty.gt(0)) {
        cur.buyCount += 1;
        cur.buyQty = cur.buyQty.add(qty);
        cur.buyToman = cur.buyToman.add(legToman);
      } else {
        cur.sellCount += 1;
        cur.sellQty = cur.sellQty.add(qty.abs());
        cur.sellToman = cur.sellToman.add(legToman);
      }
      tradeStats.set(sym, cur);
    }
  }
  const fmtQty = (d: Decimal) => {
    if (d.isZero()) return "0";
    const dec = d.gte(10) ? 2 : d.gte(1) ? 4 : 6;
    return d.toFixed(dec).replace(/\.?0+$/, "") || "0";
  };
  const assetTradeItems: AssetTradeItem[] = [...tradeStats.values()]
    .map((s) => ({
      symbol: s.symbol,
      persianName: persianAssetName(s.symbol, s.symbol),
      buyCount: s.buyCount,
      sellCount: s.sellCount,
      buyQty: fmtQty(s.buyQty),
      sellQty: fmtQty(s.sellQty),
      buyToman: s.buyToman.toFixed(0),
      sellToman: s.sellToman.toFixed(0),
      realizedPnlToman: pnlMap.get(s.symbol) ?? null,
    }))
    .sort((a, b) => D(b.buyToman).add(b.sellToman).cmp(D(a.buyToman).add(a.sellToman)));
  const totalBuyToman = assetTradeItems.reduce((s, it) => s.add(it.buyToman), Decimal.zero());
  const totalSellToman = assetTradeItems.reduce((s, it) => s.add(it.sellToman), Decimal.zero());
  const pnlValues = [...pnlMap.values()];
  const totalRealizedPnlToman =
    pnlValues.length > 0
      ? pnlValues.reduce((s, v) => s.add(v), Decimal.zero()).toFixed(0)
      : null;
  const assetTrades: AssetTradesSummary = {
    hasActivity: assetTradeItems.length > 0,
    totalBuyToman: totalBuyToman.toFixed(0),
    totalSellToman: totalSellToman.toFixed(0),
    tradeCount: totalTradeCount,
    totalRealizedPnlToman,
    items: assetTradeItems,
  };

  // ── 10. Net Worth Bridge ──
  const nwSnap = context?.netWorthSnapshot ?? null;
  const debtToAssetPct =
    nwSnap && D(nwSnap.totalAssetsToman).gt(0)
      ? Number(D(nwSnap.totalLiabilitiesToman).div(nwSnap.totalAssetsToman).mul(100).toFixed(1))
      : null;
  const netWorthBridge: NetWorthBridgeSummary = nwSnap
    ? {
        hasData: true,
        totalAssetsToman: nwSnap.totalAssetsToman,
        totalLiabilitiesToman: nwSnap.totalLiabilitiesToman,
        netWorthToman: nwSnap.netWorthToman,
        liquidToman: nwSnap.liquidToman,
        availableCashToman: nwSnap.availableCashToman,
        periodNetCashflowToman: curNet.toFixed(0),
        debtPaidToman: curDebt.toFixed(0),
        impliedStartNetWorthApproxToman: D(nwSnap.netWorthToman).sub(curNet).toFixed(0),
        debtToAssetPct,
        assetClassMix: (nwSnap.byClass ?? []).filter((c) => c.sharePct > 0),
      }
    : {
        hasData: false,
        totalAssetsToman: "0",
        totalLiabilitiesToman: "0",
        netWorthToman: "0",
        liquidToman: context?.liquidToman ?? "0",
        availableCashToman: "0",
        periodNetCashflowToman: curNet.toFixed(0),
        debtPaidToman: curDebt.toFixed(0),
        impliedStartNetWorthApproxToman: "0",
        debtToAssetPct: null,
        assetClassMix: [],
      };

  // ── 11. Executive Summary ──
  const faNum = (v: number | string) => toFaDigits(String(v)).replace(/\./g, "٫");
  const highlights: string[] = [];
  const alerts: string[] = [];

  if (curNet.gt(0)) {
    highlights.push(
      aggregate.savingsRate != null
        ? `تراز نقدی مثبت با نرخ پس‌انداز ${faNum(Math.round(aggregate.savingsRate * 100))}٪.`
        : "تراز نقدی دوره مثبت است.",
    );
  } else if (curNet.lt(0)) {
    alerts.push("مخارج جاری از درآمد بیشتر و تراز نقدی منفی است.");
  }

  if (hasPrevData && expDeltaPct !== null) {
    if (expDeltaPct <= -5) {
      highlights.push(`کاهش ${faNum(Math.abs(expDeltaPct))}٪ هزینه جاری نسبت به دوره قبل.`);
    } else if (expDeltaPct >= 8) {
      alerts.push(`افزایش ${faNum(expDeltaPct)}٪ هزینه جاری نسبت به دوره قبل.`);
    }
  }

  if (periodMonths > 1 && direction === "increasing" && halfShiftPct !== null) {
    alerts.push(`روند هزینه‌ها در نیمه دوم: افزایش ${faNum(Math.abs(halfShiftPct))}٪.`);
  } else if (periodMonths > 1 && direction === "decreasing" && halfShiftPct !== null) {
    highlights.push(`روند هزینه‌ها در نیمه دوم: کاهش ${faNum(Math.abs(halfShiftPct))}٪.`);
  }

  if (fundingDependencyPct !== null && fundingDependencyPct >= 40) {
    alerts.push(`تأمین ${faNum(fundingDependencyPct)}٪ نیاز نقدی از محل فروش استیبل‌کوین.`);
  }

  if (runwayMonths !== null && runwayMonths < 3) {
    alerts.push(`دوام نقدینگی بدون درآمد جدید: حدود ${faNum(runwayMonths)} ماه.`);
  } else if (runwayMonths !== null && runwayMonths >= 6) {
    highlights.push(`دوام نقدینگی کل بدون درآمد جدید: حدود ${faNum(runwayMonths)} ماه.`);
  }

  if (budgetReport.overCount > 0) {
    alerts.push(`تجاوز از سقف در ${toFaDigits(String(budgetReport.overCount))} ردیف بودجه.`);
  }

  if (upcomingReport?.hasFreeBalanceWarning) {
    alerts.push("کمبود موجودی آزاد بانکی برای تعهدات ۳۰ روز آینده.");
  }

  if (dataQuality.mayBeTruncated) {
    alerts.push("تعداد تراکنش‌ها به سقف دریافت رسیده است.");
  }

  const status: ExecutiveSummary["status"] =
    alerts.length >= 2 || (curNet.lt(0) && (runwayMonths === null || runwayMonths < 3))
      ? "negative"
      : alerts.length > 0
        ? "warning"
        : "positive";

  const headline =
    status === "positive"
      ? "وضعیت مالی متعادل و جریان نقدی تحت کنترل است."
      : status === "warning"
        ? "تراز دوره قابل قبول است، اما چند شاخص نیاز به بازبینی دارد."
        : "تراز نقدی یا تعهدات پیش‌رو نیازمند مدیریت فعال نقدینگی است.";

  return {
    executiveSummary: { headline, status, highlights, alerts },
    periodComparison,
    costStructure,
    expenseByTag,
    assetTrades,
    dataQuality,
    budgetReport,
    goalsReport,
    upcomingReport,
    recurringReport,
    subscriptionReport,
    netWorthBridge,
  };
}

function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Build a UTF-8 BOM CSV export of the periodic report (safe for Excel & Google Sheets).
 */
export function buildPeriodCsv(
  report: PeriodFinancialReport,
  rows: { entryDate: string; description: string; typeLabel: string; accountName?: string | null; category?: string | null; toman?: string | null; sign: number; qtyLabel?: string | null }[],
): string {
  const lines: string[] = [];
  lines.push(["بخش", "شاخص", "مقدار", "واحد/توضیح"].map(csvCell).join(","));
  lines.push(["خلاصه", "دوره", `${report.from} تا ${report.to}`, report.periodLabel].map(csvCell).join(","));
  lines.push(["خلاصه", "درآمد کل", report.aggregate.income, "تومان"].map(csvCell).join(","));
  lines.push(["خلاصه", "هزینه جاری", report.aggregate.expense, "تومان"].map(csvCell).join(","));
  lines.push(["خلاصه", "مانده جاری", report.aggregate.net, "تومان"].map(csvCell).join(","));
  lines.push(["خلاصه", "بازپرداخت اقساط و بدهی", report.aggregate.debtPaid, "تومان"].map(csvCell).join(","));
  lines.push(["خلاصه", "خریدهای بودجه‌ای", report.aggregate.plannedPurchase, "تومان"].map(csvCell).join(","));
  if (report.netWorthBridge.hasData) {
    lines.push(["ترازنامه", "جمع دارایی‌ها", report.netWorthBridge.totalAssetsToman, "تومان"].map(csvCell).join(","));
    lines.push(["ترازنامه", "جمع بدهی‌ها", report.netWorthBridge.totalLiabilitiesToman, "تومان"].map(csvCell).join(","));
    lines.push(["ترازنامه", "خالص دارایی", report.netWorthBridge.netWorthToman, "تومان"].map(csvCell).join(","));
    if (report.netWorthBridge.debtToAssetPct != null) {
      lines.push(["ترازنامه", "نسبت بدهی به دارایی", `${report.netWorthBridge.debtToAssetPct}%`, "درصد"].map(csvCell).join(","));
    }
  }
  if (report.assetTrades?.hasActivity) {
    lines.push(["معاملات دارایی", "جمع خرید دارایی‌ها", report.assetTrades.totalBuyToman, "تومان"].map(csvCell).join(","));
    lines.push(["معاملات دارایی", "جمع فروش دارایی‌ها", report.assetTrades.totalSellToman, "تومان"].map(csvCell).join(","));
    if (report.assetTrades.totalRealizedPnlToman !== null) {
      lines.push(["معاملات دارایی", "سود و زیان تحقق‌یافته", report.assetTrades.totalRealizedPnlToman, "تومان"].map(csvCell).join(","));
    }
  }
  lines.push(["ساختار هزینه", "هزینه‌های ضروری", report.costStructure.essentialToman, `${report.costStructure.essentialPct}%`].map(csvCell).join(","));
  lines.push(["ساختار هزینه", "هزینه‌های اختیاری", report.costStructure.discretionaryToman, `${report.costStructure.discretionaryPct}%`].map(csvCell).join(","));
  lines.push(["ساختار هزینه", "هزینه‌های ثابت", report.costStructure.fixedToman, `${report.costStructure.fixedPct}%`].map(csvCell).join(","));
  lines.push(["ساختار هزینه", "هزینه‌های متغیر", report.costStructure.variableToman, `${report.costStructure.variablePct}%`].map(csvCell).join(","));
  for (const t of report.expenseByTag ?? []) {
    lines.push(["هزینه پروژه‌ای (تگ)", `#${t.tag}`, t.totalToman, `${t.sharePct}% (${t.count} مورد)`].map(csvCell).join(","));
  }
  if (report.subscriptionReport) {
    lines.push(["اشتراک‌ها", "پرداختی دوره", report.subscriptionReport.periodTotalToman, `${report.subscriptionReport.paymentCount} پرداخت`].map(csvCell).join(","));
    lines.push(["اشتراک‌ها", "جمع ۱۲ ماهه", report.subscriptionReport.annualTotalToman, "تومان"].map(csvCell).join(","));
  }
  lines.push("");
  lines.push(["تاریخ", "شرح", "نوع", "دسته‌بندی", "حساب", "مبلغ (تومان)", "مقدار/واحد"].map(csvCell).join(","));
  for (const row of rows) {
    const signedAmt = row.toman ? (row.sign < 0 ? `-${row.toman}` : row.toman) : "";
    lines.push(
      [
        row.entryDate,
        row.description,
        row.typeLabel,
        row.category ?? "",
        row.accountName ? plainAccountName(row.accountName) : "",
        signedAmt,
        row.qtyLabel ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

