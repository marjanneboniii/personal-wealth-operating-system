"use client";

import Icon from "@/components/ui/Icon";
import { faCount, formatMoney, toFaDigits } from "@/lib/format";

const PRESET_COUNTS = [1, 2, 3, 4, 6, 8, 10, 12];

function normalizeDigits(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "");
}

export default function ChequeCountPicker({
  value,
  onChange,
  totalChequeToman = 0,
  min = 1,
  max = 24,
  label = "تعداد فقره چک صیادی",
}: {
  value: number;
  onChange: (nextCount: number) => void;
  totalChequeToman?: number;
  min?: number;
  max?: number;
  label?: string;
}) {
  const safeCount = Math.max(min, Math.min(max, Math.round(value) || min));
  const perCheque = totalChequeToman > 0 ? Math.round(totalChequeToman / safeCount) : 0;

  const setClamped = (next: number) => {
    const clamped = Math.max(min, Math.min(max, Math.round(next) || min));
    onChange(clamped);
  };

  return (
    <div className="ccp-root">
      <div className="ccp-head">
        <span className="label m-0">{label}</span>
        {perCheque > 0 ? (
          <span className="ccp-per-pill num" dir="rtl">
            حدود {formatMoney(String(perCheque), "IRT")} / هر چک
          </span>
        ) : (
          <span className="ccp-count-pill num">{faCount(safeCount)} فقره</span>
        )}
      </div>

      {/* Stepper with Persian digits (no native number spinners) */}
      <div className="ccp-stepper" role="group" aria-label={label}>
        <button
          type="button"
          className="ccp-step-btn"
          disabled={safeCount <= min}
          onClick={() => setClamped(safeCount - 1)}
          aria-label="کاهش تعداد چک"
        >
          <span className="ccp-minus" aria-hidden="true">−</span>
        </button>

        <div className="ccp-center">
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            aria-label={label}
            className="ccp-input num"
            value={toFaDigits(String(safeCount))}
            onChange={(e) => {
              const digits = normalizeDigits(e.target.value);
              if (!digits) return;
              setClamped(Number(digits));
            }}
          />
          <span className="ccp-unit">فقره چک صیادی</span>
        </div>

        <button
          type="button"
          className="ccp-step-btn is-plus"
          disabled={safeCount >= max}
          onClick={() => setClamped(safeCount + 1)}
          aria-label="افزایش تعداد چک"
        >
          <Icon name="plus" size={16} strokeWidth={2.4} />
        </button>
      </div>

      {/* Quick preset tiles */}
      <div className="ccp-presets" role="radiogroup" aria-label="انتخاب سریع تعداد فقره چک">
        {PRESET_COUNTS.map((n) => {
          const active = safeCount === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={active}
              className="ccp-preset"
              data-on={active || undefined}
              onClick={() => setClamped(n)}
            >
              <b className="num">{toFaDigits(String(n))}</b>
              <span>فقره</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
