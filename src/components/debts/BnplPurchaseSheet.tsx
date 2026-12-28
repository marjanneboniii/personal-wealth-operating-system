"use client";

import { useState, useTransition, type CSSProperties } from "react";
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
import { faCount, formatMoney, toFaDigits } from "@/lib/format";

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
  const brandTone = brandMeta?.tone ?? "var(--accent, #0f8a7c)";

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
      setFeedback({ ok: false, text: "عنوان خرید را وارد کنید." });
      return;
    }
    if (totalNum <= 0) {
      setFeedback({ ok: false, text: "مبلغ کل باید بیشتر از صفر باشد." });
      return;
    }
    if (downNum >= totalNum) {
      setFeedback({ ok: false, text: "پیش‌پرداخت باید کمتر از مبلغ کل باشد." });
      return;
    }
    if (downNum > 0 && !bankAccountId) {
      setFeedback({ ok: false, text: "حساب بانکی را انتخاب کنید." });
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
    <Sheet open={open} onClose={onClose} title="ثبت خرید اعتباری" wide>
      <form
        onSubmit={handleSubmit}
        className="bnpl-form bnpl-sheet"
        style={{ ["--bnpl-tone" as string]: brandTone, ["--tone" as string]: brandTone } as CSSProperties}
      >
        {/* Compact Branded Summary */}
        <section className="bnpl-sheet-hero">
          <div className="bnpl-sheet-hero-top">
            <div className="flex items-center gap-2.5 min-w-0">
              <BnplLogo name={effectiveProvider} size={36} />
              <div className="min-w-0">
                <span className="bnpl-sheet-eyebrow">{effectiveProvider}</span>
                <h3 className="bnpl-sheet-title truncate">
                  {title.trim() || "خرید اقساطی"}
                </h3>
              </div>
            </div>
            {lineAvailNum !== null && (
              <span className="bnpl-avail-pill num" dir="rtl">
                آزاد: {toman(lineAvailNum)}
              </span>
            )}
          </div>

          <div className="liq-hero-grid">
            <div className="liq-hero-tile">
              <span>مبلغ کل</span>
              <b className="num" dir="rtl">{toman(totalNum)}</b>
            </div>
            <div className="liq-hero-tile" data-tone="pos">
              <span>نقدی ({faCount(downPct)}٪)</span>
              <b className="num" dir="rtl">{toman(downNum)}</b>
            </div>
            <div className="liq-hero-tile" data-tone="warn">
              <span>اعتباری ({faCount(countNum)} قسط)</span>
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
                  <i className="bnpl-dot is-cash" /> نقدی: <b className="num">{toman(downNum)}</b>
                </span>
                <span>
                  <i className="bnpl-dot is-credit" /> هر قسط: <b className="num">{toman(perInstallment)}</b>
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

        {/* Platform */}
        <section className="bnpl-form-card">
          <div className="bnpl-form-label-row">
            <span className="bnpl-form-label">پلتفرم</span>
            <div className="bnpl-mode-pills" role="radiogroup" aria-label="شیوه خرید">
              <button
                type="button"
                role="radio"
                aria-checked={purchaseMode === "online"}
                data-on={purchaseMode === "online" || undefined}
                onClick={() => setPurchaseMode("online")}
              >
                آنلاین
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={purchaseMode === "in_person"}
                data-on={purchaseMode === "in_person" || undefined}
                onClick={() => setPurchaseMode("in_person")}
              >
                حضوری
              </button>
            </div>
          </div>

          {creditLines.length > 0 && (
            <div className="bnpl-line-picker" role="radiogroup" aria-label="اعتبارهای ثبت‌شده">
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
                  <b className="block text-[length:var(--fs-xs)]">سایر</b>
                </span>
              </button>
            </div>
          )}

          {(!selectedLineId || creditLines.length === 0) && (
            <div className="pf-bnpl-grid" role="radiogroup" aria-label="انتخاب پلتفرم">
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

        {/* Purchase Details & Amounts */}
        <section className="bnpl-form-card">
          <div className="liq-grid-2">
            <label className="bnpl-form-field">
              <span className="bnpl-form-label">عنوان خرید</span>
              <input
                className="field bnpl-form-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً گوشی یا پوشاک"
                required
              />
            </label>
            <label className="bnpl-form-field">
              <span className="bnpl-form-label">فروشگاه</span>
              <input
                className="field bnpl-form-input"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder="نام فروشگاه"
              />
            </label>
          </div>

          <div className="bnpl-form-divider" />

          <div className="bnpl-form-field">
            <div className="bnpl-form-label-row">
              <label htmlFor="bnpl-total-input" className="bnpl-form-label">
                مبلغ کل
              </label>
              <span className="bnpl-form-unit">تومان</span>
            </div>
            <AmountInput
              id="bnpl-total-input"
              value={totalAmountToman}
              onValueChange={handleTotalChange}
              className="field num bnpl-amount-input"
              unit="toman"
              showWords={totalNum > 0}
              hintClassName="bnpl-amount-words"
              placeholder="۲۵٬۰۰۰٬۰۰۰"
            />
          </div>

          <div className="bnpl-form-field">
            <div className="bnpl-form-label-row">
              <label htmlFor="bnpl-down-input" className="bnpl-form-label">
                پیش‌پرداخت نقدی
              </label>
              <span className="bnpl-form-unit is-muted">اختیاری</span>
            </div>
            <AmountInput
              id="bnpl-down-input"
              value={downPaymentToman}
              onValueChange={setDownPaymentToman}
              className="field num bnpl-amount-input is-secondary"
              unit="toman"
              showWords={downNum > 0}
              hintClassName="bnpl-amount-words"
              placeholder="۰"
            />
            {totalNum > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1">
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
                    مابه‌التفاوت ({toman(suggestedGapDown)})
                  </button>
                )}
              </div>
            )}
          </div>

          {exceedsLineAvail && (
            <div className="bnpl-warn-box" role="note">
              <Icon name="alert" size={15} />
              <div className="flex-1 min-w-0">
                <p className="m-0 text-[length:var(--fs-xs)] font-bold">
                  بخش اعتباری بیشتر از اعتبار آزاد ({toman(lineAvailNum ?? 0)}) است.
                </p>
                {suggestedGapDown > 0 && (
                  <button
                    type="button"
                    className="txr-link mt-1 text-[length:var(--fs-xs)]"
                    onClick={() => setDownPaymentToman(String(Math.round(suggestedGapDown)))}
                  >
                    تنظیم پیش‌پرداخت روی {toman(suggestedGapDown)}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="bnpl-form-divider" />

          {/* Installments & Rate */}
          <div className="liq-grid-2">
            <div className="bnpl-form-field">
              <span className="bnpl-form-label">تعداد اقساط</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {INSTALLMENT_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="bgt-preset-pill"
                    data-on={countNum === n || undefined}
                    onClick={() => setInstallmentCount(String(n))}
                  >
                    {faCount(n)}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={48}
                  value={installmentCount}
                  onChange={(e) => setInstallmentCount(e.target.value)}
                  className="field !w-16 !min-h-9 !py-1 text-center num text-[length:var(--fs-xs)] rounded-[10px]"
                  aria-label="تعداد اقساط دلخواه"
                />
              </div>
            </div>

            <label className="bnpl-form-field">
              <div className="bnpl-form-label-row">
                <span className="bnpl-form-label">کارمزد سالانه</span>
                <span className="bnpl-form-unit is-muted">٪</span>
              </div>
              <input
                type="text"
                inputMode="decimal"
                className="field num bnpl-form-input"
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
            <div className="bnpl-form-field">
              <span className="bnpl-form-label">تاریخ خرید</span>
              <JalaliDatePicker value={purchaseDate} onChange={setPurchaseDate} />
            </div>
            <div className="bnpl-form-field">
              <span className="bnpl-form-label">سررسید قسط اول</span>
              <JalaliDatePicker value={firstDueDate} onChange={setFirstDueDate} />
            </div>
          </div>
        </section>

        {/* Cash Down Payment Account (only when downNum > 0) */}
        {downNum > 0 && (
          <section className="bnpl-form-card">
            <div className="bnpl-form-label-row">
              <span className="bnpl-form-label">حساب پرداخت نقدی</span>
              <span className="bnpl-form-unit">{toman(downNum)}</span>
            </div>

            {bankAccounts.length === 0 ? (
              <p className="liq-empty-hint">حساب بانکی تومانی ثبت‌شده‌ای وجود ندارد.</p>
            ) : (
              <div className="bnpl-bank-grid" role="radiogroup" aria-label="انتخاب حساب بانکی">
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
              <label className="bnpl-form-field mt-1">
                <span className="bnpl-form-label">دسته‌بندی</span>
                <select
                  className="field bnpl-form-input"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">هزینه متفرقه</option>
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

        {/* Note */}
        <section className="bnpl-form-card">
          <label className="bnpl-form-field">
            <span className="bnpl-form-label">یادداشت</span>
            <input
              className="field bnpl-form-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="شماره سفارش یا یادداشت کوتاه"
            />
          </label>
        </section>

        <button
          type="submit"
          disabled={pending || totalNum <= 0 || creditNum <= 0 || (downNum > 0 && !bankAccountId)}
          className="btn btn-primary w-full bnpl-form-submit"
        >
          {pending ? "در حال ثبت…" : "ثبت خرید"}
        </button>
      </form>
    </Sheet>
  );
}
