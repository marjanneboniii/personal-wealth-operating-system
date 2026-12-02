"use client";

/**
 * برنامه بازپرداخت — یکجا · ماهانه · سفارشی (Kashi 2.0 Colorful Tiles).
 *
 * ONE schedule editor for «ثبت بدهی یا طلب» and the setup wizard's «بدهی‌ها و
 * اقساط». All Jalali-only pickers and pure schedule generators remain unchanged.
 */
import { D } from "@/domain/decimal";
import { faCount, formatMoney } from "@/lib/format";
import {
  MAX_INSTALLMENTS,
  RECURRING_INTERVALS,
  generateDueDates,
  resolveScheduleAmounts,
} from "@/features/planning/obligations";
import DualDateInput from "@/components/ui/DualDateInput";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import { estimateLoan } from "@/features/planning/loanEstimate";

export type ScheduleMode = "none" | "recurring" | "custom";

export type ScheduleValue = {
  mode: ScheduleMode;
  count: string;
  intervalMonths: string;
  firstDueDate: string;
  /** One independent Jalali-picked date per installment. No interval implied. */
  customDates: string[];
  /** Toman per installment; empty splits the amount exactly. */
  installmentIrt: string;
};

export const EMPTY_SCHEDULE: ScheduleValue = {
  mode: "none",
  count: "",
  intervalMonths: "1",
  firstDueDate: "",
  customDates: [""],
  installmentIrt: "",
};

export const INTERVAL_LABELS: Record<number, string> = {
  1: "ماهانه",
  2: "هر ۲ ماه",
  3: "هر ۳ ماه",
  4: "هر ۴ ماه",
  5: "هر ۵ ماه",
  6: "هر ۶ ماه",
};

const TILES: Array<{
  mode: ScheduleMode;
  label: string;
  meta: string;
  tone: string;
  icon: "wallet" | "calendar" | "layers";
}> = [
  { mode: "none", label: "یکجا", meta: "تسویه تک‌مرحله‌ای", tone: "#b45309", icon: "wallet" },
  { mode: "recurring", label: "دوره‌ای", meta: "ماهانه یا هر چند ماه", tone: "#0f766e", icon: "calendar" },
  { mode: "custom", label: "سفارشی", meta: "تاریخ دلخواه هر قسط", tone: "#1d4ed8", icon: "layers" },
];

export function computeSchedule(value: ScheduleValue, principalIrt: string, startDate: string) {
  const count = Math.max(0, Math.min(MAX_INSTALLMENTS, Number(value.count) || 0));
  const customDates = value.customDates.filter((d) => d.length > 0);
  let dueDates: string[] = [];
  if (value.mode === "custom" && customDates.length > 0) {
    dueDates = generateDueDates({ kind: "custom", dueDates: customDates });
  } else if (value.mode === "recurring" && count > 0 && value.firstDueDate) {
    dueDates = generateDueDates({
      kind: "recurring",
      count,
      intervalMonths: Number(value.intervalMonths) || 1,
      firstDueDate: value.firstDueDate,
    });
  }

  let amounts: string[] = [];
  if (dueDates.length > 0 && principalIrt && D(principalIrt).gt(0)) {
    try {
      amounts = resolveScheduleAmounts({
        principalToman: D(principalIrt).toFixed(0),
        count: dueDates.length,
        installmentToman: value.installmentIrt,
      });
    } catch {
      amounts = [];
    }
  }
  const total = amounts.reduce((sum, a) => sum.add(D(a)), D("0"));

  const firstDueBeforeStart =
    value.mode === "recurring" && !!value.firstDueDate && !!startDate && value.firstDueDate < startDate;
  const customDueBeforeStart =
    value.mode === "custom" && !!startDate && customDates.some((due) => due < startDate);
  const ready =
    value.mode === "none" ||
    (value.mode === "recurring" && count > 0 && !!value.firstDueDate && !firstDueBeforeStart) ||
    (value.mode === "custom" && customDates.length > 0 && !customDueBeforeStart);

  return { count, customDates, dueDates, amounts, total, ready, firstDueBeforeStart, customDueBeforeStart };
}

export function scheduleSubmission(value: ScheduleValue, principalIrt = "", startDate = "") {
  const { count, customDates } = computeSchedule(value, principalIrt, startDate);
  return {
    installmentCount: value.mode === "recurring" ? count : 0,
    intervalMonths: value.mode === "recurring" ? Number(value.intervalMonths) || 1 : 1,
    firstDueDate: value.mode === "recurring" ? value.firstDueDate : "",
    customDueDates: value.mode === "custom" ? customDates : [],
    installmentIrt: value.mode === "none" ? "" : value.installmentIrt,
  };
}

