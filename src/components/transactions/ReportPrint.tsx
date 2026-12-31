"use client";
import { useEffect, useState } from "react";
import Icon from "@/components/ui/Icon";
import { faCount } from "@/lib/format";
import { computeSafeBreaks, pageCuts } from "./reportPagination";

/** The sheet is laid out at A4 width (210mm at 96dpi) whatever the screen. */
const SHEET_PX = 794;
const PAGE_MM = { w: 210, h: 297, x: 11, y: 12 };
const FOOTER_PX = 40;
/** Per-page canvas pixel ceiling (~3.5x A4 = ~336 DPI on desktop, safely within browser/WebKit limits). */
const MAX_CANVAS_PIXELS = 12_000_000;
const TRANSPARENT_PIXEL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
/** A page may end only where one of these begins — never through a line of text. */
const BREAK_BEFORE = [
  ".mrep > *",
  ".mrep-section > :not(h2):not(h2 + *)",
  ".mrep-credit-card",
  ".mrep-eng-card",
  ".mrep-comp-card",
  ".mrep-ratio-card",
  ".mrep-days-card",
  ".mrep-gpp-card",
  ".mrep-cols > *",
  ".mrep-acct-card",
  ".mrep-trade-card",
  ".mrep-shares > li:not(:first-child)",
  ".mrep-top > li:not(:first-child)",
  ".mrep-stable-paths > li:not(:first-child)",
  ".mrep-prog-list > :not(:first-child)",
  ".mrep-simple-list > li:not(:first-child)",
  ".mrep-table tbody tr:not(:first-child)",
  ".mrep-st-table tbody tr:not(:first-child)",
  ".mrep-foot > p",
].join(", ");
const HEADING_PREV_SELECTOR =
  "h1, h2, h3, h4, .mrep-sec-head, .mrep-credit-head, .mrep-eng-head, .mrep-exec-head, .mrep-days-head, .mrep-prog-head, [class$='-head']";
const ATOMIC_CARD_SELECTOR =
  ".mrep-keep, .mrep-credit-card, .mrep-eng-card, .mrep-exec, .mrep-comp-card, .mrep-ratio-card, .mrep-days-card, .mrep-gpp-card";
/** Leaf cards & rows that must NEVER be sliced horizontally by a page cut (even across adjacent columns). */
const UNBREAKABLE_ITEM_SELECTOR = [
  ".mrep-shares > li",
  ".mrep-top > li",
  ".mrep-stable-paths > li",
  ".mrep-prog-list > *",
  ".mrep-simple-list > li",
  ".mrep-acct-card",
  ".mrep-comp-card",
  ".mrep-split-card",
  ".mrep-credit-chip",
  ".mrep-trade-card",
  ".mrep-table thead",
  ".mrep-table tbody tr",
  ".mrep-st-table thead",
  ".mrep-st-table tbody tr",
  ".mrep-kpi",
  ".mrep-ratio-card",
  ".mrep-days-card",
  ".mrep-exec-head",
  ".mrep-exec-list > li",
].join(", ");

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Inline all <img> elements as data URLs before html-to-image renders,
 * and gracefully hide any external CORS-blocked or non-image response so
 * canvas export never throws or falls back to the OS print dialog.
 */
function localLogoFallbackFor(img: HTMLImageElement, src: string): string {
  const ownLabel = img.closest("[aria-label]")?.getAttribute("aria-label") ?? img.closest("[title]")?.getAttribute("title") ?? "";
  const hint = `${src} ${ownLabel}`.toLowerCase();
  if (/rabby|ربی/.test(hint)) return "/icons/wallets/rabby.png";
  if (/phantom|فانتوم/.test(hint)) return "/icons/wallets/phantom.png";
  if (/ledger|لجر/.test(hint)) return "/icons/wallets/ledger.png";
  if (/tejarat|تجارت/.test(hint)) return "/ir-icons/banks/tejarat.svg";
  if (/xaut|tether.?gold|تتر[‌\s]?گلد/.test(hint)) return "/icons/market/XAUT.png";
  if (/paxg|pax.?gold|پکس[‌\s]?گلد|پاکس[‌\s]?گلد/.test(hint)) return "/icons/market/PAXG.png";
  if (/hyperliquid|hype|هایپر[‌\s]?لیکو[یئ]ید|\bهایپ\b/.test(hint)) return "/icons/wallets/hyperliquid.png";
  if (/solana|\bsol\b|سولانا/.test(hint)) return "/ir-icons/crypto/sol.svg";
  if (/tether|usdt|تتر/.test(hint)) return "/ir-icons/crypto/usdt.png";
  if (/usd-coin|usdc|یو اس دی سی|یو اس دی کوین/.test(hint)) return "/ir-icons/crypto/usdc.svg";
  if (/cirbtc/.test(hint)) return "/ir-icons/crypto/cirbtc.jpg";
  if (/bitcoin|btc|بیت[‌\s]?کوین/.test(hint)) return "/ir-icons/crypto/btc.svg";
  if (/ethereum|eth|اتریوم/.test(hint)) return "/ir-icons/crypto/eth.svg";
  if (/binance|bnb|بایننس/.test(hint)) return "/ir-icons/crypto/bnb.svg";
  return "/ir-icons/defaults/asset.svg";
}

