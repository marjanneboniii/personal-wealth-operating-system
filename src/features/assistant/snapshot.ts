import crypto from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, deposits, networks, purchaseDecisions, tradingAccountLinks, wallets } from "@/db/schema";
import { D } from "@/domain/decimal";
import { countUnreviewed, getAccountBalances, getCashflow, getSnapshotSeries, getTransactions, type TxRow } from "@/features/ledger/queries";
import { getFlowByCategory, getMiscCategory, type CategoryFlowRow } from "@/features/categories/service";
import { getCurrentNetWorth } from "@/features/portfolio/service";
import { listBudgets, listDebts, listEvents, listFunds, listGoals, listPlanned, projectCashflow, upcomingInstallments } from "@/features/planning/service";
import { listBnplCreditLines } from "@/features/planning/bnplCreditService";
import { earmarkedToman } from "@/features/planning/planItems";
import { isReceivable } from "@/features/planning/obligations";
import { resolveInstallmentToman } from "@/features/planning/installmentFx";
import { pendingChequesForForecast } from "@/features/cheques/service";
import { listPolicies } from "@/features/insurance/service";
import { listRecurringPayments } from "@/features/recurring/service";
import { reconcileMismatches } from "@/features/reconcile/service";
import { DEFAULT_LIQUIDATION_PRIORITY, getEmploymentProfile, getFinancialProfile, type EmploymentProfile, type FinancialProfile } from "@/features/preferences/service";
import { getLatestUsdIrtRateForUser, isPlaceholderRate } from "@/lib/fx";
import { isStablecoinSymbol } from "@/lib/stablecoins";
import { JALALI_MONTHS, recentJalaliMonths, todayIso, toJalali } from "@/lib/format";
import {
  analyze,
  categoryTrends,
  findDuplicateCandidates,
  findSmallFrequent,
  forecastBudget,
  type BudgetForecast,
  type CategoryTrend,
  type Finding,
  type TxLite,
} from "./analysis";

/**
 * The assistant's view of one user's finances, built ONLY from the app's
 * existing read services — the same primitives every page uses — so the
 * assistant can never disagree with the rest of the app about a number.
 *
 * DATA MINIMISATION: this is what may be sent to Gemini. It carries totals,
 * names the user gave their own accounts/debts/budgets, and category names.
 * It never carries card/account/IBAN numbers, national ids, notes, addresses,
 * or transaction descriptions (those reach the model only through a tool
 * call that asks for specific transactions, truncated).
 *
 * Money is Toman (rounded). USD appears only where the app's own canonical
 * figure is USD (net-worth history), and is labelled so.
 */

export type MonthFlow = { label: string; start: string; incomeToman: number; expenseToman: number; netToman: number };

export type FundingSourceSnapshot = {
  accountId: string;
  name: string;
  walletName: string | null;
  walletKind: string;
  networkCode: string | null;
  networkName: string | null;
  symbol: string;
  balance: number;
  balanceToman: number;
  spendFrom: boolean;
  isTradingMargin: boolean;
  restrictedToman: number;
  lastActivity: string | null;
};

export type BudgetDetailSnapshot = {
  id: string;
  name: string;
  tag: string | null;
  periodStart: string;
  periodEnd: string;
  limitToman: number;
  spentToman: number;
  items: { id: string; title: string; tag: string; amountToman: number; spentToman: number }[];
};

export type SavedPurchaseDecisionSnapshot = {
  id: string;
  title: string;
  estimatedToman: number;
  urgency: string;
  status: string;
  verdict: string | null;
  plannedDate: string | null;
};

export type BnplCreditLineSnapshot = {
  id: string;
  providerCode: string;
  providerName: string;
  title: string;
  creditLimitToman: number;
  usedToman: number;
  availableToman: number;
  utilizationPct: number;
  activePurchasesCount: number;
  nextDueDate: string | null;
  nextInstallmentToman: number | null;
};

