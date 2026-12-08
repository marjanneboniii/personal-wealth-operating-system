"use client";

import type { CSSProperties } from "react";
import AssetLogo from "@/components/ui/AssetLogo";
import { AccountMark, type PickerAccount } from "@/components/ui/AccountPicker";
import Icon, { type IconName } from "@/components/ui/Icon";
import { getBankLogo } from "@/features/branding/persianIcons";
import { faCount } from "@/lib/format";

export type ReviewTxType = "expense" | "income" | "transfer" | "buy" | "sell" | "debt_repayment";

const TYPE_COLORS: Record<ReviewTxType, string> = {
  expense: "#e11d48",
  income: "#059669",
  transfer: "#2563eb",
  buy: "#7c3aed",
  sell: "#d97706",
  debt_repayment: "#db2777",
};

/**
 * Kashi 2.0 soft-tinted squircle + crisp outline SVG emblems for each of the
 * 6 transaction types in «بررسی قبل از ثبت».
 */
export function TxReviewTypeLogo({ type, size = 52 }: { type: ReviewTxType; size?: number }) {
  const tone = TYPE_COLORS[type];
  const iconSize = Math.round(size * 0.62);

  return (
    <span
      className="txr-rv-logo-wrap"
      data-kind={type}
      style={{ width: size, height: size, "--rv-c": tone } as CSSProperties}
      aria-hidden="true"
    >
      <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
        {type === "expense" && (
          <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M4.5 6.5h15a1.8 1.8 0 0 1 1.8 1.8v8.4a1.8 1.8 0 0 1-1.8 1.8h-15a1.8 1.8 0 0 1-1.8-1.8V8.3a1.8 1.8 0 0 1 1.8-1.8Z"
              fill="currentColor"
              fillOpacity="0.11"
            />
            <path d="M2.7 10.5h18.6" />
            <path d="M6.5 14.5h4.5" />
            <circle cx="16.5" cy="14.5" r="1.2" fill="currentColor" stroke="none" />
          </g>
        )}

        {type === "income" && (
          <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="10" width="17" height="10.5" rx="2.5" fill="currentColor" fillOpacity="0.11" />
            <path d="M3.5 14h17" />
            <path d="M12 3.5v7m0 0-2.8-2.8M12 10.5l2.8-2.8" />
            <circle cx="16.5" cy="17.2" r="1.1" fill="currentColor" stroke="none" />
          </g>
        )}

        {type === "transfer" && (
          <g stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="4.5" width="17" height="15" rx="4" fill="currentColor" fillOpacity="0.09" stroke="none" />
            <path d="M5.5 9h12.5m0 0-3-3M18 9l-3 3" />
            <path d="M18.5 15H6m0 0 3-3M6 15l3 3" />
          </g>
        )}

        {type === "buy" && (
          <g stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="4.5" width="17" height="15" rx="3.5" fill="currentColor" fillOpacity="0.09" stroke="none" />
            <path d="m5.5 16 4.5-4.5 3.2 2.5 5.3-6" />
            <path d="M14.5 8h4v4" />
            <circle cx="7" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
          </g>
        )}

        {type === "sell" && (
          <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="9.8" cy="11.2" r="5.5" fill="currentColor" fillOpacity="0.11" />
            <path d="M9.8 8.3v5.8m-1.8-4.2h2.7a1.2 1.2 0 0 1 0 2.4H9a1.2 1.2 0 0 0 0 2.4h2.7" />
            <path d="m14.8 17.5 5.2-5.2m0 0h-3.5m3.5 0v3.5" />
          </g>
        )}

        {type === "debt_repayment" && (
          <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="5.5" width="16" height="14.5" rx="3" fill="currentColor" fillOpacity="0.11" />
            <path d="M4 10h16" />
            <path d="M8.5 3.5v3M15.5 3.5v3" />
            <path d="m9.2 14.8 2 2 4-4" />
          </g>
        )}
      </svg>
    </span>
  );
}

/* ── Expense logos: Kashi 2.0 soft-tinted squircle + bespoke outline SVG per group & subcategory ── */

