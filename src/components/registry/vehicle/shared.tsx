"use client";

import type { ReactNode } from "react";
import { D } from "@/domain/decimal";
import { formatDate, formatMoney, formatNumber, formatPct, formatSignedMoney, formatSignedPct, toFaDigits } from "@/lib/format";
import type { RegistryResult } from "@/app/actions/registry";

/* ─────────────────────────── money display — compact & nowrap ─────────────────────────── */

export function Toman({ value, className = "" }: { value: string | number | null | undefined; className?: string }) {
  if (value === null || value === undefined || value === "") return <span className="muted">—</span>;
  return (
    <span className={`num money-nowrap text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] ${className}`} dir="rtl">
      {formatMoney(value, "IRT")}
    </span>
  );
}

export function Usd({ value, className = "" }: { value: string | number | null | undefined; className?: string }) {
  if (value === null || value === undefined || value === "") return <span className="muted">—</span>;
  return (
    <span className={`num rtl-isolate money-nowrap text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] ${className}`} dir="rtl">
      {formatMoney(value, "USD")}
    </span>
  );
}

function toneOf(value: string | number | null | undefined) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n === 0) return { color: "var(--text-3)" };
  return { color: n > 0 ? "var(--positive)" : "var(--negative)" };
}

/** Signed Toman delta — colour is never the only signal (sign + arrow). */
export function DeltaToman({ value }: { value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === "") return <span className="muted">—</span>;
  const { color } = toneOf(value);
  return (
    <span className="num money-nowrap text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)]" style={{ color }} dir="rtl">
      {formatSignedMoney(value, "IRT")}
    </span>
  );
}

export function DeltaUsd({ value }: { value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === "") return <span className="muted">—</span>;
  const { color } = toneOf(value);
  return (
    <span className="num rtl-isolate money-nowrap text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)]" style={{ color }} dir="rtl">
      {formatSignedMoney(value, "USD")}
    </span>
  );
}

export function DeltaPct({ value }: { value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === "") return <span className="muted">—</span>;
  const { color } = toneOf(value);
  return (
    <span className="num money-nowrap text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)]" style={{ color }} dir="rtl">
      {formatSignedPct(value, 2)}
    </span>
  );
}

export function JDate({ iso, fallback = "—" }: { iso: string | null | undefined; fallback?: string }) {
  if (!iso) return <span className="muted">{fallback}</span>;
  return <span className="num text-[length:var(--fs-xs)] sm:text-[length:var(--fs-xs)]">{formatDate(iso)}</span>;
}

export function faNum(value: string | number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || value === "") return "—";
  return toFaDigits(formatNumber(value, { decimals }));
}

/* ─────────────────────────── layout atoms — compact ─────────────────────────── */

export function Metric({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "up" | "down" | "neutral";
}) {
  const color = tone === "up" ? "var(--positive)" : tone === "down" ? "var(--negative)" : undefined;
  return (
    <div className="min-w-0 overflow-hidden">
      <div className="muted text-[length:var(--fs-xs)] font-medium truncate">{label}</div>
      <div className="mt-1 text-[length:var(--fs-xs)] font-bold tracking-tight money-nowrap sm:text-[length:var(--fs-sm)]" style={color ? { color } : undefined} dir="rtl">
        {value}
      </div>
      {sub && <div className="muted mt-0.5 text-[length:var(--fs-xs)] leading-4 line-clamp-2 sm:leading-5">{sub}</div>}
    </div>
  );
}

export function Result({ state }: { state: RegistryResult | null }) {
  if (!state) return null;
  return (
    <p
      className="rounded-[var(--r-md)] p-2.5 text-[length:var(--fs-xs)] leading-5 sm:p-3 sm:text-xs sm:leading-6"
      role="status"
      style={{
        background: state.ok ? "var(--positive-soft)" : "var(--negative-soft)",
        color: state.ok ? "var(--positive)" : "var(--negative)",
      }}
    >
      {state.message}
    </p>
  );
}

