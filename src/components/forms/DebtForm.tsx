"use client";

import { useActionState, useEffect, useState } from "react";
import { BNPL_INSTALLMENTS, bnplPreset } from "@/features/planning/bnpl";
import { useRouter } from "next/navigation";
import { createDebtAction, type ActionResult } from "@/app/actions";
import { D } from "@/domain/decimal";
import { faCount, formatJalaliIso, formatMoney, formatPct } from "@/lib/format";
import type { ObligationDirection } from "@/features/planning/obligations";
import { getBankTheme } from "@/features/branding/bankThemes";
import { BNPL_BRAND_CATALOG, BnplLogo } from "@/components/planning/PaymentBrandMark";
import { BankLogo } from "@/components/ui/IranLogo";
import DualDateInput from "@/components/ui/DualDateInput";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import { SmartAmountPreview } from "@/components/ui/SmartPreview";
import { FormStatus } from "@/components/ui/FormStatus";
import DebtScheduleFields, {
  EMPTY_SCHEDULE,
  INTERVAL_LABELS,
  computeSchedule,
  scheduleSubmission,
  type ScheduleValue,
} from "@/components/debts/DebtScheduleFields";

type Props = {
  today: string;
  initialRate: string | null;
  initialRateDate?: string;
  initialRateSource?: string;
  /** Which side of the obligation this form opens on. */
  defaultDirection?: ObligationDirection;
};

/**
 * ثبت بدهی یا طلب — Kashi 2.0 Colorful Tiles redesign.
 *
 * ONE FORM, TWO DIRECTIONS («بدهی من» یا «طلب من»).
 * All server hidden fields, Jalali-only date policy, shared `<AmountInput>`
 * numeric handling, and confirmation preview contract remain 100% preserved.
 */
