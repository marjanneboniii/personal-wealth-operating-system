"use client";

import { useMemo, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { registerUserLoanAction } from "@/app/actions/loans";
import { calculateLoanSchedule } from "@/features/loans/economics";
import {
  LOAN_GUARANTEE_LABELS,
  LOAN_PROVIDER_TYPE_LABELS,
  type LoanProductDTO,
} from "@/features/loans/types";
import AmountInput from "@/components/ui/AmountInput";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Icon from "@/components/ui/Icon";
import { faCount, formatMoney, toFaDigits } from "@/lib/format";

export type BankAccountLite = {
  id: string;
  name: string;
  bankName: string | null;
};

function addOneMonthIso(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function fmtToman(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "نامشخص";
  return formatMoney(String(Math.round(v)), "IRT");
}

function parseFaIntInput(raw: string, max: number): string {
  const ascii = raw
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^0-9]/g, "");
  if (!ascii) return "";
  const n = Math.min(max, Number(ascii));
  return Number.isFinite(n) ? String(n) : "";
}

function parseFaDecimalInput(raw: string, max: number): string {
  const ascii = raw
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[٫،,]/g, ".")
    .replace(/[^0-9.]/g, "");
  if (!ascii) return "";
  const [head, ...rest] = ascii.split(".");
  const clean = rest.length > 0 ? `${head}.${rest.join("").slice(0, 2)}` : head;
  const n = Number(clean);
  if (Number.isFinite(n) && n > max) return String(max);
  return clean;
}

const MULTIPLIER_PRESETS = [100, 150, 200, 300] as const;
const TERM_PRESETS = [12, 24, 36, 48, 60, 120] as const;

