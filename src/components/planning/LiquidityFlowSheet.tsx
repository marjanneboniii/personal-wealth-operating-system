"use client";

import { useMemo, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AccountMark } from "@/components/ui/AccountPicker";
import AmountInput from "@/components/ui/AmountInput";
import Icon, { type IconName } from "@/components/ui/Icon";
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
import { isIranianExchange, walletKeyOf } from "@/features/setup/holdingWallets";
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
  USDC: "یو اس دی کوین",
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

function isDomesticExchangeAccount(
  a: LiquidityAccountSummary,
  domesticExchangeKeys: Set<string>,
): boolean {
  if (isIranianExchange(a.walletName)) return true;
  const kind = (a.walletKind ?? "").toLowerCase();
  if (kind !== "exchange") return false;
  const key = walletKeyOf(a.walletName);
  return Boolean(key && domesticExchangeKeys.has(key));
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

  // Separate domestic Iranian exchanges from external self-custody wallets / foreign venues
  const domesticExchangeKeys = useMemo(() => {
    const set = new Set<string>();
    for (const acc of liquidity.exchangeTomanAccounts) {
      if ((acc.walletKind ?? "").toLowerCase() === "exchange" || isIranianExchange(acc.walletName)) {
        const key = walletKeyOf(acc.walletName);
        if (key) set.add(key);
      }
    }
    return set;
  }, [liquidity.exchangeTomanAccounts]);

  const domesticExchangeStablesAll = useMemo(
    () => liquidity.stablecoinAccounts.filter((a) => isDomesticExchangeAccount(a, domesticExchangeKeys)),
    [liquidity.stablecoinAccounts, domesticExchangeKeys],
  );

  const domesticExchangeStablesWithBalance = useMemo(
    () => domesticExchangeStablesAll.filter((a) => Number(a.quantity) > 0),
    [domesticExchangeStablesAll],
  );

  const domesticExchangeTomansAll = useMemo(
    () => liquidity.exchangeTomanAccounts.filter((a) => isDomesticExchangeAccount(a, domesticExchangeKeys)),
    [liquidity.exchangeTomanAccounts, domesticExchangeKeys],
  );

  const domesticExchangeTomansWithBalance = useMemo(
    () => domesticExchangeTomansAll.filter((a) => Number(a.valueToman) > 0),
    [domesticExchangeTomansAll],
  );

  const externalWalletStablesWithBalance = useMemo(
    () =>
      liquidity.stablecoinAccounts.filter(
        (a) => !isDomesticExchangeAccount(a, domesticExchangeKeys) && Number(a.quantity) > 0,
      ),
    [liquidity.stablecoinAccounts, domesticExchangeKeys],
  );

  const defaultDomesticSource =
    domesticExchangeStablesWithBalance[0]?.id ??
    domesticExchangeTomansWithBalance[0]?.id ??
    domesticExchangeStablesAll[0]?.id ??
    domesticExchangeTomansAll[0]?.id ??
    "";
  const defaultWalletSource = externalWalletStablesWithBalance[0]?.id ?? "";
  const defaultExchangeToman = domesticExchangeTomansAll[0]?.id ?? liquidity.exchangeTomanAccounts[0]?.id ?? "";
  const defaultBank = liquidity.bankAccounts[0]?.id ?? "";

  const targetNum = Math.max(0, Number(flow?.targetToman ?? seed?.targetToman ?? 0));
  const bankTotal = Math.max(0, Number(liquidity.totalBankToman || 0));
  const autoShortfall = Math.max(0, targetNum - bankTotal);

  // Step 0 (Plan) state — default is «به صرافی منتقل شده (در انتظار فروش)» so only domestic exchanges are shown
  const [planShortfall, setPlanShortfall] = useState(
    String(Math.round(autoShortfall > 0 ? autoShortfall : targetNum)),
  );
  const [alreadyTransferred, setAlreadyTransferred] = useState(true);
  const [sourceAccountId, setSourceAccountId] = useState(
    flow?.sourceAccountId ?? defaultDomesticSource,
  );
  // Used when user explicitly picks «هنوز به صرافی منتقل نشده» (Wallet -> Domestic Exchange Stablecoin)
  const [walletSourceId, setWalletSourceId] = useState(defaultWalletSource);
  const [exchangeDestStableId, setExchangeDestStableId] = useState(() => {
    const firstWallet = externalWalletStablesWithBalance[0];
    if (firstWallet) {
      const sameCoin = domesticExchangeStablesAll.find((a) => a.symbol === firstWallet.symbol);
      if (sameCoin) return sameCoin.id;
    }
    return domesticExchangeStablesAll[0]?.id ?? "";
  });
  const [exchangeTomanAccountId, setExchangeTomanAccountId] = useState(
    flow?.exchangeTomanAccountId ?? defaultExchangeToman,
  );
  const [destBankAccountId, setDestBankAccountId] = useState(
    flow?.destBankAccountId ?? defaultBank,
  );
  const [transferredQty, setTransferredQty] = useState("");

  // Step 1 (FX) state
  const [fxRate, setFxRate] = useState(
    flow?.exchangeRateToman || liquidity.rateIrtPerUsd || "100000",
  );
  const flowPlannedSellQty = flow?.plannedSellQty ?? null;
  const flowBankShortfallToman = flow?.bankShortfallToman ?? null;

  const initialPlannedQty = useMemo(() => {
    if (flowPlannedSellQty && Number(flowPlannedSellQty) > 0) return flowPlannedSellQty;
    const r = Number(fxRate || liquidity.rateIrtPerUsd || 0);
    const s = Number(flowBankShortfallToman ?? planShortfall ?? 0);
    return r > 0 && s > 0 ? (s / r).toFixed(2) : "";
  }, [flowPlannedSellQty, flowBankShortfallToman, fxRate, liquidity.rateIrtPerUsd, planShortfall]);

  const [sellQty, setSellQty] = useState(initialPlannedQty);
  const [tradeFee, setTradeFee] = useState("0");
  const [fxDate, setFxDate] = useState(today);
  const [showSupplementaryFx, setShowSupplementaryFx] = useState(false);
  const [showCryptoTransfer, setShowCryptoTransfer] = useState(false);
  const [fromCryptoId, setFromCryptoId] = useState(
    defaultWalletSource || flow?.sourceAccountId || domesticExchangeStablesAll[0]?.id || "",
  );
  const [toCryptoId, setToCryptoId] = useState(domesticExchangeStablesAll[0]?.id ?? "");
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
  const fxFeeExceedsGross = fxGrossToman > 0 && fxFeeNum >= fxGrossToman;
  const flowShortfallNum = Number(flow?.bankShortfallToman ?? planShortfall) || 0;
  const fxDiffVsShortfall = fxNetToman - flowShortfallNum;

  const transferGrossNum = Number(transferAmount) || 0;
  const transferFeeNum = Number(transferFee) || 0;
  const transferNetToBank = Math.max(0, transferGrossNum - transferFeeNum);
  const transferFeeExceedsGross = transferGrossNum > 0 && transferFeeNum >= transferGrossNum;

  const expenseNum = Number(expenseAmount) || 0;
  const expenseDiffVsTarget = expenseNum - targetNum;
  const selectedPayBank = liquidity.bankAccounts.find((a) => a.id === payAccountId);
  const selectedPayBankBal = Number(selectedPayBank?.valueToman ?? 0);
  const expenseExceedsBank = expenseNum > 0 && selectedPayBank && expenseNum > selectedPayBankBal;

  // Selected accounts depending on mode
  const selectedDomesticStable = domesticExchangeStablesAll.find((a) => a.id === sourceAccountId);
  const selectedWalletStable = externalWalletStablesWithBalance.find((a) => a.id === walletSourceId);
  const matchingDomesticStablesForWallet = selectedWalletStable
    ? domesticExchangeStablesAll.filter((a) => a.symbol === selectedWalletStable.symbol)
    : domesticExchangeStablesAll;
  const selectedExchangeDestStable =
    matchingDomesticStablesForWallet.find((a) => a.id === exchangeDestStableId) ??
    domesticExchangeStablesAll.find((a) => a.id === exchangeDestStableId);

  const selectedExchangeAcc =
    domesticExchangeTomansAll.find((a) => a.id === exchangeTomanAccountId) ??
    liquidity.exchangeTomanAccounts.find((a) => a.id === exchangeTomanAccountId) ??
    liquidity.bankAccounts.find((a) => a.id === exchangeTomanAccountId);
  const selectedExchangeTomanBal = Number(selectedExchangeAcc?.valueToman ?? 0);
  const transferExceedsExchange =
    transferGrossNum > 0 && Boolean(selectedExchangeAcc) && transferGrossNum > selectedExchangeTomanBal;
  const selectedDestBank = liquidity.bankAccounts.find((a) => a.id === destBankAccountId);

  const syncExchangeTomanForWallet = (exchangeWalletName: string | null | undefined) => {
    const key = walletKeyOf(exchangeWalletName);
    if (!key) return;
    const match = domesticExchangeTomansAll.find((t) => walletKeyOf(t.walletName) === key);
    if (match) setExchangeTomanAccountId(match.id);
  };

  const handleSelectDomesticSource = (id: string) => {
    setSourceAccountId(id);
    const chosen = domesticExchangeStablesAll.find((a) => a.id === id);
    if (chosen) {
      syncExchangeTomanForWallet(chosen.walletName);
    }
  };

  const handleSelectWalletSource = (id: string) => {
    setWalletSourceId(id);
    const chosen = externalWalletStablesWithBalance.find((a) => a.id === id);
    if (chosen) {
      const sameCoin = domesticExchangeStablesAll.find((a) => a.symbol === chosen.symbol);
      if (sameCoin) {
        setExchangeDestStableId(sameCoin.id);
        syncExchangeTomanForWallet(sameCoin.walletName);
      } else {
        setExchangeDestStableId("");
      }
    }
  };

  const handleSelectExchangeDestStable = (id: string) => {
    setExchangeDestStableId(id);
    const chosen = domesticExchangeStablesAll.find((a) => a.id === id);
    if (chosen) {
      syncExchangeTomanForWallet(chosen.walletName);
    }
  };

  const estimatedQtyToMove =
    Number(fxRate) > 0 && Number(planShortfall) > 0
      ? (Number(planShortfall) / Number(fxRate)).toFixed(2)
      : "";

  const handleGoToRealTransfer = () => {
    if (!selectedWalletStable) return;
    const qty = (transferredQty && Number(transferredQty) > 0 ? transferredQty : estimatedQtyToMove) || "";
    const params = new URLSearchParams({
      type: "transfer",
      accountId: selectedWalletStable.id,
    });
    if (selectedExchangeDestStable) {
      params.set("toAccountId", selectedExchangeDestStable.id);
    }
    if (qty) {
      params.set("quantity", qty);
    }
    const targetTitle = seed?.title || "تأمین نقدینگی بودجه";
    params.set(
      "title",
      `انتقال ${faAssetUnit(selectedWalletStable.symbol)} به صرافی برای «${targetTitle}»`,
    );
    onClose();
    router.push(`/new?${params.toString()}`);
  };

  const handleCreateFlow = () => {
    setFeedback(null);
    startTransition(async () => {
      const activeSourceId = alreadyTransferred
        ? sourceAccountId
        : selectedExchangeDestStable?.id || walletSourceId || sourceAccountId;
      const res = await createFundingFlowAction({
        title: seed?.title || "تأمین نقدینگی بودجه",
        targetToman: String(Math.round(targetNum)),
        bankShortfallToman: planShortfall || "0",
        budgetId: seed?.budgetId ?? null,
        budgetItemId: seed?.budgetItemId ?? null,
        budgetTag: seed?.budgetTag ?? null,
        sourceAccountId: activeSourceId || null,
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
  const hasDomesticReadySources =
    domesticExchangeStablesWithBalance.length > 0 || domesticExchangeTomansWithBalance.length > 0;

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
          <div className="liq-card liq-card-colorful" style={{ ["--liq-tone" as string]: "#0f8a7c" } as CSSProperties}>
            <div className="liq-card-head">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="pf-head-badge" style={{ ["--badge-tone" as string]: "#0f8a7c" } as CSSProperties}>
                  <Icon name={"swap" satisfies IconName} size={17} />
                </span>
                <h4 className="liq-card-title">تنظیم مسیر تأمین وجه</h4>
              </div>
              <span className="liq-tag" data-tone="teal">تأیید مرحله‌به‌مرحله</span>
            </div>
            <p className="liq-hint">
              هیچ معامله یا برداشتی خودکار انجام نمی‌شود؛ فروش استیبل‌کوین فقط در صرافی‌های داخلی انجام می‌شود و هر مرحله با مبلغ دقیق خودتان تأیید می‌شود.
            </p>

            <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#0f8a7c" } as CSSProperties}>
              <span className="liq-field-label-row">
                <span className="liq-field-icon">
                  <Icon name={"wallet" satisfies IconName} size={14} />
                </span>
                <span className="liq-field-label">مبلغ موردنیاز برای تأمین (تومان)</span>
              </span>
              <AmountInput
                value={planShortfall}
                onValueChange={setPlanShortfall}
                className="field num"
                unit="toman"
                aria-label="مبلغ موردنیاز برای تأمین"
              />
            </label>

            {/* Stablecoin transfer status switch (controls Domestic Exchange vs Wallet -> Exchange flow) */}
            <div className="liq-section-tile" style={{ ["--sec-tone" as string]: "#0f889e" } as CSSProperties}>
              <div className="liq-field-label-row">
                <span className="liq-field-icon">
                  <Icon name={"coins" satisfies IconName} size={14} />
                </span>
                <span className="liq-field-label">وضعیت فعلی استیبل‌کوین</span>
              </div>
              <div className="liq-choice-row">
                <button
                  type="button"
                  className="liq-choice-btn"
                  data-on={alreadyTransferred || undefined}
                  onClick={() => {
                    setAlreadyTransferred(true);
                    if (!sourceAccountId && defaultDomesticSource) {
                      setSourceAccountId(defaultDomesticSource);
                    }
                  }}
                >
                  به صرافی منتقل شده (در انتظار فروش)
                </button>
                <button
                  type="button"
                  className="liq-choice-btn"
                  data-on={!alreadyTransferred || undefined}
                  onClick={() => {
                    setAlreadyTransferred(false);
                    if (!walletSourceId && defaultWalletSource) {
                      handleSelectWalletSource(defaultWalletSource);
                    }
                  }}
                >
                  هنوز به صرافی منتقل نشده
                </button>
              </div>
            </div>

            {alreadyTransferred ? (
              /* ── MODE A: Ready on Domestic Iranian Exchange (default) ── */
              <>
                <div className="liq-section-tile" style={{ ["--sec-tone" as string]: "#0f889e" } as CSSProperties}>
                  <div className="liq-field-label-row">
                    <span className="liq-field-icon">
                      <Icon name={"crypto" satisfies IconName} size={14} />
                    </span>
                    <span className="liq-field-label">۱. حساب مبدأ در صرافی داخلی (استیبل‌کوین یا تومان دارای موجودی)</span>
                  </div>
                  {domesticExchangeStablesWithBalance.length > 0 && (
                    <AccountTiles
                      accounts={domesticExchangeStablesWithBalance}
                      selectedId={sourceAccountId}
                      onSelect={handleSelectDomesticSource}
                      tone="crypto"
                      emptyText=""
                    />
                  )}
                  {domesticExchangeTomansWithBalance.length > 0 && (
                    <AccountTiles
                      accounts={domesticExchangeTomansWithBalance}
                      selectedId={sourceAccountId}
                      onSelect={handleSelectDomesticSource}
                      tone="exchange"
                      emptyText=""
                    />
                  )}
                  {!hasDomesticReadySources && (
                    <p className="liq-empty-hint">
                      در حال حاضر موجودی استیبل‌کوین یا تومانی در صرافی‌های داخلی ندارید. اگر استیبل‌کوین شما در کیف پول (مثلاً ربی والت) است، گزینه «هنوز به صرافی منتقل نشده» را انتخاب کنید.
                    </p>
                  )}
                </div>

                {selectedDomesticStable && (
                  <>
                    <div className="liq-section-tile" style={{ ["--sec-tone" as string]: "#2d64b3" } as CSSProperties}>
                      <div className="liq-field-label-row">
                        <span className="liq-field-icon">
                          <Icon name={"accounts" satisfies IconName} size={14} />
                        </span>
                        <span className="liq-field-label">
                          ۲. حساب تومان صرافی (مقصد فروش {faAssetUnit(selectedDomesticStable.symbol)})
                        </span>
                      </div>
                      <AccountTiles
                        accounts={
                          domesticExchangeTomansAll.length > 0
                            ? domesticExchangeTomansAll
                            : liquidity.bankAccounts
                        }
                        selectedId={exchangeTomanAccountId}
                        onSelect={setExchangeTomanAccountId}
                        tone={domesticExchangeTomansAll.length > 0 ? "exchange" : "bank"}
                        emptyText="حساب تومان صرافی یافت نشد."
                      />
                    </div>

                    <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#b87a1a" } as CSSProperties}>
                      <span className="liq-field-label-row">
                        <span className="liq-field-icon">
                          <Icon name={"coins" satisfies IconName} size={14} />
                        </span>
                        <span className="liq-field-label">
                          مقدار آماده فروش در صرافی ({faAssetUnit(selectedDomesticStable.symbol)}) — اختیاری
                        </span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        className="field num"
                        value={transferredQty}
                        onChange={(e) => setTransferredQty(e.target.value)}
                        placeholder={estimatedQtyToMove ? `مثلاً ${estimatedQtyToMove}` : "مثلاً ۲۰۰"}
                      />
                    </label>
                  </>
                )}

                <div className="liq-section-tile" style={{ ["--sec-tone" as string]: "#0f8a7c" } as CSSProperties}>
                  <div className="liq-field-label-row">
                    <span className="liq-field-icon">
                      <Icon name={"card" satisfies IconName} size={14} />
                    </span>
                    <span className="liq-field-label">
                      {selectedDomesticStable ? "۳. حساب بانکی مقصد (برای پرداخت هزینه)" : "۲. حساب بانکی مقصد"}
                    </span>
                  </div>
                  <AccountTiles
                    accounts={liquidity.bankAccounts}
                    selectedId={destBankAccountId}
                    onSelect={setDestBankAccountId}
                    tone="bank"
                    emptyText="حساب بانکی یافت نشد."
                  />
                </div>

                {/* 3-Node Visual Route: Domestic Exchange Stable -> Exchange Toman -> Bank */}
                {selectedDomesticStable && Number(fxRate) > 0 && Number(planShortfall) > 0 && (
                  <div className="liq-route-box">
                    <div className="liq-route-chain">
                      <span className="liq-route-node">
                        <AccountMark account={toPickerAccount(selectedDomesticStable, "crypto")} size={20} />
                        <span>{displayAccountName(selectedDomesticStable.name)}</span>
                      </span>
                      <span aria-hidden="true">←</span>
                      <span className="liq-route-node">
                        {selectedExchangeAcc && (
                          <AccountMark
                            account={toPickerAccount(
                              selectedExchangeAcc,
                              domesticExchangeTomansAll.length > 0 ? "exchange" : "bank",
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
                        {Number(transferredQty) > 0
                          ? `مقدار آماده فروش در صرافی (نرخ ${toman(fxRate)})`
                          : `برآورد فروش با نرخ ${toman(fxRate)}`}
                      </span>
                      <b className="num" dir="rtl">
                        {formatAssetAmount(
                          Number(transferredQty) > 0
                            ? Number(transferredQty)
                            : Number(planShortfall) / Number(fxRate),
                          selectedDomesticStable.symbol,
                        )}
                      </b>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-primary w-full"
                  disabled={pending || !sourceAccountId || !hasDomesticReadySources}
                  onClick={handleCreateFlow}
                >
                  {pending ? "در حال ایجاد…" : "شروع مسیر تأمین نقدینگی"}
                </button>
              </>
            ) : (
              /* ── MODE B: Not Yet Transferred to Domestic Exchange (Wallet -> Exchange -> Toman -> Bank) ── */
              <>
                <div className="liq-section">
                  <span className="label">۱. کیف پول مبدأ (استیبل‌کوین خارج از صرافی داخلی)</span>
                  <AccountTiles
                    accounts={externalWalletStablesWithBalance}
                    selectedId={walletSourceId}
                    onSelect={handleSelectWalletSource}
                    tone="crypto"
                    emptyText="هیچ کیف پول استیبل‌کوینی با موجودی مثبت (خارج از صرافی داخلی) یافت نشد."
                  />
                </div>

                {selectedWalletStable && (
                  <>
                    <div className="liq-section">
                      <span className="label">
                        ۲. حساب {faAssetUnit(selectedWalletStable.symbol)} مقصد در صرافی داخلی
                      </span>
                      <AccountTiles
                        accounts={matchingDomesticStablesForWallet}
                        selectedId={selectedExchangeDestStable?.id ?? ""}
                        onSelect={handleSelectExchangeDestStable}
                        tone="crypto"
                        emptyText={`حساب «${faAssetUnit(selectedWalletStable.symbol)}» در صرافی‌های داخلی ثبت نشده است؛ در صفحه ثبت تراکنش می‌توانید مستقیم مقصد صرافی را بسازید.`}
                      />
                    </div>

                    <div className="liq-section">
                      <span className="label">۳. حساب تومان صرافی (پس از فروش در صرافی)</span>
                      <AccountTiles
                        accounts={
                          domesticExchangeTomansAll.length > 0
                            ? domesticExchangeTomansAll
                            : liquidity.bankAccounts
                        }
                        selectedId={exchangeTomanAccountId}
                        onSelect={setExchangeTomanAccountId}
                        tone={domesticExchangeTomansAll.length > 0 ? "exchange" : "bank"}
                        emptyText="حساب تومان صرافی یافت نشد."
                      />
                    </div>

                    <div className="liq-section">
                      <span className="label">۴. حساب بانکی مقصد (برای پرداخت هزینه)</span>
                      <AccountTiles
                        accounts={liquidity.bankAccounts}
                        selectedId={destBankAccountId}
                        onSelect={setDestBankAccountId}
                        tone="bank"
                        emptyText="حساب بانکی یافت نشد."
                      />
                    </div>

                    {/* Full 4-Node Visual Route: Wallet -> Domestic Exchange Stable -> Exchange Toman -> Bank */}
                    <div className="liq-route-box">
                      <div className="liq-route-chain">
                        <span className="liq-route-node">
                          <AccountMark account={toPickerAccount(selectedWalletStable, "crypto")} size={20} />
                          <span>{displayAccountName(selectedWalletStable.name)}</span>
                        </span>
                        <span aria-hidden="true">←</span>
                        <span className="liq-route-node">
                          {selectedExchangeDestStable && (
                            <AccountMark account={toPickerAccount(selectedExchangeDestStable, "crypto")} size={20} />
                          )}
                          <span>
                            {selectedExchangeDestStable
                              ? displayAccountName(selectedExchangeDestStable.name)
                              : `${faAssetUnit(selectedWalletStable.symbol)} صرافی داخلی`}
                          </span>
                        </span>
                        <span aria-hidden="true">←</span>
                        <span className="liq-route-node">
                          {selectedExchangeAcc && (
                            <AccountMark
                              account={toPickerAccount(
                                selectedExchangeAcc,
                                domesticExchangeTomansAll.length > 0 ? "exchange" : "bank",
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
                      {Number(fxRate) > 0 && Number(planShortfall) > 0 && (
                        <div className="liq-route-figure">
                          <span>برآورد انتقال به صرافی (نرخ {toman(fxRate)})</span>
                          <b className="num" dir="rtl">
                            {formatAssetAmount(
                              Number(planShortfall) / Number(fxRate),
                              selectedWalletStable.symbol,
                            )}
                          </b>
                        </div>
                      )}
                    </div>

                    <div className="grid gap-2">
                      <button
                        type="button"
                        className="btn btn-primary w-full"
                        onClick={handleGoToRealTransfer}
                      >
                        رفتن به ثبت تراکنش و انتقال واقعی به صرافی
                      </button>
                      <p className="liq-hint text-center">
                        پس از ثبت انتقال واقعی در «ثبت تراکنش»، موجودی در صرافی داخلی شما می‌نشیند و می‌توانید فروش و برداشت بانکی را ادامه دهید.
                      </p>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* STEP 1: FX Conversion (Stablecoin -> Exchange Toman) */}
        {flow && (flow.status === "planned" || showSupplementaryFx) && (
          <div className="liq-card liq-card-colorful" style={{ ["--liq-tone" as string]: "#0f889e" } as CSSProperties}>
            <div className="liq-card-head">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="pf-head-badge" style={{ ["--badge-tone" as string]: "#0f889e" } as CSSProperties}>
                  <Icon name={"coins" satisfies IconName} size={17} />
                </span>
                <h4 className="liq-card-title">
                  {showSupplementaryFx ? "فروش تکمیلی استیبل‌کوین" : "مرحله ۱: ثبت فروش واقعی استیبل‌کوین"}
                </h4>
              </div>
              <span className="liq-tag" data-tone={flow.notes?.includes("در انتظار فروش") ? "pos" : "info"}>
                {flow.notes?.includes("در انتظار فروش")
                  ? "منتقل‌شده به صرافی · در انتظار فروش"
                  : "تبدیل دارایی (بدون ثبت درآمد)"}
              </span>
            </div>
            <p className="liq-hint">
              پس از فروش در صرافی، مقدار دقیق فروخته‌شده و نرخ واقعی معامله را وارد کنید. این تراکنش فقط تبدیل دارایی است و درآمد ثبت نمی‌شود.
            </p>

            {!showSupplementaryFx && externalWalletStablesWithBalance.length > 0 && domesticExchangeStablesAll.length > 0 && (
              <div className="liq-done-box liq-done-box-colorful" style={{ ["--done-tone" as string]: "#0f889e" } as CSSProperties}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>هنوز نفروخته‌اید و می‌خواهید استیبل‌کوین را از کیف پول به صرافی منتقل کنید؟</span>
                  <button
                    type="button"
                    className="liq-mini-btn"
                    onClick={() => {
                      const next = !showCryptoTransfer;
                      setShowCryptoTransfer(next);
                      if (next) {
                        const src = externalWalletStablesWithBalance[0];
                        if (src) {
                          setFromCryptoId(src.id);
                          const sameCoinExchange = domesticExchangeStablesAll.find(
                            (a) => a.symbol === src.symbol,
                          );
                          setToCryptoId(sameCoinExchange?.id ?? "");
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
                      <span className="label">از کیف پول استیبل‌کوین (مبدأ)</span>
                      <AccountTiles
                        accounts={externalWalletStablesWithBalance}
                        selectedId={fromCryptoId}
                        onSelect={(id) => {
                          setFromCryptoId(id);
                          const picked = externalWalletStablesWithBalance.find((a) => a.id === id);
                          const match = picked
                            ? domesticExchangeStablesAll.find((a) => a.symbol === picked.symbol)
                            : undefined;
                          setToCryptoId(match?.id ?? "");
                        }}
                        tone="crypto"
                        emptyText=""
                      />
                    </div>
                    <div className="liq-section">
                      <span className="label">به حساب استیبل‌کوین در صرافی داخلی (مقصد هم‌ارز)</span>
                      <AccountTiles
                        accounts={domesticExchangeStablesAll.filter((a) => {
                          const src = externalWalletStablesWithBalance.find((s) => s.id === fromCryptoId);
                          return !src || a.symbol === src.symbol;
                        })}
                        selectedId={toCryptoId}
                        onSelect={setToCryptoId}
                        tone="crypto"
                        emptyText="حساب هم‌ارز در صرافی داخلی یافت نشد."
                      />
                    </div>
                    <div className="liq-grid-2">
                      <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#0f889e" } as CSSProperties}>
                        <span className="liq-field-label-row">
                          <span className="liq-field-icon">
                            <Icon name={"coins" satisfies IconName} size={14} />
                          </span>
                          <span className="liq-field-label">
                            مقدار انتقال ({faAssetUnit(externalWalletStablesWithBalance.find((a) => a.id === fromCryptoId)?.symbol)})
                          </span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="field num"
                          value={cryptoTransferQty}
                          onChange={(e) => setCryptoTransferQty(e.target.value)}
                          placeholder="مثلاً ۲۰۰"
                        />
                      </label>
                      <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#b87a1a" } as CSSProperties}>
                        <div className="liq-field-label-row">
                          <span className="liq-field-icon">
                            <Icon name={"calendar" satisfies IconName} size={14} />
                          </span>
                          <span className="liq-field-label">تاریخ انتقال</span>
                        </div>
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
              <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#0f889e" } as CSSProperties}>
                <span className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"coins" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">مقدار واقعی فروش ({faAssetUnit(flow.assetSymbol)})</span>
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  className="field num"
                  value={sellQty}
                  onChange={(e) => setSellQty(e.target.value)}
                  placeholder="مثلاً ۵۰۰"
                />
              </label>
              <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#2d64b3" } as CSSProperties}>
                <span className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"swap" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">نرخ واقعی تبدیل (تومان)</span>
                </span>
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
              <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#c94a59" } as CSSProperties}>
                <span className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"receipt" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">کارمزد معامله (اختیاری)</span>
                </span>
                <AmountInput
                  value={tradeFee}
                  onValueChange={setTradeFee}
                  className="field num"
                  unit="toman"
                  aria-label="کارمزد معامله"
                />
              </label>
              <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#b87a1a" } as CSSProperties}>
                <div className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"calendar" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">تاریخ معامله</span>
                </div>
                <JalaliDatePicker value={fxDate} onChange={setFxDate} />
              </div>
            </div>

            {fxGrossToman > 0 && (
              <div
                className="liq-math-card"
                data-tone={fxFeeExceedsGross ? "neg" : fxDiffVsShortfall >= 0 ? "pos" : "warn"}
              >
                <div className="liq-math-row">
                  <span>ناخالص فروش ({formatAssetAmount(fxQtyNum, flow.assetSymbol)} × {toman(fxRateNum)})</span>
                  <b className="num" dir="rtl">{toman(fxGrossToman)}</b>
                </div>
                {fxFeeNum > 0 && (
                  <div className="liq-math-row" data-sub="neg">
                    <span>کسر کارمزد معامله صرافی</span>
                    <b className="num" dir="rtl">{toman(fxFeeNum)}</b>
                  </div>
                )}
                <div className="liq-math-row liq-math-total">
                  <span>خالص واریزی به تومان صرافی</span>
                  <b className="num" dir="rtl">{toman(fxNetToman)}</b>
                </div>
                {fxFeeExceedsGross ? (
                  <p className="liq-variance-note" style={{ color: "var(--negative)" }}>
                    کارمزد معامله باید کمتر از مبلغ ناخالص فروش باشد.
                  </p>
                ) : !showSupplementaryFx && flowShortfallNum > 0 ? (
                  <p className="liq-variance-note">
                    {fxDiffVsShortfall > 1000
                      ? `مازاد تأمین‌شده: ${toman(fxDiffVsShortfall)} بیشتر از کسری است و به‌عنوان نقدینگی آزاد در صرافی/بانک می‌ماند (درآمد نیست).`
                      : fxDiffVsShortfall < -1000
                        ? `کسری باقی‌مانده: ${toman(-fxDiffVsShortfall)} کمتر از مبلغ هدف است؛ پس از ثبت می‌توانید فروش تکمیلی بزنید یا با همین مبلغ ادامه دهید.`
                        : "دقیقاً مطابق مبلغ موردنیاز تأمین شد."}
                  </p>
                ) : null}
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
                disabled={pending || fxQtyNum <= 0 || fxRateNum <= 0 || fxFeeExceedsGross}
                onClick={() => handleExecuteFx(showSupplementaryFx)}
              >
                {pending ? "در حال ثبت سند…" : "تأیید و ثبت فروش در دفتر کل"}
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Transfer Exchange Toman -> Bank */}
        {flow && flow.status === "converted" && !showSupplementaryFx && (
          <div className="liq-card liq-card-colorful" style={{ ["--liq-tone" as string]: "#2d64b3" } as CSSProperties}>
            <div className="liq-card-head">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="pf-head-badge" style={{ ["--badge-tone" as string]: "#2d64b3" } as CSSProperties}>
                  <Icon name={"arrow-down" satisfies IconName} size={17} />
                </span>
                <h4 className="liq-card-title">مرحله ۲: انتقال تومان از صرافی به حساب بانکی</h4>
              </div>
              <span className="liq-tag" data-tone="blue">انتقال داخلی (کارمزد از برداشت کسر می‌شود)</span>
            </div>

            {flow.netTomanFromFx && (
              <div className="liq-done-box liq-done-box-colorful" style={{ ["--done-tone" as string]: "#0f889e" } as CSSProperties}>
                <div className="liq-done-head">
                  <span className="liq-done-title">خلاصه مرحله ۱ (فروش ثبت‌شده)</span>
                  <div className="liq-done-actions">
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
                <div className="liq-step-recap-grid">
                  <div className="liq-recap-wide">
                    <span>فروش استیبل‌کوین</span>
                    <div className="liq-recap-split">
                      <b className="num" dir="rtl">
                        {formatAssetAmount(Number(flow.actualSellQty || 0), flow.assetSymbol)}
                      </b>
                      {flow.exchangeRateToman && (
                        <small className="liq-recap-rate num" dir="rtl">
                          نرخ فروش: {toman(flow.exchangeRateToman)}
                        </small>
                      )}
                    </div>
                  </div>
                  {Number(flow.tradeFeeToman || 0) > 0 && (
                    <div>
                      <span>کارمزد فروش (کسر‌شده)</span>
                      <b className="num" dir="rtl" style={{ color: "var(--negative)" }}>
                        {toman(flow.tradeFeeToman || 0)}
                      </b>
                    </div>
                  )}
                  <div>
                    <span>خالص در تومان صرافی</span>
                    <b className="num" dir="rtl" style={{ color: "var(--positive)" }}>
                      {toman(flow.netTomanFromFx)}
                    </b>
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

            <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#2d64b3" } as CSSProperties}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"wallet" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">مبلغ کل برداشت از تومان صرافی (تومان)</span>
                </div>
                <div className="liq-quick-pills">
                  {selectedExchangeTomanBal > 0 && (
                    <button
                      type="button"
                      className="liq-mini-btn"
                      onClick={() => setTransferAmount(String(Math.round(selectedExchangeTomanBal)))}
                    >
                      کل موجودی صرافی ({toman(selectedExchangeTomanBal)})
                    </button>
                  )}
                  {flow.netTomanFromFx && Number(flow.netTomanFromFx) > 0 && Math.round(Number(flow.netTomanFromFx)) !== Math.round(selectedExchangeTomanBal) && (
                    <button
                      type="button"
                      className="liq-mini-btn"
                      onClick={() => setTransferAmount(String(Math.round(Number(flow.netTomanFromFx))))}
                    >
                      خالص فروش ({toman(flow.netTomanFromFx)})
                    </button>
                  )}
                </div>
              </div>
              <AmountInput
                value={transferAmount}
                onValueChange={setTransferAmount}
                className="field num"
                unit="toman"
                aria-label="مبلغ کل برداشت از تومان صرافی"
              />
            </div>

            <div className="liq-grid-2">
              <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#c94a59" } as CSSProperties}>
                <span className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"receipt" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">کارمزد انتقال به بانک (کسر از برداشت — اختیاری)</span>
                </span>
                <AmountInput
                  value={transferFee}
                  onValueChange={setTransferFee}
                  className="field num"
                  unit="toman"
                  aria-label="کارمزد انتقال به بانک"
                />
              </label>
              <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#b87a1a" } as CSSProperties}>
                <div className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"calendar" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">تاریخ انتقال</span>
                </div>
                <JalaliDatePicker value={transferDate} onChange={setTransferDate} />
              </div>
            </div>

            {transferGrossNum > 0 && (
              <div
                className="liq-math-card"
                data-tone={transferFeeExceedsGross || transferExceedsExchange ? "neg" : "pos"}
              >
                <div className="liq-math-row">
                  <span>برداشت از {selectedExchangeAcc ? displayAccountName(selectedExchangeAcc.name) : "تومان صرافی"}</span>
                  <b className="num" dir="rtl">{toman(transferGrossNum)}</b>
                </div>
                {transferFeeNum > 0 && (
                  <div className="liq-math-row" data-sub="neg">
                    <span>کسر کارمزد انتقال بانکی</span>
                    <b className="num" dir="rtl">{toman(transferFeeNum)}</b>
                  </div>
                )}
                <div className="liq-math-row liq-math-total">
                  <span>خالص واریزی نهایی به حساب بانکی</span>
                  <b className="num" dir="rtl">{toman(transferNetToBank)}</b>
                </div>
                {transferFeeExceedsGross && (
                  <p className="liq-variance-note" style={{ color: "var(--negative)" }}>
                    کارمزد انتقال باید کمتر از مبلغ برداشت از صرافی باشد.
                  </p>
                )}
                {!transferFeeExceedsGross && transferExceedsExchange && (
                  <p className="liq-variance-note" style={{ color: "var(--negative)" }}>
                    مبلغ برداشت ({toman(transferGrossNum)}) بیشتر از موجودی فعلی حساب تومان صرافی ({toman(selectedExchangeTomanBal)}) است.
                  </p>
                )}
              </div>
            )}

            <div className="liq-section-tile" style={{ ["--sec-tone" as string]: "#0f8a7c" } as CSSProperties}>
              <div className="liq-field-label-row">
                <span className="liq-field-icon">
                  <Icon name={"card" satisfies IconName} size={14} />
                </span>
                <span className="liq-field-label">حساب بانکی مقصد</span>
              </div>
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
              disabled={
                pending ||
                transferGrossNum <= 0 ||
                transferFeeExceedsGross ||
                transferExceedsExchange ||
                !destBankAccountId
              }
              onClick={handleExecuteTransfer}
            >
              {pending ? "در حال ثبت انتقال…" : "تأیید و ثبت انتقال به بانک"}
            </button>
          </div>
        )}

        {/* STEP 3: Pay Final Budget Expense */}
        {flow && flow.status === "transferred" && !showSupplementaryFx && (
          <div className="liq-card liq-card-colorful" style={{ ["--liq-tone" as string]: "#12a594" } as CSSProperties}>
            <div className="liq-card-head">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="pf-head-badge" style={{ ["--badge-tone" as string]: "#12a594" } as CSSProperties}>
                  <Icon name={"bag" satisfies IconName} size={17} />
                </span>
                <h4 className="liq-card-title">مرحله ۳: پرداخت نهایی و ثبت قیمت واقعی خرید</h4>
              </div>
              <span className="liq-tag" data-tone="pos">ثبت قطعی هزینه</span>
            </div>

            {flow.transferEntryId && (
              <div className="liq-done-box liq-done-box-colorful" style={{ ["--done-tone" as string]: "#2d64b3" } as CSSProperties}>
                <div className="liq-done-head">
                  <span className="liq-done-title">خلاصه مرحله ۲ (واریز به بانک)</span>
                  <button
                    type="button"
                    className="liq-mini-btn"
                    disabled={pending}
                    onClick={() => handleCorrectStep("transfer")}
                  >
                    اصلاح انتقال
                  </button>
                </div>
                <div className="liq-step-recap-grid">
                  {Number(flow.transferFeeToman || 0) > 0 && (
                    <>
                      <div>
                        <span>برداشت از صرافی</span>
                        <b className="num" dir="rtl">
                          {toman(Number(flow.actualTransferToman || 0) + Number(flow.transferFeeToman || 0))}
                        </b>
                      </div>
                      <div>
                        <span>کارمزد انتقال (کسر‌شده)</span>
                        <b className="num" dir="rtl" style={{ color: "var(--negative)" }}>
                          {toman(flow.transferFeeToman || 0)}
                        </b>
                      </div>
                    </>
                  )}
                  <div className={Number(flow.transferFeeToman || 0) > 0 ? "liq-recap-wide" : undefined}>
                    <span>خالص واریزی به بانک</span>
                    <b className="num" dir="rtl" style={{ color: "var(--positive)" }}>
                      {toman(flow.actualTransferToman || 0)}
                    </b>
                  </div>
                </div>
              </div>
            )}

            <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#12a594" } as CSSProperties}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"bag" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">قیمت واقعی خرید کالا / هزینه (تومان)</span>
                </div>
                <div className="liq-quick-pills">
                  {targetNum > 0 && (
                    <button
                      type="button"
                      className="liq-mini-btn"
                      onClick={() => setExpenseAmount(String(Math.round(targetNum)))}
                    >
                      سقف بودجه ({toman(targetNum)})
                    </button>
                  )}
                  {flow.actualTransferToman && Number(flow.actualTransferToman) > 0 && Math.round(Number(flow.actualTransferToman)) !== Math.round(targetNum) && (
                    <button
                      type="button"
                      className="liq-mini-btn"
                      onClick={() => setExpenseAmount(String(Math.round(Number(flow.actualTransferToman))))}
                    >
                      خالص واریزی بانک ({toman(flow.actualTransferToman)})
                    </button>
                  )}
                </div>
              </div>
              <AmountInput
                value={expenseAmount}
                onValueChange={setExpenseAmount}
                className="field num"
                unit="toman"
                aria-label="قیمت واقعی خرید کالا"
              />
              <p className="liq-hint">
                قیمت واقعی خرید می‌تواند کمتر، برابر یا بیشتر از بودجه پیش‌بینی‌شده باشد؛ مابه‌التفاوت به‌طور شفاف در تاریخچه بودجه ثبت می‌شود.
              </p>
            </div>

            <div className="liq-section-tile" style={{ ["--sec-tone" as string]: "#0f8a7c" } as CSSProperties}>
              <div className="liq-field-label-row">
                <span className="liq-field-icon">
                  <Icon name={"card" satisfies IconName} size={14} />
                </span>
                <span className="liq-field-label">حساب بانکی پرداخت</span>
              </div>
              <AccountTiles
                accounts={liquidity.bankAccounts}
                selectedId={payAccountId}
                onSelect={setPayAccountId}
                tone="bank"
                emptyText="حساب بانکی یافت نشد."
              />
            </div>

            <div className="liq-grid-2">
              <label className="liq-field-tile" style={{ ["--field-tone" as string]: "#2d64b3" } as CSSProperties}>
                <span className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"note" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">شرح هزینه</span>
                </span>
                <input
                  className="field"
                  value={expenseNote}
                  onChange={(e) => setExpenseNote(e.target.value)}
                  placeholder="شرح خرید یا هزینه"
                />
              </label>
              <div className="liq-field-tile" style={{ ["--field-tone" as string]: "#b87a1a" } as CSSProperties}>
                <div className="liq-field-label-row">
                  <span className="liq-field-icon">
                    <Icon name={"calendar" satisfies IconName} size={14} />
                  </span>
                  <span className="liq-field-label">تاریخ پرداخت</span>
                </div>
                <JalaliDatePicker value={expenseDate} onChange={setExpenseDate} />
              </div>
            </div>

            {/* Budget vs Actual Live Comparison */}
            {expenseNum > 0 && (
              <div
                className="liq-math-card"
                data-tone={expenseDiffVsTarget > 1000 ? "neg" : "pos"}
              >
                <div className="liq-math-row">
                  <span>بودجه درنظر گرفته‌شده</span>
                  <b className="num" dir="rtl">{toman(targetNum)}</b>
                </div>
                <div className="liq-math-row">
                  <span>قیمت واقعی خرید</span>
                  <b className="num" dir="rtl">{toman(expenseNum)}</b>
                </div>
                <div className="liq-math-row liq-math-total">
                  <span>
                    {expenseDiffVsTarget < -1000
                      ? "صرفه‌جویی نسبت به بودجه"
                      : expenseDiffVsTarget > 1000
                        ? "اضافه‌پرداخت نسبت به بودجه"
                        : "تطابق با بودجه"}
                  </span>
                  <b
                    className="num"
                    dir="rtl"
                    style={{
                      color:
                        expenseDiffVsTarget > 1000
                          ? "var(--negative)"
                          : "var(--positive)",
                    }}
                  >
                    {Math.abs(expenseDiffVsTarget) <= 1000
                      ? "دقیقاً برابر با بودجه"
                      : toman(Math.abs(expenseDiffVsTarget))}
                  </b>
                </div>

                {expenseDiffVsTarget < -1000 && (
                  <>
                    <p className="liq-variance-note">
                      قیمت واقعی در دفتر کل ثبت می‌شود و مابه‌التفاوت به‌عنوان موجودی آزاد در حساب بانکی باقی می‌ماند (درآمد ثبت نمی‌شود).
                    </p>
                    <div className="liq-choice-row">
                      <button
                        type="button"
                        className="liq-choice-btn"
                        data-on={closeItemOnUnderspend || undefined}
                        onClick={() => setCloseItemOnUnderspend(true)}
                      >
                        تکمیل و بستن بودجه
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
                  </>
                )}

                {expenseDiffVsTarget > 1000 && (
                  <p className="liq-variance-note">
                    قیمت واقعی کامل در دفتر کل ثبت می‌شود و انحراف بودجه به‌صورت شفاف در تاریخچه بودجه نمایش داده خواهد شد.
                    {expenseExceedsBank
                      ? ` موجودی حساب انتخاب‌شده (${toman(selectedPayBankBal)}) کافی نیست؛ می‌توانید حساب بانکی دیگری انتخاب کنید یا فروش تکمیلی بزنید.`
                      : ""}
                  </p>
                )}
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
        {flow && flow.status === "paid" && (() => {
          const tradeFeeNum = Number(flow.tradeFeeToman || 0);
          const transferFeeDone = Number(flow.transferFeeToman || 0);
          const totalFees = tradeFeeNum + transferFeeDone;
          const grossTransferDone = Number(flow.actualTransferToman || 0) + transferFeeDone;
          const varianceNum = Number(flow.expenseVarianceToman || 0);
          return (
            <div className="liq-card liq-paid-card">
              <div className="liq-card-head">
                <h4 className="liq-card-title">چرخه تأمین و پرداخت تکمیل شد</h4>
                <span className="badge badge-pos">پرداخت‌شده</span>
              </div>
              <dl className="liq-receipt">
                <div>
                  <dt>بودجه درنظر گرفته‌شده</dt>
                  <dd className="num" dir="rtl">{toman(flow.targetToman)}</dd>
                </div>
                {flow.actualSellQty && (
                  <div>
                    <dt>مرحله ۱ · فروش استیبل‌کوین</dt>
                    <dd className="num" dir="rtl">
                      {formatAssetAmount(Number(flow.actualSellQty), flow.assetSymbol)}
                      {flow.exchangeRateToman ? ` × ${toman(flow.exchangeRateToman)}` : ""}
                    </dd>
                  </div>
                )}
                {tradeFeeNum > 0 && (
                  <div>
                    <dt>کارمزد فروش در صرافی (کسر‌شده)</dt>
                    <dd className="num" dir="rtl" style={{ color: "var(--negative)" }}>{toman(tradeFeeNum)}</dd>
                  </div>
                )}
                {flow.netTomanFromFx && (
                  <div>
                    <dt>خالص دریافتی در تومان صرافی</dt>
                    <dd className="num" dir="rtl">{toman(flow.netTomanFromFx)}</dd>
                  </div>
                )}
                {flow.actualTransferToman && transferFeeDone > 0 && (
                  <div>
                    <dt>مرحله ۲ · برداشت از صرافی</dt>
                    <dd className="num" dir="rtl">{toman(grossTransferDone)}</dd>
                  </div>
                )}
                {transferFeeDone > 0 && (
                  <div>
                    <dt>کارمزد انتقال به بانک (کسر‌شده)</dt>
                    <dd className="num" dir="rtl" style={{ color: "var(--negative)" }}>{toman(transferFeeDone)}</dd>
                  </div>
                )}
                {flow.actualTransferToman && (
                  <div>
                    <dt>خالص واریزی نهایی به حساب بانکی</dt>
                    <dd className="num" dir="rtl">{toman(flow.actualTransferToman)}</dd>
                  </div>
                )}
                {totalFees > 0 && (
                  <div>
                    <dt>مجموع کارمزدهای مسیر</dt>
                    <dd className="num" dir="rtl" style={{ color: "var(--negative)" }}>{toman(totalFees)}</dd>
                  </div>
                )}
                <div>
                  <dt>مرحله ۳ · قیمت واقعی خرید</dt>
                  <dd className="num" dir="rtl">{toman(flow.actualExpenseToman || 0)}</dd>
                </div>
                {varianceNum !== 0 && (
                  <div>
                    <dt>
                      {varianceNum < 0 ? "صرفه‌جویی نسبت به بودجه" : "اضافه‌پرداخت نسبت به بودجه"}
                    </dt>
                    <dd
                      className="num"
                      dir="rtl"
                      style={{ color: varianceNum < 0 ? "var(--positive)" : "var(--negative)" }}
                    >
                      {toman(Math.abs(varianceNum))}
                    </dd>
                  </div>
                )}
              </dl>

              {(flow.fxEntryId || flow.transferEntryId || flow.expenseEntryId) && (
                <div className="liq-receipt-links">
                  {flow.fxEntryId && (
                    <Link href={`/transactions/receipt?id=${flow.fxEntryId}`} className="liq-mini-btn">
                      رسید فروش
                    </Link>
                  )}
                  {flow.transferEntryId && (
                    <Link href={`/transactions/receipt?id=${flow.transferEntryId}`} className="liq-mini-btn">
                      رسید انتقال بانکی
                    </Link>
                  )}
                  {flow.expenseEntryId && (
                    <Link href={`/transactions/receipt?id=${flow.expenseEntryId}`} className="liq-mini-btn">
                      رسید خرید
                    </Link>
                  )}
                </div>
              )}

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
          );
        })()}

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
