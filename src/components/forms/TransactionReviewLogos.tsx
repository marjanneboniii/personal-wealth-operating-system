"use client";

import AssetLogo from "@/components/ui/AssetLogo";
import { AccountMark, type PickerAccount } from "@/components/ui/AccountPicker";
import Icon, { type IconName } from "@/components/ui/Icon";
import { getBankLogo } from "@/features/branding/persianIcons";
import { faCount } from "@/lib/format";

export type ReviewTxType = "expense" | "income" | "transfer" | "buy" | "sell" | "debt_repayment";

/**
 * Custom multi-layered gradient SVG logos for each of the 6 transaction types
 * in «بررسی قبل از ثبت».
 */
export function TxReviewTypeLogo({ type, size = 52 }: { type: ReviewTxType; size?: number }) {
  const id = `txrv-${type}`;
  return (
    <span className="txr-rv-logo-wrap" data-kind={type} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 56 56" fill="none">
        <defs>
          <linearGradient id={`${id}-bg`} x1="6" y1="4" x2="50" y2="52" gradientUnits="userSpaceOnUse">
            {type === "expense" && (
              <>
                <stop offset="0%" stopColor="#ff6b6b" />
                <stop offset="100%" stopColor="#c92a2a" />
              </>
            )}
            {type === "income" && (
              <>
                <stop offset="0%" stopColor="#20c997" />
                <stop offset="100%" stopColor="#099268" />
              </>
            )}
            {type === "transfer" && (
              <>
                <stop offset="0%" stopColor="#4c6ef5" />
                <stop offset="100%" stopColor="#364fc7" />
              </>
            )}
            {type === "buy" && (
              <>
                <stop offset="0%" stopColor="#9775fa" />
                <stop offset="100%" stopColor="#6741d9" />
              </>
            )}
            {type === "sell" && (
              <>
                <stop offset="0%" stopColor="#f59f00" />
                <stop offset="100%" stopColor="#d9480f" />
              </>
            )}
            {type === "debt_repayment" && (
              <>
                <stop offset="0%" stopColor="#f06595" />
                <stop offset="100%" stopColor="#a61e4d" />
              </>
            )}
          </linearGradient>
          <linearGradient id={`${id}-shine`} x1="10" y1="6" x2="46" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect x="3" y="3" width="50" height="50" rx="16" fill={`url(#${id}-bg)`} />
        <rect x="4" y="4" width="48" height="48" rx="15" stroke={`url(#${id}-shine)`} strokeWidth="1.5" />
        <circle cx="43" cy="13" r="8" fill="#ffffff" fillOpacity="0.12" />

        {type === "expense" && (
          <g stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M16.5 18.5h23a2.5 2.5 0 0 1 2.5 2.5v16a2.5 2.5 0 0 1-2.5 2.5h-23A2.5 2.5 0 0 1 14 37V21a2.5 2.5 0 0 1 2.5-2.5Z"
              fill="#ffffff"
              fillOpacity="0.15"
            />
            <path d="M14 25h28" />
            <path d="M19 32.5h7" />
            <circle cx="35.5" cy="32.5" r="2.2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {type === "income" && (
          <g stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <rect x="14" y="21" width="28" height="19" rx="4" fill="#ffffff" fillOpacity="0.14" />
            <path d="M14 27h28" />
            <path d="M28 14v12m0 0-4-4m4 4 4-4" />
            <circle cx="35" cy="33.5" r="2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {type === "transfer" && (
          <g stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <rect x="13" y="15" width="30" height="26" rx="7" fill="#ffffff" fillOpacity="0.14" stroke="none" />
            <path d="M18 23h18m0 0-4.5-4.5M36 23l-4.5 4.5" />
            <path d="M38 33H20m0 0 4.5-4.5M20 33l4.5 4.5" />
          </g>
        )}

        {type === "buy" && (
          <g stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <rect x="14" y="15" width="28" height="26" rx="6" fill="#ffffff" fillOpacity="0.14" stroke="none" />
            <path d="M17 34l7-7 5 4 9-10" />
            <path d="M31 21h7v7" />
            <circle cx="20" cy="21" r="2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {type === "sell" && (
          <g stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="24" cy="25" r="9" fill="#ffffff" fillOpacity="0.16" />
            <path d="M24 20.5v9m-3-6.5h4.5a2 2 0 0 1 0 4H22.5a2 2 0 0 0 0 4H27" />
            <path d="M32 34l8-8m0 0h-5m5 0v5" />
          </g>
        )}

        {type === "debt_repayment" && (
          <g stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="14" y="16" width="28" height="24" rx="4.5" fill="#ffffff" fillOpacity="0.15" />
            <path d="M14 23h28" />
            <path d="M21 13.5v4.5M35 13.5v4.5" />
            <path d="m22.5 31.5 3.5 3.5 7.5-7.5" />
          </g>
        )}
      </svg>
    </span>
  );
}

