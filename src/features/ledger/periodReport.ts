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
import { JALALI_MONTHS, jalaliMonthLength, jalaliToIso, toFaDigits, toJalali } from "@/lib/format";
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

export type StablecoinMonthlyRow = {
  monthKey: string;
  monthLabel: string;
  soldToman: string;
  bankNetToman: string;
  transferFeeToman: string;
  sellCount: number;
};

export type StablecoinEngineeringSummary = {
  totalTomanOut: string;
  totalBankNetToman: string;
  totalTransferFeeToman: string;
  feeRatioPct: number | null;
  fundingDependencyPct: number | null;
  weightedAvgUsdRate: string | null;
  netCoinFlowLabel: "liquidation" | "accumulation" | "balanced";
  items: StablecoinOutflowItem[];
  paths: StablecoinConversionPath[];
  byMonth: StablecoinMonthlyRow[];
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
  /** Deep financial engineering of stablecoins (monthly + cumulative). */
  stablecoinEngineering: StablecoinEngineeringSummary;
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
): PeriodFinancialReport {
  const window = reportPeriodWindow(endMonth, periodMonths);
  const periodMeta =
    REPORT_PERIOD_OPTIONS.find((p) => p.months === periodMonths) ?? REPORT_PERIOD_OPTIONS[0];

  // Bucket transactions by Jalali month key
  const byMonthTx = new Map<string, TxRow[]>();
  for (const m of window.months) {
    byMonthTx.set(reportMonthKey(m), []);
  }
  const inWindowTxs: TxRow[] = [];
  for (const tx of txs) {
    if (tx.entryDate < window.from || tx.entryDate > window.to) continue;
    inWindowTxs.push(tx);
    const j = toJalali(tx.entryDate);
    const key = reportMonthKey({ y: j.y, m: j.m });
    const bucket = byMonthTx.get(key);
    if (bucket) bucket.push(tx);
  }

  // Build individual monthly reports + aggregate report
  const perMonthReports: { month: ReportMonth; key: string; report: MonthlyReport }[] =
    window.months.map((m) => {
      const key = reportMonthKey(m);
      return {
        month: m,
        key,
        report: buildMonthlyReport(byMonthTx.get(key) ?? [], m, rate),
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
  const stTotalOut = D(aggregate.stablecoinLiquidity.totalTomanOut);
  const stBankNet = D(aggregate.stablecoinLiquidity.totalBankNetToman);
  const stFee = D(aggregate.stablecoinLiquidity.totalTransferFeeToman);
  const feeRatioPct = stTotalOut.gt(0) ? Number(stFee.div(stTotalOut).mul(100).toFixed(2)) : null;

  const totalCashNeeds = D(aggregate.expense)
    .add(aggregate.debtPaid)
    .add(aggregate.plannedPurchase);
  const fundingDependencyPct =
    totalCashNeeds.gt(0) && stBankNet.gt(0)
      ? Number(stBankNet.div(totalCashNeeds).mul(100).toFixed(1))
      : null;

  const totalSoldCoins = aggregate.stablecoinLiquidity.items.reduce(
    (s, item) => s.add(item.soldQty),
    Decimal.zero(),
  );
  const totalBoughtCoins = aggregate.stablecoinLiquidity.items.reduce(
    (s, item) => s.add(item.boughtQty),
    Decimal.zero(),
  );
  const weightedAvgUsdRate =
    totalSoldCoins.gt(0) && stTotalOut.gt(0) ? stTotalOut.div(totalSoldCoins).toFixed(0) : null;
  const netCoinFlowLabel: StablecoinEngineeringSummary["netCoinFlowLabel"] = totalSoldCoins.gt(
    totalBoughtCoins,
  )
    ? "liquidation"
    : totalBoughtCoins.gt(totalSoldCoins)
      ? "accumulation"
      : "balanced";

  const stablecoinByMonth: StablecoinMonthlyRow[] = perMonthReports.map((m) => ({
    monthKey: m.key,
    monthLabel: fullMonthLabel(m.month),
    soldToman: m.report.stablecoinLiquidity.totalTomanOut,
    bankNetToman: m.report.stablecoinLiquidity.totalBankNetToman,
    transferFeeToman: m.report.stablecoinLiquidity.totalTransferFeeToman,
    sellCount: m.report.stablecoinLiquidity.items.reduce((s, it) => s + it.sellCount, 0),
  }));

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
      totalTomanOut: aggregate.stablecoinLiquidity.totalTomanOut,
      totalBankNetToman: aggregate.stablecoinLiquidity.totalBankNetToman,
      totalTransferFeeToman: aggregate.stablecoinLiquidity.totalTransferFeeToman,
      feeRatioPct,
      fundingDependencyPct,
      weightedAvgUsdRate,
      netCoinFlowLabel,
      items: aggregate.stablecoinLiquidity.items,
      paths: aggregate.stablecoinLiquidity.paths,
      byMonth: stablecoinByMonth,
    },
  };
}
