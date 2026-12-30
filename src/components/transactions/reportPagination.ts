export type VerticalBox = {
  top: number;
  bottom: number;
  height: number;
};

export type BreakCandidate = {
  elTop: number;
  prevBottom: number | null;
};

/**
 * Returns true if cutting horizontally at `y` does NOT slice through the
 * interior of any unbreakable box (1px tolerance for subpixel borders).
 */
export function isSafeBreakY(y: number, unbreakableBoxes: readonly VerticalBox[]): boolean {
  return !unbreakableBoxes.some((b) => b.top + 1 < y && y < b.bottom - 1);
}

/**
 * Computes safe, deduplicated, sorted vertical break coordinates from DOM
 * candidates.
 *
 * - If a previous sibling sits directly above with a real gap (>= 2px), cut at
 *   the midpoint of the gap so borders and shadows on both sides stay intact.
 * - If siblings touch (e.g. table `<tr>` rows with `border-spacing: 0`, where
 *   `prevBottom` is within 0..1.5px of `elTop`), cut right at `Math.round(elTop)`
 *   instead of subtracting a negative cushion that lands inside the previous row.
 * - If there is no previous sibling above (or a multi-column sibling overlaps
 *   vertically), prefer a small 4px top cushion only when safe; otherwise cut
 *   cleanly at `Math.round(elTop)`.
 */
export function computeSafeBreaks(
  candidates: readonly BreakCandidate[],
  unbreakableBoxes: readonly VerticalBox[],
): number[] {
  const unique = new Set<number>();

  for (const c of candidates) {
    let y: number;
    if (c.prevBottom !== null && c.prevBottom >= 0 && c.prevBottom <= c.elTop + 1.5) {
      const gap = c.elTop - c.prevBottom;
      y = gap >= 2 ? Math.round((c.prevBottom + c.elTop) / 2) : Math.round(c.elTop);
    } else {
      const padded = Math.max(0, Math.round(c.elTop - 4));
      y = isSafeBreakY(padded, unbreakableBoxes) ? padded : Math.max(0, Math.round(c.elTop));
    }
    if (y > 0 && isSafeBreakY(y, unbreakableBoxes)) {
      unique.add(y);
    }
  }

  return [...unique].sort((a, b) => a - b);
}

/** Greedy page cuts at the last allowed break that fits; a block taller than a page is cut where it must be. */
export function pageCuts(height: number, pageHeight: number, breaks: readonly number[]): number[] {
  const cuts = [0];
  let start = 0;
  while (start + pageHeight < height) {
    const fits = breaks.filter((y) => y > start + 1 && y <= start + pageHeight);
    start = fits.length ? Math.max(...fits) : start + pageHeight;
    cuts.push(start);
  }
  cuts.push(height);
  return cuts;
}