/* ── Expense logos: tailored multi-layered SVG per expense group & subcategory ── */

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

const EXPENSE_PALETTES: Record<ExpenseVisualKind, [string, string]> = {
  food_meat: ["#e03131", "#9c1d1d"],
  food_cafe: ["#b45309", "#78350f"],
  food_dining: ["#ea580c", "#9a3412"],
  food_grocery: ["#10b981", "#047857"],
  housing: ["#3b82f6", "#1d4ed8"],
  bills: ["#06b6d4", "#0e7490"],
  kitchen: ["#4d7c6f", "#2c5246"],
  electric: ["#ca8a04", "#854d0e"],
  digital: ["#6366f1", "#4338ca"],
  transport: ["#0284c7", "#075985"],
  hygiene: ["#14b8a6", "#0f766e"],
  beauty: ["#9f7aea", "#6b46c1"],
  clothing: ["#64748b", "#334155"],
  health: ["#ef4444", "#b91c1c"],
  entertainment: ["#0ea5e9", "#0369a1"],
  telecom: ["#0891b2", "#155e75"],
  family: ["#65a30d", "#3f6212"],
  insurance: ["#475569", "#1e293b"],
  finance: ["#78716c", "#44403c"],
  education: ["#16a34a", "#15803d"],
  work: ["#334155", "#0f172a"],
  tax: ["#a16207", "#713f12"],
  social: ["#10b981", "#065f46"],
  misc: ["#57534e", "#292524"],
  custom: ["#0f8a7c", "#0a5c53"],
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
  const id = `txexp-${kind}-${(groupCode ?? "x").replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [c1, c2] = kind === "custom" && customColor ? [customColor, customColor] : EXPENSE_PALETTES[kind];

  return (
    <span className="txr-rv-node-logo" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <defs>
          <linearGradient id={id} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="12" fill={`url(#${id})`} />
        <rect x="2.75" y="2.75" width="34.5" height="34.5" rx="11.25" stroke="#ffffff" strokeOpacity="0.24" strokeWidth="1" />
        <circle cx="31" cy="9" r="5" fill="#ffffff" fillOpacity="0.14" />

        {kind === "food_meat" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 21.5c0-4.2 3.8-7.5 8.5-7.5 3.6 0 6.5 1.8 8.2 4.3 1.7 2.5.8 6.2-2 7.8-2.6 1.5-6.2 1.2-9.5 0-3.2-1.2-5.2-2.4-5.2-4.6Z" fill="#ffffff" fillOpacity="0.18" />
            <circle cx="17.5" cy="19.8" r="2.2" fill="#ffffff" fillOpacity="0.35" />
            <path d="M13 28.5h14" />
          </g>
        )}

        {kind === "food_cafe" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11.5 17h13.5v6.5a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-6-6V17Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M25 18.5h2.2a2.5 2.5 0 0 1 0 5H25" />
            <path d="M15.5 11.5c0 1.4 1.1 1.7 1.1 3M20 11.5c0 1.4 1.1 1.7 1.1 3" />
          </g>
        )}

        {kind === "food_dining" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.5 24.5a9.5 9.5 0 0 1 19 0h-19Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M20 13v2M9.5 27.5h21" />
          </g>
        )}

        {kind === "food_grocery" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 16.5h18l-1.8 11H12.8L11 16.5Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M15.5 16.5 18 11.5M24.5 16.5 22 11.5" />
            <path d="M16 21v3M20 21v3M24 21v3" />
          </g>
        )}

        {kind === "housing" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m10.5 19.5 9.5-7.5 9.5 7.5" />
            <path d="M13 18v10.5h14V18" fill="#ffffff" fillOpacity="0.15" />
            <path d="M18 28.5V23h4v5.5" />
          </g>
        )}

        {kind === "bills" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M13 10.5h14v18.5l-2.3-1.4-2.3 1.4-2.4-1.4-2.4 1.4-2.3-1.4-2.3 1.4V10.5Z" fill="#ffffff" fillOpacity="0.15" />
            <path d="m21 15-2.5 4h3L19 23.5" />
          </g>
        )}

        {kind === "kitchen" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 18h16v6.5a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4V18Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M9.5 19.5H12M28 19.5h2.5M11 15h18M17.5 15v-1.8a2.5 2.5 0 0 1 5 0V15" />
          </g>
        )}

        {kind === "electric" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 10.5a6.2 6.2 0 0 0-4 11c.7.6 1.1 1.4 1.1 2.2h5.8c0-.8.4-1.6 1.1-2.2a6.2 6.2 0 0 0-4-11Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M17 26.5h6M18 29.5h4" />
          </g>
        )}

        {kind === "digital" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="10.5" y="12" width="19" height="12.5" rx="2.2" fill="#ffffff" fillOpacity="0.16" />
            <path d="M9 27.5h22" />
            <path d="M16.5 18.2h7" />
          </g>
        )}

        {kind === "transport" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 21.5 13.5 15h13l2.5 6.5v5.5H11v-5.5Z" fill="#ffffff" fillOpacity="0.18" />
            <circle cx="15" cy="27.5" r="2" fill="#ffffff" stroke="none" />
            <circle cx="25" cy="27.5" r="2" fill="#ffffff" stroke="none" />
            <path d="M13 21.5h14" />
          </g>
        )}

        {kind === "hygiene" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 11h6M20 11v3" />
            <rect x="14" y="16" width="12" height="13.5" rx="3" fill="#ffffff" fillOpacity="0.18" />
            <path d="M17.5 22.5h5M20 20v5" />
          </g>
        )}

        {kind === "beauty" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="14.5" cy="26" r="2.8" fill="#ffffff" fillOpacity="0.18" />
            <circle cx="25.5" cy="26" r="2.8" fill="#ffffff" fillOpacity="0.18" />
            <path d="M16.2 23.6 24.5 12M23.8 23.6 15.5 12" />
          </g>
        )}

        {kind === "clothing" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m14 12.5-4 3.5 2.5 3.5 2.5-1.5v11h10v-11l2.5 1.5 2.5-3.5-4-3.5a3.5 3.5 0 0 1-12 0Z" fill="#ffffff" fillOpacity="0.16" />
          </g>
        )}

        {kind === "health" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="11" y="11" width="18" height="18" rx="4.5" fill="#ffffff" fillOpacity="0.16" />
            <path d="M20 15.5v9M15.5 20h9" />
          </g>
        )}

        {kind === "entertainment" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M29 12.5 11.5 19l5.5 2.2 2.2 5.5L29 12.5Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="m17 21.2 4.5-3.5" />
          </g>
        )}

        {kind === "telecom" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="12" y="11" width="10.5" height="18" rx="2.5" fill="#ffffff" fillOpacity="0.16" />
            <path d="M16.5 25.5h1.5" />
            <path d="M25.5 15a5 5 0 0 1 0 7M28 12.5a8.5 8.5 0 0 1 0 12" />
          </g>
        )}

        {kind === "family" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="16.5" cy="16" r="3" fill="#ffffff" fillOpacity="0.18" />
            <circle cx="24.5" cy="17" r="2.5" fill="#ffffff" fillOpacity="0.18" />
            <path d="M11 27.5a5.5 5.5 0 0 1 11 0M22 27.5a4.5 4.5 0 0 1 7.5-3.2" />
          </g>
        )}

        {kind === "insurance" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.5 20a9.5 9.5 0 0 1 19 0h-19Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M20 20v6.5a2 2 0 0 1-4 0" />
            <path d="M20 10.5v2" />
          </g>
        )}

        {kind === "finance" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="20" cy="20" r="9" fill="#ffffff" fillOpacity="0.16" />
            <path d="m16.5 23.5 7-7" />
            <circle cx="16.5" cy="16.5" r="1.2" fill="#ffffff" stroke="none" />
            <circle cx="23.5" cy="23.5" r="1.2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {kind === "education" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m10 17.5 10-4.5 10 4.5-10 4.5-10-4.5Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M14 19.5v4.8c0 1.6 2.7 2.8 6 2.8s6-1.2 6-2.8v-4.8" />
            <path d="M29 18v5.5" />
          </g>
        )}

        {kind === "work" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="10.5" y="15.5" width="19" height="13.5" rx="2.5" fill="#ffffff" fillOpacity="0.16" />
            <path d="M16.5 15.5v-2a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2" />
            <path d="M10.5 21h19" />
          </g>
        )}

        {kind === "tax" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="12" y="11" width="16" height="18" rx="2.5" fill="#ffffff" fillOpacity="0.16" />
            <path d="M16 16h8M16 20h8M16 24h5" />
          </g>
        )}

        {kind === "social" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="11" y="17.5" width="18" height="11.5" rx="2.2" fill="#ffffff" fillOpacity="0.16" />
            <path d="M10 17.5h20v-3.5H10v3.5Z" />
            <path d="M20 14v15" />
          </g>
        )}

        {kind === "misc" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="11" y="11" width="7.5" height="7.5" rx="2" fill="#ffffff" fillOpacity="0.18" />
            <rect x="21.5" y="11" width="7.5" height="7.5" rx="2" fill="#ffffff" fillOpacity="0.18" />
            <rect x="11" y="21.5" width="7.5" height="7.5" rx="2" fill="#ffffff" fillOpacity="0.18" />
            <circle cx="25.2" cy="25.2" r="3.6" fill="#ffffff" fillOpacity="0.18" />
          </g>
        )}
      </svg>
      {kind === "custom" && customIcon && (
        <span
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            color: "#ffffff",
          }}
        >
          <Icon name={customIcon} size={Math.round(size * 0.52)} />
        </span>
      )}
    </span>
  );
}

