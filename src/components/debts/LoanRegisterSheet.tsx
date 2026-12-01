"use client";

import { useMemo, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { registerUserLoanAction } from "@/app/actions/loans";
import { calculateLoanSchedule } from "@/features/loans/economics";
import { LOAN_GUARANTEE_LABELS, type LoanProductDTO } from "@/features/loans/types";
import AmountInput from "@/components/ui/AmountInput";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Icon from "@/components/ui/Icon";
import { formatMoney, toFaDigits } from "@/lib/format";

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

export default function LoanRegisterSheet({
  product,
  bankAccounts,
  today,
  onClose,
  onRegistered,
}: {
  product: LoanProductDTO | null;
  bankAccounts: BankAccountLite[];
  today: string;
  onClose: () => void;
  onRegistered: (message: string) => void;
}) {
  const router = useRouter();
  const defaultPrincipal = product?.maxAmountToman ? String(Math.round(product.maxAmountToman)) : "100000000";
  const defaultRate = product?.annualInterestRatePct != null ? String(product.annualInterestRatePct) : "23";
  const defaultMonths = product?.defaultTermMonths ?? product?.maxTermMonths ?? 24;

  const [title, setTitle] = useState(product ? product.nameFa : "");
  const [creditor, setCreditor] = useState(product ? product.providerNameFa : "");
  const [principalToman, setPrincipalToman] = useState(defaultPrincipal);
  const [interestRatePct, setInterestRatePct] = useState(defaultRate);
  const [installmentCount, setInstallmentCount] = useState(String(defaultMonths));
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
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const productInterestType = product?.interestType ?? "fixed";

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
        interestType: productInterestType,
      }).monthlyInstallmentToman;
    } catch {
      return 0;
    }
  }, [principalToman, interestRatePct, installmentCount, productInterestType]);

  const effectiveInstallment = manualInstallment.trim() ? manualInstallment : String(autoInstallment);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await registerUserLoanAction({
        loanProductId: product?.id ?? null,
        providerCode: product?.providerCode ?? null,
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
        className="loan-sheet-panel sheet-in"
        style={product ? ({ ["--brand" as string]: product.providerBrandColor } as CSSProperties) : undefined}
      >
        <div className="loan-sheet-grabber" aria-hidden="true" />
        <div className="loan-sheet-head">
          <div className="flex items-center gap-3 min-w-0">
            {product && (
              <span className="loan-logo-plate loan-logo-plate-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={product.providerLogoPath} alt={product.providerNameFa} width={28} height={28} />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-[length:var(--fs-md)] font-extrabold">ثبت وام در بدهی‌های من</h2>
              <p className="muted text-[length:var(--fs-xs)]">
                اطلاعات طرح به‌عنوان پیش‌فرض پر شده است؛ شرایط واقعی قرارداد خودتان را وارد کنید.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="بستن">
            <Icon name="close" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="loan-sheet-body space-y-3.5">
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
                  placeholder="نام بانک"
                />
              </label>
            </div>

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
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={interestRatePct}
                  onChange={(e) => setInterestRatePct(e.target.value)}
                  className="field num"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="muted mb-1 block text-[length:var(--fs-xs)]">تعداد اقساط (ماه)</span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={installmentCount}
                  onChange={(e) => setInstallmentCount(e.target.value)}
                  className="field num"
                />
              </label>
              <label className="block">
                <span className="muted mb-1 block text-[length:var(--fs-xs)]">
                  مبلغ واقعی هر قسط (پیشنهاد: {autoInstallment > 0 ? formatMoney(String(autoInstallment), "IRT") : "—"})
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

            {/* ── Optional balanced ledger disbursement ── */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--sunken)] p-3.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-[length:var(--fs-sm)] font-semibold">
                <input
                  type="checkbox"
                  checked={recordDisbursement}
                  onChange={(e) => setRecordDisbursement(e.target.checked)}
                />
                <span>وجه وام به حساب بانکی من واریز شده است (ثبت سند حسابداری بدهی)</span>
              </label>
              <p className="muted mt-1.5 text-[length:var(--fs-xs)] leading-relaxed">
                در صورت فعال‌سازی، خالص مبلغ وام به موجودی بانک شما اضافه و هم‌زمان تعهد بدهی آن در ترازنامه ثبت می‌شود (هرگز به‌عنوان درآمد ثبت نمی‌شود).
              </p>
              {recordDisbursement && (
                <div className="mt-2.5">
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
            </div>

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
