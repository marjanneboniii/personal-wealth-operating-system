/**
 * Asset-type marks on the shared 48px rounded-square pastel plate.
 * Restyled in crisp deep-navy geometric line-art over soft pastel badges
 * to match the unified icon language. Real country flags (FIAT_FLAGS),
 * bank logos, and original cryptocurrency logos remain untouched.
 */
import React from "react";

type MarkProps = {
  size?: number;
  /** Plate (background) colour. Overridable for previews and brand tests. */
  plate?: string;
  /** Mark (foreground) colour. */
  ink?: string;
  className?: string;
};

/**
 * Material colours kept for external callers that reference MATERIAL_INK.
 */
export const MATERIAL_INK = {
  goldLight: "#F7C948",
  gold: "#E6A817",
  goldDeep: "#C28410",
  silverLight: "#D5DCE4",
  silver: "#A3AFBD",
  silverDeep: "#7D8A99",
  crude: "#3E2A1C",
  crudeSheen: "#F59E0B",
  gas: "#2F80ED",
  gasCore: "#A9CCFF",
  platinum: "#8A9BB4",
  copper: "#C4672D",
} as const;

const PLATE_RADIUS = 12;
const DEFAULT_INK = "var(--mark-ink, #12204a)";

function Plate({ fill }: { fill: string }) {
  return <rect width="48" height="48" rx={PLATE_RADIUS} fill={fill} />;
}

