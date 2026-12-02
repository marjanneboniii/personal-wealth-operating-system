"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import DateTile from "@/components/ui/DateTile";
import Icon from "@/components/ui/Icon";
import AssetLogo from "@/components/ui/AssetLogo";
import { BankLogo } from "@/components/ui/IranLogo";
import { EmptyState } from "@/components/ui/Card";
import Timeline, { type TimelineItem } from "@/components/ui/Timeline";
import ChequeRowActions from "@/components/debts/ChequeRowActions";
import ChequeFundingPlanSheet from "@/components/debts/ChequeFundingPlanSheet";
import HybridChequePurchaseSheet from "@/components/debts/HybridChequePurchaseSheet";
import {
  SayadStageUpdateSheet,
  canUpdateSayadStage,
  getSayadStageMeta,
} from "@/components/debts/SayadStagePicker";
import {
  CHEQUE_FUNDING_STATUS_LABEL,
  CHEQUE_STATUS_LABEL,
  type ChequeRow,
  type FundingCandidateEntry,
} from "@/features/cheques/types";
import { SAYAD_STAGE_LABELS, type SayadChequeStage } from "@/features/budgets/purchaseCaseTypes";
import { getBankTheme, getVerifiedExchangeLogo } from "@/features/branding/bankThemes";
import type { LiquidityOverview } from "@/features/liquidity/service";
import { iranHoliday } from "@/lib/iranHolidays";
import { D } from "@/domain/decimal";
import {
  faCount,
  formatDaysUntil,
  formatJalaliIso,
  formatMoney,
  tehranDateOf,
  toFaDigits,
} from "@/lib/format";

type Props = {
  rows: ChequeRow[];
  today: string;
  liquidity: LiquidityOverview;
  accountBalances: Record<string, string>;
  candidateEntries: {
    sales: FundingCandidateEntry[];
    transfers: FundingCandidateEntry[];
  };
};

type FilterKey = "all" | "issued_pending" | "needs_funding" | "received_pending" | "closed";

const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function clearHref(c: ChequeRow) {
  const q = new URLSearchParams({ chequeId: c.id });
  if (c.direction === "issued" && c.installmentId && c.debtId) {
    q.set("type", "debt_repayment");
    q.set("debtId", c.debtId);
    q.set("installmentId", c.installmentId);
  } else {
    q.set("type", c.direction === "issued" ? "expense" : "income");
    if (c.eventTag) q.set("tags", c.eventTag);
  }
  return `/new?${q.toString()}`;
}

function resolveChequeBankLabel(c: ChequeRow): string {
  return c.accountBankName || c.accountWalletName || c.bankName || c.accountName || "";
}

function chequeEvents(c: ChequeRow, today: string): TimelineItem[] {
  const issued = c.direction === "issued";
  const recorded = tehranDateOf(c.createdAt);
  const changed = c.status === "cleared" ? c.clearedDate : tehranDateOf(c.statusChangedAt);
  const items: TimelineItem[] = [];
  if (recorded) {
    items.push({ key: "recorded", title: issued ? "چک صادر و ثبت شد" : "چک دریافت و ثبت شد", date: recorded });
  }
  if (c.saleEntryDate) {
    items.push({ key: "sale", title: "فروش استیبل‌کوین برای تأمین وجه", date: c.saleEntryDate, tone: "positive" });
  }
  if (c.transferEntryDate) {
    items.push({ key: "transfer", title: "انتقال تومانی به حساب بانکی دسته‌چک", date: c.transferEntryDate, tone: "positive" });
  }
  const due = c.dueDate;
  const pendingLate = c.status === "pending" && due < today;
  items.push({
    key: "due",
    title: pendingLate ? "سررسید گذشته است" : c.status === "pending" ? "سررسید" : "سررسید بود",
    date: due,
    tone: pendingLate ? "negative" : c.status === "pending" ? "upcoming" : "neutral",
    content: iranHoliday(due) ? `${iranHoliday(due)!.name} — بانک تعطیل است` : undefined,
  });
  if (c.status === "cleared") {
    items.push({ key: "end", title: issued ? "پاس شد و از حساب کسر شد" : "وصول شد", date: changed, tone: "positive" });
  }
  if (c.status === "bounced") {
    items.push({ key: "end", title: "برگشت خورد", date: changed, tone: "negative" });
  }
  if (c.status === "cancelled") {
    items.push({ key: "end", title: "باطل شد", date: changed, tone: "warning" });
  }
  return items.sort((a, b) =>
    a.key === "end" ? 1 : b.key === "end" ? -1 : (a.date ?? "").localeCompare(b.date ?? ""),
  );
}

