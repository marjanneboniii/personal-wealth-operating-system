"use client";
import { useEffect, useState } from "react";
import Icon from "@/components/ui/Icon";
import { faCount } from "@/lib/format";

/** The sheet is laid out at A4 width (210mm at 96dpi) whatever the screen. */
const SHEET_PX = 794;
const PAGE_MM = { w: 210, h: 297, x: 11, y: 12 };
const FOOTER_PX = 42;
/** Per-page canvas pixel ceiling: 3x (~2382x3150) on desktop/web, 2x on iOS Safari/PWA. */
const MAX_CANVAS_PIXELS_WEB = 9_500_000;
const MAX_CANVAS_PIXELS_IOS = 4_200_000;
const TRANSPARENT_PIXEL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
/**
 * A page may end only where one of these begins — never through a line of text,
 * and never right after a section heading or table header (no orphan titles).
 */
const BREAK_BEFORE =
  ".mrep > *, .mrep-section > :not(:first-child):not(:nth-child(2)), .mrep-cols > *, .mrep-shares > li, .mrep-top > li, .mrep-acct-grid > li, .mrep-stable-paths > li, .mrep-table tbody tr:not(:first-child), .mrep-foot > p";

/** Greedy page cuts at the last allowed break that fits; a block taller than a page is cut where it must be. */
function pageCuts(height: number, pageHeight: number, breaks: number[]): number[] {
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

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function fetchImageAsDataUrl(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      mode: "cors",
      credentials: "same-origin",
      signal: controller.signal,
    });
    if (!res.ok) throw new Error("fetch failed");
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) throw new Error("not an image");
    return await blobToDataUrl(blob);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Inline all <img> elements as data URLs before html-to-image renders.
 * External images blocked by CORS (e.g. CoinGecko crypto/stablecoin logos)
 * are fetched through the same-origin `/api/logo-proxy` route so they
 * appear crisply in the PDF instead of being hidden.
 */
