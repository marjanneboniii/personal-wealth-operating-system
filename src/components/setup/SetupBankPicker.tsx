"use client";

import { useId, useState, type CSSProperties } from "react";
import Image from "next/image";
import Icon from "@/components/ui/Icon";
import Sheet from "@/components/ui/Sheet";
import { currencyLabel, faCount } from "@/lib/format";
import {
  SETUP_BANKS,
  searchSetupBanks,
  type SetupBankCategory,
  type SetupBankOption,
} from "@/features/setup/bankCatalog";

type PickerFilter = "all" | "banks" | "payment_services";

const GROUP_META: Array<{
  key: SetupBankCategory;
  section: Exclude<PickerFilter, "all">;
  title: string;
  tone: string;
}> = [
  { key: "ir_bank", section: "banks", title: "بانک‌های ایرانی", tone: "#0f8a7c" },
  {
    key: "intl_bank",
    section: "banks",
    title: "بانک‌ها و مؤسسات بانکی بین‌المللی",
    tone: "#2563eb",
  },
  {
    key: "payment_institution",
    section: "payment_services",
    title: "مؤسسات پرداخت",
    tone: "#0b2a4a",
  },
  {
    key: "intl_card",
    section: "payment_services",
    title: "کارت‌های پرداخت بین‌المللی",
    tone: "#7c3aed",
  },
  {
    key: "intl_service",
    section: "payment_services",
    title: "سرویس‌های پرداخت بین‌المللی",
    tone: "#0891b2",
  },
];

function BankLogo({ bank, size = 36 }: { bank: SetupBankOption; size?: number }) {
  return (
    <span
      className="setup-bank-picker-logoWrap acct-composed-mark"
      style={{ width: size, height: size, position: "relative" }}
    >
      <Image
        className="setup-bank-picker-logo"
        src={bank.logo}
        alt=""
        width={size}
        height={size}
      />
      {bank.networkLogo && (
        <span className="acct-composed-sub" aria-hidden="true">
          <Image src={bank.networkLogo} alt="" width={16} height={16} />
        </span>
      )}
    </span>
  );
}

export default function SetupBankPicker({
  value,
  onSelect,
}: {
  value: string;
  onSelect: (bank: SetupBankOption) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PickerFilter>("all");

  const selected = SETUP_BANKS.find((bank) => bank.value === value);
  const matched = searchSetupBanks(query);
  const bankItems = matched.filter((b) => b.category === "ir_bank" || b.category === "intl_bank");
  const paymentItems = matched.filter(
    (b) =>
      b.category === "payment_institution" ||
      b.category === "intl_card" ||
      b.category === "intl_service",
  );

  const tabs: Array<{ id: PickerFilter; label: string; count: number; tone: string }> = [
    { id: "all", label: "همه", count: matched.length, tone: "#0f8a7c" },
    { id: "banks", label: "بانک‌ها", count: bankItems.length, tone: "#2563eb" },
    {
      id: "payment_services",
      label: "مؤسسات پرداخت و سرویس‌ها",
      count: paymentItems.length,
      tone: "#7c3aed",
    },
  ];

  const groups = GROUP_META.map((meta) => ({
    ...meta,
    items: matched.filter((b) => b.category === meta.key),
  })).filter((g) => (filter === "all" || g.section === filter) && g.items.length > 0);

  const visibleCount = groups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <>
      <span className="label" id={`${id}-label`}>
        بانک، مؤسسه یا سرویس پرداخت
      </span>
      <button
        type="button"
        className="setup-bank-picker-trigger"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setQuery("");
          setFilter("all");
          setOpen(true);
        }}
      >
        {selected ? (
          <BankLogo bank={selected} />
        ) : (
          <span className="setup-bank-picker-placeholder">
            <Icon name="card" size={22} />
          </span>
        )}
        <span className="setup-bank-picker-triggerText">
          <b id={`${id}-value`}>{selected ? (selected.optionLabel ?? selected.name) : "انتخاب بانک یا مؤسسه پرداخت"}</b>
          <small>
            {selected
              ? `ارز حساب: ${currencyLabel(selected.currency ?? (selected.foreign ? "USD" : "IRT"))} · برای تغییر، لمس کنید`
              : "بانک‌های ایرانی و بین‌المللی، مؤسسات و سرویس‌های پرداخت"}
          </small>
        </span>
        <Icon name="chevronDown" size={18} />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="انتخاب بانک یا مؤسسه پرداخت" wide>
        <div className="setup-bank-picker-picker" dir="rtl">
          <div className="setup-bank-picker-searchArea">
            <label className="setup-bank-picker-search">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="جست‌وجوی بانک، مؤسسه یا سرویس…"
                aria-label="جست‌وجوی بانک، مؤسسه یا سرویس"
              />
              {query && (
                <button
                  type="button"
                  className="setup-bank-picker-clear"
                  aria-label="پاک کردن جست‌وجو"
                  onClick={() => setQuery("")}
                >
                  <Icon name="x" size={14} />
                </button>
              )}
            </label>

            <div className="setup-bank-picker-tabs" role="tablist" aria-label="دسته‌بندی">
              {tabs.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-active={active ? "true" : "false"}
                    className="setup-bank-picker-tab"
                    style={{ ["--tab-tone" as string]: tab.tone } as CSSProperties}
                    onClick={() => setFilter(tab.id)}
                  >
                    <span>{tab.label}</span>
                    <span className="setup-bank-picker-tabCount num">{faCount(tab.count)}</span>
                  </button>
                );
              })}
            </div>

            <div className="setup-bank-picker-metaRow">
              <p className="setup-bank-picker-count" role="status">
                {faCount(visibleCount)} مورد
              </p>
            </div>
          </div>

          {groups.map((group) => (
            <section
              key={group.key}
              className="setup-bank-picker-group"
              style={{ ["--grp-tone" as string]: group.tone } as CSSProperties}
            >
              <div className="setup-bank-picker-groupHead">
                <p className="setup-bank-picker-groupTitle">{group.title}</p>
              </div>
              <div className="setup-bank-picker-grid" role="group" aria-label={group.title}>
                {group.items.map((bank) => {
                  const isSelected = value === bank.value;
                  return (
                    <button
                      key={bank.value}
                      type="button"
                      className="setup-bank-picker-option"
                      aria-pressed={isSelected}
                      style={{ ["--opt-tone" as string]: group.tone } as CSSProperties}
                      onClick={() => {
                        onSelect(bank);
                        setOpen(false);
                      }}
                    >
                      <BankLogo bank={bank} />
                      <span className="setup-bank-picker-optCopy">
                        <span className="setup-bank-picker-optName">{bank.optionLabel ?? bank.name}</span>
                      </span>
                      {isSelected && (
                        <span className="setup-bank-picker-check" aria-hidden="true">
                          <Icon name="check" size={14} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          {visibleCount === 0 && (
            <div className="setup-bank-picker-empty">
              <Icon name="search" size={26} />
              <b>موردی با این نام پیدا نشد</b>
              <span>نام کوتاه‌تر را جست‌وجو کنید یا همه موارد را ببینید.</span>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                نمایش همه
              </button>
            </div>
          )}
        </div>
      </Sheet>
    </>
  );
}
