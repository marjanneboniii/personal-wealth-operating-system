"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Sheet from "@/components/ui/Sheet";
import AmountInput from "@/components/ui/AmountInput";
import AssetLogo from "@/components/ui/AssetLogo";
import Icon from "@/components/ui/Icon";
import { BankLogo } from "@/components/ui/IranLogo";
import {
  linkChequeFundingEntryAction,
  saveChequeFundingPlanAction,
} from "@/app/actions/cheques";
import type {
  ChequeFundingAsset,
  ChequeRow,
  FundingCandidateEntry,
} from "@/features/cheques/service";
import { getBankTheme, getVerifiedExchangeLogo } from "@/features/branding/bankThemes";
import type { LiquidityOverview } from "@/features/liquidity/service";
import { displayAccountName } from "@/lib/assetDisplay";
import { formatJalaliIso, formatMoney, toFaDigits } from "@/lib/format";

type Props = {
  open: boolean;
  onClose: () => void;
  cheque: ChequeRow | null;
  clearHref: string;
  liquidity: LiquidityOverview;
  accountBalances: Record<string, string>;
  candidateEntries: {
    sales: FundingCandidateEntry[];
    transfers: FundingCandidateEntry[];
  };
};

const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");

const STABLECOIN_OPTIONS: Array<{ symbol: ChequeFundingAsset; labelFa: string; tone: string }> = [
  { symbol: "USDT", labelFa: "تتر (USDT)", tone: "#0f8a7c" },
  { symbol: "USDC", labelFa: "یو اس دی سی (USDC)", tone: "#2563eb" },
];

