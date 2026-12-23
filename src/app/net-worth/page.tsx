import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { seedIfEmpty } from "@/db/seed";
import {
  getFirstSnapshotAfter,
  getLiabilitiesTotal,
  getNetSavingsBetween,
  getSnapshotAsOf,
  getSnapshotSeries,
} from "@/features/ledger/queries";
import { getCurrentNetWorth } from "@/features/portfolio/service";
import { getAnalyticsSummary } from "@/features/analytics/service";
import { Alert, Delta, EmptyState, PageHeader, Section } from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import { resolveUsdRateForDate } from "@/features/rwa/vehicle/fx";
import NetWorthChart from "@/components/charts/NetWorthChart";
import RowAction from "@/components/RowAction";
import { D } from "@/domain/decimal";
import { faCount, formatJalaliIso, formatMoney, formatPct, formatPercent, formatSignedMoney, formatSignedMoneyFromUsd, jalaliToIso, todayIso, toIrtMoney, toJalali, trendColor, trendTone } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";

export const dynamic = "force-dynamic";

export const metadata = { title: "ارزش خالص" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const RANGES = [
  { key: "1M", label: "۱ ماه", months: 1 },
  { key: "3M", label: "۳ ماه", months: 3 },
  { key: "6M", label: "۶ ماه", months: 6 },
  { key: "YTD", label: "امسال" },
  { key: "1Y", label: "۱ سال", months: 12 },
  { key: "ALL", label: "همه" },
] as const;

const ASSET_CLASS_TOKENS: Record<string, string> = {
  نقد: "#0f8a7c",
  سرمایه‌گذاری: "#2563eb",
  رمزارز: "#d97706",
  "سایر دارایی‌ها": "#0891b2",
};

function fromDateFor(range: string, today: string): string {
  const r = RANGES.find((x) => x.key === range);
  if (!r) return today;
  if (r.key === "ALL") return "1970-01-01";
  // «امسال» is the Jalali year — from ۱ فروردین, not 1 January.
  if (r.key === "YTD") return jalaliToIso(toJalali(today).y, 1, 1);
  const d = new Date(today + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() - (r as { months?: number }).months!);
  return d.toISOString().slice(0, 10);
}

/** Group asset classes into the four human buckets. */
function bucketize(byClass: { className: string; color: string; value: string; share: string }[]) {
  const buckets = new Map<string, { value: number; members: { name: string; value: number }[] }>();
  const map: Record<string, string> = {
    "نقد و بانک": "نقد",
    استیبل‌کوین: "نقد",
    "صندوق سرمایه‌گذاری": "سرمایه‌گذاری",
    رمزارز: "رمزارز",
  };
  for (const c of byClass) {
    const b = map[c.className] ?? "سایر دارایی‌ها";
    const cur = buckets.get(b) ?? { value: 0, members: [] };
    cur.value += Number(c.value);
    cur.members.push({ name: c.className, value: Number(c.value) });
    buckets.set(b, cur);
  }
  const order = ["نقد", "سرمایه‌گذاری", "رمزارز", "سایر دارایی‌ها"];
  return order
    .filter((k) => buckets.has(k))
    .map((k) => ({
      name: k,
      color: ASSET_CLASS_TOKENS[k],
      value: buckets.get(k)!.value,
      members: buckets.get(k)!.members,
    }));
}

/**
 * ارزش خالص — one hero figure, then the three questions about it:
 * چرا تغییر کرد؟ · از چه تشکیل شده؟ · چقدر سالم است؟
 *
 * Presentation only: every figure comes from the same read model as before
 * (snapshots, portfolio valuation, analytics) and nothing here writes.
 */
export default async function NetWorthPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await ensureAuth();
  await seedIfEmpty();
  const userId = (user as { id?: string } | null)?.id;
  const sp = await searchParams;
  const range = RANGES.some((r) => r.key === sp.range) ? (sp.range as string) : "6M";
  const today = todayIso();
  const from = fromDateFor(range, today);

  const [nw, snaps, analytics, fx, snapAsOf, liabilitiesNow] = await Promise.all([
    getCurrentNetWorth(userId),
    // Snapshot history is tenant-scoped — never read another account's rows.
    getSnapshotSeries(420, userId),
    // Analytics is tenant-scoped: the authenticated user's id is passed
    // explicitly so growth/risk/timeline/capital-flows can never blend tenants.
    getAnalyticsSummary(userId),
    getLatestUsdIrtRate(),
    getSnapshotAsOf(from, userId),
    getLiabilitiesTotal(userId),
  ]);
  const toIrt = (usd: string | number) => toIrtMoney(usd, fx.rate);

  // A snapshot taken today is no baseline: a zero-day window explains nothing.
  const baselineRow = snapAsOf ?? (await getFirstSnapshotAfter(from, userId)) ?? null;
  const baseline = baselineRow && baselineRow.asOf < today ? baselineRow : null;
  // The headline counts only what has moved. This line also takes off what is
  // scheduled (and adds what is owed to the user). Debts with no due date stay
  // out of every net-worth figure — they are never a dated cash flow.
  const afterAllD = D(nw.netWorthToman).sub(nw.futureObligationsToman ?? "0").add(nw.totalReceivableToman ?? "0");
  const afterAll = fx.rate && afterAllD.cmp(nw.netWorthToman) !== 0 ? afterAllD.toFixed(0) : null;

  const nwNow = D(nw.netWorth);
  const deltaAbs = baseline ? nwNow.sub(baseline.netWorth) : D("0");
  const deltaPct = baseline && !D(baseline.netWorth).isZero() ? deltaAbs.div(baseline.netWorth).abs().mul(100).toFixed(2) : null;

  const series = [...snaps]
    .reverse()
    .filter((s) => (range === "ALL" ? true : s.asOf >= from))
    .map((s) => ({ date: s.asOf, value: Number(s.netWorth) }));
  if (baseline && !series.find((p) => p.date === baseline.asOf) && baseline.asOf >= from) {
    series.unshift({ date: baseline.asOf, value: Number(baseline.netWorth) });
    series.sort((a, b) => a.date.localeCompare(b.date));
  }
  series.push({ date: today, value: Number(nw.netWorth) });

  // The snapshot closes its day, so the window opens the day after it —
  // that day's income and spending are already inside the baseline figure.
  const windowStart = baseline ? new Date(Date.parse(baseline.asOf + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10) : today;
  const windowDays = baseline ? Math.round((Date.parse(today) - Date.parse(baseline.asOf)) / 86_400_000) : 0;
  const [rawSavings, baseRate] = baseline
    ? await Promise.all([
        getNetSavingsBetween(windowStart, today, userId),
        resolveUsdRateForDate(baseline.asOf, userId).catch(() => null),
      ])
    : ["0", null];
  const savings = D(rawSavings);
  // Repaying principal lowers cash and debt by the same amount: net worth does
  // not move. It is shown beside the change, never as a part of it.
  const debtPaid = baseline ? D(baseline.totalLiabilities).sub(liabilitiesNow) : D("0");
  const marketAndRevaluation = deltaAbs.sub(savings);

  // Nominal Toman change: today's Toman figure against the baseline valued at
  // the dollar rate OF ITS DAY. It carries inflation, so it is shown beside the
  // real (USD) change, never in place of it. Hidden without a historical rate.
  const nominalDelta =
    baseline && fx.rate && baseRate && !["current", "fallback"].includes(baseRate.source)
      ? D(nw.netWorthToman).sub(D(baseline.netWorth).mul(baseRate.rate)).toFixed(0)
      : null;
  const realDeltaToman = baseline && fx.rate ? D(deltaAbs).mul(fx.rate).toFixed(0) : null;
  const fxEffectToman =
    nominalDelta && realDeltaToman ? D(nominalDelta).sub(realDeltaToman).toFixed(0) : null;

  const buckets = bucketize(nw.byClass);
  const totalAssets = buckets.reduce((s, b) => s + b.value, 0) || 1;

  const { risk, growth, timeline } = analytics;
  const riskScoreMeta: Record<string, { label: string; tone: "up" | "info" | "warn" | "down" }> = {
    low: { label: "کم‌ریسک", tone: "up" },
    moderate: { label: "متعادل", tone: "info" },
    high: { label: "پرریسک", tone: "warn" },
    critical: { label: "بحرانی", tone: "down" },
  };
  const riskMeta = riskScoreMeta[risk.riskScore] ?? { label: "متعادل", tone: "info" as const };
  const attrRows = [
    {
      name: "پس‌انداز",
      desc: "درآمد نقدی منهای هزینه‌های عملیاتی (بدون بازپرداخت اصل بدهی و انتقال داخلی)",
      value: savings.toString(),
      icon: "wallet" as const,
    },
    {
      name: "بازده بازار و سایر",
      desc: "مانده‌ی تغییر خالص پس از کسر پس‌انداز (نوسان قیمت، تسعیر ارز، سود فروش و موجودی‌های اولیه)",
      value: marketAndRevaluation.toString(),
      icon: "networth" as const,
    },
  ];
  const maxMag = Math.max(...attrRows.map((r) => Math.abs(Number(r.value))), 1);

  return (
    <div className="nw-page space-y-5">
      <PageHeader
        title="ارزش خالص"
        action={<RowAction kind="snapshot" label="ثبت اسنپ‌شات امروز" />}
      />

      {/* ── Hero: the figure, its change, the range and the curve ── */}
      <section className="card expense-card ink-stage nw-hero">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="expense-sub">ارزش خالص فعلی</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
              <span className="money-hero text-[26px] font-bold leading-[1.15] tracking-tight money-nowrap sm:text-[30px]" dir="rtl">
                {fx.rate ? formatMoney(nw.netWorthToman, "IRT") : formatMoney(nw.netWorth)}
              </span>
              {baseline ? (
                <Delta value={deltaAbs.toString()} pct={deltaPct} />
              ) : (
                <span className="expense-sub">تاریخچه‌ای برای این بازه ساخته نشده است</span>
              )}
            </div>
            <p className="expense-sub mt-1.5 flex flex-wrap items-center gap-x-2">
              {fx.rate && (
                <span className="money-nowrap">
                  ≈ <span className="num">{formatMoney(nw.netWorth)}</span>
                  <span className="mx-1 opacity-50">·</span>
                </span>
              )}
              <span className="money-nowrap">
                دارایی {formatMoney(nw.totalAssets)} <span className="opacity-50">−</span> بدهی{" "}
                {formatMoney(D(nw.totalLiabilities).neg().toString())}
              </span>
            </p>
            {afterAll && (
              <p className="nw-after-all">
                <span>پس از همه‌ی تعهدات</span>
                <b className="num money-nowrap" dir="rtl">
                  {formatMoney(afterAll, "IRT")}
                </b>
              </p>
            )}
          </div>

          <div className="seg shrink-0 self-start" role="group" aria-label="بازه زمانی">
            {RANGES.map((r) => (
              <Link
                key={r.key}
                href={`/net-worth?range=${r.key}`}
                className={range === r.key ? "seg-on" : ""}
                aria-current={range === r.key ? "true" : undefined}
              >
                {r.label}
              </Link>
            ))}
          </div>
        </div>

        <p className="sr-only">
          {deltaPct
            ? `ارزش خالص در این بازه ${deltaPct} درصد ${deltaAbs.gte(0) ? "افزایش" : "کاهش"} یافته است.`
            : "تاریخچه کافی برای توصیف روند ارزش خالص وجود ندارد."}
        </p>

        <div className="nw-hero-divider" aria-hidden="true" />
        <NetWorthChart data={series} height={200} />
      </section>

      {/* ── Why it changed (Kashi 2.0 Capital Bridge & FX Equation) ── */}
      <Section
        id="wealth-growth"
        title="چرا ارزش خالص شما تغییر کرد؟"
        hint={baseline ? `از ${formatJalaliIso(baseline.asOf)} تا امروز · ${faCount(windowDays)} روز` : undefined}
      >
        {baseline ? (
          <div className="card attr-card nw-growth-card">
            <div className="nw-bridge-grid">
              <div className="nw-bridge-tile">
                <span className="nw-bridge-label">
                  <span>شروع بازه</span>
                  <span className="num">{formatJalaliIso(baseline.asOf)}</span>
                </span>
                <b className="nw-bridge-val num" dir="rtl">
                  {toIrt(baseline.netWorth) ?? formatMoney(baseline.netWorth)}
                </b>
                <span className="nw-bridge-sub num" dir="rtl">
                  {fx.rate ? `≈ ${formatMoney(baseline.netWorth)} · با نرخ امروز` : "ارزش پایه"}
                </span>
              </div>

              <div
                className="nw-bridge-tile"
                data-tone={deltaAbs.gt(0) ? "pos" : deltaAbs.lt(0) ? "neg" : undefined}
              >
                <span className="nw-bridge-label">
                  <span>تغییر واقعی بازه</span>
                  <span>{deltaAbs.gte(0) ? "رشد" : "افت"}</span>
                </span>
                <b
                  className="nw-bridge-val num"
                  dir="rtl"
                  style={{ color: trendColor(deltaAbs.toString()) }}
                >
                  {formatSignedMoneyFromUsd(deltaAbs.toString(), fx.rate)}
                </b>
                <span className="nw-bridge-sub num" dir="rtl">
                  {fx.rate ? `≈ ${formatSignedMoney(deltaAbs.toString(), "USD")}` : ""}
                  {deltaPct ? `${fx.rate ? " · " : ""}${deltaPct}٪` : ""}
                </span>
              </div>

              <div className="nw-bridge-tile" data-tone="end">
                <span className="nw-bridge-label">
                  <span>ارزش خالص امروز</span>
                  <span>نهایی</span>
                </span>
                <b className="nw-bridge-val num" dir="rtl">
                  {fx.rate ? formatMoney(nw.netWorthToman, "IRT") : formatMoney(nw.netWorth)}
                </b>
                <span className="nw-bridge-sub num" dir="rtl">
                  {fx.rate ? `≈ ${formatMoney(nw.netWorth)}` : "تراز فعلی"}
                </span>
              </div>
            </div>

            {nominalDelta && baseRate && realDeltaToman && fxEffectToman && fx.rate && (
              <div className="nw-fx-eq">
                <div className="nw-fx-eq-head">
                  <span>چرا تغییر اسمی تومانی با تغییر واقعی متفاوت است؟</span>
                  <span className="expense-sub flex flex-wrap items-center gap-x-1" dir="rtl">
                    <span>دلار</span>
                    <span className="num">{formatMoney(baseRate.rate, "IRT")}</span>
                    <span className="num">({formatJalaliIso(baseRate.effectiveDate)})</span>
                    <span>←</span>
                    <span className="num">{formatMoney(fx.rate, "IRT")}</span>
                    <span>امروز</span>
                  </span>
                </div>
                <div className="nw-fx-eq-pills">
                  <div className="nw-fx-pill">
                    <span>۱. رشد واقعی (با دلار امروز)</span>
                    <b className="num" dir="rtl" style={{ color: trendColor(realDeltaToman) }}>
                      {formatSignedMoney(realDeltaToman, "IRT")}
                    </b>
                  </div>
                  <div className="nw-fx-pill">
                    <span>۲. اثر رشد نرخ دلار روی سرمایه پایه</span>
                    <b className="num" dir="rtl" style={{ color: trendColor(fxEffectToman) }}>
                      {formatSignedMoney(fxEffectToman, "IRT")}
                    </b>
                  </div>
                  <div className="nw-fx-pill">
                    <span>مجموع = تغییر اسمی تومانی</span>
                    <b className="num" dir="rtl" style={{ color: trendColor(nominalDelta) }}>
                      {formatSignedMoney(nominalDelta, "IRT")}
                    </b>
                  </div>
                </div>
              </div>
            )}

            <ul className="nw-attr-list">
              {attrRows.map((r) => {
                const n = Number(r.value);
                const tone = n > 0 ? "var(--positive)" : n < 0 ? "var(--negative)" : "var(--text-3)";
                const width = `${Math.min(100, (Math.abs(n) / maxMag) * 100)}%`;
                return (
                  <li key={r.name} className="nw-attr-item" data-sign={n > 0 ? "pos" : n < 0 ? "neg" : "flat"}>
                    <div className="nw-attr-top">
                      <div className="nw-attr-id">
                        <span className="nw-attr-icon">
                          <Icon name={r.icon} size={16} />
                        </span>
                        <span className="min-w-0">
                          <b className="block text-[length:var(--fs-sm)]">{r.name}</b>
                          <span className="expense-sub block">{r.desc}</span>
                        </span>
                      </div>
                      <span className="shrink-0 text-left" dir="rtl">
                        <span className="num plan-amount block money-nowrap" style={{ color: tone }}>
                          {formatSignedMoneyFromUsd(r.value, fx.rate)}
                        </span>
                        {fx.rate && (
                          <span className="muted num block text-[length:var(--fs-xs)] money-nowrap">
                            ≈ {formatSignedMoney(r.value, "USD")}
                          </span>
                        )}
                      </span>
                    </div>
                    <span className="nw-attr-bar" aria-hidden="true">
                      <i style={{ width }} />
                    </span>
                  </li>
                );
              })}
            </ul>

            {!debtPaid.isZero() && (
              <p className="expense-note flex items-start gap-1.5">
                <Icon name="info" size={13} />
                <span>
                  {debtPaid.gt(0) ? "در این بازه " : "در این بازه بدهی تازه‌ای به اندازه‌ی "}
                  <b className="num money-nowrap" dir="rtl">
                    {(() => {
                      const irt = toIrt(debtPaid.abs().toString());
                      return irt ? formatMoney(irt, "IRT") : formatMoney(debtPaid.abs().toString());
                    })()}
                  </b>
                  {debtPaid.gt(0)
                    ? " از اصل بدهی پرداخت شد. این ارزش خالص را تغییر نمی‌دهد؛ نقد و بدهی هر دو به یک اندازه کم شدند."
                    : " گرفته شد. این ارزش خالص را تغییر نمی‌دهد؛ نقد و بدهی هر دو به یک اندازه زیاد شدند."}
                </span>
              </p>
            )}
          </div>
        ) : (
          <div className="card">
            <EmptyState
              icon="snapshot"
              title="هنوز چیزی برای مقایسه نیست"
              body="تحلیل تغییر به یک اسنپ‌شات از روزهای قبل نیاز دارد. اسنپ‌شات امروز را ثبت کنید؛ از فردا علت تغییر ثروت اینجا دیده می‌شود."
              action={<RowAction kind="snapshot" label="ثبت اولین اسنپ‌شات" primary />}
            />
          </div>
        )}
      </Section>

      {/* ── What it is made of ── */}
      <Section id="wealth-composition" title="ثروت شما از چه تشکیل شده است؟">
        {buckets.length === 0 ? (
          <div className="card">
            <EmptyState icon="portfolio" title="دارایی‌ای ثبت نشده است" body="با افزودن دارایی، ترکیب ثروت شما اینجا نمایش داده می‌شود." />
          </div>
        ) : (
          <div className="card expense-card nw-comp-card">
            <div className="comp-bar nw-comp-ribbon" role="img" aria-label="ترکیب ثروت">
              {buckets.map((b) => (
                <span key={b.name} style={{ width: `${(b.value / totalAssets) * 100}%`, background: b.color }} />
              ))}
            </div>
            <ul className="nw-comp-list">
              {buckets.map((b) => (
                <li key={b.name} className="nw-comp-row">
                  <span className="flex min-w-0 items-center gap-2.5 text-[length:var(--fs-sm)]">
                    <i className="nw-comp-dot" style={{ background: b.color }} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{b.name}</span>
                      <span className="expense-sub block truncate">{b.members.map((m) => m.name).join("، ")}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2.5">
                    <span className="flex flex-col items-end">
                      <span className="num text-[length:var(--fs-sm)] font-bold money-nowrap" dir="rtl">
                        {toIrt(b.value) ?? formatMoney(b.value)}
                      </span>
                      {fx.rate && (
                        <span className="muted num text-[length:var(--fs-xs)]" dir="rtl">
                          ≈ {formatMoney(b.value)}
                        </span>
                      )}
                    </span>
                    <span
                      className="num nw-share-pill"
                      dir="rtl"
                      style={{ ["--share-color" as string]: b.color }}
                    >
                      {formatPct((b.value / totalAssets) * 100, 1)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      {/* ── How healthy it is (Kashi 2.0 Health Grid) ── */}
      <Section
        id="wealth-performance"
        title="شاخص‌های سلامت ثروت"
        hint={
          growth.calculationStatus !== "missing_data"
            ? `کل تاریخچه دارایی‌ها از ${formatJalaliIso(growth.periodStart)} تا امروز (مستقل از بازه انتخاب‌شده)`
            : undefined
        }
      >
        {growth.calculationStatus === "missing_data" && growth.missingDataWarning ? (
          <Alert tone="warn" title="داده تاریخی محدود است">
            {growth.missingDataWarning}
          </Alert>
        ) : (
          <div className="nw-health-grid">
            <article className="nw-health-tile" data-tone={trendTone(growth.adjustedWealthReturnPercentage)}>
              <div className="nw-health-top">
                <span className="nw-health-icon">
                  <Icon name={Number(growth.adjustedWealthReturnPercentage) >= 0 ? "trend-up" : "trend-down"} size={16} />
                </span>
                <span className="nw-health-pill">کل تاریخچه دارایی</span>
              </div>
              <div className="min-w-0">
                <p className="expense-sub">بازده تعدیل‌شده</p>
                <b className="nw-health-val" dir="rtl">
                  {formatPercent(growth.adjustedWealthReturnPercentage)}
                </b>
              </div>
              <p className="nw-health-sub">
                بازده خالص سبد دارایی‌ها پس از حذف اثر واریز و برداشت‌های بیرونی؛ محاسبه‌شده از {formatJalaliIso(growth.periodStart)}.
              </p>
            </article>

            <article className="nw-health-tile" data-tone={trendTone(growth.netInvestmentReturn)}>
              <div className="nw-health-top">
                <span className="nw-health-icon">
                  <Icon name="networth" size={16} />
                </span>
                <span className="nw-health-pill">بدون واریز و برداشت</span>
              </div>
              <div className="min-w-0">
                <p className="expense-sub">بازده سرمایه‌گذاری خالص</p>
                <b className="nw-health-val" dir="rtl">
                  {toIrt(growth.netInvestmentReturn) ?? formatMoney(growth.netInvestmentReturn)}
                </b>
                {fx.rate && (
                  <span className="muted num block text-[length:var(--fs-xs)]" dir="rtl">
                    ≈ {formatMoney(growth.netInvestmentReturn)}
                  </span>
                )}
              </div>
              <p className="nw-health-sub">
                سود یا زیان دلاری دارایی‌های ناخالص (بدون کسر بدهی‌های دفترکل) منهای خالص جریان ورود و خروج سرمایه.
              </p>
            </article>

            <article
              className="nw-health-tile"
              data-tone={Number(risk.maxDrawdownPercentage) > 15 ? "down" : "info"}
            >
              <div className="nw-health-top">
                <span className="nw-health-icon">
                  <Icon name="shield" size={16} />
                </span>
                <span className="nw-health-pill num">{faCount(timeline.length)} اسنپ‌شات</span>
              </div>
              <div className="min-w-0">
                <p className="expense-sub">بیشترین افت از سقف</p>
                <b className="nw-health-val" dir="rtl">
                  {formatPercent(D(risk.maxDrawdownPercentage).abs().neg().toString())}
                </b>
              </div>
              <p className="nw-health-sub">
                بزرگ‌ترین کاهش ثبت‌شده‌ی ارزش کل دارایی‌ها نسبت به سقف قبلی در طول تاریخچه اسنپ‌شات‌ها.
              </p>
            </article>

            <article className="nw-health-tile" data-tone={riskMeta.tone}>
              <div className="nw-health-top">
                <span className="nw-health-icon">
                  <Icon name="crypto" size={16} />
                </span>
                <span className="nw-health-pill">ریسک {riskMeta.label}</span>
              </div>
              <div className="min-w-0">
                <p className="expense-sub">ریسک رمزارز</p>
                <b className="nw-health-val" dir="rtl">
                  {formatPct(risk.cryptoExposurePercentage, 2)}
                </b>
              </div>
              <p className="nw-health-sub">
                بزرگ‌ترین دارایی: <b className="text-[var(--text)]">{risk.largestAssetSymbol}</b> ({" "}
                <span className="num">{formatPct(risk.largestAssetPercentage, 1)}</span> از کل سبد دارایی)
              </p>
            </article>
          </div>
        )}
        {risk.concentrationWarning && (
          <div className="mt-3">
            <Alert tone={risk.riskScore === "critical" ? "neg" : "warn"} title="هشدار تمرکز">
              {risk.concentrationWarning}
            </Alert>
          </div>
        )}
      </Section>
    </div>
  );
}
