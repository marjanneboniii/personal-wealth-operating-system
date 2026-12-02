"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import DateTile from "@/components/ui/DateTile";
import AssetLogo from "@/components/ui/AssetLogo";
import { BankLogo, getBankLogo } from "@/components/ui/IranLogo";
import Icon from "@/components/ui/Icon";
import {
  JALALI_MONTHS,
  faCount,
  formatDaysUntil,
  formatJalaliIso,
  formatMoney,
  toFaDigits,
  toJalali,
} from "@/lib/format";

export type ObligationScheduleItem = {
  id: string;
  title: string;
  date: string;
  amountToman: string;
  amountDisplay: string;
  kind: string;
  categoryKey: "installment" | "cheque" | "other";
  detail: string | null;
  daysLeft: number;
  countdownText?: string;
  late: boolean;
  soon: boolean;
  isCheque: boolean;
  bankName: string | null;
  fundingStatus: string | null;
  fundingStatusLabel: string | null;
  fundingAsset: "USDT" | "USDC" | null;
  fundingQty: string | null;
  href: string | null;
};

type MonthGroup = {
  key: string;
  label: string;
  isOverdue?: boolean;
  items: ObligationScheduleItem[];
  totalToman: number;
};

function jalaliMonthKey(iso: string): { key: string; label: string } {
  const j = toJalali(iso);
  const mName = JALALI_MONTHS[j.m - 1] ?? String(j.m);
  return {
    key: `${j.y}-${String(j.m).padStart(2, "0")}`,
    label: `${mName} ${toFaDigits(String(j.y))}`,
  };
}

function compactToman(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "۰ تومان";
  if (n >= 1_000_000_000) {
    const v = (n / 1_000_000_000).toFixed(n % 1_000_000_000 === 0 ? 0 : 1).replace(/\.0$/, "");
    return `${toFaDigits(v)} میلیارد`;
  }
  if (n >= 1_000_000) {
    const v = (n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1).replace(/\.0$/, "");
    return `${toFaDigits(v)} میلیون`;
  }
  if (n >= 1_000) {
    return `${toFaDigits(String(Math.round(n / 1_000)))} هزار`;
  }
  return formatMoney(String(Math.round(n)), "IRT");
}

function toneOf(item: ObligationScheduleItem): "late" | "soon" | "cheque" | "installment" | "other" {
  if (item.late) return "late";
  if (item.soon) return "soon";
  if (item.isCheque) return "cheque";
  if (item.categoryKey === "installment") return "installment";
  return "other";
}

function ObligationTile({ item }: { item: ObligationScheduleItem }) {
  const tone = toneOf(item);
  const hasBankLogo = Boolean(item.bankName && getBankLogo(item.bankName));

  return (
    <li className="oblt-card" data-tone={tone}>
      <div className="oblt-card-top">
        <DateTile iso={item.date} size="sm" className="oblt-date-tile" />
        <div className="oblt-card-info">
          <div className="oblt-card-title-row">
            {hasBankLogo && <BankLogo name={item.bankName!} size={20} />}
            <h3 className="oblt-card-title">{item.title}</h3>
          </div>
          <div className="oblt-card-meta">
            <span className="oblt-kind-pill" data-tone={tone}>
              {item.kind}
            </span>
            <span className="sr-only">{formatJalaliIso(item.date)}</span>
            {item.detail && <span className="oblt-detail">{item.detail}</span>}
          </div>
        </div>
      </div>

      {item.isCheque && (item.fundingStatusLabel || (item.fundingAsset && item.fundingQty)) && (
        <div className="oblt-cheque-strip">
          {item.fundingStatusLabel && (
            <span className="chq-funding-badge" data-status={item.fundingStatus ?? undefined}>
              {item.fundingStatusLabel}
            </span>
          )}
          {item.fundingAsset && item.fundingQty && (
            <span className="oblt-funding-asset">
              <AssetLogo assetType="crypto" symbol={item.fundingAsset} name={item.fundingAsset} size={15} />
              <bdi className="num" dir="ltr">
                {toFaDigits(item.fundingQty)} {item.fundingAsset}
              </bdi>
            </span>
          )}
          <Link href="/debts/cheques" className="oblt-cheque-link">
            مدیریت وجه
            <Icon name="chevronLeft" size={13} />
          </Link>
        </div>
      )}

      <div className="oblt-card-foot">
        <span className="oblt-amount num money-nowrap" dir="rtl">
          {item.amountDisplay}
        </span>
        <span className="oblt-countdown" data-tone={tone}>
          {item.countdownText ?? formatDaysUntil(item.daysLeft)}
        </span>
      </div>
    </li>
  );
}

