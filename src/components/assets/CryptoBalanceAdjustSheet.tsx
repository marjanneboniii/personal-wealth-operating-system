"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { addForgottenCryptoBalanceAction, type CryptoHoldingOption } from "@/app/actions/cryptoAdjust";
import AmountInput from "@/components/ui/AmountInput";
import AssetLogo from "@/components/ui/AssetLogo";
import Icon from "@/components/ui/Icon";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { D } from "@/domain/decimal";
import { currencyLabel, formatMoney, todayIso } from "@/lib/format";

/** Deterministic subtle accent tint per ticker for crisp visual separation. */
const SYMBOL_ACCENT: Record<string, { bg: string; ring: string; text: string }> = {
  BTC: { bg: "rgba(247, 147, 26, 0.14)", ring: "rgba(247, 147, 26, 0.35)", text: "#c26a00" },
  ETH: { bg: "rgba(98, 126, 234, 0.14)", ring: "rgba(98, 126, 234, 0.35)", text: "#4f63c8" },
  SOL: { bg: "rgba(20, 241, 149, 0.14)", ring: "rgba(20, 241, 149, 0.35)", text: "#0d9f6e" },
  BNB: { bg: "rgba(243, 186, 47, 0.16)", ring: "rgba(243, 186, 47, 0.40)", text: "#b07d08" },
  TON: { bg: "rgba(0, 152, 234, 0.14)", ring: "rgba(0, 152, 234, 0.35)", text: "#0077b6" },
  XRP: { bg: "rgba(56, 189, 248, 0.14)", ring: "rgba(56, 189, 248, 0.35)", text: "#0284c7" },
};

const DEFAULT_ACCENT = {
  bg: "color-mix(in oklab, var(--signal-mint, #10b981) 14%, transparent)",
  ring: "color-mix(in oklab, var(--signal-mint, #10b981) 35%, transparent)",
  text: "var(--positive)",
};

function accentFor(symbol: string) {
  return SYMBOL_ACCENT[symbol.toUpperCase()] ?? DEFAULT_ACCENT;
}

/** Tokenized gold tickers are never exposed in Latin inside asset forms. */
function isHiddenLatinTicker(symbol: string): boolean {
  const code = symbol.trim().toUpperCase();
  return code === "XAUT" || code === "PAXG";
}

