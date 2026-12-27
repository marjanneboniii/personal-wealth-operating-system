"use client";

import { useId, useState, type CSSProperties } from "react";
import Image from "next/image";
import Icon from "@/components/ui/Icon";
import Sheet from "@/components/ui/Sheet";
import { currencyLabel, faCount } from "@/lib/format";
import { SETUP_BANKS, searchSetupBanks, type SetupBankOption } from "@/features/setup/bankCatalog";

type PickerFilter = "all" | "iran" | "foreign_bank" | "card_pay";

const CARD_PAY_NAMES = new Set([
  "ویزا",
  "مستر کارت",
  "آمریکن اکسپرس",
  "پی پال",
  "پایونیر",
  "وایز",
  "رولوت",
]);

function bankCategory(bank: SetupBankOption): Exclude<PickerFilter, "all"> {
  if (!bank.foreign) return "iran";
  return CARD_PAY_NAMES.has(bank.name) ? "card_pay" : "foreign_bank";
}

function categoryTone(cat: Exclude<PickerFilter, "all">): string {
  if (cat === "iran") return "#0f8a7c";
  if (cat === "foreign_bank") return "#2563eb";
  return "#7c3aed";
}

function BankLogo({ bank }: { bank: SetupBankOption }) {
  return (
    <span className="setup-bank-picker-logoWrap">
      <Image className="setup-bank-picker-logo" src={bank.logo} alt="" width={36} height={36} />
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
  const iranAll = matched.filter((b) => bankCategory(b) === "iran");
  const foreignBankAll = matched.filter((b) => bankCategory(b) === "foreign_bank");
  const cardPayAll = matched.filter((b) => bankCategory(b) === "card_pay");

  const tabs: Array<{ id: PickerFilter; label: string; count: number; tone: string }> = [
    { id: "all", label: "همه", count: matched.length, tone: "#0f8a7c" },
    { id: "iran", label: "بانک‌های ایرانی", count: iranAll.length, tone: "#0f8a7c" },
    { id: "foreign_bank", label: "بانک‌های خارجی و عربی", count: foreignBankAll.length, tone: "#2563eb" },
    { id: "card_pay", label: "کارت و پرداخت", count: cardPayAll.length, tone: "#7c3aed" },
  ];

  const groups: Array<{
    key: Exclude<PickerFilter, "all">;
    title: string;
    badge: string;
    items: SetupBankOption[];
  }> = [
    { key: "iran", title: "بانک‌ها و مؤسسات ایرانی", badge: "تومان", items: iranAll },
    { key: "foreign_bank", title: "بانک‌های خارجی و عربی", badge: "ارز اختصاصی", items: foreignBankAll },
    { key: "card_pay", title: "کارت‌ها و سرویس‌های پرداخت", badge: "دلار", items: cardPayAll },
  ].filter((g) => (filter === "all" || filter === g.key) && g.items.length > 0) as Array<{
    key: Exclude<PickerFilter, "all">;
    title: string;
    badge: string;
    items: SetupBankOption[];
  }>;

  const visibleCount = groups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <>
      <span className="label" id={`${id}-label`}>
        بانک، کارت یا سرویس پرداخت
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
          <b id={`${id}-value`}>{selected?.name ?? "بانک یا سرویس را انتخاب کنید"}</b>
          <small>
            {selected
              ? `ارز حساب: ${currencyLabel(selected.currency ?? (selected.foreign ? "USD" : "IRT"))} · برای تغییر، لمس کنید`
              : "انتخاب از فهرست کامل بانک‌های ایرانی و خارجی"}
          </small>
        </span>
        <Icon name="chevronDown" size={18} />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="انتخاب بانک، کارت یا سرویس پرداخت" wide>
        <div className="setup-bank-picker-picker" dir="rtl">
          <div className="setup-bank-picker-searchArea">
            <p className="setup-bank-picker-intro">
              بانک ایرانی، بانک خارجی و عربی، یا کارت و سرویس پرداخت خود را پیدا کنید و با یک لمس انتخاب کنید.
            </p>
            <label className="setup-bank-picker-search">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="جست‌وجوی بانک، کارت یا سرویس…"
                aria-label="جست‌وجوی بانک، کارت یا سرویس"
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

            <div className="setup-bank-picker-tabs" role="tablist" aria-label="دسته‌بندی بانک‌ها">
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

          {groups.map((group) => {
            const tone = categoryTone(group.key);
            return (
              <section
                key={group.key}
                className="setup-bank-picker-group"
                style={{ ["--grp-tone" as string]: tone } as CSSProperties}
              >
                <div className="setup-bank-picker-groupHead">
                  <p className="setup-bank-picker-groupTitle">{group.title}</p>
                  <span className="setup-bank-picker-groupBadge">{group.badge}</span>
                </div>
                <div className="setup-bank-picker-grid" role="group" aria-label={group.title}>
                  {group.items.map((bank) => {
                    const isSelected = value === bank.value;
                    const cur = bank.currency ?? (bank.foreign ? "USD" : "IRT");
                    return (
                      <button
                        key={bank.value}
                        type="button"
                        className="setup-bank-picker-option"
                        aria-pressed={isSelected}
                        style={{ ["--opt-tone" as string]: tone } as CSSProperties}
                        onClick={() => {
                          onSelect(bank);
                          setOpen(false);
                        }}
                      >
                        <BankLogo bank={bank} />
                        <span className="setup-bank-picker-optCopy">
                          <span className="setup-bank-picker-optName">{bank.name}</span>
                          <span className="setup-bank-picker-optCur">{currencyLabel(cur)}</span>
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
            );
          })}

          {visibleCount === 0 && (
            <div className="setup-bank-picker-empty">
              <Icon name="search" size={26} />
              <b>بانکی با این نام پیدا نشد</b>
              <span>نام کوتاه‌تر را جست‌وجو کنید یا همهٔ بانک‌ها را ببینید.</span>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                نمایش همهٔ بانک‌ها
              </button>
            </div>
          )}
        </div>
      </Sheet>
    </>
  );
}
