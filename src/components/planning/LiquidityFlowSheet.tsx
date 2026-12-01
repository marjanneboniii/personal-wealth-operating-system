"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AccountMark } from "@/components/ui/AccountPicker";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Sheet from "@/components/ui/Sheet";
import {
  cancelFundingFlowAction,
  correctFlowStepAction,
  createFundingFlowAction,
  executeCryptoTransferStepAction,
  executeExpenseStepAction,
  executeFxStepAction,
  executeTransferStepAction,
} from "@/app/actions/liquidity";
import type {
  LiquidityAccountSummary,
  LiquidityFlowItem,
  LiquidityOverview,
} from "@/features/liquidity/service";
import { displayAccountName } from "@/lib/assetDisplay";
import { currencyLabel, formatMoney } from "@/lib/format";

export type LiquidityFlowSeed = {
  title: string;
  targetToman: string;
  budgetId?: string | null;
  budgetItemId?: string | null;
  budgetTag?: string | null;
};

type Props = {
  open: boolean;
  onClose: () => void;
  today: string;
  liquidity: LiquidityOverview;
  initialFlow?: LiquidityFlowItem | null;
  seed?: LiquidityFlowSeed | null;
};

const STABLE_FA_LABELS: Record<string, string> = {
  USDT: "تتر",
  USDC: "یو اس دی سی",
  DAI: "دای",
  USDG: "یو اس دی جی",
  USDE: "یو اس دی ای",
  USDS: "یو اس دی اس",
  FDUSD: "اف‌دی‌یواس‌دی",
  BUSD: "بی‌یواس‌دی",
  TUSD: "ترو یواس‌دی",
  PYUSD: "پی‌پال دلار",
  USD: "دلار",
  IRT: "تومان",
  IRR: "تومان",
};

function faAssetUnit(symbol: string | null | undefined): string {
  if (!symbol) return "تتر";
  const code = symbol.trim().toUpperCase();
  return STABLE_FA_LABELS[code] ?? currencyLabel(code);
}

const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");
const numFa = (v: number, maxFrac = 2) =>
  v.toLocaleString("fa-IR", { maximumFractionDigits: maxFrac });
const formatAssetAmount = (qty: number, symbol: string | null | undefined) =>
  `\u2067\u2066${numFa(qty, 2)}\u2069\u00A0${faAssetUnit(symbol)}\u2069`;

function toPickerAccount(a: LiquidityAccountSummary, tone: "crypto" | "exchange" | "bank") {
  return {
    id: a.id,
    name: displayAccountName(a.name),
    symbol: a.symbol,
    decimals: a.decimals ?? (tone === "crypto" ? 6 : 0),
    logoUrl: a.logoUrl ?? null,
    coingeckoId: a.coingeckoId ?? null,
    walletName: a.walletName ?? a.bankName ?? null,
    walletKind: a.walletKind ?? (tone === "bank" ? "bank" : tone === "exchange" ? "exchange" : "hot"),
  };
}

function accountPlaceLabel(a: LiquidityAccountSummary, tone: "crypto" | "exchange" | "bank"): string {
  const place = a.walletName || a.bankName;
  if (tone === "crypto") {
    const unit = faAssetUnit(a.symbol);
    return place ? `${unit} · ${place}` : unit;
  }
  if (tone === "exchange") {
    return place ? `تومان · ${place}` : "تومان صرافی";
  }
  return place ? `حساب بانکی · ${place}` : "حساب بانکی";
}

const STEP_LABELS = [
  { key: "fx", num: "۱", title: "فروش استیبل‌کوین", sub: "تبدیل به تومان" },
  { key: "transfer", num: "۲", title: "انتقال به بانک", sub: "برداشت از صرافی" },
  { key: "expense", num: "۳", title: "پرداخت هزینه", sub: "ثبت در بودجه" },
] as const;

