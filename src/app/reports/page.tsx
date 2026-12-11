import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { seedIfEmpty } from "@/db/seed";
import * as ledgerQueries from "@/features/ledger/queries";
const {
  getCashflow,
  getDailyOutflow,
  getExpenseIncomeTotals,
  getRealizedPnl,
} = ledgerQueries;
import {
  buildPeriodFinancialReport,
  parseReportPeriod,
  REPORT_PERIOD_OPTIONS,
  reportPeriodWindow,
} from "@/features/ledger/periodReport";
import { reportMonthKey, shiftReportMonth } from "@/features/ledger/monthlyReport";
import { getFlowByCategory, type CategoryFlowRow } from "@/features/categories/service";
import MonthPicker from "@/components/reports/MonthPicker";
import SpendHeatmap from "@/components/reports/SpendHeatmap";
import FinancialReportSheet from "@/components/reports/FinancialReportSheet";
import ReportPrint from "@/components/transactions/ReportPrint";
import { listDebts, projectCashflow } from "@/features/planning/service";
import { isReceivable } from "@/features/planning/obligations";
import { PageHeader, Progress, Section, SectionLink } from "@/components/ui/Card";
import FormattedMoney from "@/components/ui/FormattedMoney";
import { BarsChart } from "@/components/charts/Charts";
import RowAction from "@/components/RowAction";
import PdfButton from "@/components/reports/PdfButton";
import Icon from "@/components/ui/Icon";
import { D, Decimal } from "@/domain/decimal";
import { currencyLabel, faCount, formatJalaliIso, formatMoney, formatNumber, formatPct, formatSignedMoney, formatSignedMoneyFromUsd, jalaliMonthKey, jalaliMonthLabel, jalaliMonthLength, jalaliToIso, toFaDigits, toIrtMoney, toJalali, todayIso, toneColor, trendTone, JALALI_MONTHS } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";
import { getFxRateHistory } from "@/features/fx/rates";
import { getCurrentNetWorth } from "@/features/portfolio/service";

export const dynamic = "force-dynamic";

