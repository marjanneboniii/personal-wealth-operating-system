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
        title: title.trim() || `اعتبار خرید ${providerName}`,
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
      hint="اسنپ‌پی، دیجی‌پی، ترب‌پی و…"
      action={
        <div className="bnpl-head-actions">
          <button
            type="button"
            className="btn btn-soft !min-h-9 !px-3 text-[length:var(--fs-xs)]"
            onClick={() => openPurchaseForLine(lines[0]?.id ?? null)}
          >
            <Icon name="card" size={14} />
            خرید اعتباری / ترکیبی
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
            <BnplLogo name="اسنپ‌پی" size={34} />
            <BnplLogo name="دیجی‌پی" size={34} />
            <BnplLogo name="ترب‌پی" size={34} />
            <BnplLogo name="تارا" size={34} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-[length:var(--fs-sm)]">اعتبار خرید در اسنپ‌پی، دیجی‌پی یا ترب‌پی دارید؟</b>
              <span className="undated-summary-tag">خارج از دارایی خالص</span>
            </div>
            <p className="muted mt-1 text-[length:var(--fs-xs)] leading-relaxed">
              ثبت این اعتبار فقط جهت نمایش سقف و اعتبار آزاد است و نیازی به ثبت خرید ندارید؛ هیچ مبلغی به حساب بانکی یا دارایی خالص اضافه نمی‌شود.
            </p>
          </div>
          <button type="button" className="btn btn-soft bnpl-empty-cta shrink-0" onClick={openNewLine}>
            <Icon name="plus" size={15} />
            ثبت سقف اعتبار
          </button>
        </div>
      ) : (
        <div className="bnpl-board">
          <div className="bnpl-summary-bar">
            <div className="bnpl-summary-id">
              <span className="bnpl-summary-dot" aria-hidden="true" />
              <span>{faCount(lines.length)} خط اعتبار فعال</span>
              <span className="undated-summary-tag">خارج از دارایی خالص</span>
            </div>
            <div className="bnpl-summary-metrics num" dir="rtl">
              <div className="bnpl-summary-metric">
                <span>سقف کل</span>
                <b>{toman(totalLimit)}</b>
              </div>
              <div className="bnpl-summary-metric">
                <span>در اقساط</span>
                <b style={{ color: "var(--warning)" }}>{toman(totalUsed)}</b>
              </div>
              <div className="bnpl-summary-metric">
                <span>اعتبار آزاد</span>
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
                            ? ` · ${faCount(line.activePurchasesCount)} خرید اقساطی فعال`
                            : " · آماده خرید آنلاین و حضوری"}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        className="bnpl-icon-btn"
                        aria-label={`ویرایش ${line.title}`}
                        title="ویرایش سقف اعتبار"
                        onClick={() => openEditLine(line)}
                      >
                        <Icon name="edit" size={14} />
                      </button>
                      <button
                        type="button"
                        className="bnpl-icon-btn is-del"
                        disabled={pending}
                        aria-label={`حذف ${line.title}`}
                        title="حذف خط اعتبار"
                        onClick={() => handleDeleteLine(line)}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="bnpl-meter-wrap">
                    <div className="bnpl-meter-track" role="progressbar" aria-valuenow={line.utilizationPct} aria-valuemin={0} aria-valuemax={100}>
                      <span className="bnpl-meter-fill" style={{ width: `${line.utilizationPct}%` }} />
                    </div>
                    <span className="bnpl-meter-pct num">{faCount(line.utilizationPct)}٪ مصرف‌شده</span>
                  </div>

                  <div className="bnpl-kpis">
                    <div className="bnpl-kpi">
                      <span>اعتبار آزاد</span>
                      <b className="num" dir="rtl" style={{ color: "var(--positive)" }}>
                        {toman(line.availableToman)}
                      </b>
                    </div>
                    <div className="bnpl-kpi">
                      <span>بدهی اقساط</span>
                      <b className="num" dir="rtl" style={{ color: Number(line.usedToman) > 0 ? "var(--warning)" : "var(--text-2)" }}>
                        {toman(line.usedToman)}
                      </b>
                    </div>
                    <div className="bnpl-kpi">
                      <span>سقف اعتبار</span>
                      <b className="num" dir="rtl">{toman(line.creditLimitToman)}</b>
                    </div>
                  </div>

                  {line.nextDueDate && line.nextInstallmentToman && (
                    <p className="bnpl-next-due">
                      <Icon name="calendar" size={13} />
                      <span>
                        قسط بعدی: <b className="num">{toman(line.nextInstallmentToman)}</b> در{" "}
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
                      ثبت خرید با این اعتبار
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
        title={editingLine ? "ویرایش خط اعتبار خرید" : "ثبت اعتبار خرید جدید"}
      >
        <form onSubmit={handleSaveLine} className="liq-sheet">
          <div className="liq-section">
            <span className="label">انتخاب پلتفرم اعتباری</span>
            <div className="pf-bnpl-grid" role="radiogroup" aria-label="انتخاب پلتفرم اعتباری">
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
              className="field mt-1"
              value={providerName}
              onChange={(e) => {
                setProviderName(e.target.value);
                setProviderCode("other");
              }}
              placeholder="یا نام پلتفرم دلخواه را بنویسید…"
              required
            />
          </div>

          <label className="block">
            <span className="label">سقف اعتبار فعال (تومان)</span>
            <AmountInput
              value={creditLimitToman}
              onValueChange={setCreditLimitToman}
              className="field num"
              unit="toman"
              placeholder="مثلاً ۲۰٬۰۰۰٬۰۰۰"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {LIMIT_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  className="bgt-preset-pill"
                  data-on={creditLimitToman === p.value || undefined}
                  onClick={() => setCreditLimitToman(p.value)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </label>

          <label className="block">
            <span className="label">مصرف‌شده قبلی (اختیاری)</span>
            <AmountInput
              value={initialUsedToman}
              onValueChange={setInitialUsedToman}
              className="field num"
              unit="toman"
              placeholder="۰"
            />
            <span className="muted mt-1.5 block text-[11px] leading-5">
              اگر قبل از این بخشی از اعتبار را خرج کرده‌اید وارد کنید.
              {Number(initialUsedToman) > 0 && Number(creditLimitToman) > 0 && Number(initialUsedToman) <= Number(creditLimitToman) && (
                <>
                  {" "}
                  اعتبار آزاد:{" "}
                  <b className="num" style={{ color: "var(--positive)" }}>
                    {toman(Number(creditLimitToman) - Number(initialUsedToman))}
                  </b>
                </>
              )}
            </span>
          </label>

          <label className="block">
            <span className="label">عنوان نمایشی (اختیاری)</span>
            <input
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`مثلاً اعتبار خرید ${providerName}`}
            />
          </label>

          <label className="block">
            <span className="label">توضیحات (اختیاری)</span>
            <input
              className="field"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً قابل استفاده در فروشگاه‌های آنلاین و حضوری…"
            />
          </label>

          <div className="liq-done-box">
            <span>
              ثبت این اعتبار فقط جهت نمایش سقف و اعتبار آزاد است و نیازی به ثبت خرید ندارید؛ وارد حساب بانکی یا دارایی خالص نمی‌شود.
            </span>
          </div>

          {lineError && (
            <div className="liq-banner" data-tone="neg" role="alert">
              <Icon name="alert" size={15} />
              <span>{lineError}</span>
            </div>
          )}

          <button type="submit" disabled={pending} className="btn btn-primary w-full">
            {pending ? "در حال ذخیره…" : editingLine ? "ذخیره تغییرات اعتبار" : "ثبت خط اعتبار"}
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