function AccountTiles({
  accounts,
  selectedId,
  onSelect,
  tone,
  emptyText,
}: {
  accounts: LiquidityAccountSummary[];
  selectedId: string;
  onSelect: (id: string) => void;
  tone: "crypto" | "exchange" | "bank";
  emptyText: string;
}) {
  if (accounts.length === 0) {
    return <p className="liq-empty-hint">{emptyText}</p>;
  }
  return (
    <div className="liq-acct-grid" role="radiogroup">
      {accounts.map((a) => {
        const on = a.id === selectedId;
        const isStable = tone === "crypto";
        return (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={on}
            className="liq-acct-tile"
            data-on={on || undefined}
            data-kind={tone}
            onClick={() => onSelect(a.id)}
          >
            <AccountMark account={toPickerAccount(a, tone)} size={38} />
            <span className="liq-acct-info">
              <b className="liq-acct-name">{displayAccountName(a.name)}</b>
              <span className="liq-acct-place">{accountPlaceLabel(a, tone)}</span>
              <span className="liq-acct-bal num" dir="rtl">
                {isStable ? (
                  <>
                    <span>{formatAssetAmount(Number(a.quantity), a.symbol)}</span>
                    <span className="liq-acct-toman">≈ {toman(a.valueToman)}</span>
                  </>
                ) : (
                  toman(a.valueToman)
                )}
              </span>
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

export default function LiquidityFlowSheet({
  open,
  onClose,
  today,
  liquidity,
  initialFlow,
  seed,
}: Props) {
  const router = useRouter();
  const [flow, setFlow] = useState<LiquidityFlowItem | null>(initialFlow ?? null);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const defaultStable = liquidity.stablecoinAccounts[0]?.id ?? "";
  const defaultExchange = liquidity.exchangeTomanAccounts[0]?.id ?? "";
  const defaultBank = liquidity.bankAccounts[0]?.id ?? "";

  const targetNum = Math.max(0, Number(flow?.targetToman ?? seed?.targetToman ?? 0));
  const bankTotal = Math.max(0, Number(liquidity.totalBankToman || 0));
  const autoShortfall = Math.max(0, targetNum - bankTotal);

  // Step 0 (Plan) state
  const [planShortfall, setPlanShortfall] = useState(
    String(Math.round(autoShortfall > 0 ? autoShortfall : targetNum)),
  );
  const [sourceAccountId, setSourceAccountId] = useState(
    flow?.sourceAccountId ?? defaultStable ?? defaultExchange ?? defaultBank,
  );
  const [exchangeTomanAccountId, setExchangeTomanAccountId] = useState(
    flow?.exchangeTomanAccountId ?? defaultExchange,
  );
  const [destBankAccountId, setDestBankAccountId] = useState(
    flow?.destBankAccountId ?? defaultBank,
  );
  const [alreadyTransferred, setAlreadyTransferred] = useState(false);
  const [transferredQty, setTransferredQty] = useState("");

  // Step 1 (FX) state
  const [fxRate, setFxRate] = useState(
    flow?.exchangeRateToman || liquidity.rateIrtPerUsd || "100000",
  );
  const initialPlannedQty = useMemo(() => {
    if (flow?.plannedSellQty && Number(flow.plannedSellQty) > 0) return flow.plannedSellQty;
    const r = Number(fxRate || liquidity.rateIrtPerUsd || 0);
    const s = Number(flow?.bankShortfallToman ?? planShortfall ?? 0);
    return r > 0 && s > 0 ? (s / r).toFixed(2) : "";
  }, [flow, fxRate, liquidity.rateIrtPerUsd, planShortfall]);

  const [sellQty, setSellQty] = useState(initialPlannedQty);
  const [tradeFee, setTradeFee] = useState("0");
  const [fxDate, setFxDate] = useState(today);
  const [showSupplementaryFx, setShowSupplementaryFx] = useState(false);
  const [showCryptoTransfer, setShowCryptoTransfer] = useState(false);
  const [fromCryptoId, setFromCryptoId] = useState(flow?.sourceAccountId ?? defaultStable);
  const [toCryptoId, setToCryptoId] = useState("");
  const [cryptoTransferQty, setCryptoTransferQty] = useState(initialPlannedQty);
  const [cryptoTransferDate, setCryptoTransferDate] = useState(today);

  // Step 2 (Transfer) state
  const [transferAmount, setTransferAmount] = useState(
    flow?.netTomanFromFx || flow?.bankShortfallToman || planShortfall || "",
  );
  const [transferFee, setTransferFee] = useState("0");
  const [transferDate, setTransferDate] = useState(today);

  // Step 3 (Expense) state
  const [expenseAmount, setExpenseAmount] = useState(
    flow?.targetToman || seed?.targetToman || "",
  );
  const [payAccountId, setPayAccountId] = useState(
    flow?.destBankAccountId || defaultBank,
  );
  const [expenseDate, setExpenseDate] = useState(today);
  const [expenseNote, setExpenseNote] = useState(flow?.title || seed?.title || "");
  const [closeItemOnUnderspend, setCloseItemOnUnderspend] = useState(true);

  if (!open) return null;

  const currentStepIdx = !flow
    ? 0
    : flow.status === "planned"
      ? 0
      : flow.status === "converted"
        ? 1
        : flow.status === "transferred"
          ? 2
          : 3;

  // Live previews
  const fxQtyNum = Number(sellQty) || 0;
  const fxRateNum = Number(fxRate) || 0;
  const fxFeeNum = Number(tradeFee) || 0;
  const fxGrossToman = fxQtyNum * fxRateNum;
  const fxNetToman = Math.max(0, fxGrossToman - fxFeeNum);
  const flowShortfallNum = Number(flow?.bankShortfallToman ?? planShortfall) || 0;
  const fxDiffVsShortfall = fxNetToman - flowShortfallNum;

  const expenseNum = Number(expenseAmount) || 0;
  const expenseDiffVsTarget = expenseNum - targetNum;
  const selectedPayBank = liquidity.bankAccounts.find((a) => a.id === payAccountId);
  const selectedPayBankBal = Number(selectedPayBank?.valueToman ?? 0);
  const expenseExceedsBank = expenseNum > 0 && selectedPayBank && expenseNum > selectedPayBankBal;

  const selectedSourceStable = liquidity.stablecoinAccounts.find((a) => a.id === sourceAccountId);
  const selectedExchangeAcc =
    liquidity.exchangeTomanAccounts.find((a) => a.id === exchangeTomanAccountId) ??
    liquidity.bankAccounts.find((a) => a.id === exchangeTomanAccountId);
  const selectedDestBank = liquidity.bankAccounts.find((a) => a.id === destBankAccountId);

  const handleCreateFlow = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await createFundingFlowAction({
        title: seed?.title || "تأمین نقدینگی بودجه",
        targetToman: String(Math.round(targetNum)),
        bankShortfallToman: planShortfall || "0",
        budgetId: seed?.budgetId ?? null,
        budgetItemId: seed?.budgetItemId ?? null,
        budgetTag: seed?.budgetTag ?? null,
        sourceAccountId: sourceAccountId || null,
        exchangeTomanAccountId: exchangeTomanAccountId || null,
        destBankAccountId: destBankAccountId || null,
        exchangeRateToman: fxRate || null,
        alreadyTransferredToExchange: alreadyTransferred,
        plannedSellQty: alreadyTransferred && transferredQty ? transferredQty : null,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.flow) {
        setFlow(res.flow);
        if (res.flow.plannedSellQty) {
          setSellQty(res.flow.plannedSellQty);
          setCryptoTransferQty(res.flow.plannedSellQty);
        }
        setTransferAmount(res.flow.bankShortfallToman || res.flow.targetToman);
        setExpenseAmount(res.flow.targetToman);
        if (res.flow.destBankAccountId) setPayAccountId(res.flow.destBankAccountId);
        router.refresh();
      }
    });
  };

  const handleExecuteCryptoTransfer = () => {
    if (!flow || !fromCryptoId || !toCryptoId) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await executeCryptoTransferStepAction({
        flowId: flow.id,
        fromCryptoAccountId: fromCryptoId,
        toCryptoAccountId: toCryptoId,
        qty: cryptoTransferQty,
        entryDate: cryptoTransferDate,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.flow) {
        setFlow(res.flow);
        setShowCryptoTransfer(false);
        if (res.flow.sourceAccountId) setSourceAccountId(res.flow.sourceAccountId);
        if (res.flow.plannedSellQty) setSellQty(res.flow.plannedSellQty);
        router.refresh();
      }
    });
  };

  const handleExecuteFx = (isSupplementary = false) => {
    if (!flow) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await executeFxStepAction({
        flowId: flow.id,
        sourceAccountId: sourceAccountId || flow.sourceAccountId,
        exchangeTomanAccountId: exchangeTomanAccountId || flow.exchangeTomanAccountId,
        actualSellQty: sellQty,
        exchangeRateToman: fxRate,
        tradeFeeToman: tradeFee,
        entryDate: fxDate,
        isSupplementary,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.flow) {
        setFlow(res.flow);
        setShowSupplementaryFx(false);
        setTransferAmount(res.flow.netTomanFromFx || res.flow.bankShortfallToman);
        router.refresh();
      }
    });
  };

  const handleExecuteTransfer = () => {
    if (!flow) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await executeTransferStepAction({
        flowId: flow.id,
        exchangeTomanAccountId: exchangeTomanAccountId || flow.exchangeTomanAccountId,
        destBankAccountId: destBankAccountId || flow.destBankAccountId,
        actualTransferToman: transferAmount,
        transferFeeToman: transferFee,
        entryDate: transferDate,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.flow) {
        setFlow(res.flow);
        if (res.flow.destBankAccountId) setPayAccountId(res.flow.destBankAccountId);
        router.refresh();
      }
    });
  };

  const handleExecuteExpense = () => {
    if (!flow) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await executeExpenseStepAction({
        flowId: flow.id,
        payAccountId: payAccountId || flow.destBankAccountId,
        actualExpenseToman: expenseAmount,
        entryDate: expenseDate,
        description: expenseNote,
        closeItem: expenseDiffVsTarget < 0 ? closeItemOnUnderspend : true,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.flow) {
        setFlow(res.flow);
        router.refresh();
      }
    });
  };

  const handleCorrectStep = (step: "fx" | "transfer" | "expense") => {
    if (!flow) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await correctFlowStepAction(flow.id, step);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.flow) {
        setFlow(res.flow);
        router.refresh();
      }
    });
  };

  const handleCancelFlow = () => {
    if (!flow) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelFundingFlowAction(flow.id);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        router.refresh();
        onClose();
      }
    });
  };

  const title = flow?.title || seed?.title || "تأمین نقدینگی بودجه";

  return (
    <Sheet open={open} onClose={onClose} title={`تأمین نقدینگی — ${title}`} wide>
      <div className="liq-sheet">
        {/* Kashi 2.0 Dark Summary Panel */}
        <section className="liq-hero">
          <div className="liq-hero-grid">
            <div className="liq-hero-tile">
              <span>مبلغ هدف بودجه</span>
              <b className="num" dir="rtl">{toman(targetNum)}</b>
            </div>
            <div className="liq-hero-tile">
              <span>موجودی نقد بانکی</span>
              <b className="num" dir="rtl">{toman(bankTotal)}</b>
            </div>
            <div className="liq-hero-tile" data-tone={flowShortfallNum > 0 ? "warn" : "pos"}>
              <span>{flowShortfallNum > 0 ? "مبلغ نیازمند تأمین" : "پوشش بانکی"}</span>
              <b className="num" dir="rtl">
                {flowShortfallNum > 0 ? toman(flowShortfallNum) : "کافی است"}
              </b>
            </div>
          </div>

          {/* Non-truncating 3-Step Visual Stepper */}
          <ol className="liq-stepper" aria-label="مراحل چرخه تأمین نقدینگی">
            {STEP_LABELS.map((s, idx) => {
              const done = flow ? currentStepIdx > idx || flow.status === "paid" : false;
              const active =
                flow
                  ? currentStepIdx === idx && flow.status !== "paid" && flow.status !== "cancelled"
                  : idx === 0;
              return (
                <li
                  key={s.key}
                  className="liq-step"
                  data-state={done ? "done" : active ? "active" : "idle"}
                >
                  <span className="liq-step-dot">
                    {done ? <Icon name="check" size={13} strokeWidth={2.8} /> : s.num}
                  </span>
                  <span className="liq-step-text">
                    <b className="liq-step-title">{s.title}</b>
                    <small className="liq-step-sub">{s.sub}</small>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        {feedback && (
          <div className="liq-banner" data-tone={feedback.ok ? "pos" : "neg"}>
            <Icon name={feedback.ok ? "check" : "info"} size={15} />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* STEP 0: Plan & Account Selection with Kashi Account Tiles */}
        {!flow && (
          <div className="liq-card">
            <div className="liq-card-head">
              <h4 className="liq-card-title">تنظیم مسیر تأمین وجه</h4>
              <span className="liq-tag">تأیید مرحله‌به‌مرحله</span>
            </div>
            <p className="liq-hint">
              هیچ معامله یا برداشتی خودکار انجام نمی‌شود؛ هر مرحله را پس از انجام واقعی در صرافی یا بانک با مبلغ دقیق خودتان تأیید می‌کنید.
            </p>

            <label className="block">
              <span className="label">مبلغ موردنیاز برای تأمین (تومان)</span>
              <AmountInput
                value={planShortfall}
                onValueChange={setPlanShortfall}
                className="field num"
                unit="toman"
                aria-label="مبلغ موردنیاز برای تأمین"
              />
            </label>

            <div className="liq-section">
              <span className="label">۱. حساب مبدأ (استیبل‌کوین یا تومان صرافی)</span>
              {liquidity.stablecoinAccounts.length > 0 && (
                <AccountTiles
                  accounts={liquidity.stablecoinAccounts}
                  selectedId={sourceAccountId}
                  onSelect={setSourceAccountId}
                  tone="crypto"
                  emptyText=""
                />
              )}
              {liquidity.exchangeTomanAccounts.length > 0 && (
                <AccountTiles
                  accounts={liquidity.exchangeTomanAccounts}
                  selectedId={sourceAccountId}
                  onSelect={setSourceAccountId}
                  tone="exchange"
                  emptyText=""
                />
              )}
              {liquidity.stablecoinAccounts.length === 0 && liquidity.exchangeTomanAccounts.length === 0 && (
                <AccountTiles
                  accounts={liquidity.bankAccounts}
                  selectedId={sourceAccountId}
                  onSelect={setSourceAccountId}
                  tone="bank"
                  emptyText="هیچ حساب استیبل‌کوین یا بانکی ثبت نشده است."
                />
              )}
            </div>

            {selectedSourceStable && (
              <div className="liq-section">
                <span className="label">۲. حساب تومان صرافی (مقصد فروش {faAssetUnit(selectedSourceStable.symbol)})</span>
                <AccountTiles
                  accounts={
                    liquidity.exchangeTomanAccounts.length > 0
                      ? liquidity.exchangeTomanAccounts
                      : liquidity.bankAccounts
                  }
                  selectedId={exchangeTomanAccountId}
                  onSelect={setExchangeTomanAccountId}
                  tone={liquidity.exchangeTomanAccounts.length > 0 ? "exchange" : "bank"}
                  emptyText="حساب تومان صرافی یافت نشد."
                />
              </div>
            )}

            <div className="liq-section">
              <span className="label">
                {selectedSourceStable ? "۳. حساب بانکی مقصد (برای پرداخت هزینه)" : "۲. حساب بانکی مقصد"}
              </span>
              <AccountTiles
                accounts={liquidity.bankAccounts}
                selectedId={destBankAccountId}
                onSelect={setDestBankAccountId}
                tone="bank"
                emptyText="حساب بانکی یافت نشد."
              />
            </div>

            {selectedSourceStable && (
              <div className="liq-section">
                <span className="label">وضعیت فعلی استیبل‌کوین</span>
                <div className="liq-choice-row">
                  <button
                    type="button"
                    className="liq-choice-btn"
                    data-on={!alreadyTransferred || undefined}
                    onClick={() => setAlreadyTransferred(false)}
                  >
                    هنوز به صرافی منتقل نشده
                  </button>
                  <button
                    type="button"
                    className="liq-choice-btn"
                    data-on={alreadyTransferred || undefined}
                    onClick={() => {
                      setAlreadyTransferred(true);
                      if (!transferredQty && Number(fxRate) > 0 && Number(planShortfall) > 0) {
                        setTransferredQty((Number(planShortfall) / Number(fxRate)).toFixed(2));
                      }
                    }}
                  >
                    به صرافی منتقل شده (در انتظار فروش)
                  </button>
                </div>
                {alreadyTransferred && (
                  <label className="block mt-1">
                    <span className="label">
                      مقدار انتقال‌داده‌شده به صرافی ({faAssetUnit(selectedSourceStable.symbol)})
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="field num"
                      value={transferredQty}
                      onChange={(e) => setTransferredQty(e.target.value)}
                      placeholder="مثلاً ۲۰۰"
                    />
                  </label>
                )}
              </div>
            )}

            {/* Visual Route + Estimate Card */}
            {selectedSourceStable && Number(fxRate) > 0 && Number(planShortfall) > 0 && (
              <div className="liq-route-box">
                <div className="liq-route-chain">
                  <span className="liq-route-node">
                    <AccountMark account={toPickerAccount(selectedSourceStable, "crypto")} size={20} />
                    <span>{displayAccountName(selectedSourceStable.name)}</span>
                  </span>
                  <span aria-hidden="true">←</span>
                  <span className="liq-route-node">
                    {selectedExchangeAcc && (
                      <AccountMark
                        account={toPickerAccount(
                          selectedExchangeAcc,
                          liquidity.exchangeTomanAccounts.length > 0 ? "exchange" : "bank",
                        )}
                        size={20}
                      />
                    )}
                    <span>{selectedExchangeAcc ? displayAccountName(selectedExchangeAcc.name) : "تومان صرافی"}</span>
                  </span>
                  <span aria-hidden="true">←</span>
                  <span className="liq-route-node">
                    {selectedDestBank && <AccountMark account={toPickerAccount(selectedDestBank, "bank")} size={20} />}
                    <span>{selectedDestBank ? displayAccountName(selectedDestBank.name) : "حساب بانکی"}</span>
                  </span>
                </div>
                <div className="liq-route-figure">
                  <span>
                    {alreadyTransferred && Number(transferredQty) > 0
                      ? `مقدار آماده فروش در صرافی (نرخ ${toman(fxRate)})`
                      : `برآورد فروش با نرخ ${toman(fxRate)}`}
                  </span>
                  <b className="num" dir="rtl">
                    {formatAssetAmount(
                      alreadyTransferred && Number(transferredQty) > 0
                        ? Number(transferredQty)
                        : Number(planShortfall) / Number(fxRate),
                      selectedSourceStable.symbol,
                    )}
                  </b>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary w-full"
              disabled={pending || !sourceAccountId}
              onClick={handleCreateFlow}
            >
              {pending ? "در حال ایجاد…" : "شروع مسیر تأمین نقدینگی"}
            </button>
          </div>
        )}

        {/* STEP 1: FX Conversion (Stablecoin -> Exchange Toman) */}
        {flow && (flow.status === "planned" || showSupplementaryFx) && (
          <div className="liq-card">
            <div className="liq-card-head">
              <h4 className="liq-card-title">
                {showSupplementaryFx ? "فروش تکمیلی استیبل‌کوین" : "مرحله ۱: ثبت فروش واقعی استیبل‌کوین"}
              </h4>
              <span className="liq-tag" data-tone={flow.notes?.includes("در انتظار فروش") ? "pos" : undefined}>
                {flow.notes?.includes("در انتظار فروش")
                  ? "منتقل‌شده به صرافی · در انتظار فروش"
                  : "تبدیل دارایی (بدون ثبت درآمد)"}
              </span>
            </div>
            <p className="liq-hint">
              پس از فروش در صرافی، مقدار دقیق فروخته‌شده و نرخ واقعی معامله را وارد کنید. این تراکنش فقط تبدیل دارایی است و درآمد ثبت نمی‌شود.
            </p>

            {!showSupplementaryFx && liquidity.stablecoinAccounts.length > 1 && (
              <div className="liq-done-box">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>هنوز نفروخته‌اید و فقط استیبل‌کوین را به صرافی منتقل کرده‌اید؟</span>
                  <button
                    type="button"
                    className="liq-mini-btn"
                    onClick={() => {
                      const next = !showCryptoTransfer;
                      setShowCryptoTransfer(next);
                      if (next) {
                        const src = liquidity.stablecoinAccounts.find((a) => a.id === (flow.sourceAccountId || fromCryptoId)) ?? liquidity.stablecoinAccounts[0];
                        if (src) {
                          setFromCryptoId(src.id);
                          const sameCoinOther = liquidity.stablecoinAccounts.find(
                            (a) => a.id !== src.id && a.symbol === src.symbol,
                          );
                          if (sameCoinOther) setToCryptoId(sameCoinOther.id);
                        }
                      }
                    }}
                  >
                    {showCryptoTransfer ? "بستن فرم انتقال" : "ثبت انتقال به صرافی (بدون فروش)"}
                  </button>
                </div>

                {showCryptoTransfer && (
                  <div className="grid gap-3 pt-2 mt-2 border-t border-[var(--border)]">
                    <div className="liq-section">
                      <span className="label">از حساب استیبل‌کوین (مبدأ)</span>
                      <AccountTiles
                        accounts={liquidity.stablecoinAccounts}
                        selectedId={fromCryptoId}
                        onSelect={(id) => {
                          setFromCryptoId(id);
                          const picked = liquidity.stablecoinAccounts.find((a) => a.id === id);
                          const other = picked
                            ? liquidity.stablecoinAccounts.find((a) => a.id !== id && a.symbol === picked.symbol)
                            : undefined;
                          setToCryptoId(other?.id ?? "");
                        }}
                        tone="crypto"
                        emptyText=""
                      />
                    </div>
                    <div className="liq-section">
                      <span className="label">به حساب استیبل‌کوین در صرافی (مقصد هم‌ارز)</span>
                      <AccountTiles
                        accounts={liquidity.stablecoinAccounts.filter((a) => {
                          const src = liquidity.stablecoinAccounts.find((s) => s.id === fromCryptoId);
                          return a.id !== fromCryptoId && (!src || a.symbol === src.symbol);
                        })}
                        selectedId={toCryptoId}
                        onSelect={setToCryptoId}
                        tone="crypto"
                        emptyText="حساب هم‌ارز دیگری در صرافی یافت نشد."
                      />
                    </div>
                    <div className="liq-grid-2">
                      <label className="block">
                        <span className="label">مقدار انتقال ({faAssetUnit(liquidity.stablecoinAccounts.find((a) => a.id === fromCryptoId)?.symbol)})</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="field num"
                          value={cryptoTransferQty}
                          onChange={(e) => setCryptoTransferQty(e.target.value)}
                          placeholder="مثلاً ۲۰۰"
                        />
                      </label>
                      <div className="block">
                        <span className="label">تاریخ انتقال</span>
                        <JalaliDatePicker value={cryptoTransferDate} onChange={setCryptoTransferDate} />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary w-full"
                      disabled={pending || !fromCryptoId || !toCryptoId || Number(cryptoTransferQty) <= 0}
                      onClick={handleExecuteCryptoTransfer}
                    >
                      {pending ? "در حال ثبت انتقال…" : "ثبت انتقال به صرافی (در انتظار فروش)"}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="liq-grid-2">
              <label className="block">
                <span className="label">مقدار واقعی فروش ({faAssetUnit(flow.assetSymbol)})</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className="field num"
                  value={sellQty}
                  onChange={(e) => setSellQty(e.target.value)}
                  placeholder="مثلاً ۵۰۰"
                />
              </label>
              <label className="block">
                <span className="label">نرخ واقعی تبدیل (تومان)</span>
                <AmountInput
                  value={fxRate}
                  onValueChange={setFxRate}
                  className="field num"
                  unit="toman"
                  aria-label="نرخ واقعی تبدیل"
                />
              </label>
            </div>

            <div className="liq-grid-2">
              <label className="block">
                <span className="label">کارمزد معامله (اختیاری)</span>
                <AmountInput
                  value={tradeFee}
                  onValueChange={setTradeFee}
                  className="field num"
                  unit="toman"
                  aria-label="کارمزد معامله"
                />
              </label>
              <div className="block">
                <span className="label">تاریخ معامله</span>
                <JalaliDatePicker value={fxDate} onChange={setFxDate} />
              </div>
            </div>

            {fxNetToman > 0 && (
              <div className="liq-variance" data-tone={fxDiffVsShortfall >= 0 ? "pos" : "warn"}>
                <div className="liq-variance-row">
                  <span>خالص واریزی به تومان صرافی:</span>
                  <b className="num" dir="rtl">{toman(fxNetToman)}</b>
                </div>
                {!showSupplementaryFx && flowShortfallNum > 0 && (
                  <p className="liq-variance-note">
                    {fxDiffVsShortfall > 1000
                      ? `مازاد تأمین‌شده: ${toman(fxDiffVsShortfall)} بیشتر از کسری است و به‌عنوان نقدینگی آزاد در صرافی/بانک می‌ماند (درآمد نیست).`
                      : fxDiffVsShortfall < -1000
                        ? `کسری باقی‌مانده: ${toman(-fxDiffVsShortfall)} کمتر از مبلغ هدف است؛ پس از ثبت می‌توانید فروش تکمیلی بزنید یا با همین مبلغ ادامه دهید.`
                        : "دقیقاً مطابق مبلغ موردنیاز تأمین شد."}
                  </p>
                )}
              </div>
            )}

            <div className="flex gap-2">
              {showSupplementaryFx && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowSupplementaryFx(false)}
                >
                  انصراف
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary flex-1"
                disabled={pending || fxQtyNum <= 0 || fxRateNum <= 0}
                onClick={() => handleExecuteFx(showSupplementaryFx)}
              >
                {pending ? "در حال ثبت سند…" : "تأیید و ثبت فروش در دفتر کل"}
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Transfer Exchange Toman -> Bank */}
        {flow && flow.status === "converted" && !showSupplementaryFx && (
          <div className="liq-card">
            <div className="liq-card-head">
              <h4 className="liq-card-title">مرحله ۲: انتقال تومان از صرافی به حساب بانکی</h4>
              <span className="liq-tag">انتقال داخلی (بدون درآمد/هزینه)</span>
            </div>

            {flow.netTomanFromFx && (
              <div className="liq-done-box">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    فروش ثبت‌شده: <b className="num" dir="rtl">{formatAssetAmount(Number(flow.actualSellQty || 0), flow.assetSymbol)}</b> ← <b className="num" dir="rtl">{toman(flow.netTomanFromFx)}</b>
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="liq-mini-btn"
                      onClick={() => setShowSupplementaryFx(true)}
                    >
                      + فروش تکمیلی
                    </button>
                    <button
                      type="button"
                      className="liq-mini-btn"
                      disabled={pending}
                      onClick={() => handleCorrectStep("fx")}
                    >
                      اصلاح فروش
                    </button>
                  </div>
                </div>
                {flow.fxSurplusOrShortfallToman && Number(flow.fxSurplusOrShortfallToman) > 1000 && (
                  <p className="liq-done-meta pos">
                    مازاد تأمین‌شده: {toman(flow.fxSurplusOrShortfallToman)} (به‌عنوان نقدینگی آزاد باقی می‌ماند)
                  </p>
                )}
                {flow.fxSurplusOrShortfallToman && Number(flow.fxSurplusOrShortfallToman) < -1000 && (
                  <p className="liq-done-meta warn">
                    کسری باقی‌مانده نسبت به برآورد: {toman(-Number(flow.fxSurplusOrShortfallToman))}
                  </p>
                )}
              </div>
            )}

            <label className="block">
              <span className="label">مبلغ برداشت به حساب بانکی (تومان)</span>
              <AmountInput
                value={transferAmount}
                onValueChange={setTransferAmount}
                className="field num"
                unit="toman"
                aria-label="مبلغ برداشت به بانک"
              />
            </label>

            <div className="liq-grid-2">
              <label className="block">
                <span className="label">کارمزد برداشت بانکی (اختیاری)</span>
                <AmountInput
                  value={transferFee}
                  onValueChange={setTransferFee}
                  className="field num"
                  unit="toman"
                  aria-label="کارمزد برداشت بانکی"
                />
              </label>
              <div className="block">
                <span className="label">تاریخ انتقال</span>
                <JalaliDatePicker value={transferDate} onChange={setTransferDate} />
              </div>
            </div>

            <div className="liq-section">
              <span className="label">حساب بانکی مقصد</span>
              <AccountTiles
                accounts={liquidity.bankAccounts}
                selectedId={destBankAccountId}
                onSelect={setDestBankAccountId}
                tone="bank"
                emptyText="حساب بانکی یافت نشد."
              />
            </div>

            <button
              type="button"
              className="btn btn-primary w-full"
              disabled={pending || Number(transferAmount) <= 0 || !destBankAccountId}
              onClick={handleExecuteTransfer}
            >
              {pending ? "در حال ثبت انتقال…" : "تأیید و ثبت انتقال به بانک"}
            </button>
          </div>
        )}

        {/* STEP 3: Pay Final Budget Expense */}
        {flow && flow.status === "transferred" && !showSupplementaryFx && (
          <div className="liq-card">
            <div className="liq-card-head">
              <h4 className="liq-card-title">مرحله ۳: پرداخت نهایی هزینه بودجه</h4>
              <span className="liq-tag" data-tone="pos">ثبت قطعی هزینه</span>
            </div>

            {flow.transferEntryId && (
              <div className="liq-done-box">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    وجه منتقل‌شده به بانک: <b className="num">{toman(flow.actualTransferToman || 0)}</b>
                  </span>
                  <button
                    type="button"
                    className="liq-mini-btn"
                    disabled={pending}
                    onClick={() => handleCorrectStep("transfer")}
                  >
                    اصلاح انتقال
                  </button>
                </div>
              </div>
            )}

            <label className="block">
              <span className="label">مبلغ واقعی پرداخت‌شده (تومان)</span>
              <AmountInput
                value={expenseAmount}
                onValueChange={setExpenseAmount}
                className="field num"
                unit="toman"
                aria-label="مبلغ واقعی پرداخت‌شده"
              />
            </label>

            <div className="liq-section">
              <span className="label">حساب بانکی پرداخت</span>
              <AccountTiles
                accounts={liquidity.bankAccounts}
                selectedId={payAccountId}
                onSelect={setPayAccountId}
                tone="bank"
                emptyText="حساب بانکی یافت نشد."
              />
            </div>

            <div className="liq-grid-2">
              <label className="block">
                <span className="label">شرح هزینه</span>
                <input
                  className="field"
                  value={expenseNote}
                  onChange={(e) => setExpenseNote(e.target.value)}
                  placeholder="مثلاً خرید جاروبرقی"
                />
              </label>
              <div className="block">
                <span className="label">تاریخ پرداخت</span>
                <JalaliDatePicker value={expenseDate} onChange={setExpenseDate} />
              </div>
            </div>

            {/* Underspend / Overspend Live Feedback */}
            {expenseNum > 0 && expenseDiffVsTarget < -1000 && (
              <div className="liq-variance" data-tone="pos">
                <div className="liq-variance-row">
                  <span>صرفه‌جویی نسبت به بودجه:</span>
                  <b className="num" dir="rtl">{toman(-expenseDiffVsTarget)}</b>
                </div>
                <p className="liq-variance-note">
                  مبلغ واقعی ثبت می‌شود و مابه‌التفاوت به‌عنوان موجودی آزاد در حساب بانکی باقی می‌ماند (درآمد ثبت نمی‌شود).
                </p>
                <div className="liq-choice-row">
                  <button
                    type="button"
                    className="liq-choice-btn"
                    data-on={closeItemOnUnderspend || undefined}
                    onClick={() => setCloseItemOnUnderspend(true)}
                  >
                    تکمیل و بستن قلم
                  </button>
                  <button
                    type="button"
                    className="liq-choice-btn"
                    data-on={!closeItemOnUnderspend || undefined}
                    onClick={() => setCloseItemOnUnderspend(false)}
                  >
                    پرداخت جزئی (باز بماند)
                  </button>
                </div>
              </div>
            )}

            {expenseNum > 0 && expenseDiffVsTarget > 1000 && (
              <div className="liq-variance" data-tone="neg">
                <div className="liq-variance-row">
                  <span>اضافه‌پرداخت نسبت به سقف بودجه:</span>
                  <b className="num" dir="rtl">{toman(expenseDiffVsTarget)}</b>
                </div>
                <p className="liq-variance-note">
                  مبلغ واقعی کامل در دفتر کل ثبت می‌شود و انحراف بودجه به‌صورت شفاف نمایش داده خواهد شد.
                  {expenseExceedsBank
                    ? ` موجودی حساب انتخاب‌شده (${toman(selectedPayBankBal)}) کافی نیست؛ می‌توانید حساب بانکی دیگری انتخاب کنید یا فروش تکمیلی بزنید.`
                    : ""}
                </p>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary w-full"
              disabled={pending || expenseNum <= 0 || !payAccountId}
              onClick={handleExecuteExpense}
            >
              {pending ? "در حال ثبت هزینه…" : "تأیید و ثبت هزینه نهایی در دفتر کل"}
            </button>
          </div>
        )}

        {/* COMPLETED STATE */}
        {flow && flow.status === "paid" && (
          <div className="liq-card liq-paid-card">
            <div className="liq-card-head">
              <h4 className="liq-card-title">چرخه تأمین و پرداخت تکمیل شد</h4>
              <span className="badge badge-pos">پرداخت‌شده</span>
            </div>
            <dl className="liq-receipt">
              {flow.actualSellQty && (
                <div>
                  <dt>فروش استیبل‌کوین</dt>
                  <dd className="num" dir="rtl">
                    {formatAssetAmount(Number(flow.actualSellQty), flow.assetSymbol)} ({toman(flow.netTomanFromFx || 0)})
                  </dd>
                </div>
              )}
              {flow.actualTransferToman && (
                <div>
                  <dt>انتقال به بانک</dt>
                  <dd className="num">{toman(flow.actualTransferToman)}</dd>
                </div>
              )}
              <div>
                <dt>هزینه واقعی ثبت‌شده</dt>
                <dd className="num">{toman(flow.actualExpenseToman || 0)}</dd>
              </div>
              {flow.expenseVarianceToman && Number(flow.expenseVarianceToman) !== 0 && (
                <div>
                  <dt>
                    {Number(flow.expenseVarianceToman) < 0
                      ? "صرفه‌جویی نسبت به بودجه"
                      : "اضافه‌پرداخت نسبت به بودجه"}
                  </dt>
                  <dd
                    className="num"
                    style={{
                      color:
                        Number(flow.expenseVarianceToman) < 0 ? "var(--positive)" : "var(--negative)",
                    }}
                  >
                    {toman(Math.abs(Number(flow.expenseVarianceToman)))}
                  </dd>
                </div>
              )}
            </dl>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-ghost flex-1"
                disabled={pending}
                onClick={() => handleCorrectStep("expense")}
              >
                اصلاح هزینه (برگشت سند)
              </button>
              <button type="button" className="btn btn-primary flex-1" onClick={onClose}>
                بستن
              </button>
            </div>
          </div>
        )}

        {/* Footer Cancel */}
        {flow && flow.status !== "paid" && flow.status !== "cancelled" && (
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn-ghost text-[length:var(--fs-xs)]"
              style={{ color: "var(--negative)" }}
              disabled={pending}
              onClick={handleCancelFlow}
            >
              لغو این مسیر تأمین وجه
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
