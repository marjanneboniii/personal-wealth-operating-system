import type { CSSProperties } from "react";
import type { SubscriptionPeriodReport } from "@/features/subscriptions/service";
import { IntermediaryLogo, SubscriptionServiceLogo } from "./SubscriptionLogos";
import ReceiptAccountLogo from "@/components/transactions/ReceiptAccountLogo";
import FormattedMoney from "@/components/ui/FormattedMoney";
import Icon from "@/components/ui/Icon";
import { D } from "@/domain/decimal";
import { faCount, formatMoney, formatPct } from "@/lib/format";

const SERVICE_PALETTE = ["#6366f1", "#0ea5e9", "#0f8a7c", "#f59e0b", "#ec4899", "#8b5cf6"];
const METHOD_PALETTE = ["#0ea5e9", "#0f8a7c", "#6366f1", "#f59e0b", "#ec4899"];

export default function SubscriptionReportSection({
  report,
  annualTotalToman,
  periodLabel,
  secondaryTotalToman,
  secondaryLabel,
}: {
  report: SubscriptionPeriodReport;
  annualTotalToman: string;
  periodLabel: string;
  /** Optional override for the first KPI card when `report` already aggregates 12 months. */
  secondaryTotalToman?: string;
  secondaryLabel?: string;
}) {
  if (report.paymentCount === 0 && D(annualTotalToman).lte(0)) return null;

  const totalDec = D(report.totalToman);
  const firstKpiLabel = secondaryLabel ?? `جمع ${periodLabel}`;
  const firstKpiValue = secondaryTotalToman ?? report.totalToman;
  const secondKpiLabel = "جمع ۱۲ ماه اخیر";
  const secondKpiValue = annualTotalToman;

  return (
    <section className="sub-rep-card" aria-label="گزارش هزینه‌های اشتراک و خدمات دیجیتال">
      <div className="sub-rep-accent-bar" aria-hidden="true" />

      <header className="sub-rep-head">
        <div className="sub-rep-title-wrap">
          <span className="sub-rep-emblem" aria-hidden="true">
            <Icon name="sparkle" size={18} />
          </span>
          <div className="sub-rep-title-copy">
            <h2>اشتراک‌ها و خدمات دیجیتال</h2>
            <p>تفکیک پرداخت‌های ثبت‌شده بر اساس سرویس و روش پرداخت</p>
          </div>
        </div>
        {report.paymentCount > 0 && (
          <span className="sub-rep-count num">
            {faCount(report.paymentCount)} پرداخت
          </span>
        )}
      </header>

      <div className="sub-rep-kpis">
        <div className="sub-rep-kpi" data-tone="indigo">
          <span className="sub-rep-kpi-label">
            <i aria-hidden="true" />
            {firstKpiLabel}
          </span>
          <b className="sub-rep-kpi-val num money-nowrap" dir="rtl">
            <FormattedMoney value={formatMoney(firstKpiValue, "IRT")} />
          </b>
        </div>
        <div className="sub-rep-kpi" data-tone="teal">
          <span className="sub-rep-kpi-label">
            <i aria-hidden="true" />
            {secondKpiLabel}
          </span>
          <b className="sub-rep-kpi-val num money-nowrap" dir="rtl">
            <FormattedMoney value={formatMoney(secondKpiValue, "IRT")} />
          </b>
        </div>
      </div>

      {(report.byService.length > 0 || report.byMethod.length > 0) && (
        <div className="sub-rep-grid">
          {report.byService.length > 0 && (
            <div className="sub-rep-panel" data-tone="service">
              <div className="sub-rep-panel-head">
                <h3>
                  <span className="sub-rep-panel-dot" aria-hidden="true" />
                  به تفکیک سرویس
                </h3>
                <span className="sub-rep-panel-badge num">
                  {faCount(report.byService.length)} سرویس
                </span>
              </div>
              <ul className="sub-rep-list" role="list">
                {report.byService.map((svc, idx) => {
                  const color = SERVICE_PALETTE[idx % SERVICE_PALETTE.length];
                  const share = totalDec.gt(0)
                    ? Math.min(100, Math.max(0, Number(D(svc.totalToman).div(totalDec).mul(100).toFixed(0))))
                    : 0;
                  return (
                    <li
                      key={svc.key}
                      className="sub-rep-item"
                      style={{ "--sub-accent": color } as CSSProperties}
                    >
                      <div className="sub-rep-item-top">
                        <span className="sub-rep-item-id">
                          <span className="sub-rep-logo-ring">
                            <SubscriptionServiceLogo slug={svc.slug} name={svc.name} size={26} />
                          </span>
                          <span className="sub-rep-item-copy">
                            <b>{svc.name}</b>
                            <small className="num">
                              {faCount(svc.count)} پرداخت
                              {totalDec.gt(0) && <> · {formatPct(share, 0)}</>}
                            </small>
                          </span>
                        </span>
                        <strong className="sub-rep-item-amt num money-nowrap" dir="rtl">
                          <FormattedMoney value={formatMoney(svc.totalToman, "IRT")} />
                        </strong>
                      </div>
                      <div className="sub-rep-bar" aria-hidden="true">
                        <i style={{ width: `${Math.max(4, share)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {report.byMethod.length > 0 && (
            <div className="sub-rep-panel" data-tone="method">
              <div className="sub-rep-panel-head">
                <h3>
                  <span className="sub-rep-panel-dot" aria-hidden="true" />
                  به تفکیک روش پرداخت
                </h3>
                <span className="sub-rep-panel-badge num">
                  {faCount(report.byMethod.length)} روش
                </span>
              </div>
              <ul className="sub-rep-list" role="list">
                {report.byMethod.map((m, idx) => {
                  const color = METHOD_PALETTE[idx % METHOD_PALETTE.length];
                  const share = totalDec.gt(0)
                    ? Math.min(100, Math.max(0, Number(D(m.totalToman).div(totalDec).mul(100).toFixed(0))))
                    : 0;
                  return (
                    <li
                      key={m.key}
                      className="sub-rep-item"
                      style={{ "--sub-accent": color } as CSSProperties}
                    >
                      <div className="sub-rep-item-top">
                        <span className="sub-rep-item-id">
                          <span className="sub-rep-logo-ring">
                            {m.kind === "intermediary" ? (
                              <IntermediaryLogo slug={m.slug} name={m.label} logoUrl={m.logoUrl} size={26} />
                            ) : (
                              <ReceiptAccountLogo accountName={m.label} size={26} />
                            )}
                          </span>
                          <span className="sub-rep-item-copy">
                            <b>{m.label}</b>
                            <small className="num">
                              {faCount(m.count)} پرداخت
                              {totalDec.gt(0) && <> · {formatPct(share, 0)}</>}
                            </small>
                          </span>
                        </span>
                        <strong className="sub-rep-item-amt num money-nowrap" dir="rtl">
                          <FormattedMoney value={formatMoney(m.totalToman, "IRT")} />
                        </strong>
                      </div>
                      <div className="sub-rep-bar" aria-hidden="true">
                        <i style={{ width: `${Math.max(4, share)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
