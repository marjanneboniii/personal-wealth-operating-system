"use client";

import React from "react";

export type LogoTone = "mint" | "cobalt" | "amber" | "terracotta" | "rose" | "cyan" | "emerald";

interface TonePalette {
  bg: string;
  border: string;
  stroke: string;
  fill: string;
  accent: string;
}

const TONES: Record<LogoTone, TonePalette> = {
  mint: {
    bg: "#f0fdfa",
    border: "#5eead4",
    stroke: "#0f766e",
    fill: "#ccfbf1",
    accent: "#14b8a6",
  },
  cobalt: {
    bg: "#eff6ff",
    border: "#93c5fd",
    stroke: "#1d4ed8",
    fill: "#dbeafe",
    accent: "#3b82f6",
  },
  amber: {
    bg: "#fffbeb",
    border: "#fcd34d",
    stroke: "#b45309",
    fill: "#fef3c7",
    accent: "#f59e0b",
  },
  terracotta: {
    bg: "#fff7ed",
    border: "#fdba74",
    stroke: "#c2410c",
    fill: "#ffedd5",
    accent: "#f97316",
  },
  rose: {
    bg: "#fff1f2",
    border: "#fda4af",
    stroke: "#be123c",
    fill: "#ffe4e6",
    accent: "#f43f5e",
  },
  cyan: {
    bg: "#ecfeff",
    border: "#67e8f9",
    stroke: "#0e7490",
    fill: "#cffafe",
    accent: "#06b6d4",
  },
  emerald: {
    bg: "#f0fdf4",
    border: "#86efac",
    stroke: "#15803d",
    fill: "#dcfce7",
    accent: "#22c55e",
  },
};

type GlyphKey =
  | "chandelier"
  | "iron"
  | "heater"
  | "vacuum"
  | "curtain"
  | "console"
  | "coffee"
  | "bed"
  | "shoe"
  | "ring"
  | "gold_set"
  | "suit"
  | "digital"
  | "camera"
  | "flower"
  | "hall"
  | "dining"
  | "makeup"
  | "car"
  | "home"
  | "gift";

export function resolvePresetVisual(title: string, category?: string): { glyph: GlyphKey; tone: LogoTone } {
  const t = (title || "").trim();

  if (t.includes("لوستر") || t.includes("چراغ") || t.includes("نور")) return { glyph: "chandelier", tone: "amber" };
  if (t.includes("اتو")) return { glyph: "iron", tone: "cyan" };
  if (t.includes("بخاری") || t.includes("گرمایشی") || t.includes("شوفاژ")) return { glyph: "heater", tone: "terracotta" };
  if (t.includes("جارو")) return { glyph: "vacuum", tone: "cobalt" };
  if (t.includes("پرده")) return { glyph: "curtain", tone: "mint" };
  if (t.includes("کنسول") || t.includes("آینه")) return { glyph: "console", tone: "emerald" };
  if (t.includes("کافه") || t.includes("قهوه") || t.includes("اسپرسو")) return { glyph: "coffee", tone: "terracotta" };
  if (t.includes("خواب") || t.includes("تخت")) return { glyph: "bed", tone: "cyan" };
  if (t.includes("جاکفشی") || t.includes("کفش")) return { glyph: "shoe", tone: "amber" };
  if (t.includes("حلقه") || t.includes("نشان")) return { glyph: "ring", tone: "rose" };
  if (t.includes("طلا") || t.includes("سکه") || t.includes("سرویس طلا")) return { glyph: "gold_set", tone: "amber" };
  if (t.includes("کت") || t.includes("لباس") || t.includes("رگال") || t.includes("چمدان")) return { glyph: "suit", tone: "cobalt" };
  if (t.includes("گوشی") || t.includes("لپ‌تاپ") || t.includes("لپ تاپ") || t.includes("موبایل") || t.includes("تبلت")) {
    return { glyph: "digital", tone: "cyan" };
  }
  if (t.includes("عکاسی") || t.includes("آتلیه") || t.includes("فیلم") || t.includes("محضر")) return { glyph: "camera", tone: "cobalt" };
  if (t.includes("گل")) return { glyph: "flower", tone: "rose" };
  if (t.includes("تالار") || t.includes("سالن")) return { glyph: "hall", tone: "mint" };
  if (t.includes("شام") || t.includes("شیرینی") || t.includes("پذیرایی")) return { glyph: "dining", tone: "terracotta" };
  if (t.includes("آرایش") || t.includes("گریم")) return { glyph: "makeup", tone: "rose" };
  if (t.includes("خودرو") || t.includes("ماشین") || t.includes("موتور")) return { glyph: "car", tone: "cobalt" };

  switch (category) {
    case "home":
      return { glyph: "home", tone: "mint" };
    case "ceremony":
      return { glyph: "ring", tone: "rose" };
    case "wedding":
      return { glyph: "gold_set", tone: "amber" };
    case "gold":
      return { glyph: "gold_set", tone: "amber" };
    case "apparel":
      return { glyph: "suit", tone: "cobalt" };
    case "digital":
      return { glyph: "digital", tone: "cyan" };
    case "transport":
      return { glyph: "car", tone: "cobalt" };
    default:
      return { glyph: "gift", tone: "emerald" };
  }
}

