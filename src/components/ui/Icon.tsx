import type { JSX, SVGProps } from "react";

/**
 * PWOS Icon System — 24px grid, 1.65 stroke, round caps/joins.
 * Blended dual-tone navy + pastel backing style for feature/domain icons,
 * cleanly suppressed inside nav items, buttons, and solid pastel badges via CSS.
 */

type PastelTone = "peach" | "rose" | "sky" | "amber" | "lilac" | "slate" | "mint" | "olive";

type BackingSpec = {
  tone: PastelTone;
  shape: "circle" | "rect";
  cx?: number;
  cy?: number;
  r?: number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  rx?: number;
};

const DUOTONE_BACKING: Partial<Record<string, BackingSpec>> = {
  // Expense categories
  car: { tone: "mint", shape: "rect", x: 10.5, y: 7.5, w: 10, h: 9.5, rx: 3.5 },
  food: { tone: "peach", shape: "circle", cx: 14.5, cy: 13.5, r: 6 },
  heart: { tone: "rose", shape: "circle", cx: 14.5, cy: 10.5, r: 5.5 },
  sparkle: { tone: "sky", shape: "circle", cx: 12, cy: 12, r: 6.5 },
  shirt: { tone: "lilac", shape: "rect", x: 9.5, y: 6.5, w: 9.5, h: 11, rx: 3.5 },
  ticket: { tone: "peach", shape: "rect", x: 10, y: 7.5, w: 10, h: 9, rx: 3 },
  phone: { tone: "sky", shape: "rect", x: 9.5, y: 5, w: 8.5, h: 13.5, rx: 3.2 },
  bag: { tone: "rose", shape: "rect", x: 9.5, y: 8.5, w: 9.5, h: 10.5, rx: 3.2 },
  users: { tone: "sky", shape: "circle", cx: 14, cy: 10.5, r: 6 },
  shield: { tone: "mint", shape: "circle", cx: 14, cy: 12, r: 6 },
  book: { tone: "rose", shape: "rect", x: 10, y: 5, w: 9, h: 13.5, rx: 3 },
  briefcase: { tone: "slate", shape: "rect", x: 9.5, y: 8.5, w: 10.5, h: 9.5, rx: 3.2 },
  receipt: { tone: "amber", shape: "rect", x: 10, y: 5, w: 8.5, h: 13, rx: 3 },
  gift: { tone: "rose", shape: "rect", x: 9.5, y: 8.5, w: 10, h: 10, rx: 3.2 },
  ring: { tone: "amber", shape: "circle", cx: 13.5, cy: 13.5, r: 5.8 },
  plane: { tone: "sky", shape: "circle", cx: 14.5, cy: 10.5, r: 6 },
  hammer: { tone: "olive", shape: "circle", cx: 14, cy: 10, r: 5.5 },

  // Dedicated expense category groups
  "cat-kitchen": { tone: "peach", shape: "rect", x: 9.5, y: 9.5, w: 10.5, h: 9.5, rx: 3.5 },
  "cat-electric": { tone: "amber", shape: "circle", cx: 14, cy: 10.5, r: 6 },
  "cat-digital": { tone: "sky", shape: "rect", x: 9, y: 5.5, w: 11, h: 10, rx: 3.2 },
  "cat-hygiene": { tone: "mint", shape: "rect", x: 9.5, y: 8.5, w: 8.5, h: 11, rx: 3.2 },
  "cat-beauty": { tone: "rose", shape: "circle", cx: 14.5, cy: 11.5, r: 5.8 },
  "cat-health": { tone: "mint", shape: "rect", x: 8.5, y: 5.5, w: 11.5, h: 12, rx: 3.8 },
  "cat-telecom": { tone: "sky", shape: "circle", cx: 14.5, cy: 11, r: 6 },
  "cat-finance": { tone: "lilac", shape: "circle", cx: 14, cy: 11.5, r: 6 },
  "cat-education": { tone: "slate", shape: "circle", cx: 14, cy: 11.5, r: 6 },
  "cat-misc": { tone: "olive", shape: "rect", x: 9.5, y: 8.5, w: 10.5, h: 10.5, rx: 3.5 },
  "cat-bills": { tone: "peach", shape: "rect", x: 9.5, y: 5, w: 9.5, h: 13.5, rx: 3 },
  "cat-pet": { tone: "olive", shape: "circle", cx: 13.5, cy: 13, r: 5.8 },
  "cat-sport": { tone: "mint", shape: "circle", cx: 14.5, cy: 12, r: 5.8 },
  "cat-coffee": { tone: "peach", shape: "circle", cx: 12.5, cy: 13, r: 5.8 },
  "cat-baby": { tone: "rose", shape: "circle", cx: 14, cy: 11.5, r: 5.8 },
  "cat-garden": { tone: "mint", shape: "circle", cx: 14.5, cy: 11.5, r: 5.8 },
  "cat-music": { tone: "lilac", shape: "circle", cx: 14.5, cy: 12, r: 5.8 },
  "cat-travel": { tone: "sky", shape: "rect", x: 9.5, y: 7.5, w: 9.5, h: 11, rx: 3.2 },
  "cat-jewelry": { tone: "amber", shape: "circle", cx: 13.5, cy: 10.5, r: 5.8 },
  "cat-camera": { tone: "slate", shape: "rect", x: 9, y: 7.5, w: 11.5, h: 11, rx: 3.5 },
  "cat-tools": { tone: "olive", shape: "circle", cx: 14, cy: 10.5, r: 5.8 },

  // Navigation / domain modules
  overview: { tone: "sky", shape: "rect", x: 9.5, y: 6.5, w: 11, h: 11, rx: 3.8 },
  transactions: { tone: "slate", shape: "circle", cx: 13.5, cy: 12, r: 6 },
  accounts: { tone: "sky", shape: "rect", x: 8.5, y: 8.5, w: 11.5, h: 10, rx: 3.5 },
  cashflow: { tone: "mint", shape: "circle", cx: 13.5, cy: 12, r: 6 },
  ledger: { tone: "rose", shape: "rect", x: 9.5, y: 4.5, w: 9.5, h: 14, rx: 3 },
  portfolio: { tone: "lilac", shape: "circle", cx: 14, cy: 11.5, r: 6.2 },
  crypto: { tone: "lilac", shape: "circle", cx: 14.5, cy: 11, r: 6 },
  networth: { tone: "mint", shape: "rect", x: 8.5, y: 7.5, w: 11.5, h: 11, rx: 3.5 },
  budgets: { tone: "amber", shape: "circle", cx: 13.5, cy: 11, r: 6.2 },
  goals: { tone: "mint", shape: "circle", cx: 14, cy: 11.5, r: 6.2 },
  debts: { tone: "peach", shape: "rect", x: 9.5, y: 5, w: 9.5, h: 13.5, rx: 3 },
  installments: { tone: "peach", shape: "rect", x: 9, y: 6.5, w: 11, h: 12, rx: 3.5 },
  reports: { tone: "slate", shape: "rect", x: 9.5, y: 5.5, w: 9.5, h: 13, rx: 3 },
  audit: { tone: "olive", shape: "circle", cx: 13.5, cy: 11.5, r: 6 },
  settings: { tone: "slate", shape: "circle", cx: 14, cy: 11.5, r: 5.8 },
  command: { tone: "sky", shape: "rect", x: 8.5, y: 8.5, w: 10.5, h: 10.5, rx: 3.5 },

  // Domain features & utilities
  bell: { tone: "amber", shape: "circle", cx: 14.5, cy: 10.5, r: 5.8 },
  "trend-up": { tone: "mint", shape: "rect", x: 10, y: 7, w: 10, h: 10, rx: 3.2 },
  "trend-down": { tone: "rose", shape: "rect", x: 10, y: 7, w: 10, h: 10, rx: 3.2 },
  wallet: { tone: "sky", shape: "rect", x: 9, y: 7.5, w: 11.5, h: 11, rx: 3.5 },
  coins: { tone: "amber", shape: "circle", cx: 14, cy: 12, r: 6 },
  card: { tone: "slate", shape: "rect", x: 9, y: 6.5, w: 12, h: 11, rx: 3.2 },
  pie: { tone: "lilac", shape: "circle", cx: 14, cy: 11, r: 6.2 },
  swap: { tone: "sky", shape: "circle", cx: 13.5, cy: 12, r: 6 },
  scale: { tone: "mint", shape: "circle", cx: 13.5, cy: 12, r: 6.2 },
  calendar: { tone: "peach", shape: "rect", x: 9, y: 6.5, w: 11, h: 12, rx: 3.5 },
  home: { tone: "peach", shape: "rect", x: 9, y: 8.5, w: 10.5, h: 10.5, rx: 3.2 },
  layers: { tone: "lilac", shape: "circle", cx: 14, cy: 11.5, r: 6 },
  send: { tone: "sky", shape: "circle", cx: 14.5, cy: 10, r: 5.8 },
  globe: { tone: "mint", shape: "circle", cx: 14, cy: 11.5, r: 6 },
  lock: { tone: "olive", shape: "rect", x: 9.5, y: 9.5, w: 9.5, h: 10, rx: 3.2 },
  note: { tone: "amber", shape: "rect", x: 9.5, y: 5, w: 9.5, h: 13.5, rx: 3 },
  snapshot: { tone: "slate", shape: "rect", x: 9, y: 7, w: 11.5, h: 11.5, rx: 3.5 },
  import: { tone: "sky", shape: "rect", x: 8.5, y: 9, w: 11.5, h: 10.5, rx: 3.5 },
  keyboard: { tone: "slate", shape: "rect", x: 9, y: 7, w: 11.5, h: 10, rx: 3 },
  safari: { tone: "sky", shape: "circle", cx: 14, cy: 11.5, r: 6 },
};

