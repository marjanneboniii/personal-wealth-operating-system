"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import Sheet from "./Sheet";
import Icon, { type IconName } from "./Icon";
import { foldPersian } from "@/features/funds/search";
import { faCount } from "@/lib/format";

export type CatalogOption = { id: string; label: string; detail?: string; searchText?: string; mark?: ReactNode };

/** Catalogue selection only. Search narrows existing options; it never creates a name. */
export default function CatalogPicker({
  label,
  options,
  value,
  onSelect,
  disabled = false,
  required = false,
  emptyText = "گزینه‌ای در فهرست موجود نیست.",
  placeholder,
  showAll = false,
  defaultIcon = "wallet",
  variant = "default",
}: {
  label: string;
  options: CatalogOption[];
  value?: string;
  onSelect: (id: string) => void;
  disabled?: boolean;
  required?: boolean;
  emptyText?: string;
  placeholder?: string;
  showAll?: boolean;
  defaultIcon?: IconName;
  variant?: "default" | "filter";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(32);
  const selected = options.find((option) => option.id === value);
  const isFilterActive = variant === "filter" && Boolean(value && value !== "all");
  const matches = useMemo(() => {
    const tokens = query.split(/\s+/).map(foldPersian).filter(Boolean);
    return options.filter((option) =>
      tokens.every((token) => foldPersian(`${option.label} ${option.detail ?? ""} ${option.searchText ?? ""}`).includes(token)),
    );
  }, [options, query]);

  return (
    <div className="catalog-control" data-variant={variant}>
      {variant !== "filter" && (
        <span className="label" id={`${id}-label`}>
          {label}
          {required && (
            <span className="req" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </span>
      )}
      <button
        type="button"
        className="catalog-trigger"
        data-variant={variant}
        data-selected={variant === "filter" ? (isFilterActive ? "true" : "false") : selected ? "true" : "false"}
        disabled={disabled}
        aria-labelledby={variant === "filter" ? `${id}-label ${id}-value` : `${id}-label ${id}-value`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setQuery("");
          setLimit(32);
          setOpen(true);
        }}
      >
        <span className="catalog-mark">{selected?.mark ?? <Icon name={defaultIcon} size={17} />}</span>
        <span className="catalog-copy">
          {variant === "filter" && (
            <span className="catalog-filter-kicker" id={`${id}-label`}>
              {label}
            </span>
          )}
          <b id={`${id}-value`}>{selected?.label ?? placeholder ?? "انتخاب از فهرست"}</b>
          {variant !== "filter" && selected?.detail && <small>{selected.detail}</small>}
        </span>
        <span className="catalog-chev" aria-hidden="true">
          <Icon name="chevronDown" size={16} />
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label} wide>
        <div className="catalog-panel" dir="rtl">
          <div className="catalog-search-wrap">
            <label className="catalog-search">
              <Icon name="search" size={17} />
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(32);
                }}
                placeholder={`جست‌وجو در ${label}…`}
                aria-label={`جست‌وجو در ${label}`}
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  className="catalog-search-clear"
                  aria-label="پاک کردن جست‌وجو"
                  onClick={() => {
                    setQuery("");
                    setLimit(32);
                  }}
                >
                  <Icon name="x" size={14} />
                </button>
              )}
            </label>
            <span className="catalog-count-pill num" role="status">
              {faCount(matches.length)} مورد
            </span>
          </div>
          <div className="catalog-options" role="group" aria-label={`گزینه‌های ${label}`}>
            {matches.slice(0, showAll ? undefined : limit).map((option) => (
              <button
                key={option.id}
                type="button"
                className="catalog-option"
                aria-pressed={value === option.id}
                onClick={() => {
                  onSelect(option.id);
                  setOpen(false);
                }}
              >
                {option.mark && <span className="catalog-mark">{option.mark}</span>}
                <span className="catalog-copy">
                  <b>{option.label}</b>
                  {option.detail && <small>{option.detail}</small>}
                </span>
                <span className="catalog-opt-check" aria-hidden="true">
                  <Icon name={value === option.id ? "check" : "plus"} size={15} />
                </span>
              </button>
            ))}
          </div>
          {!matches.length && (
            <p className="expense-note" role="status">
              {query ? "گزینه‌ای با این نام پیدا نشد؛ جست‌وجو را تغییر دهید." : emptyText}
            </p>
          )}
          {!showAll && matches.length > limit && (
            <button type="button" className="btn btn-ghost w-full" onClick={() => setLimit((n) => n + 32)}>
              نمایش گزینه‌های بیشتر
            </button>
          )}
        </div>
      </Sheet>
    </div>
  );
}