function rasterizeImageElement(img: HTMLImageElement, dim = 320): string | null {
  try {
    const natW = img.naturalWidth || img.width || dim;
    const natH = img.naturalHeight || img.height || dim;
    const scale = Math.min(dim / natW, dim / natH);
    const drawW = Math.max(1, Math.round(natW * scale));
    const drawH = Math.max(1, Math.round(natH * scale));
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, Math.round((dim - drawW) / 2), Math.round((dim - drawH) / 2), drawW, drawH);
    return c.toDataURL("image/png");
  } catch {
    return null;
  }
}

async function fetchAsDataUrl(url: string, timeoutMs = 12000): Promise<string | null> {
  const isSameOrigin = url.startsWith("/") || url.startsWith(window.location.origin);
  const fetchUrl =
    !isSameOrigin && /^https?:\/\//i.test(url)
      ? `/api/logo-proxy?url=${encodeURIComponent(url)}`
      : url;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(fetchUrl, {
        mode: "same-origin",
        credentials: "same-origin",
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const blob = await res.blob();
      const hasImageExt = /\.(png|svg|jpe?g|webp)(\?|$)/i.test(url);
      if (!blob.type.startsWith("image/") && !(hasImageExt && (!blob.type || blob.type === "application/octet-stream"))) {
        continue;
      }
      const rawUrl = await blobToDataUrl(blob);
      try {
        const dim = 320;
        const img = new Image();
        img.width = dim;
        img.height = dim;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("img load failed"));
          img.src = rawUrl;
        });
        await img.decode?.().catch(() => {});
        return rasterizeImageElement(img, dim) ?? rawUrl;
      } catch {
        return rawUrl;
      }
    } catch {
      // retry once on transient abort/network error
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Inline all <img> elements as data URLs before html-to-image renders,
 * reusing already-loaded live DOM images when possible, deduplicating
 * network requests by URL, and falling back to local icons when needed.
 */
async function prepareImagesForCapture(root: HTMLElement, liveRoot?: HTMLElement): Promise<void> {
  const liveLoaded = new Map<string, HTMLImageElement>();
  if (liveRoot) {
    for (const liveImg of liveRoot.querySelectorAll("img")) {
      const src = liveImg.getAttribute("src") || liveImg.src;
      if (!src || src.startsWith("data:")) continue;
      const isSameOrigin = src.startsWith("/") || src.startsWith(window.location.origin);
      if (isSameOrigin && liveImg.complete && liveImg.naturalWidth > 0 && !liveLoaded.has(src)) {
        liveLoaded.set(src, liveImg);
      }
    }
  }

  const imgs = [...root.querySelectorAll("img")];
  const cache = new Map<string, Promise<string | null>>();

  const loadCached = (url: string): Promise<string | null> => {
    let p = cache.get(url);
    if (!p) {
      const liveImg = liveLoaded.get(url);
      const inlined = liveImg ? rasterizeImageElement(liveImg, 320) : null;
      p = inlined ? Promise.resolve(inlined) : fetchAsDataUrl(url);
      cache.set(url, p);
    }
    return p;
  };

  // Process in moderate batches for faster logo preparation without saturating WebKit
  const BATCH_SIZE = 10;
  for (let i = 0; i < imgs.length; i += BATCH_SIZE) {
    const batch = imgs.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (img) => {
        img.loading = "eager";
        img.decoding = "sync";
        const src = img.getAttribute("src") || img.src;
        if (!src || src.startsWith("data:")) return;

        let dataUrl = await loadCached(src);
        if (!dataUrl) {
          const fallbackUrl = localLogoFallbackFor(img, src);
          dataUrl = await loadCached(fallbackUrl);
        }

        if (dataUrl) {
          img.src = dataUrl;
          img.removeAttribute("srcset");
        } else {
          img.src = TRANSPARENT_PIXEL;
          img.removeAttribute("srcset");
          img.style.display = "none";
        }
      }),
    );
  }
}

function drawRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCenteredPageFooter(
  ctx: CanvasRenderingContext2D,
  pageWidth: number,
  contentBottomY: number,
  scale: number,
  pageNum: number,
  totalPages: number,
): void {
  const centerX = pageWidth / 2;
  const centerY = contentBottomY + Math.round(22 * scale);
  const label = `صفحه ${faCount(pageNum)} از ${faCount(totalPages)}`;

  ctx.save();
  ctx.font = `700 ${Math.round(10.5 * scale)}px Vazirmatn, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.direction = "rtl";

  const textWidth = ctx.measureText(label).width;
  const padX = Math.round(16 * scale);
  const pillW = Math.max(Math.round(92 * scale), textWidth + padX * 2);
  const pillH = Math.round(22 * scale);
  const pillX = centerX - pillW / 2;
  const pillY = centerY - pillH / 2;
  const radius = pillH / 2;

  // Flanking soft gradient lines
  const lineGap = Math.round(10 * scale);
  const leftLineGrad = ctx.createLinearGradient(0, centerY, pillX - lineGap, centerY);
  leftLineGrad.addColorStop(0, "rgba(15, 138, 124, 0)");
  leftLineGrad.addColorStop(1, "rgba(15, 136, 158, 0.35)");
  ctx.fillStyle = leftLineGrad;
  ctx.fillRect(
    0,
    centerY - Math.max(1, Math.round(0.75 * scale)),
    Math.max(0, pillX - lineGap),
    Math.max(1, Math.round(1.5 * scale)),
  );

  const rightStart = pillX + pillW + lineGap;
  const rightLineGrad = ctx.createLinearGradient(rightStart, centerY, pageWidth, centerY);
  rightLineGrad.addColorStop(0, "rgba(45, 100, 179, 0.35)");
  rightLineGrad.addColorStop(1, "rgba(45, 100, 179, 0)");
  ctx.fillStyle = rightLineGrad;
  ctx.fillRect(
    rightStart,
    centerY - Math.max(1, Math.round(0.75 * scale)),
    Math.max(0, pageWidth - rightStart),
    Math.max(1, Math.round(1.5 * scale)),
  );

  // Kashi 2.0 gradient pill
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
  pillGrad.addColorStop(0, "#0f8a7c");
  pillGrad.addColorStop(0.55, "#0f889e");
  pillGrad.addColorStop(1, "#2d64b3");

  ctx.shadowColor = "rgba(15, 136, 158, 0.24)";
  ctx.shadowBlur = Math.round(8 * scale);
  ctx.shadowOffsetY = Math.round(2 * scale);
  ctx.fillStyle = pillGrad;
  drawRoundRectPath(ctx, pillX, pillY, pillW, pillH, radius);
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, centerX, centerY + Math.round(0.5 * scale));
  ctx.restore();
}

function isIosDevice(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandalonePwa(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

async function triggerPdfDownload(
  blob: Blob,
  fileName: string,
): Promise<"done" | "needs-gesture"> {
  const safeName = `${fileName}.pdf`;
  const ios = isIosDevice();
  const standalone = isStandalonePwa();

  // On iOS (especially PWA standalone mode), <a download> on blob URLs is often ignored;
  // Web Share lets the user save directly to Files or share.
  if (ios && typeof navigator.share === "function") {
    try {
      const file = new File([blob], safeName, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: fileName });
        return "done";
      }
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === "AbortError") return "done";
      // After async canvas rendering, iOS WebKit may expire the transient user gesture.
      // Surface a single-tap button so the user can share/save with a fresh gesture.
      if (name === "NotAllowedError") return "needs-gesture";
    }
  }

  const url = URL.createObjectURL(blob);
  if (ios && standalone) {
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return "done";
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = safeName;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "done";
}

/**
 * «دانلود PDF» — writes the report as a PDF file and downloads it directly on both Web & PWA.
 */
export default function ReportPrint({ targetId, fileName }: { targetId: string; fileName: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);

  useEffect(() => {
    return () => {
      setPendingBlob(null);
    };
  }, [targetId, fileName]);

  async function savePendingBlob() {
    if (!pendingBlob) return;
    const safeName = `${fileName}.pdf`;
    try {
      if (typeof navigator.share === "function") {
        const file = new File([pendingBlob], safeName, { type: "application/pdf" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: fileName });
          setPendingBlob(null);
          return;
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        setPendingBlob(null);
        return;
      }
    }
    const url = URL.createObjectURL(pendingBlob);
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setPendingBlob(null);
  }

  async function download() {
    const sheet = document.getElementById(targetId);
    if (!sheet || busy) return;
    setBusy(true);
    setError(null);
    setPendingBlob(null);
    const frame = document.createElement("div");
    try {
      const [{ toCanvas, getFontEmbedCSS }, { jsPDF }] = await Promise.all([
        import("html-to-image"),
        import("jspdf"),
      ]);
      await document.fonts.ready;

      frame.className = "mrep-capture";
      const copy = sheet.cloneNode(true) as HTMLElement;
      copy.removeAttribute("id");
      copy.dataset.capture = "";
      copy
        .querySelectorAll(
          ".mrep-gpp-mobile-list, .mrep-st-mobile-list, .mrep-fx-mobile-list, .mrep-tx-mobile-list",
        )
        .forEach((el) => el.remove());
      await prepareImagesForCapture(copy, sheet);
      const viewport = document.createElement("div");
      viewport.style.width = `${SHEET_PX}px`;
      viewport.style.overflow = "hidden";
      viewport.style.background = "#ffffff";
      viewport.style.position = "relative";
      viewport.style.height = "auto";
      frame.appendChild(viewport);
      viewport.appendChild(copy);
      (sheet.parentElement ?? document.body).appendChild(frame);

      const top = copy.getBoundingClientRect().top;
      const height = Math.ceil(copy.scrollHeight);
      const contentW = PAGE_MM.w - 2 * PAGE_MM.x;
      const maxPagePx = Math.floor(((PAGE_MM.h - 2 * PAGE_MM.y) / contentW) * SHEET_PX);
      const isMultiPage = height > maxPagePx;
      const footerPx = isMultiPage ? FOOTER_PX : 0;
      const pagePx = maxPagePx - footerPx;
      const unbreakableBoxes = [...copy.querySelectorAll<HTMLElement>(UNBREAKABLE_ITEM_SELECTOR)]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { top: r.top - top, bottom: r.bottom - top, height: r.height };
        })
        .filter((b) => b.height > 0 && b.height <= pagePx);

      const breakCandidates = [...copy.querySelectorAll<HTMLElement>(BREAK_BEFORE)]
        .filter((el) => {
          const prev = el.previousElementSibling;
          if (prev && prev.matches(HEADING_PREV_SELECTOR)) return false;
          const atomicParent = el.parentElement?.closest<HTMLElement>(ATOMIC_CARD_SELECTOR);
          if (atomicParent && atomicParent.getBoundingClientRect().height <= pagePx) return false;
          return true;
        })
        .map((el) => {
          const elTop = el.getBoundingClientRect().top - top;
          const prev = el.previousElementSibling;
          const prevBottom = prev ? prev.getBoundingClientRect().bottom - top : null;
          return { elTop, prevBottom };
        });
      const breaks = computeSafeBreaks(breakCandidates, unbreakableBoxes);
      const topSections = [...copy.children].map((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const h = Math.max(0, r.height);
        const spacer = document.createElement("div");
        spacer.setAttribute("aria-hidden", "true");
        spacer.style.boxSizing = "border-box";
        spacer.style.height = `${h}px`;
        spacer.style.minHeight = `${h}px`;
        spacer.style.marginTop = cs.marginTop;
        spacer.style.marginBottom = cs.marginBottom;
        spacer.style.padding = "0";
        spacer.style.border = "0";
        spacer.style.background = "transparent";
        spacer.style.pointerEvents = "none";
        return {
          el,
          spacer,
          top: r.top - top,
          bottom: r.bottom - top,
        };
      });
      const windowedBodies = [...copy.querySelectorAll<HTMLTableSectionElement>(".mrep-table tbody")]
        .filter((tbody) => tbody.children.length > 30)
        .map((tbody) => {
          const table = tbody.closest("table");
          if (table) {
            const headerCells = [...table.querySelectorAll<HTMLTableCellElement>("thead th")];
            const colWidths = headerCells.map((th) => th.getBoundingClientRect().width);
            if (colWidths.length > 0 && colWidths.every((w) => w > 0)) {
              headerCells.forEach((th, idx) => {
                th.style.width = `${colWidths[idx]}px`;
              });
              table.style.tableLayout = "fixed";
            }
          }
          const rows = [...tbody.children].filter(
            (el): el is HTMLTableRowElement => el instanceof HTMLTableRowElement,
          );
          const measured = rows.map((el) => {
            const r = el.getBoundingClientRect();
            return { el, top: r.top - top, bottom: r.bottom - top };
          });
          return { tbody, rows: measured };
        });

      const cuts = pageCuts(height, pagePx, breaks);
      const totalPages = cuts.length - 1;
      const ios = isIosDevice();
      const maxRatio = ios ? 2.5 : 3.5;

      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });

      let useSkipFonts = false;
      let fontEmbedCSS: string | undefined;
      try {
        fontEmbedCSS = await getFontEmbedCSS(copy);
      } catch {
        useSkipFonts = true;
      }

      for (let i = 0; i < totalPages; i++) {
        const sliceTop = cuts[i];
        const sliceBottom = cuts[i + 1];
        const sliceH = Math.max(1, sliceBottom - sliceTop);
        viewport.style.height = `${sliceH}px`;
        copy.style.marginTop = "0";
        copy.style.transform = `translateY(${-sliceTop}px)`;

        const visibleTopSections: typeof topSections = [];
        copy.replaceChildren(
          ...topSections.map((s) => {
            if (s.bottom < sliceTop - 24 || s.top > sliceBottom + 24) return s.spacer;
            visibleTopSections.push(s);
            return s.el;
          }),
        );

        if (visibleTopSections.length > 0) {
          const firstVisible = visibleTopSections[0];
          const actualTop = firstVisible.el.getBoundingClientRect().top - copy.getBoundingClientRect().top;
          const sectionDrift = actualTop - firstVisible.top;
          if (Math.abs(sectionDrift) > 0.25) {
            copy.style.transform = `translateY(${-(sliceTop + sectionDrift)}px)`;
          }
        }

        for (const wb of windowedBodies) {
          const firstIdx = wb.rows.findIndex((r) => r.bottom > sliceTop + 0.5);
          const frag = document.createDocumentFragment();
          let spacerTd: HTMLTableCellElement | null = null;
          let beforeH = 0;
          if (firstIdx === -1) {
            const totalH = Math.max(0, wb.rows[wb.rows.length - 1].bottom - wb.rows[0].top);
            if (totalH > 0) {
              const spacer = document.createElement("tr");
              spacer.setAttribute("aria-hidden", "true");
              spacer.innerHTML = `<td colspan="99" style="height:${totalH}px;padding:0;border:0;background:transparent"></td>`;
              frag.appendChild(spacer);
            }
          } else {
            let lastIdx = firstIdx;
            while (lastIdx + 1 < wb.rows.length && wb.rows[lastIdx + 1].top < sliceBottom - 0.5) {
              lastIdx++;
            }
            beforeH = Math.max(0, wb.rows[firstIdx].top - wb.rows[0].top);
            if (beforeH > 0) {
              if (firstIdx % 2 === 0) {
                const parityRow = document.createElement("tr");
                parityRow.setAttribute("aria-hidden", "true");
                parityRow.style.display = "none";
                frag.appendChild(parityRow);
              }
              const spacer = document.createElement("tr");
              spacer.setAttribute("aria-hidden", "true");
              spacerTd = document.createElement("td");
              spacerTd.colSpan = 99;
              spacerTd.style.height = `${beforeH}px`;
              spacerTd.style.padding = "0";
              spacerTd.style.border = "0";
              spacerTd.style.background = "transparent";
              spacer.appendChild(spacerTd);
              frag.appendChild(spacer);
            }
            for (let k = firstIdx; k <= lastIdx; k++) {
              frag.appendChild(wb.rows[k].el);
            }
          }
          wb.tbody.replaceChildren(frag);
          if (firstIdx !== -1 && spacerTd) {
            const actualFirstTop = wb.rows[firstIdx].el.getBoundingClientRect().top - copy.getBoundingClientRect().top;
            const rowDrift = wb.rows[firstIdx].top - actualFirstTop;
            if (Math.abs(rowDrift) > 0.25) {
              spacerTd.style.height = `${Math.max(0, beforeH + rowDrift)}px`;
            }
          }
        }

        const maxPx = ios ? 5_800_000 : MAX_CANVAS_PIXELS;
        const ratio = Math.min(maxRatio, Math.sqrt(maxPx / (SHEET_PX * sliceH)));
        const baseOptions = {
          width: SHEET_PX,
          height: sliceH,
          backgroundColor: "#ffffff",
          imagePlaceholder: TRANSPARENT_PIXEL,
          skipAutoScale: true,
        };

        let sliceCanvas: HTMLCanvasElement;
        try {
          try {
            sliceCanvas = await toCanvas(viewport, {
              ...baseOptions,
              pixelRatio: ratio,
              skipFonts: useSkipFonts,
              ...(fontEmbedCSS && !useSkipFonts ? { fontEmbedCSS } : {}),
            });
          } catch {
            useSkipFonts = true;
            try {
              sliceCanvas = await toCanvas(viewport, {
                ...baseOptions,
                pixelRatio: ratio,
                skipFonts: true,
              });
            } catch {
              sliceCanvas = await toCanvas(viewport, {
                ...baseOptions,
                pixelRatio: 1,
                skipFonts: true,
              });
            }
          }
        } finally {
          for (const wb of windowedBodies) {
            wb.tbody.replaceChildren(...wb.rows.map((r) => r.el));
          }
          copy.replaceChildren(...topSections.map((s) => s.el));
        }

        const scale = sliceCanvas.width / SHEET_PX;
        const footerH = Math.round(footerPx * scale);
        let pageDataUrl: string;

        if (totalPages > 1 && footerH > 0) {
          const page = document.createElement("canvas");
          page.width = sliceCanvas.width;
          page.height = sliceCanvas.height + footerH;
          const ctx = page.getContext("2d");
          if (!ctx) throw new Error("canvas context unavailable");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, page.width, page.height);
          ctx.drawImage(sliceCanvas, 0, 0);
          drawCenteredPageFooter(ctx, page.width, sliceCanvas.height, scale, i + 1, totalPages);
          pageDataUrl = page.toDataURL("image/png");
          page.width = 0;
          page.height = 0;
        } else {
          pageDataUrl = sliceCanvas.toDataURL("image/png");
        }

        sliceCanvas.width = 0;
        sliceCanvas.height = 0;

        if (i > 0) pdf.addPage();
        pdf.addImage(
          pageDataUrl,
          "PNG",
          PAGE_MM.x,
          PAGE_MM.y,
          contentW,
          ((sliceH + footerPx) / SHEET_PX) * contentW,
          undefined,
          "MEDIUM",
        );
        if (i + 1 < totalPages) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      const pdfBlob = pdf.output("blob");
      const status = await triggerPdfDownload(pdfBlob, fileName);
      if (status === "needs-gesture") {
        setPendingBlob(pdfBlob);
      }
    } catch (err) {
      console.error("PDF export failed:", err);
      setError("ساخت فایل PDF ناموفق بود؛ دوباره امتحان کنید.");
    } finally {
      frame.remove();
      setBusy(false);
    }
  }

  return (
    <div className="mrep-print-wrap">
      <button type="button" className="btn btn-primary" onClick={download} disabled={busy} aria-busy={busy}>
        <Icon name={busy ? "clock" : "download"} size={16} />
        {busy ? "در حال ساخت PDF…" : "دانلود PDF"}
      </button>
      {pendingBlob && (
        <button type="button" className="btn btn-primary" onClick={savePendingBlob}>
          <Icon name="download" size={15} />
          فایل PDF آماده است — برای ذخیره بزنید
        </button>
      )}
      {error && <small className="mrep-print-err">{error}</small>}
    </div>
  );
}
