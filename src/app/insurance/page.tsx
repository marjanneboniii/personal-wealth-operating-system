import type { CSSProperties } from "react";
import Link from "next/link";
import { ensureAuth } from "@/lib/authGuard";
import {
  coverageGaps,
  gapHref,
  INSURANCE_KIND_META,
  listLinkableDebts,
  listPolicies,
  listPremiumAccounts,
  PREMIUM_FREQUENCY_LABEL,
  RENEWAL_HORIZON_DAYS,
  type PolicyRow,
} from "@/features/insurance/service";
import { listRealEstateAssets } from "@/features/rwa/realEstate/service";
import { listUserVehicles } from "@/features/rwa/vehicle/service";
import { EmptyState, PageHeader } from "@/components/ui/Card";
import DisclosurePanel from "@/components/ui/DisclosurePanel";
import Icon from "@/components/ui/Icon";
import { DEBT_TABS } from "@/components/ui/ModuleTabs";
import ModuleHeader from "@/components/money/ModuleHeader";
import PolicyForm from "@/components/insurance/PolicyForm";
import PolicyRowActions from "@/components/insurance/PolicyRowActions";
import { POLICY_KIND_VISUAL } from "@/components/insurance/kindVisual";
import type { PickerAccount } from "@/components/ui/AccountPicker";
import { getInsuranceLogo } from "@/features/branding/persianIcons";
import { getAccountBalances } from "@/features/ledger/queries";
import { D, Decimal } from "@/domain/decimal";
import { faCount, formatDaysUntil, formatJalaliIso, formatMoney, todayIso } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "بیمه‌نامه‌ها" };