/* ── Income logos: tailored multi-layered SVG per income type & source ── */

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
  const id = `txinc-${kind}`;
  const palette: Record<IncomeVisualKind, [string, string]> = {
    salary: ["#12b886", "#087f5b"],
    bonus: ["#10b981", "#047857"],
    business: ["#4c6ef5", "#364fc7"],
    rent: ["#3b82f6", "#1d4ed8"],
    dividend: ["#9775fa", "#5f3dc4"],
    pension: ["#f59f00", "#d9480f"],
    support: ["#f06595", "#c2255c"],
    gift: ["#15aabf", "#0b7285"],
  };
  const [c1, c2] = palette[kind];

  return (
    <span className="txr-rv-node-logo" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <defs>
          <linearGradient id={id} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="12" fill={`url(#${id})`} />
        <rect x="2.75" y="2.75" width="34.5" height="34.5" rx="11.25" stroke="#ffffff" strokeOpacity="0.24" strokeWidth="1" />
        <circle cx="31" cy="9" r="5" fill="#ffffff" fillOpacity="0.14" />

        {kind === "salary" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="10" y="14" width="20" height="15" rx="3" fill="#ffffff" fillOpacity="0.15" />
            <path d="M16 14v-2a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <path d="M10 20h20" />
            <circle cx="20" cy="20" r="2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {kind === "bonus" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m20 10.5 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9L20 10.5Z" fill="#ffffff" fillOpacity="0.18" />
          </g>
        )}

        {kind === "business" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 16.5 13.5 11h13L29 16.5" fill="#ffffff" fillOpacity="0.15" />
            <path d="M11 16.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
            <path d="M13 20v9h14v-9" />
            <path d="M18 29v-5h4v5" />
          </g>
        )}

        {kind === "rent" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m11 19 9-7 9 7" />
            <path d="M13.5 17.5v10.5h13V17.5" fill="#ffffff" fillOpacity="0.15" />
            <circle cx="20" cy="22.5" r="2" fill="#ffffff" stroke="none" />
          </g>
        )}

        {kind === "dividend" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 26l6-6 4 3.5L29 14" />
            <path d="M23.5 14H29v5.5" />
            <path d="M11 29.5h18" />
          </g>
        )}

        {kind === "pension" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="11" y="12" width="18" height="17" rx="3" fill="#ffffff" fillOpacity="0.14" />
            <path d="M11 17.5h18" />
            <path d="M16 10v4M24 10v4" />
            <path d="m17 23 2.2 2.2L23.5 21" />
          </g>
        )}

        {kind === "support" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M20 29s-8.5-5.2-8.5-11.2a4.8 4.8 0 0 1 8.5-3 4.8 4.8 0 0 1 8.5 3C28.5 23.8 20 29 20 29Z"
              fill="#ffffff"
              fillOpacity="0.18"
            />
          </g>
        )}

        {kind === "gift" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="11" y="17" width="18" height="12" rx="2.5" fill="#ffffff" fillOpacity="0.14" />
            <path d="M10 17h20v-3.5H10V17Z" />
            <path d="M20 13.5V29" />
            <path d="M20 13.5c-2.5 0-4-1.3-4-2.8a1.7 1.7 0 0 1 3.2-.8L20 13.5Zm0 0c2.5 0 4-1.3 4-2.8a1.7 1.7 0 0 0-3.2-.8L20 13.5Z" />
          </g>
        )}
      </svg>
    </span>
  );
}

