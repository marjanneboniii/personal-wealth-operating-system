import type { SubscriptionPeriodReport } from "@/features/subscriptions/service";
import { IntermediaryLogo, SubscriptionServiceLogo } from "./SubscriptionLogos";
import FormattedMoney from "@/components/ui/FormattedMoney";
import { faCount, formatMoney } from "@/lib/format";

export default function SubscriptionReportSection({
  report,
  annualTotalToman,
  periodLabel,
}: {
  report: SubscriptionPeriodReport;
  annualTotalToman: string;
  periodLabel: string;
}) {
  if (report.paymentCount === 0 && annualTotalToman === "0") return null;

  return (
    <section className="card p-4 sm:p-5 mt-4 space-y-4" aria-label="گزارش هزینه‌های اشتراک">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[length:var(--fs-md)] font-bold">اشتراک‌ها و خدمات دیجیتال</h2>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span>
            <span className="muted">جمع {periodLabel}: </span>
            <b className="num" dir="rtl">
              <FormattedMoney value={formatMoney(report.totalToman, "IRT")} />
            </b>
          </span>
          <span>
            <span className="muted">جمع ۱۲ ماه اخیر: </span>
            <b className="num" dir="rtl">
              <FormattedMoney value={formatMoney(annualTotalToman, "IRT")} />
            </b>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {report.byService.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold muted">به تفکیک سرویس</h3>
            <ul className="space-y-1.5" role="list">
              {report.byService.map((svc) => (
                <li key={svc.key} className="flex items-center justify-between gap-2 text-xs py-1">
                  <span className="flex items-center gap-2 min-w-0">
                    <SubscriptionServiceLogo slug={svc.slug} name={svc.name} size={22} />
                    <span className="truncate font-medium">{svc.name}</span>
                    <span className="muted">({faCount(svc.count)})</span>
                  </span>
                  <b className="num money-nowrap shrink-0" dir="rtl">
                    <FormattedMoney value={formatMoney(svc.totalToman, "IRT")} />
                  </b>
                </li>
              ))}
            </ul>
          </div>
        )}

        {report.byMethod.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold muted">به تفکیک روش پرداخت</h3>
            <ul className="space-y-1.5" role="list">
              {report.byMethod.map((m) => (
                <li key={m.key} className="flex items-center justify-between gap-2 text-xs py-1">
                  <span className="flex items-center gap-2 min-w-0">
                    {m.kind === "intermediary" ? (
                      <IntermediaryLogo slug={m.slug} name={m.label} logoUrl={m.logoUrl} size={20} />
                    ) : null}
                    <span className="truncate font-medium">{m.label}</span>
                    <span className="muted">({faCount(m.count)})</span>
                  </span>
                  <b className="num money-nowrap shrink-0" dir="rtl">
                    <FormattedMoney value={formatMoney(m.totalToman, "IRT")} />
                  </b>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
