import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { seedIfEmpty } from "@/db/seed";
import * as ledgerQueries from "@/features/ledger/queries";
import {
  buildPeriodFinancialReport,
  parseReportPeriod,
  REPORT_PERIOD_OPTIONS,
  reportPeriodWindow,
} from "@/features/ledger/periodReport";
import { reportMonthKey, shiftReportMonth } from "@/features/ledger/monthlyReport";
import FinancialReportSheet from "@/components/reports/FinancialReportSheet";
import ReportPrint from "@/components/transactions/ReportPrint";
import { PageHeader } from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import { Decimal } from "@/domain/decimal";
import { JALALI_MONTHS, jalaliMonthLength, jalaliToIso, toFaDigits, toJalali, todayIso } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";
import { getFxRateHistory } from "@/features/fx/rates";
import { getCurrentNetWorth } from "@/features/portfolio/service";

export const dynamic = "force-dynamic";

export const metadata = { title: "گزارش‌های دوره‌ای" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function parseMonthKey(raw: string | string[] | undefined): { y: number; m: number } | null {
  const match = typeof raw === "string" ? /^(\d{4})-(\d{1,2})$/.exec(raw) : null;
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  return y >= 1300 && y <= 1500 && m >= 1 && m <= 12 ? { y, m } : null;
}

export default async function PeriodicReportsPage(rawProps: { searchParams?: SearchParams }) {
  const authUser = (await ensureAuth()) as { id?: string } | undefined;
  await seedIfEmpty();
  const sp = (await rawProps?.searchParams) ?? {};
  const today = todayIso();
  const nowJ = toJalali(today);
  const picked = parseMonthKey(sp.month);
  const month = picked && (picked.y < nowJ.y || (picked.y === nowJ.y && picked.m <= nowJ.m)) ? picked : { y: nowJ.y, m: nowJ.m };
  const periodMonths = parseReportPeriod(sp.period);
  const periodWin = reportPeriodWindow(month, periodMonths);

  const fetchWindowTxs = async () => {
    if (typeof ledgerQueries.getTransactions !== "function") return [];
    if (periodMonths <= 3) {
      return ledgerQueries.getTransactions({
        from: periodWin.from,
        to: periodWin.to,
        sort: "old",
        limit: 500,
        userId: authUser?.id,
      });
    }
    const chunks: { from: string; to: string }[] = [];
    for (let i = 0; i < periodWin.months.length; i += 3) {
      const slice = periodWin.months.slice(i, i + 3);
      const first = slice[0];
      const last = slice[slice.length - 1];
      chunks.push({
        from: jalaliToIso(first.y, first.m, 1),
        to: jalaliToIso(last.y, last.m, jalaliMonthLength(last.y, last.m)),
      });
    }
    const results = await Promise.all(
      chunks.map((c) =>
        ledgerQueries.getTransactions({
          from: c.from,
          to: c.to,
          sort: "old",
          limit: 500,
          userId: authUser?.id,
        }),
      ),
    );
    const seen = new Map<string, (typeof results)[number][number]>();
    for (const list of results) {
      for (const tx of list) seen.set(tx.id, tx);
    }
    return [...seen.values()].sort((a, b) => a.entryDate.localeCompare(b.entryDate));
  };

  const [nw, pnl, fx, fxHistory, periodTxs] = await Promise.all([
    getCurrentNetWorth(),
    ledgerQueries.getRealizedPnl(),
    getLatestUsdIrtRate(),
    getFxRateHistory("USD", "IRT", 400).catch(() => []),
    fetchWindowTxs(),
  ]);

  const rate = fx.rate;
  const STABLE_SYMBOLS = new Set(["USDT", "USDC", "USDS", "USDE", "USDG", "PYUSD"]);
  const realizedStablecoinPnlToman = pnl.bySymbol
    .filter((s) => STABLE_SYMBOLS.has(s.symbol.toUpperCase()))
    .reduce((acc, s) => acc.add(s.pnlToman), Decimal.zero())
    .toFixed(0);

  const periodReport = buildPeriodFinancialReport(periodTxs, month, periodMonths, rate, {
    fxHistory: fxHistory.map((h) => ({ effectiveDate: h.effectiveDate, rate: h.rate })),
    liquidToman: nw.liquidToman,
    totalLiabilitiesToman: nw.totalLiabilitiesToman,
    realizedStablecoinPnlToman,
  });

  const monthName = `${JALALI_MONTHS[month.m - 1]} ${toFaDigits(String(month.y))}`;
  const prevMonth = shiftReportMonth(month, -1);
  const nextMonth = shiftReportMonth(month, 1);
  const isCurrentOrFuture = month.y > nowJ.y || (month.y === nowJ.y && month.m >= nowJ.m);
  const pdfFileName = `${periodReport.periodLabel} ${monthName}`;

  return (
    <div className="mny-page">
      <PageHeader
        title="گزارش‌های دوره‌ای"
        action={
          <Link href="/reports" className="btn btn-ghost mny-hide-phone">
            <Icon name="reports" size={16} />
            <span>گزارش‌های مالی</span>
          </Link>
        }
      />

      <section className="mrep-page" aria-label="گزارش‌های رسمی دوره‌ای و مهندسی مالی">
        <div className="mrep-toolbar">
          <div className="mrep-period-tabs" role="tablist" aria-label="بازه گزارش">
            {REPORT_PERIOD_OPTIONS.map((opt) => (
              <Link
                key={opt.months}
                href={`/periodic-reports?period=${opt.months}&month=${reportMonthKey(month)}`}
                className="mrep-period-tab"
                data-active={periodMonths === opt.months ? "true" : undefined}
              >
                {opt.shortLabel}
              </Link>
            ))}
          </div>
          <div className="mrep-toolbar-row">
            <div className="mrep-months">
              <Link
                href={`/periodic-reports?period=${periodMonths}&month=${reportMonthKey(prevMonth)}`}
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
                  href={`/periodic-reports?period=${periodMonths}&month=${reportMonthKey(nextMonth)}`}
                  className="icon-btn"
                  aria-label={`ماه بعد، ${JALALI_MONTHS[nextMonth.m - 1]} ${toFaDigits(String(nextMonth.y))}`}
                >
                  <Icon name="chevron-left" size={16} />
                </Link>
              )}
            </div>
            <ReportPrint targetId="financial-report-sheet" fileName={pdfFileName} />
          </div>
        </div>
        <FinancialReportSheet report={periodReport} issuedDateIso={today} sheetId="financial-report-sheet" />
      </section>
    </div>
  );
}
