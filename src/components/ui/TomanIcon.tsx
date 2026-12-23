/**
 * Currency mark for تومان. The existing glyph and 48px plate are preserved;
 * default plate and ink now follow the soft pastel mint badge + deep navy style.
 */
import React from "react";

interface TomanIconProps {
  size?: number;
  /** Plate (background) colour. Kept as `bgColor` — existing callers pass it. */
  bgColor?: string;
  /** Glyph colour. */
  letterColor?: string;
  className?: string;
}

/** The one plate radius shared by every mark in the system (AssetTypeMarks). */
const PLATE_RADIUS = 12;

/**
 * The Toman glyph, unchanged since the mark was first drawn. Kept as a named
 * constant so it is obvious at a glance that this curve is the product's own
 * letterform and not something to be re-invented.
 */
const GLYPH =
  "M15 22 C15 27.5 19 29.5 24 29.5 " +
  "C29 29.5 33 27.5 33 22 " +
  "C33 21.4 25.8 21 21 21";

const TomanIcon: React.FC<TomanIconProps> = ({
  size = 48,
  bgColor = "var(--mark-mint, #c7ecda)",
  letterColor = "var(--mark-ink, #12204a)",
  className = "",
}) => {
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
      <rect width="48" height="48" rx={PLATE_RADIUS} fill={bgColor} />
      <g transform="scale(-1,1) translate(-48,0)">
        <path
          d={GLYPH}
          stroke={letterColor}
          strokeWidth="3.4"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
};

export default TomanIcon;