export function Hint({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  const color = tone === "warn" ? "var(--warning)" : "var(--info)";
  const bg = tone === "warn" ? "var(--warning-soft)" : "var(--info-soft)";
  return (
    <p className="rounded-[var(--r-md)] p-2 text-[length:var(--fs-xs)] leading-5 sm:p-2.5 sm:text-[length:var(--fs-xs)]" style={{ background: bg, color }}>
      {children}
    </p>
  );
}

export function Labeled({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label className="label text-[length:var(--fs-xs)] sm:text-[length:var(--fs-xs)]">
        {label}
        {required && <span style={{ color: "var(--negative)" }}> *</span>}
      </label>
      {children}
      {hint && <div className="muted mt-1 text-[length:var(--fs-xs)] leading-4">{hint}</div>}
    </div>
  );
}

export function StatusChip({ status }: { status: "active" | "sold" }) {
  const active = status === "active";
  return (
    <span
      className="rounded-full px-2 py-0.5 text-[length:var(--fs-xs)] font-medium"
      style={{
        background: active ? "var(--positive-soft)" : "var(--sunken)",
        color: active ? "var(--positive)" : "var(--text-2)",
      }}
    >
      {active ? "فعال" : "فروخته‌شده"}
    </span>
  );
}

/** سال ساخت: عدد شمسی یا میلادی، بدون تبدیل داده. */
export function yearLabel(year: number | null | undefined): string {
  if (!year) return "—";
  return year < 1700 ? `${toFaDigits(String(year))} شمسی` : `${year} میلادی`;
}

export interface PeriodBreakdownRow {
  key: string;
  label: string;
  available: boolean;
  tomanChange?: string | number | null;
  tomanChangePct?: string | number | null;
  usdChangePct?: string | number | null;
}

function pctTone(value: string | number | null | undefined): "up" | "down" | "flat" {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n === 0) return "flat";
  return n > 0 ? "up" : "down";
}

export function PeriodsBreakdown({ periods }: { periods: PeriodBreakdownRow[] }) {
  return (
    <div className="re-periods-wrap">
      <div className="re-periods-head">
        <span className="re-periods-title">تغییرات دوره‌ای</span>
        <span className="re-periods-sub">مقایسه بازده تومانی و دلاری</span>
      </div>

      {/* Mobile / PWA: compact 2-line cards — zero horizontal clipping */}
      <ul className="re-periods-cards sm:hidden" aria-label="تغییرات دوره‌ای">
        {periods.map((row) => (
          <li key={row.key} className="re-period-card" data-available={row.available ? "true" : "false"}>
            <div className="re-period-top">
              <span className="re-period-label">{row.label}</span>
              {row.available ? (
                <span className="re-period-toman">
                  <DeltaToman value={row.tomanChange} />
                </span>
              ) : (
                <span className="re-period-na">داده کافی نیست</span>
              )}
            </div>
            {row.available && (
              <div className="re-period-pills">
                <span className="re-mini-pill" data-tone={pctTone(row.tomanChangePct)}>
                  تومانی <DeltaPct value={row.tomanChangePct} />
                </span>
                <span className="re-mini-pill" data-tone={pctTone(row.usdChangePct)}>
                  دلاری <DeltaPct value={row.usdChangePct} />
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>

      {/* Web / Tablet+: crisp 4-column table */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="table re-periods">
          <thead>
            <tr>
              <th scope="col">بازه</th>
              <th scope="col" className="td-num">تغییر تومانی</th>
              <th scope="col" className="td-num">٪ تومانی</th>
              <th scope="col" className="td-num">٪ دلاری</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((row) => (
              <tr key={row.key}>
                <td className="font-medium">{row.label}</td>
                {row.available ? (
                  <>
                    <td className="td-num">
                      <DeltaToman value={row.tomanChange} />
                    </td>
                    <td className="td-num">
                      <span className="re-mini-pill" data-tone={pctTone(row.tomanChangePct)}>
                        <DeltaPct value={row.tomanChangePct} />
                      </span>
                    </td>
                    <td className="td-num">
                      <span className="re-mini-pill" data-tone={pctTone(row.usdChangePct)}>
                        <DeltaPct value={row.usdChangePct} />
                      </span>
                    </td>
                  </>
                ) : (
                  <td colSpan={3} className="muted">
                    داده کافی نیست
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
