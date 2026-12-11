"use client";

import { useState, type ReactNode, type RefObject } from "react";
import AmountRange, { type AmountRangeProps } from "@/components/ui/AmountRange";
import Icon from "@/components/ui/Icon";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { toFaDigits } from "@/lib/format";

export interface FilterSelectOption {
  value: string;
  label: string;
}

export interface FilterSelectGroup {
  label: string;
  options: FilterSelectOption[];
}

export interface FilterSelectField {
  key: string;
  label: string;
  value: string;
  options?: FilterSelectOption[];
  groups?: FilterSelectGroup[];
  placeholder?: string;
  maxWidthClass?: string;
  onChange: (value: string) => void;
}

export interface FilterChip {
  key: string;
  label: string;
  active: boolean;
  onToggle?: () => void;
  onClick?: () => void;
}

export interface FilterDateRangeField {
  label?: string;
  from: string;
  to: string;
  onFromChange: (iso: string) => void;
  onToChange: (iso: string) => void;
  onClear?: () => void;
}

export type FilterAmountRangeField = Omit<AmountRangeProps, "className"> & {
  isActive?: boolean;
};

export interface AdvancedFilterProps {
  /** رفرنس ورودی جستجو */
  searchRef?: RefObject<HTMLInputElement | null>;
  /** ورودی جستجو (در صورت نیاز) */
  search?: {
    value: string;
    onChange: (val: string) => void;
    placeholder?: string;
    ariaLabel?: string;
    isSearching?: boolean;
  };
  /** فیلترهای انتخابی (Select) */
  selects?: FilterSelectField[];
  /** بازه تاریخ شمسی دلخواه (از تاریخ تا تاریخ) */
  dateRange?: FilterDateRangeField;
  /** بازه مبلغ */
  amountRange?: FilterAmountRangeField;
  /** برچسب‌های سریع (Chips) */
  chips?: FilterChip[];
  /** آیا فیلتری فعال است */
  isFiltered?: boolean;
  /** دکمه پاک‌سازی همه‌چیز */
  onClear?: () => void;
  /** نام جایگزین دکمه پاک‌سازی */
  onClearAll?: () => void;
  /** محتوای اضافه در انتهای ردیف اول */
  extraActions?: ReactNode;
  className?: string;
}

/**
 * AdvancedFilter — نوار فیلتر جامع برای جداول و فهرست‌های تراکنش با طراحی رنگی و تفکیک‌شده کاشی ۲.۰
 */
