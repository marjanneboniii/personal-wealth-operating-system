"use client";

/**
 * Dedicated minimal pastel-circle line-SVG logo system for undated obligations
 * (سکه، تومان، جلد کلام‌الله مجید، شاخه گل، سفر زیارتی مکه و مدینه، تعهد دیگر).
 * Uses the exact Tavazon circular pastel grammar (soft pastel circle + crisp
 * 1.75px single-color stroke SVG, zero painted illustrations, zero purple).
 */

export type UndatedEmblemKind =
  | "coin"
  | "toman"
  | "quran"
  | "flower"
  | "hajj_trip"
  | "item";

type PastelCirclePalette = {
  bg: string;
  ink: string;
};

const PALETTE_BY_UNIT: Record<UndatedEmblemKind, PastelCirclePalette> = {
  coin: { bg: "#fef3c7", ink: "#a16207" },
  toman: { bg: "#e0f2fe", ink: "#0369a1" },
  quran: { bg: "#dcfce7", ink: "#15803d" },
  flower: { bg: "#ffe4e6", ink: "#be123c" },
  hajj_trip: { bg: "#e0f4ff", ink: "#0e7490" },
  item: { bg: "#f5ebe4", ink: "#8b4c24" },
};

export function resolveUndatedEmblem(unit: string, title?: string | null): UndatedEmblemKind {
  if (unit === "QURAN") return "quran";
  if (unit === "FLOWER") return "flower";
  if (unit === "HAJJ_TRIP") return "hajj_trip";
  if (unit === "toman") return "toman";
  if (unit === "EMAMI" || unit === "BAHAR" || unit === "NIM" || unit === "ROB") return "coin";

  const t = (title ?? "").trim();
  if (/کلام|قرآن/.test(t)) return "quran";
  if (/گل|شاخه/.test(t)) return "flower";
  if (/مکه|مدینه|زیارت|حج|عمره/.test(t)) return "hajj_trip";
  if (/سکه/.test(t)) return "coin";
  return "item";
}

export default function UndatedItemMark({
  unit,
  title,
  size = 36,
}: {
  unit: string;
  title?: string | null;
  size?: number;
}) {
  const kind = resolveUndatedEmblem(unit, title);
  const p = PALETTE_BY_UNIT[kind];
  const iconPx = Math.round(size * 0.52);

  return (
    <span
      className="undated-item-mark"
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
        xmlns="http://www.w3.org/2000/svg"
      >
        {kind === "coin" && (
          <>
            <circle cx="12" cy="12" r="7.5" />
            <circle cx="12" cy="12" r="4.2" strokeDasharray="2.5 2" />
          </>
        )}

        {kind === "toman" && (
          <>
            <rect x="3.5" y="6.5" width="17" height="11" rx="2" />
            <circle cx="12" cy="12" r="2.5" />
            <path d="M6.5 10v4M17.5 10v4" />
          </>
        )}

        {kind === "quran" && (
          <>
            <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h4.5v15H7a2.5 2.5 0 0 0-2.5 2.5V6.5Z" />
            <path d="M19.5 6.5A2.5 2.5 0 0 0 17 4h-4.5v15H17a2.5 2.5 0 0 1 2.5 2.5V6.5Z" />
            <path d="M7.2 8.5h2M7.2 11.5h2M14.8 8.5h2M14.8 11.5h2" />
          </>
        )}

        {kind === "flower" && (
          <>
            <path d="M12 11.5V20" />
            <path d="M12 16c2.2 0 3.8-1.2 4-3.2-2-.2-3.5.9-4 3.2Z" />
            <path d="M12 11.5c-2.8 0-4.5-2-4.5-4.4 0-1.4.8-2.6 2-3.1 1 .9 1.8 1.4 2.5 1.4s1.5-.5 2.5-1.4c1.2.5 2 1.7 2 3.1 0 2.4-1.7 4.4-4.5 4.4Z" />
          </>
        )}

        {kind === "hajj_trip" && (
          <>
            <rect x="6" y="8" width="12" height="11.5" rx="1.2" />
            <path d="M6 11.5h12" />
            <path d="M10.5 19.5V15h3v4.5" />
            <path d="M12 3.5a2 2 0 1 0 1.8 2.9 1.6 1.6 0 0 1-1.8-2.9Z" />
          </>
        )}

        {kind === "item" && (
          <>
            <path d="M12 4.5 19 8v4c0 4-2.8 6.8-7 8-4.2-1.2-7-4-7-8V8l7-3.5Z" />
            <path d="m9.5 12.2 1.8 1.8 3.5-3.6" />
          </>
        )}
      </svg>
    </span>
  );
}
