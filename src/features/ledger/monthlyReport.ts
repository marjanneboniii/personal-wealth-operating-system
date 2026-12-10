/**
 * «گزارش ماهانه» — one Jalali month of transactions summed for the printable
 * report on /transactions/report.
 *
 * Every Toman figure follows the list's own rule (txAmountLabel): the native
 * Toman leg or the commit-time snapshot first — frozen, never re-derived — and
 * only an entry with neither is converted at today's rate and counted in
 * `approxCount`, so the report can say how many figures are «≈».
 *
 * What counts where:
 *   income        type income
 *   expense       type expense with a cash category
 *   nonCash       type expense with a non-cash category (depreciation) —
 *                 an expense in the books, never money that left an account
 *   debtPaid      debt repayments and installments — cash out, not an expense
 *   everything else (transfers, buys, sells…) is listed, never summed.
 */
import { D, Decimal } from "@/domain/decimal";
import type { TxRow } from "@/features/ledger/queries";
import { jalaliMonthLength, jalaliToIso, toJalali } from "@/lib/format";
import { humanizeEntry, moneyFlowLabel, type HumanTx } from "@/lib/tx";

export type ReportMonth = { y: number; m: number };

/** «1405-08» → {y: 1405, m: 8}; anything else → null. */
export function parseReportMonth(value: string | undefined | null): ReportMonth | null {
  const match = /^(\d{4})-(\d{1,2})$/.exec(value ?? "");
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  return y >= 1300 && y <= 1500 && m >= 1 && m <= 12 ? { y, m } : null;
}

export function reportMonthKey({ y, m }: ReportMonth): string {
  return `${y}-${String(m).padStart(2, "0")}`;
}

export function shiftReportMonth({ y, m }: ReportMonth, by: number): ReportMonth {
  const index = y * 12 + (m - 1) + by;
  return { y: Math.floor(index / 12), m: (index % 12) + 1 };
}

/** The month as an inclusive ISO range, ۱ to the last day. */
export function reportMonthRange({ y, m }: ReportMonth): { from: string; to: string; days: number } {
  const days = jalaliMonthLength(y, m);
  return { from: jalaliToIso(y, m, 1), to: jalaliToIso(y, m, days), days };
}

export type ReportRow = {
  id: string;
  entryDate: string;
  /** Jalali day of month, 1-based */
  day: number;
  type: string;
  typeLabel: string;
  description: string;
  category: string | null;
  categoryCode: string | null;
  categoryParentCode: string | null;
  flow: string | null;
  sign: HumanTx["sign"];
  /** Toman, whole; null when neither a frozen figure nor a rate exists */
  toman: string | null;
  approx: boolean;
  nonCash: boolean;
  isPlannedPurchase: boolean;
  fundingLabel: string | null;
};

export type CategoryShare = {
  name: string;
  code: string | null;
  toman: string;
  share: number;
  count: number;
  leaves: { name: string; toman: string; count: number }[];
};

export type AccountFlowSummary = {
  name: string;
  inflow: string;
  outflow: string;
  count: number;
};

export type MonthlyReport = {
  rows: ReportRow[];
  income: string;
  expense: string;
  nonCash: string;
  debtPaid: string;
  plannedPurchase: string;
  plannedPurchaseCount: number;
  plannedPurchases: ReportRow[];
  /** income − operating expense */
  net: string;
  /** (income − operating expense) / income, null without income */
  savingsRate: number | null;
  expenseCount: number;
  incomeCount: number;
  approxCount: number;
  /** rows whose amount could not be put in Toman at all */
  missingCount: number;
  expenseByGroup: CategoryShare[];
  incomeByCategory: CategoryShare[];
  accountFlows: AccountFlowSummary[];
  /** cash operating expense per day of the month, index 0 = day ۱ */
  dailyExpense: string[];
  topExpenses: ReportRow[];
};

const DEBT_TYPES = new Set(["debt_repayment", "installment"]);
const TOP_EXPENSES = 5;

function tomanOf(h: HumanTx, rate: string | null): { toman: Decimal | null; approx: boolean } {
  if (h.nativeIrt) return { toman: D(h.nativeIrt), approx: false };
  if (rate && D(rate).gt(0)) return { toman: D(D(h.amountExact).mul(rate).toFixed(0)), approx: true };
  return { toman: null, approx: false };
}

function shares(entries: { group: string; code: string | null; leaf: string; toman: Decimal }[]): CategoryShare[] {
  const total = entries.reduce((s, e) => s.add(e.toman), Decimal.zero());
  const groups = new Map<string, { code: string | null; toman: Decimal; count: number; leaves: Map<string, { toman: Decimal; count: number }> }>();
  for (const e of entries) {
    const g = groups.get(e.group) ?? { code: e.code, toman: Decimal.zero(), count: 0, leaves: new Map() };
    if (!g.code && e.code) g.code = e.code;
    g.toman = g.toman.add(e.toman);
    g.count += 1;
    const leaf = g.leaves.get(e.leaf) ?? { toman: Decimal.zero(), count: 0 };
    leaf.toman = leaf.toman.add(e.toman);
    leaf.count += 1;
    g.leaves.set(e.leaf, leaf);
    groups.set(e.group, g);
  }
  return [...groups.entries()]
    .map(([name, g]) => ({
      name,
      code: g.code,
      toman: g.toman.toFixed(0),
      share: total.gt(0) ? Number(g.toman.div(total).toFixed(4)) : 0,
      count: g.count,
      leaves: [...g.leaves.entries()]
        .map(([leafName, l]) => ({ name: leafName, toman: l.toman.toFixed(0), count: l.count }))
        .sort((a, b) => D(b.toman).cmp(D(a.toman))),
    }))
    .sort((a, b) => D(b.toman).cmp(D(a.toman)));
}

