"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Sheet from "@/components/ui/Sheet";
import AmountInput from "@/components/ui/AmountInput";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Icon from "@/components/ui/Icon";
import { AccountMark } from "@/components/ui/AccountPicker";
import { BankLogo } from "@/components/ui/IranLogo";
import { recordUnifiedPurchaseAction } from "@/app/actions/purchaseCase";
import {
  SAYAD_STAGE_LABELS,
  type SayadChequeDraft,
  type SayadChequeStage,
} from "@/features/budgets/purchaseCaseTypes";
import { getBankTheme } from "@/features/branding/bankThemes";
import type { LiquidityOverview } from "@/features/liquidity/service";
import { addJalaliMonths } from "@/features/income/recurring";
import { displayAccountName } from "@/lib/assetDisplay";
import { faCount, formatMoney } from "@/lib/format";

type Props = {
  open: boolean;
  onClose: () => void;
  today: string;
  liquidity: LiquidityOverview;
};

const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");

function buildChequeRows(
  count: number,
  totalChequeToman: number,
  firstDue: string,
  prev: SayadChequeDraft[],
): SayadChequeDraft[] {
  const safeCount = Math.max(1, Math.min(24, count));
  const per = Math.floor(totalChequeToman / safeCount);
  const rem = totalChequeToman - per * safeCount;
  return Array.from({ length: safeCount }, (_, idx) => {
    const existing = prev[idx];
    return {
      dueDate: idx === 0 ? firstDue : addJalaliMonths(firstDue, idx),
      amountToman: String(Math.max(0, per + (idx < rem ? 1 : 0))),
      sayadId: existing?.sayadId ?? "",
      serial: existing?.serial ?? "",
      sayadStage: existing?.sayadStage ?? "awaiting_sayad_registration",
    };
  });
}

