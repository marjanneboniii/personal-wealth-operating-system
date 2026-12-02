"use client";

import React from "react";

export type LogoTone = "mint" | "cyan" | "slate" | "sand" | "rose";

interface TonePalette {
  bg: string;
  ink: string;
}

/**
 * Tavazon Assistant Dashboard Circular Pastel Line-Icon Palette:
 * Matches the exact calm colors of the Assistant Dashboard (Signal Mint, Ice Cyan,
 * Cool Slate, Warm Clay, Soft Blush) — ZERO yellow/gold, ZERO purple, ZERO dark green.
 */
const TONES: Record<LogoTone, TonePalette> = {
  mint: { bg: "#e6faf4", ink: "#0f7e6c" },
  cyan: { bg: "#e5f7fb", ink: "#0e7490" },
  slate: { bg: "#eef1f5", ink: "#2b3a4a" },
  sand: { bg: "#f5ebe4", ink: "#8b4c24" },
  rose: { bg: "#fdeced", ink: "#b4232c" },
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
  | "travel"
  | "home"
  | "bag"
  | "gift";

export function resolvePresetVisual(title: string, category?: string): { glyph: GlyphKey; tone: LogoTone } {
  const t = (title || "").trim();

  if (t.includes("لوستر") || t.includes("چراغ") || t.includes("نور")) return { glyph: "chandelier", tone: "sand" };
  if (t.includes("اتو")) return { glyph: "iron", tone: "cyan" };
  if (t.includes("بخاری") || t.includes("گرمایشی") || t.includes("شوفاژ")) return { glyph: "heater", tone: "sand" };
  if (t.includes("جارو")) return { glyph: "vacuum", tone: "cyan" };
  if (t.includes("پرده")) return { glyph: "curtain", tone: "mint" };
  if (t.includes("کنسول") || t.includes("آینه")) return { glyph: "console", tone: "slate" };
  if (t.includes("کافه") || t.includes("قهوه") || t.includes("اسپرسو")) return { glyph: "coffee", tone: "sand" };
  if (t.includes("خواب") || t.includes("تخت")) return { glyph: "bed", tone: "slate" };
  if (t.includes("جاکفشی") || t.includes("کفش")) return { glyph: "shoe", tone: "slate" };
  if (t.includes("حلقه") || t.includes("نشان") || t.includes("عقد") || t.includes("ازدواج")) return { glyph: "ring", tone: "rose" };
  if (t.includes("طلا") || t.includes("سکه") || t.includes("سرویس طلا")) return { glyph: "gold_set", tone: "mint" };
  if (t.includes("کت") || t.includes("لباس") || t.includes("رگال") || t.includes("چمدان")) return { glyph: "suit", tone: "slate" };
  if (t.includes("گوشی") || t.includes("لپ‌تاپ") || t.includes("لپ تاپ") || t.includes("موبایل") || t.includes("تبلت")) {
    return { glyph: "digital", tone: "cyan" };
  }
  if (t.includes("عکاسی") || t.includes("آتلیه") || t.includes("فیلم") || t.includes("محضر")) return { glyph: "camera", tone: "slate" };
  if (t.includes("گل")) return { glyph: "flower", tone: "rose" };
  if (t.includes("تالار") || t.includes("سالن")) return { glyph: "hall", tone: "mint" };
  if (t.includes("شام") || t.includes("شیرینی") || t.includes("پذیرایی")) return { glyph: "dining", tone: "sand" };
  if (t.includes("آرایش") || t.includes("گریم")) return { glyph: "makeup", tone: "rose" };
  if (t.includes("خودرو") || t.includes("ماشین") || t.includes("موتور")) return { glyph: "car", tone: "slate" };
  if (t.includes("سفر") || t.includes("مسافرت") || t.includes("بلیت") || t.includes("هتل")) return { glyph: "travel", tone: "cyan" };
  if (t.includes("خرید")) return { glyph: "bag", tone: "sand" };

  switch (category) {
    case "home":
      return { glyph: "home", tone: "cyan" };
    case "ceremony":
      return { glyph: "ring", tone: "rose" };
    case "wedding":
      return { glyph: "gold_set", tone: "mint" };
    case "gold":
      return { glyph: "gold_set", tone: "mint" };
    case "apparel":
      return { glyph: "suit", tone: "slate" };
    case "digital":
      return { glyph: "digital", tone: "cyan" };
    case "transport":
      return { glyph: "car", tone: "slate" };
    default:
      return { glyph: "bag", tone: "slate" };
  }
}

/** Clean 24×24 geometric outline icons (1.75px stroke, Lucide/Tavazon style) */
function renderGlyph(glyph: GlyphKey) {
  switch (glyph) {
    case "chandelier":
      return (
        <>
          <path d="M12 3v5" />
          <path d="M6 14a6 6 0 0 1 12 0" />
          <path d="M12 8v7" />
          <circle cx="6" cy="16.5" r="2" />
          <circle cx="12" cy="17.5" r="2" />
          <circle cx="18" cy="16.5" r="2" />
        </>
      );
    case "iron":
      return (
        <>
          <path d="M7 9h8a4 4 0 0 1 4 4v4H5c0-3.2 2.2-5 5.5-5H19" />
          <path d="M8 20h1M12 20h1M16 20h1" />
        </>
      );
    case "heater":
      return (
        <>
          <rect x="4" y="7" width="16" height="11" rx="2.5" />
          <path d="M12 10.2c1.2 1.3 1.7 2.3 1.7 3.2a1.7 1.7 0 1 1-3.4 0c0-.9.5-1.9 1.7-3.2Z" />
          <path d="M7.5 18v2M16.5 18v2" />
        </>
      );
    case "vacuum":
      return (
        <>
          <rect x="4" y="12" width="9" height="6" rx="3" />
          <circle cx="7" cy="18.5" r="1.5" />
          <path d="M13 14.5c2.5 0 3.5-2 3.5-5V6.5h2" />
          <path d="M18.5 10v8.5M16.5 18.5h4" />
        </>
      );
    case "curtain":
      return (
        <>
          <path d="M4 5h16" />
          <path d="M6 5v14c2.2-1.5 3.5-4.2 3.5-8V5" />
          <path d="M18 5v14c-2.2-1.5-3.5-4.2-3.5-8V5" />
        </>
      );
    case "console":
      return (
        <>
          <ellipse cx="12" cy="8.5" rx="3.5" ry="4.5" />
          <rect x="5" y="15" width="14" height="3.5" rx="1" />
          <path d="M7 18.5V21M17 18.5V21" />
        </>
      );
    case "coffee":
      return (
        <>
          <path d="M5 10h10v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-5Z" />
          <path d="M15 11.5h2a2 2 0 0 1 0 4h-2" />
          <path d="M8.5 7V5.5M11.5 7V5.5" />
        </>
      );
    case "bed":
      return (
        <>
          <path d="M4 13h16v5H4z" />
          <path d="M5 13V9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4" />
          <path d="M5 18v2.5M19 18v2.5" />
        </>
      );
    case "shoe":
      return (
        <>
          <rect x="5" y="5" width="14" height="14" rx="2" />
          <path d="M5 12h14M10 8.5h4M10 15.5h4" />
        </>
      );
    case "ring":
      return (
        <>
          <circle cx="12" cy="14.5" r="5" />
          <path d="M9.5 6.5 12 4l2.5 2.5L12 9.5 9.5 6.5Z" />
        </>
      );
    case "gold_set":
      return (
        <>
          <path d="M6 6.5c0 4.5 2.7 7.5 6 7.5s6-3 6-7.5" />
          <path d="M12 14l2.8 3-2.8 3-2.8-3 2.8-3Z" />
        </>
      );
    case "suit":
      return (
        <>
          <path d="M8.5 5 12 7.5 15.5 5 19 8l-2 3-1.5-1v9h-7v-9L7 11 5 8l3.5-3Z" />
          <path d="M12 7.5V19" />
        </>
      );
    case "digital":
      return (
        <>
          <rect x="4" y="6" width="11" height="8" rx="1.5" />
          <path d="M3 16.5h11" />
          <rect x="15" y="9" width="5.5" height="9.5" rx="1.3" />
        </>
      );
    case "camera":
      return (
        <>
          <path d="M5 8.5h2.5L9 6.5h6l1.5 2H19a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6.5a2 2 0 0 1 2-2Z" />
          <circle cx="12" cy="13.5" r="2.8" />
        </>
      );
    case "flower":
      return (
        <>
          <circle cx="12" cy="9.5" r="2" />
          <path d="M12 7.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
          <path d="M14 9.5a2 2 0 1 0 3.5-1.2" />
          <path d="M10 9.5a2 2 0 1 1-3.5-1.2" />
          <path d="M12 11.5V20M12 16c2 0 3-1 3.5-2.2" />
        </>
      );
    case "hall":
      return (
        <>
          <path d="M5 19v-7a7 7 0 0 1 14 0v7" />
          <path d="M9.5 19v-4.5a2.5 2.5 0 0 1 5 0V19" />
          <path d="M3.5 19h17" />
        </>
      );
    case "dining":
      return (
        <>
          <path d="M5 16h14a7 7 0 0 0-14 0Z" />
          <path d="M12 7v2M4 19h16" />
        </>
      );
    case "makeup":
      return (
        <>
          <ellipse cx="12" cy="10" rx="4.2" ry="5" />
          <path d="M12 15v5M9.5 20h5" />
        </>
      );
    case "car":
      return (
        <>
          <path d="M5 14l1.5-4.5A2 2 0 0 1 8.4 8h7.2a2 2 0 0 1 1.9 1.5L19 14v3.5H5V14Z" />
          <circle cx="8" cy="17.5" r="1.5" />
          <circle cx="16" cy="17.5" r="1.5" />
        </>
      );
    case "travel":
      return (
        <>
          <rect x="5" y="8" width="14" height="11" rx="2" />
          <path d="M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2" />
          <path d="M9 8v11M15 8v11" />
        </>
      );
    case "home":
      return (
        <>
          <path d="M4.5 11.5 12 5l7.5 6.5" />
          <path d="M6.5 10.5V19h11v-8.5" />
          <path d="M10 19v-4.5h4V19" />
        </>
      );
    case "bag":
      return (
        <>
          <path d="M6.5 9h11l-1 10.5h-9L6.5 9Z" />
          <path d="M9.5 9V7.5a2.5 2.5 0 0 1 5 0V9" />
        </>
      );
    default:
      return (
        <>
          <rect x="5" y="9.5" width="14" height="10" rx="1.8" />
          <path d="M12 9.5v10M5 13.5h14" />
          <path d="M12 9.5c-.8-2.3-3-2.5-3.4-1S10 9.5 12 9.5Zm0 0c.8-2.3 3-2.5 3.4-1S14 9.5 12 9.5Z" />
        </>
      );
  }
}

export function PresetItemLogo({
  title,
  category,
  size = 42,
  className = "",
}: {
  title: string;
  category?: string;
  size?: number;
  className?: string;
}) {
  const { glyph, tone } = resolvePresetVisual(title, category);
  const p = TONES[tone];
  const iconPx = Math.round(size * 0.48);

  return (
    <span
      className={`cl-item-logo cl-tone-${tone} ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: p.bg,
        color: p.ink,
      }}
      aria-hidden="true"
    >
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {renderGlyph(glyph)}
      </svg>
    </span>
  );
}

export function PlannerTabLogo({
  tab,
  size = 38,
}: {
  tab: "coverage" | "installments" | "purchases" | "scenarios";
  size?: number;
}) {
  const toneMap: Record<typeof tab, LogoTone> = {
    coverage: "mint",
    installments: "slate",
    purchases: "cyan",
    scenarios: "sand",
  };
  const p = TONES[toneMap[tab]];
  const iconPx = Math.round(size * 0.48);

  return (
    <span
      className={`cl-tab-logo cl-tone-${toneMap[tab]}`}
      style={{
        width: size,
        height: size,
        backgroundColor: p.bg,
        color: p.ink,
      }}
      aria-hidden="true"
    >
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {tab === "coverage" && (
          <>
            <path d="M12 4 19 7v5c0 4.2-2.9 7.5-7 8.8-4.1-1.3-7-4.6-7-8.8V7l7-3Z" />
            <path d="m9.2 12.2 2 2 3.8-4" />
          </>
        )}
        {tab === "installments" && (
          <>
            <rect x="4" y="6" width="16" height="14" rx="2.5" />
            <path d="M4 10.5h16M8.5 4v3M15.5 4v3" />
            <path d="M8.5 14.5h3M14 14.5h1.5" />
          </>
        )}
        {tab === "purchases" && (
          <>
            <path d="M6.5 9h11l-1 10.5h-9L6.5 9Z" />
            <path d="M9.5 9V7.5a2.5 2.5 0 0 1 5 0V9" />
          </>
        )}
        {tab === "scenarios" && (
          <>
            <path d="M4.5 18.5V6.5M4.5 18.5h15" />
            <path d="m7.5 15 3.5-3.5 2.8 2.2 4.7-5.2" />
          </>
        )}
      </svg>
    </span>
  );
}
