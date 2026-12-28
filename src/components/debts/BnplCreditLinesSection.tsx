"use client";

import { useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/ui/Icon";
import Sheet from "@/components/ui/Sheet";
import AmountInput from "@/components/ui/AmountInput";
import { Section } from "@/components/ui/Card";
import { BNPL_BRAND_CATALOG, BnplLogo, resolveBnplBrand } from "@/components/planning/PaymentBrandMark";
import BnplPurchaseSheet, {
  type BnplBankAccountOption,
  type BnplCategoryOption,
} from "@/components/debts/BnplPurchaseSheet";
import { deleteBnplCreditLineAction, saveBnplCreditLineAction } from "@/app/actions/bnpl";
import type { BnplCreditLineView } from "@/features/planning/bnplCreditService";
import { faCount, formatDate, formatMoney, sumToman } from "@/lib/format";

const LIMIT_PRESETS = [
  { label: "۵ میلیون", value: "5000000" },
  { label: "۱۰ میلیون", value: "10000000" },
  { label: "۲۰ میلیون", value: "20000000" },
  { label: "۵۰ میلیون", value: "50000000" },
  { label: "۱۰۰ میلیون", value: "100000000" },
];

const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");

export default function BnplCreditLinesSection({
  lines,
  bankAccounts,
  categories = [],
  today,
}: {
  lines: BnplCreditLineView[];
  bankAccounts: BnplBankAccountOption[];
  categories?: BnplCategoryOption[];
  today: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // Credit line add/edit modal state
  const [lineSheetOpen, setLineSheetOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<BnplCreditLineView | null>(null);
  const [providerCode, setProviderCode] = useState("snapppay");
  const [providerName, setProviderName] = useState("اسنپ‌پی");
  const [title, setTitle] = useState("");
  const [creditLimitToman, setCreditLimitToman] = useState("20000000");
  const [initialUsedToman, setInitialUsedToman] = useState("0");
  const [note, setNote] = useState("");
  const [lineError, setLineError] = useState<string | null>(null);

  // BNPL purchase modal state
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseLineId, setPurchaseLineId] = useState<string | null>(null);

  const totalLimit = sumToman(lines.map((l) => l.creditLimitToman));
  const totalUsed = sumToman(lines.map((l) => l.usedToman));
  const totalAvail = sumToman(lines.map((l) => l.availableToman));

  const selectedBrand = resolveBnplBrand(providerName);
  const activeTone = selectedBrand?.tone ?? "var(--accent, #0f8a7c)";
  const limitNum = Number(creditLimitToman) || 0;
  const usedNum = Number(initialUsedToman) || 0;
  const freeNum = Math.max(0, limitNum - usedNum);
  const overUsed = limitNum > 0 && usedNum > limitNum;
  const usedPct = limitNum > 0 ? Math.min(100, Math.round((usedNum / limitNum) * 100)) : 0;

  const openNewLine = () => {
    setEditingLine(null);
    setProviderCode(BNPL_BRAND_CATALOG[0]!.id);
    setProviderName(BNPL_BRAND_CATALOG[0]!.name);
    setTitle("");
    setCreditLimitToman("20000000");
    setInitialUsedToman("0");
    setNote("");
    setLineError(null);
    setLineSheetOpen(true);
  };

  const openEditLine = (line: BnplCreditLineView) => {
    setEditingLine(line);
    setProviderCode(line.providerCode);
    setProviderName(line.providerName);
    setTitle(line.title);
    setCreditLimitToman(line.creditLimitToman);
    setInitialUsedToman(line.initialUsedToman || "0");
    setNote(line.note ?? "");
    setLineError(null);
    setLineSheetOpen(true);
  };

  const openPurchaseForLine = (lineId: string | null) => {
    setPurchaseLineId(lineId);
    setPurchaseOpen(true);
  };

  const handleSaveLine = (e: React.FormEvent) => {
    e.preventDefault();
    setLineError(null);
    startTransition(async () => {
      const res = await saveBnplCreditLineAction({
        id: editingLine?.id ?? null,
        providerCode,
        providerName,
        title: title.trim() || `اعتبار ${providerName}`,
        creditLimitToman,
        initialUsedToman: initialUsedToman.trim() || "0",
        note: note.trim() || null,
      });
      if (!res.ok) {
        setLineError(res.message);
        return;
      }
      setLineSheetOpen(false);
      router.refresh();
    });
  };

  const handleDeleteLine = (line: BnplCreditLineView) => {
    startTransition(async () => {
      await deleteBnplCreditLineAction(line.id);
      router.refresh();
    });
  };

  return (
    <Section
      id="bnpl"
      className="bnpl-section"
      title="اعتبارهای خرید"
      action={
        <div className="bnpl-head-actions">
          <button
            type="button"
            className="btn btn-soft !min-h-9 !px-3 text-[length:var(--fs-xs)]"
            onClick={() => openPurchaseForLine(lines[0]?.id ?? null)}
          >
            <Icon name="card" size={14} />
            خرید اعتباری
          </button>
          <button
            type="button"
            className="btn btn-primary !min-h-9 !px-3 text-[length:var(--fs-xs)]"
            onClick={openNewLine}
          >
            <Icon name="plus" size={14} />
            ثبت اعتبار جدید
          </button>
        </div>
      }
    >
      {lines.length === 0 ? (
        <div className="bnpl-empty-card">
          <div className="bnpl-empty-logos" aria-hidden="true">
            <BnplLogo name="اسنپ‌پی" size={32} />
            <BnplLogo name="دیجی‌پی" size={32} />
            <BnplLogo name="ترب‌پی" size={32} />
            <BnplLogo name="تارا" size={32} />
          </div>
          <div className="min-w-0 flex-1">
            <b className="block text-[length:var(--fs-sm)]">هنوز اعتباری ثبت نشده</b>
            <span className="muted mt-0.5 block text-[length:var(--fs-xs)]">
              اسنپ‌پی، دیجی‌پی، ترب‌پی یا تارا
            </span>
          </div>
          <button type="button" className="btn btn-soft bnpl-empty-cta shrink-0" onClick={openNewLine}>
            <Icon name="plus" size={15} />
            ثبت اعتبار
          </button>
        </div>
      ) : (
        <div className="bnpl-board">
          <div className="bnpl-summary-bar">
            <div className="bnpl-summary-id">
              <span className="bnpl-summary-dot" aria-hidden="true" />
              <span>{faCount(lines.length)} اعتبار فعال</span>
            </div>
            <div className="bnpl-summary-metrics num" dir="rtl">
              <div className="bnpl-summary-metric">
                <span>سقف</span>
                <b>{toman(totalLimit)}</b>
              </div>
              <div className="bnpl-summary-metric">
                <span>مصرف‌شده</span>
                <b style={{ color: "var(--warning)" }}>{toman(totalUsed)}</b>
              </div>
              <div className="bnpl-summary-metric">
                <span>آزاد</span>
                <b style={{ color: "var(--positive)" }}>{toman(totalAvail)}</b>
              </div>
            </div>
          </div>

          <div className="bnpl-grid">
            {lines.map((line) => {
              const brand = resolveBnplBrand(line.providerName);
              const tone = brand?.tone ?? "#2d64b3";
              return (
                <article
                  key={line.id}
                  className="bnpl-card"
                  style={{ ["--bnpl-tone" as string]: tone } as CSSProperties}
                >
                  <div className="bnpl-card-head">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BnplLogo name={line.providerName} size={38} />
                      <div className="min-w-0">
                        <b className="block text-[length:var(--fs-sm)] truncate">{line.title}</b>
                        <span className="block text-[11px] text-[var(--text-3)] truncate">
                          {line.providerName}
                          {line.activePurchasesCount > 0
                            ? ` · ${faCount(line.activePurchasesCount)} خرید فعال`
                            : ""}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        className="bnpl-icon-btn"
                        aria-label={`ویرایش ${line.title}`}
                        title="ویرایش"
                        onClick={() => openEditLine(line)}
                      >
                        <Icon name="edit" size={14} />
                      </button>
                      <button
                        type="button"
                        className="bnpl-icon-btn is-del"
                        disabled={pending}
                        aria-label={`حذف ${line.title}`}
                        title="حذف"
                        onClick={() => handleDeleteLine(line)}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="bnpl-meter-wrap">
                    <div
                      className="bnpl-meter-track"
                      role="progressbar"
                      aria-valuenow={line.utilizationPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span className="bnpl-meter-fill" style={{ width: `${line.utilizationPct}%` }} />
                    </div>
                    <span className="bnpl-meter-pct num">{faCount(line.utilizationPct)}٪</span>
                  </div>

                  <div className="bnpl-kpis">
                    <div className="bnpl-kpi">
                      <span>آزاد</span>
                      <b className="num" dir="rtl" style={{ color: "var(--positive)" }}>
                        {toman(line.availableToman)}
                      </b>
                    </div>
                    <div className="bnpl-kpi">
                      <span>اقساط</span>
                      <b
                        className="num"
                        dir="rtl"
                        style={{ color: Number(line.usedToman) > 0 ? "var(--warning)" : "var(--text-2)" }}
                      >
                        {toman(line.usedToman)}
                      </b>
                    </div>
                    <div className="bnpl-kpi">
                      <span>سقف</span>
                      <b className="num" dir="rtl">
                        {toman(line.creditLimitToman)}
                      </b>
                    </div>
                  </div>

                  {line.nextDueDate && line.nextInstallmentToman && (
                    <p className="bnpl-next-due">
                      <Icon name="calendar" size={13} />
                      <span>
                        قسط بعدی: <b className="num">{toman(line.nextInstallmentToman)}</b> ·{" "}
                        <span className="num">{formatDate(line.nextDueDate)}</span>
                      </span>
                    </p>
                  )}

                  <div className="bnpl-card-foot">
                    <button
                      type="button"
                      className="btn btn-soft w-full !min-h-10 text-[length:var(--fs-xs)]"
                      onClick={() => openPurchaseForLine(line.id)}
                    >
                      <Icon name="bag" size={14} />
                      ثبت خرید
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Add / Edit BNPL Credit Line */}
      <Sheet
        open={lineSheetOpen}
        onClose={() => setLineSheetOpen(false)}
        title={editingLine ? "ویرایش اعتبار خرید" : "ثبت اعتبار جدید"}
      >
        <form
          onSubmit={handleSaveLine}
          className="bnpl-form"
          style={{ ["--bnpl-tone" as string]: activeTone, ["--tone" as string]: activeTone } as CSSProperties}
        >
          {/* Platform Picker */}
          <div className="bnpl-form-card">
            <span className="bnpl-form-label">پلتفرم</span>
            <div className="pf-bnpl-grid" role="radiogroup" aria-label="انتخاب پلتفرم">
              {BNPL_BRAND_CATALOG.map((brand) => {
                const on = providerName === brand.name;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className="pf-bnpl-tile"
                    data-on={on || undefined}
                    style={{ ["--brand-tone" as string]: brand.tone } as CSSProperties}
                    onClick={() => {
                      setProviderCode(brand.id);
                      setProviderName(brand.name);
                    }}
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
            <input
              className="field bnpl-form-input"
              value={providerName}
              onChange={(e) => {
                setProviderName(e.target.value);
                setProviderCode("other");
              }}
              placeholder="نام پلتفرم"
              required
            />
          </div>

          {/* Amounts Card */}
          <div className="bnpl-form-card">
            <div className="bnpl-form-field">
              <div className="bnpl-form-label-row">
                <label htmlFor="bnpl-limit-input" className="bnpl-form-label">
                  سقف اعتبار
                </label>
                <span className="bnpl-form-unit">تومان</span>
              </div>
              <div className="bnpl-amount-box">
                <AmountInput
                  id="bnpl-limit-input"
                  value={creditLimitToman}
                  onValueChange={setCreditLimitToman}
                  className="field num bnpl-amount-input"
                  unit="toman"
                  hintClassName="bnpl-amount-words"
                  placeholder="۲۰٬۰۰۰٬۰۰۰"
                />
              </div>
              <div className="bnpl-preset-grid" role="group" aria-label="انتخاب سریع سقف اعتبار">
                {LIMIT_PRESETS.map((p) => {
                  const active = creditLimitToman === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      className="bgt-preset-pill bnpl-preset-btn"
                      data-on={active || undefined}
                      aria-pressed={active}
                      onClick={() => setCreditLimitToman(p.value)}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bnpl-form-divider" />

            <div className="bnpl-form-field">
              <div className="bnpl-form-label-row">
                <label htmlFor="bnpl-used-input" className="bnpl-form-label">
                  مصرف‌شده قبلی
                </label>
                <span className="bnpl-form-unit is-muted">اختیاری</span>
              </div>
              <div className="bnpl-amount-box">
                <AmountInput
                  id="bnpl-used-input"
                  value={initialUsedToman}
                  onValueChange={setInitialUsedToman}
                  className="field num bnpl-amount-input is-secondary"
                  unit="toman"
                  showWords={usedNum > 0}
                  hintClassName="bnpl-amount-words"
                  placeholder="۰"
                />
              </div>
            </div>

            {limitNum > 0 && (
              <div className="bnpl-live-bar" data-over={overUsed || undefined}>
                <div className="bnpl-live-bar-row">
                  <span>{overUsed ? "بیش از سقف اعتبار" : "اعتبار آزاد"}</span>
                  <b className="num" dir="rtl">
                    {overUsed ? toman(usedNum - limitNum) : toman(freeNum)}
                  </b>
                </div>
                <div className="bnpl-live-track" aria-hidden="true">
                  <span className="bnpl-live-fill" style={{ width: `${usedPct}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Optional Metadata Card */}
          <div className="bnpl-form-card bnpl-form-meta">
            <label className="bnpl-form-field">
              <span className="bnpl-form-label">عنوان</span>
              <input
                className="field bnpl-form-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`اعتبار ${providerName}`}
              />
            </label>

            <label className="bnpl-form-field">
              <span className="bnpl-form-label">یادداشت</span>
              <input
                className="field bnpl-form-input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="یادداشت کوتاه"
              />
            </label>
          </div>

          {lineError && (
            <div className="liq-banner" data-tone="neg" role="alert">
              <Icon name="alert" size={15} />
              <span>{lineError}</span>
            </div>
          )}

          <button type="submit" disabled={pending} className="btn btn-primary w-full bnpl-form-submit">
            {pending ? "در حال ذخیره…" : editingLine ? "ذخیره تغییرات" : "ثبت اعتبار"}
          </button>
        </form>
      </Sheet>

      {/* Modal: Record 4-Installment / Hybrid BNPL Purchase */}
      <BnplPurchaseSheet
        key={purchaseLineId ?? "default"}
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
        today={today}
        creditLines={lines}
        initialCreditLineId={purchaseLineId}
        bankAccounts={bankAccounts}
        categories={categories}
      />
    </Section>
  );
}
