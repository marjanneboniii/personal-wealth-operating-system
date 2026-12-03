"use client";

import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Icon from "@/components/ui/Icon";

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/** True inside a sheet's content — a sheet opened from there is nested. */
const InSheet = createContext(false);

/** Open sheets, oldest first. Only the last one owns the keyboard. */
const openSheets: object[] = [];

/**
 * Sheet — bottom sheet on mobile, centered dialog on desktop.
 * Accessible: role=dialog, Escape closes, focus is moved inside,
 * body scroll is locked while open.
 * Mobile-hardened: touch-action, pointer-events isolation, scroll lock fix.
 */
export default function Sheet({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const nested = useContext(InSheet);
  const mounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  // Callers pass an inline onClose. Reading it through a ref keeps the effect
  // below tied to `open` only — otherwise every parent render re-ran it, which
  // yanked focus back to the first control and swallowed taps inside the sheet.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    // Remember what had focus so it can be restored on close.
    restoreRef.current = document.activeElement as HTMLElement | null;
    const token = {};
    openSheets.push(token);

    const FOCUSABLE =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const onKey = (e: KeyboardEvent) => {
      // A sheet opened from inside this one (e.g. «انتخاب حساب» in a form
      // sheet) owns the keyboard: Escape closes only it, Tab stays in it.
      if (openSheets[openSheets.length - 1] !== token) return;
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      // Focus trap: Tab cycles inside the dialog and never escapes to the
      // page behind it.
      if (e.key !== "Tab") return;
      const panel = ref.current;
      if (!panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (!items.length) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    // Lock scroll without mutating touch-action on <body> (which causes iOS/PWA viewport jump/flicker)
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = (document.body.style as any).overscrollBehavior;
    document.body.style.overflow = "hidden";
    (document.body.style as any).overscrollBehavior = "contain";
    // Move focus inside without scrolling the underlying page
    requestAnimationFrame(() => {
      const panel = ref.current;
      if (!panel) return;
      (panel.querySelector<HTMLElement>("a, button, input, [tabindex]") ?? panel).focus({ preventScroll: true });
    });
    return () => {
      document.removeEventListener("keydown", onKey);
      openSheets.splice(openSheets.indexOf(token), 1);
      document.body.style.overflow = prevOverflow;
      (document.body.style as any).overscrollBehavior = prevOverscroll;
      // Return focus to the control that opened the sheet without jumping scroll.
      restoreRef.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const sheet = (
    <div
      className={`sheet-overlay fixed inset-0 ${nested ? "z-[90]" : "z-[80]"} flex flex-col justify-end sm:items-center sm:justify-center`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? "sheet-title" : undefined}
      aria-label={title ? undefined : "گفتگو"}
      style={{ touchAction: "manipulation" }}
    >
      {/* Scrim — presentational only. It must NOT be a focusable button: the
          close affordance is the header button and Escape, so a screen-reader
          user never meets a second, meaningless «بستن» control in the tab order. */}
      <div
        aria-hidden="true"
        className="fade-in absolute inset-0"
        style={{
          background: "var(--overlay)",
          backdropFilter: "blur(2px)",
          touchAction: "manipulation",
        }}
        onClick={onClose}
        onTouchStart={(e) => {
          // Prevent ghost clicks on mobile when sheet is open
          e.preventDefault();
        }}
      />
      <div
        ref={ref}
        tabIndex={-1}
        className={`sheet-panel sheet-in relative flex w-full flex-col overflow-hidden rounded-t-[var(--r-lg)] border outline-none sm:rounded-[var(--r-lg)] ${
          wide ? "sm:w-[640px]" : "sm:w-[440px]"
        }`}
        style={{
          background: "var(--surface-elev)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-lg)",
          /* The panel is a flex child of a `fixed inset-0` overlay, so 100% is
             always the *real* visible viewport — including iOS standalone PWA,
             where `dvh`/`vh` can overshoot behind the home indicator. The sheet
             therefore can never extend below the bottom of the screen. */
          maxHeight: "calc(100% - 1.25rem)",
          touchAction: "pan-y",
          overscrollBehavior: "contain",
          WebkitOverflowScrolling: "touch" as any,
        }}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full sm:hidden" style={{ background: "var(--border-strong)" }} />
        {title && (
          <div className="flex shrink-0 items-center justify-between border-b px-4 py-3" style={{ borderColor: "var(--border)" }}>
            <h2 id="sheet-title" className="text-[length:var(--fs-md)] font-semibold">
              {title}
            </h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="بستن" style={{ touchAction: "manipulation" }}>
              <Icon name="x" size={17} />
            </button>
          </div>
        )}
        <div
          className="min-h-0 flex-1 overflow-y-auto"
          style={{
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch" as any,
            /* Last row stays reachable above the iOS home indicator. */
            paddingBottom: "env(safe-area-inset-bottom)",
          }}
          onTouchMove={(e) => e.stopPropagation()}
        >
          <InSheet.Provider value={true}>{children}</InSheet.Provider>
        </div>
      </div>
    </div>
  );

  // Always portal to <body> once mounted so fixed overlays never get clipped or
  // flicker inside a parent card/transform/backdrop-filter container (Web & PWA).
  return mounted ? createPortal(sheet, document.body) : null;
}