export const metadata = { title: "گزارش‌های مالی" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** «1405-08» → { y: 1405, m: 8 }, or null. */
function parseMonthKey(raw: string | string[] | undefined): { y: number; m: number } | null {
  const match = typeof raw === "string" ? /^(\d{4})-(\d{1,2})$/.exec(raw) : null;
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  return y >= 1300 && y <= 1500 && m >= 1 && m <= 12 ? { y, m } : null;
}

export default async function ReportsPage(rawProps: { searchParams?: SearchParams }) {
  const authUser = (await ensureAuth()) as { id?: string } | undefined;
  await seedIfEmpty();
  const sp = (await rawProps?.searchParams) ?? {};
  const today = todayIso();
  const nowJ = toJalali(today);
  // The month on show: ?month from the picker, never after this month.
  const picked = parseMonthKey(sp.month);
  const month = picked && (picked.y < nowJ.y || (picked.y === nowJ.y && picked.m <= nowJ.m)) ? picked : { y: nowJ.y, m: nowJ.m };
  const periodMonths = parseReportPeriod(sp.period);
  const periodWin = reportPeriodWindow(month, periodMonths);
  const monthFrom = jalaliToIso(month.y, month.m, 1);
  const monthTo = month.m === 12 ? jalaliToIso(month.y + 1, 1, 1) : jalaliToIso(month.y, month.m + 1, 1);
  const heatYearRaw = Number(typeof sp.hy === "string" ? sp.hy : NaN);
  const heatYear = Number.isInteger(heatYearRaw) && heatYearRaw >= 1390 && heatYearRaw <= nowJ.y ? heatYearRaw : nowJ.y;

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

  const [nw, flow, pnl, totals, debts, projection, fx, fxHistory, monthCats, monthIncome, daily, periodTxs] = await Promise.all([
    getCurrentNetWorth(),
    getCashflow(12),
    getRealizedPnl(),
    getExpenseIncomeTotals(),
    listDebts(),
    projectCashflow(12),
    getLatestUsdIrtRate(),
    getFxRateHistory("USD", "IRT", 400).catch(() => []),
    getFlowByCategory(0, undefined, "expense", { from: monthFrom, to: monthTo }, true),
    getFlowByCategory(0, undefined, "income", { from: monthFrom, to: monthTo }),
    getDailyOutflow(jalaliToIso(heatYear, 1, 1), jalaliToIso(heatYear + 1, 1, 1)),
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
  const toIrt = (usd: string | number) => toIrtMoney(usd, rate);

  // «بدهی و بازپرداخت» is about what the user OWES. Receivables come back from
  // the same service (one obligation model, two directions) and are filtered
  // out here rather than netted — netting would report neither correctly.
  const payableDebts = debts.filter((d) => !isReceivable(d.direction));

  /* EXPENSE / INCOME KPIs — from ENTRIES, not from account balances (audit
     F-1, 2026-09-07). A repayment of a debt that has no ledger liability
     account is booked onto the expense-typed «پرداخت اقساط» bucket, so summing
     expense balances turned every installment paid into household consumption
     and deflated «نرخ پس‌انداز». `getExpenseIncomeTotals` applies the same
     `debt_repayment` exclusion the cash-flow page already uses, so the two
     reports finally share ONE definition of "expense". */
  const totalIncome = D(totals.income);
  const totalExpense = D(totals.expense);
  // SSOT: portfolio valuation already excludes orphaned/deleted RWA assets
  // and never treats a missing price as zero (which would fake a full write-off).
  const unrealized = D(nw.valuation.totalUnrealizedPnl);
  const unrealizedToman = nw.valuation.totalUnrealizedPnlToman;
  const savingsRate = totalIncome.isZero() ? "0" : totalIncome.sub(totalExpense).div(totalIncome).mul(100).toFixed(1);

  // Expense Toman is authoritative from the immutable entry FX snapshot.
  // Never convert the historical USD book total with today's rate: doing so
  // changes a recorded expense when the dollar rate rises. The frozen sum is
  // valid only when EVERY outflow entry of the window carries its commit-time
  // snapshot (full coverage); a partial cover would understate the total, so
  // legacy rows without a snapshot retain the dynamic current-rate fallback.
  const outflowCovered = flow.length > 0 && flow.every((f) => f.outflowEntries === f.outflowEntriesSnap);
  const frozenExpenseToman = outflowCovered
    ? Decimal.sum(flow.map((f) => f.outflowToman ?? "0"))
    : null;
  const expenseToman = frozenExpenseToman
    ? frozenExpenseToman.toString()
    : rate
      ? D(totalExpense).mul(rate).toString()
      : totalExpense.toString();

  // Toman per month: the frozen entry figure when every entry of the month has
  // its snapshot, else the dollar book at today's rate (legacy rows only).
  const tomanOf = (frozen: boolean, toman: string | null | undefined, usd: string) =>
    frozen && toman != null && D(toman).gt(0) ? D(toman) : rate ? D(usd).mul(rate) : D(usd);
  const monthly = flow.map((f) => {
    const inT = tomanOf(f.inflowEntries === f.inflowEntriesSnap, f.inflowToman, f.inflow);
    const outT = tomanOf(f.outflowEntries === f.outflowEntriesSnap, f.outflowToman, f.outflow);
    return {
      month: f.month,
      label: jalaliMonthLabel(jalaliMonthKey(f.month)),
      inT,
      outT,
      netT: inT.sub(outT),
    };
  });
  const incomeToman = rate ? totalIncome.mul(rate) : totalIncome;
  const savedToman = incomeToman.sub(expenseToman);
  const avgExpenseToman = monthly.length ? D(expenseToman).div(monthly.length) : D("0");
  const toman = (v: Decimal | string | number) => formatMoney(D(v).toFixed(0), "IRT");
  // A small dollar line under the headline totals only — never in the month
  // rows or the forward table, where a second figure per cell is clutter.
  const usd = (v: Decimal | string | number) => (rate ? `≈ ${formatMoney(D(v).toString())}` : undefined);

  // One Jalali month, picked above the breakdown. Toman is the commit-time
  // freeze when every entry of a category carries it, else today's rate.
  const catToman = (r: CategoryFlowRow) =>
    r.entries === r.entriesWithSnap && D(r.totalToman).gt(0) ? D(r.totalToman) : rate ? D(r.total).mul(rate) : D(r.total);
  const monthGroups = [...monthCats.reduce((acc, r) => {
    const key = r.parentName ?? r.name;
    acc.set(key, (acc.get(key) ?? D(0)).add(catToman(r)));
    return acc;
  }, new Map<string, Decimal>())].sort((a, b) => b[1].cmp(a[1]));
  // Totals come from the same Jalali cash-flow row as the monthly table above,
  // so the two never disagree (categories only cover categorised entries —
  // income recorded without one read as «۰ تومان»). Older than 12 months:
  // the category sums are all there is.
  const flowRow = monthly.find((r) => r.month === monthFrom);
  const monthExpense = flowRow ? flowRow.outT : monthGroups.reduce((sum, [, v]) => sum.add(v), D(0));
  const monthIncomeToman = flowRow ? flowRow.inT : monthIncome.reduce((sum, r) => sum.add(catToman(r)), D(0));
  const monthName = `${JALALI_MONTHS[month.m - 1]} ${toFaDigits(String(month.y))}`;
  const monthHref = (y: number, m: number) => `/reports?period=${periodMonths}&month=${y}-${String(m).padStart(2, "0")}#month-report`;
  const prevMonth = shiftReportMonth(month, -1);
  const nextMonth = shiftReportMonth(month, 1);
  const isCurrentOrFuture = month.y > nowJ.y || (month.y === nowJ.y && month.m >= nowJ.m);
  const pdfFileName = `${periodReport.periodLabel} ${monthName}`;

  const dailyToman = new Map(
    daily.map((d) => [d.date, Number(d.outflowToman ?? (rate ? D(d.outflow).mul(rate).toFixed(0) : d.outflow))]),
  );

  return (
    <div className="mny-page rpt-page">
      <PageHeader
        title="گزارش‌های مالی"
        action={
          <>
            <RowAction kind="snapshot" label="ثبت اسنپ‌شات" />
            <PdfButton />
          </>
        }
      />

      {/* ── Official Multi-Period HQ PDF & Financial Engineering Report Hub ── */}
      <section className="mrep-page" aria-label="گزارش‌های رسمی دوره‌ای و مهندسی مالی">
        <div className="mrep-toolbar">
          <div className="mrep-period-tabs" role="tablist" aria-label="بازه گزارش">
            {REPORT_PERIOD_OPTIONS.map((opt) => (
              <Link
                key={opt.months}
                href={`/reports?period=${opt.months}&month=${reportMonthKey(month)}`}
                className="mrep-period-tab"
                data-active={periodMonths === opt.months ? "true" : undefined}
              >
                {opt.shortLabel}
              </Link>
            ))}
          </div>
          <div className="mrep-months">
            <Link
              href={`/reports?period=${periodMonths}&month=${reportMonthKey(prevMonth)}`}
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
                href={`/reports?period=${periodMonths}&month=${reportMonthKey(nextMonth)}`}
                className="icon-btn"
                aria-label={`ماه بعد، ${JALALI_MONTHS[nextMonth.m - 1]} ${toFaDigits(String(nextMonth.y))}`}
              >
                <Icon name="chevron-left" size={16} />
              </Link>
            )}
          </div>
          <ReportPrint targetId="financial-report-sheet" fileName={pdfFileName} />
        </div>
        <FinancialReportSheet report={periodReport} issuedDateIso={today} sheetId="financial-report-sheet" />
      </section>

      {/* ── Dark Ink 12-Month Executive Summary Hero ── */}
      <section className="rpt-hero" aria-label="خلاصهٔ ۱۲ ماه">
        <div className="rpt-hero-top">
          <div className="rpt-hero-copy">
            <span className="rpt-hero-eyebrow">
              <span className="rpt-hero-dot" aria-hidden="true" />
              عملکرد ۱۲ ماه اخیر
              <span className="rpt-hero-badge" data-tone={savedToman.isNegative() ? "neg" : "pos"}>
                {savedToman.isNegative() ? "کسری جریان نقدی" : "مازاد پس‌انداز"}
              </span>
            </span>
            <h2 className="rpt-hero-title">
              {savedToman.isNegative()
                ? `در ۱۲ ماه گذشته ${toman(savedToman.abs())} کسری خالص ثبت شده است`
                : `در ۱۲ ماه گذشته ${toman(savedToman)} خالص پس‌انداز داشته‌اید`}
            </h2>
            <p className="rpt-hero-sub">
              هزینه‌های جاری بدون احتساب بازپرداخت اصل اقساط و خریدهای بودجه‌ای محاسبه شده‌اند · میانگین هزینه ماهانه <span className="num">{toman(avgExpenseToman)}</span>.
            </p>
          </div>
        </div>

        <dl className="rpt-hero-kpis">
          <div className="rpt-hero-kpi">
            <dt className="rpt-hero-kpi-label">کل درآمد ثبت‌شده</dt>
            <dd className="rpt-hero-kpi-val num" dir="rtl">
              <FormattedMoney value={toman(incomeToman)} />
            </dd>
            <dd className="rpt-hero-kpi-sub">
              ۱۲ ماه اخیر{usd(totalIncome) ? ` · ${usd(totalIncome)}` : ""}
            </dd>
          </div>
          <div className="rpt-hero-kpi" data-tone="out">
            <dt className="rpt-hero-kpi-label">کل هزینه ثبت‌شده</dt>
            <dd className="rpt-hero-kpi-val num" dir="rtl">
              <FormattedMoney value={toman(expenseToman)} />
            </dd>
            <dd className="rpt-hero-kpi-sub">
              جاری · بدون اقساط و خریدهای بودجه‌ای{usd(totalExpense) ? ` · ${usd(totalExpense)}` : ""}
            </dd>
          </div>
          <div className="rpt-hero-kpi" data-tone={savedToman.isNegative() ? "neg" : "pos"}>
            <dt className="rpt-hero-kpi-label">نرخ پس‌انداز</dt>
            <dd className="rpt-hero-kpi-val num" dir="rtl">
              {formatPct(savingsRate, 1)}
            </dd>
            <dd className="rpt-hero-kpi-sub num" dir="rtl">
              {savedToman.isNegative() ? "کسری" : "پس‌انداز"} {toman(savedToman.abs())}
            </dd>
          </div>
        </dl>
      </section>

      {/* Monthly report — printable (PdfButton reads #monthly-report). */}
      <Section title="گزارش ماهانه" hint="۱۲ ماه اخیر · تومان">
        <div id="monthly-report" className="space-y-3">
          <div className="card p-3 sm:p-4">
            <BarsChart
              height={150}
              currency="IRT"
              positiveLabel="درآمد"
              negativeLabel="هزینه"
              data={monthly.map((m) => ({ label: m.label, positive: Number(m.inT), negative: Number(m.outT) }))}
            />
          </div>

          {monthly.length ? (
            <ul className="card rpt-months" aria-label="درآمد و هزینهٔ هر ماه">
              <li className="rpt-month rpt-month-head" aria-hidden="true">
                <span>ماه</span>
                <span>درآمد</span>
                <span>هزینه</span>
                <span>خالص</span>
              </li>
              {[...monthly].reverse().map((m) => (
                <li key={m.month} className="rpt-month">
                  <span className="rpt-month-name">{m.label}</span>
                  <span className="rpt-cell" data-k="in" title={toman(m.inT)}>
                    <small>درآمد</small>
                    <b className="num" dir="rtl">{renderCompactToman(m.inT)}</b>
                  </span>
                  <span className="rpt-cell" data-k="out" title={toman(m.outT)}>
                    <small>هزینه</small>
                    <b className="num" dir="rtl">{renderCompactToman(m.outT)}</b>
                  </span>
                  <span className="rpt-cell" data-k="net" data-pos={m.netT.gt(0) || undefined} data-neg={m.netT.isNegative() || undefined} title={formatSignedMoney(m.netT.toFixed(0), "IRT")}>
                    <small>خالص</small>
                    <b className="num" dir="rtl">{renderCompactToman(m.netT)}</b>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card expense-empty">داده‌ای در ۱۲ ماه اخیر نیست.</p>
          )}

          <section className="rpt-today-grid" aria-label="وضعیت امروز">
            {(
              [
                ["ارزش خالص", nw.netWorthToman, nw.netWorth, "mint", "wallet"],
                ["دارایی", nw.totalAssetsToman, nw.totalAssets, "info", "portfolio"],
                ["بدهی", nw.totalLiabilitiesToman, nw.totalLiabilities, D(nw.totalLiabilities).gt(0) ? "neg" : "mint", "scale"],
                ["نقدشونده", nw.liquidToman, nw.liquid, "mint", "coins"],
                ["میانگین هزینه ماهانه", avgExpenseToman, monthly.length ? totalExpense.div(monthly.length) : D("0"), "warn", "cashflow"],
              ] as const
            ).map(([label, v, dollars, tone, icon], idx) => (
              <div key={label} className={idx < 2 ? "rpt-today-tile rpt-today-lead" : "rpt-today-tile"} data-tone={tone}>
                <div className="rpt-today-head">
                  <span className="rpt-today-label">{label}</span>
                  <span className="rpt-today-icon" aria-hidden="true">
                    <Icon name={icon} size={14} />
                  </span>
                </div>
                <b className="rpt-today-val num money-nowrap" dir="rtl">
                  <FormattedMoney value={toman(v)} />
                </b>
                {usd(dollars) && (
                  <small className="rpt-today-sub num money-nowrap" dir="rtl">
                    <FormattedMoney value={usd(dollars)!} />
                  </small>
                )}
              </div>
            ))}
          </section>
        </div>
      </Section>

      <Section title={`گزارش ${monthName}`} hint="هر ماه شمسی را جدا ببینید">
        <div id="month-report" className="rpt-mreport scroll-mt-20">
          <MonthPicker year={month.y} selected={month} current={{ y: nowJ.y, m: nowJ.m }} href={monthHref} />
          <div className="card rpt-mreport-body">
            <dl className="rpt-mkpi-grid">
              <div className="rpt-mkpi-tile" data-tone="pos">
                <dt>درآمد</dt>
                <dd className="num" dir="rtl" style={{ color: "var(--positive)" }}>
                  <FormattedMoney value={toman(monthIncomeToman)} />
                </dd>
              </div>
              <div className="rpt-mkpi-tile" data-tone="neg">
                <dt>هزینه</dt>
                <dd className="num" dir="rtl" style={{ color: "var(--negative)" }}>
                  <FormattedMoney value={toman(monthExpense)} />
                </dd>
              </div>
              <div className="rpt-mkpi-tile" data-tone={monthIncomeToman.sub(monthExpense).isNegative() ? "neg" : "pos"}>
                <dt>خالص</dt>
                <dd className="num" dir="rtl" style={{ color: toneColor(trendTone(monthIncomeToman.sub(monthExpense).toString())) }}>
                  <FormattedMoney value={formatSignedMoney(monthIncomeToman.sub(monthExpense).toFixed(0), "IRT")} />
                </dd>
              </div>
            </dl>
            {monthGroups.length ? (
              <ul className="rpt-mreport-cats">
                {monthGroups.slice(0, 6).map(([name, v]) => {
                  const share = monthExpense.isZero() ? 0 : v.div(monthExpense).mul(100).toNumber();
                  return (
                    <li key={name}>
                      <span className="rpt-mreport-cat-head">
                        <span>{name}</span>
                        <span className="num money-nowrap" dir="rtl">
                          <FormattedMoney value={toman(v)} />
                        </span>
                      </span>
                      <span className="meter" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, share)}%`, background: "var(--negative)" }} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted text-center text-[length:var(--fs-sm)]">در {monthName} هزینه‌ای ثبت نشده است.</p>
            )}
          </div>
        </div>
      </Section>

      <Section title="هزینهٔ روزانه" hint="هر خانه یک روز · پررنگ‌تر یعنی خرج بیشتر">
        <SpendHeatmap year={heatYear} days={dailyToman} today={today} hrefForYear={(y) => `/reports?hy=${y}#heatmap`} />
      </Section>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        {/* Investment results — Toman first, the dollar result beside it (they
            can differ in sign: nominal vs real). */}
        <Section title="سود و زیان سرمایه‌گذاری" action={<SectionLink href="/portfolio" label="جزئیات سبد" />}>
          <div className="space-y-3">
            <div className="rpt-pair-grid">
              <div className="rpt-pair-tile" data-tone={trendTone(pnl.totalToman)}>
                <span className="expense-sub">تحقق‌یافته</span>
                <b className="rpt-pair-val num money-nowrap" dir="rtl" style={{ color: toneColor(trendTone(pnl.totalToman)) }}>
                  <FormattedMoney value={formatSignedMoney(pnl.totalToman, "IRT")} />
                </b>
                <span className="muted num money-nowrap text-[length:var(--fs-xs)]" dir="rtl">
                  <FormattedMoney value={formatSignedMoney(pnl.total, "USD")} />
                </span>
              </div>
              <div className="rpt-pair-tile" data-tone={trendTone(unrealizedToman ?? unrealized.toString())}>
                <span className="expense-sub">تحقق‌نیافته</span>
                <b className="rpt-pair-val num money-nowrap" dir="rtl" style={{ color: toneColor(trendTone(unrealizedToman ?? unrealized.toString())) }}>
                  <FormattedMoney value={unrealizedToman ? formatSignedMoney(unrealizedToman, "IRT") : formatSignedMoneyFromUsd(unrealized.toString(), rate)} />
                </b>
                {rate && (
                  <span className="muted num money-nowrap text-[length:var(--fs-xs)]" dir="rtl">
                    <FormattedMoney value={formatSignedMoney(unrealized.toString(), "USD")} />
                  </span>
                )}
              </div>
            </div>
            {pnl.bySymbol.filter((s) => s.symbol !== "معاملات پرپ").length > 0 ? (
              <ul className="card plan-list">
                {pnl.bySymbol
                  .filter((s) => s.symbol !== "معاملات پرپ")
                  .map((s) => (
                  <li key={s.symbol} className="plan-queue-row">
                    <span className="min-w-0 flex-1 text-[length:var(--fs-sm)] font-bold" dir="rtl">
                      {currencyLabel(s.symbol)}
                    </span>
                    {/* A result in money — Toman first, dollars beside it — never in units of the asset sold. */}
                    <span className="num shrink-0 text-end money-nowrap" dir="rtl" style={{ color: D(s.pnlToman).gte(0) ? "var(--positive)" : "var(--negative)" }}>
                      <FormattedMoney value={formatSignedMoney(s.pnlToman, "IRT")} />
                      <span className="muted block text-[length:var(--fs-xs)] font-normal money-nowrap">
                        <FormattedMoney value={formatSignedMoney(s.pnl, "USD")} />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : !D(pnl.totalToman).isZero() || pnl.bySymbol.length > 0 ? (
              <p className="card expense-empty">سود و زیان تحقق‌یافته مربوط به معاملات پرپ است؛ فروش دارایی اسپات ثبت نشده است.</p>
            ) : (
              <p className="card expense-empty">فروشی ثبت نشده است</p>
            )}
          </div>
        </Section>

        {/* Debt report — PAYABLES ONLY (receivables have their own section on
            «تعهدات مالی»; listing one here would report it as money owed). */}
        <Section title="بدهی و بازپرداخت" action={<SectionLink href="/debts" label="مدیریت بدهی‌ها" />}>
          {payableDebts.length > 0 ? (
            <ul className="card plan-list">
              {payableDebts.map((d) => (
                <li key={d.id} className="plan-row">
                  <div className="plan-row-head">
                    <span className="plan-row-title">
                      <b className="truncate">{d.title}</b>
                    </span>
                    <span
                      className="num plan-amount shrink-0 money-nowrap"
                      dir="rtl"
                      style={{ color: d.status === "settled" ? "var(--positive)" : "var(--negative)" }}
                    >
                      {d.outstandingToman != null
                        ? formatMoney(d.status === "settled" ? 0 : d.outstandingToman, "IRT")
                        : toIrt(d.status === "settled" ? 0 : d.outstandingBase) ?? formatMoney(d.status === "settled" ? 0 : d.outstandingBase)}
                    </span>
                  </div>
                  <Progress
                    value={d.totalCount ? (d.paidCount / d.totalCount) * 100 : 0}
                    color={d.status === "settled" ? "var(--positive)" : "var(--warning)"}
                    aria-label={`پیشرفت ${d.title}`}
                  />
                  <p className="plan-row-foot num" dir="rtl">
                    {faCount(d.paidCount)} / {faCount(d.totalCount)} قسط
                    {d.nextDue && <span dir="rtl"> · قسط بعدی {formatJalaliIso(d.nextDue.dueDate)}</span>}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card expense-empty">بدهی‌ای ثبت نشده است</p>
          )}
        </Section>
      </div>

      {/* Forward liquidity — projection figures are ALREADY Toman (see
          projectCashflow: "Projection unit = Toman"). Never pass them through
          toIrt/usd→irt: that multiplies by the live rate a second time. */}
      <Section title="نقدینگی پیش‌رو" hint="۱۲ ماه آینده · برنامه‌ها، اقساط و تعهدات">
        <div className="card overflow-x-auto">
          <table className="table rpt-forward">
            <thead>
              <tr>
                <th scope="col">ماه</th>
                <th scope="col" className="td-num">ورودی</th>
                <th scope="col" className="td-num">خروجی</th>
                <th scope="col" className="td-num hidden sm:table-cell">خالص</th>
              </tr>
            </thead>
            <tbody>
              {projection.points.map((p) => {
                const net = D(p.inflow).sub(p.outflow);
                return (
                  <tr key={p.month}>
                    <td>{jalaliMonthLabel(jalaliMonthKey(p.month))}</td>
                    <td className="td-num money-nowrap" dir="rtl" style={{ color: D(p.inflow).gt(0) ? "var(--positive)" : "var(--text-3)" }}>
                      {formatMoney(p.inflow, "IRT")}
                    </td>
                    <td className="td-num money-nowrap" dir="rtl" style={{ color: D(p.outflow).gt(0) ? "var(--negative)" : "var(--text-3)" }}>
                      {formatMoney(p.outflow, "IRT")}
                    </td>
                    <td className="td-num money-nowrap font-semibold hidden sm:table-cell" dir="rtl" style={{ color: net.isZero() ? "var(--text-3)" : net.isNegative() ? "var(--negative)" : "var(--positive)" }}>
                      {formatSignedMoney(net.toFixed(0), "IRT")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Recovery & exports */}
      <section className="card rpt-backup">
        <span className="min-w-0">
          <b className="block text-[length:var(--fs-sm)]">پشتیبان و درون‌ریزی</b>
          <span className="expense-sub block">یک نسخه از داده‌ها بگیرید، یا سوابق بیرونی را وارد کنید.</span>
        </span>
        <span className="flex shrink-0 gap-2">
          <a href="/api/backup" className="btn btn-soft !min-h-9 !px-3.5 !py-1.5 text-[length:var(--fs-xs)]">
            <Icon name="download" size={14} />
            دانلود پشتیبان
          </a>
          <Link href="/transactions/import" className="btn btn-ghost !min-h-9 !px-3.5 !py-1.5 text-[length:var(--fs-xs)]">
            <Icon name="import" size={14} />
            درون‌ریزی
          </Link>
        </span>
      </section>
    </div>
  );
}

/** «۱۲.۳ میلیون» — LTR-isolated digits + unit so negative sign always sits on the left. */
function renderCompactToman(v: Decimal) {
  const raw = Number(v.toFixed(0));
  const n = Math.abs(raw);
  const sign = raw < 0 ? "−" : "";
  const fmtNum = (x: number) => {
    const dp = x >= 100 || Number.isInteger(Number(x.toFixed(1))) ? 0 : 1;
    return `${sign}${formatNumber(String(Number(x.toFixed(dp))), { decimals: dp, isolate: false })}`;
  };
  let numStr = "";
  let unit = "";
  if (n >= 1e9) {
    numStr = fmtNum(n / 1e9);
    unit = "میلیارد";
  } else if (n >= 1e6) {
    numStr = fmtNum(n / 1e6);
    unit = "میلیون";
  } else if (n >= 1e3) {
    numStr = fmtNum(n / 1e3);
    unit = "هزار";
  } else {
    numStr = `${sign}${formatNumber(String(n), { decimals: 0, isolate: false })}`;
  }
  return (
    <span className="inline-flex items-baseline gap-1 money-nowrap" dir="rtl">
      <span className="num-mono ltr-isolate" dir="ltr">{numStr}</span>
      {unit && <span className="money-unit">{unit}</span>}
    </span>
  );
}