type ExpenseVisualKind =
  | "food_meat"
  | "food_cafe"
  | "food_dining"
  | "food_grocery"
  | "housing"
  | "bills"
  | "kitchen"
  | "electric"
  | "digital"
  | "transport"
  | "hygiene"
  | "beauty"
  | "clothing"
  | "health"
  | "entertainment"
  | "telecom"
  | "family"
  | "insurance"
  | "finance"
  | "education"
  | "work"
  | "tax"
  | "social"
  | "misc"
  | "custom";

function detectExpenseVisual(code?: string | null, name?: string | null): ExpenseVisualKind {
  const c = (code ?? "").toUpperCase();
  const n = (name ?? "").toLowerCase();

  if (c === "FOD" || /خوراک|غذا|گوشت|مرغ|ماهی|میوه|نان|کافه|قهوه|رستوران|فست/.test(n)) {
    if (/گوشت|مرغ|ماهی|پروتئین|قصاب/.test(n)) return "food_meat";
    if (/کافه|قهوه|چای|بستنی|شیرینی|کیک/.test(n)) return "food_cafe";
    if (/رستوران|فست‌فود|فست فود|ساندویچ|پیتزا|کباب|بیرون‌بر/.test(n)) return "food_dining";
    return "food_grocery";
  }
  if (c === "HSG") return "housing";
  if (c === "BIL") return "bills";
  if (c === "KTC") return "kitchen";
  if (c === "ELC") return "electric";
  if (c === "DIG") return "digital";
  if (c === "TRN") return "transport";
  if (c === "HYG") return "hygiene";
  if (c === "BTY") return "beauty";
  if (c === "CLT") return "clothing";
  if (c === "HLT") return "health";
  if (c === "ENT") return "entertainment";
  if (c === "COM") return "telecom";
  if (c === "FAM") return "family";
  if (c === "INS") return "insurance";
  if (c === "FIN") return "finance";
  if (c === "EDU") return "education";
  if (c === "WRK") return "work";
  if (c === "TAX") return "tax";
  if (c === "SOC") return "social";
  if (c === "MSC" || c === "PUR") return "misc";
  if (c.startsWith("USRGRP__")) return "custom";
  return "misc";
}

const EXPENSE_COLORS: Record<ExpenseVisualKind, string> = {
  food_meat: "#dc2626",
  food_cafe: "#b45309",
  food_dining: "#ea580c",
  food_grocery: "#16a34a",
  housing: "#2563eb",
  bills: "#0891b2",
  kitchen: "#0f766e",
  electric: "#ca8a04",
  digital: "#4f46e5",
  transport: "#0284c7",
  hygiene: "#0d9488",
  beauty: "#9333ea",
  clothing: "#475569",
  health: "#e11d48",
  entertainment: "#0369a1",
  telecom: "#0e7490",
  family: "#65a30d",
  insurance: "#334155",
  finance: "#6d28d9",
  education: "#15803d",
  work: "#1e293b",
  tax: "#92400e",
  social: "#db2777",
  misc: "#57534e",
  custom: "#0f8a7c",
};

