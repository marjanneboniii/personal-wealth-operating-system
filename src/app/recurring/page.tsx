import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import { listRecurringPayments } from "@/features/recurring/service";
import { getCashflow } from "@/features/ledger/queries";
import { reportPeriodWindow } from "@/features/ledger/periodReport";
import { getSubscriptionPeriodReport, listIntermediaries, listSubscriptions } from "@/features/subscriptions/service";
import SubscriptionsManager from "@/components/subscriptions/SubscriptionsManager";
import SubscriptionReportSection from "@/components/subscriptions/SubscriptionReportSection";
import { db } from "@/db";
import { accounts, assets } from "@/db/schema";
import { and, asc, eq, isNull } from "drizzle-orm";
import { EmptyState, PageHeader, Progress, Section } from "@/components/ui/Card";
import MoneyHeader from "@/components/money/MoneyHeader";
import FormattedMoney from "@/components/ui/FormattedMoney";
import CommitmentMonths from "@/components/recurring/CommitmentMonths";
import Icon from "@/components/ui/Icon";
import DateTile from "@/components/ui/DateTile";
import { PREMIUM_FREQUENCY_LABEL } from "@/features/insurance/service";
import { D } from "@/domain/decimal";
import { faCount, formatMoney, formatPct, JALALI_MONTHS, todayIso, toJalali } from "@/lib/format";
import { monthToman } from "@/lib/cashflowToman";
import { getLatestUsdIrtRateForUser } from "@/lib/fx";

export const dynamic = "force-dynamic";

export const metadata = { title: "پرداخت‌های تکراری" };