export default function CryptoBalanceAdjustSheet({
  options,
}: {
  options: CryptoHoldingOption[];
}) {
  const router = useRouter();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [accountId, setAccountId] = useState(options[0]?.accountId ?? "");
  const [extraQty, setExtraQty] = useState("");
  const [avgBuyUsd, setAvgBuyUsd] = useState("");
  const [entryDate, setEntryDate] = useState(todayIso());
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) {
        if (pickerOpen) setPickerOpen(false);
        else setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, pending, pickerOpen]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.symbol.toLowerCase().includes(q) ||
        (o.walletName ?? "").toLowerCase().includes(q),
    );
  }, [options, search]);

  if (options.length === 0) return null;

  const selected = options.find((o) => o.accountId === accountId) ?? options[0];
  const tone = accentFor(selected.symbol);

  const qtyDec = extraQty ? (() => { try { return D(extraQty); } catch { return D("0"); } })() : D("0");
  const priceDec = avgBuyUsd ? (() => { try { return D(avgBuyUsd); } catch { return D("0"); } })() : D("0");
  const totalUsd = qtyDec.gt(0) && priceDec.gt(0) ? qtyDec.mul(priceDec) : D("0");
  const canSubmit = !!selected && qtyDec.gt(0) && priceDec.gt(0) && !pending;

  const openSheet = () => {
    setMessage("");
    setOk(false);
    setPickerOpen(false);
    setSearch("");
    setOpen(true);
  };

  const closeSheet = () => {
    if (pending) return;
    setPickerOpen(false);
    setOpen(false);
  };

  const pickOption = (id: string) => {
    setAccountId(id);
    setPickerOpen(false);
    setSearch("");
    setMessage("");
  };

  const submit = () => {
    if (!selected) return;
    startTransition(async () => {
      const res = await addForgottenCryptoBalanceAction({
        accountId: selected.accountId,
        extraQuantity: extraQty,
        avgBuyPriceUsd: avgBuyUsd,
        entryDate,
        note,
      });
      setOk(res.ok);
      setMessage(res.message);
      if (res.ok) {
        setExtraQty("");
        setAvgBuyUsd("");
        setNote("");
        router.refresh();
      }
    });
  };

  const dialog =
    open && mounted
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
            style={{ background: "rgba(13, 23, 38, 0.58)", backdropFilter: "blur(6px)" }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="crypto-adjust-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeSheet();
            }}
          >
            <div
              className="flex w-full flex-col overflow-hidden rounded-t-[26px] sm:max-w-[500px] sm:rounded-[26px]"
              style={{
                maxHeight: "92dvh",
                maxWidth: "100vw",
                background: "var(--surface, var(--paper-000, #ffffff))",
                border: "1px solid var(--border)",
                boxShadow: "var(--shadow-lg)",
              }}
              dir="rtl"
            >
              {/* Drag handle (mobile / PWA bottom sheet) */}
              <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
                <span
                  className="h-1.5 w-11 rounded-full"
                  style={{ background: "var(--border-strong)" }}
                />
              </div>

              {/* Colored Header Banner */}
              <div
                className="relative flex items-start justify-between gap-3 px-4 pb-4 pt-3 sm:px-5 sm:pt-5"
                style={{
                  background: `linear-gradient(135deg, ${tone.bg} 0%, color-mix(in oklab, var(--signal-mint, #10b981) 8%, transparent) 100%)`,
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                    style={{
                      background: "var(--surface, var(--paper-000, #ffffff))",
                      border: `1px solid ${tone.ring}`,
                      boxShadow: "var(--shadow-sm)",
                      color: tone.text,
                    }}
                    aria-hidden="true"
                  >
                    <Icon name="coins" size={20} />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="crypto-adjust-title"
                      className="text-[length:var(--fs-md)] font-bold leading-6"
                    >
                      اصلاح موجودی رمزارز
                    </h2>
                    <p className="muted mt-1 text-[length:var(--fs-xs)] leading-5">
                      برای مانده جاافتاده؛ بدون تغییر در پول نقد، درآمد، هزینه یا بودجه ثبت می‌شود.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closeSheet}
                  disabled={pending}
                  aria-label="بستن"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors"
                  style={{
                    background: "color-mix(in oklab, var(--surface, #ffffff) 75%, transparent)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <Icon name="x" size={18} />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <div className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5 sm:py-5">
                {/* Interactive Crypto & Wallet Selector */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[length:var(--fs-xs)] font-semibold">انتخاب رمزارز و کیف پول</span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        background: "var(--sunken, var(--action-soft))",
                        color: "var(--ink-500, var(--muted))",
                      }}
                    >
                      {options.length} دارایی
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPickerOpen((v) => !v)}
                    aria-expanded={pickerOpen}
                    aria-haspopup="listbox"
                    className="flex w-full items-center justify-between gap-3 rounded-2xl p-3 text-right transition-all"
                    style={{
                      minHeight: "64px",
                      background: pickerOpen
                        ? tone.bg
                        : "var(--sunken, rgba(13, 23, 38, 0.035))",
                      border: `1.5px solid ${pickerOpen ? tone.ring : "var(--border-strong)"}`,
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full p-1"
                        style={{
                          background: "var(--surface, #ffffff)",
                          border: `1px solid ${tone.ring}`,
                          boxShadow: "var(--shadow-sm)",
                        }}
                      >
                        <AssetLogo
                          symbol={selected.symbol}
                          name={selected.name}
                          size={30}
                          radius={999}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[length:var(--fs-sm)] font-bold">
                            {selected.name}
                          </span>
                          {!isHiddenLatinTicker(selected.symbol) && (
                            <span
                              className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold"
                              dir="ltr"
                              style={{ background: tone.bg, color: tone.text }}
                            >
                              {selected.symbol}
                            </span>
                          )}
                        </div>
                        <div className="muted mt-0.5 truncate text-[length:var(--fs-xs)]">
                          {selected.walletName ? `کیف پول / محل نگهداری: ${selected.walletName}` : "برای تغییر رمزارز لمس کنید"}
                        </div>
                      </div>
                    </div>

                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform duration-200"
                      style={{
                        background: "var(--surface, #ffffff)",
                        border: "1px solid var(--border)",
                        transform: pickerOpen ? "rotate(180deg)" : "rotate(0deg)",
                      }}
                      aria-hidden="true"
                    >
                      <Icon name="chevronDown" size={16} />
                    </span>
                  </button>

                  {/* Expanded Visual Crypto Picker List */}
                  {pickerOpen && (
                    <div
                      className="space-y-2 rounded-2xl p-2.5"
                      style={{
                        background: "var(--surface-elev, var(--surface, #ffffff))",
                        border: "1px solid var(--border-strong)",
                        boxShadow: "var(--shadow-md)",
                      }}
                      role="listbox"
                      aria-label="فهرست رمزارزهای کاربر"
                    >
                      {options.length > 5 && (
                        <input
                          type="search"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="جستجوی نام رمزارز یا کیف پول…"
                          className="field w-full"
                          style={{ minHeight: "42px" }}
                        />
                      )}

                      <div className="max-h-56 space-y-1.5 overflow-y-auto pl-0.5">
                        {filteredOptions.length === 0 ? (
                          <p className="muted py-3 text-center text-[length:var(--fs-xs)]">
                            موردی با این جستجو پیدا نشد.
                          </p>
                        ) : (
                          filteredOptions.map((opt) => {
                            const isSelected = opt.accountId === selected.accountId;
                            const optTone = accentFor(opt.symbol);
                            return (
                              <button
                                key={opt.accountId}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => pickOption(opt.accountId)}
                                className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-right transition-colors"
                                style={{
                                  minHeight: "54px",
                                  background: isSelected
                                    ? optTone.bg
                                    : "transparent",
                                  border: `1px solid ${isSelected ? optTone.ring : "var(--border)"}`,
                                }}
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <div
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                                    style={{
                                      background: "var(--surface, #ffffff)",
                                      border: "1px solid var(--border)",
                                    }}
                                  >
                                    <AssetLogo
                                      symbol={opt.symbol}
                                      name={opt.name}
                                      size={24}
                                      radius={999}
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate text-[length:var(--fs-sm)] font-semibold">
                                        {opt.name}
                                      </span>
                                      {!isHiddenLatinTicker(opt.symbol) && (
                                        <span
                                          className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                                          dir="ltr"
                                          style={{ background: optTone.bg, color: optTone.text }}
                                        >
                                          {opt.symbol}
                                        </span>
                                      )}
                                    </div>
                                    {opt.walletName && (
                                      <div className="muted truncate text-[11px]">
                                        {opt.walletName}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <span
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                                  style={{
                                    background: isSelected ? "var(--positive)" : "transparent",
                                    color: "#ffffff",
                                    border: isSelected ? "none" : "1.5px solid var(--border-strong)",
                                  }}
                                  aria-hidden="true"
                                >
                                  {isSelected && <Icon name="check" size={14} />}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Amount & Avg Buy Price Grid */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="flex items-center justify-between text-[length:var(--fs-xs)] font-semibold">
                      <span>مقدار اضافی</span>
                      <span
                        className={isHiddenLatinTicker(selected.symbol) ? "rounded px-1.5 py-0.5 text-[10px] font-bold" : "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"}
                        dir={isHiddenLatinTicker(selected.symbol) ? "rtl" : "ltr"}
                        style={{ background: tone.bg, color: tone.text }}
                      >
                        {isHiddenLatinTicker(selected.symbol) ? currencyLabel(selected.symbol) : selected.symbol}
                      </span>
                    </span>
                    <AmountInput
                      className="field num w-full"
                      style={{ minHeight: "46px" }}
                      dir="ltr"
                      inputMode="decimal"
                      maxDecimals={Math.min(selected.decimals ?? 8, 12)}
                      value={extraQty}
                      onChange={(e) => setExtraQty(e.target.value.replace(/[^0-9.]/g, ""))}
                      unit={selected.symbol}
                      placeholder="مثلاً 0.25"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="flex items-center justify-between text-[length:var(--fs-xs)] font-semibold">
                      <span>میانگین خرید هر واحد</span>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                        dir="ltr"
                        style={{ background: "var(--positive-soft)", color: "var(--positive)" }}
                      >
                        USD
                      </span>
                    </span>
                    <AmountInput
                      className="field num w-full"
                      style={{ minHeight: "46px" }}
                      dir="ltr"
                      inputMode="decimal"
                      maxDecimals={6}
                      value={avgBuyUsd}
                      onChange={(e) => setAvgBuyUsd(e.target.value.replace(/[^0-9.]/g, ""))}
                      unit="usd"
                      placeholder="مثلاً 3200"
                    />
                  </label>
                </div>

                {/* Live Summary Card */}
                <div
                  className="rounded-2xl px-3.5 py-3 transition-colors"
                  style={{
                    background: totalUsd.gt(0)
                      ? "var(--positive-soft)"
                      : "var(--sunken, rgba(13, 23, 38, 0.035))",
                    border: `1px solid ${
                      totalUsd.gt(0)
                        ? "color-mix(in oklab, var(--positive) 30%, transparent)"
                        : "var(--border)"
                    }`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[length:var(--fs-xs)] font-medium" style={{ color: totalUsd.gt(0) ? "var(--positive)" : undefined }}>
                      بهای تمام‌شده کل لات جدید
                    </span>
                    <strong
                      className="num text-[length:var(--fs-sm)] font-bold"
                      dir="ltr"
                      style={{ color: totalUsd.gt(0) ? "var(--positive)" : "var(--ink-500, var(--muted))" }}
                    >
                      {totalUsd.gt(0) ? formatMoney(totalUsd.toString(), "USD") : "$0.00"}
                    </strong>
                  </div>
                  <p className="muted mt-1 text-[11px] leading-4">
                    در سرفصل حقوق مالکانه (اختلاف تطبیق حساب‌ها) ثبت می‌شود و تاثیری روی موجودی بانکی ندارد.
                  </p>
                </div>

                {/* Date & Optional Note */}
                <div className="grid grid-cols-1 gap-3.5 pt-0.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <span className="block text-[length:var(--fs-xs)] font-semibold">تاریخ ثبت</span>
                    <JalaliDatePicker value={entryDate} onChange={setEntryDate} ariaLabel="تاریخ ثبت" />
                  </div>
                  <label className="block space-y-1.5">
                    <span className="block text-[length:var(--fs-xs)] font-semibold">یادداشت (اختیاری)</span>
                    <input
                      className="field w-full"
                      style={{ minHeight: "46px" }}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={120}
                      placeholder="مثلاً مانده قدیمی در کیف پول"
                    />
                  </label>
                </div>

                {/* Status / Error Message */}
                {message && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-[length:var(--fs-xs)] leading-5"
                    style={{
                      background: ok ? "var(--positive-soft)" : "var(--negative-soft)",
                      color: ok ? "var(--positive)" : "var(--negative)",
                      border: `1px solid ${ok ? "color-mix(in oklab, var(--positive) 28%, transparent)" : "color-mix(in oklab, var(--negative) 28%, transparent)"}`,
                    }}
                  >
                    <Icon name={ok ? "check" : "alert"} size={16} />
                    <span>{message}</span>
                  </div>
                )}
              </div>

              {/* Sticky Footer with iPhone PWA Safe Area */}
              <div
                className="flex items-center gap-2.5 px-4 pt-3 sm:px-5 sm:pb-4"
                style={{
                  paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
                  borderTop: "1px solid var(--border)",
                  background: "var(--surface, var(--paper-000, #ffffff))",
                }}
              >
                <button
                  type="button"
                  className="btn flex-1 font-bold transition-all"
                  style={{
                    minHeight: "48px",
                    borderRadius: "14px",
                    background: canSubmit ? "var(--action)" : "var(--border-strong)",
                    color: canSubmit ? "var(--on-ink, var(--paper-000, #ffffff))" : "var(--ink-500, #687887)",
                    opacity: canSubmit ? 1 : 0.7,
                  }}
                  disabled={!canSubmit}
                  onClick={submit}
                >
                  {pending ? "در حال ثبت…" : "تأیید و ثبت موجودی"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost px-4"
                  style={{ minHeight: "48px", borderRadius: "14px" }}
                  disabled={pending}
                  onClick={closeSheet}
                >
                  بستن
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        className="inline-flex items-center gap-1.5 rounded-xl px-3 text-[length:var(--fs-xs)] font-semibold transition-all"
        style={{
          minHeight: "44px",
          background: "var(--accent-soft)",
          color: "var(--positive)",
          border: "1px solid color-mix(in oklab, var(--positive) 28%, transparent)",
        }}
      >
        <Icon name="plus" size={16} />
        اصلاح موجودی
      </button>
      {dialog}
    </>
  );
}