export function TxReviewExpenseLogo({
  groupCode,
  categoryName,
  customColor,
  customIcon,
  size = 38,
}: {
  groupCode?: string | null;
  categoryName?: string | null;
  customColor?: string;
  customIcon?: IconName;
  size?: number;
}) {
  const kind = detectExpenseVisual(groupCode, categoryName);
  const tone = kind === "custom" && customColor ? customColor : EXPENSE_COLORS[kind];
  const iconSize = Math.round(size * 0.56);

  return (
    <span
      className="txr-rv-node-logo txr-rv-kashi"
      style={{ width: size, height: size, "--rv-c": tone } as CSSProperties}
      aria-hidden="true"
    >
      {kind === "custom" ? (
        <Icon name={customIcon ?? "sparkles"} size={Math.round(size * 0.52)} />
      ) : (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          {kind === "food_meat" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M4.5 13c0-3.6 3.2-6.5 7.2-6.5 3.1 0 5.6 1.5 7 3.7 1.4 2.1.7 5.2-1.7 6.5-2.2 1.3-5.2 1-8 0-2.8-1-4.5-2-4.5-3.7Z"
                fill="currentColor"
                fillOpacity="0.11"
              />
              <circle cx="10" cy="11.8" r="1.8" fill="currentColor" fillOpacity="0.24" />
              <path d="M6.5 19.5h11" />
            </g>
          )}

          {kind === "food_cafe" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M5 10.5h10.5v5a5 5 0 0 1-5 5h-.5a5 5 0 0 1-5-5v-5Z"
                fill="currentColor"
                fillOpacity="0.11"
              />
              <path d="M15.5 11.8h1.8a2 2 0 0 1 0 4h-1.8" />
              <path d="M8.5 5.5c0 1.2.9 1.5.9 2.5M12 5.5c0 1.2.9 1.5.9 2.5" />
            </g>
          )}

          {kind === "food_dining" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4.5 15.5a7.5 7.5 0 0 1 15 0h-15Z" fill="currentColor" fillOpacity="0.11" />
              <path d="M12 5.8V8M3.5 18.5h17" />
              <circle cx="12" cy="5" r="0.8" fill="currentColor" stroke="none" />
            </g>
          )}

          {kind === "food_grocery" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 10h14l-1.5 8.5h-11L5 10Z" fill="currentColor" fillOpacity="0.11" />
              <path d="M8.5 10 10.5 5.5M15.5 10l-2-4.5" />
              <path d="M9 13.5v2.5M12 13.5v2.5M15 13.5v2.5" />
            </g>
          )}

          {kind === "housing" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3.8 11 8.2-6.5 8.2 6.5" />
              <path d="M6 9.8v9.4h12V9.8" fill="currentColor" fillOpacity="0.11" />
              <path d="M10.2 19.2v-4.5h3.6v4.5" />
            </g>
          )}

          {kind === "bills" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M6.5 4h11v16l-1.8-1.1-1.9 1.1-1.8-1.1-1.8 1.1-1.9-1.1L6.5 20V4Z"
                fill="currentColor"
                fillOpacity="0.11"
              />
              <path d="m12.8 8.2-2.1 3.3h2.6l-1.8 3.5" />
            </g>
          )}

          {kind === "kitchen" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 10.5h12v5.5a3.2 3.2 0 0 1-3.2 3.2H9.2A3.2 3.2 0 0 1 6 16v-5.5Z" fill="currentColor" fillOpacity="0.11" />
              <path d="M3.8 12H6M18 12h2.2M5.2 8.2h13.6M10 8.2V6.8a2 2 0 0 1 4 0v1.4" />
            </g>
          )}

          {kind === "electric" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M12 4.5a5 5 0 0 0-3.2 8.8c.6.5.9 1.2.9 1.9h4.6c0-.7.3-1.4.9-1.9A5 5 0 0 0 12 4.5Z"
                fill="currentColor"
                fillOpacity="0.11"
              />
              <path d="M9.6 17.6h4.8M10.4 20h3.2" />
            </g>
          )}

          {kind === "digital" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4.5" y="5.5" width="15" height="10" rx="2" fill="currentColor" fillOpacity="0.11" />
              <path d="M3.2 18.5h17.6" />
              <path d="M9.5 10.5h5" />
            </g>
          )}

          {kind === "transport" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4.8 13 6.8 7.5h10.4l2 5.5v4.8H4.8V13Z" fill="currentColor" fillOpacity="0.11" />
              <circle cx="8" cy="17.8" r="1.5" fill="currentColor" stroke="none" />
              <circle cx="16" cy="17.8" r="1.5" fill="currentColor" stroke="none" />
              <path d="M6.5 13h11" />
            </g>
          )}

          {kind === "hygiene" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9.5 4.2h5M12 4.2v2.6" />
              <rect x="7.2" y="8.5" width="9.6" height="11" rx="2.5" fill="currentColor" fillOpacity="0.11" />
              <path d="M10 14h4M12 12v4" />
            </g>
          )}

          {kind === "beauty" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="7.5" cy="17" r="2.3" fill="currentColor" fillOpacity="0.11" />
              <circle cx="16.5" cy="17" r="2.3" fill="currentColor" fillOpacity="0.11" />
              <path d="M9 15 15.8 5.2M15 15 8.2 5.2" />
            </g>
          )}

          {kind === "clothing" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="m8 5.5-3.5 3 2 3 2-1.2V19h7v-8.7l2 1.2 2-3-3.5-3a4 4 0 0 1-8 0Z"
                fill="currentColor"
                fillOpacity="0.11"
              />
            </g>
          )}

          {kind === "health" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4.5" y="4.5" width="15" height="15" rx="3.8" fill="currentColor" fillOpacity="0.11" />
              <path d="M12 8.2v7.6M8.2 12h7.6" />
            </g>
          )}

          {kind === "entertainment" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19.5 5 4.5 10.8l4.8 2 2 4.8L19.5 5Z" fill="currentColor" fillOpacity="0.11" />
              <path d="m9.3 12.8 4-3.2" />
            </g>
          )}

          {kind === "telecom" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="4.5" width="9" height="15" rx="2.2" fill="currentColor" fillOpacity="0.11" />
              <path d="M9 16.5h1" />
              <path d="M16.5 9a4 4 0 0 1 0 6M18.8 6.8a7 7 0 0 1 0 10.4" />
            </g>
          )}

          {kind === "family" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="8.5" r="2.4" fill="currentColor" fillOpacity="0.11" />
              <circle cx="15.8" cy="9.5" r="2" fill="currentColor" fillOpacity="0.11" />
              <path d="M4.5 18.5a4.5 4.5 0 0 1 9 0M14 18.5a3.8 3.8 0 0 1 6.2-2.6" />
            </g>
          )}

          {kind === "insurance" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M12 4.2 5.2 7v5.2c0 4.2 2.9 7.3 6.8 8.3 3.9-1 6.8-4.1 6.8-8.3V7L12 4.2Z"
                fill="currentColor"
                fillOpacity="0.11"
              />
              <path d="m9.3 12.2 1.8 1.8 3.8-3.8" />
            </g>
          )}

          {kind === "finance" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.11" />
              <path d="m9 15 6-6" />
              <circle cx="9.2" cy="9.2" r="1" fill="currentColor" stroke="none" />
              <circle cx="14.8" cy="14.8" r="1" fill="currentColor" stroke="none" />
            </g>
          )}

          {kind === "education" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3.5 9.8 8.5-3.8 8.5 3.8-8.5 3.8-8.5-3.8Z" fill="currentColor" fillOpacity="0.11" />
              <path d="M7 11.5v4c0 1.4 2.2 2.4 5 2.4s5-1 5-2.4v-4" />
              <path d="M19.5 10.5v4.5" />
            </g>
          )}

          {kind === "work" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4.5" y="8" width="15" height="11" rx="2.2" fill="currentColor" fillOpacity="0.11" />
              <path d="M9.2 8V6.2a1.6 1.6 0 0 1 1.6-1.6h2.4a1.6 1.6 0 0 1 1.6 1.6V8" />
              <path d="M4.5 12.8h15" />
            </g>
          )}

          {kind === "tax" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5.5" y="4.5" width="13" height="15" rx="2.2" fill="currentColor" fillOpacity="0.11" />
              <path d="M8.8 9h6.4M8.8 12.2h6.4M8.8 15.4h4" />
            </g>
          )}

          {kind === "social" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="10.2" width="14" height="9.2" rx="2" fill="currentColor" fillOpacity="0.11" />
              <path d="M4 10.2h16V7.4H4v2.8Z" />
              <path d="M12 7.4v12" />
              <path d="M12 7.4c-1.8 0-3-1-3-2.1a1.3 1.3 0 0 1 2.4-.6L12 7.4Zm0 0c1.8 0 3-1 3-2.1a1.3 1.3 0 0 0-2.4-.6L12 7.4Z" />
            </g>
          )}

          {kind === "misc" && (
            <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4.8" y="4.8" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.11" />
              <rect x="13.2" y="4.8" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.11" />
              <rect x="4.8" y="13.2" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.11" />
              <circle cx="16.2" cy="16.2" r="3" fill="currentColor" fillOpacity="0.11" />
            </g>
          )}
        </svg>
      )}
    </span>
  );
}