export type FinancialSnapshot = {
  asOf: string;
  asOfJalali: string;
  usdToToman: number;
  fx?: {
    rate: number;
    source: string;
    effectiveDate: string;
    lastUpdatedAt: string | null;
    isPlaceholder: boolean;
    isStale: boolean;
  };
  employment?: EmploymentProfile;
  financialProfile?: FinancialProfile;
  netWorth: {
    totalAssetsToman: number;
    accountingLiabilitiesToman: number;
    totalDebtToman: number;
    receivablesToman: number;
    netWorthToman: number;
    liquidToman: number;
    availableCashToman: number;
    /** Stablecoins + Toman on Iranian exchanges: one trade and one transfer from the bank. */
    convertibleToman: number;
    stablecoinToman: number;
    exchangeTomanToman: number;
    futureObligationsToman: number;
    earmarkedToman?: number;
    byClass: { name: string; sharePct: number; valueToman: number }[];
    history: { label: string; asOf: string; netWorthUsd: number; changeUsd: number; changePct: number | null }[];
    currentNetWorthUsd: number;
    unrealizedPnlUsd?: number;
    unrealizedPnlToman?: number;
  };
  accounts: { name: string; kind: string; currency: string; balance: number; balanceToman: number; lastActivity: string | null }[];
  fundingSources?: FundingSourceSnapshot[];
  topAssets: { name: string; className: string; valueToman: number; costToman: number; unrealizedPnlToman: number; priceAsOf: string | null; valuation: string }[];
  cashflow: {
    months: MonthFlow[];
    currentMonth: MonthFlow & { daysElapsed: number; daysInMonth: number };
    avgMonthlyIncomeToman: number;
    avgMonthlyExpenseToman: number;
    savingsRatePct: number | null;
  };
  categories: { currentMonth: { name: string; group: string; toman: number; entries: number }[]; trends: CategoryTrend[]; incomeCurrentMonth: { name: string; toman: number }[] };
  budgets: BudgetForecast[];
  budgetDetails?: BudgetDetailSnapshot[];
  closedBudgetTitles?: string[];
  events?: { id: string; name: string; eventDate: string; budgetToman: number; status: string }[];
  plannedOutflows?: { id: string; title: string; plannedDate: string; amountToman: number; recurrence: string; status: string }[];
  purchaseDecisions?: SavedPurchaseDecisionSnapshot[];
  debts: {
    title: string;
    creditor: string;
    outstandingToman: number;
    interestRatePct: number | null;
    paidCount: number;
    totalCount: number;
    nextDueDate: string | null;
    nextDueToman: number | null;
    installmentToman?: number | null;
    installments?: { seq: number; dueDate: string; toman: number; status: string; paidToman?: number }[];
    overdueCount: number;
    state: string;
  }[];
  bnplCreditLines?: BnplCreditLineSnapshot[];
  bnplSummary?: {
    totalLimitToman: number;
    totalUsedToman: number;
    totalAvailableToman: number;
    utilizationPct: number;
    activeLinesCount: number;
    activePurchasesCount: number;
  };
  receivables: { title: string; outstandingToman: number; nextDueDate: string | null }[];
  insurance?: {
    id: string;
    kind: string;
    title: string;
    insurer: string | null;
    premiumToman: number;
    premiumFrequency: string;
    endDate: string | null;
    debtId: string | null;
    debtTitle: string | null;
    status: string;
  }[];
  obligations: {
    next30Toman: number;
    overdue: { count: number; toman: number };
    upcoming: { date: string; title: string; toman: number; kind: "installment" | "premium" | "subscription" | "cheque" }[];
    monthly: { label: string; totalToman: number; installment: number; premium: number; subscription: number }[];
  };
  projection: { month: string; inflowToman: number; outflowToman: number; netToman: number; cumulativeToman: number; deficit: boolean }[];
  goals: { name: string; targetToman: number; savedToman: number; progressPct: number; targetDate: string | null; status: string }[];
  funds?: { name: string; kind: string; targetToman: number; savedToman: number }[];
  recurring: { label: string; monthlyToman: number; category: string | null; nextExpected: string }[];
  dataQuality: { unreviewedImports: number; reconcileMismatches: number; uncategorizedSharePct: number | null; transactionsLast30: number };
  findings: Finding[];
};

const n = (v: unknown) => {
  const x = Number(v ?? 0);
  return Number.isFinite(x) ? Math.round(x) : 0;
};

function jalaliLabel(iso: string) {
  const { y, m } = toJalali(iso);
  return `${JALALI_MONTHS[m - 1]} ${y}`;
}

/** Toman of a transaction: the frozen commit-time figure when there is one, else its expense/income legs at today's rate. */
export function txToman(row: Pick<TxRow, "fxIrtAmount" | "lines" | "type">, rate: number): number {
  if (row.fxIrtAmount != null && row.fxIrtAmount !== "") return Math.abs(n(row.fxIrtAmount));
  const legType = row.type === "income" ? "income" : "expense";
  const usd = row.lines.filter((l) => l.accountType === legType).reduce((s, l) => s + Math.abs(Number(l.baseValue) || 0), 0);
  if (usd > 0) return Math.round(usd * rate);
  const anyLeg = row.lines.reduce((s, l) => Math.max(s, Math.abs(Number(l.baseValue) || 0)), 0);
  return Math.round(anyLeg * rate);
}

const categoryToman = (r: CategoryFlowRow, rate: number) =>
  r.entries > 0 && r.entriesWithSnap === r.entries ? n(r.totalToman) : Math.round(Number(r.total) * rate);

function addDays(iso: string, days: number) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

const cache = new Map<string, { at: number; snap: FinancialSnapshot }>();
const TTL_MS = 30_000;

/** Drop the cached snapshot (after the user changes data through the assistant). */
export function invalidateSnapshot(userId: string) {
  cache.delete(userId);
}

export async function buildFinancialSnapshot(userId: string, opts: { fresh?: boolean } = {}): Promise<FinancialSnapshot> {
  const hit = cache.get(userId);
  if (!opts.fresh && hit && Date.now() - hit.at < TTL_MS) return hit.snap;
  const snap = await build(userId);
  cache.set(userId, { at: Date.now(), snap });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return snap;
}

