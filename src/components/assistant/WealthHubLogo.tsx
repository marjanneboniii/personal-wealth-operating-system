"use client";

import React from "react";
import { RealEstateMark } from "@/components/ui/AssetTypeMarks";

export type WealthLogoTone = "sky" | "indigo" | "mint" | "emerald" | "sand" | "amber" | "rose" | "slate" | "violet";

interface TonePalette {
  bg: string;
  ink: string;
  ring: string;
}

/**
 * پالت اختصاصی لوگوهای دایره‌ای میز کار ثروت (الهام‌گرفته از مدل PresetItemLogo):
 * پس‌زمینه پاستلی نرم + خط دور ظریف + لایه دوم شفاف درون آیکون برای تمایز ظریف از لوپ نقد.
 */
const TONES: Record<WealthLogoTone, TonePalette> = {
  sky: { bg: "linear-gradient(145deg, #f0f9ff 0%, #e0f2fe 100%)", ink: "#0284c7", ring: "rgba(2, 132, 199, 0.18)" },
  indigo: { bg: "linear-gradient(145deg, #f5f7ff 0%, #e8ecff 100%)", ink: "#4f46e5", ring: "rgba(79, 70, 229, 0.18)" },
  violet: { bg: "linear-gradient(145deg, #faf5ff 0%, #efe6ff 100%)", ink: "#7c3aed", ring: "rgba(124, 58, 237, 0.18)" },
  mint: { bg: "linear-gradient(145deg, #effcf8 0%, #dcf7ee 100%)", ink: "#0d9488", ring: "rgba(13, 148, 136, 0.18)" },
  emerald: { bg: "linear-gradient(145deg, #effbf5 0%, #dcf5e8 100%)", ink: "#059669", ring: "rgba(5, 150, 105, 0.18)" },
  sand: { bg: "linear-gradient(145deg, #fdf7f2 0%, #f5e6d8 100%)", ink: "#b45309", ring: "rgba(180, 83, 9, 0.18)" },
  amber: { bg: "linear-gradient(145deg, #fffbeb 0%, #fef0c7 100%)", ink: "#c2691b", ring: "rgba(194, 105, 27, 0.2)" },
  rose: { bg: "linear-gradient(145deg, #fff5f6 0%, #fde7ea 100%)", ink: "#e11d48", ring: "rgba(225, 29, 72, 0.18)" },
  slate: { bg: "linear-gradient(145deg, #f8fafc 0%, #edf1f6 100%)", ink: "#334155", ring: "rgba(51, 65, 85, 0.16)" },
};

export type WealthGlyphKey =
  | "strategy"
  | "alerts"
  | "portfolio"
  | "debt"
  | "financing"
  | "scenarios"
  | "saved_scenarios"
  | "goals"
  | "monthly_review"
  | "due_reviews"
  | "preferences"
  | "decisions"
  | "history"
  | "method_cash"
  | "method_stablecoin"
  | "method_asset"
  | "method_cheque"
  | "method_installment"
  | "method_hybrid"
  | "strat_avalanche"
  | "strat_snowball"
  | "strat_schedule"
  | "strat_partial"
  | "strat_hold_usd"
  | "vehicle"
  | "property"
  | "alert_critical"
  | "alert_important"
  | "alert_notice"
  | "alloc_cash"
  | "alloc_stablecoin"
  | "alloc_gold"
  | "alloc_growth"
  | "alloc_physical"
  | "rebalance"
  | "scen_conservative"
  | "scen_base"
  | "scen_optimistic"
  | "rev_wealth"
  | "rev_income"
  | "rev_budget"
  | "rev_actions"
  | "cat_purchase"
  | "cat_sell_hold"
  | "cat_debt_payoff"
  | "cat_allocation"
  | "cat_goal_funding"
  | "cat_loan"
  | "cat_portfolio";