/* ── Income logos: Kashi 2.0 soft-tinted squircle + bespoke outline SVG per income type ── */

type IncomeVisualKind = "salary" | "bonus" | "business" | "rent" | "dividend" | "pension" | "support" | "gift";

function detectIncomeVisual(groupCode?: string | null, categoryName?: string | null): IncomeVisualKind {
  const c = (groupCode ?? "INC-OTH").toUpperCase();
  const n = (categoryName ?? "").toLowerCase();

  if (/پاداش|عیدی|کارانه|اضافه‌کار|اضافه کار|بن/.test(n)) return "bonus";
  if (/اجاره|رهن|ملک/.test(n)) return "rent";
  if (/سود|سهام|بورس|صندوق|سپرده|بانکی/.test(n)) return "dividend";
  if (/حقوق|دستمزد|فیش/.test(n) || c === "INC-SAL") return "salary";
  if (c === "INC-BIZ") return "business";
  if (c === "INC-INV") return "dividend";
  if (c === "INC-PEN") return "pension";
  if (c === "INC-SUP") return "support";
  return "gift";
}

const INCOME_COLORS: Record<IncomeVisualKind, string> = {
  salary: "#059669",
  bonus: "#10b981",
  business: "#3b82f6",
  rent: "#6366f1",
  dividend: "#8b5cf6",
  pension: "#d97706",
  support: "#ec4899",
  gift: "#06b6d4",
};