async function build(userId: string): Promise<FinancialSnapshot> {
  const today = todayIso();
  const months = recentJalaliMonths(6, today);
  const current = months[months.length - 1];
  const prev3Start = months[Math.max(0, months.length - 4)].start;
  const tomorrow = addDays(today, 1);

  const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

  const [
    nw,
    balances,
    flow,
    catCurrent,
    catPrev,
    incomeCurrent,
    budgets,
    debts,
    upcoming,
    projection,
    goals,
    recurring,
    series,
    unreviewed,
    mismatches,
    recentTx,
    misc,
    lastActivity,
    policies,
    fxSnap,
    employment,
    financialProfile,
    fundsList,
    eventsList,
    plannedList,
    pendingCheques,
    earmarkedStr,
    accountMetaRows,
    tradingLinkRows,
    restrictedDepositRows,
    savedDecisions,
    bnplLines,
  ] = await Promise.all([
    getCurrentNetWorth(userId),
    getAccountBalances(userId),
    getCashflow(6, userId),
    getFlowByCategory(1, userId, "expense", { from: current.start, to: tomorrow }),
    getFlowByCategory(3, userId, "expense", { from: prev3Start, to: current.start }),
    getFlowByCategory(1, userId, "income", { from: current.start, to: tomorrow }),
    listBudgets(userId),
    listDebts(userId),
    upcomingInstallments(180, userId),
    projectCashflow(6, "base", userId),
    listGoals(userId),
    safe(listRecurringPayments(userId, today), null),
    getSnapshotSeries(400, userId),
    countUnreviewed(userId),
    safe(reconcileMismatches(userId), []),
    getTransactions({ userId, from: addDays(today, -30), type: "expense", limit: 500 }),
    safe(getMiscCategory(), null),
    safe(
      db.execute(sql`
        select p.account_id::text as "accountId", max(je.entry_date)::text as "last"
        from postings p join journal_entries je on je.id = p.entry_id
        where je.user_id = ${userId} and je.status = 'posted'
        group by p.account_id`),
      { rows: [] } as unknown as Awaited<ReturnType<typeof db.execute>>,
    ),
    safe(listPolicies(userId), []),
    safe(getLatestUsdIrtRateForUser(userId), null),
    safe(getEmploymentProfile(userId), { status: "unknown" as const, activeMonthlyIncomeToman: null, verifiedAt: null }),
    safe(getFinancialProfile(userId), { emergencyCashFloorToman: null, riskTolerance: "unknown" as const, liquidationPriority: [...DEFAULT_LIQUIDATION_PRIORITY] }),
    safe(listFunds(userId), []),
    safe(listEvents(userId), []),
    safe(listPlanned(userId), []),
    safe(pendingChequesForForecast(userId), []),
    safe(earmarkedToman(userId), "0"),
    safe(
      db
        .select({
          accountId: accounts.id,
          spendFrom: accounts.spendFrom,
          walletName: wallets.name,
          walletKind: wallets.kind,
          walletNetworkCode: networks.code,
          walletNetworkName: networks.name,
        })
        .from(accounts)
        .leftJoin(wallets, eq(wallets.id, accounts.walletId))
        .leftJoin(networks, eq(networks.id, wallets.networkId))
        .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt), eq(accounts.type, "asset"))),
      [],
    ),
    safe(db.select({ accountId: tradingAccountLinks.accountId }).from(tradingAccountLinks).where(eq(tradingAccountLinks.userId, userId)), []),
    safe(
      db
        .select({ accountId: deposits.accountId, principalToman: deposits.principalToman })
        .from(deposits)
        .where(and(eq(deposits.userId, userId), eq(deposits.status, "active"), eq(deposits.restrictsAccountBalance, true))),
      [],
    ),
    safe(
      db
        .select({
          id: purchaseDecisions.id,
          title: purchaseDecisions.title,
          estimatedToman: purchaseDecisions.estimatedToman,
          urgency: purchaseDecisions.urgency,
          status: purchaseDecisions.status,
          verdict: purchaseDecisions.verdict,
          plannedDate: purchaseDecisions.plannedDate,
        })
        .from(purchaseDecisions)
        .where(and(eq(purchaseDecisions.userId, userId), isNull(purchaseDecisions.deletedAt)))
        .orderBy(desc(purchaseDecisions.createdAt))
        .limit(50),
      [],
    ),
    safe(listBnplCreditLines(userId), []),
  ]);

  const rate = Number(nw.valuation?.currentFxRate ?? 0) || 0;
  const lastByAccount = new Map((lastActivity.rows as { accountId: string; last: string }[]).map((r) => [r.accountId, r.last]));

  /* ── accounts: where the money is ── */
  const isBareUsdgRow = (b: { symbol?: string | null; walletName?: string | null }) =>
    (b.symbol ?? "").trim().toUpperCase() === "USDG" && !(b.walletName ?? "").trim();

  const accountRows = balances
    .filter((b) => b.type === "asset" && b.isActive !== false && !D(b.quantity).isZero() && !isBareUsdgRow(b))
    .filter((b) => ["cash", "stable"].includes(b.classCode ?? "") || ["bank", "cash", "exchange", "fund"].includes(b.walletKind ?? "") || ["IRT", "IRR", "USD"].includes(b.symbol ?? ""))
    .map((b) => {
      const qty = Number(b.quantity);
      const balanceToman =
        b.symbol === "IRT" ? qty : b.symbol === "IRR" ? qty / 10 : b.symbol === "USD" ? qty * rate : Number(b.baseValue) * rate;
      return {
        name: b.name,
        kind: b.walletKind ?? b.className ?? "—",
        currency: b.symbol ?? "—",
        balance: Math.round(qty * 100) / 100,
        balanceToman: Math.round(balanceToman),
        lastActivity: lastByAccount.get(b.accountId) ?? null,
      };
    })
    .sort((a, b) => b.balanceToman - a.balanceToman)
    .slice(0, 30);

  const metaByAccount = new Map(accountMetaRows.map((m) => [m.accountId, m]));
  const tradingAccountSet = new Set(tradingLinkRows.map((t) => t.accountId));
  const restrictedByAccount = new Map<string, number>();
  for (const dep of restrictedDepositRows) {
    restrictedByAccount.set(dep.accountId, (restrictedByAccount.get(dep.accountId) ?? 0) + n(dep.principalToman));
  }

  const fundingSources: FundingSourceSnapshot[] = balances
    .filter((b) => b.type === "asset" && b.isActive !== false && Number(b.quantity) > 0 && !isBareUsdgRow(b))
    .filter(
      (b) =>
        isStablecoinSymbol(b.symbol) ||
        ["cash", "stable"].includes(b.classCode ?? "") ||
        ["bank", "cash", "exchange", "hot", "cold", "fund"].includes(b.walletKind ?? "") ||
        ["IRT", "IRR", "USD"].includes((b.symbol ?? "").toUpperCase()),
    )
    .map((b) => {
      const sym = (b.symbol ?? "—").toUpperCase();
      const qty = Number(b.quantity);
      const balanceToman =
        sym === "IRT" ? qty : sym === "IRR" ? qty / 10 : sym === "USD" || isStablecoinSymbol(sym) ? qty * rate : Number(b.baseValue) * rate;
      const meta = metaByAccount.get(b.accountId);
      return {
        accountId: b.accountId,
        name: b.name,
        walletName: meta?.walletName ?? b.walletName ?? null,
        walletKind: meta?.walletKind ?? b.walletKind ?? "other",
        networkCode: meta?.walletNetworkCode ?? null,
        networkName: meta?.walletNetworkName ?? null,
        symbol: sym,
        balance: Math.round(qty * 10000) / 10000,
        balanceToman: Math.round(balanceToman),
        spendFrom: Boolean(meta?.spendFrom),
        isTradingMargin: tradingAccountSet.has(b.accountId),
        restrictedToman: restrictedByAccount.get(b.accountId) ?? 0,
        lastActivity: lastByAccount.get(b.accountId) ?? null,
      };
    })
    .sort((a, b) => b.balanceToman - a.balanceToman);

  const fxDate = fxSnap?.lastUpdatedAt ?? fxSnap?.effectiveDate ?? null;
  const fxAgeDays = fxDate ? Math.floor((Date.now() - Date.parse(fxDate)) / 86_400_000) : null;
  const fxMeta = {
    rate: Math.round(rate),
    source: fxSnap?.source ?? "unknown",
    effectiveDate: fxSnap?.effectiveDate ?? today,
    lastUpdatedAt: fxSnap?.lastUpdatedAt ?? null,
    isPlaceholder: fxSnap ? isPlaceholderRate(fxSnap) : !(rate > 0),
    isStale: Boolean((fxSnap && isPlaceholderRate(fxSnap)) || (fxAgeDays != null && fxAgeDays > 7)),
  };

  const assetsList = (nw.valuation?.assetValuations ?? []) as Array<Record<string, any>>;
  /* ── convertible liquidity: not in the bank, but a trade + transfer away ── */
  const stablecoinToman = Math.round(
    assetsList.filter((a) => ["استیبل‌کوین", "Stablecoin"].includes(String(a.className))).reduce((sum, a) => sum + (Number(a.currentValueToman) || 0), 0),
  );
  const exchangeTomanToman = Math.round(
    balances
      .filter((b) => b.type === "asset" && b.isActive !== false && b.walletKind === "exchange" && (b.symbol === "IRT" || b.symbol === "IRR"))
      .reduce((sum, b) => sum + Math.max(0, b.symbol === "IRR" ? Number(b.quantity) / 10 : Number(b.quantity)), 0),
  );
  const topAssets = [...assetsList]
    .filter((a) => Number(a.currentValueToman) > 0)
    .sort((a, b) => Number(b.currentValueToman) - Number(a.currentValueToman))
    .slice(0, 15)
    .map((a) => ({
      name: String(a.name),
      className: String(a.className),
      valueToman: n(a.currentValueToman),
      costToman: n(a.costBasisToman),
      unrealizedPnlToman: n(a.unrealizedPnlToman),
      priceAsOf: a.priceObservedAt ?? null,
      valuation: String(a.valuationBasis ?? ""),
    }));

  /* ── cash flow by Jalali month ── */
  const flowByStart = new Map(flow.map((f) => [f.month, f]));
  const monthFlows: MonthFlow[] = months.map((m) => {
    const f = flowByStart.get(m.start);
    const inc = f ? (f.inflowEntries > 0 && f.inflowEntries === f.inflowEntriesSnap ? n(f.inflowToman) : Math.round(Number(f.inflow) * rate)) : 0;
    const exp = f ? (f.outflowEntries > 0 && f.outflowEntries === f.outflowEntriesSnap ? n(f.outflowToman) : Math.round(Number(f.outflow) * rate)) : 0;
    return { label: jalaliLabel(m.start), start: m.start, incomeToman: inc, expenseToman: exp, netToman: inc - exp };
  });
  const dayMs = 86_400_000;
  const daysInMonth = Math.round((Date.parse(current.end) - Date.parse(current.start)) / dayMs);
  const daysElapsed = Math.min(daysInMonth, Math.round((Date.parse(today) - Date.parse(current.start)) / dayMs) + 1);
  const complete = monthFlows.slice(0, -1).filter((m) => m.incomeToman > 0 || m.expenseToman > 0);
  const avgIncome = complete.length ? Math.round(complete.reduce((s, m) => s + m.incomeToman, 0) / complete.length) : 0;
  const avgExpense = complete.length ? Math.round(complete.reduce((s, m) => s + m.expenseToman, 0) / complete.length) : 0;
  const totIn = complete.reduce((s, m) => s + m.incomeToman, 0);
  const totOut = complete.reduce((s, m) => s + m.expenseToman, 0);

  /* ── categories ── */
  const curCats = catCurrent.map((r) => ({ name: r.name, group: r.parentName ?? r.name, toman: categoryToman(r, rate), entries: r.entries, id: r.categoryId }));
  const prevMonthsCount = Math.max(1, Math.min(3, months.length - 1));
  const trends = categoryTrends(
    curCats.map((c) => ({ name: c.group, toman: c.toman })),
    catPrev.map((r) => ({ name: r.parentName ?? r.name, toman: categoryToman(r, rate) })),
    prevMonthsCount,
    daysElapsed / Math.max(1, daysInMonth),
  );
  const curTotal = curCats.reduce((s, c) => s + c.toman, 0);
  const miscToman = misc ? curCats.filter((c) => c.id === misc.id).reduce((s, c) => s + c.toman, 0) : 0;

  /* ── budgets active today (exclude completed/paid/cancelled/inactive/fully-spent) + closed titles ── */
  const CLOSED_BUDGET_STATUSES = new Set(["paid", "cancelled", "completed", "inactive", "archived"]);
  const isBudgetFulfilled = (b: Record<string, any>) => {
    const cap = n(b.amountToman);
    const spent = n(b.spentToman);
    return cap > 0 && spent >= cap;
  };
  const isBudgetActive = (b: Record<string, any>) => {
    const st = String(b.itemStatus ?? "registered").toLowerCase();
    if (CLOSED_BUDGET_STATUSES.has(st)) return false;
    if (isBudgetFulfilled(b)) return false;
    const items = (b.items ?? []) as Array<Record<string, any>>;
    if (
      items.length > 0 &&
      items.every((i) => {
        const ist = String(i.itemStatus ?? "registered").toLowerCase();
        const icap = n(i.amountToman);
        const ispent = n(i.spentToman);
        return CLOSED_BUDGET_STATUSES.has(ist) || (icap > 0 && ispent >= icap);
      })
    ) {
      return false;
    }
    return true;
  };

  const closedBudgetTitlesSet = new Set<string>();
  for (const b of budgets as Array<Record<string, any>>) {
    const active = isBudgetActive(b);
    const expired = Boolean(b.periodEnd && String(b.periodEnd) < today);
    if (!active || expired) {
      if (b.name) closedBudgetTitlesSet.add(String(b.name).trim());
      for (const item of (b.items ?? []) as Array<Record<string, any>>) {
        if (item.title) closedBudgetTitlesSet.add(String(item.title).trim());
      }
    } else {
      for (const item of (b.items ?? []) as Array<Record<string, any>>) {
        const ist = String(item.itemStatus ?? "registered").toLowerCase();
        const icap = n(item.amountToman);
        const ispent = n(item.spentToman);
        if ((CLOSED_BUDGET_STATUSES.has(ist) || (icap > 0 && ispent >= icap)) && item.title) {
          closedBudgetTitlesSet.add(String(item.title).trim());
        }
      }
    }
  }
  const closedBudgetTitles = Array.from(closedBudgetTitlesSet);

  const activeBudgets = (budgets as Array<Record<string, any>>).filter(isBudgetActive);

  const budgetForecasts = activeBudgets
    .filter((b) => b.periodStart <= today && b.periodEnd >= today)
    .map((b) => forecastBudget({ name: b.name, limitToman: n(b.amountToman), spentToman: n(b.spentToman), periodStart: b.periodStart, periodEnd: b.periodEnd }, today));

  const budgetDetails: BudgetDetailSnapshot[] = activeBudgets.map((b) => ({
    id: String(b.id),
    name: String(b.name),
    tag: b.tag ? String(b.tag) : null,
    periodStart: String(b.periodStart),
    periodEnd: String(b.periodEnd),
    limitToman: n(b.amountToman),
    spentToman: n(b.spentToman),
    items: ((b.items ?? []) as Array<Record<string, any>>)
      .filter((i) => {
        const ist = String(i.itemStatus ?? "registered").toLowerCase();
        const icap = n(i.amountToman);
        const ispent = n(i.spentToman);
        return !CLOSED_BUDGET_STATUSES.has(ist) && !(icap > 0 && ispent >= icap);
      })
      .map((i) => ({
        id: String(i.id),
        title: String(i.title),
        tag: String(i.tag),
        amountToman: n(i.amountToman),
        spentToman: n(i.spentToman),
      })),
  }));

  /* ── debts / receivables ── */
  const payables = (debts as Array<Record<string, any>>).filter((d) => !isReceivable(d.direction) && d.status !== "cancelled" && d.status !== "settled");
  const debtRows = payables
    .map((d) => {
      const own = (d.installments ?? []) as Array<Record<string, any>>;
      const overdueCount = own.filter((i) => i.status !== "paid" && i.dueDate < today).length;
      const rateNum = Number(d.interestRate);

      const installmentList = own.map((i) => {
        const resolved = resolveInstallmentToman(i as any, rate);
        const tomanVal = i.amountToman != null ? n(i.amountToman) : (resolved ? n(resolved) : 0);
        return {
          seq: Number(i.seq ?? 0),
          dueDate: String(i.dueDate ?? ""),
          toman: tomanVal,
          status: String(i.status ?? "pending"),
          paidToman: i.paidToman != null ? n(i.paidToman) : undefined,
        };
      });

      const samplePending = own.find((i) => i.status !== "paid") ?? own[0];
      const sampleResolved = samplePending ? resolveInstallmentToman(samplePending as any, rate) : null;
      const regularToman = samplePending
        ? (samplePending.amountToman != null ? n(samplePending.amountToman) : (sampleResolved ? n(sampleResolved) : null))
        : null;

      const nextDueResolved = d.nextDue ? resolveInstallmentToman(d.nextDue as any, rate) : null;
      const nextDueTomanVal = d.nextDue
        ? (d.nextDue.amountToman != null ? n(d.nextDue.amountToman) : (nextDueResolved ? n(nextDueResolved) : null))
        : null;

      return {
        title: String(d.title),
        creditor: String(d.creditor ?? ""),
        outstandingToman: n(d.outstandingToman),
        interestRatePct: Number.isFinite(rateNum) && rateNum > 0 ? rateNum : null,
        paidCount: Number(d.paidCount ?? 0),
        totalCount: Number(d.totalCount ?? 0),
        nextDueDate: d.nextDue?.dueDate ?? null,
        nextDueToman: nextDueTomanVal,
        installmentToman: regularToman,
        installments: installmentList,
        overdueCount,
        state: String(d.state ?? d.status ?? ""),
      };
    })
    .filter((d) => d.outstandingToman > 0 || d.overdueCount > 0)
    .sort((a, b) => b.outstandingToman - a.outstandingToman);
  const receivables = (debts as Array<Record<string, any>>)
    .filter((d) => isReceivable(d.direction) && d.status !== "cancelled" && d.status !== "settled" && n(d.outstandingToman) > 0)
    .map((d) => ({ title: String(d.title), outstandingToman: n(d.outstandingToman), nextDueDate: d.nextDue?.dueDate ?? null }));

  /* ── obligations: the money already promised ── */
  const horizon = addDays(today, 30);
  const upcomingRows: FinancialSnapshot["obligations"]["upcoming"] = [];
  let overdueCount = 0;
  let overdueToman = 0;
  for (const i of upcoming) {
    if (i.direction !== "payable") continue;
    const toman = n(i.dueToman ?? i.amountToman);
    if (i.dueDate < today) {
      overdueCount++;
      overdueToman += toman;
    }
    if (i.dueDate <= addDays(today, 180)) upcomingRows.push({ date: i.dueDate, title: i.debtTitle, toman, kind: "installment" });
  }
  for (const p of recurring?.premiums ?? []) {
    if (p.nextDate && p.nextDate >= today && p.nextDate <= addDays(today, 180)) upcomingRows.push({ date: p.nextDate, title: p.title, toman: n(p.perPaymentToman), kind: "premium" });
  }
  for (const s of recurring?.detected ?? []) {
    if (s.nextExpected >= today && s.nextExpected <= addDays(today, 180)) upcomingRows.push({ date: s.nextExpected, title: s.label, toman: n(s.monthlyToman), kind: "subscription" });
  }
  for (const c of pendingCheques) {
    if (c.direction !== "issued") continue;
    const toman = n(c.amountToman);
    if (c.dueDate < today) {
      overdueCount++;
      overdueToman += toman;
    }
    if (c.dueDate <= addDays(today, 180)) {
      upcomingRows.push({ date: c.dueDate, title: "چک صادرشده", toman, kind: "cheque" });
    }
  }
  upcomingRows.sort((a, b) => a.date.localeCompare(b.date));
  const next30Toman = overdueToman + upcomingRows.filter((r) => r.date >= today && r.date <= horizon).reduce((s, r) => s + r.toman, 0);

  /* ── projection ── */
  const projectionRows = (projection.points ?? []).map((p) => ({
    month: jalaliLabel(p.month),
    inflowToman: n(p.inflow),
    outflowToman: n(p.outflow),
    netToman: n(p.net),
    cumulativeToman: n(p.cumulative),
    deficit: Boolean(p.deficit),
  }));
  const deficit = projectionRows.find((p) => p.deficit) ?? null;

  /* ── net-worth history (USD is the canonical snapshot currency) ── */
  const currentUsd = Number(nw.netWorth) || 0;
  const history = [
    { label: "هفته‌ی گذشته", days: 7 },
    { label: "ماه گذشته", days: 30 },
    { label: "سه ماه گذشته", days: 90 },
    { label: "سال گذشته", days: 365 },
  ].flatMap(({ label, days }) => {
    const target = addDays(today, -days);
    const s = series.find((r) => r.asOf <= target);
    if (!s) return [];
    const past = Number(s.netWorth) || 0;
    return [{ label, asOf: s.asOf, netWorthUsd: Math.round(past), changeUsd: Math.round(currentUsd - past), changePct: past !== 0 ? ((currentUsd - past) / Math.abs(past)) * 100 : null }];
  });

  /* ── transactions of the last 30 days (for pattern checks only; not sent wholesale) ── */
  const txLite: TxLite[] = recentTx.map((t) => ({
    id: t.id,
    date: t.entryDate,
    description: t.description ?? "",
    amountToman: txToman(t, rate),
    category: t.categoryName ?? null,
  }));

  const totalAssetsToman = n(nw.totalAssetsToman);
  const byClass = (nw.byClass ?? []).map((c: { className: string; share: string }) => ({
    name: c.className,
    sharePct: Math.round(Number(c.share) * 10) / 10,
    valueToman: Math.round((Number(c.share) / 100) * totalAssetsToman),
  }));

  const snapshot: Omit<FinancialSnapshot, "findings"> = {
    asOf: today,
    asOfJalali: (() => {
      const { y, m, d } = toJalali(today);
      return `${d} ${JALALI_MONTHS[m - 1]} ${y}`;
    })(),
    usdToToman: Math.round(rate),
    fx: fxMeta,
    employment,
    financialProfile,
    netWorth: {
      totalAssetsToman,
      accountingLiabilitiesToman: n(nw.totalLiabilitiesToman),
      totalDebtToman: n(nw.totalDebtToman),
      receivablesToman: n(nw.totalReceivableToman),
      netWorthToman: n(nw.netWorthToman),
      liquidToman: n(nw.liquidToman),
      availableCashToman: n(nw.availableCashToman),
      convertibleToman: stablecoinToman + exchangeTomanToman,
      stablecoinToman,
      exchangeTomanToman,
      futureObligationsToman: n(nw.futureObligationsToman),
      earmarkedToman: n(earmarkedStr),
      byClass,
      history,
      currentNetWorthUsd: Math.round(currentUsd),
      unrealizedPnlUsd: Math.round(Number(nw.valuation?.totalUnrealizedPnl ?? 0) * 100) / 100,
      unrealizedPnlToman: n(nw.valuation?.totalUnrealizedPnlToman),
    },
    accounts: accountRows,
    fundingSources,
    topAssets,
    cashflow: {
      months: monthFlows,
      currentMonth: { ...monthFlows[monthFlows.length - 1], daysElapsed, daysInMonth },
      avgMonthlyIncomeToman: avgIncome,
      avgMonthlyExpenseToman: avgExpense,
      savingsRatePct: totIn > 0 ? Math.round(((totIn - totOut) / totIn) * 1000) / 10 : null,
    },
    categories: {
      currentMonth: curCats.map(({ id: _id, ...c }) => c),
      trends: trends.slice(0, 15),
      incomeCurrentMonth: incomeCurrent.map((r) => ({ name: r.name, toman: categoryToman(r, rate) })),
    },
    budgets: budgetForecasts,
    budgetDetails,
    closedBudgetTitles,
    events: (eventsList as Array<Record<string, any>>).map((e) => ({
      id: String(e.id),
      name: String(e.name),
      eventDate: String(e.eventDate),
      budgetToman: n(e.budgetToman ?? e.budgetBase),
      status: String(e.status ?? "planned"),
    })),
    plannedOutflows: (plannedList as Array<Record<string, any>>)
      .filter((p) => p.direction === "outflow" && p.status === "pending")
      .map((p) => ({
        id: String(p.id),
        title: String(p.title),
        plannedDate: String(p.plannedDate),
        amountToman: n(p.amountToman ?? p.amountBase),
        recurrence: String(p.recurrence ?? "none"),
        status: String(p.status ?? "pending"),
      })),
    purchaseDecisions: savedDecisions.map((d) => ({
      id: d.id,
      title: d.title,
      estimatedToman: n(d.estimatedToman),
      urgency: d.urgency,
      status: d.status,
      verdict: d.verdict,
      plannedDate: d.plannedDate,
    })),
    debts: debtRows,
    bnplCreditLines: bnplLines.map((line) => ({
      id: line.id,
      providerCode: line.providerCode,
      providerName: line.providerName,
      title: line.title,
      creditLimitToman: n(line.creditLimitToman),
      usedToman: n(line.usedToman),
      availableToman: n(line.availableToman),
      utilizationPct: Math.round(Number(line.utilizationPct ?? 0) * 10) / 10,
      activePurchasesCount: Number(line.activePurchasesCount ?? 0),
      nextDueDate: line.nextDueDate,
      nextInstallmentToman: line.nextInstallmentToman ? n(line.nextInstallmentToman) : null,
    })),
    bnplSummary: (() => {
      const totalLimitToman = bnplLines.reduce((s, l) => s + n(l.creditLimitToman), 0);
      const totalUsedToman = bnplLines.reduce((s, l) => s + n(l.usedToman), 0);
      const totalAvailableToman = bnplLines.reduce((s, l) => s + n(l.availableToman), 0);
      return {
        totalLimitToman,
        totalUsedToman,
        totalAvailableToman,
        utilizationPct: totalLimitToman > 0 ? Math.round((totalUsedToman / totalLimitToman) * 1000) / 10 : 0,
        activeLinesCount: bnplLines.length,
        activePurchasesCount: bnplLines.reduce((s, l) => s + Number(l.activePurchasesCount ?? 0), 0),
      };
    })(),
    receivables,
    insurance: ((policies ?? []) as Array<Record<string, any>>).map((p) => ({
      id: String(p.id),
      kind: String(p.kind ?? ""),
      title: String(p.title ?? ""),
      insurer: p.insurer ? String(p.insurer) : null,
      premiumToman: n(p.premiumToman),
      premiumFrequency: String(p.premiumFrequency ?? "annual"),
      endDate: p.endDate ? String(p.endDate) : null,
      debtId: p.debtId ? String(p.debtId) : null,
      debtTitle: p.debtTitle ? String(p.debtTitle) : null,
      status: String(p.status ?? "active"),
    })),
    obligations: {
      next30Toman,
      overdue: { count: overdueCount, toman: overdueToman },
      upcoming: upcomingRows.slice(0, 25),
      monthly: (recurring?.months ?? []).slice(0, 6).map((m) => ({
        label: m.label,
        totalToman: n(m.totalToman),
        installment: n(m.parts.installment),
        premium: n(m.parts.premium),
        subscription: n(m.parts.subscription),
      })),
    },
    projection: projectionRows,
    goals: (goals as Array<Record<string, any>>).map((g) => ({
      name: String(g.name),
      targetToman: n(g.targetToman),
      savedToman: n(g.savedToman),
      progressPct: Math.round(Number(g.progress ?? 0)),
      targetDate: g.targetDate ?? null,
      status: String(g.status ?? "active"),
    })),
    funds: (fundsList as Array<Record<string, any>>).map((f) => ({
      name: String(f.name),
      kind: String(f.kind ?? "reserve"),
      targetToman: n(f.targetToman),
      savedToman: n(f.savedToman),
    })),
    recurring: (recurring?.detected ?? []).slice(0, 15).map((r) => ({ label: r.label, monthlyToman: n(r.monthlyToman), category: r.category, nextExpected: r.nextExpected })),
    dataQuality: {
      unreviewedImports: unreviewed,
      reconcileMismatches: mismatches.length,
      uncategorizedSharePct: curTotal > 0 ? Math.round((miscToman / curTotal) * 1000) / 10 : null,
      transactionsLast30: recentTx.length,
    },
  };

  const topClass = byClass[0] ? { name: byClass[0].name, pct: byClass[0].sharePct } : null;
  const findings = analyze({
    today,
    availableCashToman: snapshot.netWorth.availableCashToman,
    convertibleToman: snapshot.netWorth.convertibleToman,
    liquidToman: snapshot.netWorth.liquidToman,
    avgMonthlyExpenseToman: avgExpense,
    avgMonthlyIncomeToman: avgIncome,
    months: monthFlows,
    monthProgress: daysElapsed / Math.max(1, daysInMonth),
    budgets: budgetForecasts,
    categoryTrends: trends,
    obligationsNext30Toman: next30Toman,
    overdueInstallments: { count: overdueCount, toman: overdueToman },
    debts: debtRows,
    projectionDeficit: deficit ? { month: deficit.month, cumulativeToman: deficit.cumulativeToman } : null,
    duplicates: findDuplicateCandidates(txLite),
    smallFrequent: findSmallFrequent(txLite, avgExpense || monthFlows.at(-1)!.expenseToman),
    miscShare: snapshot.dataQuality.uncategorizedSharePct,
    unreviewed,
    reconcileMismatches: mismatches.length,
    topClassShare: topClass,
  });

  return { ...snapshot, findings };
}

/** Stable fingerprint of the data an analysis was made from — the cache key for stored AI analyses. */
export function snapshotHash(s: FinancialSnapshot): string {
  return crypto.createHash("sha256").update(JSON.stringify(s)).digest("hex").slice(0, 32);
}