const GLYPH_TONE: Record<WealthGlyphKey, WealthLogoTone> = {
  strategy: "sky",
  alerts: "sand",
  portfolio: "indigo",
  debt: "rose",
  financing: "indigo",
  scenarios: "sky",
  saved_scenarios: "emerald",
  goals: "emerald",
  monthly_review: "sky",
  due_reviews: "sand",
  preferences: "indigo",
  decisions: "sand",
  history: "mint",
  method_cash: "emerald",
  method_stablecoin: "sky",
  method_asset: "indigo",
  method_cheque: "sand",
  method_installment: "rose",
  method_hybrid: "mint",
  strat_avalanche: "rose",
  strat_snowball: "sky",
  strat_schedule: "indigo",
  strat_partial: "emerald",
  strat_hold_usd: "sand",
  vehicle: "sky",
  property: "indigo",
  alert_critical: "rose",
  alert_important: "sand",
  alert_notice: "sky",
  alloc_cash: "emerald",
  alloc_stablecoin: "sky",
  alloc_gold: "amber",
  alloc_growth: "indigo",
  alloc_physical: "mint",
  rebalance: "sky",
  scen_conservative: "sand",
  scen_base: "sky",
  scen_optimistic: "emerald",
  rev_wealth: "sky",
  rev_income: "indigo",
  rev_budget: "emerald",
  rev_actions: "mint",
  cat_purchase: "sky",
  cat_sell_hold: "indigo",
  cat_debt_payoff: "rose",
  cat_allocation: "emerald",
  cat_goal_funding: "mint",
  cat_loan: "amber",
  cat_portfolio: "violet",
};