export function TxReviewIncomeLogo({
  groupCode,
  categoryName,
  size = 38,
}: {
  groupCode?: string | null;
  categoryName?: string | null;
  size?: number;
}) {
  const kind = detectIncomeVisual(groupCode, categoryName);
  const tone = INCOME_COLORS[kind];
  const iconSize = Math.round(size * 0.56);

  return (
    <span
      className="txr-rv-node-logo txr-rv-kashi"
      style={{ width: size, height: size, "--rv-c": tone } as CSSProperties}
      aria-hidden="true"
    >
      <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
        {kind === "salary" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="6.5" width="16" height="12" rx="2.4" fill="currentColor" fillOpacity="0.11" />
            <path d="M4 10.5h16" />
            <path d="M7.5 14.5h4.5" />
            <circle cx="15.8" cy="14.5" r="1.3" fill="currentColor" stroke="none" />
          </g>
        )}

        {kind === "bonus" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="m12 4.2 2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7L12 4.2Z"
              fill="currentColor"
              fillOpacity="0.11"
            />
          </g>
        )}

        {kind === "business" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 9 6.5 4.8h11L19.5 9" fill="currentColor" fillOpacity="0.11" />
            <path d="M4.5 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0" />
            <path d="M6 12v7.2h12V12" />
            <path d="M10.2 19.2v-4h3.6v4" />
          </g>
        )}

        {kind === "rent" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="8.2" cy="12" r="3.8" fill="currentColor" fillOpacity="0.11" />
            <path d="M12 12h7.8M16.5 12v3M19.5 12v2.2" />
          </g>
        )}

        {kind === "dividend" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.8 19.2h14.4" />
            <path d="M7 16v-3.5M11.5 16v-6M16 16V8.5" />
            <path d="m5.5 10.5 5-3.5 3.2 2 4.8-4.2" />
          </g>
        )}

        {kind === "pension" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7.5 4.8h9M7.5 19.2h9" />
            <path
              d="M8.5 4.8v3.5c0 1.8 3.5 3.7 3.5 3.7s3.5-1.9 3.5-3.7V4.8M8.5 19.2v-3.5c0-1.8 3.5-3.7 3.5-3.7s3.5 1.9 3.5 3.7v3.5"
              fill="currentColor"
              fillOpacity="0.11"
            />
          </g>
        )}

        {kind === "support" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M12 17.5s-6.2-3.8-6.2-8.2A3.6 3.6 0 0 1 12 7a3.6 3.6 0 0 1 6.2 2.3c0 4.4-6.2 8.2-6.2 8.2Z"
              fill="currentColor"
              fillOpacity="0.11"
            />
            <path d="M5 19.5h14" />
          </g>
        )}

        {kind === "gift" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="6.2" width="16" height="12" rx="2.4" fill="currentColor" fillOpacity="0.11" />
            <path d="m4.5 7 7.5 5.5L19.5 7" />
            <circle cx="12" cy="12.5" r="1.4" fill="currentColor" stroke="none" />
          </g>
        )}
      </svg>
    </span>
  );
}

