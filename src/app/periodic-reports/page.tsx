import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { seedIfEmpty } from "@/db/seed";
import * as ledgerQueries from "@/features/ledger/queries";
import {
  buildPeriodCsv,
  buildPeriodFinancialReport,
  parseReportPeriod,
  REPORT_PERIOD_OPTIONS,
  reportPeriodWindow,
  type AssetClassMixItem,
  type BudgetSnapshotInput,
  type GoalSnapshotInput,
  type RecurringSummaryInput,
  type SubscriptionSummaryInput,
  type UpcomingCommitmentsInput,
} from "@/features/ledger/periodReport";
import { buildMonthlyReport, reportMonthKey, shiftReportMonth } from "@/features/ledger/monthlyReport";
import FinancialReportSheet from "@/components/reports/FinancialReportSheet";
import ReportCsvButton from "@/components/reports/ReportCsvButton";
import ReportPrint from "@/components/transactions/ReportPrint";
import { PageHeader } from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import { D, Decimal } from "@/domain/decimal";
import { JALALI_MONTHS, toFaDigits, toJalali, todayIso } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";
import { getFxRateHistory } from "@/features/fx/rates";
import { getCurrentNetWorth } from "@/features/portfolio/service";
import { listBudgets, listGoals } from "@/features/planning/service";
import { listRecurringPayments } from "@/features/recurring/service";
import { getBudgetObligationsOverview } from "@/features/budgets/purchaseCaseService";
import { getSubscriptionPeriodReport } from "@/features/subscriptions/service";
import SubscriptionReportSection from "@/components/subscriptions/SubscriptionReportSection";

export const dynamic = "force-dynamic";