export default function ChequeFundingPlanSheet({
  open,
  onClose,
  cheque,
  clearHref,
  liquidity,
  accountBalances,
  candidateEntries,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const bankBalance = cheque?.accountId ? Math.max(0, Number(accountBalances[cheque.accountId] ?? 0)) : 0;
  const chequeAmount = Math.max(0, Number(cheque?.amountToman ?? 0));
  const shortfall = Math.max(0, chequeAmount - bankBalance);

  const initialPlan = cheque?.fundingPlan ?? null;
  const defaultRate = String(Math.round(Number(initialPlan?.rateIrtPerUsd || liquidity.rateIrtPerUsd || 0)));

  const [assetSymbol, setAssetSymbol] = useState<ChequeFundingAsset>(
    initialPlan?.assetSymbol === "USDC" ? "USDC" : "USDT",
  );
  const [sourceAccountId, setSourceAccountId] = useState<string>(initialPlan?.sourceAccountId ?? "");
  const [exchangeTomanAccountId, setExchangeTomanAccountId] = useState<string>(
    initialPlan?.exchangeTomanAccountId ?? liquidity.exchangeTomanAccounts[0]?.id ?? "",
  );
  const [targetToman, setTargetToman] = useState<string>(
    initialPlan?.targetToman || String(Math.round(shortfall > 0 ? shortfall : chequeAmount)),
  );
  const [rateIrtPerUsd, setRateIrtPerUsd] = useState<string>(defaultRate);
  const [note, setNote] = useState<string>(initialPlan?.note ?? "");
  const [selectedSaleId, setSelectedSaleId] = useState<string>(cheque?.saleEntryId ?? "");
  const [selectedTransferId, setSelectedTransferId] = useState<string>(cheque?.transferEntryId ?? "");

  const matchingStableAccounts = useMemo(
    () =>
      liquidity.stablecoinAccounts.filter(
        (a) => a.symbol.toUpperCase() === assetSymbol,
      ),
    [liquidity.stablecoinAccounts, assetSymbol],
  );

  const targetNum = Math.max(0, Number(targetToman) || 0);
  const rateNum = Math.max(0, Number(rateIrtPerUsd) || 0);
  const requiredQty = rateNum > 0 && targetNum > 0 ? targetNum / rateNum : 0;

  if (!open || !cheque) return null;

  const bankDisplayName =
    cheque.accountBankName || cheque.accountWalletName || cheque.bankName || cheque.accountName || "حساب بانکی";
  const bankTheme = getBankTheme(bankDisplayName);

  const selectedSourceAcc = matchingStableAccounts.find((a) => a.id === sourceAccountId) ?? null;
  const selectedExchAcc = liquidity.exchangeTomanAccounts.find((a) => a.id === exchangeTomanAccountId) ?? null;
  const sourceVenueLabel = selectedSourceAcc?.walletName || selectedExchAcc?.walletName || "صرافی / تومان";
  const sourceExchangeLogo = getVerifiedExchangeLogo(sourceVenueLabel);
  const sourceBalanceQty = selectedSourceAcc ? Number(selectedSourceAcc.quantity) || 0 : 0;
  const hasEnoughStablecoin = selectedSourceAcc ? sourceBalanceQty >= requiredQty : true;

  const sellHref = (() => {
    const q = new URLSearchParams({
      type: "sell",
      title: `فروش ${assetSymbol} برای تأمین چک «${cheque.counterparty}»`,
    });
    if (sourceAccountId) q.set("accountId", sourceAccountId);
    if (targetNum > 0) q.set("irtAmount", String(Math.round(targetNum)));
    return `/new?${q.toString()}`;
  })();

  const transferHref = (() => {
    const q = new URLSearchParams({
      type: "transfer",
      title: `انتقال وجه به بانک برای پاس‌کردن چک «${cheque.counterparty}»`,
    });
    if (exchangeTomanAccountId) q.set("accountId", exchangeTomanAccountId);
    if (cheque.accountId) q.set("toAccountId", cheque.accountId);
    if (targetNum > 0) q.set("irtAmount", String(Math.round(targetNum)));
    return `/new?${q.toString()}`;
  })();

  const handleSavePlan = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await saveChequeFundingPlanAction({
        chequeId: cheque.id,
        assetSymbol,
        sourceAccountId: sourceAccountId || null,
        sourceAccountName: selectedSourceAcc ? displayAccountName(selectedSourceAcc.name) : null,
        sourceVenueName: selectedSourceAcc?.walletName ?? null,
        exchangeTomanAccountId: exchangeTomanAccountId || null,
        exchangeTomanAccountName: selectedExchAcc ? displayAccountName(selectedExchAcc.name) : null,
        destBankAccountId: cheque.accountId,
        targetToman,
        rateIrtPerUsd,
        plannedSellQty: requiredQty > 0 ? requiredQty.toFixed(2) : null,
        note: note || null,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) router.refresh();
    });
  };

  const handleLinkEntry = (kind: "sale" | "transfer", entryId: string | null) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await linkChequeFundingEntryAction({
        chequeId: cheque.id,
        kind,
        entryId,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) router.refresh();
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title={`برنامه تأمین وجه چک — ${cheque.counterparty}`} wide>
      <div className="liq-sheet">
        {/* Bank-Branded Kashi 2.0 Hero */}
        <section
          className="chq-sheet-hero"
          style={{
            ["--bank-primary" as string]: bankTheme.primary,
            ["--bank-deep" as string]: bankTheme.deep,
          }}
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              {bankTheme.logoPath ? (
                <span className="chq-logo-plate">
                  <BankLogo name={bankDisplayName} size={34} />
                </span>
              ) : (
                <span className="chq-fallback-icon">
                  <Icon name="receipt" size={18} />
                </span>
              )}
              <div className="min-w-0">
                <b className="block text-[length:var(--fs-sm)] text-white truncate">
                  چک {bankDisplayName} · در وجه {cheque.counterparty}
                </b>
                <span className="block text-[length:var(--fs-xs)] text-white/80">
                  سررسید {formatJalaliIso(cheque.dueDate)} · {cheque.accountName || bankDisplayName}
                </span>
              </div>
            </div>
            <span className="chq-hero-pill" data-tone={shortfall <= 0 ? "pos" : "warn"}>
              {shortfall <= 0 ? "موجودی بانک کافی است" : `کسری بانک: ${toman(shortfall)}`}
            </span>
          </div>

          <div className="liq-hero-grid">
            <div className="liq-hero-tile">
              <span>مبلغ چک</span>
              <b className="num" dir="rtl">{toman(chequeAmount)}</b>
            </div>
            <div className="liq-hero-tile">
              <span>موجودی فعلی حساب دسته‌چک</span>
              <b className="num" dir="rtl">{toman(bankBalance)}</b>
            </div>
            <div className="liq-hero-tile" data-tone={requiredQty > 0 ? "pos" : undefined}>
              <span>مقدار {assetSymbol} لازم برای فروش</span>
              <b className="num" dir="ltr">
                {requiredQty > 0 ? `${toFaDigits(requiredQty.toFixed(2))} ${assetSymbol}` : "—"}
              </b>
            </div>
          </div>

          {/* Live 3-Node Visual Route inside Hero */}
          <div className="chq-hero-route" aria-label="مسیر تأمین وجه از استیبل‌کوین به بانک دسته‌چک">
            <span className="chq-hero-route-node">
              <AssetLogo assetType="crypto" symbol={assetSymbol} name={assetSymbol} size={20} />
              <b className="num" dir="ltr">
                {requiredQty > 0 ? `${toFaDigits(requiredQty.toFixed(2))} ${assetSymbol}` : assetSymbol}
              </b>
            </span>
            <span className="chq-hero-route-arrow" aria-hidden="true">←</span>
            <span className="chq-hero-route-node">
              {sourceExchangeLogo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={sourceExchangeLogo} alt="" width={18} height={18} className="rounded bg-white p-0.5" />
              ) : (
                <Icon name="swap" size={14} />
              )}
              <span>{sourceVenueLabel}</span>
            </span>
            <span className="chq-hero-route-arrow" aria-hidden="true">←</span>
            <span className="chq-hero-route-node">
              {bankTheme.logoPath ? (
                <BankLogo name={bankDisplayName} size={20} />
              ) : (
                <Icon name="landmark" size={14} />
              )}
              <span>{bankDisplayName}</span>
            </span>
          </div>
        </section>

        {feedback && (
          <div className="liq-banner" data-tone={feedback.ok ? "pos" : "neg"}>
            <Icon name={feedback.ok ? "check" : "info"} size={15} />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Step 1: Plan Stablecoin Sale */}
        <div className="liq-card">
          <div className="liq-card-head">
            <h4 className="liq-card-title">۱. برنامه‌ریزی فروش استیبل‌کوین (USDT / USDC)</h4>
            {shortfall > 0 && (
              <button
                type="button"
                className="liq-mini-btn"
                onClick={() => setTargetToman(String(Math.round(shortfall)))}
              >
                پر کردن به اندازه کسری ({toman(shortfall)})
              </button>
            )}
          </div>

          <div className="chq-stable-grid" role="radiogroup" aria-label="انتخاب استیبل‌کوین">
            {STABLECOIN_OPTIONS.map((opt) => {
              const on = assetSymbol === opt.symbol;
              const totalHeld = liquidity.stablecoinAccounts
                .filter((a) => a.symbol.toUpperCase() === opt.symbol)
                .reduce((s, a) => s + (Number(a.quantity) || 0), 0);
              return (
                <button
                  key={opt.symbol}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className="chq-stable-tile"
                  data-on={on || undefined}
                  style={{ ["--tile-tone" as string]: opt.tone }}
                  onClick={() => {
                    setAssetSymbol(opt.symbol);
                    setSourceAccountId("");
                  }}
                >
                  <AssetLogo assetType="crypto" symbol={opt.symbol} name={opt.symbol} size={34} />
                  <span className="min-w-0 flex-1 text-start">
                    <b className="block text-[length:var(--fs-sm)]">{opt.labelFa}</b>
                    <small className="block text-[length:var(--fs-xs)] text-[var(--text-3)] num" dir="ltr">
                      موجودی کل: {toFaDigits(totalHeld.toFixed(2))} {opt.symbol}
                    </small>
                  </span>
                  <span className="liq-acct-check" aria-hidden="true">
                    {on && <Icon name="check" size={12} strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>

          {matchingStableAccounts.length > 0 && (
            <div className="liq-section">
              <span className="label">حساب / کیف پول / صرافی مبدأ ({assetSymbol})</span>
              <div className="liq-acct-grid">
                {matchingStableAccounts.map((acc) => {
                  const on = sourceAccountId === acc.id;
                  const exLogo = getVerifiedExchangeLogo(acc.walletName);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      className="liq-acct-tile"
                      data-on={on || undefined}
                      onClick={() => setSourceAccountId(on ? "" : acc.id)}
                    >
                      <AssetLogo
                        assetType="crypto"
                        symbol={acc.symbol}
                        name={acc.name}
                        logoUrl={acc.logoUrl}
                        size={30}
                      />
                      <span className="liq-acct-info">
                        <b className="liq-acct-name">{displayAccountName(acc.name)}</b>
                        <span className="liq-acct-place flex items-center gap-1">
                          {exLogo && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={exLogo} alt="" width={13} height={13} className="rounded-sm" />
                          )}
                          <span>{acc.walletName || "کیف پول / صرافی"}</span>
                        </span>
                        <span className="liq-acct-bal num" dir="ltr">
                          {toFaDigits(Number(acc.quantity || 0).toFixed(2))} {acc.symbol}
                        </span>
                      </span>
                      <span className="liq-acct-check" aria-hidden="true">
                        {on && <Icon name="check" size={12} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="liq-grid-2">
            <label className="block">
              <span className="label">مبلغ مورد نیاز برای تأمین (تومان)</span>
              <AmountInput
                value={targetToman}
                onValueChange={setTargetToman}
                className="field num"
                unit="toman"
              />
            </label>
            <label className="block">
              <span className="label">نرخ تبدیل هر ۱ {assetSymbol} (تومان)</span>
              <AmountInput
                value={rateIrtPerUsd}
                onValueChange={setRateIrtPerUsd}
                className="field num"
                unit="toman"
              />
            </label>
          </div>

          {liquidity.exchangeTomanAccounts.length > 0 && (
            <label className="block">
              <span className="label">حساب تومان صرافی (اختیاری — برای انتقال مرحله بعد)</span>
              <select
                className="field"
                value={exchangeTomanAccountId}
                onChange={(e) => setExchangeTomanAccountId(e.target.value)}
              >
                <option value="">انتخاب کنید…</option>
                {liquidity.exchangeTomanAccounts.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {displayAccountName(ex.name)} {ex.walletName ? `(${ex.walletName})` : ""} — {toman(ex.valueToman)}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block">
            <span className="label">یادداشت برنامه تأمین (اختیاری)</span>
            <input
              className="field"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً فروش ۳ روز قبل از سررسید از صرافی…"
            />
          </label>

          {!hasEnoughStablecoin && selectedSourceAcc && (
            <div className="liq-banner" data-tone="warn">
              <Icon name="alert" size={15} />
              <span>
                موجودی حساب انتخاب‌شده ({toFaDigits(sourceBalanceQty.toFixed(2))} {assetSymbol}) کمتر از مقدار لازم ({toFaDigits(requiredQty.toFixed(2))} {assetSymbol}) است.
              </span>
            </div>
          )}

          <button
            type="button"
            className="btn btn-primary w-full !min-h-11"
            disabled={pending || targetNum <= 0 || rateNum <= 0}
            onClick={handleSavePlan}
          >
            {pending ? "در حال ذخیره…" : "ذخیره برنامه تأمین وجه چک"}
          </button>
        </div>

        {/* Step 2 & 3: Record Real Transactions & Link Traceability */}
        <div className="liq-card">
          <div className="liq-card-head">
            <h4 className="liq-card-title">۲ و ۳. ثبت و اتصال تراکنش‌های واقعی (فروش دارایی ← انتقال به بانک)</h4>
          </div>

          <div className="chq-chain-grid">
            <div className="chq-chain-box" data-done={Boolean(cheque.saleEntryId) || undefined}>
              <div className="chq-chain-head">
                <span className="chq-chain-num">۲</span>
                <div className="min-w-0 flex-1">
                  <b className="block text-[length:var(--fs-xs)]">فروش {assetSymbol} در ثبت تراکنش</b>
                  <span className="text-[11px] text-[var(--text-3)]">
                    فروش استیبل‌کوین از طریق فرم «ثبت تراکنش» انجام و به این چک متصل می‌شود.
                  </span>
                </div>
              </div>

              {cheque.saleEntryId ? (
                <div className="chq-linked-entry">
                  <div className="min-w-0 flex-1">
                    <b className="block text-[length:var(--fs-xs)] truncate">
                      {cheque.saleEntryDescription || "سند فروش متصل‌شده"}
                    </b>
                    <span className="text-[11px] text-[var(--text-3)] num">
                      {cheque.saleEntryDate ? formatJalaliIso(cheque.saleEntryDate) : ""}
                      {cheque.saleEntryAmountToman ? ` · ${toman(cheque.saleEntryAmountToman)}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link href={`/transactions/receipt?id=${cheque.saleEntryId}`} className="liq-mini-btn">
                      مشاهده سند
                    </Link>
                    <button
                      type="button"
                      className="liq-mini-btn"
                      style={{ color: "var(--negative)" }}
                      disabled={pending}
                      onClick={() => handleLinkEntry("sale", null)}
                    >
                      جدا کردن
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-2">
                  <Link href={sellHref} className="btn btn-soft w-full !min-h-11 text-[length:var(--fs-xs)]">
                    <Icon name="swap" size={14} />
                    ثبت فروش {assetSymbol} در صفحه تراکنش
                  </Link>
                  {candidateEntries.sales.length > 0 && (
                    <div className="flex gap-2">
                      <select
                        className="field flex-1 text-[length:var(--fs-xs)]"
                        value={selectedSaleId}
                        onChange={(e) => setSelectedSaleId(e.target.value)}
                      >
                        <option value="">یا انتخاب سند فروش ثبت‌شده…</option>
                        {candidateEntries.sales.map((e) => (
                          <option key={e.id} value={e.id}>
                            {formatJalaliIso(e.entryDate)} — {e.description}
                            {e.amountToman ? ` (${toman(e.amountToman)})` : ""}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-ghost !min-h-11 shrink-0 text-[length:var(--fs-xs)]"
                        disabled={pending || !selectedSaleId}
                        onClick={() => handleLinkEntry("sale", selectedSaleId)}
                      >
                        اتصال
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="chq-chain-box" data-done={Boolean(cheque.transferEntryId) || undefined}>
              <div className="chq-chain-head">
                <span className="chq-chain-num">۳</span>
                <div className="min-w-0 flex-1">
                  <b className="block text-[length:var(--fs-xs)]">انتقال تومانی به حساب بانکی دسته‌چک</b>
                  <span className="text-[11px] text-[var(--text-3)]">
                    انتقال وجه از صرافی/حساب واسط به «{cheque.accountName || bankDisplayName}»
                  </span>
                </div>
              </div>

              {cheque.transferEntryId ? (
                <div className="chq-linked-entry">
                  <div className="min-w-0 flex-1">
                    <b className="block text-[length:var(--fs-xs)] truncate">
                      {cheque.transferEntryDescription || "سند انتقال بانکی متصل‌شده"}
                    </b>
                    <span className="text-[11px] text-[var(--text-3)] num">
                      {cheque.transferEntryDate ? formatJalaliIso(cheque.transferEntryDate) : ""}
                      {cheque.transferEntryAmountToman ? ` · ${toman(cheque.transferEntryAmountToman)}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link href={`/transactions/receipt?id=${cheque.transferEntryId}`} className="liq-mini-btn">
                      مشاهده سند
                    </Link>
                    <button
                      type="button"
                      className="liq-mini-btn"
                      style={{ color: "var(--negative)" }}
                      disabled={pending}
                      onClick={() => handleLinkEntry("transfer", null)}
                    >
                      جدا کردن
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-2">
                  <Link href={transferHref} className="btn btn-soft w-full !min-h-11 text-[length:var(--fs-xs)]">
                    <Icon name="arrow-left" size={14} />
                    ثبت انتقال تومانی به حساب بانکی چک
                  </Link>
                  {candidateEntries.transfers.length > 0 && (
                    <div className="flex gap-2">
                      <select
                        className="field flex-1 text-[length:var(--fs-xs)]"
                        value={selectedTransferId}
                        onChange={(e) => setSelectedTransferId(e.target.value)}
                      >
                        <option value="">یا انتخاب سند انتقال ثبت‌شده…</option>
                        {candidateEntries.transfers.map((e) => (
                          <option key={e.id} value={e.id}>
                            {formatJalaliIso(e.entryDate)} — {e.description}
                            {e.amountToman ? ` (${toman(e.amountToman)})` : ""}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-ghost !min-h-11 shrink-0 text-[length:var(--fs-xs)]"
                        disabled={pending || !selectedTransferId}
                        onClick={() => handleLinkEntry("transfer", selectedTransferId)}
                      >
                        اتصال
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {cheque.status === "pending" && (
            <div className="chq-clear-bar">
              <div className="min-w-0">
                <b className="block text-[length:var(--fs-xs)]">۴. پاس‌شدن چک در تاریخ سررسید</b>
                <span className="text-[11px] text-[var(--text-3)]">
                  پس از واریز وجه به حساب بانکی دسته‌چک، پاس‌شدن چک را ثبت کنید تا از حساب کسر شود.
                </span>
              </div>
              <Link href={clearHref} className="btn btn-primary !min-h-11 shrink-0 text-[length:var(--fs-xs)]">
                <Icon name="check" size={14} />
                ثبت پاس‌شدن چک
              </Link>
            </div>
          )}
        </div>
      </div>
    </Sheet>
  );
}