const PATHS: Record<string, JSX.Element> = {
  // Expense categories
  car: (
    <>
      <path d="M4.5 12.5 6.4 7.9A2 2 0 0 1 8.2 6.5h7.6a2 2 0 0 1 1.8 1.4l1.9 4.6" />
      <rect x="3.5" y="12.5" width="17" height="4.5" rx="1.5" />
      <path d="M6.5 17v2M17.5 17v2" />
    </>
  ),
  food: (
    <>
      <path d="M6 3.5V9a3 3 0 0 0 6 0V3.5" />
      <path d="M9 3.5v17" />
      <path d="M17.5 20.5v-17c-2 1.5-3 4-3 7V13h3" />
    </>
  ),
  heart: <path d="M12 19.5s-7-4.3-8.4-8.8A4.5 4.5 0 0 1 12 7.3a4.5 4.5 0 0 1 8.4 3.4C19 15.2 12 19.5 12 19.5z" />,
  sparkle: (
    <>
      <path d="M5.6 13.8a6.8 6.8 0 0 1 11.4-4.7" />
      <path d="M18.4 10.2a6.8 6.8 0 0 1-11.4 4.7" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="18.3" cy="6.1" r="1.45" fill="currentColor" stroke="none" />
      <circle cx="5.7" cy="17.9" r="1.45" fill="currentColor" stroke="none" />
    </> 
  ),
  shirt: <path d="M8.5 4 4 6.5l1.5 4 2-.8V20h9V9.7l2 .8 1.5-4L15.5 4a3.5 3.5 0 0 1-7 0z" />,
  ticket: (
    <>
      <path d="M3.5 7h17v3a2 2 0 0 0 0 4v3h-17v-3a2 2 0 0 0 0-4z" />
      <path d="M14 7v10" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2.5" />
      <path d="M11 17.5h2" />
    </>
  ),
  bag: (
    <>
      <path d="M5 8h14l-1 12H6z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 5.8a3 3 0 0 1 0 5.4M17.5 14.2a5.5 5.5 0 0 1 3 4.8" />
    </>
  ),
  shield: <path d="M12 3.5 5 6v5.5c0 4.3 3 7.6 7 9 4-1.4 7-4.7 7-9V6z" />,
  book: (
    <>
      <path d="M5 4.5h5.5A1.5 1.5 0 0 1 12 6v14a1.5 1.5 0 0 0-1.5-1.5H5z" />
      <path d="M19 4.5h-5.5A1.5 1.5 0 0 0 12 6v14a1.5 1.5 0 0 1 1.5-1.5H19z" />
    </>
  ),
  briefcase: (
    <>
      <rect x="3.5" y="7.5" width="17" height="12" rx="2" />
      <path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M3.5 12.5h17" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z" />
      <path d="M9 8h6M9 11.5h6M9 15h3" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="8.5" width="16" height="4" rx="1" />
      <path d="M5.5 12.5V20h13v-7.5M12 8.5V20" />
      <path d="M12 8.5c-1.5-3.5-4.5-3.5-4.5-1.5S10.5 8.5 12 8.5s4.5.5 4.5-1.5-3-2-4.5 1.5" />
    </>
  ),
  ring: (
    <>
      <circle cx="12" cy="14.5" r="5.5" />
      <path d="m9.5 6 1-2h3l1 2-2.5 3Z" />
    </>
  ),
  plane: <path d="M10.5 20.5 12 16l-6.5-2.5V11L12 12.5V6a1.5 1.5 0 0 1 3 0v6.5l6.5-1.5v2.5L15 16l1.5 4.5-3-1Z" />,
  hammer: (
    <>
      <path d="m13.5 7.5-8.5 8.5a1.9 1.9 0 0 0 2.7 2.7l8.5-8.5" />
      <path d="m11.5 5.5 3-2 6 6-2 3Z" />
    </>
  ),
  // Dedicated non-duplicate logos for expense category groups
  "cat-kitchen": (
    <>
      <path d="M5 10.5h14v6a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 16.5z" />
      <path d="M3.5 12h1.5M19 12h1.5M4.5 8h15" />
      <path d="M10 8V6.2a2 2 0 0 1 4 0V8" />
    </>
  ),
  "cat-electric": (
    <>
      <path d="M9 17.5h6M9.8 20h4.4" />
      <path d="M12 3.5a5.5 5.5 0 0 0-3.5 9.75c.65.55 1 1.25 1 2h5c0-.75.35-1.45 1-2A5.5 5.5 0 0 0 12 3.5z" />
      <path d="M12.3 7.5 10.8 10h2.4l-1.5 2.5" />
    </>
  ),
  "cat-digital": (
    <>
      <rect x="4.5" y="5" width="15" height="10.5" rx="1.8" />
      <path d="M2.8 18.5h18.4" />
      <path d="M9.5 10.2h5" />
    </>
  ),
  "cat-hygiene": (
    <>
      <path d="M10 4.5h4.5M12 4.5V7" />
      <rect x="7.5" y="9" width="9" height="11" rx="2.5" />
      <path d="M9.5 9V7.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V9M10 14h4M12 12v4" />
    </>
  ),
  "cat-beauty": (
    <>
      <circle cx="7" cy="17" r="2.3" />
      <circle cx="17" cy="17" r="2.3" />
      <path d="M8.5 15.2 16 5M15.5 15.2 8 5" />
    </>
  ),
  "cat-health": (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  "cat-telecom": (
    <>
      <rect x="6" y="4.5" width="9" height="15.5" rx="2" />
      <path d="M9.8 17h1.4" />
      <path d="M17 7.5a4.5 4.5 0 0 1 0 6M19.2 5.5a7.5 7.5 0 0 1 0 10" />
    </>
  ),
  "cat-finance": (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="m9 15 6-6" />
      <circle cx="9.2" cy="9.2" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="14.8" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  "cat-education": (
    <>
      <path d="m3.5 9.5 8.5-4 8.5 4-8.5 4z" />
      <path d="M6.5 11.2v4.3c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4.3" />
      <path d="M20.5 9.5v5" />
    </>
  ),
  "cat-misc": (
    <>
      <rect x="4.5" y="4.5" width="6" height="6" rx="1.5" />
      <rect x="13.5" y="4.5" width="6" height="6" rx="1.5" />
      <rect x="4.5" y="13.5" width="6" height="6" rx="1.5" />
      <circle cx="16.5" cy="16.5" r="3" />
    </>
  ),
  "cat-bills": (
    <>
      <path d="M5.5 3.5h13v17l-2.2-1.4-2.1 1.4-2.2-1.4-2.2 1.4-2.1-1.4-2.2 1.4z" />
      <path d="M9 8.5h6M9 12h4.5M12.5 15l1.5-2h-2l1.5-2" />
    </>
  ),
  "cat-pet": (
    <>
      <circle cx="7.2" cy="8.2" r="1.5" />
      <circle cx="12" cy="6.5" r="1.5" />
      <circle cx="16.8" cy="8.2" r="1.5" />
      <path d="M7.5 14.5c0-2.1 2-3.5 4.5-3.5s4.5 1.4 4.5 3.5c0 1.8-1.3 3-2.8 3-.7 0-1.2-.3-1.7-.3s-1 .3-1.7.3c-1.5 0-2.8-1.2-2.8-3Z" />
    </>
  ),
  "cat-sport": (
    <>
      <path d="M6 9.5v5M18 9.5v5M8.5 7.5v9M15.5 7.5v9M8.5 12h7M3.5 12h2.5M18 12h2.5" />
    </>
  ),
  "cat-coffee": (
    <>
      <path d="M5 9.5h11v5.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" />
      <path d="M16 11h1.8a2.2 2.2 0 0 1 0 4.4H16" />
      <path d="M8.5 4.5c0 1.2 1 1.5 1 2.7M12.5 4.5c0 1.2 1 1.5 1 2.7" />
    </>
  ),
  "cat-baby": (
    <>
      <circle cx="12" cy="11.5" r="6.2" />
      <path d="M10.5 5.5c.3-1.2 1.2-2 2.2-2 .8 0 1.3.5 1.3 1.2" />
      <path d="M9.5 11.2h.2M14.3 11.2h.2M10 14.2a2.5 2.5 0 0 0 4 0" />
    </>
  ),
  "cat-garden": (
    <>
      <path d="M12 20v-7" />
      <path d="M12 13c0-4 3.2-7 7.5-7 0 4.3-3 7-7.5 7Z" />
      <path d="M12 15c0-3.2-2.6-5.8-6.2-5.8 0 3.5 2.4 5.8 6.2 5.8Z" />
    </>
  ),
  "cat-music": (
    <>
      <circle cx="8" cy="17.5" r="2.5" />
      <circle cx="17" cy="15.5" r="2.5" />
      <path d="M10.5 17.5V6.5l9-2v11" />
    </>
  ),
  "cat-travel": (
    <>
      <rect x="6" y="7" width="12" height="12.5" rx="2" />
      <path d="M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
  "cat-jewelry": (
    <>
      <path d="m6.5 5.5 5.5-2 5.5 2 3 4.5-8.5 10.5L3.5 10z" />
      <path d="M3.5 10h17M8 5.5l4 15 4-15" />
    </>
  ),
  "cat-camera": (
    <>
      <rect x="3.5" y="7" width="17" height="12.5" rx="2.5" />
      <path d="M8.5 7 9.8 4.5h4.4L15.5 7" />
      <circle cx="12" cy="13.2" r="3.2" />
    </>
  ),
  "cat-tools": (
    <>
      <path d="M14.5 6.5a4 4 0 0 0-5.2 5.2L4.5 16.5a1.8 1.8 0 0 0 2.5 2.5l4.8-4.8a4 4 0 0 0 5.2-5.2l-2.2 2.2-2.5-.5-.5-2.5z" />
    </>
  ),
  // Navigation
  overview: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" />
    </>
  ),
  transactions: (
    <>
      <path d="M7 4v13" />
      <path d="m4 14 3 3 3-3" />
      <path d="M17 20V7" />
      <path d="m20 10-3-3-3 3" />
    </>
  ),
  accounts: (
    <>
      <path d="M3.5 9.5 12 4l8.5 5.5" />
      <path d="M5.5 10v7.5M10 10v7.5M14 10v7.5M18.5 10v7.5" />
      <path d="M3.5 20h17" />
    </>
  ),
  cashflow: (
    <>
      <path d="M4 8.5h13" />
      <path d="m14 5.5 3 3-3 3" />
      <path d="M20 15.5H7" />
      <path d="m10 18.5-3-3 3-3" />
    </>
  ),
  ledger: (
    <>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v16.5H6.5A1.5 1.5 0 0 0 5 21z" />
      <path d="M5 19.5V4.5" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </>
  ),
  portfolio: (
    <>
      <path d="M12 3.5 3.8 8.2v7.6L12 20.5l8.2-4.7V8.2z" />
      <path d="M12 12 3.8 7.3M12 12l8.2-4.7M12 12v8.5" />
    </>
  ),
  crypto: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M9.5 8.5h3.7a1.85 1.85 0 0 1 0 3.7H9.5zm0 3.7h4.2a1.85 1.85 0 0 1 0 3.7H9.5z" />
      <path d="M10.8 6.8v1.7M13.6 6.8v1.7M10.8 15.5v1.7M13.6 15.5v1.7" />
    </>
  ),
  networth: (
    <>
      <path d="m4 16.5 4.5-5 3.5 3 6-7" />
      <path d="M15 7.5h3.8v3.8" />
      <path d="M4 20.5h16" />
    </>
  ),
  budgets: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" />
      <path d="M12 12 19 5.5" />
      <path d="M14.5 3.5h5v5" />
    </>
  ),
  goals: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <circle cx="12" cy="12" r="4.8" />
      <circle cx="12" cy="12" r="1.4" />
    </>
  ),
  debts: (
    <>
      <path d="M6 3.5h12V20.5l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" />
      <path d="M9.5 9h5M9.5 12.5h3.5" />
    </>
  ),
  installments: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v3.5M16 3v3.5" />
      <path d="M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2" />
    </>
  ),
  reports: (
    <>
      <path d="M6 3.5h8.5L19 8v12.5H6z" />
      <path d="M14 3.5V8.5h5" />
      <path d="M9 13h6M9 16.5h6M9 9.5h2" />
    </>
  ),
  audit: (
    <>
      <path d="M12 3.5 5 6v5.5c0 4.3 3 7.7 7 9 4-1.3 7-4.7 7-9V6z" />
      <path d="m9 11.8 2.2 2.2 4-4.2" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.8v2M12 18.2v2M4.9 6.9l1.4 1.4M17.7 15.7l1.4 1.4M3.8 12h2M18.2 12h2M4.9 17.1l1.4-1.4M17.7 8.3l1.4-1.4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  command: (
    <>
      <circle cx="6.5" cy="6.5" r="2.5" />
      <circle cx="17.5" cy="6.5" r="2.5" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
      <path d="M9 6.5h6M9 17.5h6M6.5 9v6M17.5 9v6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  more: (
    <>
      <circle cx="6" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.15" fill="currentColor" stroke="none" />
    </>
  ),

  // Status & meta
  "check-circle": (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="m8.5 12.2 2.4 2.4 4.8-5" />
    </>
  ),
  check: <path d="m5.5 12.5 4 4 9-9.5" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4 3.8 18.5h16.4z" />
      <path d="M12 10v4M12 16.8v.2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 11v5M12 7.8v.2" />
    </>
  ),
  xcircle: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6" />
    </>
  ),
  bell: (
    <>
      <path d="M6.5 10a5.5 5.5 0 0 1 11 0c0 4.5 1.8 6 1.8 6H4.7s1.8-1.5 1.8-6Z" />
      <path d="M10.2 19a2 2 0 0 0 3.6 0" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.5V12l3 2.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.5-5.8" />
      <path d="M20 3.8v4h-4" />
    </>
  ),
  undo: (
    <>
      <path d="M9 7.5 4.5 12 9 16.5" />
      <path d="M4.5 12H14a5.5 5.5 0 1 1 0 11" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v10.5" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  upload: (
    <>
      <path d="M12 19.5V9" />
      <path d="m7.5 12.5 4.5-4.5 4.5 4.5" />
      <path d="M4.5 4.5h15" />
    </>
  ),
  filter: <path d="M4 6h16M7 12h10M10 18h4" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
  chevronDown: <path d="m6 9.5 6 6 6-6" />,
  chevronLeft: <path d="m14.5 6-6 6 6 6" />,
  chevronRight: <path d="m9.5 6 6 6-6 6" />,
  "arrow-start": <path d="M20 12H5M10 6.5 4.5 12l5.5 5.5" />,
  external: (
    <>
      <path d="M10 5.5H5.5V18.5H18.5V14" />
      <path d="M13.5 5h5.5v5.5" />
      <path d="M18.5 5.5 11 13" />
    </>
  ),
  link: (
    <>
      <path d="M10 14.5a3.8 3.8 0 0 0 5.6.3l2.7-2.7a3.9 3.9 0 0 0-5.5-5.5L11.5 8" />
      <path d="M14 9.5a3.8 3.8 0 0 0-5.6-.3l-2.7 2.7a3.9 3.9 0 0 0 5.5 5.5L12.5 16" />
    </>
  ),

  // Financial direction — NEVER rely on color alone
  "trend-up": <path d="M20 7.5 12.5 15l-4-4L3.5 16M15 7.5h5V12.5" />,
  "trend-down": <path d="M20 16.5 12.5 9l-4 4-5-5M15 16.5h5V11.5" />,
  "arrow-up": <path d="M12 19.5v-15M6.5 10 12 4.5 17.5 10" />,
  "arrow-down": <path d="M12 4.5v15M6.5 14 12 19.5 17.5 14" />,

  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M4.6 4.6 6 6M18 18l1.4 1.4M3 12h2M19 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  dot: <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />,

  wallet: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" />
      <rect x="4" y="7.5" width="16" height="12" rx="2.5" />
      <path d="M15.5 13.5h.2" />
    </>
  ),
  coins: (
    <>
      <ellipse cx="9" cy="7.5" rx="5.5" ry="3" />
      <path d="M3.5 7.5v5c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-5" />
      <path d="M14.5 9.6c3 .3 6 1.5 6 3.4 0 1.7-2.5 3-5.5 3-1 0-2-.1-2.7-.4" />
      <path d="M3.5 12.5v4c0 1.7 2.5 3 5.5 3 1 0 1.9-.1 2.7-.4" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3 9.5h18M6.5 14.5h4" />
    </>
  ),
  pie: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5" />
      <path d="M12 3.5V12l8.5 2.8" />
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 11.3" opacity="0.7" />
    </>
  ),
  swap: (
    <>
      <path d="M4 7h11M11.5 3.5 15 7l-3.5 3.5" />
      <path d="M20 17H9M12.5 13.5 9 17l3.5 3.5" />
    </>
  ),
  scale: (
    <>
      <path d="M12 4v15M8.5 20h7" />
      <path d="M4 7h16" />
      <path d="m6.5 7-2.6 6a2.9 2.9 0 0 0 5.2 0L6.5 7zM17.5 7l-2.6 6a2.9 2.9 0 0 0 5.2 0L17.5 7z" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v3.5M16 3v3.5" />
    </>
  ),
  home: (
    <>
      <path d="m4 11 8-7 8 7" />
      <path d="M6.5 9.5V20h11V9.5" />
      <path d="M10 20v-5.5h4V20" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3.5 8.5 4.7-8.5 4.7-8.5-4.7z" />
      <path d="m4.5 12.5 7.5 4.2 7.5-4.2M4.5 16.5l7.5 4.2 7.5-4.2" opacity="0.6" />
    </>
  ),
  send: <path d="m4.5 11 15-6.5-4 15-4.5-6zM11 13.5l8-9" opacity="1" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M3.8 12h16.4M12 3.8c2.5 2.3 3.8 5.1 3.8 8.2s-1.3 5.9-3.8 8.2c-2.5-2.3-3.8-5.1-3.8-8.2S9.5 6.1 12 3.8z" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  "eye-off": (
    <>
      <path d="M9.9 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.6 6.6C4 8.3 2.5 12 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17" />
    </>
  ),
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <path d="M12 14.5v2" />
    </>
  ),
  note: (
    <>
      <path d="M5.5 3.5h9L19 8v12.5H5.5z" />
      <path d="M14 3.5V8.5h5M8.5 12h7M8.5 15.5h5" />
    </>
  ),
  snapshot: (
    <>
      <rect x="3.5" y="6.5" width="17" height="13.5" rx="2.5" />
      <circle cx="12" cy="13" r="3.5" />
      <path d="M8.5 6.5 9.5 4h5l1 2.5" />
    </>
  ),
  import: (
    <>
      <path d="M12 3.5V12" />
      <path d="m8 8.5 4 4 4-4" />
      <path d="M4.5 15.5V18A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5v-2.5" />
    </>
  ),
  keyboard: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M6.5 9.5h.2M10 9.5h.2M13.5 9.5h.2M17 9.5h.2M6.5 12.5h.2M10 12.5h.2M13.5 12.5h.2M17 12.5h.2M8 15.5h8" />
    </>
  ),
  /* Safari-like compass — used only as a semantic install-guide glyph. */
  safari: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M14.9 9.1 10.6 10.6 9.1 14.9 13.4 13.4z" />
      <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
    </>
  ),
  share: (
    <>
      <path d="M12 14V4.8" />
      <path d="m8.2 8.2 3.8-3.7 3.8 3.7" />
      <path d="M6.2 12.5v6.2h11.6v-6.2" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.8h5V7" />
      <path d="M6.5 7v12.2h11V7" />
      <path d="M10 10.5v5.5M14 10.5v5.5" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L18.5 9.5a2.121 2.121 0 0 0-3-3L5 17v3z" />
      <path d="m13.5 6.5 3 3" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export default function Icon({
  name,
  size = 20,
  strokeWidth = 1.65,
  className = "",
  ...rest
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
} & SVGProps<SVGSVGElement>) {
  const backing = size >= 15 ? DUOTONE_BACKING[name] : undefined;
  const classes = backing ? `pwos-icon-duotone ${className}`.trim() : className;

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={classes}
      aria-hidden="true"
      {...rest}
    >
      {backing &&
        (backing.shape === "circle" ? (
          <circle
            cx={backing.cx}
            cy={backing.cy}
            r={backing.r}
            fill={`var(--icon-pastel-${backing.tone})`}
            stroke="none"
            className="icon-pastel-bg"
          />
        ) : (
          <rect
            x={backing.x}
            y={backing.y}
            width={backing.w}
            height={backing.h}
            rx={backing.rx ?? 4.2}
            fill={`var(--icon-pastel-${backing.tone})`}
            stroke="none"
            className="icon-pastel-bg"
          />
        ))}
      {PATHS[name] ?? null}
    </svg>
  );
}