export const metadata = { title: "گزارش‌های دوره‌ای" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const REPORT_FETCH_LIMIT = 5000;

function parseMonthKey(raw: string | string[] | undefined): { y: number; m: number } | null {
  const match = typeof raw === "string" ? /^(\d{4})-(\d{1,2})$/.exec(raw) : null;
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  return y >= 1300 && y <= 1500 && m >= 1 && m <= 12 ? { y, m } : null;
}

export default async function PeriodicReportsPage(rawProps: { searchParams?: SearchParams }) {
  const authUser = (await ensureAuth()) as { id?: string } | undefined;
  const userId = authUser?.id;
  await seedIfEmpty();
  const sp = (await rawProps?.searchParams) ?? {};
  const today = todayIso();
  const nowJ = toJalali(today);
  const picked = parseMonthKey(sp.month);
  const month = picked && (picked.y < nowJ.y || (picked.y === nowJ.y && picked.m <= nowJ.m)) ? picked : { y: nowJ.y, m: nowJ.m };
  const periodMonths = parseReportPeriod(sp.period);
  const viewMode: "summary" | "full" = sp.view === "summary" ? "summary" : "full";
  const periodWin = reportPeriodWindow(month, periodMonths);
  const prevEndMonth = shiftReportMonth(month, -periodMonths);
  const prevWin = reportPeriodWindow(prevEndMonth, periodMonths);
  const isCurrentOrFuture = month.y > nowJ.y || (month.y === nowJ.y && month.m >= nowJ.m);

  const fetchReportTxs = async () => {
    if (typeof ledgerQueries.getTransactions !== "function") return [];
    if (periodMonths === 1) {
      return ledgerQueries.getTransactions({
        from: periodWin.from,
        to: periodWin.to,
        sort: "old",
        limit: REPORT_FETCH_LIMIT,
        userId,
      });
    }
    return ledgerQueries.getTransactions({
      to: isCurrentOrFuture ? undefined : periodWin.to,
      sort: "old",
      limit: REPORT_FETCH_LIMIT,
      userId,
    });
  };

  const fetchPrevTxs = async () => {
    if (typeof ledgerQueries.getTransactions !== "function") return [];
    return ledgerQueries.getTransactions({
      from: prevWin.from,
      to: prevWin.to,
      sort: "old",
      limit: REPORT_FETCH_LIMIT,
      userId,
    });
  };

  const annualWin = reportPeriodWindow(month, 12);

  const [nw, pnl, fx, fxHistory, fetchedTxs, rawPrevFetchedTxs, rawBudgets, rawGoals, rawRecurring, subPeriodReport, subAnnualReport] = await Promise.all([
    getCurrentNetWorth(),
    ledgerQueries.getRealizedPnl(),
    getLatestUsdIrtRate(),
    getFxRateHistory("USD", "IRT", 400).catch(() => []),
    fetchReportTxs(),
    periodMonths === 1 ? fetchPrevTxs().catch(() => []) : Promise.resolve(null),
    listBudgets(userId).catch(() => []),
    listGoals(userId).catch(() => []),
    userId ? listRecurringPayments(userId, today).catch(() => null) : Promise.resolve(null),
    userId ? getSubscriptionPeriodReport(userId, periodWin.from, periodWin.to).catch(() => null) : Promise.resolve(null),
    userId ? getSubscriptionPeriodReport(userId, annualWin.from, annualWin.to).catch(() => null) : Promise.resolve(null),
  ]);

  const prevFetchedTxs =
    rawPrevFetchedTxs !== null
      ? rawPrevFetchedTxs
      : fetchedTxs.length < REPORT_FETCH_LIMIT
        ? fetchedTxs.filter((tx) => tx.entryDate >= prevWin.from && tx.entryDate <= prevWin.to)
        : await fetchPrevTxs().catch(() => []);

  const rawUpcoming = await getBudgetObligationsOverview(userId, nw.availableCashToman, today).catch(() => null);

  const periodTxs =
    periodMonths === 1
      ? fetchedTxs
      : fetchedTxs.filter((tx) => tx.entryDate >= periodWin.from && tx.entryDate <= periodWin.to);

  const rate = fx.rate;
  const STABLE_SYMBOLS = new Set(["USDT", "USDC", "USDS", "USDE", "USDG", "PYUSD"]);
  const realizedStablecoinPnlToman = pnl.bySymbol
    .filter((s) => STABLE_SYMBOLS.has(s.symbol.toUpperCase()))
    .reduce((acc, s) => acc.add(s.pnlToman), Decimal.zero())
    .toFixed(0);

  const budgetSummary: BudgetSnapshotInput[] = rawBudgets
    .filter((b) => b.periodEnd >= periodWin.from && b.periodStart <= periodWin.to)
    .map((b) => ({
      name: b.name,
      limitToman: b.amountToman,
      spentToman: b.spentToman,
      remainingToman: b.remainingToman,
      usagePct: Math.round(b.usage * 10) / 10,
      over: b.over,
      periodStart: b.periodStart,
      periodEnd: b.periodEnd,
    }));

  const goalsSummary: GoalSnapshotInput[] = rawGoals.map((g) => ({
    name: g.name,
    targetToman: g.targetToman,
    savedToman: g.savedToman,
    remainingToman: g.remainingToman,
    progressPct: Math.round(g.progress * 10) / 10,
    targetDate: g.targetDate ?? null,
  }));

  const upcomingCommitments: UpcomingCommitmentsInput | null = rawUpcoming
    ? {
        realBankBalanceToman: rawUpcoming.realBankBalanceToman,
        pendingIssuedChequesToman: rawUpcoming.pendingIssuedChequesToman,
        pendingIssuedChequesCount: rawUpcoming.pendingIssuedChequesCount,
        freeBankBalanceToman: rawUpcoming.freeBankBalanceToman,
        next30DaysObligationsToman: rawUpcoming.next30DaysObligationsToman,
        next30DaysCount: rawUpcoming.next30DaysCount,
        freeBalanceShortfallToman: rawUpcoming.freeBalanceShortfallToman,
        hasFreeBalanceWarning: rawUpcoming.hasFreeBalanceWarning,
        items: rawUpcoming.calendarItems.slice(0, 12).map((item) => ({
          id: item.id,
          title: item.title,
          dueDate: item.dueDate,
          amountToman: item.amountToman,
          kind: item.kind,
        })),
      }
    : null;

  const recurringSummary: RecurringSummaryInput | null = rawRecurring
    ? (() => {
        const detectedMonthly = rawRecurring.detected.reduce((s, d) => s.add(d.monthlyToman), Decimal.zero());
        const instMonthly = rawRecurring.installments.reduce(
          (s, i) => {
            const iv = i.intervalMonths ?? 1;
            return s.add(iv > 1 ? D(i.nextToman).div(iv) : D(i.nextToman));
          },
          Decimal.zero(),
        );
        const premMonthly = rawRecurring.premiums.reduce((s, p) => {
          const factor = p.frequency === "annual" ? 1 / 12 : p.frequency === "quarterly" ? 1 / 3 : p.frequency === "once" ? 0 : 1;
          return s.add(D(p.perPaymentToman).mul(factor));
        }, Decimal.zero());

        const topItems = [
          ...rawRecurring.detected.map((d) => ({
            label: d.label,
            monthlyToman: D(d.monthlyToman).toFixed(0),
            category: d.category || "اشتراک",
            kind: "recurring" as const,
          })),
          ...rawRecurring.installments.map((i) => {
            const iv = i.intervalMonths ?? 1;
            return {
              label: i.title,
              monthlyToman: (iv > 1 ? D(i.nextToman).div(iv) : D(i.nextToman)).toFixed(0),
              category: "قسط فعال",
              kind: "installment" as const,
            };
          }),
          ...rawRecurring.premiums.map((p) => {
            const factor = p.frequency === "annual" ? 1 / 12 : p.frequency === "quarterly" ? 1 / 3 : p.frequency === "once" ? 0 : 1;
            return {
              label: p.title,
              monthlyToman: D(p.perPaymentToman).mul(factor).toFixed(0),
              category: "حق بیمه / تعهد",
              kind: "premium" as const,
            };
          }),
        ]
          .sort((a, b) => D(b.monthlyToman).cmp(D(a.monthlyToman)))
          .slice(0, 10);

        return {
          monthlyTotalToman: detectedMonthly.add(instMonthly).add(premMonthly).toFixed(0),
          next12Toman: rawRecurring.next12Toman,
          subscriptionsCount: rawRecurring.detected.length,
          installmentsCount: rawRecurring.installments.length,
          premiumsCount: rawRecurring.premiums.length,
          topItems,
        };
      })()
    : null;

  const subscriptionSummary: SubscriptionSummaryInput | null =
    subPeriodReport && (subPeriodReport.paymentCount > 0 || D(subAnnualReport?.totalToman ?? "0").gt(0))
      ? {
          periodTotalToman: subPeriodReport.totalToman,
          annualTotalToman: subAnnualReport?.totalToman ?? "0",
          paymentCount: subPeriodReport.paymentCount,
          topServices: subPeriodReport.byService.slice(0, 6).map((svc) => ({
            name: svc.name,
            count: svc.count,
            totalToman: svc.totalToman,
          })),
        }
      : null;

  const byClassMap = new Map<string, { color: string; valueToman: Decimal }>();
  for (const av of nw.valuation?.assetValuations ?? []) {
    const vToman = D(av.currentValueToman);
    if (!vToman.gt(0)) continue;
    const key = av.className || "سایر";
    const cur = byClassMap.get(key) ?? { color: av.classColor || "#64748b", valueToman: Decimal.zero() };
    cur.valueToman = cur.valueToman.add(vToman);
    byClassMap.set(key, cur);
  }
  const totalAssetsTomanDec = D(nw.totalAssetsToman);
  const assetClassMix: AssetClassMixItem[] = [...byClassMap.entries()]
    .map(([className, entry]) => ({
      className,
      color: entry.color,
      valueToman: entry.valueToman.toFixed(0),
      sharePct: totalAssetsTomanDec.gt(0)
        ? Number(entry.valueToman.div(totalAssetsTomanDec).mul(100).toFixed(1))
        : 0,
    }))
    .filter((c) => c.sharePct > 0)
    .sort((a, b) => D(b.valueToman).cmp(D(a.valueToman)));

  const periodReport = buildPeriodFinancialReport(periodTxs, month, periodMonths, rate, {
    fxHistory: fxHistory.map((h) => ({ effectiveDate: h.effectiveDate, rate: h.rate })),
    liquidToman: nw.liquidToman,
    totalLiabilitiesToman: nw.totalLiabilitiesToman,
    realizedStablecoinPnlToman,
    realizedPnlBySymbol: pnl.bySymbol.map((s) => ({ symbol: s.symbol, pnlToman: s.pnlToman })),
    previousPeriodTxs: prevFetchedTxs,
    budgetSummary,
    goalsSummary,
    upcomingCommitments,
    recurringSummary,
    subscriptionSummary,
    netWorthSnapshot: {
      totalAssetsToman: nw.totalAssetsToman,
      totalLiabilitiesToman: nw.totalLiabilitiesToman,
      netWorthToman: nw.netWorthToman,
      liquidToman: nw.liquidToman,
      availableCashToman: rawUpcoming?.freeBankBalanceToman ?? nw.availableCashToman,
      byClass: assetClassMix,
    },
    totalFetchedCount: fetchedTxs.length,
    fetchLimit: REPORT_FETCH_LIMIT,
  });

  const allRows = periodMonths >= 3 ? buildMonthlyReport(fetchedTxs, month, rate).rows : undefined;
  const csvData = buildPeriodCsv(periodReport, allRows ?? periodReport.aggregate.rows);

  const monthName = `${JALALI_MONTHS[month.m - 1]} ${toFaDigits(String(month.y))}`;
  const prevMonth = shiftReportMonth(month, -1);
  const nextMonth = shiftReportMonth(month, 1);
  const pdfFileName = `${periodReport.periodLabel} ${monthName}${viewMode === "summary" ? " (خلاصه)" : ""}`;
  const baseHref = `/periodic-reports?period=${periodMonths}&month=${reportMonthKey(month)}`;

  return (
    <div className="mny-page">
      <PageHeader
        title="گزارش‌های دوره‌ای"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/assistant?tab=wealth_hub&section=periodic_reports"
              className="btn btn-soft !min-h-9 !px-3 text-xs"
            >
              <Icon name="sparkle" size={14} />
              <span>تحلیل هوشمند و راهکارها</span>
            </Link>
            <Link href="/reports" className="btn btn-ghost mny-hide-phone">
              <Icon name="reports" size={16} />
              <span>گزارش‌های مالی</span>
            </Link>
          </div>
        }
      />

      <section className="mrep-page" aria-label="گزارش تحلیلی دوره‌ای">
        <div className="mrep-toolbar">
          <div className="mrep-toolbar-tabs">
            <div className="mrep-period-tabs" role="tablist" aria-label="بازه گزارش">
              {REPORT_PERIOD_OPTIONS.map((opt) => (
                <Link
                  key={opt.months}
                  href={`/periodic-reports?period=${opt.months}&month=${reportMonthKey(month)}&view=${viewMode}`}
                  className="mrep-period-tab"
                  data-active={periodMonths === opt.months ? "true" : undefined}
                >
                  {opt.shortLabel}
                </Link>
              ))}
            </div>
            <div className="mrep-view-tabs" role="tablist" aria-label="نوع نمایش گزارش">
              <Link
                href={`${baseHref}&view=full`}
                className="mrep-view-tab"
                data-active={viewMode === "full" ? "true" : undefined}
              >
                گزارش کامل
              </Link>
              <Link
                href={`${baseHref}&view=summary`}
                className="mrep-view-tab"
                data-active={viewMode === "summary" ? "true" : undefined}
              >
                خلاصه مدیریتی
              </Link>
            </div>
          </div>
          <div className="mrep-toolbar-row">
            <div className="mrep-months">
              <Link
                href={`/periodic-reports?period=${periodMonths}&month=${reportMonthKey(prevMonth)}&view=${viewMode}`}
                className="icon-btn"
                aria-label={`ماه قبل، ${JALALI_MONTHS[prevMonth.m - 1]} ${toFaDigits(String(prevMonth.y))}`}
              >
                <Icon name="chevron-right" size={16} />
              </Link>
              <b>{monthName}</b>
              {isCurrentOrFuture ? (
                <span className="icon-btn" data-disabled aria-disabled="true">
                  <Icon name="chevron-left" size={16} />
                </span>
              ) : (
                <Link
                  href={`/periodic-reports?period=${periodMonths}&month=${reportMonthKey(nextMonth)}&view=${viewMode}`}
                  className="icon-btn"
                  aria-label={`ماه بعد، ${JALALI_MONTHS[nextMonth.m - 1]} ${toFaDigits(String(nextMonth.y))}`}
                >
                  <Icon name="chevron-left" size={16} />
                </Link>
              )}
            </div>
            <div className="mrep-export-actions">
              <ReportCsvButton csv={csvData} fileName={pdfFileName} />
              <ReportPrint targetId="financial-report-sheet" fileName={pdfFileName} />
            </div>
          </div>
        </div>
        <FinancialReportSheet
          report={periodReport}
          issuedDateIso={today}
          sheetId="financial-report-sheet"
          allRows={allRows}
          viewMode={viewMode}
        />
        {subPeriodReport && (
          <SubscriptionReportSection
            report={subPeriodReport}
            annualTotalToman={subAnnualReport?.totalToman ?? "0"}
            periodLabel={periodReport.periodLabel}
          />
        )}
      </section>
    </div>
  );
}