function renderWealthGlyph(glyph: WealthGlyphKey) {
  switch (glyph) {
    case "strategy":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.1" />
          <path d="M12 4v8l5.6 5.6" />
          <path d="M12 12 6.5 16.5" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
        </>
      );
    case "alerts":
    case "alert_important":
      return (
        <>
          <path d="M12 4.5 3.8 19h16.4L12 4.5Z" fill="currentColor" fillOpacity="0.12" />
          <path d="M12 10v4.2" />
          <circle cx="12" cy="16.8" r="0.8" fill="currentColor" stroke="none" />
        </>
      );
    case "alert_critical":
      return (
        <>
          <polygon points="8.5 3.5 15.5 3.5 20.5 8.5 20.5 15.5 15.5 20.5 8.5 20.5 3.5 15.5 3.5 8.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M12 8.5v4.5" />
          <circle cx="12" cy="16" r="0.9" fill="currentColor" stroke="none" />
        </>
      );
    case "alert_notice":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.1" />
          <path d="M12 11v5" />
          <circle cx="12" cy="8" r="0.9" fill="currentColor" stroke="none" />
        </>
      );
    case "portfolio":
      return (
        <>
          <rect x="4" y="13" width="3.5" height="6" rx="1" fill="currentColor" fillOpacity="0.14" />
          <rect x="10.25" y="9" width="3.5" height="10" rx="1" fill="currentColor" fillOpacity="0.14" />
          <rect x="16.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" fillOpacity="0.14" />
          <path d="m4.5 9.5 5-3.5 4 2 5.5-4" />
        </>
      );
    case "debt":
      return (
        <>
          <path d="M12 3.8 19 6.8v5.2c0 4.3-2.9 7.5-7 8.8-4.1-1.3-7-4.5-7-8.8V6.8l7-3Z" fill="currentColor" fillOpacity="0.12" />
          <path d="M9.5 12h5" />
          <path d="M12 9.5v5" />
        </>
      );
    case "financing":
      return (
        <>
          <rect x="4" y="5.5" width="16" height="13" rx="2.5" fill="currentColor" fillOpacity="0.1" />
          <path d="M8.5 10h7l-2-2M15.5 14h-7l2 2" />
        </>
      );
    case "scenarios":
      return (
        <>
          <path d="M4.5 18.5V5.5M4.5 18.5h15" />
          <path d="M7.5 15c2.5-3.5 4-4.5 6.5-4.5s3.5-2 5-4.5" />
          <path d="M7.5 16c2.5-1 4.5-.5 6.5 1s3.5.5 5-1" strokeDasharray="2.5 2.5" />
          <circle cx="19" cy="6" r="1.5" fill="currentColor" />
        </>
      );
    case "saved_scenarios":
      return (
        <>
          <path d="M12 4.5 4.5 8.5 12 12.5l7.5-4-7.5-4Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m4.5 12.5 7.5 4 7.5-4" />
          <path d="m4.5 16.5 7.5 4 7.5-4" />
        </>
      );
    case "goals":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.1" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </>
      );
    case "monthly_review":
      return (
        <>
          <rect x="4" y="6" width="16" height="14" rx="2.5" fill="currentColor" fillOpacity="0.1" />
          <path d="M4 10.5h16M8.5 4v3M15.5 4v3" />
          <path d="m9.5 15 1.8 1.8 3.5-3.6" />
        </>
      );
    case "due_reviews":
      return (
        <>
          <circle cx="12" cy="12.5" r="7.5" fill="currentColor" fillOpacity="0.11" />
          <path d="M12 8.5v4l2.8 1.8" />
          <path d="M9.5 3.5h5" />
        </>
      );
    case "preferences":
      return (
        <>
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.1" />
          <path d="M9.5 10.5c0-1.4 1.1-2.5 2.5-2.5s2.5 1.1 2.5 2.5c0 1.2-.9 2-1.8 2.4-.5.2-.7.6-.7 1.1" />
          <circle cx="12" cy="16.6" r="0.8" fill="currentColor" stroke="none" />
        </>
      );
    case "decisions":
      return (
        <>
          <path d="M12 4.5a5.5 5.5 0 0 0-3.5 9.7c.6.5 1 1.2 1 2h5c0-.8.4-1.5 1-2A5.5 5.5 0 0 0 12 4.5Z" fill="currentColor" fillOpacity="0.13" />
          <path d="M9.5 19h5M10.5 21h3" />
        </>
      );
    case "history":
      return (
        <>
          <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" />
          <path d="M4.5 4.5V9h4.5" />
          <path d="M12 8.5v4l2.5 1.5" />
        </>
      );
    case "method_cash":
      return (
        <>
          <rect x="4" y="6.5" width="16" height="11" rx="2.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M14.5 12h5.5M4 10h16" />
          <circle cx="16.5" cy="12" r="0.9" fill="currentColor" stroke="none" />
        </>
      );
    case "method_stablecoin":
      return (
        <>
          <ellipse cx="10.5" cy="8.5" rx="5.5" ry="2.5" fill="currentColor" fillOpacity="0.15" />
          <path d="M5 8.5v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4" />
          <path d="M5 12.5v4c0 1.4 2.5 2.5 5.5 2.5 1.5 0 2.9-.3 3.9-.8" />
          <circle cx="17" cy="15.5" r="3.2" fill="currentColor" fillOpacity="0.15" />
        </>
      );
    case "method_asset":
      return (
        <>
          <path d="M12 4.5 4.5 8.5 12 12.5l7.5-4-7.5-4Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m4.5 12.5 7.5 4 7.5-4" />
          <path d="m4.5 16.5 7.5 4 7.5-4" />
        </>
      );
    case "method_cheque":
      return (
        <>
          <rect x="4" y="6" width="16" height="13" rx="2.2" fill="currentColor" fillOpacity="0.12" />
          <path d="M4 10.5h16M8.5 4v3M15.5 4v3" />
          <path d="M8 14.5h4.5M14.5 14.5h2" />
        </>
      );
    case "method_installment":
      return (
        <>
          <rect x="3.8" y="6.5" width="16.4" height="11" rx="2.2" fill="currentColor" fillOpacity="0.12" />
          <path d="M3.8 10.5h16.4" />
          <path d="M7.5 14.2h4" />
        </>
      );
    case "method_hybrid":
      return (
        <>
          <circle cx="8" cy="8.5" r="3" fill="currentColor" fillOpacity="0.14" />
          <circle cx="16" cy="15.5" r="3" fill="currentColor" fillOpacity="0.14" />
          <path d="M11 8.5h4.5a2 2 0 0 1 2 2v1M13 15.5H8.5a2 2 0 0 1-2-2v-1" />
        </>
      );
    case "strat_avalanche":
      return (
        <>
          <path d="m4 18.5 5.5-9.5 3.5 5 2.5-3.5L20 18.5H4Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M15.5 6.5 18 9M18 6.5 15.5 9" />
        </>
      );
    case "strat_snowball":
      return (
        <>
          <circle cx="9" cy="14.5" r="4.5" fill="currentColor" fillOpacity="0.14" />
          <circle cx="15.5" cy="9.5" r="3" fill="currentColor" fillOpacity="0.14" />
          <path d="m17.5 5 1.5 1.5" />
        </>
      );
    case "strat_schedule":
      return (
        <>
          <rect x="4" y="6" width="16" height="14" rx="2.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M4 10.5h16M8.5 4v3M15.5 4v3" />
          <circle cx="12" cy="15" r="1.5" fill="currentColor" />
        </>
      );
    case "strat_partial":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.12" />
          <path d="m9 12.2 2.1 2.1 4-4.2" />
        </>
      );
    case "strat_hold_usd":
      return (
        <>
          <path d="M12 3.8 19 6.8v5.2c0 4.3-2.9 7.5-7 8.8-4.1-1.3-7-4.5-7-8.8V6.8l7-3Z" fill="currentColor" fillOpacity="0.13" />
          <path d="M12 8.2v7.6M14 9.8c0-.8-.9-1.3-2-1.3s-2 .5-2 1.3c0 1.8 4 1 4 2.8 0 .8-.9 1.4-2 1.4s-2-.6-2-1.4" />
        </>
      );
    case "vehicle":
      return (
        <>
          <path d="M5 14l1.6-4.5A2 2 0 0 1 8.5 8h7a2 2 0 0 1 1.9 1.5L19 14v3.5H5V14Z" fill="currentColor" fillOpacity="0.14" />
          <circle cx="8" cy="17.5" r="1.5" />
          <circle cx="16" cy="17.5" r="1.5" />
        </>
      );
    case "property":
      return (
        <>
          <path d="M4.5 11.5 12 5l7.5 6.5" />
          <path d="M6.5 10.5V19h11v-8.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M10 19v-4.5h4V19" />
        </>
      );
    case "alloc_cash":
      return (
        <>
          <rect x="4" y="6.5" width="16" height="11" rx="2.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M4 10.5h16M15 14h2.5" />
        </>
      );
    case "alloc_stablecoin":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.12" />
          <path d="M12 7v10M14.5 9.5c0-1.1-1.1-1.8-2.5-1.8s-2.5.7-2.5 1.8c0 2.2 5 1.4 5 3.6 0 1.1-1.1 1.9-2.5 1.9s-2.5-.8-2.5-1.9" />
        </>
      );
    case "alloc_gold":
      return (
        <>
          <path d="M6.5 17.5h11l-1.6-4.5H8.1l-1.6 4.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.8 11.5h6.4L14 7.5h-4l-1.2 4Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M5 17.5h14" />
        </>
      );
    case "alloc_growth":
      return (
        <>
          <path d="M4.5 17.5 9.5 12l3.5 3 6.5-7.5" />
          <path d="M15.5 7.5h4v4" />
          <path d="M4.5 17.5h15v2H4.5z" fill="currentColor" fillOpacity="0.12" stroke="none" />
        </>
      );
    case "alloc_physical":
      return (
        <>
          <path d="M4.5 11.5 12 5l7.5 6.5" />
          <path d="M6.5 10.5V19h11v-8.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M10 19v-4.5h4V19" />
        </>
      );
    case "rebalance":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.1" />
          <path d="M8.5 9.5h7l-2-2M15.5 14.5h-7l2 2" />
        </>
      );
    case "scen_conservative":
      return (
        <>
          <path d="M12 3.8 19 6.8v5.2c0 4.3-2.9 7.5-7 8.8-4.1-1.3-7-4.5-7-8.8V6.8l7-3Z" fill="currentColor" fillOpacity="0.13" />
          <path d="m9.2 12.2 2 2 3.8-4" />
        </>
      );
    case "scen_base":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.1" />
          <path d="M7.5 12h9M13.5 9l3 3-3 3" />
        </>
      );
    case "scen_optimistic":
      return (
        <>
          <path d="M4.5 17 10 11.5l3.5 3L19.5 7.5" />
          <path d="M15.5 7.5h4v4" />
          <circle cx="19.5" cy="7.5" r="1.4" fill="currentColor" />
        </>
      );
    case "rev_wealth":
      return (
        <>
          <rect x="4" y="5.5" width="16" height="13" rx="2.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M8 14.5v-3M12 14.5V9.5M16 14.5v-5" />
        </>
      );
    case "rev_income":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.1" />
          <path d="M12 8v8M9 11l3-3 3 3" />
        </>
      );
    case "rev_budget":
      return (
        <>
          <rect x="5" y="4.5" width="14" height="15" rx="2.5" fill="currentColor" fillOpacity="0.11" />
          <path d="M8.5 9.5h7M8.5 13h4.5M8.5 16.5h5.5" />
        </>
      );
    case "rev_actions":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.12" />
          <path d="m9 12.2 2 2 4-4.2" />
        </>
      );
    case "cat_purchase":
      return (
        <>
          <path d="M6.5 8.5h11l-1.2 10.5H7.7L6.5 8.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.2 8.5V7a2.8 2.8 0 0 1 5.6 0v1.5" />
          <path d="M10 13h4" />
        </>
      );
    case "cat_sell_hold":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.11" />
          <path d="M8.5 9.5h7l-2-2M15.5 14.5h-7l2 2" />
        </>
      );
    case "cat_debt_payoff":
      return (
        <>
          <path d="M12 4 19 7v5c0 4.2-2.9 7.3-7 8.5-4.1-1.2-7-4.3-7-8.5V7l7-3Z" fill="currentColor" fillOpacity="0.13" />
          <path d="m9.5 12.2 1.8 1.8 3.4-3.6" />
        </>
      );
    case "cat_allocation":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.12" />
          <path d="M12 4v8h8" />
          <path d="M12 12 6.8 17.2" />
        </>
      );
    case "cat_goal_funding":
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.11" />
          <circle cx="12" cy="12" r="4.3" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" />
        </>
      );
    case "cat_loan":
      return (
        <>
          <path d="M4.5 10 12 5l7.5 5H4.5Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M6.5 10v6.5M10.2 10v6.5M13.8 10v6.5M17.5 10v6.5" />
          <path d="M4 18.5h16" />
        </>
      );
    case "cat_portfolio":
      return (
        <>
          <rect x="4.5" y="13" width="3.5" height="6" rx="1" fill="currentColor" fillOpacity="0.15" />
          <rect x="10.25" y="9" width="3.5" height="10" rx="1" fill="currentColor" fillOpacity="0.15" />
          <rect x="16" y="5.5" width="3.5" height="13.5" rx="1" fill="currentColor" fillOpacity="0.15" />
          <path d="m4.5 9.5 5-3.5 4 2 5.5-4" />
        </>
      );
  }
}

