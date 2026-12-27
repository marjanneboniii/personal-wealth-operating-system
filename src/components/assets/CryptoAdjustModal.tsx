"use client";

import { useActionState, useState } from "react";
import { adjustCryptoHoldingAction, type ActionResult } from "@/app/actions";
import { displayAccountName } from "@/lib/assetDisplay";
import { formatMoney } from "@/lib/format";
import { D } from "@/domain/decimal";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";

export type CryptoAdjustOption = {
  id: string;
  name: string;
  symbol: string;
};

export default function CryptoAdjustModal({
  options,
  today,
}: {
  options: CryptoAdjustOption[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState(options[0]?.id ?? "");
  const [extraQty, setExtraQty] = useState("");
  const [avgBuyPriceUsd, setAvgBuyPriceUsd] = useState("");
  const [note, setNote] = useState("");
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(adjustCryptoHoldingAction, null);

  if (options.length === 0) return null;

  const qtyNum = extraQty ? (() => { try { return D(extraQty); } catch { return null; } })() : null;
  const priceNum = avgBuyPriceUsd ? (() => { try { return D(avgBuyPriceUsd); } catch { return null; } })() : null;
  const totalUsd = qtyNum && priceNum && qtyNum.gt(0) && priceNum.gt(0) ? qtyNum.mul(priceNum).toFixed(2) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-soft min-h-[44px] text-[length:var(--fs-xs)]"
      >
        <Icon name="plus" size={14} />
        افزودن موجودی فراموش‌شده
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="افزودن موجودی فراموش‌شده رمزارز"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="card w-full max-w-md max-h-[90vh] overflow-y-auto rounded-b-none p-5 sm:rounded-[var(--radius-xl)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-[length:var(--fs-md)] font-bold">افزودن موجودی فراموش‌شده</h3>
                <p className="muted text-[length:var(--fs-xs)]">
                  بدون تغییر در پول نقد، درآمد، هزینه یا بودجه؛ همراه با ثبت میانگین خرید برای محاسبه دقیق سود و زیان.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn btn-ghost min-h-[44px] min-w-[44px] p-0"
                aria-label="بستن"
              >
                <Icon name="x" size={18} />
              </button>
            </div>

            <form action={formAction} className="space-y-3.5">
              <input type="hidden" name="entryDate" value={today} />
              <input type="hidden" name="extraQty" value={extraQty} />
              <input type="hidden" name="avgBuyPriceUsd" value={avgBuyPriceUsd} />

              <label className="block space-y-1.5">
                <span className="text-[length:var(--fs-xs)] font-semibold">دارایی رمزارزی</span>
                <select
                  name="accountId"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="input min-h-[44px] w-full"
                  required
                >
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {displayAccountName(o.name)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[length:var(--fs-xs)] font-semibold">مقدار اضافه‌شده</span>
                <AmountInput
                  inputMode="decimal"
                  maxDecimals={8}
                  value={extraQty}
                  onValueChange={setExtraQty}
                  placeholder="مثلاً 0.25"
                  className="input min-h-[44px] w-full num"
                  aria-label="مقدار اضافه‌شده"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[length:var(--fs-xs)] font-semibold">میانگین خرید هر واحد (دلار)</span>
                <AmountInput
                  inputMode="decimal"
                  maxDecimals={6}
                  value={avgBuyPriceUsd}
                  onValueChange={setAvgBuyPriceUsd}
                  placeholder="مثلاً 3200"
                  className="input min-h-[44px] w-full num"
                  unit="USD"
                  aria-label="میانگین خرید هر واحد به دلار"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[length:var(--fs-xs)] font-semibold">توضیح (اختیاری)</span>
                <input
                  type="text"
                  name="note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="مثلاً موجودی قدیمی در کیف پول"
                  maxLength={80}
                  className="input min-h-[44px] w-full"
                />
              </label>

              {totalUsd && (
                <div className="rounded-[var(--radius-lg)] bg-[var(--surface-2)] px-3.5 py-2.5 text-[length:var(--fs-xs)]">
                  ارزش دفتری بهای تمام‌شده: <b className="num">{formatMoney(totalUsd, "USD")}</b>
                </div>
              )}

              {state && (
                <p
                  role="status"
                  className={`rounded-[var(--radius-md)] px-3 py-2 text-[length:var(--fs-xs)] ${
                    state.ok ? "bg-[var(--positive-soft)] text-[var(--positive)]" : "bg-[var(--negative-soft)] text-[var(--negative)]"
                  }`}
                >
                  {state.message}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost min-h-[44px]">
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={pending || !accountId || !totalUsd}
                  className="btn btn-primary min-h-[44px]"
                >
                  {pending ? "در حال ثبت…" : "ثبت موجودی"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