/* ── Debt & Installment logos: real bank logo untouched, or bespoke item/type SVG ── */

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

/**
 * Custom dedicated logo for each debt repayment / receivable type:
 * - Real bank logo (if creditor/title matches an Iranian bank) — preserved untouched
 * - Otherwise bespoke gradient SVG emblem tailored to the debt/installment subject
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
  const id = `txdebt-${kind}`;
  const palette: Record<DebtLogoKind, [string, string]> = {
    carpet_home: ["#d9480f", "#9c2b0a"],
    vehicle: ["#0284c7", "#075985"],
    digital: ["#4f46e5", "#3730a3"],
    gold: ["#d97706", "#92400e"],
    housing: ["#2563eb", "#1e40af"],
    medical: ["#e11d48", "#9f1239"],
    education: ["#16a34a", "#166534"],
    travel: ["#0ea5e9", "#0369a1"],
    clothing: ["#64748b", "#334155"],
    bnpl: ["#7950f2", "#5f3dc4"],
    cheque: ["#f59f00", "#b45309"],
    loan: ["#e64980", "#a61e4d"],
    receivable: ["#12b886", "#087f5b"],
    personal: ["#f06595", "#be185d"],
  };
  const [c1, c2] = palette[kind];

  return (
    <span className="txr-rv-node-logo txr-rv-debt-composed" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <defs>
          <linearGradient id={id} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="12" fill={`url(#${id})`} />
        <rect x="2.75" y="2.75" width="34.5" height="34.5" rx="11.25" stroke="#ffffff" strokeOpacity="0.24" strokeWidth="1" />
        <circle cx="31" cy="9" r="5" fill="#ffffff" fillOpacity="0.14" />

        {kind === "carpet_home" && (
          <g stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {/* Persian carpet with border, central medallion & fringe */}
            <rect x="11.5" y="10.5" width="17" height="19" rx="1.8" fill="#ffffff" fillOpacity="0.16" />
            <rect x="14.2" y="13.2" width="11.6" height="13.6" rx="1" />
            <path d="m20 16.5 3.2 3.5-3.2 3.5-3.2-3.5L20 16.5Z" fill="#ffffff" fillOpacity="0.28" />
            <path d="M13 8.5v2M16.5 8.5v2M20 8.5v2M23.5 8.5v2M27 8.5v2" />
            <path d="M13 29.5v2M16.5 29.5v2M20 29.5v2M23.5 29.5v2M27 29.5v2" />
          </g>
        )}

        {kind === "vehicle" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 21.5 13.5 15h13l2.5 6.5v5.5H11v-5.5Z" fill="#ffffff" fillOpacity="0.18" />
            <circle cx="15" cy="27.5" r="2" fill="#ffffff" stroke="none" />
            <circle cx="25" cy="27.5" r="2" fill="#ffffff" stroke="none" />
            <path d="M13 21.5h14" />
          </g>
        )}

        {kind === "digital" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="13.5" y="10" width="13" height="20" rx="2.5" fill="#ffffff" fillOpacity="0.16" />
            <path d="M18.5 26.5h3" />
          </g>
        )}

        {kind === "gold" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m14.5 12.5 5.5-2 5.5 2 3.5 5-9 11.5-9-11.5 3.5-5Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M11 17.5h18M16 12.5l4 16.5 4-16.5" />
          </g>
        )}

        {kind === "housing" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m10.5 19.5 9.5-7.5 9.5 7.5" />
            <path d="M13 18v10.5h14V18" fill="#ffffff" fillOpacity="0.16" />
            <path d="M18 28.5V23h4v5.5" />
          </g>
        )}

        {kind === "medical" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="11" y="11" width="18" height="18" rx="4.5" fill="#ffffff" fillOpacity="0.16" />
            <path d="M20 15.5v9M15.5 20h9" />
          </g>
        )}

        {kind === "education" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m10 17.5 10-4.5 10 4.5-10 4.5-10-4.5Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M14 19.5v4.8c0 1.6 2.7 2.8 6 2.8s6-1.2 6-2.8v-4.8" />
          </g>
        )}

        {kind === "travel" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="12.5" y="13.5" width="15" height="15.5" rx="2.5" fill="#ffffff" fillOpacity="0.16" />
            <path d="M16.5 13.5V11a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v2.5" />
            <path d="M17.5 18.5v6M22.5 18.5v6" />
          </g>
        )}

        {kind === "clothing" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m14 12.5-4 3.5 2.5 3.5 2.5-1.5v11h10v-11l2.5 1.5 2.5-3.5-4-3.5a3.5 3.5 0 0 1-12 0Z" fill="#ffffff" fillOpacity="0.16" />
          </g>
        )}

        {kind === "bnpl" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9.5" y="13" width="21" height="14" rx="3" fill="#ffffff" fillOpacity="0.15" />
            <path d="M9.5 18h21" />
            <path d="M14 23h5" />
            <circle cx="25.5" cy="23" r="1.5" fill="#ffffff" stroke="none" />
          </g>
        )}

        {kind === "cheque" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9.5" y="12.5" width="21" height="15" rx="2.5" fill="#ffffff" fillOpacity="0.15" />
            <path d="M13.5 17.5h13" />
            <path d="M13.5 22h7" />
            <circle cx="25.5" cy="22.5" r="2.2" fill="#ffffff" fillOpacity="0.3" />
          </g>
        )}

        {kind === "loan" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.5 16 20 10.5 29.5 16H10.5Z" fill="#ffffff" fillOpacity="0.18" />
            <path d="M13 19v7.5M17.5 19v7.5M22.5 19v7.5M27 19v7.5" />
            <path d="M10.5 29h19" />
          </g>
        )}

        {kind === "receivable" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="20" cy="20" r="9.5" fill="#ffffff" fillOpacity="0.14" />
            <path d="M20 15.5v9m0 0-3.5-3.5M20 24.5l3.5-3.5" />
          </g>
        )}

        {kind === "personal" && (
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="16" cy="15.5" r="3" fill="#ffffff" fillOpacity="0.18" />
            <circle cx="24.5" cy="16.5" r="2.4" fill="#ffffff" fillOpacity="0.18" />
            <path d="M10.5 27.5a5.5 5.5 0 0 1 11 0M21.5 27.5a4.5 4.5 0 0 1 8-2.8" />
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
      style={{ width: size, height: size, "--entity-tone": tone } as React.CSSProperties}
      aria-hidden="true"
    >
      <Icon name={resolvedIcon} size={Math.round(size * 0.5)} />
    </span>
  );
}
