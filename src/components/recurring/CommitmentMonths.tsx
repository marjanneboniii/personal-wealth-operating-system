"use client";

import { useState } from "react";
import { faCount, formatMoney } from "@/lib/format";

export type CommitmentMonth = {
  key: string;
  label: string;
  year: number;
  totalToman: string;
  overdueToman: string;
  /** Toman per kind — the bar is stacked by what the money is for. */
  parts?: { installment: string; premium: string; subscription: string };
  items: { key: string; kind?: "installment" | "premium" | "subscription"; title: string; toman: string; estimated: boolean }[];
};

const KINDS = [
  { key: "installment", label: "قسط" },
  { key: "premium", label: "حق بیمه" },
  { key: "subscription", label: "اشتراک و قبض" },
] as const;

const KIND_LABEL: Record<string, string> = {
  installment: "قسط",
  premium: "بیمه",
  subscription: "اشتراک",
};

const toman = (v: string) => formatMoney(v, "IRT");

/**
 * Full 12-month commitment timeline (6×2 on mobile PWA, 12×1 on desktop Web) —
 * airy hairline design without heavy tiles.
 */
export default function CommitmentMonths({ months }: { months: CommitmentMonth[] }) {
  const firstNonEmpty = months.findIndex((m) => Number(m.totalToman) > 0);
  const [active, setActive] = useState(firstNonEmpty >= 0 ? firstNonEmpty : 0);
  const max = Math.max(...months.map((m) => Number(m.totalToman)), 1);
  const cur = months[active] ?? months[0];
  const used = KINDS.filter((k) => months.some((m) => m.parts && Number(m.parts[k.key]) > 0));

  if (!cur) return null;

  return (
    <div className="rec-chart">
      <div className="rec-bars" role="tablist" aria-label="ماه‌های پیش رو">
        {months.map((m, i) => {
          const totalNum = Number(m.totalToman);
          const h = (totalNum / max) * 100;
          const showYear = i === 0 || m.year !== months[i - 1]?.year;
          const isEmpty = totalNum <= 0;
          return (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`${m.label} ${m.year.toLocaleString("fa-IR", { useGrouping: false })}: ${toman(m.totalToman)}`}
              className={`commit-bar rec-bar${i === active ? " is-on" : ""}${isEmpty ? " is-empty" : ""}`}
              onClick={() => setActive(i)}
              onFocus={() => setActive(i)}
            >
              <span className="commit-bar-track rec-bar-track">
                <span
                  className="commit-bar-fill mny-stack"
                  style={{ height: `${Math.max(h, totalNum > 0 ? 6 : 0)}%` }}
                >
                  {m.parts && totalNum > 0
                    ? KINDS.filter((k) => Number(m.parts![k.key]) > 0).map((k) => (
                        <i key={k.key} data-kind={k.key} style={{ flexGrow: Number(m.parts![k.key]) }} />
                      ))
                    : null}
                </span>
              </span>
              <span className="commit-bar-label rec-bar-label">
                <span>{m.label}</span>
                {showYear && (
                  <small className="rec-bar-year num">
                    {m.year.toLocaleString("fa-IR", { useGrouping: false })}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {used.length > 0 && (
        <ul className="mny-stack-legend rec-legend" aria-hidden="true">
          {used.map((k) => (
            <li key={k.key}>
              <i data-kind={k.key} />
              {k.label}
            </li>
          ))}
        </ul>
      )}

      <div className="rec-detail" role="tabpanel" aria-live="polite">
        <div className="rec-detail-head">
          <div className="flex items-center gap-2 min-w-0">
            <b className="text-[length:var(--fs-sm)] text-[var(--text)]">
              {cur.label} {cur.year.toLocaleString("fa-IR", { useGrouping: false })}
            </b>
            {cur.items.length > 0 && (
              <span className="rec-detail-count num">{faCount(cur.items.length)} مورد</span>
            )}
          </div>
          <b className="num money-nowrap text-[length:var(--fs-sm)] text-[var(--text)]" dir="rtl">
            {toman(cur.totalToman)}
          </b>
        </div>

        {cur.items.length === 0 ? (
          <p className="muted mt-2 text-[length:var(--fs-xs)]">پرداختی برای این ماه ثبت نشده است.</p>
        ) : (
          <ul className="rec-detail-items">
            {cur.items.map((it) => (
              <li key={it.key} className="rec-detail-row">
                <span className="rec-detail-title-wrap">
                  <i className="rec-kind-dot" data-kind={it.kind ?? "installment"} aria-hidden="true" />
                  <span className="truncate">{it.title}</span>
                  {it.kind && <span className="rec-kind-tag">{KIND_LABEL[it.kind] ?? ""}</span>}
                  {it.estimated && <span className="muted text-[11px]">· تخمینی</span>}
                </span>
                <b className="num money-nowrap shrink-0" dir="rtl">
                  {toman(it.toman)}
                </b>
              </li>
            ))}
          </ul>
        )}

        {Number(cur.overdueToman) > 0 && (
          <p className="mt-2 text-[length:var(--fs-xs)] font-semibold" style={{ color: "var(--warning)" }}>
            شامل {toman(cur.overdueToman)} قسط عقب‌افتاده
          </p>
        )}
      </div>
    </div>
  );
}