export default function ObligationsTimeline({ items }: { items: ObligationScheduleItem[] }) {
  const [kindFilter, setKindFilter] = useState<"all" | "installment" | "cheque" | "other">("all");

  const availableKinds = useMemo(() => {
    const counts = { installment: 0, cheque: 0, other: 0 };
    for (const item of items) counts[item.categoryKey]++;
    return counts;
  }, [items]);

  const distinctKindCount =
    (availableKinds.installment > 0 ? 1 : 0) +
    (availableKinds.cheque > 0 ? 1 : 0) +
    (availableKinds.other > 0 ? 1 : 0);

  const filteredItems = useMemo(
    () => (kindFilter === "all" ? items : items.filter((i) => i.categoryKey === kindFilter)),
    [items, kindFilter],
  );

  const monthGroups = useMemo<MonthGroup[]>(() => {
    const overdueItems: ObligationScheduleItem[] = [];
    const byMonth = new Map<string, MonthGroup>();

    for (const item of filteredItems) {
      const amt = Number(item.amountToman) || 0;
      if (item.late) {
        overdueItems.push(item);
        continue;
      }
      const { key, label } = jalaliMonthKey(item.date);
      const existing = byMonth.get(key);
      if (existing) {
        existing.items.push(item);
        existing.totalToman += amt;
      } else {
        byMonth.set(key, { key, label, items: [item], totalToman: amt });
      }
    }

    const groups: MonthGroup[] = [];
    if (overdueItems.length > 0) {
      groups.push({
        key: "overdue",
        label: "سررسید گذشته",
        isOverdue: true,
        items: overdueItems,
        totalToman: overdueItems.reduce((s, i) => s + (Number(i.amountToman) || 0), 0),
      });
    }
    for (const g of byMonth.values()) groups.push(g);
    return groups;
  }, [filteredItems]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => monthGroups[0]?.key ?? "all");

  const activeKey =
    selectedMonth === "all" || monthGroups.some((g) => g.key === selectedMonth)
      ? selectedMonth
      : (monthGroups[0]?.key ?? "all");



  return (
    <div className="oblt-wrap">
      {/* ── Optional Kind Filter (only if multiple types exist) ── */}
      {distinctKindCount > 1 && (
        <div className="oblt-kind-bar" role="tablist" aria-label="فیلتر نوع تعهد">
          <button
            type="button"
            role="tab"
            aria-selected={kindFilter === "all"}
            className="oblt-kind-tab"
            data-on={kindFilter === "all" || undefined}
            onClick={() => setKindFilter("all")}
          >
            همه
            <span className="num">{faCount(items.length)}</span>
          </button>
          {availableKinds.installment > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={kindFilter === "installment"}
              className="oblt-kind-tab"
              data-on={kindFilter === "installment" || undefined}
              onClick={() => setKindFilter("installment")}
            >
              اقساط
              <span className="num">{faCount(availableKinds.installment)}</span>
            </button>
          )}
          {availableKinds.cheque > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={kindFilter === "cheque"}
              className="oblt-kind-tab"
              data-on={kindFilter === "cheque" || undefined}
              onClick={() => setKindFilter("cheque")}
            >
              چک صیادی
              <span className="num">{faCount(availableKinds.cheque)}</span>
            </button>
          )}
          {availableKinds.other > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={kindFilter === "other"}
              className="oblt-kind-tab"
              data-on={kindFilter === "other" || undefined}
              onClick={() => setKindFilter("other")}
            >
              پرداخت و رویداد
              <span className="num">{faCount(availableKinds.other)}</span>
            </button>
          )}
        </div>
      )}

      {/* ── Jalali Month Selector Strip (prevents endless scrolling in PWA) ── */}
      {monthGroups.length > 1 && (
        <div className="oblt-months" role="tablist" aria-label="انتخاب ماه تعهدات">
          {monthGroups.map((g) => {
            const on = activeKey === g.key;
            return (
              <button
                key={g.key}
                type="button"
                role="tab"
                aria-selected={on}
                className="oblt-month-pill"
                data-on={on || undefined}
                data-overdue={g.isOverdue || undefined}
                onClick={() => setSelectedMonth(g.key)}
              >
                <span className="oblt-month-pill-top">
                  <b>{g.label}</b>
                  <span className="oblt-month-count num">{faCount(g.items.length)}</span>
                </span>
                <span className="oblt-month-sum num">{compactToman(g.totalToman)}</span>
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={activeKey === "all"}
            className="oblt-month-pill oblt-month-all"
            data-on={activeKey === "all" || undefined}
            onClick={() => setSelectedMonth("all")}
          >
            <span className="oblt-month-pill-top">
              <b>همه ماه‌ها</b>
              <span className="oblt-month-count num">{faCount(filteredItems.length)}</span>
            </span>
            <span className="oblt-month-sum">نمایش کامل</span>
          </button>
        </div>
      )}

      {/* ── Grouped Month Sections with Kashi 2.0 Tiles ── */}
      <div className="oblt-groups">
        {monthGroups.map((group) => {
          const isHidden = activeKey !== "all" && group.key !== activeKey;
          return (
            <section
              key={group.key}
              className="oblt-group"
              aria-label={group.label}
              hidden={isHidden}
            >
              <header className="oblt-group-head" data-overdue={group.isOverdue || undefined}>
                <div className="oblt-group-title">
                  <span className="oblt-group-dot" aria-hidden="true" />
                  <h3>{group.label}</h3>
                  <span className="oblt-group-count num">{faCount(group.items.length)} مورد</span>
                </div>
                <span className="oblt-group-total num money-nowrap" dir="rtl">
                  {formatMoney(String(Math.round(group.totalToman)), "IRT")}
                </span>
              </header>

              <ul className="oblt-grid" aria-label={`تعهدات ${group.label}`}>
                {group.items.map((item) => (
                  <ObligationTile key={item.id} item={item} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
