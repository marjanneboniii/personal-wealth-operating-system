"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Sheet from "@/components/ui/Sheet";
import {
  cancelFundingFlowAction,
  correctFlowStepAction,
  createFundingFlowAction,
  executeExpenseStepAction,
  executeFxStepAction,
  executeTransferStepAction,
} from "@/app/actions/liquidity";
import type { LiquidityFlowItem, LiquidityOverview } from "@/features/liquidity/service";
import { formatMoney } from "@/lib/format";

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

const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");
const numFa = (v: number, maxFrac = 2) =>
  v.toLocaleString("fa-IR", { maximumFractionDigits: maxFrac });

const STEP_LABELS = [
  { key: "fx", num: "۱", title: "فروش استیبل‌کوین" },
  { key: "transfer", num: "۲", title: "انتقال به بانک" },
  { key: "expense", num: "۳", title: "پرداخت هزینه" },
] as const;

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
    ? -1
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
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.flow) {
        setFlow(res.flow);
        if (res.flow.plannedSellQty) setSellQty(res.flow.plannedSellQty);
        setTransferAmount(res.flow.bankShortfallToman || res.flow.targetToman);
        setExpenseAmount(res.flow.targetToman);
        if (res.flow.destBankAccountId) setPayAccountId(res.flow.destBankAccountId);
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
    <Sheet open={open} onClose={onClose} title={`تأمین نقدینگی — ${title}`}>
      <div className="liq-sheet">
        {/* Summary strip */}
        <div className="liq-summary-grid">
          <div className="liq-summary-tile">
            <span>مبلغ هدف بودجه</span>
            <b className="num" dir="rtl">{toman(targetNum)}</b>
          </div>
          <div className="liq-summary-tile">
            <span>موجودی نقد بانکی</span>
            <b className="num" dir="rtl">{toman(bankTotal)}</b>
          </div>
          <div className="liq-summary-tile" data-tone={flowShortfallNum > 0 ? "warn" : "pos"}>
            <span>{flowShortfallNum > 0 ? "مبلغ نیازمند تأمین" : "پوشش بانکی"}</span>
            <b className="num" dir="rtl">
              {flowShortfallNum > 0 ? toman(flowShortfallNum) : "کافی است"}
            </b>
          </div>
        </div>

        {/* 3-Step Indicator */}
        <ol className="liq-stepper" aria-label="مراحل چرخه تأمین نقدینگی">
          {STEP_LABELS.map((s, idx) => {
            const done = currentStepIdx > idx || flow?.status === "paid";
            const active = currentStepIdx === idx && flow?.status !== "paid" && flow?.status !== "cancelled";
            return (
              <li
                key={s.key}
                className="liq-step"
                data-state={done ? "done" : active ? "active" : "idle"}
              >
                <span className="liq-step-dot">
                  {done ? <Icon name="check" size={13} strokeWidth={2.6} /> : s.num}
                </span>
                <span className="liq-step-title">{s.title}</span>
              </li>
            );
          })}
        </ol>

        {feedback && (
          <div className="liq-banner" data-tone={feedback.ok ? "pos" : "neg"}>
            <Icon name={feedback.ok ? "check" : "info"} size={15} />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* STEP 0: Plan & Account Selection */}
        {!flow && (
          <div className="liq-card">
            <h4 className="liq-card-title">تنظیم مسیر تأمین وجه</h4>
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

            <label className="block">
              <span className="label">حساب مبدأ (استیبل‌کوین یا تومان صرافی)</span>
              <select
                className="field"
                value={sourceAccountId}
                onChange={(e) => setSourceAccountId(e.target.value)}
              >
                <option value="">انتخاب حساب مبدأ…</option>
                {liquidity.stablecoinAccounts.length > 0 && (
                  <optgroup label="استیبل‌کوین‌ها (فروش به تومان)">
                    {liquidity.stablecoinAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({numFa(Number(a.quantity), 2)} {a.symbol} ≈ {toman(a.valueToman)})
                      </option>
                    ))}
                  </optgroup>
                )}
                {liquidity.exchangeTomanAccounts.length > 0 && (
                  <optgroup label="موجودی تومانی صرافی (فقط برداشت به بانک)">
                    {liquidity.exchangeTomanAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({toman(a.valueToman)})
                      </option>
                    ))}
                  </optgroup>
                )}
                {liquidity.bankAccounts.length > 0 && (
                  <optgroup label="حساب بانکی (پرداخت مستقیم)">
                    {liquidity.bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({toman(a.valueToman)})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            {selectedSourceStable && (
              <label className="block">
                <span className="label">حساب تومان صرافی (مقصد فروش {selectedSourceStable.symbol})</span>
                <select
                  className="field"
                  value={exchangeTomanAccountId}
                  onChange={(e) => setExchangeTomanAccountId(e.target.value)}
                >
                  <option value="">انتخاب حساب تومان صرافی…</option>
                  {liquidity.exchangeTomanAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({toman(a.valueToman)})
                    </option>
                  ))}
                  {liquidity.bankAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} (بانکی — {toman(a.valueToman)})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block">
              <span className="label">حساب بانکی مقصد (برای پرداخت هزینه)</span>
              <select
                className="field"
                value={destBankAccountId}
                onChange={(e) => setDestBankAccountId(e.target.value)}
              >
                <option value="">انتخاب حساب بانکی…</option>
                {liquidity.bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({toman(a.valueToman)})
                  </option>
                ))}
              </select>
            </label>

            {selectedSourceStable && Number(fxRate) > 0 && Number(planShortfall) > 0 && (
              <div className="liq-estimate">
                <span>برآورد فروش با نرخ {toman(fxRate)}:</span>
                <b className="num">
                  {numFa(Number(planShortfall) / Number(fxRate), 2)} {selectedSourceStable.symbol}
                </b>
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
              <span className="liq-tag">تبدیل دارایی (بدون ثبت درآمد)</span>
            </div>
            <p className="liq-hint">
              پس از فروش در صرافی، مقدار دقیق فروخته‌شده و نرخ واقعی معامله را وارد کنید. این تراکنش فقط تبدیل دارایی است و درآمد ثبت نمی‌شود.
            </p>

            <div className="liq-grid-2">
              <label className="block">
                <span className="label">مقدار واقعی فروش ({flow.assetSymbol || "USDT"})</span>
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
                    فروش ثبت‌شده: <b className="num">{numFa(Number(flow.actualSellQty || 0), 2)} {flow.assetSymbol}</b> ← <b className="num">{toman(flow.netTomanFromFx)}</b>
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

            <label className="block">
              <span className="label">حساب بانکی مقصد</span>
              <select
                className="field"
                value={destBankAccountId}
                onChange={(e) => setDestBankAccountId(e.target.value)}
              >
                <option value="">انتخاب حساب بانکی…</option>
                {liquidity.bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({toman(a.valueToman)})
                  </option>
                ))}
              </select>
            </label>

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

            <div className="liq-grid-2">
              <label className="block">
                <span className="label">حساب بانکی پرداخت</span>
                <select
                  className="field"
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                >
                  <option value="">انتخاب حساب بانکی…</option>
                  {liquidity.bankAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({toman(a.valueToman)})
                    </option>
                  ))}
                </select>
              </label>
              <div className="block">
                <span className="label">تاریخ پرداخت</span>
                <JalaliDatePicker value={expenseDate} onChange={setExpenseDate} />
              </div>
            </div>

            <label className="block">
              <span className="label">شرح هزینه</span>
              <input
                className="field"
                value={expenseNote}
                onChange={(e) => setExpenseNote(e.target.value)}
                placeholder="مثلاً خرید جاروبرقی"
              />
            </label>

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
                  <dd className="num">
                    {numFa(Number(flow.actualSellQty), 2)} {flow.assetSymbol} ({toman(flow.netTomanFromFx || 0)})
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