function Row({
  icon,
  title,
  meta,
  metaTone,
  amount,
  unit,
  href,
  progress,
  due,
}: {
  icon: "receipt" | "shield" | "installments";
  title: string;
  meta: string;
  metaTone?: string;
  amount: string;
  unit: string;
  href?: string;
  /** Paid share of a loan, drawn as one block per installment. */
  progress?: { paid: number; total: number };
  /** Next due date: shown as a calendar leaf (red on جمعه / a holiday) in place of the icon. */
  due?: string | null;
}) {
  const body = (
    <>
      {due ? (
        <DateTile iso={due} size="sm" className="shrink-0" />
      ) : (
        <span className="flow-icon" aria-hidden="true">
          <Icon name={icon} size={15} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="acct-title truncate text-[length:var(--fs-sm)] font-semibold">{title}</p>
        <p className="muted truncate text-[length:var(--fs-xs)]" style={metaTone ? { color: metaTone } : undefined}>
          {meta}
        </p>
        {progress && progress.total > 1 && (
          <div className="mny-row-progress">
            <Progress
              value={(progress.paid / progress.total) * 100}
              segments={progress.total}
              color="var(--positive)"
              aria-label={`${faCount(progress.paid)} از ${faCount(progress.total)} قسط پرداخت شده`}
            />
            <span className="num">
              {faCount(progress.paid)} از {faCount(progress.total)}
            </span>
          </div>
        )}
      </div>
      <div className="acct-amount shrink-0 text-left">
        <p className="num money-nowrap text-[length:var(--fs-sm)] font-semibold" dir="rtl">
          {amount}
        </p>
        <p className="muted text-[length:var(--fs-xs)]">{unit}</p>
      </div>
    </>
  );
  return <li>{href ? <Link href={href} className="list-row mny-recur-row">{body}</Link> : <div className="list-row mny-recur-row">{body}</div>}</li>;
}

const monthOf = (iso: string) => {
  const j = toJalali(iso);
  return `${JALALI_MONTHS[j.m - 1]} ${j.y.toLocaleString("fa-IR", { useGrouping: false })}`;
};

export default async function RecurringPage() {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id;
  const today = todayIso();
  if (!userId) {
    return (
      <div className="space-y-5">
        <PageHeader title="پرداخت‌های تکراری" />
        <div className="card">
          <EmptyState icon="lock" title="وارد شوید" />
        </div>
      </div>
    );
  }
  const nowJ = toJalali(today);
  const monthWin = reportPeriodWindow({ y: nowJ.y, m: nowJ.m }, 1);
  const annualWin = reportPeriodWindow({ y: nowJ.y, m: nowJ.m }, 12);
  const [data, flow, fx, managedSubs, intermediaries, userAccounts, subMonthReport, subAnnualReport] = await Promise.all([
    listRecurringPayments(userId, today),
    getCashflow(3, userId),
    getLatestUsdIrtRateForUser(userId),
    listSubscriptions(userId, today).catch(() => []),
    listIntermediaries(userId).catch(() => []),
    db
      .select({ id: accounts.id, name: accounts.name, symbol: assets.symbol })
      .from(accounts)
      .leftJoin(assets, eq(assets.id, accounts.assetId))
      .where(and(eq(accounts.userId, userId), eq(accounts.type, "asset"), isNull(accounts.deletedAt)))
      .orderBy(asc(accounts.name))
      .catch(() => []),
    getSubscriptionPeriodReport(userId, monthWin.from, monthWin.to).catch(() => null),
    getSubscriptionPeriodReport(userId, annualWin.from, annualWin.to).catch(() => null),
  ]);
  const [thisMonth, nextMonth] = data.months;
  // Share of an average month's income that THIS month's payments already take.
  const incomes = flow.map((f) => monthToman(f, fx.rate)?.inflow).filter((v): v is string => !!v && D(v).gt(0));
  const avgIncome = incomes.length ? incomes.reduce((s, v) => s.add(v), D("0")).div(incomes.length) : null;
  const share = avgIncome && avgIncome.gt(0) ? D(thisMonth.totalToman).mul(100).div(avgIncome) : null;
  const delta = D(nextMonth.totalToman).sub(thisMonth.totalToman);
  const hasSubPayments = Boolean(subAnnualReport && subAnnualReport.paymentCount > 0);
  const empty = !data.detected.length && !data.premiums.length && !data.installments.length && !managedSubs.length && !hasSubPayments;
  const why = [
    data.endingThisMonth.length ? `${data.endingThisMonth.map((t) => `«${t}»`).join("، ")} این ماه تمام می‌شود` : null,
    data.startingNextMonth.length ? `${data.startingNextMonth.map((t) => `«${t}»`).join("، ")} در ${nextMonth.label} شروع می‌شود` : null,
  ].filter(Boolean);

  const countParts = [
    data.installments.length > 0 ? `${faCount(data.installments.length)} قسط` : null,
    data.premiums.length > 0 ? `${faCount(data.premiums.length)} بیمه` : null,
    data.detected.length > 0 ? `${faCount(data.detected.length)} اشتراک` : null,
  ].filter(Boolean);

  return (
    <div className="mny-page rec-page">
      <MoneyHeader title="پرداخت‌های تکراری" active="/recurring" />

      {empty ? (
        <div className="card">
          <EmptyState
            icon="receipt"
            title="پرداخت تکراری‌ای پیدا نشد"
            body="اقساط، حق بیمه‌ها و هزینه‌ای که در سه ماه جدا تکرار شده باشد، اینجا خودکار می‌آید."
          />
        </div>
      ) : (
        <>
          {/* Airy Light Kashi 2.0 Hairline Summary (zero dark tile) */}
          <section className="rec-summary-card" aria-label="خلاصه پرداخت‌های تکراری">
            <div className="rec-summary-top">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rec-summary-label">
                    مانده‌ی پرداخت‌های {thisMonth.label} {thisMonth.year.toLocaleString("fa-IR", { useGrouping: false })}
                  </span>
                  {share && (
                    <span className="rec-share-pill num" data-tone={share.gt(50) ? "warn" : "neutral"}>
                      {formatPct(share.toFixed(0), 0)} درآمد ماهانه
                    </span>
                  )}
                </div>
                <p className="rec-summary-value num" dir="rtl">
                  <FormattedMoney value={formatMoney(thisMonth.totalToman, "IRT")} />
                </p>
                {why.length > 0 && <p className="rec-summary-hint">{why.join(" · ")}</p>}
              </div>
              <span className="rec-summary-emblem" aria-hidden="true">
                <Icon name="receipt" size={18} />
              </span>
            </div>

            <dl className="rec-kpi-strip">
              <div className="rec-kpi-cell">
                <dt>{nextMonth.label} (ماه بعد)</dt>
                <dd className="flex flex-wrap items-center gap-1.5">
                  <b className="num money-nowrap" dir="rtl">
                    <FormattedMoney value={formatMoney(nextMonth.totalToman, "IRT")} />
                  </b>
                  {!delta.isZero() && (
                    <span className="rec-delta-pill num" data-tone={delta.isNegative() ? "pos" : "warn"} dir="rtl">
                      {delta.isNegative() ? "↓" : "↑"} {formatMoney(delta.abs().toFixed(0), "IRT")}
                    </span>
                  )}
                </dd>
              </div>

              <div className="rec-kpi-cell">
                <dt>۱۲ ماه آینده (طبق سررسیدها)</dt>
                <dd>
                  <b className="num money-nowrap" dir="rtl">
                    <FormattedMoney value={formatMoney(data.next12Toman, "IRT")} />
                  </b>
                </dd>
              </div>

              <div className="rec-kpi-cell">
                <dt>تعهدات فعال</dt>
                <dd className="text-[var(--text-2)] font-semibold">
                  {countParts.length > 0 ? countParts.join(" · ") : "بدون مورد"}
                </dd>
              </div>
            </dl>
          </section>

          <Section title="ماه‌های پیش رو (۱۲ ماه آینده)">
            <div className="rec-timeline-surface">
              <CommitmentMonths months={data.months} />
            </div>
          </Section>

          {data.installments.length > 0 && (
            <Section title="اقساط">
              <ul className="card list-card" role="list">
                {data.installments.map((i) => {
                  const ending = i.remainingCount === 1 || i.lastDueDate < nextMonth.start;
                  const meta = [
                    i.overdueCount > 0 ? `${faCount(i.overdueCount)} قسط عقب‌افتاده` : null,
                    i.intervalMonths && i.intervalMonths > 1 ? `هر ${faCount(i.intervalMonths)} ماه` : null,
                    ending ? "آخرین قسط" : `${faCount(i.remainingCount)} قسط مانده · تا ${monthOf(i.lastDueDate)}`,
                  ].filter(Boolean);
                  return (
                    <Row
                      key={i.debtId}
                      icon="installments"
                      title={i.title}
                      meta={meta.join(" · ")}
                      metaTone={i.overdueCount > 0 ? "var(--warning)" : ending ? "var(--positive)" : undefined}
                      amount={formatMoney(i.nextToman, "IRT")}
                      unit="قسط بعدی"
                      due={i.nextDueDate}
                      href="/debts/installments"
                      progress={{ paid: i.totalCount - i.remainingCount, total: i.totalCount }}
                    />
                  );
                })}
              </ul>
            </Section>
          )}
          {data.premiums.length > 0 && (
            <Section title="حق بیمه‌ها">
              <ul className="card list-card" role="list">
                {data.premiums.map((p) => (
                  <Row
                    key={p.id}
                    icon="shield"
                    title={p.title}
                    meta={[p.kind, p.endDate ? `تا ${monthOf(p.endDate)}` : null].filter(Boolean).join(" · ")}
                    due={p.nextDate}
                    amount={formatMoney(p.perPaymentToman, "IRT")}
                    unit={PREMIUM_FREQUENCY_LABEL[p.frequency]}
                    href={`/insurance#policy-${p.id}`}
                  />
                ))}
              </ul>
            </Section>
          )}
          <Section title="مدیریت اشتراک‌ها">
            <div className="space-y-4">
              <SubscriptionsManager
                initialSubscriptions={managedSubs}
                intermediaries={intermediaries}
                accounts={userAccounts}
                today={today}
              />
              {subAnnualReport && (
                <SubscriptionReportSection
                  report={subAnnualReport}
                  annualTotalToman={subAnnualReport.totalToman}
                  periodLabel="۱۲ ماه اخیر"
                  secondaryTotalToman={subMonthReport?.totalToman ?? "0"}
                  secondaryLabel={`جمع ${JALALI_MONTHS[nowJ.m - 1]}`}
                />
              )}
            </div>
          </Section>
          {data.detected.length > 0 && (
            <Section title="اشتراک‌ها و قبض‌ها">
              <ul className="card list-card" role="list">
                {data.detected.map((d) => (
                  <Row
                    key={d.key}
                    icon="receipt"
                    title={d.label}
                    meta={[d.category, `${faCount(d.months)} ماه اخیر`].filter(Boolean).join(" · ")}
                    amount={formatMoney(d.monthlyToman, "IRT")}
                    unit="ماهانه · تخمینی"
                    href={`/transactions?${new URLSearchParams({ q: d.label, range: "m6" }).toString()}`}
                  />
                ))}
              </ul>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