async function prepareImagesForCapture(root: HTMLElement): Promise<void> {
  const imgs = [...root.querySelectorAll("img")];
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute("src") || img.src;
      if (!src || src.startsWith("data:")) return;
      try {
        const dataUrl = await fetchImageAsDataUrl(src, 2500);
        img.src = dataUrl;
        img.removeAttribute("srcset");
        return;
      } catch {
        // Retry external https:// images via same-origin proxy (bypasses CORS)
      }
      if (src.startsWith("https://")) {
        try {
          const proxied = `/api/logo-proxy?url=${encodeURIComponent(src)}`;
          const dataUrl = await fetchImageAsDataUrl(proxied, 4500);
          img.src = dataUrl;
          img.removeAttribute("srcset");
          return;
        } catch {
          // Fall through to hide if unreachable/offline
        }
      }
      img.style.display = "none";
    }),
  );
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
  footerTopY: number,
  scale: number,
  pageNum: number,
  totalPages: number,
): void {
  const centerX = pageWidth / 2;
  const centerY = footerTopY + Math.round(22 * scale);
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

function isIosStandalonePwa(): boolean {
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && isStandalone;
}

async function triggerPdfDownload(
  blob: Blob,
  fileName: string,
): Promise<"done" | "needs-gesture"> {
  const safeName = `${fileName}.pdf`;

  // On iOS PWA standalone mode, <a download> is ignored by WebKit; Web Share saves directly to Files.
  if (isIosStandalonePwa() && typeof navigator.share === "function") {
    try {
      const file = new File([blob], safeName, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: fileName });
        return "done";
      }
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === "AbortError") return "done";
      if (name === "NotAllowedError") return "needs-gesture";
    }
  }

  const url = URL.createObjectURL(blob);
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
 * «دانلود PDF» — writes the report as a crisp HQ PDF file and downloads it directly on both Web & PWA.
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
      const [{ toCanvas }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
      await document.fonts.ready;

      frame.className = "mrep-capture";
      const copy = sheet.cloneNode(true) as HTMLElement;
      copy.removeAttribute("id");
      copy.dataset.capture = "";
      await prepareImagesForCapture(copy);
      frame.appendChild(copy);
      sheet.parentElement!.appendChild(frame);

      const top = copy.getBoundingClientRect().top;
      const height = Math.ceil(copy.scrollHeight);
      const breaks = [...copy.querySelectorAll<HTMLElement>(BREAK_BEFORE)].map((el) =>
        Math.floor(el.getBoundingClientRect().top - top),
      );
      const contentW = PAGE_MM.w - 2 * PAGE_MM.x;
      const maxPagePx = Math.floor(((PAGE_MM.h - 2 * PAGE_MM.y) / contentW) * SHEET_PX);
      const isMultiPage = height > maxPagePx;
      const footerPx = isMultiPage ? FOOTER_PX : 0;
      const pagePx = maxPagePx - footerPx;
      const cuts = pageCuts(height, pagePx, breaks);
      const totalPages = cuts.length - 1;
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const maxRatio = isIos ? 2 : 3;
      const maxPixels = isIos ? MAX_CANVAS_PIXELS_IOS : MAX_CANVAS_PIXELS_WEB;

      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      const viewport = document.createElement("div");
      viewport.style.width = `${SHEET_PX}px`;
      viewport.style.overflow = "hidden";
      viewport.style.background = "#ffffff";
      viewport.style.position = "relative";
      frame.appendChild(viewport);
      viewport.appendChild(copy);

      let useSkipFonts = false;

      for (let i = 0; i < totalPages; i++) {
        const sliceH = Math.max(1, cuts[i + 1] - cuts[i]);
        viewport.style.height = `${sliceH}px`;
        copy.style.marginTop = `${-cuts[i]}px`;

        const ratio = Math.min(maxRatio, Math.sqrt(maxPixels / (SHEET_PX * sliceH)));
        const baseOptions = {
          width: SHEET_PX,
          height: sliceH,
          backgroundColor: "#ffffff",
          imagePlaceholder: TRANSPARENT_PIXEL,
        };

        // Safari draws web fonts only from the second render on: a cheap first pass loads them.
        if (i === 0) {
          try {
            await toCanvas(viewport, { ...baseOptions, pixelRatio: 0.1 });
          } catch {
            // Ignore warm-up pass errors
          }
        }

        let sliceCanvas: HTMLCanvasElement;
        try {
          sliceCanvas = await toCanvas(viewport, {
            ...baseOptions,
            pixelRatio: ratio,
            skipFonts: useSkipFonts,
          });
        } catch {
          useSkipFonts = true;
          sliceCanvas = await toCanvas(viewport, {
            ...baseOptions,
            pixelRatio: ratio,
            skipFonts: true,
          });
        }

        const scale = sliceCanvas.width / SHEET_PX;
        let pageDataUrl: string;
        let outHeightMm: number;

        if (totalPages > 1) {
          // Fixed A4 page canvas so the page footer always aligns at the exact same bottom position
          const fullPageH = Math.round(maxPagePx * scale);
          const footerTopY = Math.round(pagePx * scale);
          const page = document.createElement("canvas");
          page.width = sliceCanvas.width;
          page.height = fullPageH;
          const ctx = page.getContext("2d");
          if (!ctx) throw new Error("canvas context unavailable");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, page.width, page.height);
          ctx.drawImage(sliceCanvas, 0, 0);
          drawCenteredPageFooter(ctx, page.width, footerTopY, scale, i + 1, totalPages);
          pageDataUrl = page.toDataURL("image/png");
          outHeightMm = (maxPagePx / SHEET_PX) * contentW;
          page.width = 0;
          page.height = 0;
        } else {
          pageDataUrl = sliceCanvas.toDataURL("image/png");
          outHeightMm = (sliceH / SHEET_PX) * contentW;
        }

        sliceCanvas.width = 0;
        sliceCanvas.height = 0;

        if (i > 0) pdf.addPage();
        pdf.addImage(pageDataUrl, "PNG", PAGE_MM.x, PAGE_MM.y, contentW, outHeightMm, undefined, "FAST");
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
        <button type="button" className="btn btn-secondary" onClick={savePendingBlob}>
          <Icon name="download" size={15} />
          ذخیره فایل PDF آماده
        </button>
      )}
      {error && <small className="mrep-print-err">{error}</small>}
    </div>
  );
}