/** Kashi 2.0 semantic hues per policy kind (zero purple, dark & light parity). */
const KIND_HEX: Record<string, string> = {
  third_party: "#1e5fa8",
  car_body: "#0e7490",
  fire: "#c94a59",
  health: "#12917f",
  life: "#0f8a7c",
  travel: "#b87a1a",
  liability: "#c2691b",
  other: "#3b6978",
};

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function PolicyGrid({
  rows,
  today,
  bankAccounts,
  balances,
}: {
  rows: PolicyRow[];
  today: string;
  bankAccounts: PickerAccount[];
  balances: Record<string, string>;
}) {
  return (
    <ul className="ins-policy-grid" role="list">
      {rows.map((p) => {
        const active = p.status === "active";
        const toEnd = p.endDate ? daysBetween(today, p.endDate) : null;
        const expired = active && toEnd != null && toEnd < 0;
        const renewSoon = active && toEnd != null && toEnd <= RENEWAL_HORIZON_DAYS;
        const onDebt = !!p.debtId;
        const brandHex = KIND_HEX[p.kind] ?? KIND_HEX.other;
        const kindVisual = POLICY_KIND_VISUAL[p.kind] ?? POLICY_KIND_VISUAL.other;
        const kindLabel = INSURANCE_KIND_META[p.kind]?.label ?? "بیمه‌نامه";

        // Match official Iranian insurer logo across BOTH `p.insurer` and `p.title`
        // (e.g. «بیمه شخص ثالث تعاون» resolves to `/ir-icons/insurance/taavon.svg` even if `insurer` was omitted).
        const insurerLogoSrc = getInsuranceLogo(p.insurer) ?? getInsuranceLogo(p.title);

        const debtPaidCount = p.debtPaidCount ?? 0;
        const debtTotalCount = p.debtTotalCount ?? 0;
        const debtPct = onDebt && debtTotalCount > 0 ? Math.round((debtPaidCount * 100) / debtTotalCount) : null;
        const debtRemainingNum = p.debtRemainingToman ? Number(D(p.debtRemainingToman).toFixed(0)) : 0;

        const statusBadge = !active
          ? { label: p.status === "renewed" ? "تمدیدشده" : "لغوشده", tone: "neutral" as const }
          : expired
            ? { label: "منقضی‌شده", tone: "neg" as const }
            : renewSoon
              ? { label: "نزدیک تمدید", tone: "warn" as const }
              : { label: "فعال و معتبر", tone: "pos" as const };

        return (
          <li
            key={p.id}
            id={`policy-${p.id}`}
            className="ins-card"
            data-inactive={!active || undefined}
            style={{ ["--ins-tone" as string]: brandHex } as CSSProperties}
          >
            {/* Header: Official Insurer Logo / Kind Emblem + Full Title + Status Pill */}
            <header className="ins-card-head">
              {insurerLogoSrc ? (
                <span className="ins-logo-plate" aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={insurerLogoSrc} alt={p.insurer || p.title} width={32} height={32} />
                </span>
              ) : (
                <span className="ins-kind-plate" aria-hidden="true">
                  <Icon name={kindVisual.icon} size={20} />
                </span>
              )}

              <div className="ins-card-id">
                <h3 className="ins-card-title">{p.title}</h3>
                <div className="ins-card-sub">
                  <span className="ins-kind-chip">{kindLabel}</span>
                  {p.insurer && <span className="ins-insurer-name">{p.insurer}</span>}
                </div>
              </div>

              <span className="ins-status-pill" data-tone={statusBadge.tone}>
                {statusBadge.label}
              </span>
            </header>

            {/* Structured Metrics Grid — full readable Jalali dates & Toman figures, zero truncation */}
            <dl className="ins-metrics">
              <div className="ins-metric-tile">
                <dt>{onDebt ? "حق بیمه کل" : `حق بیمه (${PREMIUM_FREQUENCY_LABEL[p.premiumFrequency]})`}</dt>
                <dd className="num" dir="rtl">
                  {formatMoney(D(p.premiumToman).toFixed(0), "IRT")}
                </dd>
              </div>

              <div
                className="ins-metric-tile"
                data-tone={expired ? "neg" : renewSoon ? "warn" : undefined}
              >
                <dt>{p.endDate ? "اعتبار تا" : p.nextPremiumDate ? "حق بیمه بعدی" : "وضعیت دوره"}</dt>
                <dd className="num" dir="rtl">
                  {p.endDate ? (
                    <>
                      <span>{formatJalaliIso(p.endDate)}</span>
                      {active && toEnd != null && (
                        <small className="ins-metric-sub">{formatDaysUntil(toEnd)}</small>
                      )}
                    </>
                  ) : p.nextPremiumDate ? (
                    formatJalaliIso(p.nextPremiumDate)
                  ) : (
                    "بدون تاریخ پایان"
                  )}
                </dd>
              </div>

              {onDebt ? (
                <div className="ins-metric-tile ins-metric-wide" data-tone={debtRemainingNum > 0 ? "warn" : "pos"}>
                  <dt>وضعیت اقساط</dt>
                  <dd className="num" dir="rtl">
                    {debtRemainingNum > 0
                      ? `مانده ${formatMoney(String(debtRemainingNum), "IRT")}`
                      : "اقساط تسویه شده"}
                  </dd>
                </div>
              ) : p.savingsBalanceToman != null ? (
                <div className="ins-metric-tile ins-metric-wide" data-tone="pos">
                  <dt>اندوخته بیمه‌نامه</dt>
                  <dd className="num" dir="rtl">
                    {formatMoney(D(p.savingsBalanceToman).toFixed(0), "IRT")}
                  </dd>
                </div>
              ) : active && p.nextPremiumDate && p.endDate ? (
                <div className="ins-metric-tile ins-metric-wide">
                  <dt>سررسید قسط / حق بیمه بعدی</dt>
                  <dd className="num" dir="rtl">
                    {formatJalaliIso(p.nextPremiumDate)}
                  </dd>
                </div>
              ) : null}
            </dl>

            {/* Full-Width Installment Progress Bar */}
            {debtPct != null && active && (
              <div className="ins-progress-box">
                <div className="ins-progress-head">
                  <span>
                    اقساطی · {faCount(debtPaidCount)} از {faCount(debtTotalCount)} قسط پرداخت شده
                  </span>
                  <b className="num">{debtPct.toLocaleString("fa-IR")}٪</b>
                </div>
                <span className="ins-progress-track" aria-hidden="true">
                  <span className="ins-progress-fill" style={{ width: `${Math.min(100, Math.max(0, debtPct))}%` }} />
                </span>
              </div>
            )}

            {/* Clean Action Bar */}
            <footer className="ins-card-foot">
              <PolicyRowActions
                id={p.id}
                active={active}
                payHref={p.nextPlanId ? `/new?type=${p.savingsAccountId ? "transfer" : "expense"}&planId=${p.nextPlanId}` : null}
                debtHref={onDebt ? "/debts/installments" : null}
                endDate={p.endDate}
                premiumToman={D(p.premiumToman).toFixed(0)}
                coverageToman={p.coverageToman ? D(p.coverageToman).toFixed(0) : null}
                today={today}
                renewSoon={renewSoon}
                bankAccounts={bankAccounts}
                balances={balances}
                needsAccount={!p.payAccountId}
              />
            </footer>
          </li>
        );
      })}
    </ul>
  );
}

