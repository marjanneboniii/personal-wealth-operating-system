"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { compareLoans, DEFAULT_OPPORTUNITY_RATE_PCT } from "@/features/loans/economics";
import {
  LOAN_GUARANTEE_LABELS,
  LOAN_INTEREST_TYPE_LABELS,
  LOAN_PROVIDER_TYPE_LABELS,
  type LoanProductDTO,
} from "@/features/loans/types";
import { formatMoney, toFaDigits } from "@/lib/format";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";

function fmtToman(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "نامشخص";
  return formatMoney(String(Math.round(v)), "IRT");
}

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "نامشخص";
  return `${toFaDigits(String(v))}٪`;
}

function fmtMonths(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "نامشخص";
  return `${toFaDigits(String(v))} ماه`;
}

function fmtBool(v: boolean | null | undefined): string {
  if (v === true) return "بله";
  if (v === false) return "خیر";
  return "نامشخص";
}

export default function LoanComparisonPanel({
  products,
  onRemove,
  onRegister,
  onClear,
}: {
  products: LoanProductDTO[];
  onRemove: (id: string) => void;
  onRegister: (product: LoanProductDTO) => void;
  onClear: () => void;
}) {
  const [targetAmount, setTargetAmount] = useState("300000000");
  const [oppRate, setOppRate] = useState(String(DEFAULT_OPPORTUNITY_RATE_PCT));

  const parsedTarget = Number(targetAmount) > 0 ? Number(targetAmount) : null;
  const parsedOpp = Number(oppRate) >= 0 && Number(oppRate) <= 60 ? Number(oppRate) : DEFAULT_OPPORTUNITY_RATE_PCT;

  const result = useMemo(
    () => compareLoans(products, { targetAmountToman: parsedTarget, opportunityRatePct: parsedOpp }),
    [products, parsedTarget, parsedOpp],
  );

  const winnerProduct = (id: string | null) => result.items.find((i) => i.product.id === id)?.product ?? null;

  const maxCost = Math.max(1, ...result.items.map((i) => i.economics.trueEconomicCostToman ?? 0));
  const maxInstallment = Math.max(1, ...result.items.map((i) => i.economics.monthlyInstallmentToman ?? 0));

  const comparisonRows = useMemo(
    () => [
      {
        label: "سقف تسهیلات",
        numeric: true,
        winnerId: result.winners.highestCeilingId,
        cell: (i: (typeof result.items)[number]) => fmtToman(i.product.maxAmountToman),
      },
      {
        label: "مبلغ ارزیابی‌شده",
        numeric: true,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) => fmtToman(i.economics.evaluatedAmountToman),
      },
      {
        label: "نرخ سود سالانه",
        numeric: false,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) =>
          `${fmtPct(i.product.annualInterestRatePct)} (${LOAN_INTEREST_TYPE_LABELS[i.product.interestType]})`,
      },
      {
        label: "نرخ تمام‌شده واقعی سالانه",
        hint: "با احتساب کارمزد و خواب سپرده",
        numeric: false,
        winnerId: result.winners.lowestEffectiveCostId,
        cell: (i: (typeof result.items)[number]) =>
          i.economics.effectiveAnnualCostPct != null
            ? `${fmtPct(i.economics.effectiveAnnualCostPct)}${i.economics.eacStatus === "partial_estimate" ? " (برآورد ناقص)" : ""}`
            : "برآورد ناقص (اطلاعات ناکافی)",
      },
      {
        label: "مبلغ هر قسط",
        numeric: true,
        winnerId: result.winners.lowestMonthlyInstallmentId,
        cell: (i: (typeof result.items)[number]) => fmtToman(i.economics.monthlyInstallmentToman),
      },
      {
        label: "تعداد اقساط / مدت",
        numeric: true,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) => fmtMonths(i.economics.evaluatedTermMonths),
      },
      {
        label: "مجموع سود / کارمزد",
        numeric: true,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) => fmtToman(i.economics.totalInterestToman),
      },
      {
        label: "مجموع بازپرداخت",
        numeric: true,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) => fmtToman(i.economics.totalRepaymentToman),
      },
      {
        label: "کارمزد و هزینه‌های اجباری",
        numeric: false,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) =>
          i.economics.totalMandatoryFeesToman > 0
            ? fmtToman(i.economics.totalMandatoryFeesToman)
            : i.product.otherCostsNote || "نامشخص / بدون کارمزد ثابت",
      },
      {
        label: "هزینه واقعی اقتصادی",
        hint: "با احتساب هزینه فرصت سرمایه",
        numeric: true,
        winnerId: result.winners.lowestTotalCostId,
        cell: (i: (typeof result.items)[number]) => fmtToman(i.economics.trueEconomicCostToman),
      },
      {
        label: "شرایط ضمانت",
        numeric: false,
        winnerId: result.winners.lowestGuaranteeBurdenId,
        cell: (i: (typeof result.items)[number]) =>
          i.product.guaranteeTypes.length
            ? i.product.guaranteeTypes.map((g) => LOAN_GUARANTEE_LABELS[g]).join("، ")
            : "نامشخص",
        render: (i: (typeof result.items)[number]): ReactNode =>
          i.product.guaranteeTypes.length ? (
            <span className="loan-cmp-pills">
              {i.product.guaranteeTypes.map((g) => (
                <span key={g} className="loan-cond-pill" data-tone="shield">
                  {LOAN_GUARANTEE_LABELS[g]}
                </span>
              ))}
            </span>
          ) : (
            <span className="loan-cond-pill" data-tone="muted">نامشخص</span>
          ),
      },
      {
        label: "نیاز به سپرده",
        numeric: false,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) =>
          i.product.requiresDeposit === false ? "بدون نیاز به سپرده" : i.product.requiresDeposit === true ? "لازم دارد" : "نامشخص",
        render: (i: (typeof result.items)[number]): ReactNode =>
          i.product.requiresDeposit === false ? (
            <span className="loan-cond-pill" data-tone="pos">بدون نیاز به سپرده</span>
          ) : i.product.requiresDeposit === true ? (
            <span className="loan-cond-pill" data-tone="warn">لازم دارد</span>
          ) : (
            <span className="loan-cond-pill" data-tone="muted">نامشخص</span>
          ),
      },
      {
        label: "میزان سپرده مسدودی",
        numeric: true,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) =>
          i.product.requiresDeposit === false || i.product.requiresDepositBlock === false
            ? "ندارد"
            : fmtToman(i.economics.blockedDepositToman),
      },
      {
        label: "مدت خواب سپرده",
        numeric: true,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) =>
          i.product.requiresDeposit === false ? "ندارد" : fmtMonths(i.product.depositSleepMonths),
      },
      {
        label: "امکان تسویه زودتر",
        numeric: false,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) => fmtBool(i.product.earlySettlementAllowed),
      },
      {
        label: "جریمه دیرکرد",
        numeric: true,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) => fmtPct(i.product.latePenaltyPct),
      },
      {
        label: "محدودیت‌ها و داده‌های ناقص",
        numeric: false,
        winnerId: null as string | null,
        cell: (i: (typeof result.items)[number]) =>
          [
            i.product.restrictions,
            i.economics.missingFields.length ? `ناقص: ${i.economics.missingFields.join("، ")}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "—",
      },
    ],
    [result],
  );

  if (products.length < 2) {
    return (
      <div className="card p-6 text-center">
        <p className="text-[length:var(--fs-sm)] font-bold">برای مقایسه حداقل ۲ و حداکثر ۴ وام فعال انتخاب کنید</p>
        <p className="muted mt-1.5 text-[length:var(--fs-xs)] leading-relaxed">
          روی دکمه «مقایسه» در کارت هر وام کلیک کنید تا تحلیل نرخ تمام‌شده واقعی، قسط ماهانه، ضمانت و ارزش اقتصادی آن‌ها کنار هم نمایش داده شود.
        </p>
      </div>
    );
  }

  return (
    <div className="loan-panel-stack">
      {/* ── Controls: target amount + opportunity cost rate ── */}
      <div className="card min-w-0 max-w-full p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid w-full flex-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="muted mb-1 block text-[length:var(--fs-xs)]">مبلغ هدف مقایسه (تومان)</span>
              <AmountInput
                value={targetAmount}
                onValueChange={setTargetAmount}
                unit="toman"
                placeholder="۳۰۰٬۰۰۰٬۰۰۰"
                className="field num"
                aria-label="مبلغ هدف مقایسه"
              />
            </label>
            <label className="block min-w-0">
              <span className="muted mb-1 block text-[length:var(--fs-xs)]">نرخ هزینه فرصت سرمایه مسدودشده (٪ سالانه)</span>
              <input
                type="number"
                min={0}
                max={60}
                step={0.5}
                value={oppRate}
                onChange={(e) => setOppRate(e.target.value)}
                className="field num"
              />
            </label>
          </div>
          <button type="button" onClick={onClear} className="btn btn-ghost text-[length:var(--fs-xs)]">
            پاک‌کردن لیست مقایسه
          </button>
        </div>
        <p className="muted mt-2.5 text-[length:var(--fs-xs)] leading-relaxed">
          معیار امتیازدهی ارزش اقتصادی: {toFaDigits(String(result.weights.effectiveCost))}٪ نرخ تمام‌شده واقعی ·{" "}
          {toFaDigits(String(result.weights.guaranteeEase))}٪ سهولت ضمانت و سپرده ·{" "}
          {toFaDigits(String(result.weights.installmentLoad))}٪ فشار قسط ماهانه ·{" "}
          {toFaDigits(String(result.weights.flexibility))}٪ سقف و انعطاف بازپرداخت (بدون هیچ اولویت تبلیغاتی).
        </p>
      </div>

      {/* ── Category Winners Summary ── */}
      <div className="loan-winners-grid">
        {[
          { label: "پیشنهاد برتر از نظر ارزش اقتصادی", id: result.winners.bestEconomicValueId, highlight: true },
          { label: "کمترین نرخ تمام‌شده واقعی", id: result.winners.lowestEffectiveCostId },
          { label: "کم‌هزینه‌ترین وام (ریالی)", id: result.winners.lowestTotalCostId },
          { label: "کمترین مبلغ قسط", id: result.winners.lowestMonthlyInstallmentId },
          { label: "بیشترین سقف تسهیلات", id: result.winners.highestCeilingId },
          { label: "کمترین نیاز به ضمانت", id: result.winners.lowestGuaranteeBurdenId },
          { label: "مناسب‌ترین برای نقدینگی سریع", id: result.winners.fastestLiquidityId },
        ].map((w) => {
          const wp = winnerProduct(w.id);
          return (
            <div key={w.label} className="loan-winner-card" data-best={w.highlight ? "true" : undefined}>
              <p className="muted text-[length:var(--fs-xs)] font-medium">{w.label}</p>
              <div className="mt-1 flex min-w-0 items-center gap-2">
                {wp && (
                  <span
                    className="loan-logo-plate loan-logo-plate-sm !h-7 !w-7 !p-1"
                    style={{ ["--brand" as string]: wp.providerBrandColor } as CSSProperties}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={wp.providerLogoPath} alt={wp.providerNameFa} width={20} height={20} />
                  </span>
                )}
                <p className="truncate text-[length:var(--fs-sm)] font-bold">
                  {wp ? `${wp.nameFa} (${wp.providerShortNameFa})` : "—"}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Visual Comparison Bars (Kashi 2.0) ── */}
      <div className="grid min-w-0 max-w-full gap-4 md:grid-cols-2">
        <div className="card min-w-0 max-w-full overflow-hidden p-4">
          <h3 className="mb-3 text-[length:var(--fs-sm)] font-bold">مقایسه هزینه واقعی اقتصادی (تومان)</h3>
          <div className="space-y-3">
            {result.items.map(({ product, economics }) => {
              const val = economics.trueEconomicCostToman;
              const pct = val != null ? Math.max(8, Math.round((val / maxCost) * 100)) : 0;
              const isBest = result.winners.lowestTotalCostId === product.id;
              return (
                <div key={product.id} className="min-w-0">
                  <div className="mb-1 flex items-center justify-between gap-2 text-[length:var(--fs-xs)]">
                    <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={product.providerLogoPath}
                        alt=""
                        width={18}
                        height={18}
                        className="h-4.5 w-4.5 shrink-0 rounded bg-white p-0.5 object-contain"
                      />
                      <span className="truncate">{product.nameFa}</span>
                    </span>
                    <span className="num shrink-0 font-bold">{fmtToman(val)}</span>
                  </div>
                  <div className="loan-bar-track">
                    <div
                      className="loan-bar-fill"
                      style={{
                        width: `${pct}%`,
                        background: isBest ? "var(--positive)" : product.providerBrandColor || "var(--action)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card min-w-0 max-w-full overflow-hidden p-4">
          <h3 className="mb-3 text-[length:var(--fs-sm)] font-bold">مقایسه قسط ماهانه (تومان)</h3>
          <div className="space-y-3">
            {result.items.map(({ product, economics }) => {
              const val = economics.monthlyInstallmentToman;
              const pct = val != null ? Math.max(8, Math.round((val / maxInstallment) * 100)) : 0;
              const isBest = result.winners.lowestMonthlyInstallmentId === product.id;
              return (
                <div key={product.id} className="min-w-0">
                  <div className="mb-1 flex items-center justify-between gap-2 text-[length:var(--fs-xs)]">
                    <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={product.providerLogoPath}
                        alt=""
                        width={18}
                        height={18}
                        className="h-4.5 w-4.5 shrink-0 rounded bg-white p-0.5 object-contain"
                      />
                      <span className="truncate">{product.nameFa}</span>
                    </span>
                    <span className="num shrink-0 font-bold">{fmtToman(val)}</span>
                  </div>
                  <div className="loan-bar-track">
                    <div
                      className="loan-bar-fill"
                      style={{
                        width: `${pct}%`,
                        background: isBest ? "var(--positive)" : product.providerBrandColor || "var(--action)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Mobile & PWA: Zero-Overflow Structured Comparison Cards (< 768px) ── */}
      <div className="loan-cmp-mobile md:hidden">
        {/* Selected Loans Overview Deck */}
        <div className="loan-cmp-mobile-loans">
          {result.items.map(({ product, economics }) => {
            const isTop = result.winners.bestEconomicValueId === product.id;
            return (
              <div
                key={product.id}
                className="loan-cmp-mobile-loan"
                data-top={isTop ? "true" : undefined}
                style={{ ["--brand" as string]: product.providerBrandColor || "#0f766e" } as CSSProperties}
              >
                <div className="loan-cmp-mobile-loan-head">
                  <span className="loan-logo-plate loan-logo-plate-sm !h-9 !w-9 !p-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={product.providerLogoPath} alt={product.providerNameFa} width={24} height={24} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="loan-cmp-mobile-loan-name">{product.nameFa}</p>
                    <p className="loan-cmp-mobile-loan-sub">
                      {product.providerShortNameFa} · {LOAN_PROVIDER_TYPE_LABELS[product.providerType]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(product.id)}
                    className="loan-cmp-remove-btn"
                    aria-label={`حذف ${product.nameFa} از مقایسه`}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>

                <div className="loan-cmp-mobile-loan-foot">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isTop && <span className="badge badge-pos">پیشنهاد برتر</span>}
                    {economics.economicValueScore != null && (
                      <span className="loan-cmp-score-pill num">
                        امتیاز: <b>{toFaDigits(String(economics.economicValueScore))} از ۱۰۰</b>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRegister(product)}
                    className="btn btn-primary !min-h-9 !px-3 text-[length:var(--fs-xs)]"
                  >
                    ثبت این وام
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Metric-by-Metric Comparison Cards (fits 100% inside mobile viewport, zero clipping) */}
        <div className="loan-cmp-metric-list">
          {comparisonRows.map((row) => (
            <section key={row.label} className="loan-cmp-metric-card" aria-label={row.label}>
              <header className="loan-cmp-metric-head">
                <h4>{row.label}</h4>
                {row.hint && <span>{row.hint}</span>}
              </header>
              <ul className="loan-cmp-metric-rows">
                {result.items.map((item) => {
                  const isRowWinner = row.winnerId != null && row.winnerId === item.product.id;
                  const valText = row.cell(item);
                  const isLongText = !row.numeric && valText.length > 26;
                  return (
                    <li
                      key={item.product.id}
                      className="loan-cmp-metric-row"
                      data-winner={isRowWinner ? "true" : undefined}
                      data-stacked={isLongText ? "true" : undefined}
                    >
                      <span className="loan-cmp-metric-loan">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.product.providerLogoPath}
                          alt=""
                          width={18}
                          height={18}
                          className="h-4.5 w-4.5 shrink-0 rounded bg-white p-0.5 object-contain"
                        />
                        <span className="loan-cmp-metric-loan-name">{item.product.nameFa}</span>
                      </span>
                      <span className={`loan-cmp-metric-val${row.numeric ? " num" : ""}`}>
                        {"render" in row && row.render ? row.render(item) : valText}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>

      {/* ── Desktop Web: Clean Non-Overflowing Side-by-Side Table (≥ 768px) ── */}
      <div className="hidden min-w-0 max-w-full md:block">
        <div className="card max-w-full min-w-0 overflow-x-auto !p-0">
          <table className="table loan-cmp-table text-right">
            <thead>
              <tr>
                <th className="loan-cmp-col-metric font-bold text-[var(--text)]">معیار مقایسه</th>
                {result.items.map(({ product, economics }) => {
                  const isTop = result.winners.bestEconomicValueId === product.id;
                  return (
                    <th key={product.id} className="loan-cmp-col-item">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="loan-logo-plate loan-logo-plate-sm !h-8 !w-8 !p-1"
                            style={{ ["--brand" as string]: product.providerBrandColor } as CSSProperties}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={product.providerLogoPath} alt={product.providerNameFa} width={22} height={22} />
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold leading-snug text-[var(--text)]">{product.nameFa}</div>
                            <div className="muted font-normal">
                              {product.providerShortNameFa} · {LOAN_PROVIDER_TYPE_LABELS[product.providerType]}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemove(product.id)}
                          className="muted shrink-0 hover:text-[var(--negative)]"
                          aria-label={`حذف ${product.nameFa} از مقایسه`}
                        >
                          <Icon name="close" size={14} />
                        </button>
                      </div>
                      {isTop && <span className="badge badge-pos mt-2 inline-flex">پیشنهاد برتر ارزش اقتصادی</span>}
                      {economics.economicValueScore != null && (
                        <div className="muted num mt-1">
                          امتیاز اقتصادی: <b className="text-[var(--text)]">{toFaDigits(String(economics.economicValueScore))} از ۱۰۰</b>
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr key={row.label}>
                  <td className="loan-cmp-col-metric font-semibold text-[var(--text-2)]">
                    <div>{row.label}</div>
                    {row.hint && <div className="muted text-[11px] font-normal">{row.hint}</div>}
                  </td>
                  {result.items.map((item) => {
                    const isRowWinner = row.winnerId != null && row.winnerId === item.product.id;
                    return (
                      <td
                        key={item.product.id}
                        className={`loan-cmp-col-item${row.numeric ? " num" : ""}`}
                        data-winner={isRowWinner ? "true" : undefined}
                      >
                        {"render" in row && row.render ? row.render(item) : row.cell(item)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td className="loan-cmp-col-metric font-semibold text-[var(--text-2)]">اقدام</td>
                {result.items.map(({ product }) => (
                  <td key={product.id} className="loan-cmp-col-item">
                    <button
                      type="button"
                      onClick={() => onRegister(product)}
                      className="btn btn-primary w-full text-[length:var(--fs-xs)]"
                    >
                      ثبت این وام
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