export function buildMonthlyReport(txs: TxRow[], month: ReportMonth, rate: string | null): MonthlyReport {
  const { days } = reportMonthRange(month);
  let income = Decimal.zero();
  let expense = Decimal.zero();
  let nonCash = Decimal.zero();
  let debtPaid = Decimal.zero();
  let plannedPurchase = Decimal.zero();
  let plannedPurchaseCount = 0;
  let approxCount = 0;
  let missingCount = 0;
  let expenseCount = 0;
  let incomeCount = 0;
  const daily = Array.from({ length: days }, () => Decimal.zero());
  const expenseParts: { group: string; code: string | null; leaf: string; toman: Decimal }[] = [];
  const incomeParts: { group: string; code: string | null; leaf: string; toman: Decimal }[] = [];
  const acctMap = new Map<string, { inflow: Decimal; outflow: Decimal; count: number }>();

  const rows: ReportRow[] = txs.map((tx) => {
    const h = humanizeEntry(tx);
    const { toman, approx } = tomanOf(h, rate);
    if (approx) approxCount += 1;
    if (!toman) missingCount += 1;
    const day = toJalali(tx.entryDate).d;
    const nonCashRow = tx.type === "expense" && !!tx.categoryNonCash;
    const isPlannedPurchase = tx.type === "expense" && !nonCashRow && !!tx.isPlannedPurchase;
    const fundingLabel = isPlannedPurchase ? (tx.plannedPurchaseFundingLabel ?? "تأمین از موجودی نقد") : null;
    const leaf = tx.categoryName?.trim() || null;
    const categoryCode = tx.categoryCode ?? null;
    const categoryParentCode = tx.categoryParentCode ?? null;

    if (toman) {
      if (tx.type === "income") {
        income = income.add(toman);
        incomeCount += 1;
        incomeParts.push({ group: leaf ?? "بدون دسته", code: categoryCode, leaf: leaf ?? "بدون دسته", toman });
      } else if (tx.type === "expense" && nonCashRow) {
        nonCash = nonCash.add(toman);
      } else if (tx.type === "expense" && isPlannedPurchase) {
        plannedPurchase = plannedPurchase.add(toman);
        plannedPurchaseCount += 1;
      } else if (tx.type === "expense") {
        expense = expense.add(toman);
        expenseCount += 1;
        if (day >= 1 && day <= days) daily[day - 1] = daily[day - 1].add(toman);
        expenseParts.push({
          group: tx.categoryParentName?.trim() || "بدون دسته",
          code: categoryParentCode ?? categoryCode,
          leaf: leaf ?? "بدون دسته",
          toman,
        });
      } else if (DEBT_TYPES.has(tx.type)) {
        debtPaid = debtPaid.add(toman);
      }

      if ((tx.type === "income" || (tx.type === "expense" && !nonCashRow)) && tx.lines.length > 0) {
        const assetLines = tx.lines.filter((l) => l.accountType === "asset" && l.account);
        if (assetLines.length > 0) {
          const totalAbs = assetLines.reduce((sum, l) => sum.add(D(l.baseValue).abs()), Decimal.zero());
          const seen = new Set<string>();
          for (const line of assetLines) {
            const accName = line.account;
            const ratio = totalAbs.gt(0) ? D(line.baseValue).abs().div(totalAbs) : D(1).div(assetLines.length);
            const part = toman.mul(ratio);
            const cur = acctMap.get(accName) ?? { inflow: Decimal.zero(), outflow: Decimal.zero(), count: 0 };
            if (tx.type === "income") cur.inflow = cur.inflow.add(part);
            else cur.outflow = cur.outflow.add(part);
            if (!seen.has(accName)) {
              cur.count += 1;
              seen.add(accName);
            }
            acctMap.set(accName, cur);
          }
        }
      }
    }

    return {
      id: tx.id,
      entryDate: tx.entryDate,
      day,
      type: tx.type,
      typeLabel: h.typeLabel,
      description: tx.description,
      category: leaf,
      categoryCode,
      categoryParentCode,
      flow: moneyFlowLabel(h.from, tx.type === "expense" ? null : h.to),
      sign: h.sign,
      toman: toman ? toman.toFixed(0) : null,
      approx,
      nonCash: nonCashRow,
      isPlannedPurchase,
      fundingLabel,
    };
  });

  const net = income.sub(expense);
  return {
    rows,
    income: income.toFixed(0),
    expense: expense.toFixed(0),
    nonCash: nonCash.toFixed(0),
    debtPaid: debtPaid.toFixed(0),
    plannedPurchase: plannedPurchase.toFixed(0),
    plannedPurchaseCount,
    plannedPurchases: rows.filter((r) => r.isPlannedPurchase),
    net: net.toFixed(0),
    savingsRate: income.gt(0) ? Number(net.div(income).toFixed(4)) : null,
    expenseCount,
    incomeCount,
    approxCount,
    missingCount,
    expenseByGroup: shares(expenseParts),
    // Income has few categories — one level is enough.
    incomeByCategory: shares(incomeParts),
    accountFlows: [...acctMap.entries()]
      .map(([name, v]) => ({
        name,
        inflow: v.inflow.toFixed(0),
        outflow: v.outflow.toFixed(0),
        count: v.count,
      }))
      .sort((a, b) => D(b.inflow).add(b.outflow).cmp(D(a.inflow).add(a.outflow))),
    dailyExpense: daily.map((d) => d.toFixed(0)),
    topExpenses: rows
      .filter((r) => r.type === "expense" && !r.nonCash && !r.isPlannedPurchase && r.toman)
      .sort((a, b) => D(b.toman!).cmp(D(a.toman!)))
      .slice(0, TOP_EXPENSES),
  };
}