export default function ChequeWorkspace({
  rows,
  today,
  liquidity,
  accountBalances,
  candidateEntries,
}: Props) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [selectedBankKey, setSelectedBankKey] = useState<string | null>(null);
  const [fundingCheque, setFundingCheque] = useState<ChequeRow | null>(null);
  const [stageCheque, setStageCheque] = useState<ChequeRow | null>(null);
  const [hybridOpen, setHybridOpen] = useState(false);

  const summary = useMemo(() => {
    const issuedPending = rows.filter((r) => r.direction === "issued" && (r.status === "pending" || r.status === "bounced"));
    const receivedPending = rows.filter((r) => r.direction === "received" && r.status === "pending");
    const issuedTotal = issuedPending.reduce((s, r) => s + (Number(r.amountToman) || 0), 0);
    const receivedTotal = receivedPending.reduce((s, r) => s + (Number(r.amountToman) || 0), 0);
    const next30Issued = issuedPending.filter((r) => daysBetween(today, r.dueDate) <= 30);
    const next30Total = next30Issued.reduce((s, r) => s + (Number(r.amountToman) || 0), 0);

    // Group open issued cheques by issuing bank for the Colorful Bank Tiles Strip
    type BankBucket = {
      key: string;
      label: string;
      theme: ReturnType<typeof getBankTheme>;
      count: number;
      totalToman: number;
      accountIds: Set<string>;
      nextDueDate: string;
    };
    const bankMap = new Map<string, BankBucket>();
    const issuedByAcc = new Map<string, number>();

    for (const r of issuedPending) {
      const amt = Number(r.amountToman) || 0;
      if (r.accountId) {
        issuedByAcc.set(r.accountId, (issuedByAcc.get(r.accountId) ?? 0) + amt);
      }
      const label = resolveChequeBankLabel(r) || "حساب بانکی";
      const theme = getBankTheme(label);
      const key = theme.slug ?? label;
      const existing = bankMap.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalToman += amt;
        if (r.accountId) existing.accountIds.add(r.accountId);
        if (r.dueDate < existing.nextDueDate) existing.nextDueDate = r.dueDate;
      } else {
        bankMap.set(key, {
          key,
          label,
          theme,
          count: 1,
          totalToman: amt,
          accountIds: new Set(r.accountId ? [r.accountId] : []),
          nextDueDate: r.dueDate,
        });
      }
    }

    const bankTiles = Array.from(bankMap.values())
      .map((b) => {
        let bankBal = 0;
        for (const accId of b.accountIds) {
          bankBal += Math.max(0, Number(accountBalances[accId] ?? 0));
        }
        return {
          ...b,
          bankBalanceToman: bankBal,
          shortfallToman: Math.max(0, b.totalToman - bankBal),
        };
      })
      .sort((a, b) => b.totalToman - a.totalToman);

    let totalShortfall = 0;
    for (const [accId, req] of issuedByAcc.entries()) {
      const bal = Math.max(0, Number(accountBalances[accId] ?? 0));
      if (req > bal) totalShortfall += req - bal;
    }

    const rate = Number(liquidity.rateIrtPerUsd) || 0;
    const estStablecoinNeeded = rate > 0 && totalShortfall > 0 ? totalShortfall / rate : 0;
    const needsFundingCount = issuedPending.filter((r) => {
      const bal = r.accountId ? Math.max(0, Number(accountBalances[r.accountId] ?? 0)) : 0;
      return (Number(r.amountToman) || 0) > bal && r.fundingStatus !== "transferred" && r.fundingStatus !== "funded";
    }).length;
    const bouncedCount = rows.filter((r) => r.status === "bounced").length;

    return {
      issuedCount: issuedPending.length,
      issuedTotal,
      receivedCount: receivedPending.length,
      receivedTotal,
      next30Count: next30Issued.length,
      next30Total,
      totalShortfall,
      estStablecoinNeeded,
      needsFundingCount,
      bouncedCount,
      bankTiles,
    };
  }, [rows, today, accountBalances, liquidity.rateIrtPerUsd]);

  const filteredRows = useMemo(() => {
    let base = rows;
    switch (filter) {
      case "issued_pending":
        base = rows.filter((r) => r.direction === "issued" && (r.status === "pending" || r.status === "bounced"));
        break;
      case "needs_funding":
        base = rows.filter((r) => {
          if (r.direction !== "issued" || (r.status !== "pending" && r.status !== "bounced")) return false;
          const bal = r.accountId ? Math.max(0, Number(accountBalances[r.accountId] ?? 0)) : 0;
          return (Number(r.amountToman) || 0) > bal && r.fundingStatus !== "transferred" && r.fundingStatus !== "funded";
        });
        break;
      case "received_pending":
        base = rows.filter((r) => r.direction === "received" && r.status === "pending");
        break;
      case "closed":
        base = rows.filter((r) => r.status === "cleared" || r.status === "cancelled");
        break;
    }

    if (selectedBankKey) {
      base = base.filter((r) => {
        const label = resolveChequeBankLabel(r) || "حساب بانکی";
        const theme = getBankTheme(label);
        return (theme.slug ?? label) === selectedBankKey;
      });
    }
    return base;
  }, [rows, filter, selectedBankKey, accountBalances]);

  const filters: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: "all", label: "همه چک‌ها", count: rows.length },
    { key: "issued_pending", label: "صادره در جریان", count: summary.issuedCount },
    { key: "needs_funding", label: "نیازمند تأمین وجه", count: summary.needsFundingCount },
    { key: "received_pending", label: "دریافتی در جریان", count: summary.receivedCount },
    {
      key: "closed",
      label: "پاس‌شده / باطل",
      count: rows.filter((r) => r.status === "cleared" || r.status === "cancelled").length,
    },
  ];

  return (
    <div className="chq-workspace">
      {/* Kashi 2.0 Colorful Dark Hero */}
      <section className="chq-hero" aria-label="خلاصهٔ چک‌ها و تأمین نقدینگی">
        <div className="chq-hero-top">
          <div className="min-w-0">
            <span className="chq-hero-eyebrow">مدیریت چک‌های صیادی و برنامه‌ریزی نقدینگی</span>
            <h2 className="chq-hero-title">
              {summary.issuedCount > 0
                ? `${faCount(summary.issuedCount)} چک صادره در جریان به مبلغ ${toman(summary.issuedTotal)}`
                : "همه چک‌های صادره شما تسویه شده است"}
            </h2>
          </div>

          <div className="chq-hero-actions">
            <button
              type="button"
              className="chq-cta-primary"
              onClick={() => setHybridOpen(true)}
            >
              <Icon name="layers" size={16} />
              <span>خرید با پیش‌پرداخت و چند چک</span>
            </button>
            <Link href="#new" className="chq-cta-secondary">
              <Icon name="plus" size={16} />
              <span>ثبت چک تکی</span>
            </Link>
          </div>
        </div>

        <div className="chq-kpi-grid">
          <div className="chq-kpi-tile" data-tone="amber">
            <span className="chq-kpi-label">سررسید ۳۰ روز آینده</span>
            <b className="chq-kpi-val num" dir="rtl">{toman(summary.next30Total)}</b>
            <span className="chq-kpi-sub">
              {summary.next30Count > 0 ? `${faCount(summary.next30Count)} فقره چک صادره` : "چکی در ۳۰ روز آینده نیست"}
            </span>
          </div>

          <div className="chq-kpi-tile" data-tone={summary.totalShortfall > 0 ? "rose" : "mint"}>
            <span className="chq-kpi-label">
              {summary.totalShortfall > 0 ? "کسری حساب بانکی دسته‌چک" : "وضعیت پوشش حساب بانکی"}
            </span>
            <b className="chq-kpi-val" dir="rtl">
              {summary.totalShortfall > 0 ? (
                <bdi className="num">{toman(summary.totalShortfall)}</bdi>
              ) : (
                "موجودی کافی است"
              )}
            </b>
            <span className="chq-kpi-sub">
              {summary.estStablecoinNeeded > 0 ? (
                <>
                  معادل تقریبی{" "}
                  <bdi className="num" dir="ltr">
                    {toFaDigits(summary.estStablecoinNeeded.toFixed(1))} USDT/USDC
                  </bdi>
                </>
              ) : (
                "بدون کسری در حساب دسته‌چک"
              )}
            </span>
          </div>

          <div className="chq-kpi-tile" data-tone="teal">
            <span className="chq-kpi-label">موجودی استیبل‌کوین در دسترس</span>
            <b className="chq-kpi-val num" dir="rtl">{toman(liquidity.totalStablecoinToman)}</b>
            <span className="chq-kpi-sub chq-kpi-coins">
              <span className="chq-kpi-coin-icons" aria-hidden="true">
                <AssetLogo assetType="crypto" symbol="USDT" name="USDT" size={16} />
                <AssetLogo assetType="crypto" symbol="USDC" name="USDC" size={16} />
              </span>
              <span>آماده برنامه‌ریزی تأمین چک</span>
            </span>
          </div>

          <div className="chq-kpi-tile" data-tone={summary.bouncedCount > 0 ? "rose" : "sky"}>
            <span className="chq-kpi-label">دریافتی در جریان</span>
            <b className="chq-kpi-val num" dir="rtl">{toman(summary.receivedTotal)}</b>
            <span className="chq-kpi-sub">
              {summary.bouncedCount > 0
                ? `${faCount(summary.bouncedCount)} چک برگشتی نیازمند پیگیری`
                : `${faCount(summary.receivedCount)} فقره چک دریافتی`}
            </span>
          </div>
        </div>
      </section>

      {/* Colorful Issuing Bank Tiles Strip (Kashi 2.0) */}
      {summary.bankTiles.length > 0 && (
        <section className="chq-bank-section" aria-label="بانک‌های صادرکننده چک">
          <div className="chq-bank-section-head">
            <h3 className="chq-section-heading">بانک‌های صادرکننده چک در جریان</h3>
            {selectedBankKey && (
              <button
                type="button"
                className="chq-clear-bank-btn"
                onClick={() => setSelectedBankKey(null)}
              >
                نمایش همه بانک‌ها
              </button>
            )}
          </div>
          <div className="chq-bank-strip">
            {summary.bankTiles.map((bt) => {
              const active = selectedBankKey === bt.key;
              return (
                <button
                  key={bt.key}
                  type="button"
                  className="chq-bank-tile"
                  data-active={active || undefined}
                  style={{
                    ["--bank-primary" as string]: bt.theme.primary,
                    ["--bank-deep" as string]: bt.theme.deep,
                  }}
                  onClick={() => setSelectedBankKey(active ? null : bt.key)}
                >
                  <div className="chq-bank-tile-top">
                    {bt.theme.logoPath ? (
                      <span className="chq-logo-plate">
                        <BankLogo name={bt.label} size={30} />
                      </span>
                    ) : (
                      <span className="chq-logo-plate chq-logo-plate-fallback">
                        <Icon name="landmark" size={18} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1 text-start">
                      <b className="chq-bank-tile-name">{bt.label}</b>
                      <span className="chq-bank-tile-count">
                        {faCount(bt.count)} فقره چک · نزدیک‌ترین سررسید {formatJalaliIso(bt.nextDueDate)}
                      </span>
                    </div>
                  </div>
                  <div className="chq-bank-tile-bottom">
                    <b className="chq-bank-tile-amount num" dir="rtl">{toman(bt.totalToman)}</b>
                    <span className="chq-bank-tile-pill" data-shortfall={bt.shortfallToman > 0 || undefined}>
                      {bt.shortfallToman > 0 ? `کسری ${toman(bt.shortfallToman)}` : "پوشش کامل"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Pills */}
      {rows.length > 0 && (
        <div className="chq-filter-bar" role="tablist" aria-label="فیلتر چک‌ها">
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                className="chq-filter-pill"
                data-active={active || undefined}
                onClick={() => setFilter(f.key)}
              >
                <span>{f.label}</span>
                <span className="chq-filter-count num">{faCount(f.count)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Bank-Branded Colorful Cheque Cards Grid */}
      {filteredRows.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="note"
            title={rows.length === 0 ? "هنوز چکی ثبت نشده است" : "چکی در این فیلتر وجود ندارد"}
            body={
              rows.length === 0
                ? "می‌توانید یک خرید ترکیبی با پیش‌پرداخت نقدی و چند فقره چک صیادی ثبت کنید یا یک چک تکی اضافه نمایید."
                : "برای مشاهده سایر چک‌ها فیلتر دیگری انتخاب کنید."
            }
            action={
              rows.length === 0 ? (
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => setHybridOpen(true)}>
                    خرید با پیش‌پرداخت و چند چک
                  </button>
                  <Link href="#new" className="btn btn-soft">
                    ثبت چک تکی
                  </Link>
                </div>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="chq-grid">
          {filteredRows.map((c) => {
            const issued = c.direction === "issued";
            const live = c.status === "pending";
            const days = daysBetween(today, c.dueDate);
            const late = live && days < 0;
            const soon = live && days >= 0 && days <= 10;

            const bankDisplayName = resolveChequeBankLabel(c);
            const bankTheme = getBankTheme(bankDisplayName);

            const bankBalance = c.accountId ? Math.max(0, Number(accountBalances[c.accountId] ?? 0)) : 0;
            const amtNum = Math.max(0, Number(c.amountToman) || 0);
            const shortfall = issued && live ? Math.max(0, amtNum - bankBalance) : 0;
            const plan = c.fundingPlan;
            const exchangeLogo = plan?.sourceVenueName
              ? getVerifiedExchangeLogo(plan.sourceVenueName)
              : null;

            const resolvedStage = (c.sayadStage && c.sayadStage in SAYAD_STAGE_LABELS
              ? c.sayadStage
              : "registered_local") as SayadChequeStage;
            const stageLabel = SAYAD_STAGE_LABELS[resolvedStage];
            const stageMeta = getSayadStageMeta(resolvedStage);
            const stageEditable = canUpdateSayadStage(c.status, resolvedStage);

            const step1Done = Boolean(plan) || c.fundingStatus !== "unplanned";
            const step2Done =
              Boolean(c.saleEntryId) ||
              c.fundingStatus === "sold" ||
              c.fundingStatus === "transferred" ||
              c.fundingStatus === "funded" ||
              c.status === "cleared";
            const step3Done =
              Boolean(c.transferEntryId) ||
              c.fundingStatus === "transferred" ||
              c.fundingStatus === "funded" ||
              c.status === "cleared";
            const step4Done = c.status === "cleared";

            return (
              <article
                key={c.id}
                className="chq-card"
                data-status={c.status}
                style={{
                  ["--bank-primary" as string]: bankTheme.primary,
                  ["--bank-deep" as string]: bankTheme.deep,
                }}
              >
                {/* Bank-Branded Colorful Header Banner */}
                <div className="chq-card-banner">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {bankTheme.logoPath ? (
                      <span className="chq-logo-plate">
                        <BankLogo name={bankDisplayName} size={28} />
                      </span>
                    ) : (
                      <span className="chq-logo-plate chq-logo-plate-fallback">
                        <Icon name="receipt" size={16} />
                      </span>
                    )}
                    <div className="min-w-0">
                      <span className="chq-banner-bank">
                        {bankDisplayName || (issued ? "چک صیادی صادره" : "چک صیادی دریافتی")}
                      </span>
                      <span className="chq-banner-acc">
                        {c.accountName && c.accountName !== bankDisplayName
                          ? c.accountName
                          : issued
                            ? "چک صادره"
                            : "چک دریافتی"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="chq-banner-status" data-status={c.status}>
                      {CHEQUE_STATUS_LABEL[c.status]}
                    </span>
                  </div>
                </div>

                {/* Main Cheque Body */}
                <div className="chq-card-body">
                  <div className="chq-card-head">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <DateTile iso={c.dueDate} size="sm" className="shrink-0" />
                      <div className="min-w-0 flex-1">
                        <h3 className="chq-card-title">
                          {issued ? "در وجه" : "از"} {c.counterparty}
                        </h3>
                        <div className="chq-card-sub">
                          <span className="num">{formatJalaliIso(c.dueDate)}</span>
                          {live && (
                            <span
                              className="chq-countdown"
                              data-tone={late ? "neg" : soon ? "warn" : "neutral"}
                            >
                              {formatDaysUntil(days)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="chq-card-amount-col">
                      <span
                        className="chq-card-amount num money-nowrap"
                        dir="rtl"
                        style={{ color: issued ? undefined : "var(--positive)" }}
                      >
                        {formatMoney(D(c.amountToman).toFixed(0), "IRT")}
                      </span>
                      {issued && live && (
                        <span className="chq-coverage-mini" data-kind={shortfall > 0 ? "shortfall" : "covered"}>
                          {shortfall > 0 ? `کسری ${toman(shortfall)}` : "موجودی کافی"}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Metadata Chips */}
                  <div className="chq-meta-chips">
                    {c.debtTitle && (
                      <span className="chq-chip" data-kind="debt">
                        <Icon name="layers" size={12} />
                        {c.installmentSeq != null ? `قسط ${faCount(c.installmentSeq)} · ` : ""}
                        {c.debtTitle}
                      </span>
                    )}
                    {c.sayadId && (
                      <span className="chq-chip num">صیادی {faCount(c.sayadId)}</span>
                    )}
                    {c.status === "pending" && (
                      stageEditable ? (
                        <button
                          type="button"
                          className="sayad-card-pill is-editable"
                          style={{
                            ["--st-bg" as string]: stageMeta.soft,
                            ["--st-border" as string]: stageMeta.border,
                            ["--st-ink" as string]: stageMeta.ink,
                          }}
                          onClick={() => setStageCheque(c)}
                          title="تغییر وضعیت ثبت در سامانه صیاد"
                        >
                          <Icon name={stageMeta.icon} size={12} />
                          <span>{stageLabel}</span>
                          <Icon name="edit" size={11} />
                        </button>
                      ) : (
                        <span
                          className="sayad-card-pill"
                          style={{
                            ["--st-bg" as string]: stageMeta.soft,
                            ["--st-border" as string]: stageMeta.border,
                            ["--st-ink" as string]: stageMeta.ink,
                          }}
                        >
                          <Icon name={stageMeta.icon} size={12} />
                          <span>{stageLabel}</span>
                        </span>
                      )
                    )}
                  </div>

                  {/* 4-Step Stablecoin Funding Pipeline + Visual 3-Node Route */}
                  {issued && c.status !== "cancelled" && (
                    <div className="chq-funding-box">
                      <div className="chq-funding-head">
                        <span className="flex items-center gap-1.5 text-[length:var(--fs-xs)] font-bold">
                          {plan ? (
                            <>
                              <AssetLogo assetType="crypto" symbol={plan.assetSymbol} name={plan.assetSymbol} size={20} />
                              <span>
                                تأمین از فروش <bdi className="num" dir="ltr">{toFaDigits(plan.plannedSellQty)} {plan.assetSymbol}</bdi>
                              </span>
                            </>
                          ) : (
                            <>
                              <Icon name="swap" size={14} />
                              <span>مسیر تأمین وجه چک</span>
                            </>
                          )}
                        </span>
                        <span className="chq-funding-badge" data-status={c.fundingStatus}>
                          {CHEQUE_FUNDING_STATUS_LABEL[c.fundingStatus]}
                        </span>
                      </div>

                      {/* Visual 3-Node Liquidity Route: Stablecoin -> Exchange -> Issuing Bank */}
                      {plan && (
                        <div className="chq-route-strip" aria-label="مسیر تبدیل استیبل‌کوین به حساب دسته‌چک">
                          <span className="chq-route-node">
                            <AssetLogo assetType="crypto" symbol={plan.assetSymbol} name={plan.assetSymbol} size={18} />
                            <b className="num" dir="ltr">{toFaDigits(plan.plannedSellQty)} {plan.assetSymbol}</b>
                          </span>
                          <span className="chq-route-arrow" aria-hidden="true">←</span>
                          <span className="chq-route-node">
                            {exchangeLogo ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={exchangeLogo} alt="" width={16} height={16} className="rounded" />
                            ) : (
                              <Icon name="swap" size={13} />
                            )}
                            <span className="truncate">{plan.sourceVenueName || "صرافی / تومان"}</span>
                          </span>
                          <span className="chq-route-arrow" aria-hidden="true">←</span>
                          <span className="chq-route-node">
                            {bankTheme.logoPath ? (
                              <BankLogo name={bankDisplayName} size={18} />
                            ) : (
                              <Icon name="landmark" size={13} />
                            )}
                            <span className="truncate">{bankDisplayName || "حساب چک"}</span>
                          </span>
                        </div>
                      )}

                      {/* 4-Step Connected Visual Stepper */}
                      <ol className="chq-steps" aria-label="مراحل تأمین وجه و پاس‌شدن چک">
                        <li data-done={step1Done || undefined}>
                          <span className="chq-step-dot">{step1Done ? "✓" : "۱"}</span>
                          <span>برنامه‌ریزی</span>
                        </li>
                        <li data-done={step2Done || undefined}>
                          <span className="chq-step-dot">{step2Done ? "✓" : "۲"}</span>
                          <span>فروش ارز</span>
                        </li>
                        <li data-done={step3Done || undefined}>
                          <span className="chq-step-dot">{step3Done ? "✓" : "۳"}</span>
                          <span>انتقال بانک</span>
                        </li>
                        <li data-done={step4Done || undefined}>
                          <span className="chq-step-dot">{step4Done ? "✓" : "۴"}</span>
                          <span>پاس‌شدن</span>
                        </li>
                      </ol>

                      {/* Linked Traceability Links */}
                      {(c.saleEntryId || c.transferEntryId || c.clearedEntryId) && (
                        <div className="chq-trace-row">
                          {c.saleEntryId && (
                            <Link href={`/transactions/receipt?id=${c.saleEntryId}`} className="chq-trace-link">
                              <Icon name="swap" size={12} />
                              <span>
                                سند فروش {c.saleEntryDate ? formatJalaliIso(c.saleEntryDate) : ""}
                                {c.saleEntryAmountToman ? ` · ${toman(c.saleEntryAmountToman)}` : ""}
                              </span>
                            </Link>
                          )}
                          {c.transferEntryId && (
                            <Link href={`/transactions/receipt?id=${c.transferEntryId}`} className="chq-trace-link">
                              <Icon name="arrow-left" size={12} />
                              <span>
                                انتقال بانکی {c.transferEntryDate ? formatJalaliIso(c.transferEntryDate) : ""}
                                {c.transferEntryAmountToman ? ` · ${toman(c.transferEntryAmountToman)}` : ""}
                              </span>
                            </Link>
                          )}
                          {c.clearedEntryId && (
                            <Link href={`/transactions/receipt?id=${c.clearedEntryId}`} className="chq-trace-link" data-tone="pos">
                              <Icon name="receipt" size={12} />
                              <span>
                                رسید پاس‌شدن {c.clearedDate ? formatJalaliIso(c.clearedDate) : ""}
                              </span>
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {c.note && <p className="chq-note">{c.note}</p>}

                  {/* Card Footer Actions */}
                  <div className="chq-card-foot">
                    <div className="flex flex-wrap items-center gap-2">
                      {stageEditable && (
                        <button
                          type="button"
                          className="sayad-edit-btn"
                          style={{
                            ["--st-bg" as string]: stageMeta.bg,
                            ["--st-soft" as string]: stageMeta.soft,
                            ["--st-border" as string]: stageMeta.border,
                            ["--st-ink" as string]: stageMeta.ink,
                          }}
                          onClick={() => setStageCheque(c)}
                        >
                          <Icon name="shield" size={14} />
                          <span>تغییر وضعیت صیاد</span>
                        </button>
                      )}

                      {issued && (c.status === "pending" || c.status === "bounced") && (
                        <button
                          type="button"
                          className="btn btn-soft !min-h-11 !px-3.5 text-[length:var(--fs-xs)]"
                          onClick={() => setFundingCheque(c)}
                        >
                          <Icon name="swap" size={14} />
                          {plan ? "مدیریت تأمین وجه" : "برنامه تأمین وجه (USDT/USDC)"}
                        </button>
                      )}

                      {c.status === "cleared" && c.clearedEntryId && (
                        <Link
                          href={`/transactions/receipt?id=${c.clearedEntryId}`}
                          className="btn btn-soft !min-h-11 !px-3.5 text-[length:var(--fs-xs)]"
                        >
                          <Icon name="receipt" size={14} />
                          مشاهده رسید
                        </Link>
                      )}

                      <ChequeRowActions id={c.id} status={c.status} clearHref={clearHref(c)} />
                    </div>

                    <details className="cheque-history">
                      <summary>تاریخچه</summary>
                      <Timeline
                        label={`تاریخچهٔ چک ${issued ? "در وجه" : "از"} ${c.counterparty}`}
                        items={chequeEvents(c, today)}
                      />
                    </details>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Stablecoin Funding Plan Sheet */}
      <ChequeFundingPlanSheet
        key={fundingCheque?.id ?? "closed"}
        open={Boolean(fundingCheque)}
        onClose={() => setFundingCheque(null)}
        cheque={fundingCheque}
        clearHref={fundingCheque ? clearHref(fundingCheque) : "/new"}
        liquidity={liquidity}
        accountBalances={accountBalances}
        candidateEntries={candidateEntries}
      />

      {/* Hybrid Down Payment + Multi-Cheque Purchase Sheet */}
      <HybridChequePurchaseSheet
        open={hybridOpen}
        onClose={() => setHybridOpen(false)}
        today={today}
        liquidity={liquidity}
      />

      {/* Sayad Registration Stage Update Sheet */}
      <SayadStageUpdateSheet
        key={stageCheque?.id ?? "closed"}
        open={Boolean(stageCheque)}
        onClose={() => setStageCheque(null)}
        cheque={
          stageCheque
            ? {
                id: stageCheque.id,
                counterparty: stageCheque.counterparty,
                direction: stageCheque.direction,
                amountToman: stageCheque.amountToman,
                dueDate: stageCheque.dueDate,
                bankLabel: resolveChequeBankLabel(stageCheque),
                hasBankLogo: Boolean(getBankTheme(resolveChequeBankLabel(stageCheque)).logoPath),
                sayadStage: stageCheque.sayadStage,
              }
            : null
        }
      />
    </div>
  );
}
