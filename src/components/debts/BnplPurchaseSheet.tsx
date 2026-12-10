"use client";

import { useMemo, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import Sheet from "@/components/ui/Sheet";
import AmountInput from "@/components/ui/AmountInput";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Icon from "@/components/ui/Icon";
import { BankLogo } from "@/components/ui/IranLogo";
import { BNPL_BRAND_CATALOG, BnplLogo, resolveBnplBrand } from "@/components/planning/PaymentBrandMark";
import { recordBnplPurchaseAction } from "@/app/actions/bnpl";
import { addJalaliMonths } from "@/features/income/recurring";
import type { BnplCreditLineView } from "@/features/planning/bnplCreditService";
import { displayAccountName } from "@/lib/assetDisplay";
import { faCount, formatDate, formatMoney, toFaDigits } from "@/lib/format";

export type BnplBankAccountOption = {
  id: string;
  name: string;
  bankName: string | null;
};

export type BnplCategoryOption = {
  id: string;
  name: string;
  groupName: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  today: string;
  creditLines: BnplCreditLineView[];
  initialCreditLineId?: string | null;
  bankAccounts: BnplBankAccountOption[];
  categories?: BnplCategoryOption[];
  onSaved?: (message: string) => void;
};

const INSTALLMENT_PRESETS = [1, 4, 6, 12] as const;

const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");

export default function BnplPurchaseSheet({
  open,
  onClose,
  today,
  creditLines,
  initialCreditLineId = null,
  bankAccounts,
  categories = [],
  onSaved,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const initialLine = creditLines.find((l) => l.id === initialCreditLineId) ?? creditLines[0] ?? null;

  const [selectedLineId, setSelectedLineId] = useState<string>(initialLine?.id ?? "");
  const [customProvider, setCustomProvider] = useState<string>(
    initialLine?.providerName ?? BNPL_BRAND_CATALOG[0]!.name,
  );
  const [title, setTitle] = useState("");
  const [merchantName, setMerchantName] = useState("");
  const [purchaseMode, setPurchaseMode] = useState<"online" | "in_person">("online");
  const [totalAmountToman, setTotalAmountToman] = useState("");
  const [downPaymentToman, setDownPaymentToman] = useState("0");
  const [bankAccountId, setBankAccountId] = useState(bankAccounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [installmentCount, setInstallmentCount] = useState("4");
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [firstDueDate, setFirstDueDate] = useState(() => addJalaliMonths(today, 1));
  const [interestRate, setInterestRate] = useState("0");
  const [note, setNote] = useState("");

  const activeLine = creditLines.find((l) => l.id === selectedLineId) ?? null;
  const effectiveProvider = activeLine ? activeLine.providerName : customProvider;
  const brandMeta = resolveBnplBrand(effectiveProvider);
  const brandTone = brandMeta?.tone ?? "#2d64b3";

  const totalNum = Math.max(0, Number(totalAmountToman) || 0);
  const downNum = Math.min(totalNum, Math.max(0, Number(downPaymentToman) || 0));
  const creditNum = Math.max(0, totalNum - downNum);
  const countNum = Math.max(1, Math.min(48, Math.round(Number(installmentCount) || 4)));
  const perInstallment = countNum > 0 ? Math.round(creditNum / countNum) : 0;

  const downPct = totalNum > 0 ? Math.round((downNum / totalNum) * 100) : 0;
  const creditPct = totalNum > 0 ? Math.max(0, 100 - downPct) : 0;

  const lineAvailNum = activeLine ? Math.max(0, Number(activeLine.availableToman) || 0) : null;
  const exceedsLineAvail = lineAvailNum !== null && creditNum > lineAvailNum;
  const suggestedGapDown =
    lineAvailNum !== null && totalNum > lineAvailNum ? Math.max(0, totalNum - lineAvailNum) : 0;

  const handleSelectLine = (lineId: string) => {
    setSelectedLineId(lineId);
    const found = creditLines.find((l) => l.id === lineId);
    if (found) setCustomProvider(found.providerName);
  };

  const handleTotalChange = (val: string) => {
    setTotalAmountToman(val);
    const nextTotal = Math.max(0, Number(val) || 0);
    if (lineAvailNum !== null && nextTotal > lineAvailNum && (downPaymentToman === "0" || !downPaymentToman)) {
      setDownPaymentToman(String(Math.round(nextTotal - lineAvailNum)));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!title.trim()) {
      setFeedback({ ok: false, text: "عنوان خرید یا کالا را وارد کنید." });
      return;
    }
    if (totalNum <= 0) {
      setFeedback({ ok: false, text: "مبلغ کل خرید باید بیشتر از صفر باشد." });
      return;
    }
    if (downNum >= totalNum) {
      setFeedback({
        ok: false,
        text: "پیش‌پرداخت نقدی باید کمتر از کل مبلغ خرید باشد؛ بخش اعتباری نمی‌تواند صفر شود.",
      });
      return;
    }
    if (downNum > 0 && !bankAccountId) {
      setFeedback({ ok: false, text: "برای پرداخت بخش نقدی، حساب بانکی را انتخاب کنید." });
      return;
    }

    startTransition(async () => {
      const res = await recordBnplPurchaseAction({
        creditLineId: activeLine?.id ?? null,
        providerName: effectiveProvider,
        title: title.trim(),
        merchantName: merchantName.trim() || null,
        purchaseMode,
        totalAmountToman: String(Math.round(totalNum)),
        downPaymentToman: String(Math.round(downNum)),
        bankAccountId: downNum > 0 ? bankAccountId : null,
        categoryId: downNum > 0 && categoryId ? categoryId : null,
        installmentCount: countNum,
        purchaseDate,
        firstDueDate,
        interestRate: interestRate || "0",
        note: note.trim() || null,
      });

      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        router.refresh();
        onSaved?.(res.message);
        setTimeout(() => onClose(), 650);
      }
    });
  };

  if (!open) return null;

  return (
    <Sheet open={open} onClose={onClose} title="ثبت خرید با اعتبار اقساطی و ترکیبی" wide>
      <form
        onSubmit={handleSubmit}
        className="liq-sheet bnpl-sheet"
        style={{ ["--bnpl-tone" as string]: brandTone } as CSSProperties}
      >
        {/* Colorful Branded Split Hero */}
        <section className="bnpl-sheet-hero">
          <div className="bnpl-sheet-hero-top">
            <div className="flex items-center gap-2.5 min-w-0">
              <BnplLogo name={effectiveProvider} size={38} />
              <div className="min-w-0">
                <span className="bnpl-sheet-eyebrow">خرید با اعتبار {effectiveProvider}</span>
                <h3 className="bnpl-sheet-title truncate">
                  {title.trim() || "خرید اقساطی بدون واریز بانکی"}
                </h3>
              </div>
            </div>
            {lineAvailNum !== null && (
              <span className="bnpl-avail-pill num" dir="rtl">
                اعتبار آزاد: {toman(lineAvailNum)}
              </span>
            )}
          </div>

          <div className="liq-hero-grid">
            <div className="liq-hero-tile">
              <span>مبلغ کل خرید</span>
              <b className="num" dir="rtl">{toman(totalNum)}</b>
            </div>
            <div className="liq-hero-tile" data-tone="pos">
              <span>پرداخت نقدی ({faCount(downPct)}٪)</span>
              <b className="num" dir="rtl">{toman(downNum)}</b>
            </div>
            <div className="liq-hero-tile" data-tone="warn">
              <span>اعتباری ({faCount(countNum)} قسط · {faCount(creditPct)}٪)</span>
              <b className="num" dir="rtl">{toman(creditNum)}</b>
            </div>
          </div>

          {totalNum > 0 && (
            <div className="bnpl-split-wrap" aria-label="تقسیم نقدی و اعتباری">
              <div className="chq-split-bar">
                <span className="chq-split-cash" style={{ width: `${downPct}%` }} />
                <span className="bnpl-split-credit" style={{ width: `${creditPct}%` }} />
              </div>
              <div className="bnpl-split-legend">
                <span>
                  <i className="bnpl-dot is-cash" /> پیش‌پرداخت نقدی از کارت: <b className="num">{toman(downNum)}</b>
                </span>
                <span>
                  <i className="bnpl-dot is-credit" /> هر قسط حدود{" "}
                  <b className="num">{toman(perInstallment)}</b>
                </span>
              </div>
            </div>
          )}
        </section>

        {feedback && (
          <div className="liq-banner" data-tone={feedback.ok ? "pos" : "neg"} role="alert">
            <Icon name={feedback.ok ? "check" : "info"} size={15} />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Step 1: Select Credit Line or Platform */}
        <section className="liq-card liq-card-colorful" style={{ ["--liq-tone" as string]: brandTone }}>
          <div className="liq-card-head">
            <span className="liq-card-title">۱. پلتفرم یا خط اعتبار</span>
            <div className="bnpl-mode-pills" role="radiogroup" aria-label="شیوه خرید">
              <button
                type="button"
                role="radio"
                aria-checked={purchaseMode === "online"}
                data-on={purchaseMode === "online" || undefined}
                onClick={() => setPurchaseMode("online")}
              >
                خرید آنلاین
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={purchaseMode === "in_person"}
                data-on={purchaseMode === "in_person" || undefined}
                onClick={() => setPurchaseMode("in_person")}
              >
                خرید حضوری (فروشگاه)
              </button>
            </div>
          </div>

          {creditLines.length > 0 && (
            <div className="bnpl-line-picker" role="radiogroup" aria-label="خطوط اعتبار ثبت‌شده شما">
              {creditLines.map((line) => {
                const on = selectedLineId === line.id;
                const b = resolveBnplBrand(line.providerName);
                return (
                  <button
                    key={line.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className="bnpl-line-chip"
                    data-on={on || undefined}
                    style={{ ["--brand-tone" as string]: b?.tone ?? "#2d64b3" } as CSSProperties}
                    onClick={() => handleSelectLine(line.id)}
                  >
                    <BnplLogo name={line.providerName} size={26} />
                    <span className="min-w-0 text-start">
                      <b className="block text-[length:var(--fs-xs)] truncate">{line.title}</b>
                      <small className="block text-[10px] text-[var(--text-3)] num" dir="rtl">
                        آزاد: {toman(line.availableToman)}
                      </small>
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                role="radio"
                aria-checked={!selectedLineId}
                className="bnpl-line-chip"
                data-on={!selectedLineId || undefined}
                onClick={() => setSelectedLineId("")}
              >
                <span className="bnpl-other-ico">
                  <Icon name="plus" size={14} />
                </span>
                <span className="min-w-0 text-start">
                  <b className="block text-[length:var(--fs-xs)]">سایر / بدون خط ثبت‌شده</b>
                  <small className="block text-[10px] text-[var(--text-3)]">انتخاب آزاد پلتفرم</small>
                </span>
              </button>
            </div>
          )}

          {(!selectedLineId || creditLines.length === 0) && (
            <div className="pf-bnpl-grid" role="radiogroup" aria-label="انتخاب پلتفرم اعتباری">
              {BNPL_BRAND_CATALOG.map((brand) => {
                const on = customProvider === brand.name;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className="pf-bnpl-tile"
                    data-on={on || undefined}
                    style={{ ["--brand-tone" as string]: brand.tone } as CSSProperties}
                    onClick={() => setCustomProvider(brand.name)}
                  >
                    <BnplLogo name={brand.name} size={28} />
                    <span className="min-w-0">
                      <b className="block text-[length:var(--fs-xs)] truncate">{brand.name}</b>
                      <small className="block text-[10px] text-[var(--text-3)] truncate">{brand.hint}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Step 2: Purchase Details & Cash/Credit Split */}
        <section className="liq-card liq-card-colorful" style={{ ["--liq-tone" as string]: "#0f8a7c" }}>
          <div className="liq-card-head">
            <span className="liq-card-title">۲. مشخصات کالا و تقسیم نقدی / اعتباری</span>
          </div>

          <div className="liq-grid-2">
            <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#0f8a7c" }}>
              <span className="liq-field-label-row">
                <span className="liq-field-icon"><Icon name="bag" size={14} /></span>
                <span className="liq-field-label">عنوان خرید / کالا</span>
              </span>
              <input
                className="field"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً خرید گوشی، پوشاک، لوازم منزل…"
                required
              />
            </label>
            <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#2d64b3" }}>
              <span className="liq-field-label-row">
                <span className="liq-field-icon"><Icon name="receipt" size={14} /></span>
                <span className="liq-field-label">نام فروشگاه / پذیرنده (اختیاری)</span>
              </span>
              <input
                className="field"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder={purchaseMode === "in_person" ? "مثلاً فروشگاه حضوری…" : "مثلاً دیجی‌کالا، اسنپ‌شاپ…"}
              />
            </label>
          </div>

          <div className="liq-grid-2">
            <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#0f889e" }}>
              <span className="liq-field-label-row">
                <span className="liq-field-icon"><Icon name="wallet" size={14} /></span>
                <span className="liq-field-label">مبلغ کل خرید (تومان)</span>
              </span>
              <AmountInput
                value={totalAmountToman}
                onValueChange={handleTotalChange}
                className="field num"
                unit="toman"
                placeholder="مثلاً ۲۵٬۰۰۰٬۰۰۰"
              />
            </label>

            <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#10b981" }}>
              <label className="grid gap-1.5">
                <span className="liq-field-label-row">
                  <span className="liq-field-icon"><Icon name="coins" size={14} /></span>
                  <span className="liq-field-label">پیش‌پرداخت / مابه‌التفاوت نقدی (تومان)</span>
                </span>
                <AmountInput
                  value={downPaymentToman}
                  onValueChange={setDownPaymentToman}
                  className="field num"
                  unit="toman"
                  placeholder="۰"
                />
              </label>
              {totalNum > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[0, 20, 30, 50].map((pct) => {
                    const val = Math.round((totalNum * pct) / 100);
                    return (
                      <button
                        key={pct}
                        type="button"
                        className="bgt-preset-pill"
                        data-on={downNum === val || undefined}
                        onClick={() => setDownPaymentToman(String(val))}
                      >
                        {pct === 0 ? "تمام‌اعتباری" : `${faCount(pct)}٪ نقد`}
                      </button>
                    );
                  })}
                  {suggestedGapDown > 0 && (
                    <button
                      type="button"
                      className="bgt-preset-pill"
                      data-on={downNum === suggestedGapDown || undefined}
                      onClick={() => setDownPaymentToman(String(Math.round(suggestedGapDown)))}
                    >
                      مابه‌التفاوت سقف ({toman(suggestedGapDown)})
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {exceedsLineAvail && (
            <div className="bnpl-warn-box" role="note">
              <Icon name="alert" size={15} />
              <div className="flex-1 min-w-0">
                <p className="m-0 text-[length:var(--fs-xs)] font-bold">
                  بخش اعتباری ({toman(creditNum)}) از اعتبار آزاد این پلتفرم ({toman(lineAvailNum ?? 0)}) بیشتر است.
                </p>
                {suggestedGapDown > 0 && (
                  <button
                    type="button"
                    className="txr-link mt-1 text-[length:var(--fs-xs)]"
                    onClick={() => setDownPaymentToman(String(Math.round(suggestedGapDown)))}
                  >
                    تنظیم خودکار پیش‌پرداخت نقدی روی {toman(suggestedGapDown)}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Installment schedule & dates */}
          <div className="liq-grid-2">
            <div className="liq-field-tile" style={{ ["--field-tone" as string]: brandTone }}>
              <span className="liq-field-label-row">
                <span className="liq-field-icon"><Icon name="debts" size={14} /></span>
                <span className="liq-field-label">تعداد اقساط اعتبار</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {INSTALLMENT_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="bgt-preset-pill"
                    data-on={countNum === n || undefined}
                    onClick={() => setInstallmentCount(String(n))}
                  >
                    {faCount(n)} قسط
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={48}
                  value={installmentCount}
                  onChange={(e) => setInstallmentCount(e.target.value)}
                  className="field !w-20 !min-h-8 !py-1 text-center num text-[length:var(--fs-xs)]"
                  aria-label="تعداد اقساط دلخواه"
                />
              </div>
            </div>

            <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#64748b" }}>
              <span className="liq-field-label-row">
                <span className="liq-field-icon"><Icon name="percent" size={14} /></span>
                <span className="liq-field-label">سود / کارمزد سالانه (٪)</span>
              </span>
              <input
                type="text"
                inputMode="decimal"
                className="field num"
                value={toFaDigits(interestRate)}
                onChange={(e) =>
                  setInterestRate(
                    e.target.value
                      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
                      .replace(/[^0-9.]/g, ""),
                  )
                }
                placeholder="۰"
              />
            </label>
          </div>

          <div className="liq-grid-2">
            <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#b87a1a" }}>
              <span className="liq-field-label-row">
                <span className="liq-field-icon"><Icon name="calendar" size={14} /></span>
                <span className="liq-field-label">تاریخ خرید</span>
              </span>
              <JalaliDatePicker value={purchaseDate} onChange={setPurchaseDate} />
            </div>
            <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#2d64b3" }}>
              <span className="liq-field-label-row">
                <span className="liq-field-icon"><Icon name="calendar" size={14} /></span>
                <span className="liq-field-label">سررسید قسط اول</span>
              </span>
              <JalaliDatePicker value={firstDueDate} onChange={setFirstDueDate} />
            </div>
          </div>
        </section>

        {/* Step 3: Cash Down Payment Account (only when downNum > 0) */}
        {downNum > 0 && (
          <section className="liq-card liq-card-colorful" style={{ ["--liq-tone" as string]: "#10b981" }}>
            <div className="liq-card-head">
              <span className="liq-card-title">۳. حساب بانکی پرداخت پیش‌پرداخت نقدی</span>
              <span className="liq-tag" data-tone="pos">{toman(downNum)}</span>
            </div>

            {bankAccounts.length === 0 ? (
              <p className="liq-empty-hint">
                حساب بانکی تومانی ثبت‌شده‌ای ندارید؛ ابتدا در بخش «حساب‌ها» یک حساب بسازید.
              </p>
            ) : (
              <div className="bnpl-bank-grid" role="radiogroup" aria-label="انتخاب حساب بانکی پیش‌پرداخت">
                {bankAccounts.map((acc) => {
                  const on = acc.id === bankAccountId;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className="bnpl-bank-tile"
                      data-on={on || undefined}
                      onClick={() => setBankAccountId(acc.id)}
                    >
                      <BankLogo name={acc.bankName || acc.name} size={26} />
                      <span className="min-w-0 flex-1 text-start">
                        <b className="block text-[length:var(--fs-xs)] truncate">{displayAccountName(acc.name)}</b>
                        {acc.bankName && (
                          <small className="block text-[10px] text-[var(--text-3)] truncate">{acc.bankName}</small>
                        )}
                      </span>
                      {on && (
                        <span className="bnpl-bank-check" aria-hidden="true">
                          <Icon name="check" size={12} strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {categories.length > 0 && (
              <label className="block mt-2">
                <span className="label">دسته‌بندی هزینه پیش‌پرداخت (اختیاری)</span>
                <select
                  className="field"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">هزینه متفرقه (پیش‌فرض)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.groupName} › {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
        )}

        <label className="block">
          <span className="label">یادداشت یا شماره سفارش (اختیاری)</span>
          <input
            className="field"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثلاً شماره پیگیری سفارش یا شرایط تسویه…"
          />
        </label>

        <div className="liq-done-box">
          <span>
            {downNum > 0 ? (
              <>
                مبلغ <b className="num">{toman(downNum)}</b> بلافاصله از حساب بانکی شما کسر و در تراکنش‌ها ثبت می‌شود، و مبلغ{" "}
              </>
            ) : (
              <>بدون خروج پول نقد از بانک؛ مبلغ </>
            )}
            <b className="num">{toman(creditNum)}</b> در <b className="num">{faCount(countNum)}</b> قسط (قسط اول:{" "}
            <span className="num">{formatDate(firstDueDate)}</span>) در بدهی‌ها ثبت می‌گردد.
          </span>
        </div>

        <button
          type="submit"
          disabled={pending || totalNum <= 0 || creditNum <= 0 || (downNum > 0 && !bankAccountId)}
          className="btn btn-primary w-full"
        >
          {pending
            ? "در حال ثبت خرید اعتباری…"
            : `ثبت خرید (${downNum > 0 ? `${toman(downNum)} نقد + ` : ""}${faCount(countNum)} قسط اعتباری)`}
        </button>
      </form>
    </Sheet>
  );
}