export default function HybridChequePurchaseSheet({ open, onClose, today, liquidity }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const defaultBankId = liquidity.bankAccounts[0]?.id ?? "";
  const defaultFirstDue = addJalaliMonths(today, 1);

  const [title, setTitle] = useState("");
  const [merchantName, setMerchantName] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [totalAmountToman, setTotalAmountToman] = useState("");
  const [downPaymentToman, setDownPaymentToman] = useState("0");
  const [accountId, setAccountId] = useState(defaultBankId);
  const [chequeCount, setChequeCount] = useState("3");
  const [firstDueDate, setFirstDueDate] = useState(defaultFirstDue);
  const [notes, setNotes] = useState("");
  const [cheques, setCheques] = useState<SayadChequeDraft[]>(() =>
    buildChequeRows(3, 0, defaultFirstDue, []),
  );

  if (!open) return null;

  const totalNum = Math.max(0, Number(totalAmountToman) || 0);
  const downNum = Math.min(totalNum, Math.max(0, Number(downPaymentToman) || 0));
  const chequesTargetNum = Math.max(0, totalNum - downNum);
  const chequesSumNum = cheques.reduce((s, c) => s + Math.max(0, Number(c.amountToman) || 0), 0);
  const downPct = totalNum > 0 ? Math.round((downNum / totalNum) * 100) : 0;
  const chequesPct = totalNum > 0 ? Math.max(0, 100 - downPct) : 0;

  const selectedBank = liquidity.bankAccounts.find((a) => a.id === accountId);
  const bankLabel = selectedBank?.bankName || selectedBank?.walletName || selectedBank?.name || "بانک";
  const bankTheme = getBankTheme(bankLabel);

  const resync = (nextTotal: number, nextDown: number, nextCount: number, nextFirstDue: string) => {
    const fin = Math.max(0, nextTotal - Math.min(nextTotal, nextDown));
    setCheques((prev) => buildChequeRows(nextCount, fin, nextFirstDue, prev));
  };

  const handleSubmit = () => {
    setFeedback(null);
    if (!title.trim()) {
      setFeedback({ ok: false, text: "عنوان خرید را وارد کنید." });
      return;
    }
    if (totalNum <= 0) {
      setFeedback({ ok: false, text: "مبلغ کل خرید باید بزرگ‌تر از صفر باشد." });
      return;
    }
    if (!accountId) {
      setFeedback({ ok: false, text: "حساب بانکی دسته‌چک را انتخاب کنید." });
      return;
    }
    if (chequesSumNum <= 0) {
      setFeedback({ ok: false, text: "مبلغ چک‌های صیادی باید بزرگ‌تر از صفر باشد." });
      return;
    }

    startTransition(async () => {
      const res = await recordUnifiedPurchaseAction({
        title: title.trim(),
        merchantName: merchantName.trim() || null,
        estimatedToman: String(Math.round(totalNum)),
        actualPurchaseToman: String(Math.round(totalNum)),
        purchaseDate,
        notes: notes.trim() || null,
        legs: [
          {
            sourceType: "sayad_cheque",
            providerName: merchantName.trim() || title.trim(),
            amountToman: String(Math.round(totalNum)),
            downPaymentToman: String(Math.round(downNum)),
            accountId,
            installmentCount: cheques.length,
            firstDueDate,
            cheques,
          },
        ],
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        router.refresh();
        setTimeout(() => onClose(), 700);
      }
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title="خرید ترکیبی با پیش‌پرداخت و چند فقره چک صیادی" wide>
      <div className="liq-sheet">
        {/* Kashi 2.0 Split Hero */}
        <section className="liq-hero">
          <div className="liq-hero-grid">
            <div className="liq-hero-tile">
              <span>مبلغ کل خرید</span>
              <b className="num" dir="rtl">{toman(totalNum)}</b>
            </div>
            <div className="liq-hero-tile" data-tone="pos">
              <span>پیش‌پرداخت نقدی ({faCount(downPct)}٪)</span>
              <b className="num" dir="rtl">{toman(downNum)}</b>
            </div>
            <div className="liq-hero-tile" data-tone="warn">
              <span>مجموع {faCount(cheques.length)} فقره چک ({faCount(chequesPct)}٪)</span>
              <b className="num" dir="rtl">{toman(chequesSumNum)}</b>
            </div>
          </div>

          {totalNum > 0 && (
            <div className="chq-split-bar" aria-label="سهم پیش‌پرداخت در برابر چک‌ها">
              <span className="chq-split-cash" style={{ width: `${downPct}%` }} />
              <span className="chq-split-cheque" style={{ width: `${chequesPct}%` }} />
            </div>
          )}

          <p className="text-[length:var(--fs-xs)] text-white/80 m-0">
            پیش‌پرداخت نقدی همین الان از حساب بانکی کسر می‌شود و هر فقره چک به‌عنوان یک تعهد مستقل با تاریخ سررسید مجزا در «دفتر چک»، «اقساط» و «تعهدات آینده» ثبت می‌گردد.
          </p>
        </section>

        {feedback && (
          <div className="liq-banner" data-tone={feedback.ok ? "pos" : "neg"}>
            <Icon name={feedback.ok ? "check" : "info"} size={15} />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Purchase Basics */}
        <div className="liq-card">
          <div className="liq-grid-2">
            <label className="block">
              <span className="label">عنوان خرید / کالا</span>
              <input
                className="field"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً خرید لپ‌تاپ، مبلمان، تجهیزات…"
              />
            </label>
            <label className="block">
              <span className="label">فروشنده / در وجه چک</span>
              <input
                className="field"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder="نام فروشگاه یا گیرنده چک…"
              />
            </label>
          </div>

          <div className="liq-grid-2">
            <label className="block">
              <span className="label">مبلغ کل خرید (تومان)</span>
              <AmountInput
                value={totalAmountToman}
                onValueChange={(v) => {
                  setTotalAmountToman(v);
                  resync(Math.max(0, Number(v) || 0), downNum, Number(chequeCount) || 1, firstDueDate);
                }}
                className="field num"
                unit="toman"
              />
            </label>
            <label className="block">
              <span className="label">پیش‌پرداخت نقدی (تومان)</span>
              <AmountInput
                value={downPaymentToman}
                onValueChange={(v) => {
                  setDownPaymentToman(v);
                  resync(totalNum, Math.max(0, Number(v) || 0), Number(chequeCount) || 1, firstDueDate);
                }}
                className="field num"
                unit="toman"
              />
            </label>
          </div>

          <div className="liq-grid-2">
            <div className="block">
              <span className="label">تاریخ خرید</span>
              <JalaliDatePicker value={purchaseDate} onChange={setPurchaseDate} />
            </div>
            <label className="block">
              <span className="label">توضیحات (اختیاری)</span>
              <input
                className="field"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="شماره فاکتور یا شرایط توافق…"
              />
            </label>
          </div>
        </div>

        {/* Cheque-Book Bank Account */}
        <div className="liq-card">
          <span className="label">حساب بانکی متصل به دسته‌چک (و پرداخت پیش‌پرداخت)</span>
          {liquidity.bankAccounts.length === 0 ? (
            <p className="liq-empty-hint">ابتدا یک حساب بانکی تومانی تعریف کنید.</p>
          ) : (
            <div className="liq-acct-grid" role="radiogroup">
              {liquidity.bankAccounts.map((a) => {
                const on = a.id === accountId;
                const place = a.walletName || a.bankName;
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className="liq-acct-tile"
                    data-on={on || undefined}
                    data-kind="bank"
                    onClick={() => setAccountId(a.id)}
                  >
                    <AccountMark
                      account={{
                        id: a.id,
                        name: displayAccountName(a.name),
                        symbol: a.symbol,
                        decimals: 0,
                        logoUrl: a.logoUrl ?? null,
                        coingeckoId: a.coingeckoId ?? null,
                        walletName: place ?? null,
                        walletKind: a.walletKind ?? "bank",
                      }}
                      size={34}
                    />
                    <span className="liq-acct-info">
                      <b className="liq-acct-name">{displayAccountName(a.name)}</b>
                      <span className="liq-acct-place">{place ? `بانک · ${place}` : "حساب بانکی"}</span>
                      <span className="liq-acct-bal num" dir="rtl">{toman(a.valueToman)}</span>
                    </span>
                    <span className="liq-acct-check" aria-hidden="true">
                      {on && <Icon name="check" size={12} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="liq-grid-2">
            <label className="block">
              <span className="label">تعداد فقره چک صیادی</span>
              <input
                type="number"
                min={1}
                max={24}
                className="field num"
                value={chequeCount}
                onChange={(e) => {
                  setChequeCount(e.target.value);
                  resync(totalNum, downNum, Number(e.target.value) || 1, firstDueDate);
                }}
              />
            </label>
            <div className="block">
              <span className="label">سررسید چک اول</span>
              <JalaliDatePicker
                value={firstDueDate}
                onChange={(v) => {
                  setFirstDueDate(v);
                  resync(totalNum, downNum, Number(chequeCount) || 1, v);
                }}
              />
            </div>
          </div>
        </div>

        {/* Individual Colorful Cheque Cards */}
        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="label m-0">جزئیات چک‌های صیادی ({faCount(cheques.length)} تعهد مستقل)</span>
            {chequesTargetNum > 0 && chequesSumNum !== chequesTargetNum && (
              <span className="text-[length:var(--fs-xs)] font-semibold" style={{ color: "var(--warning)" }}>
                جمع چک‌ها ({toman(chequesSumNum)}) با مانده پس از پیش‌پرداخت ({toman(chequesTargetNum)}) تفاوت دارد
              </span>
            )}
          </div>

          {cheques.map((ch, idx) => (
            <div
              key={idx}
              className="chq-draft-card"
              style={{
                ["--bank-primary" as string]: bankTheme.primary,
                ["--bank-deep" as string]: bankTheme.deep,
              }}
            >
              <div className="chq-draft-banner">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="chq-draft-badge num">{faCount(idx + 1)}</span>
                  {bankTheme.logoPath && (
                    <span className="chq-logo-plate">
                      <BankLogo name={bankLabel} size={24} />
                    </span>
                  )}
                  <b className="truncate text-[length:var(--fs-sm)] text-white">
                    چک {faCount(idx + 1)} · {bankLabel}
                  </b>
                </span>
                <span className="num font-extrabold text-[length:var(--fs-sm)] text-white shrink-0" dir="rtl">
                  {toman(ch.amountToman || 0)}
                </span>
              </div>

              <div className="liq-grid-2">
                <label className="block">
                  <span className="label">مبلغ چک (تومان)</span>
                  <AmountInput
                    value={ch.amountToman}
                    onValueChange={(v) => {
                      const next = [...cheques];
                      next[idx] = { ...next[idx], amountToman: v };
                      setCheques(next);
                    }}
                    className="field num"
                    unit="toman"
                  />
                </label>
                <div className="block">
                  <span className="label">تاریخ سررسید</span>
                  <JalaliDatePicker
                    value={ch.dueDate}
                    onChange={(v) => {
                      const next = [...cheques];
                      next[idx] = { ...next[idx], dueDate: v };
                      setCheques(next);
                    }}
                  />
                </div>
              </div>

              <div className="liq-grid-2">
                <input
                  className="field num"
                  value={ch.sayadId || ""}
                  onChange={(e) => {
                    const next = [...cheques];
                    next[idx] = { ...next[idx], sayadId: e.target.value };
                    setCheques(next);
                  }}
                  placeholder="شناسه صیادی ۱۶ رقمی (اختیاری)"
                />
                <input
                  className="field"
                  value={ch.serial || ""}
                  onChange={(e) => {
                    const next = [...cheques];
                    next[idx] = { ...next[idx], serial: e.target.value };
                    setCheques(next);
                  }}
                  placeholder="شماره سریال چک (اختیاری)"
                />
              </div>

              <label className="block">
                <span className="label">وضعیت ثبت در سامانه صیاد</span>
                <select
                  className="field"
                  value={ch.sayadStage || "awaiting_sayad_registration"}
                  onChange={(e) => {
                    const next = [...cheques];
                    next[idx] = { ...next[idx], sayadStage: e.target.value as SayadChequeStage };
                    setCheques(next);
                  }}
                >
                  {(
                    [
                      "registered_local",
                      "awaiting_sayad_registration",
                      "registered_in_sayad",
                      "delivered_to_payee",
                      "awaiting_payee_confirmation",
                      "confirmed_by_payee",
                      "awaiting_due_date",
                    ] as SayadChequeStage[]
                  ).map((st) => (
                    <option key={st} value={st}>
                      {SAYAD_STAGE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-primary w-full"
          disabled={pending || totalNum <= 0 || chequesSumNum <= 0}
          onClick={handleSubmit}
        >
          {pending
            ? "در حال ثبت پیش‌پرداخت و چک‌ها…"
            : `ثبت خرید (${downNum > 0 ? `${toman(downNum)} نقد + ` : ""}${faCount(cheques.length)} فقره چک)`}
        </button>
      </div>
    </Sheet>
  );
}