export default function DebtScheduleFields({
  value,
  onChange,
  principalIrt,
  startDate,
  idPrefix,
  countLabel = "تعداد اقساط",
  firstDueLabel = "اولین سررسید",
  interestRate,
}: {
  value: ScheduleValue;
  onChange: (next: ScheduleValue) => void;
  principalIrt: string;
  startDate: string;
  idPrefix: string;
  countLabel?: string;
  firstDueLabel?: string;
  interestRate?: string;
}) {
  const patch = (updates: Partial<ScheduleValue>) => onChange({ ...value, ...updates });
  const s = computeSchedule(value, principalIrt, startDate);
  const period = value.mode === "recurring" ? Math.max(1, Number(value.intervalMonths) || 1) : 1;
  let approxInstallment: string | null = null;
  try {
    if (interestRate !== undefined && s.dueDates.length > 0) {
      approxInstallment = estimateLoan(
        principalIrt,
        D(interestRate || "0").mul(String(period)).toString(),
        s.dueDates.length,
      ).monthly;
    }
  } catch {}
  const setCustomDate = (index: number, iso: string) =>
    patch({ customDates: value.customDates.map((d, i) => (i === index ? iso : d)) });

  return (
    <div className="space-y-3.5">
      {/* 3 Colorful Mode Tiles */}
      <div className="df-mode-grid" role="radiogroup" aria-label="برنامه بازپرداخت">
        {TILES.map((t) => {
          const on = value.mode === t.mode;
          return (
            <button
              key={t.mode}
              type="button"
              role="radio"
              aria-checked={on}
              className="df-mode-tile"
              data-on={on || undefined}
              style={{ ["--tile-tone" as string]: t.tone }}
              onClick={() => patch({ mode: t.mode })}
            >
              <span className="df-mode-icon">
                <Icon name={t.icon} size={16} />
              </span>
              <b className="df-mode-label">{t.label}</b>
              <small className="df-mode-meta">{t.meta}</small>
            </button>
          );
        })}
      </div>

      {value.mode === "recurring" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`${idPrefix}-count`}>
                {countLabel}
              </label>
              <AmountInput
                id={`${idPrefix}-count`}
                value={value.count}
                onChange={(event) => patch({ count: event.target.value.replace(/[^0-9]/g, "") })}
                className="field num"
                inputMode="numeric"
                placeholder="۱۲"
                showWords={false}
                unit="none"
                grouping={false}
              />
            </div>
            <div>
              <DualDateInput
                name={`${idPrefix}-first-due`}
                value={value.firstDueDate}
                onChange={(iso) => patch({ firstDueDate: iso })}
                label={firstDueLabel}
                required
                showGregorian={false}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="label">فاصله اقساط</span>
            <div className="df-interval-grid" role="radiogroup" aria-label="فاصله اقساط">
              {RECURRING_INTERVALS.map((months) => {
                const on = value.intervalMonths === String(months);
                return (
                  <button
                    key={months}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className="df-interval-tile"
                    data-on={on || undefined}
                    onClick={() => patch({ intervalMonths: String(months) })}
                  >
                    <span>{INTERVAL_LABELS[months]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {s.firstDueBeforeStart && (
            <p className="expense-note expense-note-warn" role="alert">
              {firstDueLabel} باید در تاریخ شروع یا بعد از آن باشد.
            </p>
          )}
        </>
      )}

      {value.mode === "custom" && (
        <>
          <ul className="df-custom-dates">
            {value.customDates.map((iso, index) => (
              <li key={index} className="df-custom-date-row">
                <span className="df-inst-num num">{faCount(index + 1)}</span>
                <div className="min-w-0 flex-1">
                  <JalaliDatePicker
                    value={iso || undefined}
                    onChange={(next) => setCustomDate(index, next)}
                    showGregorian={false}
                    ariaLabel={`سررسید قسط ${index + 1}`}
                  />
                </div>
                {value.customDates.length > 1 && (
                  <button
                    type="button"
                    onClick={() => patch({ customDates: value.customDates.filter((_, i) => i !== index) })}
                    className="icon-btn !min-h-10 !min-w-10"
                    aria-label={`حذف قسط ${index + 1}`}
                  >
                    <Icon name="x" size={15} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => patch({ customDates: [...value.customDates, ""] })}
            disabled={value.customDates.length >= MAX_INSTALLMENTS}
            className="df-add-date-btn disabled:opacity-40"
          >
            <Icon name="plus" size={15} />
            <span>افزودن تاریخ قسط جدید</span>
          </button>
          {s.customDueBeforeStart && (
            <p className="expense-note expense-note-warn" role="alert">
              سررسید اقساط باید در تاریخ شروع یا بعد از آن باشد.
            </p>
          )}
        </>
      )}

      {value.mode !== "none" && (
        <div className="df-inst-amount-box">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="label m-0" htmlFor={`${idPrefix}-installment`}>
              مبلغ هر قسط به تومان (اختیاری)
            </label>
            {interestRate !== undefined && (
              <button
                type="button"
                className="btn btn-soft !min-h-9 !px-3 text-[length:var(--fs-xs)]"
                disabled={!approxInstallment}
                onClick={() => approxInstallment && patch({ installmentIrt: approxInstallment })}
              >
                محاسبهٔ قسط تقریبی
              </button>
            )}
          </div>
          <AmountInput
            id={`${idPrefix}-installment`}
            value={value.installmentIrt}
            onChange={(event) => patch({ installmentIrt: event.target.value.replace(/[^0-9]/g, "") })}
            className="field num"
            inputMode="numeric"
            dir="ltr"
            unit="toman"
            placeholder={
              s.dueDates.length
                ? `محاسبه خودکار: ${formatMoney(D(principalIrt || "0").div(String(s.dueDates.length)).toFixed(0), "IRT")}`
                : "ابتدا زمان‌بندی را کامل کنید"
            }
            disabled={s.dueDates.length === 0}
          />
          {interestRate !== undefined && approxInstallment && value.installmentIrt === approxInstallment && (
            <p className="expense-sub m-0">تخمینی است؛ در صورت تفاوت، مبلغ دقیق قرارداد را وارد کنید.</p>
          )}
          {s.dueDates.length > 0 && s.amounts.length > 0 && (
            <div className="df-schedule-sum">
              <span>{faCount(s.dueDates.length)} قسط برنامه‌ریزی‌شده</span>
              <b className="num" dir="rtl">
                مجموع: {formatMoney(s.total.toFixed(0), "IRT")}
              </b>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
