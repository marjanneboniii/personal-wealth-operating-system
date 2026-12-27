"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addForgottenCryptoBalanceAction, type CryptoHoldingOption } from "@/app/actions/cryptoAdjust";
import AmountInput from "@/components/ui/AmountInput";
import AssetLogo from "@/components/ui/AssetLogo";
import Icon from "@/components/ui/Icon";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { D } from "@/domain/decimal";
import { formatMoney, todayIso } from "@/lib/format";

export default function CryptoBalanceAdjustSheet({
  options,
}: {
  options: CryptoHoldingOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState(options[0]?.accountId ?? "");
  const [extraQty, setExtraQty] = useState("");
  const [avgBuyUsd, setAvgBuyUsd] = useState("");
  const [entryDate, setEntryDate] = useState(todayIso());
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [pending, startTransition] = useTransition();

  if (options.length === 0) return null;

  const selected = options.find((o) => o.accountId === accountId) ?? options[0];
  const qtyDec = extraQty ? D(extraQty) : D("0");
  const priceDec = avgBuyUsd ? D(avgBuyUsd) : D("0");
  const totalUsd = qtyDec.gt(0) && priceDec.gt(0) ? qtyDec.mul(priceDec) : D("0");
  const canSubmit = !!selected && qtyDec.gt(0) && priceDec.gt(0) && !pending;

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

  return (
    <>
      <button
        type="button"
        className="btn btn-soft min-h-[44px] text-[length:var(--fs-xs)]"
        onClick={() => {
          setMessage("");
          setOpen(true);
        }}
      >
        <Icon name="plus" size={16} />
        افزودن موجودی فراموش‌شده
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          style={{ background: "rgba(15, 23, 42, 0.55)", backdropFilter: "blur(4px)" }}
          role="dialog"
          aria-modal="true"
          aria-label="افزودن موجودی فراموش‌شده رمزارز"
          onClick={(e) => {
            if (e.target === e.currentTarget && !pending) setOpen(false);
          }}
        >
          <div
            className="card w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-t-[20px] rounded-b-none sm:rounded-[20px] p-4 sm:p-5 space-y-4"
            style={{ maxWidth: "100vw" }}
            dir="rtl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[length:var(--fs-md)] font-bold">افزودن موجودی فراموش‌شده</h2>
                <p className="muted text-[length:var(--fs-xs)] mt-0.5 leading-5">
                  مستقیم به حقوق مالکانه (`اختلاف تطبیق`) و لات FIFO اضافه می‌شود؛ روی پول نقد، درآمد و هزینه اثری ندارد.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: "44px", minWidth: "44px" }}
                onClick={() => setOpen(false)}
                aria-label="بستن"
              >
                <Icon name="x" size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="label">انتخاب رمزارز و کیف پول</span>
                <select
                  className="field w-full"
                  style={{ minHeight: "44px" }}
                  value={selected?.accountId ?? ""}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {options.map((opt) => (
                    <option key={opt.accountId} value={opt.accountId}>
                      {opt.name} ({opt.symbol})
                    </option>
                  ))}
                </select>
              </label>

              {selected && (
                <div className="flex items-center gap-2.5 rounded-xl px-3 py-2" style={{ background: "var(--surface-2)" }}>
                  <AssetLogo symbol={selected.symbol} name={selected.name} size={28} radius={999} />
                  <div className="min-w-0">
                    <div className="font-semibold text-[length:var(--fs-sm)] truncate">{selected.name}</div>
                    {selected.walletName && <div className="muted text-[length:var(--fs-micro)]">{selected.walletName}</div>}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="label">مقدار اضافی ({selected?.symbol})</span>
                  <AmountInput
                    className="field num w-full"
                    style={{ minHeight: "44px" }}
                    dir="ltr"
                    inputMode="decimal"
                    maxDecimals={Math.min(selected?.decimals ?? 8, 12)}
                    value={extraQty}
                    onChange={(e) => setExtraQty(e.target.value.replace(/[^0-9.]/g, ""))}
                    unit={selected?.symbol ?? "none"}
                    placeholder="0.00"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="label">میانگین خرید هر واحد (دلار)</span>
                  <AmountInput
                    className="field num w-full"
                    style={{ minHeight: "44px" }}
                    dir="ltr"
                    inputMode="decimal"
                    maxDecimals={6}
                    value={avgBuyUsd}
                    onChange={(e) => setAvgBuyUsd(e.target.value.replace(/[^0-9.]/g, ""))}
                    unit="usd"
                    placeholder="0.00"
                  />
                </label>
              </div>

              {totalUsd.gt(0) && (
                <div
                  className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[length:var(--fs-xs)]"
                  style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
                >
                  <span className="muted">بهای تمام‌شده کل لات FIFO</span>
                  <strong className="num" dir="ltr">
                    {formatMoney(totalUsd.toString(), "USD")}
                  </strong>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="label">تاریخ ثبت</span>
                  <JalaliDatePicker value={entryDate} onChange={setEntryDate} ariaLabel="تاریخ ثبت" />
                </div>
                <label className="block space-y-1.5">
                  <span className="label">یادداشت (اختیاری)</span>
                  <input
                    className="field w-full"
                    style={{ minHeight: "44px" }}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="مثلاً مانده قدیمی در کیف پول"
                  />
                </label>
              </div>
            </div>

            {message && (
              <p
                role="status"
                className="rounded-xl px-3 py-2 text-[length:var(--fs-xs)] leading-5"
                style={{
                  background: ok ? "var(--positive-soft, rgba(16,185,129,0.12))" : "var(--negative-soft, rgba(239,68,68,0.12))",
                  color: ok ? "var(--positive)" : "var(--negative)",
                }}
              >
                {message}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                className="btn btn-primary flex-1"
                style={{ minHeight: "44px" }}
                disabled={!canSubmit}
                onClick={submit}
              >
                {pending ? "در حال ثبت…" : "تأیید و ثبت موجودی"}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: "44px" }}
                disabled={pending}
                onClick={() => setOpen(false)}
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