export default function AdvancedFilter({
  searchRef,
  search,
  selects = [],
  dateRange,
  amountRange,
  chips = [],
  isFiltered,
  onClear,
  onClearAll,
  extraActions,
  className = "",
}: AdvancedFilterProps) {
  const [expanded, setExpanded] = useState(false);

  const hasDateActive = Boolean(dateRange && (dateRange.from || dateRange.to));
  const hasAmountActive = Boolean(amountRange && amountRange.isActive);

  const activeCount =
    selects.filter((s) => Boolean(s.value && s.value !== s.placeholder)).length +
    chips.filter((c) => c.active).length +
    (search?.value ? 1 : 0) +
    (hasDateActive ? 1 : 0) +
    (hasAmountActive ? 1 : 0);

  const clearHandler = onClearAll ?? onClear;
  const showClear = Boolean(clearHandler && (isFiltered || activeCount > 0));
  const hasCollapsible = Boolean(selects.length > 0 || dateRange || amountRange || chips.length > 0);
  const amountRangeProps = amountRange
    ? (() => {
        const { isActive: _isActive, ...rest } = amountRange;
        return rest;
      })()
    : null;

  return (
    <div className={`advanced-filter ${className}`} dir="rtl">
      {/* ردیف اصلی: جستجو + دکمه فیلترها */}
      <div className="advanced-filter-row">
        {search && (
          <div className="advanced-filter-search">
            <span className="advanced-filter-search-icon" aria-hidden="true">
              <Icon name="search" size={16} />
            </span>
            <input
              ref={searchRef}
              type="search"
              value={search.value}
              onChange={(e) => search.onChange(e.target.value)}
              placeholder={search.placeholder ?? "جستجو در عنوان، مبلغ یا دسته‌بندی…"}
              aria-label={search.ariaLabel ?? search.placeholder ?? "جستجو"}
              className="field advanced-filter-search-input"
            />
            {search.value && (
              <button
                type="button"
                onClick={() => search.onChange("")}
                className="advanced-filter-search-clear"
                aria-label="پاک‌کردن جستجو"
              >
                <Icon name="x" size={14} />
              </button>
            )}
          </div>
        )}

        {hasCollapsible && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className={`advanced-filter-trigger ${expanded || activeCount > 0 ? "is-active" : ""}`}
          >
            <Icon name="filter" size={15} />
            <span>فیلترها</span>
            {activeCount > 0 && (
              <span className="advanced-filter-badge num">{toFaDigits(String(activeCount))}</span>
            )}
            <span className={`advanced-filter-trigger-chev ${expanded ? "is-open" : ""}`} aria-hidden="true">
              <Icon name="chevronDown" size={14} />
            </span>
          </button>
        )}

        {showClear && (
          <button type="button" onClick={clearHandler} className="advanced-filter-clear-btn">
            <Icon name="x" size={14} />
            <span>پاک‌سازی همه</span>
          </button>
        )}

        {extraActions}
      </div>

      {/* پنل فیلترهای پیشرفته */}
      {expanded && hasCollapsible && (
        <div className="advanced-filter-panel sheet-in">
          {selects.length > 0 && (
            <div className="advanced-filter-selects">
              {selects.map((f) => {
                const isFieldActive = Boolean(f.value && f.value !== f.placeholder);
                return (
                  <div
                    key={f.key}
                    className="advanced-filter-field"
                    data-key={f.key}
                    data-active={isFieldActive ? "true" : undefined}
                  >
                    <label className="advanced-filter-field-label" htmlFor={`af-${f.key}`}>
                      {f.label}
                    </label>
                    <div className="advanced-filter-select-wrap">
                      <select
                        id={`af-${f.key}`}
                        value={f.value}
                        onChange={(e) => f.onChange(e.target.value)}
                        aria-label={f.label}
                        className="advanced-filter-select"
                      >
                        {f.placeholder && <option value="">{f.placeholder}</option>}
                        {f.groups
                          ? f.groups.map((grp) => (
                              <optgroup key={grp.label} label={grp.label}>
                                {grp.options.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </optgroup>
                            ))
                          : f.options?.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                      </select>
                      <span className="advanced-filter-select-chevron" aria-hidden="true">
                        <Icon name="chevronDown" size={14} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {dateRange && (
            <div className="advanced-filter-date-card" data-active={hasDateActive ? "true" : undefined}>
              <div className="advanced-filter-date-head">
                <span className="advanced-filter-date-title">
                  <Icon name="calendar" size={15} />
                  <span>{dateRange.label ?? "بازه تاریخ دلخواه (شمسی)"}</span>
                </span>
                {hasDateActive && dateRange.onClear && (
                  <button
                    type="button"
                    onClick={dateRange.onClear}
                    className="advanced-filter-date-clear"
                  >
                    <Icon name="x" size={12} />
                    <span>پاک‌کردن تاریخ</span>
                  </button>
                )}
              </div>
              <div className="advanced-filter-date-grid">
                <div className="advanced-filter-date-field">
                  <span className="advanced-filter-date-label">از تاریخ</span>
                  <JalaliDatePicker
                    value={dateRange.from}
                    onChange={dateRange.onFromChange}
                    showGregorian={false}
                    ariaLabel="از تاریخ"
                  />
                </div>
                <div className="advanced-filter-date-field">
                  <span className="advanced-filter-date-label">تا تاریخ</span>
                  <JalaliDatePicker
                    value={dateRange.to}
                    onChange={dateRange.onToChange}
                    showGregorian={false}
                    ariaLabel="تا تاریخ"
                  />
                </div>
              </div>
            </div>
          )}

          {(chips.length > 0 || amountRangeProps) && (
            <div className="advanced-filter-bottom">
              {chips.length > 0 && (
                <div className="advanced-filter-chips">
                  {chips.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => (c.onToggle ?? c.onClick)?.()}
                      aria-pressed={c.active}
                      className={`advanced-filter-chip ${c.active ? "is-active" : ""}`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              )}

              {amountRangeProps && (
                <div className="advanced-filter-amount">
                  <AmountRange {...amountRangeProps} />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