/* ── Debt & Installment logos: real bank logo untouched, or Kashi 2.0 bespoke outline SVG ── */

type DebtLogoKind =
  | "carpet_home"
  | "vehicle"
  | "digital"
  | "gold"
  | "housing"
  | "medical"
  | "education"
  | "travel"
  | "clothing"
  | "bnpl"
  | "cheque"
  | "loan"
  | "receivable"
  | "personal";

function detectDebtKind(title: string, creditor: string, direction?: string | null): DebtLogoKind {
  if (direction === "receivable") return "receivable";
  const text = `${title} ${creditor}`.toLowerCase();
  if (/فرش|قالی|تابلوفرش|مبل|مبلمان|یخچال|لباسشویی|ظرفشویی|تلویزیون|لوازم خانگی|جهیزیه|تخت|کمد|پرده|دکور|کابینت/.test(text)) {
    return "carpet_home";
  }
  if (/خودرو|ماشین|پراید|پژو|سمند|دنا|تیبا|کوییک|ساینا|تارا|شاهین|موتور|لاستیک|تعمیر/.test(text)) {
    return "vehicle";
  }
  if (/گوشی|موبایل|آیفون|سامسونگ|شیائومی|لپ‌تاپ|لپ تاپ|مک‌بوک|تبلت|آیپد|کنسول|پلی‌استیشن|مانیتور|کامپیوتر|دوربین/.test(text)) {
    return "digital";
  }
  if (/طلا|سکه|جواهر|انگشتر|گردنبند|النگو|ساعت/.test(text)) return "gold";
  if (/مسکن|رهن|ودیعه|اجاره|خانه|آپارتمان|ملک|زمین|بازسازی|ساخت/.test(text)) return "housing";
  if (/درمان|پزشکی|دندان|ارتودنسی|بیمارستان|عمل|جراحی|دارو|عینک/.test(text)) return "medical";
  if (/شهریه|دانشگاه|مدرسه|کلاس|دوره|آموزش|کتاب/.test(text)) return "education";
  if (/سفر|تور|بلیط|هتل|پرواز|اقامت/.test(text)) return "travel";
  if (/لباس|پوشاک|کفش|کیف|مانتو|کت/.test(text)) return "clothing";
  if (/اسنپ|دیجی|تارا|ازکی|لندو|ترب|قسطا|ویپاد|اعتباری|bnpl|snapp|digipay|tara|lendo|azki/.test(text)) return "bnpl";
  if (/چک|صیاد|سفته/.test(text)) return "cheque";
  if (/وام|تسهیلات|قرض‌الحسنه|رسالت|مهر/.test(text)) return "loan";
  return "personal";
}

const DEBT_COLORS: Record<DebtLogoKind, string> = {
  carpet_home: "#c2410c",
  vehicle: "#0369a1",
  digital: "#4338ca",
  gold: "#b45309",
  housing: "#1d4ed8",
  medical: "#be123c",
  education: "#15803d",
  travel: "#0284c7",
  clothing: "#64748b",
  bnpl: "#7c3aed",
  cheque: "#ca8a04",
  loan: "#db2777",
  receivable: "#0d9488",
  personal: "#e11d48",
};

/**
 * Custom dedicated logo for each debt repayment / receivable type:
 * - Real bank logo (if creditor/title matches an Iranian bank) — preserved untouched
 * - Otherwise Kashi 2.0 soft-tinted squircle + bespoke outline SVG tailored to the debt subject
 */
