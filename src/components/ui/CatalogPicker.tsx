"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import Sheet from "./Sheet";
import Icon, { type IconName } from "./Icon";
import { foldPersian } from "@/features/funds/search";
import { faCount } from "@/lib/format";

export type CatalogOption = { id: string; label: string; detail?: string; searchText?: string; mark?: ReactNode };

/** Catalogue selection only. Search narrows existing options; it never creates a name. */
export default function CatalogPicker({ label, options, value, onSelect, disabled = false, emptyText = "گزینه‌ای در فهرست موجود نیست.", placeholder, showAll = false, defaultIcon = "wallet" }: {
  label: string; options: CatalogOption[]; value?: string; onSelect: (id: string) => void;
  disabled?: boolean; emptyText?: string; placeholder?: string; showAll?: boolean; defaultIcon?: IconName;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(24);
  const selected = options.find(option => option.id === value);
  const matches = useMemo(() => {
    const tokens = query.split(/\s+/).map(foldPersian).filter(Boolean);
    return options.filter(option => tokens.every(token => foldPersian(`${option.label} ${option.detail ?? ""} ${option.searchText ?? ""}`).includes(token)));
  }, [options, query]);
  return <div className="catalog-control">
    <span className="label" id={`${id}-label`}>{label}</span>
    <button type="button" className="catalog-trigger" disabled={disabled} aria-labelledby={`${id}-label ${id}-value`} aria-haspopup="dialog" aria-expanded={open} onClick={() => {setQuery("");setLimit(24);setOpen(true);}}>
      <span className="catalog-mark">{selected?.mark ?? <Icon name={defaultIcon} size={18} />}</span>
      <span className="catalog-copy">
        <b id={`${id}-value`}>{selected?.label ?? placeholder ?? "انتخاب از فهرست"}</b>
        {selected?.detail && <small>{selected.detail}</small>}
      </span>
      <span className="catalog-chev" aria-hidden="true"><Icon name="chevronDown" size={16} /></span>
    </button>
    <Sheet open={open} onClose={() => setOpen(false)} title={label} wide>
      <div className="catalog-panel" dir="rtl">
        <div className="catalog-search-wrap">
          <label className="catalog-search">
            <Icon name="search" size={18} />
            <input type="search" value={query} onChange={event => {setQuery(event.target.value);setLimit(24);}} placeholder="جست‌وجو در فهرست…" aria-label={`جست‌وجو در ${label}`} autoFocus />
            {query && (
              <button type="button" className="catalog-search-clear" aria-label="پاک کردن جست‌وجو" onClick={() => {setQuery("");setLimit(24);}}>
                <Icon name="x" size={14} />
              </button>
            )}
          </label>
          <span className="catalog-count-pill num" role="status">{faCount(matches.length)} مورد</span>
        </div>
        <div className="catalog-options" role="group" aria-label={`گزینه‌های ${label}`}>
          {matches.slice(0, showAll ? undefined : limit).map(option => (
            <button key={option.id} type="button" className="catalog-option" aria-pressed={value === option.id} onClick={() => {onSelect(option.id);setOpen(false);}}>
              {option.mark && <span className="catalog-mark">{option.mark}</span>}
              <span className="catalog-copy"><b>{option.label}</b>{option.detail && <small>{option.detail}</small>}</span>
              <span className="catalog-opt-check" aria-hidden="true"><Icon name={value === option.id ? "check" : "plus"} size={15} /></span>
            </button>
          ))}
        </div>
        {!matches.length && <p className="expense-note" role="status">{query ? "گزینه‌ای با این نام پیدا نشد؛ جست‌وجو را تغییر دهید." : emptyText}</p>}
        {!showAll && matches.length > limit && <button type="button" className="btn btn-ghost w-full" onClick={() => setLimit(n => n + 24)}>نمایش گزینه‌های بیشتر</button>}
      </div>
    </Sheet>
  </div>;
}
