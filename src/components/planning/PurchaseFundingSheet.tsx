"use client";

import { useMemo, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { AccountMark } from "@/components/ui/AccountPicker";
import AmountInput from "@/components/ui/AmountInput";
import Icon, { type IconName } from "@/components/ui/Icon";
import { BankLogo } from "@/components/ui/IranLogo";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Sheet from "@/components/ui/Sheet";
import { BNPL_BRAND_CATALOG, BnplLogo } from "@/components/planning/PaymentBrandMark";
import SayadStagePicker from "@/components/debts/SayadStagePicker";
import ChequeCountPicker from "@/components/debts/ChequeCountPicker";
import { recordUnifiedPurchaseAction } from "@/app/actions/purchaseCase";
import {
  type BnplCreditMode,
  type ExistingLoanOption,
  type FundingSourceType,
  type PurchaseFundingLegInput,
  type SayadChequeDraft,
  type SayadChequeStage,
} from "@/features/budgets/purchaseCaseTypes";
import { getBankTheme } from "@/features/branding/bankThemes";
import type {
  LiquidityAccountSummary,
  LiquidityFlowItem,
  LiquidityOverview,
} from "@/features/liquidity/service";
import { BNPL_PROVIDERS } from "@/features/planning/bnpl";
import { addJalaliMonths } from "@/features/income/recurring";
import { displayAccountName } from "@/lib/assetDisplay";
import { formatDate, formatMoney } from "@/lib/format";

export type PurchaseFundingSeed = {
  title: string;
  estimatedToman: string;
  budgetId?: string | null;
  budgetItemId?: string | null;
  budgetTag?: string | null;
};

type Props = {
  open: boolean;
  onClose: () => void;
  today: string;
  liquidity: LiquidityOverview;
  flows: LiquidityFlowItem[];
  existingLoans: ExistingLoanOption[];
  seed: PurchaseFundingSeed | null;
  onOpenAssetSaleFlow?: () => void;
};

type LegDraft = {
  uid: string;
  sourceType: FundingSourceType;
  amountToman: string;
  providerName: string;
  accountId: string;
  existingDebtId: string;
  liquidityFlowId: string;
  downPaymentToman: string;
  installmentCount: string;
  intervalMonths: string;
  firstDueDate: string;
  interestRate: string;
  feeOrInterestToman: string;
  creditMode: BnplCreditMode;
  orderId: string;
  loanDisbursed: boolean;
  applyCashNow: boolean;
  cheques: SayadChequeDraft[];
};

const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");

const SOURCE_TYPES: Array<{
  type: FundingSourceType;
  label: string;
  hint: string;
  tone: string;
  icon: IconName;
}> = [
  { type: "bank_cash", label: "نقدی بانکی", hint: "موجودی آزاد بانک", tone: "#0f8a7c", icon: "wallet" },
  { type: "bnpl_installment", label: "خرید اقساطی", hint: "اسنپ‌پی، دیجی‌پی، ترب‌پی…", tone: "#2d64b3", icon: "card" },
  { type: "sayad_cheque", label: "چک صیادی", hint: "دسته چک خودتان", tone: "#b87a1a", icon: "receipt" },
  { type: "existing_loan", label: "وام موجود", hint: "واریزشده به بانک", tone: "#0f889e", icon: "accounts" },
  { type: "new_loan", label: "وام جدید", hint: "درخواست یا دریافت", tone: "#3b8f5c", icon: "sparkle" },
  { type: "asset_sale", label: "فروش دارایی", hint: "تتر، یو اس دی کوین…", tone: "#12a594", icon: "swap" },
  { type: "manual_other", label: "سایر منابع", hint: "تعریف دستی", tone: "#5b6b82", icon: "layers" },
];

const HYBRID_ADD_OPTIONS: Array<{
  type: FundingSourceType;
  label: string;
  hint: string;
  tone: string;
  icon: IconName;
}> = [
  { type: "bank_cash", label: "حساب بانکی دیگر", hint: "برداشت از کارت دوم", tone: "#0f8a7c", icon: "wallet" },
  { type: "bnpl_installment", label: "اقساط اعتباری", hint: "اسنپ‌پی / دیجی‌پی / ترب‌پی", tone: "#2d64b3", icon: "card" },
  { type: "sayad_cheque", label: "چک صیادی", hint: "صدور چک با سررسید", tone: "#b87a1a", icon: "receipt" },
  { type: "existing_loan", label: "وام موجود", hint: "تسهیلات واریزشده", tone: "#0f889e", icon: "accounts" },
  { type: "asset_sale", label: "فروش دارایی", hint: "تتر / یو اس دی کوین", tone: "#12a594", icon: "swap" },
];

function BankAccountTiles({
  accounts,
  selectedId,
  onSelect,
}: {
  accounts: LiquidityAccountSummary[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  if (accounts.length === 0) {
    return <p className="liq-empty-hint">حساب بانکی تومانی یافت نشد.</p>;
  }
  return (
    <div className="liq-acct-grid" role="radiogroup">
      {accounts.map((a) => {
        const on = a.id === selectedId;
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
            onClick={() => onSelect(a.id)}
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
  );
}

function makeLeg(
  type: FundingSourceType,
  amount: string,
  today: string,
  defaultBankId: string,
  defaultLoanId: string,
  defaultFlowId: string,
): LegDraft {
  const firstDue = addJalaliMonths(today, 1);
  return {
    uid: `${type}-${Math.random().toString(36).slice(2, 8)}`,
    sourceType: type,
    amountToman: amount,
    providerName: type === "bnpl_installment" ? BNPL_PROVIDERS[0] : "",
    accountId: defaultBankId,
    existingDebtId: defaultLoanId,
    liquidityFlowId: defaultFlowId,
    downPaymentToman: "0",
    installmentCount: type === "bnpl_installment" ? "4" : type === "new_loan" ? "12" : "3",
    intervalMonths: "1",
    firstDueDate: firstDue,
    interestRate: "0",
    feeOrInterestToman: "0",
    creditMode: "direct_merchant_credit",
    orderId: "",
    loanDisbursed: true,
    applyCashNow: true,
    cheques:
      type === "sayad_cheque"
        ? [{ dueDate: firstDue, amountToman: amount, sayadId: "", serial: "", sayadStage: "awaiting_sayad_registration" }]
        : [],
  };
}

export default function PurchaseFundingSheet({
  open,
  onClose,
  today,
  liquidity,
  flows,
  existingLoans,
  seed,
  onOpenAssetSaleFlow,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const defaultBankId = liquidity.bankAccounts[0]?.id ?? "";
  const defaultLoanId = existingLoans[0]?.id ?? "";
  const defaultFlowId = flows.find((f) => f.status !== "cancelled" && f.status !== "paid")?.id ?? "";

  const estNum = Math.max(0, Number(seed?.estimatedToman ?? 0));
  const bankTotal = Math.max(0, Number(liquidity.totalBankToman || 0));
  const bankShortfall = Math.max(0, estNum - bankTotal);

  const [actualPurchaseToman, setActualPurchaseToman] = useState(
    seed?.estimatedToman ? String(Math.round(estNum)) : "",
  );
  const [merchantName, setMerchantName] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [notes, setNotes] = useState("");

  const [legs, setLegs] = useState<LegDraft[]>(() => [
    makeLeg("bank_cash", String(Math.round(estNum)), today, defaultBankId, defaultLoanId, defaultFlowId),
  ]);

  const actualNum = Math.max(0, Number(actualPurchaseToman) || 0);
  const varianceNum = actualNum - estNum;

  const totals = useMemo(() => {
    let allocated = 0;
    let cashNow = 0;
    let newDebt = 0;
    for (const l of legs) {
      const amt = Math.max(0, Number(l.amountToman) || 0);
      const down = Math.max(0, Number(l.downPaymentToman) || 0);
      allocated += amt;
      if (l.sourceType === "bank_cash" || l.sourceType === "existing_loan") {
        cashNow += amt;
      } else if (l.sourceType === "asset_sale" && l.applyCashNow) {
        cashNow += amt;
      } else if (l.sourceType === "new_loan") {
        newDebt += amt;
        if (l.loanDisbursed && l.applyCashNow) cashNow += amt;
      } else if (l.sourceType === "bnpl_installment" || l.sourceType === "sayad_cheque") {
        cashNow += Math.min(down, amt);
        newDebt += Math.max(0, amt - down);
      }
    }
    return { allocated, cashNow, newDebt, remaining: actualNum - allocated };
  }, [legs, actualNum]);

  if (!open || !seed) return null;

  const updateLeg = (uid: string, patch: Partial<LegDraft>) => {
    setLegs((prev) => prev.map((l) => (l.uid === uid ? { ...l, ...patch } : l)));
  };

  const addLeg = (type: FundingSourceType) => {
    const rem = Math.max(0, totals.remaining);
    setLegs((prev) => [
      ...prev,
      makeLeg(type, rem > 0 ? String(Math.round(rem)) : "", today, defaultBankId, defaultLoanId, defaultFlowId),
    ]);
  };

  const removeLeg = (uid: string) => {
    setLegs((prev) => (prev.length > 1 ? prev.filter((l) => l.uid !== uid) : prev));
  };

  const syncChequeRows = (uid: string, count: number, totalChequeAmount: number, firstDue: string) => {
    const safeCount = Math.max(1, Math.min(24, count));
    const per = Math.floor(totalChequeAmount / safeCount);
    const rem = totalChequeAmount - per * safeCount;
    setLegs((prev) =>
      prev.map((l) => {
        if (l.uid !== uid) return l;
        const rows: SayadChequeDraft[] = Array.from({ length: safeCount }, (_, idx) => {
          const existing = l.cheques[idx];
          return {
            dueDate: idx === 0 ? firstDue : addJalaliMonths(firstDue, idx),
            amountToman: String(Math.max(0, per + (idx < rem ? 1 : 0))),
            sayadId: existing?.sayadId ?? "",
            serial: existing?.serial ?? "",
            sayadStage: existing?.sayadStage ?? "awaiting_sayad_registration",
          };
        });
        return { ...l, installmentCount: String(safeCount), cheques: rows };
      }),
    );
  };

  const handleSubmit = () => {
    setFeedback(null);
    startTransition(async () => {
      const payloadLegs: PurchaseFundingLegInput[] = legs
        .filter((l) => Number(l.amountToman) > 0)
        .map((l) => ({
          sourceType: l.sourceType,
          providerName: l.providerName || null,
          amountToman: l.amountToman,
          feeOrInterestToman: l.feeOrInterestToman || "0",
          accountId: l.accountId || null,
          existingDebtId: l.sourceType === "existing_loan" ? l.existingDebtId || null : null,
          liquidityFlowId: l.sourceType === "asset_sale" ? l.liquidityFlowId || null : null,
          downPaymentToman:
            l.sourceType === "bnpl_installment" || l.sourceType === "sayad_cheque"
              ? l.downPaymentToman || "0"
              : "0",
          installmentCount: Number(l.installmentCount) || 4,
          intervalMonths: Number(l.intervalMonths) || 1,
          firstDueDate: l.firstDueDate || addJalaliMonths(purchaseDate, 1),
          interestRate: l.interestRate || "0",
          creditMode: l.sourceType === "bnpl_installment" ? l.creditMode : undefined,
          orderId: l.sourceType === "bnpl_installment" ? l.orderId || null : null,
          loanDisbursed: l.loanDisbursed,
          applyCashNow: l.applyCashNow,
          cheques: l.sourceType === "sayad_cheque" ? l.cheques : undefined,
        }));

      if (payloadLegs.length === 0) {
        setFeedback({ ok: false, text: "حداقل یک منبع تأمین با مبلغ بزرگ‌تر از صفر وارد کنید." });
        return;
      }

      const res = await recordUnifiedPurchaseAction({
        title: seed.title,
        budgetId: seed.budgetId ?? null,
        budgetItemId: seed.budgetItemId ?? null,
        budgetTag: seed.budgetTag ?? null,
        merchantName: merchantName || null,
        estimatedToman: String(Math.round(estNum)),
        actualPurchaseToman: actualPurchaseToman || String(Math.round(totals.allocated)),
        purchaseDate,
        notes: notes || null,
        legs: payloadLegs,
      });

      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        router.refresh();
        setTimeout(() => onClose(), 650);
      }
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title={`ثبت خرید و تأمین مالی — ${seed.title}`} wide>
      <div className="liq-sheet">
        {/* Kashi 2.0 Dark Summary Hero */}
        <section className="liq-hero">
          <div className="liq-hero-grid">
            <div className="liq-hero-tile">
              <span>مبلغ تخمینی بودجه</span>
              <b className="num" dir="rtl">{toman(estNum)}</b>
            </div>
            <div className="liq-hero-tile">
              <span>مبلغ واقعی خرید</span>
              <b className="num" dir="rtl">{toman(actualNum)}</b>
            </div>
            <div
              className="liq-hero-tile"
              data-tone={totals.remaining === 0 ? "pos" : totals.remaining > 0 ? "warn" : "pos"}
            >
              <span>{totals.remaining > 0 ? "باقی‌مانده برای تأمین" : "پوشش منابع"}</span>
              <b className="num" dir="rtl">
                {totals.remaining > 0 ? toman(totals.remaining) : "تأمین کامل"}
              </b>
            </div>
          </div>

          <div className="pf-priority-note">
            <Icon name="info" size={14} />
            <span>
              {bankShortfall <= 0
                ? `موجودی آزاد بانکی شما (${toman(bankTotal)}) برای خرید نقدی کافی است؛ می‌توانید نقدی یا ترکیبی ثبت کنید.`
                : `موجودی آزاد بانکی (${toman(bankTotal)}) برای کل خرید کافی نیست و ${toman(bankShortfall)} کسری دارد؛ می‌توانید چند منبع (نقدی، فروش دارایی، وام، اقساط یا چک صیادی) را با هم ترکیب کنید.`}
            </span>
          </div>
        </section>

        {feedback && (
          <div className="liq-banner" data-tone={feedback.ok ? "pos" : "neg"}>
            <Icon name={feedback.ok ? "check" : "info"} size={15} />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Purchase Header Fields — Kashi 2.0 Colourful Sub-Tiles */}
        <div className="liq-card pf-details-card">
          <div className="liq-card-head">
            <div className="flex items-center gap-2">
              <span className="pf-head-badge" style={{ ["--badge-tone" as string]: "#0f8a7c" } as CSSProperties} aria-hidden="true">
                <Icon name="bag" size={16} />
              </span>
              <h4 className="liq-card-title">مشخصات خرید واقعی</h4>
            </div>
            {actualNum > 0 && varianceNum !== 0 && (
              <span className="liq-tag" data-tone={varianceNum < 0 ? "pos" : undefined}>
                {varianceNum < 0
                  ? `صرفه‌جویی ${toman(-varianceNum)}`
                  : `اختلاف +${toman(varianceNum)} از تخمین`}
              </span>
            )}
          </div>

          <div className="liq-grid-2">
            <label className="pf-detail-tile" style={{ ["--field-tone" as string]: "#0f8a7c" } as CSSProperties}>
              <span className="pf-detail-label-row">
                <span className="pf-detail-icon" aria-hidden="true">
                  <Icon name="wallet" size={14} />
                </span>
                <span className="pf-detail-label">مبلغ واقعی خرید (تومان)</span>
              </span>
              <AmountInput
                value={actualPurchaseToman}
                onValueChange={setActualPurchaseToman}
                className="field num"
                unit="toman"
                aria-label="مبلغ واقعی خرید"
              />
            </label>
            <div className="pf-detail-tile" style={{ ["--field-tone" as string]: "#2d64b3" } as CSSProperties}>
              <span className="pf-detail-label-row">
                <span className="pf-detail-icon" aria-hidden="true">
                  <Icon name="calendar" size={14} />
                </span>
                <span className="pf-detail-label">تاریخ خرید</span>
              </span>
              <JalaliDatePicker value={purchaseDate} onChange={setPurchaseDate} />
            </div>
          </div>

          <div className="liq-grid-2">
            <label className="pf-detail-tile" style={{ ["--field-tone" as string]: "#b87a1a" } as CSSProperties}>
              <span className="pf-detail-label-row">
                <span className="pf-detail-icon" aria-hidden="true">
                  <Icon name="bag" size={14} />
                </span>
                <span className="pf-detail-label">فروشنده / فروشگاه (اختیاری)</span>
              </span>
              <input
                className="field"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder="مثلاً دیجی‌کالا، نمایندگی بوش…"
              />
            </label>
            <label className="pf-detail-tile" style={{ ["--field-tone" as string]: "#0f889e" } as CSSProperties}>
              <span className="pf-detail-label-row">
                <span className="pf-detail-icon" aria-hidden="true">
                  <Icon name="note" size={14} />
                </span>
                <span className="pf-detail-label">توضیحات (اختیاری)</span>
              </span>
              <input
                className="field"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="شماره فاکتور یا یادداشت…"
              />
            </label>
          </div>
        </div>

        {/* Multi-Source Funding Legs */}
        <div className="grid gap-3">
          {legs.map((leg, idx) => {
            const legAmt = Math.max(0, Number(leg.amountToman) || 0);
            const legDown = Math.max(0, Number(leg.downPaymentToman) || 0);
            const financed = Math.max(0, legAmt - legDown);

            return (
              <div key={leg.uid} className="liq-card pf-leg-card">
                <div className="liq-card-head">
                  <h4 className="liq-card-title">
                    منبع تأمین {idx + 1}
                    {legs.length > 1 ? ` از ${legs.length}` : ""}
                  </h4>
                  {legs.length > 1 && (
                    <button
                      type="button"
                      className="liq-mini-btn"
                      style={{ color: "var(--negative)" }}
                      onClick={() => removeLeg(leg.uid)}
                    >
                      حذف این منبع
                    </button>
                  )}
                </div>

                {/* Source Type Selector Grid */}
                <div className="pf-source-grid" role="radiogroup" aria-label="نوع منبع تأمین مالی">
                  {SOURCE_TYPES.map((st) => {
                    const on = leg.sourceType === st.type;
                    return (
                      <button
                        key={st.type}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className="pf-source-tile"
                        data-on={on || undefined}
                        style={{ ["--tile-tone" as string]: st.tone }}
                        onClick={() => {
                          const patch: Partial<LegDraft> = {
                            sourceType: st.type,
                            providerName:
                              st.type === "bnpl_installment"
                                ? leg.providerName || BNPL_PROVIDERS[0]
                                : leg.providerName,
                          };
                          if (st.type === "sayad_cheque" && leg.cheques.length === 0) {
                            patch.cheques = [
                              {
                                dueDate: leg.firstDueDate || addJalaliMonths(purchaseDate, 1),
                                amountToman: String(Math.max(0, legAmt - legDown)),
                                sayadId: "",
                                serial: "",
                                sayadStage: "awaiting_sayad_registration",
                              },
                            ];
                          }
                          updateLeg(leg.uid, patch);
                        }}
                      >
                        <span className="pf-source-icon">
                          <Icon name={st.icon} size={15} />
                        </span>
                        <b>{st.label}</b>
                        <small>{st.hint}</small>
                      </button>
                    );
                  })}
                </div>

                <label className="block">
                  <span className="label">سهم این منبع از خرید (تومان)</span>
                  <AmountInput
                    value={leg.amountToman}
                    onValueChange={(v) => updateLeg(leg.uid, { amountToman: v })}
                    className="field num"
                    unit="toman"
                    aria-label="سهم این منبع از خرید"
                  />
                </label>

                {/* BANK CASH */}
                {leg.sourceType === "bank_cash" && (
                  <div className="liq-section">
                    <span className="label">حساب بانکی پرداخت‌کننده</span>
                    <BankAccountTiles
                      accounts={liquidity.bankAccounts}
                      selectedId={leg.accountId}
                      onSelect={(id) => updateLeg(leg.uid, { accountId: id })}
                    />
                  </div>
                )}

                {/* EXISTING LOAN */}
                {leg.sourceType === "existing_loan" && (
                  <div className="grid gap-3">
                    <div className="liq-section">
                      <span className="label">انتخاب وام قبلاً دریافت‌شده</span>
                      {existingLoans.length === 0 ? (
                        <p className="liq-empty-hint">
                          وام فعالی در ماژول بدهی‌ها ثبت نشده است؛ از گزینه «وام جدید» استفاده کنید.
                        </p>
                      ) : (
                        <div className="liq-acct-grid">
                          {existingLoans.map((loan) => {
                            const on = leg.existingDebtId === loan.id;
                            return (
                              <button
                                key={loan.id}
                                type="button"
                                className="liq-acct-tile"
                                data-on={on || undefined}
                                onClick={() =>
                                  updateLeg(leg.uid, { existingDebtId: loan.id, providerName: loan.creditor })
                                }
                              >
                                <span className="liq-acct-info">
                                  <b className="liq-acct-name">{loan.title}</b>
                                  <span className="liq-acct-place">{loan.creditor}</span>
                                  <span className="liq-acct-bal num" dir="rtl">
                                    مانده: {toman(loan.remainingToman)}
                                    {loan.nextDueDate ? ` · سررسید ${formatDate(loan.nextDueDate)}` : ""}
                                  </span>
                                </span>
                                <span className="liq-acct-check" aria-hidden="true">
                                  {on && <Icon name="check" size={12} strokeWidth={3} />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="liq-section">
                      <span className="label">حساب بانکی که مبلغ وام در آن واریز شده</span>
                      <BankAccountTiles
                        accounts={liquidity.bankAccounts}
                        selectedId={leg.accountId}
                        onSelect={(id) => updateLeg(leg.uid, { accountId: id })}
                      />
                    </div>
                    <p className="liq-hint">
                      مبلغ وام قبلاً وارد حساب شده است؛ این خرید فقط از موجودی بانک کسر می‌شود و هیچ درآمد یا بدهی تکراری ایجاد نمی‌کند.
                    </p>
                  </div>
                )}

                {/* NEW LOAN */}
                {leg.sourceType === "new_loan" && (
                  <div className="grid gap-3">
                    <div className="liq-grid-2">
                      <label className="block">
                        <span className="label">نام بانک یا مؤسسه وام‌دهنده</span>
                        <input
                          className="field"
                          value={leg.providerName}
                          onChange={(e) => updateLeg(leg.uid, { providerName: e.target.value })}
                          placeholder="مثلاً بلوبانک، بانک مهر، رسالت…"
                        />
                      </label>
                      <label className="block">
                        <span className="label">تعداد اقساط بازپرداخت</span>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          className="field num"
                          value={leg.installmentCount}
                          onChange={(e) => updateLeg(leg.uid, { installmentCount: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="liq-grid-2">
                      <label className="block">
                        <span className="label">نرخ سود سالانه (٪)</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="field num"
                          value={leg.interestRate}
                          onChange={(e) => updateLeg(leg.uid, { interestRate: e.target.value })}
                          placeholder="مثلاً ۲۳"
                        />
                      </label>
                      <div className="block">
                        <span className="label">سررسید قسط اول</span>
                        <JalaliDatePicker
                          value={leg.firstDueDate}
                          onChange={(v) => updateLeg(leg.uid, { firstDueDate: v })}
                        />
                      </div>
                    </div>
                    <div className="liq-section">
                      <span className="label">وضعیت واریز وام</span>
                      <div className="liq-choice-row">
                        <button
                          type="button"
                          className="liq-choice-btn"
                          data-on={leg.loanDisbursed || undefined}
                          onClick={() => updateLeg(leg.uid, { loanDisbursed: true })}
                        >
                          واریز شده به حساب بانکی
                        </button>
                        <button
                          type="button"
                          className="liq-choice-btn"
                          data-on={!leg.loanDisbursed || undefined}
                          onClick={() => updateLeg(leg.uid, { loanDisbursed: false })}
                        >
                          در انتظار تأیید / واریز
                        </button>
                      </div>
                    </div>
                    {leg.loanDisbursed && (
                      <>
                        <label className="block">
                          <span className="label">کارمزد تشکیل پرونده / کسر اولیه (اختیاری)</span>
                          <AmountInput
                            value={leg.feeOrInterestToman}
                            onValueChange={(v) => updateLeg(leg.uid, { feeOrInterestToman: v })}
                            className="field num"
                            unit="toman"
                          />
                        </label>
                        <div className="liq-section">
                          <span className="label">حساب بانکی واریز وام</span>
                          <BankAccountTiles
                            accounts={liquidity.bankAccounts}
                            selectedId={leg.accountId}
                            onSelect={(id) => updateLeg(leg.uid, { accountId: id })}
                          />
                        </div>
                      </>
                    )}
                    <p className="liq-hint">
                      {leg.loanDisbursed
                        ? "دریافت وام به‌عنوان بدهی ثبت می‌شود (نه درآمد) و برنامه اقساط آن خودکار در ماژول بدهی‌ها ایجاد خواهد شد."
                        : "چون وام هنوز واریز نشده، به‌عنوان موجودی نقد قابل‌استفاده محاسبه نمی‌شود؛ پس از واریز می‌توانید آن را تأیید کنید."}
                    </p>
                  </div>
                )}

                {/* BNPL / STORE INSTALLMENT */}
                {leg.sourceType === "bnpl_installment" && (
                  <div className="grid gap-3">
                    <div className="liq-section">
                      <span className="label">سرویس اعتباری یا فروشنده اقساطی</span>
                      <div className="pf-bnpl-grid" role="radiogroup" aria-label="انتخاب سرویس اعتباری">
                        {BNPL_BRAND_CATALOG.map((brand) => {
                          const on = leg.providerName === brand.name;
                          return (
                            <button
                              key={brand.name}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              className="pf-bnpl-tile"
                              data-on={on || undefined}
                              style={{ ["--brand-tone" as string]: brand.tone }}
                              onClick={() => updateLeg(leg.uid, { providerName: brand.name })}
                            >
                              <BnplLogo name={brand.name} size={30} />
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
                        value={leg.providerName}
                        onChange={(e) => updateLeg(leg.uid, { providerName: e.target.value })}
                        placeholder="یا نام فروشگاه / تأمین‌کننده اعتبار دلخواه را بنویسید…"
                      />
                    </div>

                    <div className="liq-section">
                      <span className="label">نوع تسویه اعتبار</span>
                      <div className="liq-choice-row">
                        <button
                          type="button"
                          className="liq-choice-btn"
                          data-on={leg.creditMode === "direct_merchant_credit" || undefined}
                          onClick={() => updateLeg(leg.uid, { creditMode: "direct_merchant_credit" })}
                        >
                          اعتبار مستقیم به پذیرنده (بدون واریز بانکی)
                        </button>
                        <button
                          type="button"
                          className="liq-choice-btn"
                          data-on={leg.creditMode === "cash_wallet_loan" || undefined}
                          onClick={() => updateLeg(leg.uid, { creditMode: "cash_wallet_loan" })}
                        >
                          وام نقدی واریزی به کیف پول / حساب
                        </button>
                      </div>
                    </div>

                    <div className="liq-grid-2">
                      <label className="block">
                        <span className="label">پیش‌پرداخت نقدی (اختیاری - تومان)</span>
                        <AmountInput
                          value={leg.downPaymentToman}
                          onValueChange={(v) => updateLeg(leg.uid, { downPaymentToman: v })}
                          className="field num"
                          unit="toman"
                        />
                      </label>
                      <label className="block">
                        <span className="label">تعداد اقساط (مطابق قرارداد)</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          className="field num"
                          value={leg.installmentCount}
                          onChange={(e) => updateLeg(leg.uid, { installmentCount: e.target.value })}
                        />
                      </label>
                    </div>

                    <div className="liq-grid-2">
                      <div className="block">
                        <span className="label">سررسید قسط اول</span>
                        <JalaliDatePicker
                          value={leg.firstDueDate}
                          onChange={(v) => updateLeg(leg.uid, { firstDueDate: v })}
                        />
                      </div>
                      <label className="block">
                        <span className="label">شناسه سفارش / قرارداد (اختیاری)</span>
                        <input
                          className="field num"
                          value={leg.orderId}
                          onChange={(e) => updateLeg(leg.uid, { orderId: e.target.value })}
                          placeholder="مثلاً SN-404921"
                        />
                      </label>
                    </div>

                    <div className="liq-grid-2">
                      <label className="block">
                        <span className="label">سود اقساط (٪ اختیاری)</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="field num"
                          value={leg.interestRate}
                          onChange={(e) => updateLeg(leg.uid, { interestRate: e.target.value })}
                          placeholder="۰"
                        />
                      </label>
                      <label className="block">
                        <span className="label">کارمزد / هزینه اعتبار (تومان - اختیاری)</span>
                        <AmountInput
                          value={leg.feeOrInterestToman}
                          onValueChange={(v) => updateLeg(leg.uid, { feeOrInterestToman: v })}
                          className="field num"
                          unit="toman"
                        />
                      </label>
                    </div>

                    {(legDown > 0 || leg.creditMode === "cash_wallet_loan") && (
                      <div className="liq-section">
                        <span className="label">
                          {leg.creditMode === "cash_wallet_loan"
                            ? "حساب بانکی / کیف پول دریافت وام اعتباری"
                            : `حساب بانکی پرداخت پیش‌پرداخت (${toman(legDown)})`}
                        </span>
                        <BankAccountTiles
                          accounts={liquidity.bankAccounts}
                          selectedId={leg.accountId}
                          onSelect={(id) => updateLeg(leg.uid, { accountId: id })}
                        />
                      </div>
                    )}

                    <div className="liq-done-box">
                      <span>
                        بدهی اعتباری ثبت‌شده در ماژول بدهی‌ها: <b className="num" dir="rtl">{toman(financed)}</b>
                        {" "}در {leg.installmentCount || "۴"} قسط.
                        {leg.creditMode === "direct_merchant_credit"
                          ? " مبلغ اعتبار وارد حساب بانکی نمی‌شود و فقط پیش‌پرداخت نقدی کسر می‌گردد."
                          : " مبلغ وام به حساب انتخابی واریز (بدهی، نه درآمد) و از همان حساب بابت خرید پرداخت می‌شود."}
                      </span>
                    </div>
                  </div>
                )}

                {/* SAYAD CHEQUE BOOK */}
                {leg.sourceType === "sayad_cheque" && (
                  <div className="grid gap-3">
                    <div className="liq-section">
                      <span className="label">حساب بانکی دسته چک صیادی شما</span>
                      <BankAccountTiles
                        accounts={liquidity.bankAccounts}
                        selectedId={leg.accountId}
                        onSelect={(id) => updateLeg(leg.uid, { accountId: id })}
                      />
                    </div>

                    <div className="liq-grid-2">
                      <label className="block">
                        <span className="label">در وجه (فروشنده / گیرنده چک)</span>
                        <input
                          className="field"
                          value={leg.providerName}
                          onChange={(e) => updateLeg(leg.uid, { providerName: e.target.value })}
                          placeholder={merchantName || "مثلاً فروشگاه لوازم خانگی…"}
                        />
                      </label>
                      <label className="block">
                        <span className="label">پیش‌پرداخت نقدی از همین حساب (اختیاری)</span>
                        <AmountInput
                          value={leg.downPaymentToman}
                          onValueChange={(v) => {
                            const newDown = Math.max(0, Number(v) || 0);
                            const nextChequeTotal = Math.max(0, legAmt - newDown);
                            updateLeg(leg.uid, { downPaymentToman: v });
                            syncChequeRows(
                              leg.uid,
                              Number(leg.installmentCount) || leg.cheques.length || 1,
                              nextChequeTotal,
                              leg.firstDueDate || addJalaliMonths(purchaseDate, 1),
                            );
                          }}
                          className="field num"
                          unit="toman"
                        />
                      </label>
                    </div>

                    <div className="ccp-pair">
                      <ChequeCountPicker
                        value={Number(leg.installmentCount) || 1}
                        totalChequeToman={financed}
                        onChange={(nextCount) =>
                          syncChequeRows(
                            leg.uid,
                            nextCount,
                            financed,
                            leg.firstDueDate || addJalaliMonths(purchaseDate, 1),
                          )
                        }
                      />
                      <div className="block">
                        <span className="label">سررسید چک اول</span>
                        <JalaliDatePicker
                          value={leg.firstDueDate}
                          onChange={(v) => {
                            updateLeg(leg.uid, { firstDueDate: v });
                            syncChequeRows(leg.uid, Number(leg.installmentCount) || 1, financed, v);
                          }}
                        />
                      </div>
                    </div>

                    {/* Live Down-Payment vs. Cheques Visual Split */}
                    {legAmt > 0 && (
                      <div className="chq-split-summary">
                        <div className="flex items-center justify-between gap-2 text-[length:var(--fs-xs)]">
                          <span>پیش‌پرداخت نقدی: <b className="num" dir="rtl">{toman(legDown)}</b></span>
                          <span>مجموع {leg.cheques.length} چک صیادی: <b className="num" dir="rtl">{toman(financed)}</b></span>
                        </div>
                        <div className="chq-split-bar">
                          <span className="chq-split-cash" style={{ width: `${Math.min(100, Math.round((legDown / legAmt) * 100))}%` }} />
                          <span className="chq-split-cheque" style={{ width: `${Math.max(0, 100 - Math.min(100, Math.round((legDown / legAmt) * 100)))}%` }} />
                        </div>
                      </div>
                    )}

                    {/* Individual Sayad Cheque Cards with Issuing Bank Logo */}
                    <div className="grid gap-3">
                      <span className="label">جزئیات چک‌های صیادی (هر چک به‌صورت تعهد مستقل در «دفتر چک»، «اقساط» و «تعهدات آینده» ثبت می‌شود)</span>
                      {leg.cheques.map((ch, cIdx) => {
                        const selectedBank = liquidity.bankAccounts.find((a) => a.id === leg.accountId);
                        const bankLabel = selectedBank?.bankName || selectedBank?.walletName || selectedBank?.name || "بانک";
                        const bankTheme = getBankTheme(bankLabel);
                        return (
                        <div
                          key={cIdx}
                          className="chq-draft-card"
                          style={{
                            ["--bank-primary" as string]: bankTheme.primary,
                            ["--bank-deep" as string]: bankTheme.deep,
                          }}
                        >
                          <div className="chq-draft-banner">
                            <span className="flex items-center gap-2 min-w-0">
                              <span className="chq-draft-badge num">{cIdx + 1}</span>
                              {bankTheme.logoPath && (
                                <span className="chq-logo-plate">
                                  <BankLogo name={bankLabel} size={24} />
                                </span>
                              )}
                              <b className="truncate text-white">چک {cIdx + 1} · {bankLabel}</b>
                            </span>
                            <span className="num font-extrabold text-[length:var(--fs-sm)] text-white shrink-0" dir="rtl">
                              {toman(ch.amountToman || 0)}
                            </span>
                          </div>
                          <div className="liq-grid-2">
                            <AmountInput
                              value={ch.amountToman}
                              onValueChange={(v) => {
                                const next = [...leg.cheques];
                                next[cIdx] = { ...next[cIdx], amountToman: v };
                                updateLeg(leg.uid, { cheques: next });
                              }}
                              className="field num"
                              unit="toman"
                              aria-label={`مبلغ چک ${cIdx + 1}`}
                            />
                            <JalaliDatePicker
                              value={ch.dueDate}
                              onChange={(v) => {
                                const next = [...leg.cheques];
                                next[cIdx] = { ...next[cIdx], dueDate: v };
                                updateLeg(leg.uid, { cheques: next });
                              }}
                            />
                          </div>
                          <div className="liq-grid-2">
                            <input
                              className="field num"
                              value={ch.sayadId || ""}
                              onChange={(e) => {
                                const next = [...leg.cheques];
                                next[cIdx] = { ...next[cIdx], sayadId: e.target.value };
                                updateLeg(leg.uid, { cheques: next });
                              }}
                              placeholder="شناسه صیادی ۱۶ رقمی (اختیاری)"
                            />
                            <input
                              className="field"
                              value={ch.serial || ""}
                              onChange={(e) => {
                                const next = [...leg.cheques];
                                next[cIdx] = { ...next[cIdx], serial: e.target.value };
                                updateLeg(leg.uid, { cheques: next });
                              }}
                              placeholder="شماره سریال چک (اختیاری)"
                            />
                          </div>
                          <SayadStagePicker
                            value={(ch.sayadStage || "awaiting_sayad_registration") as SayadChequeStage}
                            onChange={(nextStage) => {
                              const next = [...leg.cheques];
                              next[cIdx] = { ...next[cIdx], sayadStage: nextStage };
                              updateLeg(leg.uid, { cheques: next });
                            }}
                          />
                        </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ASSET SALE */}
                {leg.sourceType === "asset_sale" && (
                  <div className="grid gap-3">
                    {onOpenAssetSaleFlow && (
                      <div className="liq-done-box flex flex-wrap items-center justify-between gap-2">
                        <span>هنوز استیبل‌کوین را نفروخته‌اید؟ می‌توانید از چرخه تأمین نقدینگی (تتر/یو اس دی کوین ← صرافی ← بانک) استفاده کنید.</span>
                        <button
                          type="button"
                          className="liq-mini-btn"
                          onClick={() => {
                            onClose();
                            onOpenAssetSaleFlow();
                          }}
                        >
                          باز کردن چرخه فروش دارایی
                        </button>
                      </div>
                    )}
                    <div className="liq-choice-row">
                      <button
                        type="button"
                        className="liq-choice-btn"
                        data-on={leg.applyCashNow || undefined}
                        onClick={() => updateLeg(leg.uid, { applyCashNow: true })}
                      >
                        وجه فروش به بانک واریز شده (پرداخت الان)
                      </button>
                      <button
                        type="button"
                        className="liq-choice-btn"
                        data-on={!leg.applyCashNow || undefined}
                        onClick={() => updateLeg(leg.uid, { applyCashNow: false })}
                      >
                        برنامه‌ریزی‌شده (هنوز به بانک نرسیده)
                      </button>
                    </div>
                    {leg.applyCashNow && (
                      <div className="liq-section">
                        <span className="label">حساب بانکی که وجه فروش دارایی به آن واریز شده</span>
                        <BankAccountTiles
                          accounts={liquidity.bankAccounts}
                          selectedId={leg.accountId}
                          onSelect={(id) => updateLeg(leg.uid, { accountId: id })}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* MANUAL OTHER */}
                {leg.sourceType === "manual_other" && (
                  <label className="block">
                    <span className="label">عنوان منبع مالی</span>
                    <input
                      className="field"
                      value={leg.providerName}
                      onChange={(e) => updateLeg(leg.uid, { providerName: e.target.value })}
                      placeholder="مثلاً کمک خانواده، بن خرید سازمانی…"
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Another Source (Hybrid / Multi-Source) — Kashi 2.0 Colourful Tiles */}
        <div className="pf-hybrid-card">
          <div className="pf-hybrid-head">
            <div className="flex items-center gap-2">
              <span className="pf-head-badge" style={{ ["--badge-tone" as string]: "#2d64b3" } as CSSProperties} aria-hidden="true">
                <Icon name="plus" size={15} strokeWidth={2.4} />
              </span>
              <div>
                <b className="block text-[length:var(--fs-xs)] text-[var(--text)]">خرید ترکیبی است؟ منبع دیگری اضافه کنید</b>
                <span className="block text-[11px] text-[var(--text-3)]">می‌توانید چند روش پرداخت را هم‌زمان ترکیب کنید</span>
              </div>
            </div>
            {totals.remaining > 0 ? (
              <span className="bgt-shortfall-pill num" data-tone="warn" dir="rtl">
                باقی‌مانده: {toman(totals.remaining)}
              </span>
            ) : (
              <span className="bgt-status-pill" data-tone="pos">
                تأمین کامل
              </span>
            )}
          </div>
          <div className="pf-hybrid-grid">
            {HYBRID_ADD_OPTIONS.map((opt) => (
              <button
                key={opt.type}
                type="button"
                className="pf-hybrid-tile"
                style={{ ["--tile-tone" as string]: opt.tone } as CSSProperties}
                onClick={() => addLeg(opt.type)}
              >
                <span className="pf-hybrid-icon" aria-hidden="true">
                  <Icon name={opt.icon} size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[length:var(--fs-xs)] text-[var(--text)] truncate">+ {opt.label}</b>
                  <small className="block text-[10.5px] text-[var(--text-3)] truncate">{opt.hint}</small>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Live Accounting Summary Box */}
        <div className="liq-route-box">
          <div className="liq-route-figure" style={{ borderTop: 0, paddingTop: 0 }}>
            <span>پرداخت نقدی فعلی (کسر از بانک):</span>
            <b className="num" dir="rtl">{toman(totals.cashNow)}</b>
          </div>
          <div className="liq-route-figure">
            <span>بدهی / اقساط / چک ایجادشده:</span>
            <b className="num" dir="rtl" style={{ color: totals.newDebt > 0 ? "var(--warning)" : "var(--text-2)" }}>
              {toman(totals.newDebt)}
            </b>
          </div>
          <div className="liq-route-figure">
            <span>مجموع منابع تعریف‌شده:</span>
            <b className="num" dir="rtl">{toman(totals.allocated)}</b>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary w-full"
          disabled={pending || totals.allocated <= 0}
          onClick={handleSubmit}
        >
          {pending ? "در حال ثبت یکپارچه…" : "ثبت خرید و اتصال به ماژول‌های مالی"}
        </button>
      </div>
    </Sheet>
  );
}