export function WealthHubLogo({
  glyph,
  tone,
  size = 40,
  className = "",
}: {
  glyph: WealthGlyphKey;
  tone?: WealthLogoTone;
  size?: number;
  className?: string;
}) {
  const resolvedTone = tone ?? GLYPH_TONE[glyph];
  const p = TONES[resolvedTone];
  const iconPx = Math.round(size * 0.5);

  const squircleRadius = size <= 28 ? 8 : Math.round(size * 0.3);
  const logoShadow = `0 0 0 1px ${p.ring}, inset 0 1px 0 rgba(255,255,255,0.82), 0 4px 10px -6px ${p.ring}`;

  if (glyph === "property" || glyph === "alloc_physical") {
    return (
      <span
        className={`tw-circle-logo ${className}`}
        style={{
          width: size,
          height: size,
          borderRadius: squircleRadius,
          background: p.bg,
          color: p.ink,
          boxShadow: logoShadow,
          overflow: "hidden",
        }}
        aria-hidden="true"
      >
        <RealEstateMark size={Math.round(size * 0.9)} plate="transparent" ink={p.ink} />
      </span>
    );
  }

  return (
    <span
      className={`tw-circle-logo ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: squircleRadius,
        background: p.bg,
        color: p.ink,
        boxShadow: logoShadow,
      }}
      aria-hidden="true"
    >
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {renderWealthGlyph(glyph)}
      </svg>
    </span>
  );
}