export default async function InsurancePage({ searchParams }: { searchParams: Promise<{ kind?: string; vehicle?: string; property?: string }> }) {
  const user = await ensureAuth();
  const userId = (user as { id?: string } | null)?.id;
  const today = todayIso();
  const params = await searchParams;

  if (!userId) {
    return (
      <div className="space-y-5">
        <PageHeader title="بیمه‌نامه‌ها" />
        <div className="card">
          <EmptyState icon="lock" title="برای بیمه‌نامه‌ها وارد شوید" />
        </div>
      </div>
    );
  }

  const [rows, gaps, accountRows, linkableDebts, vehicles, properties, balanceRows] = await Promise.all([
    listPolicies(userId),
    coverageGaps(userId, today),
    // Premiums and down payments leave from a Toman BANK account only — no Tether, fund, exchange or cash box.
    listPremiumAccounts(userId),
    listLinkableDebts(userId).catch(() => []),
    listUserVehicles(userId).catch(() => []),
    listRealEstateAssets(userId).catch(() => []),
    getAccountBalances(userId).catch(() => []),
  ]);

  const active = rows.filter((r) => r.status === "active");
  const past = rows.filter((r) => r.status !== "active");
  const yearly = Decimal.sum(active.map((r) => r.annualPremiumToman));
  const nextPremium = active.map((r) => r.nextPremiumDate).filter((d): d is string => !!d).sort()[0] ?? null;
  const expiring = active.filter((r) => r.endDate && daysBetween(today, r.endDate) <= RENEWAL_HORIZON_DAYS);
  // A «ثبت» link from a coverage gap arrives with the kind preselected: open the form for it.
  const opened = !!(params.kind || params.vehicle || params.property);
  const bankAccounts: PickerAccount[] = accountRows;
  const balances = Object.fromEntries(balanceRows.map((b) => [b.accountId, b.quantity]));

  return (
    <div className="mny-page ins-page">
      <ModuleHeader
        title="بیمه‌نامه‌ها"
        tabs={DEBT_TABS}
        active="/insurance"
        label="بخش‌های تعهدات مالی"
        actions={
          <Link href="#new-policy" className="btn btn-primary">
            <Icon name="plus" size={16} />
            ثبت بیمه‌نامه
          </Link>
        }
      />

      {/* Kashi 2.0 Dark Emerald-Teal Ink Hero */}
      <section className="ins-hero" aria-label="خلاصهٔ بیمه‌نامه‌ها">
        <div className="ins-hero-top">
          <div className="ins-hero-copy">
            <span className="ins-hero-eyebrow">
              <span className="ins-hero-dot" aria-hidden="true" />
              پوشش بیمه‌ای دارایی‌ها و تعهدات
            </span>
            <h2 className="ins-hero-title">
              {active.length > 0
                ? `${faCount(active.length)} بیمه‌نامه فعال تحت پایش سررسید و تمدید`
                : "مدیریت یکپارچه بیمه‌نامه‌های خودرو، ملک و درمان"}
            </h2>
          </div>
          <Link href="#new-policy" className="ins-hero-cta">
            <Icon name="plus" size={16} strokeWidth={2.4} />
            ثبت بیمه‌نامه جدید
          </Link>
        </div>

        <dl className="ins-hero-kpis">
          <div className="ins-hero-kpi" data-tone="mint">
            <dt>حق بیمه سالانه</dt>
            <dd className="num" dir="rtl">
              {active.length > 0 ? formatMoney(yearly.toFixed(0), "IRT") : "۰ تومان"}
            </dd>
          </div>
          <div className="ins-hero-kpi" data-tone="teal">
            <dt>بیمه‌نامه‌های فعال</dt>
            <dd className="num">{faCount(active.length)} مورد</dd>
          </div>
          <div className="ins-hero-kpi" data-tone="sky">
            <dt>حق بیمه بعدی</dt>
            <dd className="num">
              {nextPremium ? (
                <>
                  {formatJalaliIso(nextPremium)}
                  <small className="ins-hero-kpi-sub">{formatDaysUntil(daysBetween(today, nextPremium))}</small>
                </>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div className="ins-hero-kpi" data-tone={expiring.length > 0 ? "rose" : "amber"}>
            <dt>تمدید تا {faCount(RENEWAL_HORIZON_DAYS)} روز</dt>
            <dd className="num">
              {expiring.length > 0 ? `${faCount(expiring.length)} مورد` : "همه معتبر"}
            </dd>
          </div>
        </dl>
      </section>

      {/* Coverage Gaps (بدون بیمه) */}
      {gaps.length > 0 && (
        <section className="ins-section" aria-label="دارایی‌های بدون بیمه">
          <div className="ins-section-head">
            <h2 className="ins-section-title">
              <Icon name="alert" size={16} />
              بدون بیمه
            </h2>
            <span className="ins-section-count num">{faCount(gaps.length)} مورد</span>
          </div>
          <ul className="ins-gap-grid" role="list">
            {gaps.map((g) => {
              const critical = g.kind === "vehicle_no_third_party";
              const vehicle = !!g.vehicleId;
              return (
                <li
                  key={`${g.kind}-${g.vehicleId ?? g.propertyId}`}
                  className="ins-gap-card"
                  data-tone={critical ? "neg" : "warn"}
                >
                  <span className="ins-gap-icon" aria-hidden="true">
                    <Icon name={vehicle ? "car" : "home"} size={20} />
                  </span>
                  <div className="ins-gap-body">
                    <div className="ins-gap-top">
                      <b className="ins-gap-subject">{g.subject}</b>
                      <span className={critical ? "badge badge-neg" : "badge badge-warn"}>
                        {critical ? "اجباری" : "توصیه‌شده"}
                      </span>
                    </div>
                    <p className="ins-gap-title">{g.title}</p>
                    {g.detail && <p className="ins-gap-detail">{g.detail}</p>}
                  </div>
                  <Link
                    href={gapHref(g)}
                    className="ins-gap-cta"
                    aria-label={`ثبت بیمه‌نامه برای ${g.subject}`}
                  >
                    <Icon name="plus" size={15} strokeWidth={2.4} />
                    ثبت بیمه
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <DisclosurePanel anchor="new-policy" label="ثبت بیمه‌نامه" defaultOpen={opened} sheet toggle={false}>
        <PolicyForm
          key={`${params.kind ?? ""}-${params.vehicle ?? ""}-${params.property ?? ""}`}
          accounts={bankAccounts}
          balances={balances}
          debts={linkableDebts}
          vehicles={vehicles.filter((v) => v.status !== "sold").map((v) => ({ id: v.id, label: `${v.brand} ${v.model} ${v.year}` }))}
          properties={properties.map((p) => ({ id: p.id, label: [p.label, p.neighborhoodNameFa ?? p.area, p.cityNameFa].filter(Boolean).join(" · ") || "ملک" }))}
          today={today}
          initial={{ kind: params.kind, vehicleId: params.vehicle, propertyId: params.property }}
        />
      </DisclosurePanel>

      {/* Active Policies */}
      <section className="ins-section" aria-label="بیمه‌نامه‌های فعال">
        <div className="ins-section-head">
          <h2 className="ins-section-title">
            <Icon name="shield" size={16} />
            بیمه‌نامه‌های فعال
          </h2>
          {active.length > 0 && <span className="ins-section-count num">{faCount(active.length)} مورد</span>}
        </div>
        {active.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="shield"
              title="بیمه‌نامه‌ی فعالی ثبت نشده"
              body="بیمه‌نامه را ثبت کنید تا حق بیمه و تمدیدش یادآوری شود."
              action={
                <Link href="#new-policy" className="btn btn-soft">
                  ثبت بیمه‌نامه
                </Link>
              }
            />
          </div>
        ) : (
          <PolicyGrid rows={active} today={today} bankAccounts={bankAccounts} balances={balances} />
        )}
      </section>

      {/* Past / Renewed / Cancelled Policies */}
      {past.length > 0 && (
        <section className="ins-section" aria-label="دوره‌های گذشته">
          <div className="ins-section-head">
            <h2 className="ins-section-title">
              <Icon name="clock" size={16} />
              دوره‌های گذشته
            </h2>
            <span className="ins-section-count num">{faCount(past.length)} مورد</span>
          </div>
          <PolicyGrid rows={past} today={today} bankAccounts={bankAccounts} balances={balances} />
        </section>
      )}

      <div className="ins-info-banner">
        <Icon name="info" size={15} />
        <span>
          ثبت بیمه‌نامه سندی نمی‌سازد؛ هر پرداخت در سررسیدش یادآوری و با یک ضربه ثبت می‌شود.
        </span>
      </div>
    </div>
  );
}