export default function LoanRegisterSheet({
  product,
  products = [],
  bankAccounts,
  today,
  onClose,
  onRegistered,
}: {
  product: LoanProductDTO | null;
  products?: LoanProductDTO[];
  bankAccounts: BankAccountLite[];
  today: string;
  onClose: () => void;
  onRegistered: (message: string) => void;
}) {
  const router = useRouter();

  const [selectedProduct, setSelectedProduct] = useState<LoanProductDTO | null>(product);
  const [manualMode, setManualMode] = useState(false);
  const [pickerExpanded, setPickerExpanded] = useState(!product);
  const [schemeQuery, setSchemeQuery] = useState("");

  const [title, setTitle] = useState(product ? product.nameFa : "");
  const [creditor, setCreditor] = useState(product ? product.providerNameFa : "");
  const [principalToman, setPrincipalToman] = useState(
    product?.maxAmountToman ? String(Math.round(product.maxAmountToman)) : "100000000",
  );
  const [interestRatePct, setInterestRatePct] = useState(
    product?.annualInterestRatePct != null ? String(product.annualInterestRatePct) : "23",
  );
  const [installmentCount, setInstallmentCount] = useState(
    String(product?.defaultTermMonths ?? product?.maxTermMonths ?? 24),
  );
  const [startDate, setStartDate] = useState(today);
  const [firstDueDate, setFirstDueDate] = useState(() => addOneMonthIso(today));
  const [upfrontFeesToman, setUpfrontFeesToman] = useState(
    product?.upfrontFeeToman ? String(Math.round(product.upfrontFeeToman)) : "0",
  );
  const [guaranteeNote, setGuaranteeNote] = useState(
    product?.guaranteeTypes.map((g) => LOAN_GUARANTEE_LABELS[g]).join("، ") ?? "",
  );
  const [manualInstallment, setManualInstallment] = useState("");
  const [recordDisbursement, setRecordDisbursement] = useState(false);
  const [disbursementBankAccountId, setDisbursementBankAccountId] = useState(bankAccounts[0]?.id ?? "");

  // Optional deposit-average helper state
  const [showAvgHelper, setShowAvgHelper] = useState(false);
  const [avgBalanceToman, setAvgBalanceToman] = useState("");
  const [sleepMonths, setSleepMonths] = useState(
    product?.depositSleepMonths ? String(product.depositSleepMonths) : "3",
  );
  const [multiplierPct, setMultiplierPct] = useState(() => {
    if (product?.requiredDepositPct && product.requiredDepositPct > 0) {
      return String(Math.min(400, Math.max(50, Math.round(10000 / product.requiredDepositPct))));
    }
    return "100";
  });

  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Extract primitives before useMemo (React Compiler rule: preserve-manual-memoization)
  const selectedInterestType = selectedProduct?.interestType ?? "fixed";
  const selectedMaxAmount = selectedProduct?.maxAmountToman ?? null;

  const activeCatalog = useMemo(
    () => products.filter((p) => p.status === "active_verified"),
    [products],
  );

  const filteredCatalog = useMemo(() => {
    const q = schemeQuery.trim().toLowerCase();
    if (!q) return activeCatalog;
    return activeCatalog.filter(
      (p) =>
        p.nameFa.toLowerCase().includes(q) ||
        p.providerNameFa.toLowerCase().includes(q) ||
        p.providerShortNameFa.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q),
    );
  }, [activeCatalog, schemeQuery]);

  const autoInstallment = useMemo(() => {
    const p = Number(principalToman);
    const r = Number(interestRatePct);
    const n = Number(installmentCount);
    if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(r) || r < 0 || !Number.isFinite(n) || n <= 0) {
      return 0;
    }
    try {
      return calculateLoanSchedule({
        principalToman: p,
        annualRatePct: r,
        termMonths: Math.round(n),
        interestType: selectedInterestType,
      }).monthlyInstallmentToman;
    } catch {
      return 0;
    }
  }, [principalToman, interestRatePct, installmentCount, selectedInterestType]);

  const estimatedFromAverage = useMemo(() => {
    const avg = Number(avgBalanceToman);
    const mult = Number(multiplierPct);
    if (!Number.isFinite(avg) || avg <= 0 || !Number.isFinite(mult) || mult <= 0) return 0;
    const raw = Math.round((avg * mult) / 100);
    if (selectedMaxAmount != null && selectedMaxAmount > 0) {
      return Math.min(raw, Math.round(selectedMaxAmount));
    }
    return raw;
  }, [avgBalanceToman, multiplierPct, selectedMaxAmount]);

  const effectiveInstallment = manualInstallment.trim() ? manualInstallment : String(autoInstallment);
  const displayInstallmentNum = Number(effectiveInstallment) || 0;
  const brandColor = selectedProduct?.providerBrandColor || "#0f766e";

  const applyCatalogProduct = (chosen: LoanProductDTO) => {
    setSelectedProduct(chosen);
    setManualMode(false);
    setPickerExpanded(false);
    setTitle(chosen.nameFa);
    setCreditor(chosen.providerNameFa);
    if (chosen.maxAmountToman != null && chosen.maxAmountToman > 0) {
      setPrincipalToman(String(Math.round(chosen.maxAmountToman)));
    }
    if (chosen.annualInterestRatePct != null) {
      setInterestRatePct(String(chosen.annualInterestRatePct));
    }
    const term = chosen.defaultTermMonths ?? chosen.maxTermMonths;
    if (term != null && term > 0) {
      setInstallmentCount(String(term));
    }
    setUpfrontFeesToman(chosen.upfrontFeeToman ? String(Math.round(chosen.upfrontFeeToman)) : "0");
    setGuaranteeNote(chosen.guaranteeTypes.map((g) => LOAN_GUARANTEE_LABELS[g]).join("، "));
    setManualInstallment("");
    if (chosen.depositSleepMonths) {
      setSleepMonths(String(chosen.depositSleepMonths));
    }
    if (chosen.requiredDepositPct && chosen.requiredDepositPct > 0) {
      setMultiplierPct(String(Math.min(400, Math.max(50, Math.round(10000 / chosen.requiredDepositPct)))));
    }
    setError(null);
  };

  const switchToManualMode = () => {
    setSelectedProduct(null);
    setManualMode(true);
    setPickerExpanded(false);
    setTitle("");
    setCreditor("");
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !creditor.trim()) {
      setError("لطفاً ابتدا یک طرح وام را انتخاب کنید یا در حالت ثبت دستی، عنوان وام و نام بانک را وارد کنید.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await registerUserLoanAction({
        loanProductId: selectedProduct?.id ?? null,
        providerCode: selectedProduct?.providerCode ?? null,
        title,
        creditor,
        principalToman,
        interestRatePct,
        startDate,
        firstDueDate,
        installmentCount: Math.max(1, Math.round(Number(installmentCount) || 1)),
        installmentToman: effectiveInstallment,
        upfrontFeesToman: upfrontFeesToman || "0",
        guaranteeNote,
        recordDisbursement,
        disbursementBankAccountId: recordDisbursement ? disbursementBankAccountId : null,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      router.refresh();
      onRegistered(res.message);
    });
  };

  return (
    <div
      className="loan-sheet-overlay fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="ثبت وام در بدهی‌های من"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pending) onClose();
      }}
    >
      <div
        className="loan-sheet-panel lrs-panel sheet-in"
        style={{ ["--brand" as string]: brandColor } as CSSProperties}
      >
        <div className="loan-sheet-grabber" aria-hidden="true" />

        {/* ── Kashi 2.0 Bank-Branded Dynamic Hero Header ── */}
        <div className="lrs-hero">
          <div className="lrs-hero-top">
            <div className="flex items-center gap-3 min-w-0">
              {selectedProduct ? (
                <span className="lrs-hero-logo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedProduct.providerLogoPath}
                    alt={selectedProduct.providerNameFa}
                    width={34}
                    height={34}
                  />
                </span>
              ) : (
                <span className="lrs-hero-icon" aria-hidden="true">
                  <Icon name="debts" size={20} />
                </span>
              )}
              <div className="min-w-0">
                <span className="lrs-hero-eyebrow">ثبت وام در بدهی‌های من</span>
                <h2 className="lrs-hero-title">
                  {selectedProduct ? selectedProduct.nameFa : manualMode ? title.trim() || "ثبت دستی وام جدید" : "طرح وام خود را جست‌وجو و انتخاب کنید"}
                </h2>
                <p className="lrs-hero-sub">
                  {selectedProduct
                    ? `${selectedProduct.providerNameFa} · بانک به‌صورت خودکار ثبت می‌شود`
                    : "عنوان وام یا نام بانک را انتخاب کنید تا اطلاعات پایه و لوگو خودکار پر شود."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="lrs-close-btn"
              aria-label="بستن"
            >
              <Icon name="x" size={18} />
            </button>
          </div>

          <div className="lrs-hero-stats">
            <div className="lrs-hero-stat">
              <span>مبلغ قرارداد</span>
              <b className="num">{Number(principalToman) > 0 ? fmtToman(Number(principalToman)) : "—"}</b>
            </div>
            <div className="lrs-hero-stat">
              <span>قسط ماهانه</span>
              <b className="num">{displayInstallmentNum > 0 ? fmtToman(displayInstallmentNum) : "—"}</b>
            </div>
            <div className="lrs-hero-stat">
              <span>تعداد اقساط</span>
              <b className="num">{toFaDigits(installmentCount || "0")} ماه · {toFaDigits(interestRatePct || "0")}٪</b>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="loan-sheet-body lrs-body">
            {/* ═══════════════════════════════════════════════════════
                STEP 1: Searchable Colorful Loan Picker (Auto-fills Bank)
               ═══════════════════════════════════════════════════════ */}
            <section className="lrs-section" aria-label="انتخاب طرح وام">
              <div className="lrs-section-head">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="lrs-step-badge num">۱</span>
                  <h3 className="lrs-section-title">انتخاب وام و بانک ارائه‌دهنده</h3>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedProduct && !pickerExpanded && activeCatalog.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPickerExpanded(true)}
                      className="lrs-pill-btn"
                    >
                      تغییر طرح
                    </button>
                  )}
                  {!manualMode ? (
                    <button
                      type="button"
                      onClick={switchToManualMode}
                      className="lrs-pill-btn"
                      data-ghost=""
                    >
                      وام من در لیست نیست (ثبت دستی)
                    </button>
                  ) : (
                    activeCatalog.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualMode(false);
                          setPickerExpanded(true);
                        }}
                        className="lrs-pill-btn"
                      >
                        انتخاب از کاتالوگ بانکی
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Selected Scheme Locked/Auto-filled Card */}
              {selectedProduct && !manualMode && (
                <div
                  className="lrs-picked-card"
                  style={{ ["--brand" as string]: selectedProduct.providerBrandColor } as CSSProperties}
                >
                  <div className="lrs-picked-main">
                    <span className="loan-logo-plate">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selectedProduct.providerLogoPath}
                        alt={selectedProduct.providerNameFa}
                        width={34}
                        height={34}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <b className="lrs-picked-name">{selectedProduct.nameFa}</b>
                        <span className="lrs-auto-badge">
                          <Icon name="check" size={11} />
                          بانک خودکار پر شد
                        </span>
                      </div>
                      <p className="lrs-picked-provider">
                        {selectedProduct.providerNameFa} · {LOAN_PROVIDER_TYPE_LABELS[selectedProduct.providerType]}
                      </p>
                    </div>
                  </div>
                  <div className="lrs-picked-chips num">
                    <span>سقف: <b>{fmtToman(selectedProduct.maxAmountToman)}</b></span>
                    <span>سود اسمی: <b>{toFaDigits(String(selectedProduct.annualInterestRatePct ?? 0))}٪</b></span>
                    <span>حداکثر مدت: <b>{toFaDigits(String(selectedProduct.maxTermMonths ?? 0))} ماه</b></span>
                  </div>
                </div>
              )}

              {/* Searchable Colorful Catalog Grid */}
              {!manualMode && (pickerExpanded || !selectedProduct) && activeCatalog.length > 0 && (
                <div className="lrs-picker-wrap">
                  <div className="lrs-search-bar">
                    <Icon name="search" size={16} />
                    <input
                      type="search"
                      value={schemeQuery}
                      onChange={(e) => setSchemeQuery(e.target.value)}
                      placeholder="جست‌وجوی نام وام یا بانک (مثلاً مهربانی، بلو، ویپاد، سپه، ملت...)"
                      className="lrs-search-input"
                      aria-label="جست‌وجوی نام وام یا بانک"
                    />
                    {schemeQuery && (
                      <button
                        type="button"
                        onClick={() => setSchemeQuery("")}
                        className="lrs-search-clear"
                        aria-label="پاک‌کردن جست‌وجو"
                      >
                        <Icon name="x" size={14} />
                      </button>
                    )}
                  </div>

                  <div className="lrs-picker-meta">
                    <span className="muted text-[length:var(--fs-xs)]">
                      {faCount(filteredCatalog.length)} طرح فعال و تأییدشده
                    </span>
                    <span className="muted text-[length:var(--fs-micro)]">
                      روی هر کاشی بزنید تا بانک و اطلاعات پایه خودکار پر شود
                    </span>
                  </div>

                  {filteredCatalog.length === 0 ? (
                    <div className="lrs-picker-empty">
                      <p className="text-[length:var(--fs-xs)] font-bold">طرحی با این عنوان پیدا نشد</p>
                      <button
                        type="button"
                        onClick={switchToManualMode}
                        className="btn btn-soft mt-2 text-[length:var(--fs-xs)]"
                      >
                        ثبت دستی این وام
                      </button>
                    </div>
                  ) : (
                    <div className="lrs-scheme-grid" role="listbox" aria-label="لیست طرح‌های وام">
                      {filteredCatalog.map((item) => {
                        const isSelected = selectedProduct?.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => applyCatalogProduct(item)}
                            className="lrs-scheme-tile"
                            style={{ ["--brand" as string]: item.providerBrandColor } as CSSProperties}
                            data-on={isSelected ? "" : undefined}
                          >
                            <div className="lrs-scheme-top">
                              <span className="loan-logo-plate loan-logo-plate-sm">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.providerLogoPath}
                                  alt={item.providerNameFa}
                                  width={26}
                                  height={26}
                                  loading="lazy"
                                />
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="lrs-scheme-name">{item.nameFa}</span>
                                <span className="lrs-scheme-bank">{item.providerNameFa}</span>
                              </div>
                              {isSelected && (
                                <span className="lrs-scheme-check" aria-hidden="true">
                                  <Icon name="check" size={12} />
                                </span>
                              )}
                            </div>
                            <div className="lrs-scheme-pills num">
                              <span className="lrs-scheme-pill">سقف {fmtToman(item.maxAmountToman)}</span>
                              <span className="lrs-scheme-pill" data-tone="brand">
                                {toFaDigits(String(item.annualInterestRatePct ?? 0))}٪ · {toFaDigits(String(item.maxTermMonths ?? 0))} ماه
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Manual Fallback Fields (Only when user explicitly opts for unlisted loan or catalog is empty) */}
              {(manualMode || activeCatalog.length === 0) && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="muted mb-1 block text-[length:var(--fs-xs)]">عنوان وام / قرارداد</span>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="field"
                      placeholder="مثلاً طرح مهربانی بانک ملی"
                    />
                  </label>
                  <label className="block">
                    <span className="muted mb-1 block text-[length:var(--fs-xs)]">بانک / ارائه‌دهنده</span>
                    <input
                      required
                      value={creditor}
                      onChange={(e) => setCreditor(e.target.value)}
                      className="field"
                      placeholder="مثلاً بانک ملی ایران"
                    />
                  </label>
                </div>
              )}

              {/* Optional Editable Custom Title for Selected Scheme (while Bank stays locked & auto-filled) */}
              {selectedProduct && !manualMode && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="muted mb-1 block text-[length:var(--fs-xs)]">عنوان دلخواه قرارداد شما</span>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="field"
                      placeholder="عنوان قرارداد"
                    />
                  </label>
                  <div className="block">
                    <span className="muted mb-1 block text-[length:var(--fs-xs)]">بانک / ارائه‌دهنده (خودکار)</span>
                    <div className="lrs-locked-bank">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selectedProduct.providerLogoPath}
                        alt=""
                        width={20}
                        height={20}
                        className="h-5 w-5 shrink-0 rounded bg-white p-0.5 object-contain"
                      />
                      <span className="truncate font-bold text-[length:var(--fs-xs)]">{creditor}</span>
                      <span className="lrs-lock-tag">خودکار</span>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* ═══════════════════════════════════════════════════════
                STEP 2: Contract Amounts, Optional Deposit-Average Helper & Dates
               ═══════════════════════════════════════════════════════ */}
            <section className="lrs-section" aria-label="شرایط واقعی قرارداد وام">
              <div className="lrs-section-head">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="lrs-step-badge num">۲</span>
                  <h3 className="lrs-section-title">شرایط واقعی قرارداد شما</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAvgHelper((v) => !v)}
                  className="lrs-pill-btn"
                  data-active={showAvgHelper ? "" : undefined}
                >
                  <Icon name="trend-up" size={13} />
                  برآورد با معدل حساب
                </button>
              </div>

              {/* Optional Deposit-Average / Sleep-Period Helper */}
              {showAvgHelper && (
                <div className="lrs-avg-box">
                  <p className="text-[length:var(--fs-xs)] font-bold text-[var(--text)]">
                    برآورد کمکی سقف وام بر اساس معدل حساب و خواب سپرده
                  </p>
                  <p className="muted text-[length:var(--fs-micro)] leading-relaxed">
                    چون سامانه اعتبارسنجی بانکی متصل نیست، مبلغ نهایی را خودتان از قرارداد وارد کنید؛ این ابزار فقط برای تخمین سریع بر اساس میانگین حساب است.
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <label className="block">
                      <span className="muted mb-1 block text-[length:var(--fs-micro)]">میانگین موجودی سپرده (تومان)</span>
                      <AmountInput
                        value={avgBalanceToman}
                        onValueChange={setAvgBalanceToman}
                        unit="toman"
                        placeholder="مثلاً ۵۰٬۰۰۰٬۰۰۰"
                        className="field num"
                        aria-label="میانگین موجودی سپرده"
                      />
                    </label>
                    <label className="block">
                      <span className="muted mb-1 block text-[length:var(--fs-micro)]">مدت خواب سپرده (ماه)</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="rtl"
                        value={toFaDigits(sleepMonths)}
                        onChange={(e) => setSleepMonths(parseFaIntInput(e.target.value, 36))}
                        placeholder="مثلاً ۳"
                        className="field"
                      />
                    </label>
                  </div>
                  <div className="space-y-1.5">
                    <span className="muted block text-[length:var(--fs-micro)]">ضریب تسهیلات به میانگین حساب (٪)</span>
                    <div className="lrs-mult-row">
                      {MULTIPLIER_PRESETS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setMultiplierPct(String(pct))}
                          data-on={multiplierPct === String(pct) ? "" : undefined}
                          className="lrs-mult-chip"
                        >
                          {toFaDigits(String(pct))}٪
                        </button>
                      ))}
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="rtl"
                        value={toFaDigits(multiplierPct)}
                        onChange={(e) => setMultiplierPct(parseFaIntInput(e.target.value, 500))}
                        placeholder="۱۰۰"
                        className="field !w-20 !min-h-9 !py-1 text-center text-[length:var(--fs-xs)]"
                        aria-label="ضریب دلخواه"
                      />
                    </div>
                  </div>
                  <div className="lrs-avg-result">
                    <div className="min-w-0">
                      <span className="muted block text-[length:var(--fs-micro)]">
                        برآورد مبلغ قابل دریافت ({toFaDigits(sleepMonths || "0")} ماه خواب)
                      </span>
                      <b className="num text-[length:var(--fs-sm)] text-[var(--text)]">
                        {estimatedFromAverage > 0 ? fmtToman(estimatedFromAverage) : "معدل حساب را وارد کنید"}
                      </b>
                    </div>
                    {estimatedFromAverage > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPrincipalToman(String(estimatedFromAverage));
                          setManualInstallment("");
                          setShowAvgHelper(false);
                        }}
                        className="btn btn-primary !min-h-9 !px-3 text-[length:var(--fs-xs)]"
                      >
                        اعمال در مبلغ وام
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="muted mb-1 block text-[length:var(--fs-xs)]">مبلغ واقعی وام دریافتی (تومان)</span>
                  <AmountInput
                    value={principalToman}
                    onValueChange={setPrincipalToman}
                    unit="toman"
                    className="field num"
                    aria-label="مبلغ واقعی وام"
                  />
                </label>
                <label className="block">
                  <span className="muted mb-1 block text-[length:var(--fs-xs)]">نرخ سود / کارمزد سالانه (٪)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="rtl"
                    value={toFaDigits(interestRatePct)}
                    onChange={(e) => setInterestRatePct(parseFaDecimalInput(e.target.value, 100))}
                    placeholder="مثلاً ۲۳"
                    className="field"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="block">
                  <label className="block">
                    <span className="muted mb-1 block text-[length:var(--fs-xs)]">تعداد اقساط (ماه)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="rtl"
                      value={toFaDigits(installmentCount)}
                      onChange={(e) => setInstallmentCount(parseFaIntInput(e.target.value, 240))}
                      placeholder="مثلاً ۶۰"
                      className="field"
                    />
                  </label>
                  <div className="lrs-term-presets" aria-label="انتخاب سریع تعداد اقساط">
                    {TERM_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setInstallmentCount(String(m))}
                        data-on={installmentCount === String(m) ? "" : undefined}
                        className="lrs-term-chip"
                      >
                        {toFaDigits(String(m))} ماه
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block">
                  <span className="muted mb-1 block text-[length:var(--fs-xs)]">
                    مبلغ واقعی هر قسط (محاسبه‌شده: {autoInstallment > 0 ? formatMoney(String(autoInstallment), "IRT") : "—"})
                  </span>
                  <AmountInput
                    value={manualInstallment || String(autoInstallment || "")}
                    onValueChange={setManualInstallment}
                    unit="toman"
                    className="field num"
                    aria-label="مبلغ واقعی هر قسط"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="muted mb-1 block text-[length:var(--fs-xs)]">تاریخ دریافت وام</span>
                  <JalaliDatePicker value={startDate} onChange={setStartDate} ariaLabel="تاریخ دریافت وام" />
                </div>
                <div>
                  <span className="muted mb-1 block text-[length:var(--fs-xs)]">تاریخ اولین قسط</span>
                  <JalaliDatePicker value={firstDueDate} onChange={setFirstDueDate} ariaLabel="تاریخ اولین قسط" />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="muted mb-1 block text-[length:var(--fs-xs)]">کارمزد و هزینه‌های پرداخت‌شده (تومان)</span>
                  <AmountInput
                    value={upfrontFeesToman}
                    onValueChange={setUpfrontFeesToman}
                    unit="toman"
                    className="field num"
                    aria-label="کارمزد و هزینه‌ها"
                  />
                </label>
                <label className="block">
                  <span className="muted mb-1 block text-[length:var(--fs-xs)]">ضمانت و یادداشت قرارداد</span>
                  <input
                    value={guaranteeNote}
                    onChange={(e) => setGuaranteeNote(e.target.value)}
                    className="field"
                    placeholder="مثلاً ضامن رسمی، چک صیادی"
                  />
                </label>
              </div>
            </section>

            {/* ═══════════════════════════════════════════════════════
                STEP 3: Optional Balanced Ledger Disbursement
               ═══════════════════════════════════════════════════════ */}
            <section className="lrs-section lrs-disbursement" aria-label="واریز وجه به حساب بانکی">
              <label className="flex cursor-pointer items-center gap-2.5 text-[length:var(--fs-sm)] font-bold">
                <input
                  type="checkbox"
                  checked={recordDisbursement}
                  onChange={(e) => setRecordDisbursement(e.target.checked)}
                />
                <span>وجه وام به حساب بانکی من واریز شده است (ثبت سند حسابداری بدهی)</span>
              </label>
              <p className="muted text-[length:var(--fs-xs)] leading-relaxed">
                در صورت فعال‌سازی، خالص مبلغ وام به موجودی بانک شما اضافه و هم‌زمان تعهد بدهی آن در ترازنامه ثبت می‌شود (هرگز به‌عنوان درآمد ثبت نمی‌شود).
              </p>
              {recordDisbursement && (
                <div>
                  {bankAccounts.length === 0 ? (
                    <p className="text-[length:var(--fs-xs)] text-[var(--negative)]">
                      حساب بانکی تومانی ثبت‌شده‌ای ندارید؛ ابتدا در بخش «حساب‌ها» یک حساب بانکی بسازید.
                    </p>
                  ) : (
                    <select
                      value={disbursementBankAccountId}
                      onChange={(e) => setDisbursementBankAccountId(e.target.value)}
                      className="field"
                    >
                      {bankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </section>

            {error && (
              <div className="form-status" data-tone="error" role="alert">
                <Icon name="alert" size={16} />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="loan-sheet-foot">
            <button type="button" onClick={onClose} className="btn btn-ghost flex-1 sm:flex-none">
              انصراف
            </button>
            <button
              type="submit"
              disabled={pending || (recordDisbursement && bankAccounts.length === 0)}
              className="btn btn-primary flex-1 sm:flex-none"
            >
              {pending ? "در حال ثبت..." : `ثبت وام (${toFaDigits(installmentCount)} قسط)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