function renderGlyph(glyph: GlyphKey, p: TonePalette) {
  switch (glyph) {
    case "chandelier":
      return (
        <>
          <line x1="16" y1="5" x2="16" y2="12" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
          <path d="M9 17c0-3 3-5 7-5s7 2 7 5" fill="none" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
          <path d="M16 12v7" stroke={p.stroke} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="9" cy="19.5" r="2.6" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" />
          <circle cx="16" cy="21.5" r="2.8" fill={p.accent} fillOpacity="0.35" stroke={p.stroke} strokeWidth="1.8" />
          <circle cx="23" cy="19.5" r="2.6" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" />
          <path d="M13.5 7.5h5" stroke={p.accent} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case "iron":
      return (
        <>
          <path d="M9 12h9a4 4 0 0 1 4 4v5H7.5c0-4 2.5-6.5 6.5-6.5h7.5" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="7.5" y1="21" x2="23" y2="21" stroke={p.stroke} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M11 24.5h1.5M15 24.5h1.5M19 24.5h1.5" stroke={p.accent} strokeWidth="2" strokeLinecap="round" />
          <path d="M11 9.5c.8-1 2-.5 2.5-1.5" stroke={p.accent} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case "heater":
      return (
        <>
          <rect x="6" y="10" width="20" height="14" rx="3.5" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" />
          <path d="M16 13.2c1.8 1.9 2.4 3.4 2.4 4.6a2.4 2.4 0 1 1-4.8 0c0-1.2.6-2.7 2.4-4.6Z" fill={p.accent} fillOpacity="0.45" stroke={p.stroke} strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="10" y1="14" x2="10" y2="20" stroke={p.stroke} strokeWidth="1.7" strokeLinecap="round" />
          <line x1="22" y1="14" x2="22" y2="20" stroke={p.stroke} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M10 24v2M22 24v2" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case "vacuum":
      return (
        <>
          <rect x="7" y="14" width="11" height="8" rx="4" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" />
          <circle cx="10.5" cy="22.5" r="2" fill="#fff" stroke={p.stroke} strokeWidth="1.7" />
          <path d="M18 17c3 0 4.5-2.5 4.5-6.5V8.5h2.5" fill="none" stroke={p.stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22.5 23h4.5" stroke={p.accent} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="24.7" y1="13" x2="24.7" y2="23" stroke={p.stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case "curtain":
      return (
        <>
          <line x1="6" y1="8" x2="26" y2="8" stroke={p.stroke} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M8 8v16c2.8-2 4.5-5.5 4.5-10V8" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M24 8v16c-2.8-2-4.5-5.5-4.5-10V8" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8 16.5h3.8M20.2 16.5H24" stroke={p.accent} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case "console":
      return (
        <>
          <ellipse cx="16" cy="11.5" rx="4.5" ry="5.5" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" />
          <path d="M14.2 9.5l2.8 2.8" stroke={p.accent} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="7" y="19" width="18" height="4.5" rx="1.5" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" />
          <path d="M9.5 23.5v3M22.5 23.5v3" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case "coffee":
      return (
        <>
          <path d="M8 13h12v7a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5v-7Z" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M20 14.5h2.2a2.5 2.5 0 0 1 0 5H20" fill="none" stroke={p.stroke} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M11.5 9.5c0-1 .8-1.5.8-2.5M15.5 9.5c0-1 .8-1.5.8-2.5" stroke={p.accent} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case "bed":
      return (
        <>
          <path d="M6 16h20v6H6z" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M7 16v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5" fill="none" stroke={p.stroke} strokeWidth="1.8" />
          <rect x="9.5" y="12.5" width="5" height="3.5" rx="1.2" fill={p.accent} fillOpacity="0.35" stroke={p.stroke} strokeWidth="1.5" />
          <rect x="17.5" y="12.5" width="5" height="3.5" rx="1.2" fill={p.accent} fillOpacity="0.35" stroke={p.stroke} strokeWidth="1.5" />
          <path d="M7 22v3M25 22v3" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case "shoe":
      return (
        <>
          <rect x="7" y="8" width="18" height="16" rx="2.5" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" />
          <line x1="7" y1="16" x2="25" y2="16" stroke={p.stroke} strokeWidth="1.7" />
          <line x1="13.5" y1="12" x2="18.5" y2="12" stroke={p.accent} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="13.5" y1="20" x2="18.5" y2="20" stroke={p.accent} strokeWidth="2.2" strokeLinecap="round" />
        </>
      );
    case "ring":
      return (
        <>
          <circle cx="16" cy="18.5" r="6.5" fill={p.fill} stroke={p.stroke} strokeWidth="2.1" />
          <polygon points="16,6 19.5,9.8 16,12.5 12.5,9.8" fill={p.accent} fillOpacity="0.4" stroke={p.stroke} strokeWidth="1.7" strokeLinejoin="round" />
        </>
      );
    case "gold_set":
      return (
        <>
          <path d="M8.5 9c0 5.5 3.4 9.5 7.5 9.5s7.5-4 7.5-9.5" fill="none" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
          <polygon points="16,18 19.5,22 16,26 12.5,22" fill={p.accent} fillOpacity="0.45" stroke={p.stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="11" cy="15.5" r="1.4" fill={p.accent} />
          <circle cx="21" cy="15.5" r="1.4" fill={p.accent} />
        </>
      );
    case "suit":
      return (
        <>
          <path d="M11 8l5 3.5L21 8l4 3.5-2.5 3.5-1.5-1V24H11V14l-1.5 1L7 11.5 11 8Z" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16 11.5v12.5" stroke={p.accent} strokeWidth="1.7" strokeLinecap="round" />
        </>
      );
    case "digital":
      return (
        <>
          <rect x="6.5" y="9" width="13.5" height="10" rx="2" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" />
          <line x1="5" y1="21.5" x2="18.5" y2="21.5" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
          <rect x="18.5" y="12.5" width="7" height="12" rx="1.8" fill="#fff" stroke={p.stroke} strokeWidth="1.8" />
          <circle cx="22" cy="22" r="0.9" fill={p.accent} />
        </>
      );
    case "camera":
      return (
        <>
          <path d="M7 12.5h3l1.5-2.5h9l1.5 2.5h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="16" cy="18.2" r="3.4" fill={p.accent} fillOpacity="0.35" stroke={p.stroke} strokeWidth="1.8" />
        </>
      );
    case "flower":
      return (
        <>
          <circle cx="16" cy="13" r="2.6" fill={p.accent} fillOpacity="0.5" stroke={p.stroke} strokeWidth="1.6" />
          <circle cx="16" cy="8.5" r="2.2" fill={p.fill} stroke={p.stroke} strokeWidth="1.5" />
          <circle cx="20.2" cy="11.5" r="2.2" fill={p.fill} stroke={p.stroke} strokeWidth="1.5" />
          <circle cx="11.8" cy="11.5" r="2.2" fill={p.fill} stroke={p.stroke} strokeWidth="1.5" />
          <path d="M16 15.8v9.2M16 21c2.5 0 4-1.2 4.5-2.8" stroke={p.stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case "hall":
      return (
        <>
          <path d="M7 24V14a9 9 0 0 1 18 0v10" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M12.5 24v-6a3.5 3.5 0 0 1 7 0v6" fill={p.accent} fillOpacity="0.3" stroke={p.stroke} strokeWidth="1.7" />
          <line x1="5.5" y1="24" x2="26.5" y2="24" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case "dining":
      return (
        <>
          <path d="M7 20h18a9 9 0 0 0-18 0Z" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" strokeLinejoin="round" />
          <circle cx="16" cy="9.5" r="1.6" fill={p.accent} stroke={p.stroke} strokeWidth="1.5" />
          <line x1="6" y1="23" x2="26" y2="23" stroke={p.stroke} strokeWidth="2.1" strokeLinecap="round" />
        </>
      );
    case "makeup":
      return (
        <>
          <ellipse cx="16" cy="13.5" rx="5.5" ry="6.5" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" />
          <path d="M16 20v5.5M12.5 25.5h7" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
          <path d="M22.5 8.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z" fill={p.accent} />
        </>
      );
    case "car":
      return (
        <>
          <path d="M7 18l2-5.5A2 2 0 0 1 10.9 11h10.2a2 2 0 0 1 1.9 1.5L25 18v4H7v-4Z" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" strokeLinejoin="round" />
          <circle cx="11" cy="22" r="2" fill="#fff" stroke={p.stroke} strokeWidth="1.8" />
          <circle cx="21" cy="22" r="2" fill="#fff" stroke={p.stroke} strokeWidth="1.8" />
        </>
      );
    case "home":
      return (
        <>
          <path d="M7 15.5 16 8l9 7.5V24a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 7 24v-8.5Z" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" strokeLinejoin="round" />
          <rect x="13.5" y="18.5" width="5" height="7" rx="1" fill={p.accent} fillOpacity="0.35" stroke={p.stroke} strokeWidth="1.6" />
        </>
      );
    default:
      return (
        <>
          <rect x="7" y="13" width="18" height="12" rx="2" fill={p.fill} stroke={p.stroke} strokeWidth="1.9" />
          <line x1="16" y1="13" x2="16" y2="25" stroke={p.accent} strokeWidth="2" />
          <line x1="7" y1="17.5" x2="25" y2="17.5" stroke={p.stroke} strokeWidth="1.7" />
          <path d="M16 13c-1-3-4-3.5-4.5-1.5S13.5 13 16 13Zm0 0c1-3 4-3.5 4.5-1.5S18.5 13 16 13Z" fill={p.accent} fillOpacity="0.35" stroke={p.stroke} strokeWidth="1.6" />
        </>
      );
  }
}

export function PresetItemLogo({
  title,
  category,
  size = 40,
  className = "",
}: {
  title: string;
  category?: string;
  size?: number;
  className?: string;
}) {
  const { glyph, tone } = resolvePresetVisual(title, category);
  const p = TONES[tone];
  return (
    <span
      className={`cl-item-logo cl-tone-${tone} ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: p.bg,
        borderColor: p.border,
      }}
      aria-hidden="true"
    >
      <svg width={Math.round(size * 0.72)} height={Math.round(size * 0.72)} viewBox="0 0 32 32" fill="none">
        {renderGlyph(glyph, p)}
      </svg>
    </span>
  );
}

export function PlannerTabLogo({
  tab,
  size = 34,
}: {
  tab: "coverage" | "installments" | "purchases" | "scenarios";
  size?: number;
}) {
  const toneMap: Record<typeof tab, LogoTone> = {
    coverage: "mint",
    installments: "rose",
    purchases: "amber",
    scenarios: "cobalt",
  };
  const p = TONES[toneMap[tab]];

  return (
    <span
      className={`cl-tab-logo cl-tone-${toneMap[tab]}`}
      style={{
        width: size,
        height: size,
        backgroundColor: p.bg,
        borderColor: p.border,
      }}
      aria-hidden="true"
    >
      <svg width={Math.round(size * 0.68)} height={Math.round(size * 0.68)} viewBox="0 0 32 32" fill="none">
        {tab === "coverage" && (
          <>
            <path d="M16 5.5 25 9.5v6.8c0 5.3-3.7 9.4-9 10.7-5.3-1.3-9-5.4-9-10.7V9.5L16 5.5Z" fill={p.fill} stroke={p.stroke} strokeWidth="2" strokeLinejoin="round" />
            <path d="M12.2 16.5l2.6 2.6 5.2-5.4" stroke={p.accent} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {tab === "installments" && (
          <>
            <rect x="6" y="8" width="20" height="17" rx="3" fill={p.fill} stroke={p.stroke} strokeWidth="2" />
            <line x1="6" y1="13.5" x2="26" y2="13.5" stroke={p.stroke} strokeWidth="1.8" />
            <path d="M11 6v4M21 6v4" stroke={p.stroke} strokeWidth="2.2" strokeLinecap="round" />
            <rect x="10.5" y="17" width="4.5" height="4" rx="1" fill={p.accent} />
            <line x1="17.5" y1="19" x2="22" y2="19" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {tab === "purchases" && (
          <>
            <path d="M8 12h16l-1.4 13H9.4L8 12Z" fill={p.fill} stroke={p.stroke} strokeWidth="2" strokeLinejoin="round" />
            <path d="M12 12v-1.5a4 4 0 0 1 8 0V12" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
            <circle cx="16" cy="18.5" r="2.2" fill={p.accent} />
          </>
        )}
        {tab === "scenarios" && (
          <>
            <path d="M7 23V11M7 23h18" stroke={p.stroke} strokeWidth="2" strokeLinecap="round" />
            <path d="M10.5 19l4.5-4.5 3.5 2.8 5.5-6.3" fill="none" stroke={p.accent} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="24" cy="11" r="2.2" fill={p.fill} stroke={p.stroke} strokeWidth="1.8" />
          </>
        )}
      </svg>
    </span>
  );
}