export function TxReviewDebtLogo({
  title,
  creditor,
  direction,
  instSeq,
  size = 38,
}: {
  title: string;
  creditor?: string | null;
  direction?: string | null;
  instSeq?: number | null;
  size?: number;
}) {
  const bankMatch = (creditor && getBankLogo(creditor)) || getBankLogo(title);
  if (bankMatch) {
    const bankName = creditor && getBankLogo(creditor) ? creditor : title;
    return (
      <span className="txr-rv-node-logo txr-rv-debt-composed" style={{ width: size, height: size }}>
        <AssetLogo assetType="bank" brandName={bankName} name={bankName} size={size} />
        {instSeq != null && (
          <span className="txr-rv-seq-pill num" title={`قسط ${faCount(instSeq)}`}>
            {faCount(instSeq)}
          </span>
        )}
      </span>
    );
  }

  const kind = detectDebtKind(title, creditor ?? "", direction);
  const tone = DEBT_COLORS[kind];
  const iconSize = Math.round(size * 0.56);

  return (
    <span
      className="txr-rv-node-logo txr-rv-kashi txr-rv-debt-composed"
      style={{ width: size, height: size, "--rv-c": tone } as CSSProperties}
      aria-hidden="true"
    >
      <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
        {kind === "carpet_home" && (
          <g stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
            <rect x="6" y="4.8" width="12" height="14.4" rx="1.4" fill="currentColor" fillOpacity="0.11" />
            <rect x="8.2" y="7" width="7.6" height="10" rx="0.8" />
            <path d="m12 9.4 2.2 2.6-2.2 2.6-2.2-2.6L12 9.4Z" fill="currentColor" fillOpacity="0.22" />
            <path d="M7.5 3.3v1.5M10.5 3.3v1.5M13.5 3.3v1.5M16.5 3.3v1.5" />
            <path d="M7.5 19.2v1.5M10.5 19.2v1.5M13.5 19.2v1.5M16.5 19.2v1.5" />
          </g>
        )}

        {kind === "vehicle" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.11" />
            <circle cx="12" cy="12" r="2" />
            <path d="M4.8 10.5h5.3M13.9 10.5h5.3M12 14v5.5" />
          </g>
        )}

        {kind === "digital" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="7" y="3.8" width="10" height="16.4" rx="2.2" fill="currentColor" fillOpacity="0.11" />
            <path d="M10.5 17.2h3" />
          </g>
        )}

        {kind === "gold" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="m7.5 6 4.5-1.6L16.5 6l2.8 4.2L12 19.5 4.7 10.2 7.5 6Z" fill="currentColor" fillOpacity="0.11" />
            <path d="M4.7 10.2h14.6M9 6l3 13.5L15 6" />
          </g>
        )}

        {kind === "housing" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="5.5" y="4.2" width="13" height="15.8" rx="1.8" fill="currentColor" fillOpacity="0.11" />
            <path d="M9 8h2M13 8h2M9 11.5h2M13 11.5h2M10.5 20v-4h3v4" />
          </g>
        )}

        {kind === "medical" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M12 18.8s-6.5-4-6.5-8.6A3.7 3.7 0 0 1 12 7.8a3.7 3.7 0 0 1 6.5 2.4c0 4.6-6.5 8.6-6.5 8.6Z"
              fill="currentColor"
              fillOpacity="0.11"
            />
            <path d="M7.5 12h2.2l1.3-2.4 2 4.6 1.2-2.2h2.3" />
          </g>
        )}

        {kind === "education" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M12 6.5c-2.2-1.4-5.2-1.6-7.5-.8v11.8c2.3-.8 5.3-.6 7.5.8 2.2-1.4 5.2-1.6 7.5-.8V5.7c-2.3-.8-5.3-.6-7.5.8Z"
              fill="currentColor"
              fillOpacity="0.11"
            />
            <path d="M12 6.5v11.8" />
          </g>
        )}

        {kind === "travel" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="6.5" y="7.2" width="11" height="12.2" rx="2" fill="currentColor" fillOpacity="0.11" />
            <path d="M9.5 7.2V5.2a1.2 1.2 0 0 1 1.2-1.2h2.6a1.2 1.2 0 0 1 1.2 1.2v2" />
            <path d="M10 10.8v5M14 10.8v5" />
          </g>
        )}

        {kind === "clothing" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 8.5h13l-1 11H6.5l-1-11Z" fill="currentColor" fillOpacity="0.11" />
            <path d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7" />
          </g>
        )}

        {kind === "bnpl" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.8" y="6.2" width="16.4" height="11.6" rx="2.4" fill="currentColor" fillOpacity="0.11" />
            <path d="M3.8 10.2h16.4" />
            <circle cx="8" cy="14.2" r="1" fill="currentColor" stroke="none" />
            <circle cx="12" cy="14.2" r="1" fill="currentColor" stroke="none" />
            <circle cx="16" cy="14.2" r="1" fill="currentColor" stroke="none" />
          </g>
        )}

        {kind === "cheque" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.8" y="6" width="16.4" height="12" rx="2.2" fill="currentColor" fillOpacity="0.11" />
            <path d="M7 10h10M7 13.8h5.5" />
            <circle cx="16.2" cy="14" r="1.6" fill="currentColor" fillOpacity="0.22" />
          </g>
        )}

        {kind === "loan" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 9.2 12 4.8l7.5 4.4h-15Z" fill="currentColor" fillOpacity="0.11" />
            <path d="M6.8 11.5v5.8M10.3 11.5v5.8M13.7 11.5v5.8M17.2 11.5v5.8" />
            <path d="M4.5 19.5h15" />
          </g>
        )}

        {kind === "receivable" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.11" />
            <path d="M12 8.2v7.6m0 0-2.8-2.8M12 15.8l2.8-2.8" />
          </g>
        )}

        {kind === "personal" && (
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="9.2" cy="12" r="4.5" fill="currentColor" fillOpacity="0.11" />
            <circle cx="14.8" cy="12" r="4.5" fill="currentColor" fillOpacity="0.11" />
          </g>
        )}
      </svg>
      {instSeq != null && (
        <span className="txr-rv-seq-pill num" title={`قسط ${faCount(instSeq)}`}>
          {faCount(instSeq)}
        </span>
      )}
    </span>
  );
}

