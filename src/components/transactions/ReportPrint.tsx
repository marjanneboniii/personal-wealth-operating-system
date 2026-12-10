"use client";
import { useState } from "react";
import Icon from "@/components/ui/Icon";
import { faCount } from "@/lib/format";

/** The sheet is laid out at A4 width (210mm at 96dpi) whatever the screen. */
const SHEET_PX = 794;
const PAGE_MM = { w: 210, h: 297, x: 11, y: 12 };
const FOOTER_PX = 40;
/** iOS Safari refuses canvases above ~16.7M pixels; stay under it. */
const MAX_CANVAS_PIXELS = 16_000_000;
/** A page may end only where one of these begins — never through a line of text. */
const BREAK_BEFORE =
  ".mrep > *, .mrep-section > *, .mrep-cols > *, .mrep-shares > li, .mrep-top > li, .mrep-acct-grid > li, .mrep-stable-paths > li, .mrep-table tr, .mrep-foot > p";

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

/**
 * Inline all <img> elements as data URLs before html-to-image renders,
 * and gracefully hide any external CORS-blocked image so canvas export
 * never throws or falls back to the OS print dialog.
 */
async function prepareImagesForCapture(root: HTMLElement): Promise<void> {
  const imgs = [...root.querySelectorAll("img")];
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute("src") || img.src;
      if (!src || src.startsWith("data:")) return;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      try {
        const res = await fetch(src, {
          mode: "cors",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        const dataUrl = await blobToDataUrl(blob);
        img.src = dataUrl;
        img.removeAttribute("srcset");
      } catch {
        img.style.display = "none";
      } finally {
        clearTimeout(timer);
      }
    }),
  );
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
  ctx.fillRect(0, centerY - Math.max(1, Math.round(0.75 * scale)), Math.max(0, pillX - lineGap), Math.max(1, Math.round(1.5 * scale)));

  const rightStart = pillX + pillW + lineGap;
  const rightLineGrad = ctx.createLinearGradient(rightStart, centerY, pageWidth, centerY);
  rightLineGrad.addColorStop(0, "rgba(45, 100, 179, 0.35)");
  rightLineGrad.addColorStop(1, "rgba(45, 100, 179, 0)");
  ctx.fillStyle = rightLineGrad;
  ctx.fillRect(rightStart, centerY - Math.max(1, Math.round(0.75 * scale)), Math.max(0, pageWidth - rightStart), Math.max(1, Math.round(1.5 * scale)));

  // Kashi 2.0 gradient pill
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
  pillGrad.addColorStop(0, "#0f8a7c");
  pillGrad.addColorStop(0.55, "#0f889e");
  pillGrad.addColorStop(1, "#2d64b3");

  ctx.shadowColor = "rgba(15, 136, 158, 0.24)";
  ctx.shadowBlur = Math.round(8 * scale);
  ctx.shadowOffsetY = Math.round(2 * scale);
  ctx.fillStyle = pillGrad;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, radius);
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, centerX, centerY + Math.round(0.5 * scale));
  ctx.restore();
}

async function triggerPdfDownload(blob: Blob, fileName: string): Promise<void> {
  const safeName = `${fileName}.pdf`;
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  // On iOS PWA standalone mode, <a download> is ignored by WebKit; Web Share saves directly to Files.
  if (isIos && isStandalone && typeof navigator.share === "function") {
    try {
      const file = new File([blob], safeName, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: fileName });
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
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
}

/**
 * «دانلود PDF» — writes the report as a PDF file and downloads it directly on both Web & PWA.
 */
export default function ReportPrint({ targetId, fileName }: { targetId: string; fileName: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    const sheet = document.getElementById(targetId);
    if (!sheet || busy) return;
    setBusy(true);
    setError(null);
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

      const ratio = Math.min(2, Math.sqrt(MAX_CANVAS_PIXELS / (SHEET_PX * height)));
      const options = { width: SHEET_PX, height, backgroundColor: "#ffffff" };

      // Safari draws web fonts only from the second render on: a cheap first pass loads them.
      try {
        await toCanvas(copy, { ...options, pixelRatio: 0.1 });
      } catch {
        // Ignore warm-up pass errors
      }

      let canvas: HTMLCanvasElement;
      try {
        canvas = await toCanvas(copy, { ...options, pixelRatio: ratio });
      } catch {
        canvas = await toCanvas(copy, { ...options, pixelRatio: ratio, skipFonts: true });
      }

      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      const scale = canvas.width / SHEET_PX;
      const footerH = Math.round(footerPx * scale);
      const totalPages = cuts.length - 1;

      for (let i = 0; i < totalPages; i++) {
        const sliceH = cuts[i + 1] - cuts[i];
        const srcY = Math.floor(cuts[i] * scale);
        const srcH = Math.min(Math.ceil(sliceH * scale), canvas.height - srcY);
        const page = document.createElement("canvas");
        page.width = canvas.width;
        page.height = Math.ceil(sliceH * scale) + footerH;
        const ctx = page.getContext("2d")!;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, page.width, page.height);
        if (srcH > 0) {
          ctx.drawImage(canvas, 0, srcY, canvas.width, srcH, 0, 0, page.width, srcH);
        }

        if (totalPages > 1) {
          drawCenteredPageFooter(ctx, page.width, Math.ceil(sliceH * scale), scale, i + 1, totalPages);
        }

        if (i > 0) pdf.addPage();
        pdf.addImage(
          page.toDataURL("image/jpeg", 0.92),
          "JPEG",
          PAGE_MM.x,
          PAGE_MM.y,
          contentW,
          ((sliceH + footerPx) / SHEET_PX) * contentW,
        );
      }

      const pdfBlob = pdf.output("blob");
      await triggerPdfDownload(pdfBlob, fileName);
    } catch {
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
      {error && <small className="mrep-print-err">{error}</small>}
    </div>
  );
}