export default function DebtForm({
  today,
  initialRate,
  initialRateDate,
  initialRateSource,
  defaultDirection = "payable",
}: Props) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(createDebtAction, null);
  const [direction, setDirection] = useState<ObligationDirection>(defaultDirection);
  const [title, setTitle] = useState("");
  const [creditor, setCreditor] = useState("");
  const [principalIrt, setPrincipalIrt] = useState("");
  const [interestRate, setInterestRate] = useState("0");
  const [startDate, setStartDate] = useState(today);
  const [schedule, setSchedule] = useState<ScheduleValue>(EMPTY_SCHEDULE);
  const [showPreview, setShowPreview] = useState(false);

  const receivable = direction === "receivable";
  const noun = receivable ? "طلب" : "بدهی";
  const partyLabel = receivable ? "نام بدهکار / طرف حساب" : "نام بانک، فروشگاه یا شخص";

  useEffect(() => {
    if (!state?.ok) return;
    const timer = window.setTimeout(() => {
      setShowPreview(false);
      setTitle("");
      setCreditor("");
      setPrincipalIrt("");
      setInterestRate("0");
      setSchedule(EMPTY_SCHEDULE);
      router.refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state?.ok, router]);

  /** The due dates and amounts — the SAME pure generators the server writes with. */
  const plan = computeSchedule(schedule, principalIrt, startDate);
  const submitted = scheduleSubmission(schedule, principalIrt, startDate);
  const principalNum = Number(principalIrt) || 0;
  const principalUsd =
    principalIrt && initialRate && D(initialRate).gt(0) ? D(principalIrt).div(initialRate).toFixed(2) : "";

  const matchedBankTheme = getBankTheme(creditor || title);
  const matchedBnpl = BNPL_BRAND_CATALOG.find(
    (b) => creditor.trim() === b.name || title.includes(b.name),
  );

  const canPreview = Boolean(
    title.trim() && creditor.trim() && principalIrt && D(principalIrt).gt(0) && startDate && plan.ready,
  );

  const missing: string[] = [];
  if (!title.trim()) missing.push("عنوان");
  if (!creditor.trim()) missing.push("طرف حساب");
  if (!principalIrt || !D(principalIrt).gt(0)) missing.push("مبلغ");
  if (!plan.ready) missing.push(receivable ? "برنامه وصول" : "برنامه بازپرداخت");

  const scheduleSummaryText =
    schedule.mode === "none"
      ? "تسویه یکجا"
      : plan.dueDates.length > 0
        ? `${faCount(plan.dueDates.length)} قسط · ${schedule.mode === "custom" ? "تاریخ سفارشی" : INTERVAL_LABELS[Number(schedule.intervalMonths) || 1]}`
        : "در انتظار زمان‌بندی";

  return (
    <form action={formAction} className="df-form" dir="rtl">
      {/* Hidden server contract fields — unchanged */}
      <input type="hidden" name="direction" value={direction} />
      <input type="hidden" name="title" value={title} />
      <input type="hidden" name="creditor" value={creditor} />
      <input type="hidden" name="principalIrt" value={principalIrt} />
      <input type="hidden" name="interestRate" value={interestRate} />
      <input type="hidden" name="startDate" value={startDate} />
      <input type="hidden" name="installmentCount" value={String(submitted.installmentCount)} />
      <input type="hidden" name="intervalMonths" value={String(submitted.intervalMonths)} />
      <input type="hidden" name="customDueDates" value={submitted.customDueDates.join(",")} />
      <input type="hidden" name="installmentIrt" value={submitted.installmentIrt} />
      <input type="hidden" name="firstDueDate" value={submitted.firstDueDate} />

      {!showPreview ? (
        <div className="df-stack">
          {/* ── Live Kashi 2.0 Dynamic Summary Hero ── */}
          <section
            className="df-hero"
            data-dir={direction}
            style={
              matchedBankTheme.logoPath
                ? {
                    ["--df-accent-a" as string]: matchedBankTheme.primary,
                    ["--df-accent-b" as string]: matchedBankTheme.deep,
                  }
                : matchedBnpl
                  ? {
                      ["--df-accent-a" as string]: matchedBnpl.tone,
                      ["--df-accent-b" as string]: "#0f2c2a",
                    }
                  : undefined
            }
          >
            <div className="df-hero-row">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {matchedBankTheme.logoPath ? (
                  <span className="df-hero-logo-plate">
                    <BankLogo name={creditor || title} size={34} />
                  </span>
                ) : matchedBnpl ? (
                  <span className="df-hero-logo-plate">
                    <BnplLogo name={matchedBnpl.name} size={34} />
                  </span>
                ) : (
                  <span className="df-hero-icon-plate">
                    <Icon name={receivable ? "arrow-up" : "debts"} size={20} />
                  </span>
                )}
                <div className="min-w-0">
                  <span className="df-hero-eyebrow">
                    {receivable ? "ثبت طلب جدید (دریافتنی)" : "ثبت بدهی یا تعهد جدید (پرداختنی)"}
                  </span>
                  <b className="df-hero-title">
                    {title.trim() || (receivable ? "عنوان طلب خود را بنویسید…" : "عنوان بدهی یا وام را بنویسید…")}
                  </b>
                  {creditor.trim() && <span className="df-hero-party">{creditor.trim()}</span>}
                </div>
              </div>

              <div className="df-hero-amount-col">
                <b className="df-hero-amount num" dir="rtl">
                  {principalNum > 0 ? formatMoney(principalIrt, "IRT") : "۰ تومان"}
                </b>
                <span className="df-hero-pill">{scheduleSummaryText}</span>
              </div>
            </div>
          </section>

          {/* ── 1. Direction Colorful Tiles ── */}
          <section className="df-section" aria-labelledby="debt-direction-title">
            <header className="df-section-head">
              <span className="df-step-badge">۱</span>
              <h2 id="debt-direction-title" className="df-section-title">نوع تعهد مالی را انتخاب کنید</h2>
            </header>

            <div className="df-dir-grid" role="radiogroup" aria-label="جهت تعهد">
              {(
                [
                  {
                    value: "payable" as const,
                    label: "بدهی من",
                    meta: "وام، خرید قسطی یا قرضی که باید بپردازم",
                    icon: "arrow-down" as const,
                    tone: "payable",
                  },
                  {
                    value: "receivable" as const,
                    label: "طلب من",
                    meta: "پولی که به کسی داده‌ام یا باید دریافت کنم",
                    icon: "arrow-up" as const,
                    tone: "receivable",
                  },
                ]
              ).map((opt) => {
                const on = direction === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className="df-dir-tile"
                    data-tone={opt.tone}
                    data-on={on || undefined}
                    onClick={() => setDirection(opt.value)}
                  >
                    <span className="df-dir-icon">
                      <Icon name={opt.icon} size={18} />
                    </span>
                    <span className="min-w-0 flex-1 text-start">
                      <b className="df-dir-label">{opt.label}</b>
                      <small className="df-dir-meta">{opt.meta}</small>
                    </span>
                    <span className="df-tile-check" aria-hidden="true">
                      {on && <Icon name="check" size={12} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ── 2. Quick BNPL Colorful Brand Tiles (when Payable) ── */}
          {!receivable && (
            <section className="df-section" aria-label="سرویس‌های خرید اقساطی">
              <div className="df-section-head justify-between">
                <div className="flex items-center gap-2">
                  <Icon name="credit-card" size={16} className="text-[var(--action)]" />
                  <h3 className="df-section-title">خرید اقساطی آماده (اسنپ‌پی، دیجی‌پی، ترب‌پی و…)</h3>
                </div>
                <span className="df-hint-pill">
                  {faCount(BNPL_INSTALLMENTS)} قسط ماهانه بدون سود
                </span>
              </div>

              <div className="df-bnpl-grid" role="group" aria-label="انتخاب سرویس خرید اقساطی">
                {BNPL_BRAND_CATALOG.map((brand) => {
                  const active = creditor === brand.name;
                  return (
                    <button
                      key={brand.name}
                      type="button"
                      className="df-bnpl-tile"
                      data-on={active || undefined}
                      aria-pressed={active}
                      style={{ ["--brand-tone" as string]: brand.tone }}
                      onClick={() => {
                        const preset = bnplPreset(startDate || today);
                        setCreditor(brand.name);
                        if (!title.trim() || title.startsWith("خرید اقساطی ")) {
                          setTitle(`خرید اقساطی ${brand.name}`);
                        }
                        setInterestRate(preset.interestRate);
                        setSchedule(preset.schedule);
                      }}
                    >
                      <span className="df-bnpl-logo-wrap">
                        <BnplLogo name={brand.name} size={30} />
                      </span>
                      <span className="min-w-0 flex-1 text-start">
                        <b className="df-bnpl-name">{brand.name}</b>
                        <small className="df-bnpl-hint">{brand.hint}</small>
                      </span>
                      {active && (
                        <span className="df-tile-check" aria-hidden="true">
                          <Icon name="check" size={11} strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── 3. Obligation Details Card ── */}
          <section className="df-section" aria-labelledby="debt-details-title">
            <header className="df-section-head">
              <span className="df-step-badge">۲</span>
              <h2 id="debt-details-title" className="df-section-title">مشخصات {noun}</h2>
            </header>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">عنوان {noun}</label>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="field"
                  placeholder={receivable ? "مثلاً طلب از شرکت یا قرض به دوست" : "مثلاً وام مسکن، خرید قسطی لپ‌تاپ"}
                  autoComplete="off"
                />
              </div>
              <div>
                <label className="label">{partyLabel}</label>
                <input
                  value={creditor}
                  onChange={(event) => setCreditor(event.target.value)}
                  className="field"
                  placeholder={receivable ? "مثلاً علی رضایی" : "مثلاً بانک ملت، اسنپ‌پی یا شخص"}
                  autoComplete="off"
                />
              </div>
            </div>

            <div>
              <label className="label">مبلغ اصلی به تومان</label>
              <AmountInput
                value={principalIrt}
                onChange={(event) => setPrincipalIrt(event.target.value.replace(/[^0-9]/g, ""))}
                className="field num"
                inputMode="numeric"
                dir="ltr"
                unit="toman"
                placeholder="۰"
              />
              <div className="mt-2">
                <SmartAmountPreview
                  irtAmount={principalIrt}
                  rate={initialRate}
                  rateDate={initialRateDate}
                  rateSource={initialRateSource}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <DualDateInput
                  name="startDatePreview"
                  value={startDate}
                  onChange={setStartDate}
                  label={`تاریخ شروع ${noun}`}
                  required
                  showGregorian={false}
                />
              </div>
              <div>
                <label className="label">نرخ سود سالانه (٪، اختیاری)</label>
                <AmountInput
                  value={interestRate}
                  onChange={(event) => setInterestRate(event.target.value)}
                  className="field num"
                  inputMode="decimal"
                  placeholder="۰"
                  showWords={false}
                  unit="none"
                />
              </div>
            </div>
          </section>

          {/* ── 4. Repayment / Collection Schedule Card ── */}
          <section className="df-section" aria-labelledby="debt-schedule-title">
            <header className="df-section-head">
              <span className="df-step-badge">۳</span>
              <h2 id="debt-schedule-title" className="df-section-title">
                {receivable ? "برنامه وصول اقساط" : "برنامه بازپرداخت اقساط"}
              </h2>
            </header>
            <DebtScheduleFields
              value={schedule}
              onChange={setSchedule}
              principalIrt={principalIrt}
              startDate={startDate}
              idPrefix="debt"
              interestRate={interestRate}
            />
          </section>

          {/* ── Preview CTA ── */}
          <div className="df-footer-cta">
            <button
              type="button"
              disabled={!canPreview}
              onClick={() => setShowPreview(true)}
              className="btn btn-primary w-full !min-h-12 text-[length:var(--fs-sm)] font-bold disabled:opacity-40"
            >
              <Icon name="check" size={16} />
              بررسی و پیش‌نمایش {noun}
            </button>
            {!canPreview && missing.length > 0 && (
              <p className="muted text-center text-[length:var(--fs-xs)] m-0" role="status">
                برای ادامه تکمیل کنید: {missing.join("، ")}
              </p>
            )}
          </div>
        </div>
      ) : (
        /* ── Kashi 2.0 Final Confirmation Preview ── */
        <div className="df-preview" data-dir={direction}>
          <div className="df-preview-banner">
            <div className="flex items-center gap-2.5 min-w-0">
              {matchedBankTheme.logoPath ? (
                <span className="df-hero-logo-plate">
                  <BankLogo name={creditor || title} size={30} />
                </span>
              ) : matchedBnpl ? (
                <span className="df-hero-logo-plate">
                  <BnplLogo name={matchedBnpl.name} size={30} />
                </span>
              ) : (
                <span className="df-hero-icon-plate">
                  <Icon name={receivable ? "arrow-up" : "debts"} size={18} />
                </span>
              )}
              <div className="min-w-0">
                <span className="block text-[11px] text-white/80">
                  پیش‌نمایش نهایی {receivable ? "طلب من (دریافتنی)" : "بدهی من (پرداختنی)"}
                </span>
                <b className="block text-[length:var(--fs-sm)] text-white truncate">{title}</b>
              </div>
            </div>
            <b className="num text-[length:var(--fs-md)] text-white shrink-0" dir="rtl">
              {formatMoney(principalIrt, "IRT")}
            </b>
          </div>

          <div className="df-preview-body">
            <div className="df-preview-grid">
              <div className="df-preview-tile">
                <span>طرف حساب</span>
                <b>{creditor}</b>
              </div>
              <div className="df-preview-tile">
                <span>تاریخ شروع</span>
                <b className="num" dir="rtl">{formatJalaliIso(startDate)}</b>
              </div>
              <div className="df-preview-tile">
                <span>نرخ سود سالانه</span>
                <b className="num" dir="rtl">{formatPct(interestRate || "0", 2)}</b>
              </div>
              <div className="df-preview-tile">
                <span>معادل دلاری فعلی</span>
                <b className="num" dir="rtl">{principalUsd ? formatMoney(principalUsd, "USD") : "—"}</b>
              </div>
            </div>

            {plan.dueDates.length > 0 && (
              <div className="df-preview-schedule">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <b className="text-[length:var(--fs-xs)]">
                    برنامه اقساط · {schedule.mode === "custom" ? "زمان‌بندی سفارشی" : INTERVAL_LABELS[Number(schedule.intervalMonths) || 1]}
                  </b>
                  <span className="text-[length:var(--fs-xs)] font-bold num" dir="rtl">
                    {faCount(plan.dueDates.length)} قسط · جمع {formatMoney(plan.total.toFixed(0), "IRT")}
                  </span>
                </div>
                <ul className="df-preview-inst-grid">
                  {plan.dueDates.map((due, index) => (
                    <li key={`${due}-${index}`} className="df-preview-inst-item">
                      <span className="df-inst-num num">{faCount(index + 1)}</span>
                      <span className="num text-[length:var(--fs-xs)]">{formatJalaliIso(due)}</span>
                      <b className="num text-[length:var(--fs-xs)] mr-auto" dir="rtl">
                        {plan.amounts[index] ? formatMoney(plan.amounts[index], "IRT") : "—"}
                      </b>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="muted text-[length:var(--fs-xs)] leading-5 m-0">
              {receivable
                ? "تا زمان وصول هر قسط، موجودی حساب‌های بانکی شما تغییری نمی‌کند."
                : "تا زمان پرداخت هر قسط، موجودی حساب‌های بانکی شما تغییری نمی‌کند."}
            </p>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="btn btn-ghost !min-h-11 flex-1"
              >
                بازگشت به ویرایش
              </button>
              <button
                type="submit"
                disabled={pending}
                className="btn btn-primary !min-h-11 flex-1 font-bold"
              >
                {pending ? "در حال ثبت…" : `تأیید و ثبت نهایی ${noun}`}
              </button>
            </div>
          </div>
        </div>
      )}

      <FormStatus state={state} />
    </form>
  );
}