/** Unified node emblem for the flow bridge inside «بررسی قبل از ثبت». */
export function TxReviewEntityLogo({
  kind,
  icon,
  color,
  categoryCode,
  categoryName,
  account,
  assetSymbol,
  assetName,
  assetLogoUrl,
  assetCoingeckoId,
  assetClassName,
  incomeGroupCode,
  incomeCategoryName,
  debtTitle,
  debtCreditor,
  debtDirection,
  debtInstSeq,
  size = 38,
}: {
  kind: "account" | "asset" | "category" | "income" | "property" | "vehicle" | "debt";
  icon?: IconName;
  color?: string;
  categoryCode?: string | null;
  categoryName?: string | null;
  account?: PickerAccount | null;
  assetSymbol?: string | null;
  assetName?: string;
  assetLogoUrl?: string | null;
  assetCoingeckoId?: string | null;
  assetClassName?: string | null;
  incomeGroupCode?: string | null;
  incomeCategoryName?: string | null;
  debtTitle?: string;
  debtCreditor?: string | null;
  debtDirection?: string | null;
  debtInstSeq?: number | null;
  size?: number;
}) {
  if (kind === "account" && account) {
    return (
      <span className="txr-rv-node-logo">
        <AccountMark account={account} size={size} />
      </span>
    );
  }
  if (kind === "asset") {
    return (
      <span className="txr-rv-node-logo">
        <AssetLogo
          symbol={assetSymbol}
          name={assetName || "دارایی"}
          logoUrl={assetLogoUrl}
          coingeckoId={assetCoingeckoId}
          assetClassName={assetClassName}
          size={size}
        />
      </span>
    );
  }
  if (kind === "category") {
    return (
      <TxReviewExpenseLogo
        groupCode={categoryCode}
        categoryName={categoryName}
        customColor={color}
        customIcon={icon}
        size={size}
      />
    );
  }
  if (kind === "income") {
    return <TxReviewIncomeLogo groupCode={incomeGroupCode} categoryName={incomeCategoryName} size={size} />;
  }
  if (kind === "debt") {
    return (
      <TxReviewDebtLogo
        title={debtTitle || "بدهی"}
        creditor={debtCreditor}
        direction={debtDirection}
        instSeq={debtInstSeq}
        size={size}
      />
    );
  }
  const tone = color ?? (kind === "property" ? "#2563eb" : "#0369a1");
  const resolvedIcon: IconName = icon ?? (kind === "property" ? "home" : "car");
  return (
    <span
      className="txr-rv-entity-badge"
      style={{ width: size, height: size, "--entity-tone": tone } as CSSProperties}
      aria-hidden="true"
    >
      <Icon name={resolvedIcon} size={Math.round(size * 0.5)} />
    </span>
  );
}