/** خودرو — modern front-view car line-art on a bright light sky plate. */
export function VehicleMark({
  size = 48,
  plate = "var(--mark-sky-light, #e8f3ff)",
  ink = "var(--mark-sky-ink, #2563eb)",
  className = "",
}: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <Plate fill={plate} />
      <path
        d="M14.5 23.2l2.1-5.6c.6-1.6 2.1-2.6 3.8-2.6h7.2c1.7 0 3.2 1 3.8 2.6l2.1 5.6"
        stroke={ink}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.8 22.8h2.2M34 22.8h2.2"
        stroke={ink}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <rect
        x="12.5"
        y="22.8"
        width="23"
        height="8.6"
        rx="3.2"
        stroke={ink}
        strokeWidth="2.4"
        fill={plate}
      />
      <circle cx="17.5" cy="27.1" r="1.4" fill={ink} />
      <circle cx="30.5" cy="27.1" r="1.4" fill={ink} />
      <path d="M21.4 27.1h5.2" stroke={ink} strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />
      <path
        d="M15.2 31.4v2.1a1.5 1.5 0 0 0 3 0v-2.1M29.8 31.4v2.1a1.5 1.5 0 0 0 3 0v-2.1"
        stroke={ink}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** ملک — stepped apartment block & pitched wing on a bright light peach plate. */
export function RealEstateMark({
  size = 48,
  plate = "var(--mark-peach-light, #fff1e6)",
  ink = "var(--mark-peach-ink, #ea580c)",
  className = "",
}: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <Plate fill={plate} />
      <rect x="13" y="16" width="10.2" height="19.5" rx="2" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path
        d="M23.2 24.2l5.8-4.6c.6-.4 1.4-.4 2 0l4.5 3.6c.5.4.8 1 .8 1.6v8.7c0 1.1-.9 2-2 2H23.2"
        stroke={ink}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M16.4 20.5h3.4M16.4 25h3.4M16.4 29.5h3.4M28 29h3.4" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** صندوق طلا — stacked bullion bars in navy line-art on warm amber plate. */
export function GoldFundMark({
  size = 48,
  plate = "var(--mark-gold, #fce5b0)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M19 15h10l2.2 6H16.8z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M14 23h10l2 6H12z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 23h10l2 6H22z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M12 33.5h24" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** صندوق درآمد ثابت — steady stepped curve on soft mint plate. */
export function FixedIncomeFundMark({
  size = 48,
  plate = "var(--mark-mint, #c7ecda)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M12.5 29.5h7.5v-5.5h7.5v-5.5h8" stroke={ink} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 34.5h23" stroke={ink} strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

/** صندوق سهامی (ETF) — rising bars on soft sky plate. */
export function EquityFundMark({
  size = 48,
  plate = "var(--mark-sky, #c8dcfa)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <rect x="13" y="25.5" width="5.5" height="9.5" rx="1.6" stroke={ink} strokeWidth="2.5" />
      <rect x="21.25" y="20" width="5.5" height="15" rx="1.6" stroke={ink} strokeWidth="2.5" />
      <rect x="29.5" y="13.5" width="5.5" height="21.5" rx="1.6" stroke={ink} strokeWidth="2.5" />
    </svg>
  );
}

/** صندوق کالایی — saffron stigma & leaves in navy line-art on soft rose plate. */
export function CommodityFundMark({
  size = 48,
  plate = "var(--mark-rose, #f8c9ce)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M24 35.5V19.5" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 26.5c-4.2-1.2-6.8-4.5-6.8-9 4.2.5 6.8 3.8 6.8 9z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 26.5c4.2-1.2 6.8-4.5 6.8-9-4.2.5-6.8 3.8-6.8 9z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 19.5v-5.5M21 15l3-2 3 2" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** صندوق بازنشستگی تکمیلی — protective shield with growth arc on mint plate. */
export function RetirementFundMark({
  size = 48,
  plate = "var(--mark-mint, #c7ecda)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M24 11.8l10.4 4v8c0 6.5-4.3 11.1-10.4 13.2-6.1-2.1-10.4-6.7-10.4-13.2v-8z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M18.2 26.5c2-3.8 5.1-6.2 10.8-7" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="29.4" cy="19.5" r="1.8" fill={ink} />
    </svg>
  );
}

/** آتیه مفید — ascending chevrons on mint plate. */
export function AtiehMofidMark({
  size = 48,
  plate = "var(--mark-mint, #c7ecda)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M14 29.5L24 18.5l10 11" stroke={ink} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.5 33.5L24 26.5l6.5 7" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="13.5" r="2" fill={ink} />
    </svg>
  );
}

/** اندوخته آگاه — foresight eye mark on sky plate. */
export function AndookhtehAgahMark({
  size = 48,
  plate = "var(--mark-sky, #c8dcfa)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M12.4 24c2.8-5.4 7-8.2 11.6-8.2s8.8 2.8 11.6 8.2c-2.8 5.4-7 8.2-11.6 8.2S15.2 29.4 12.4 24z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="24" cy="24" r="4" stroke={ink} strokeWidth="2.5" />
    </svg>
  );
}

/** کاریز (کاریزما) — dual flowing arcs on lilac plate. */
export function KarizMark({
  size = 48,
  plate = "var(--mark-lilac, #e0ccf8)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M13 28.4c2.8-6 6.2-9 11-9s8.2 3 11 9" stroke={ink} strokeWidth="2.7" strokeLinecap="round" />
      <path d="M16 33c2.2-4 4.8-6 8-6s5.8 2 8 6" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="24" cy="14" r="2.2" stroke={ink} strokeWidth="2.3" />
    </svg>
  );
}

/** آینده‌ساز فارابی — rising sun over horizon on warm gold plate. */
export function AyandehSazFarabiMark({
  size = 48,
  plate = "var(--mark-gold, #fce5b0)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M15.6 28.5a8.4 8.4 0 0 1 16.8 0" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M24 13.5v3.2M15.2 17.2l2.2 2.2M32.8 17.2l-2.2 2.2M12.5 32.5h23" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** آتیه حافظ — verified shield on rose plate. */
export function AtiehHafezMark({
  size = 48,
  plate = "var(--mark-rose, #f8c9ce)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M24 12l10 4v7.6c0 6.2-4.1 10.6-10 12.6-5.9-2-10-6.4-10-12.6V16z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M19.4 24l3.2 3.2 6.2-6.4" stroke={ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** مدیریت ثروت (کشوری) — classical treasury pillars on slate plate. */
export function ModiriatServatMark({
  size = 48,
  plate = "var(--mark-slate, #cbddf2)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M12.8 19.8L24 12.6l11.2 7.2z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M16.5 22.5v10M24 22.5v10M31.5 22.5v10M12.5 34.5h23" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/** سهام — share certificate with corner fold on lilac plate. */
export function StockMark({
  size = 48,
  plate = "var(--mark-lilac, #e0ccf8)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M15 13.5c0-1.1.9-2 2-2h10l6.2 6.2v14.8c0 1.1-.9 2-2 2H17c-1.1 0-2-.9-2-2z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M27 11.5v5.2c0 .9.7 1.6 1.6 1.6h4.6" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M19.5 24h9M19.5 29h6" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** نفت — crude drop outline on slate plate. */
export function OilMark({ size = 48, plate = "var(--paper-000)", ink = DEFAULT_INK, className = "" }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M24 12c-3.8 4.6-9.2 10.8-9.2 16.8a9.2 9.2 0 0 0 18.4 0C33.2 22.8 27.8 16.6 24 12z" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M20 29c.2 2.4 1.8 4.2 4 4.6" stroke={ink} strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

/** گاز طبیعی — flame outline on sky plate. */
export function NaturalGasMark({ size = 48, plate = "var(--paper-000)", ink = DEFAULT_INK, className = "" }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M24.4 11.4c1 4.4 4.2 6.8 6.6 10 1.8 2.4 2.6 4.8 2.6 7.2 0 5.4-4.3 9.2-9.6 9.2s-9.6-3.8-9.6-9.2c0-3.7 1.8-6.5 4.4-8.7.3 2.5 1.3 4.2 3 5-.6-4.8.7-9.6 2.6-13.5z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 27c2 1.9 3.2 3.4 3.2 5 0 1.8-1.4 3.2-3.2 3.2s-3.2-1.4-3.2-3.2c0-1.6 1.2-3.1 3.2-5z" stroke={ink} strokeWidth="2.3" strokeLinejoin="round" />
    </svg>
  );
}

/** نقره — stacked pyramid ingots on ice slate plate. */
export function SilverMark({ size = 48, plate = "var(--paper-000)", ink = DEFAULT_INK, className = "" }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M19 16.5h10l2 5.5H17z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M14 24.5h10l2 5.5H12z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 24.5h10l2 5.5H22z" stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M12.5 34.5h23" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** پلاتین — faceted hexagon outline on lilac plate. */
export function PlatinumMark({ size = 48, plate = "var(--paper-000)", ink = DEFAULT_INK, className = "" }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M24 12l10.4 6v12L24 36l-10.4-6V18z" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M24 18.6l4.6 2.7v5.4L24 29.4l-4.6-2.7v-5.4z" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

/** مس — spool of wire outline on soft peach plate. */
export function CopperMark({ size = 48, plate = "var(--paper-000)", ink = DEFAULT_INK, className = "" }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <rect x="12.5" y="13.5" width="4.8" height="21" rx="2" stroke={ink} strokeWidth="2.5" />
      <rect x="30.7" y="13.5" width="4.8" height="21" rx="2" stroke={ink} strokeWidth="2.5" />
      <path d="M17.3 18h13.4M17.3 24h13.4M17.3 30h13.4" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** شاخص — axis with rising trend line on soft blue plate. */
export function IndexMark({
  size = 48,
  plate = "var(--mark-blue, #c8dcfa)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <path d="M13 13v22h22" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
      <path d="M17.5 29l5-5.2 4.3 3.4 7.2-8.2" stroke={ink} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** آنتروپیک (Anthropic) — geometric A\ brand monogram on warm sand plate. */
export function AnthropicMark({
  size = 48,
  plate = "#f8efe6",
  ink = "#181512",
  className = "",
}: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <Plate fill={plate} />
      <path
        d="M27.3 14h4.1L39 34h-4.2l-1.5-4.3h-6.1L25.7 34h-4.1L27.3 14zm.9 12.1h4.1L30.2 19l-2 7.1z"
        fill={ink}
      />
      <path
        d="M17.1 14h4.1L29 34h-4.3l-5.7-15.4L13.3 34H9l8.1-20z"
        fill={ink}
        opacity="0.92"
      />
    </svg>
  );
}

/** ایربی‌ان‌بی (Airbnb) — Belo loop mark in Rausch coral on soft blush plate. */
export function AirbnbMark({
  size = 48,
  plate = "#fff1f2",
  ink = "#ff5a5f",
  className = "",
}: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <Plate fill={plate} />
      <path
        d="M24 12.2c-1.9 0-3.3 1.5-4.7 4.4l-5.6 11.4c-1.2 2.4-1.5 4-.9 5.5.8 2 2.7 3.3 5 3.3 2.5 0 4.6-1.5 6.2-3.9 1.6 2.4 3.7 3.9 6.2 3.9 2.3 0 4.2-1.3 5-3.3.6-1.5.3-3.1-.9-5.5l-5.6-11.4c-1.4-2.9-2.8-4.4-4.7-4.4z"
        stroke={ink}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 23.2c-2 0-3.4 1.6-3.4 3.5 0 2.3 1.8 4.4 3.4 6.2 1.6-1.8 3.4-3.9 3.4-6.2 0-1.9-1.4-3.5-3.4-3.5z"
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const WALLEX_ASSET_MARKS: Record<string, (props: MarkProps) => React.JSX.Element> = {
  USOON: OilMark,
  UNGON: NaturalGasMark,
  SLVON: SilverMark,
  PPLTON: PlatinumMark,
  COPXON: CopperMark,
};

export const BRAND_EQUITY_MARKS: Record<string, (props: MarkProps) => React.JSX.Element> = {
  ANTH: AnthropicMark,
  ANTHX: AnthropicMark,
  ANTHON: AnthropicMark,
  ANTHB: AnthropicMark,
  ANTHROPIC: AnthropicMark,
  ANTHROPICX: AnthropicMark,
  CLAUDE: AnthropicMark,
  ABNB: AirbnbMark,
  ABNBX: AirbnbMark,
  ABNBON: AirbnbMark,
  ABNBB: AirbnbMark,
  AIRBNB: AirbnbMark,
  AIRBNBX: AirbnbMark,
};

export const FUND_KIND_MARKS = {
  gold: GoldFundMark,
  fixed_income: FixedIncomeFundMark,
  etf: EquityFundMark,
  commodity: CommodityFundMark,
  retirement: RetirementFundMark,
} as const;

export const FUND_SYMBOL_MARKS: Record<string, (props: MarkProps) => React.JSX.Element> = {
  "آتیه مفید": AtiehMofidMark,
  "اندوخته آگاه": AndookhtehAgahMark,
  "کاریز": KarizMark,
  "آینده‌ساز": AyandehSazFarabiMark,
  "آتیه حافظ": AtiehHafezMark,
  "مدیریت ثروت": ModiriatServatMark,
};

type CoinPart = "full" | "half" | "quarter" | "gram";

/** سکه — line-art coin with fraction indicator on soft warm gold plate. */
function CoinGlyph({
  part,
  size = 48,
  plate = "var(--mark-gold, #fce5b0)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps & { part: CoinPart }) {
  const r = part === "gram" ? 9 : 12.2;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      {part === "half" && <path d="M24 11.8a12.2 12.2 0 0 1 0 24.4z" fill={ink} opacity="0.16" />}
      {part === "quarter" && <path d="M24 24V11.8a12.2 12.2 0 0 1 12.2 12.2z" fill={ink} opacity="0.16" />}
      <circle cx="24" cy="24" r={r} stroke={ink} strokeWidth="2.5" />
      {(part === "full" || part === "gram") && <circle cx="24" cy="24" r={r - 3.6} stroke={ink} strokeWidth="2" opacity="0.55" />}
      {part === "half" && <path d="M24 11.8v24.4" stroke={ink} strokeWidth="2.3" />}
      {part === "quarter" && <path d="M24 24V11.8M24 24h12.2" stroke={ink} strokeWidth="2.3" />}
    </svg>
  );
}

export function CoinMark(props: MarkProps) {
  return <CoinGlyph part="full" {...props} />;
}
export function HalfCoinMark(props: MarkProps) {
  return <CoinGlyph part="half" {...props} />;
}
export function QuarterCoinMark(props: MarkProps) {
  return <CoinGlyph part="quarter" {...props} />;
}
export function GramCoinMark(props: MarkProps) {
  return <CoinGlyph part="gram" {...props} />;
}

export const FIAT_GLYPHS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  TRY: "₺",
  RUB: "₽",
  INR: "₹",
  JPY: "¥",
  CNY: "CN¥",
  THB: "฿",
  AZN: "₼",
  AMD: "֏",
  CAD: "C$",
  AUD: "A$",
  HKD: "HK$",
  MYR: "RM",
  CHF: "CHF",
  SEK: "SEK",
  NOK: "NOK",
  DKK: "DKK",
  AED: "AED",
  SAR: "SAR",
  OMR: "OMR",
  KWD: "KWD",
  IQD: "IQD",
  AFN: "AFN",
};

/**
 * Currencies with a round flag under /public/icons/flags (circle-flags, MIT —
 * see the README there). Preserved untouched.
 */
export const FIAT_FLAGS: ReadonlySet<string> = new Set([
  "USD", "EUR", "AED", "GBP", "TRY", "CNY", "CAD", "AUD", "CHF", "JPY", "IQD", "OMR", "KWD",
  "SAR", "RUB", "INR", "AZN", "AMD", "AFN", "THB", "MYR", "SEK", "HKD", "NOK", "DKK",
]);

/** ارز — real round country flag when available; otherwise navy glyph on soft mint plate. */
export function FiatMark({
  code,
  glyph,
  size = 48,
  plate = "var(--mark-mint, #c7ecda)",
  ink = DEFAULT_INK,
  className = "",
}: MarkProps & { code: string; glyph: string }) {
  if (FIAT_FLAGS.has(code)) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
        <Plate fill={plate === "var(--mark-mint, #c7ecda)" ? "var(--paper-000)" : plate} />
        <image href={`/icons/flags/${code}.svg`} x="8" y="8" width="32" height="32" />
        <circle cx="24" cy="24" r="15.75" stroke="#000" strokeOpacity="0.08" strokeWidth="0.5" />
      </svg>
    );
  }
  const fontSize = glyph.length === 1 ? 26 : glyph.length === 2 ? 18 : 13.5;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true" focusable="false">
      <Plate fill={plate} />
      <text
        x="24"
        y="25"
        direction="ltr"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily='ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
        fontWeight="700"
        fontSize={fontSize}
        letterSpacing={glyph.length > 2 ? "-0.3" : undefined}
        fill={ink}
      >
        {glyph}
      </text>
    </svg>
  );
}

export const FIAT_MARKS: Record<string, (props: MarkProps) => React.JSX.Element> = Object.fromEntries(
  Object.entries(FIAT_GLYPHS).map(([code, glyph]) => {
    const Mark = (props: MarkProps) => <FiatMark code={code} glyph={glyph} {...props} />;
    Mark.displayName = `FiatMark(${code})`;
    return [code, Mark];
  }),
);
