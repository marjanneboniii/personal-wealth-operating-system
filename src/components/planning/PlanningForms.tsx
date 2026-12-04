"use client";

/**
 * بودجه · هدف · رویداد · برنامه — the same plain cards as «ثبت هزینه».
 *
 * Each form is one column of cards: a choice is a square tile or a segment,
 * never a dropdown the user must open, and the amount always carries its
 * ready-made Toman presets plus the live dollar equivalent.
 *
 * PRESENTATION ONLY: every form posts exactly the fields its server action
 * already expects (`createBudgetAction`, `createGoalAction`,
 * `createEventAction`, `createPlannedAction`) — no action was changed, so the
 * Toman-is-the-contract rule and the ownership checks behind them still hold.
 */
import { useActionState, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  createBudgetAction,
  createEventAction,
  createGoalAction,
  createPlannedAction,
  type ActionResult,
} from "@/app/actions";
import AmountInput from "@/components/ui/AmountInput";
import DualDateInput from "@/components/ui/DualDateInput";
import AccountPicker, { type PickerAccount } from "@/components/ui/AccountPicker";
import SavingsAccountChooser from "./SavingsAccountChooser";
import Icon, { type IconName } from "@/components/ui/Icon";
import { SmartAmountPreview } from "@/components/ui/SmartPreview";
import { EXPENSE_GROUP_LOOK, FALLBACK_LOOK } from "@/components/forms/txKit";
import { EXPENSE_CATEGORY_CATALOG } from "@/features/categories/catalog";
import { BUDGET_TEMPLATES, budgetTemplate, type BudgetTemplateKey } from "@/features/planning/budgetTemplates";
import { addMonthsIso, formatJalaliIso, jalaliMonthLength, jalaliToIso, toJalali } from "@/lib/format";
import { toneVars } from "@/lib/toneColors";

export type AccountOpt = { id: string; code: string; name: string } & Partial<Omit<PickerAccount, "id" | "name">>;

export type RateProps = {
  rate?: string | null;
  rateDate?: string;
  rateSource?: string;
};

/** Toman presets — a tap SETS the amount (it does not add to it). */
const BUDGET_PRESETS: Array<[string, number]> = [
  ["۵ میلیون", 5_000_000],
  ["۱۰ میلیون", 10_000_000],
  ["۲۰ میلیون", 20_000_000],
  ["۵۰ میلیون", 50_000_000],
  ["۱۰۰ میلیون", 100_000_000],
  ["۲۰۰ میلیون", 200_000_000],
];

const GOAL_PRESETS: Array<[string, number]> = [
  ["۱۰۰ میلیون", 100_000_000],
  ["۵۰۰ میلیون", 500_000_000],
  ["۱ میلیارد", 1_000_000_000],
  ["۲ میلیارد", 2_000_000_000],
  ["۵ میلیارد", 5_000_000_000],
  ["۱۰ میلیارد", 10_000_000_000],
];

const PLAN_PRESETS: Array<[string, number]> = [
  ["۱ میلیون", 1_000_000],
  ["۵ میلیون", 5_000_000],
  ["۱۰ میلیون", 10_000_000],
  ["۲۰ میلیون", 20_000_000],
  ["۵۰ میلیون", 50_000_000],
  ["۱۰۰ میلیون", 100_000_000],
];

/** Persian search: Arabic ي/ك, half-spaces and case never block a match. */
const norm = (s: string) =>
  s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, " ").trim().toLowerCase();

function Check() {
  return (
    <span className="expense-check" aria-hidden="true">
      <Icon name="check" size={11} strokeWidth={3} />
    </span>
  );
}

function Feedback({ state }: { state: ActionResult | null }) {
  if (!state || state.ok) return null;
  return (
    <p className="expense-note" role="alert" style={{ color: "var(--negative)" }}>
      {state.message}
    </p>
  );
}

/** One card: a title, an optional aside, and its controls. */
function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="card expense-card">
      <header className="expense-head">
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** The amount card every planning form shares. */
function AmountCard({
  title,
  name,
  value,
  onChange,
  presets,
  rate,
  rateDate,
  rateSource,
}: {
  title: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  presets: Array<[string, number]>;
} & RateProps) {
  return (
    <Card title={title} aside={<span className="expense-sub">تومان</span>}>
      <AmountInput
        name={name}
        value={value}
        onValueChange={onChange}
        placeholder="۰"
        className="field num"
        unit="toman"
        aria-label={title}
      />
      <div className="expense-presets" role="group" aria-label="مبلغ‌های آماده">
        {presets.map(([label, amount]) => {
          const on = value === String(amount);
          return (
            <button
              key={amount}
              type="button"
              className="expense-preset"
              data-on={on || undefined}
              aria-pressed={on}
              onClick={() => onChange(String(amount))}
            >
              {label}
            </button>
          );
        })}
      </div>
      {value && <SmartAmountPreview irtAmount={value} rate={rate ?? null} rateDate={rateDate} rateSource={rateSource} />}
      <p className="expense-sub">مبلغ تومان ثابت می‌ماند؛ معادل دلاری فقط نمایشی است.</p>
    </Card>
  );
}

/** A labelled row — the same one the expense form uses for date and note. */
function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="expense-row">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="expense-row-label">
          {label}
        </label>
      ) : (
        <span className="expense-row-label">{label}</span>
      )}
      {children}
    </div>
  );
}

/** Segmented choice — «امروز / دیروز» in the expense form, anything here. */
function Seg<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<[T, string]>;
  label: string;
}) {
  return (
    <div className="expense-seg" role="group" aria-label={label}>
      {options.map(([key, text]) => {
        const on = value === key;
        return (
          <button key={key} type="button" data-on={on || undefined} aria-pressed={on} onClick={() => onChange(key)}>
            {text}
          </button>
        );
      })}
    </div>
  );
}

function Submit({ pending, disabled, label, note }: { pending: boolean; disabled: boolean; label: string; note?: string }) {
  return (
    <div className="sheet-submit">
      <button type="submit" className="btn btn-primary w-full disabled:opacity-40" disabled={pending || disabled}>
        {pending ? "در حال ثبت…" : label}
      </button>
      {note && <p className="expense-sub mt-2 text-center">{note}</p>}
    </div>
  );
}

/** Close the sheet as soon as the server confirms the write. */
function useCloseOnSuccess(state: ActionResult | null, onDone: () => void) {
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
}

/* ────────────────────────── بودجه جدید ────────────────────────── */

/** Jalali period presets — the boundaries a household actually budgets on. */
function jalaliPeriod(today: string, mode: "month" | "quarter" | "year") {
  const { y, m } = toJalali(today);
  if (mode === "year") {
    return { start: jalaliToIso(y, 1, 1), end: jalaliToIso(y, 12, jalaliMonthLength(y, 12)) };
  }
  const start = jalaliToIso(y, m, 1);
  if (mode === "month") return { start, end: jalaliToIso(y, m, jalaliMonthLength(y, m)) };
  // Quarter: this month plus the next two, year-end included.
  const raw = m + 2;
  const endYear = raw > 12 ? y + 1 : y;
  const endMonth = raw > 12 ? raw - 12 : raw;
  return { start, end: jalaliToIso(endYear, endMonth, jalaliMonthLength(endYear, endMonth)) };
}

type BudgetMode = "category" | BudgetTemplateKey;
type BudgetPriorityOpt = "urgent" | "essential" | "optional" | "forgotten";
type DraftItem = { key: string; title: string; amount: string };

const faNum = (n: number) => n.toLocaleString("fa-IR");

const CAT_FALLBACK_TONES = ["#0f8a7c", "#2d64b3", "#b87a1a", "#c94a59", "#0f889e", "#3b8f5c"];

function lookForExpenseAccount(name: string): { icon: IconName; color: string } {
  const clean = name.trim();
  for (const group of EXPENSE_CATEGORY_CATALOG) {
    if (clean === group.name || clean.includes(group.name) || group.name.includes(clean)) {
      return EXPENSE_GROUP_LOOK[group.code] ?? FALLBACK_LOOK;
    }
    if (group.children?.some((c) => clean === c.name || clean.includes(c.name))) {
      return EXPENSE_GROUP_LOOK[group.code] ?? FALLBACK_LOOK;
    }
  }
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  return { icon: "budgets", color: CAT_FALLBACK_TONES[hash % CAT_FALLBACK_TONES.length]! };
}

const PRIORITY_OPTIONS: Array<{ key: BudgetPriorityOpt; label: string; icon: IconName; tone: string }> = [
  { key: "urgent", label: "فوری", icon: "sparkle", tone: "#d04246" },
  { key: "essential", label: "ضروری", icon: "check", tone: "#0f8a7c" },
  { key: "optional", label: "اختیاری", icon: "budgets", tone: "#2d64b3" },
  { key: "forgotten", label: "ازقلم‌افتاده", icon: "info", tone: "#b87a1a" },
];

export function BudgetCardForm({
  accounts,
  tags = [],
  today,
  onDone,
  rate,
  rateDate,
  rateSource,
}: { accounts: AccountOpt[]; tags?: string[]; today: string; onDone: () => void } & RateProps) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createBudgetAction, null);
  useCloseOnSuccess(state, onDone);

  // What the budget is for: a monthly expense category, or an event / project
  // (خرید کالا، لوازم خانه، عقد، عروسی…) — a budget on a #tag, split into lines.
  const [mode, setMode] = useState<BudgetMode>("category");
  const template = mode === "category" ? null : budgetTemplate(mode);
  const [priority, setPriority] = useState<BudgetPriorityOpt>("essential");
  const [tag, setTag] = useState("");
  const [accountId, setAccountId] = useState("");
  const [browsing, setBrowsing] = useState(true);
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [touchedName, setTouchedName] = useState(false);
  const [amount, setAmount] = useState("");
  const [touchedAmount, setTouchedAmount] = useState(false);
  const [period, setPeriod] = useState<"month" | "quarter" | "year" | "custom">("month");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [newItem, setNewItem] = useState("");

  // Defensive deduplication in client as well (in case another caller passes duplicates)
  const uniqueAccounts = (() => {
    const seen = new Set<string>();
    return accounts.filter((a) => {
      const k = a.name.trim();
      if (!k || k === "هزینه‌ها" || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  })();

  const chooseMode = (next: BudgetMode) => {
    setMode(next);
    const t = next === "category" ? null : budgetTemplate(next);
    if (!t) {
      setPeriod("month");
      setItems([]);
      if (!touchedName) setName(uniqueAccounts.find((a) => a.id === accountId)?.name ?? "");
      return;
    }
    setTag(t.tag);
    if (!touchedName) setName(t.name);
    setPeriod("custom");
    setStart(today);
    setEnd(addMonthsIso(today, t.months));
    setItems([]);
  };

  const selected = uniqueAccounts.find((a) => a.id === accountId) ?? null;
  const q = norm(query);
  const matches = q ? uniqueAccounts.filter((a) => norm(a.name).includes(q)) : uniqueAccounts;

  const pick = (a: AccountOpt) => {
    setAccountId(a.id);
    setBrowsing(false);
    setQuery("");
    if (!touchedName) setName(a.name);
  };

  const hasItem = (title: string) => items.some((i) => i.title === title);
  const toggleItem = (title: string) =>
    setItems((cur) => (cur.some((i) => i.title === title) ? cur.filter((i) => i.title !== title) : [...cur, { key: `${title}-${cur.length}-${Date.now()}`, title, amount: "" }]));
  const addCustomItem = () => {
    const title = newItem.replace(/\s+/g, " ").trim();
    if (!title || hasItem(title)) return;
    setItems((cur) => [...cur, { key: `${title}-${Date.now()}`, title, amount: "" }]);
    setNewItem("");
  };
  const itemsTotal = items.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  const effectiveAmount = !touchedAmount && itemsTotal > 0 ? String(itemsTotal) : amount;

  const range = period === "custom" ? { start, end } : jalaliPeriod(today, period);
  const cleanTag = tag.trim().replace(/^#+/, "");
  const ready =
    (template ? cleanTag.length > 0 : !!accountId) && name.trim().length >= 2 && Number(effectiveAmount) > 0 && range.start <= range.end;

  const activeTone = template?.tone ?? (selected ? lookForExpenseAccount(selected.name).color : "#0f8a7c");
  const activeIcon: IconName = template?.icon ?? (selected ? lookForExpenseAccount(selected.name).icon : "budgets");
  const activePriority = PRIORITY_OPTIONS.find((p) => p.key === priority) ?? PRIORITY_OPTIONS[1]!;
  const effectiveNum = Number(effectiveAmount) || 0;
  const durationDays =
    range.start && range.end && range.start <= range.end
      ? Math.max(1, Math.round((Date.parse(`${range.end}T00:00:00Z`) - Date.parse(`${range.start}T00:00:00Z`)) / 86_400_000) + 1)
      : null;

  return (
    <form action={action} className="expense-form bgt-form p-3 sm:p-4">
      <input type="hidden" name="accountId" value={template ? "" : accountId} />
      <input type="hidden" name="tag" value={template ? cleanTag : ""} />
      <input type="hidden" name="template" value={template?.key ?? ""} />
      <input type="hidden" name="priority" value={priority} />
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="amountBase" value={effectiveAmount} />
      <input type="hidden" name="items" value={template ? JSON.stringify(items.map((i) => ({ title: i.title, amountToman: i.amount || "0" }))) : ""} />
      {period !== "custom" && (
        <>
          <input type="hidden" name="periodStart" value={range.start} />
          <input type="hidden" name="periodEnd" value={range.end} />
        </>
      )}

      {/* Live Kashi 2.0 Budget Preview Hero */}
      <div className="bgt-form-hero" style={{ ["--bgt-brand" as string]: activeTone } as CSSProperties}>
        <span className="bgt-form-hero-icon" aria-hidden="true">
          <Icon name={activeIcon} size={22} />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="bgt-form-hero-eyebrow">
              {template ? template.title : "بودجه دسته‌بندی ماهانه"}
            </span>
            <span className="bgt-form-hero-prio">{activePriority.label}</span>
          </div>
          <b className="bgt-form-hero-title">
            {name.trim() || (template ? "نام بودجه را مشخص کنید" : "دسته هزینه و نام بودجه را انتخاب کنید")}
          </b>
          {range.start && range.end && range.start <= range.end && (
            <span className="bgt-form-hero-dates num">
              {formatJalaliIso(range.start)} تا {formatJalaliIso(range.end)}
              {durationDays ? ` (${faNum(durationDays)} روز)` : ""}
            </span>
          )}
        </div>
        {effectiveNum > 0 && (
          <span className="bgt-form-hero-amt num" dir="rtl">
            {faNum(effectiveNum)} تومان
          </span>
        )}
      </div>

      <Card
        title="نوع و دسته‌بندی بودجه"
        aside={<span className="expense-sub num">{faNum(BUDGET_TEMPLATES.length + 1)} الگو</span>}
      >
        <div className="bgt-tpl-grid" role="radiogroup" aria-label="نوع بودجه">
          <button
            type="button"
            role="radio"
            aria-checked={mode === "category"}
            className="bgt-tpl"
            data-on={mode === "category" || undefined}
            style={toneVars("#0f8a7c") as CSSProperties}
            onClick={() => chooseMode("category")}
          >
            {mode === "category" && <Check />}
            <span className="bgt-tpl-icon" aria-hidden="true">
              <Icon name="budgets" size={18} />
            </span>
            <span className="bgt-tpl-title">هزینه‌های ماهانه</span>
            <span className="bgt-tpl-hint">سقف برای یک دسته هزینه</span>
          </button>
          {BUDGET_TEMPLATES.map((t) => (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={mode === t.key}
              className="bgt-tpl"
              data-on={mode === t.key || undefined}
              style={toneVars(t.tone) as CSSProperties}
              onClick={() => chooseMode(t.key)}
            >
              {mode === t.key && <Check />}
              <span className="bgt-tpl-icon" aria-hidden="true">
                <Icon name={t.icon} size={18} />
              </span>
              <span className="bgt-tpl-title">{t.title}</span>
              <span className="bgt-tpl-hint">{t.hint}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card title="اولویت هزینه">
        <div className="bgt-priority-grid" role="radiogroup" aria-label="اولویت بودجه">
          {PRIORITY_OPTIONS.map((p) => {
            const on = priority === p.key;
            return (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={on}
                className="bgt-priority-tile bgt-priority-colorful"
                data-on={on || undefined}
                style={toneVars(p.tone) as CSSProperties}
                onClick={() => setPriority(p.key)}
              >
                <span className="bgt-priority-badge" aria-hidden="true">
                  <Icon name={p.icon} size={14} />
                </span>
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {template?.savings && (
        <p className="bgt-callout" style={{ "--tone": template.tone } as CSSProperties}>
          <Icon name="goals" size={16} />
          <span>
            بودجه، سقفِ خرج است. اگر هنوز باید برای {template.title} پول جمع کنید،{" "}
            <a href="/goals" className="underline">
              یک هدف مالی بسازید
            </a>{" "}
            تا پیشرفت پس‌انداز را هم ببینید.
          </span>
        </p>
      )}

      {template && (
        <Card
          title="ریز اقلام"
          aside={
            items.length > 0 ? (
              <span className="bgt-items-count-pill num">{faNum(items.length)} قلم انتخاب‌شده</span>
            ) : (
              <span className="expense-sub">کاشی‌های قابل انتخاب</span>
            )
          }
        >
          {template.items.length > 0 && (
            <div className="bgt-item-tiles" role="group" aria-label="اقلام پیشنهادی">
              {template.items.map((title, idx) => {
                const on = hasItem(title);
                const tileTone = CAT_FALLBACK_TONES[idx % CAT_FALLBACK_TONES.length]!;
                return (
                  <button
                    key={title}
                    type="button"
                    className="bgt-item-tile"
                    data-on={on || undefined}
                    aria-pressed={on}
                    style={toneVars(tileTone) as CSSProperties}
                    onClick={() => toggleItem(title)}
                  >
                    <span className="bgt-item-tile-icon" aria-hidden="true">
                      <Icon name={on ? "check" : "plus"} size={13} strokeWidth={2.5} />
                    </span>
                    <span className="bgt-item-tile-title">{title}</span>
                  </button>
                );
              })}
            </div>
          )}
          {items.length > 0 && (
            <ul className="bgt-draft-tiles">
              {items.map((i, idx) => {
                const itemTone = CAT_FALLBACK_TONES[idx % CAT_FALLBACK_TONES.length]!;
                return (
                  <li key={i.key} className="bgt-draft-tile" style={toneVars(itemTone) as CSSProperties}>
                    <div className="bgt-draft-tile-head">
                      <span className="bgt-draft-dot" aria-hidden="true" />
                      <span className="bgt-draft-title">{i.title}</span>
                      <button
                        type="button"
                        className="icon-btn bgt-draft-del"
                        aria-label={`حذف ${i.title}`}
                        onClick={() => setItems((cur) => cur.filter((x) => x.key !== i.key))}
                      >
                        <Icon name="x" size={14} />
                      </button>
                    </div>
                    <AmountInput
                      value={i.amount}
                      onValueChange={(v) => setItems((cur) => cur.map((x) => (x.key === i.key ? { ...x, amount: v } : x)))}
                      placeholder="برآورد مبلغ (اختیاری)"
                      className="field num"
                      unit="toman"
                      aria-label={`سقف ${i.title}`}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          <div className="bgt-add-line">
            <input
              className="field"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomItem();
                }
              }}
              placeholder="قلم دلخواه، مثلاً جاروبرقی یا لوستر"
              maxLength={60}
              aria-label="قلم دلخواه"
            />
            <button type="button" className="btn btn-soft" onClick={addCustomItem} disabled={!newItem.trim()}>
              افزودن
            </button>
          </div>
          {itemsTotal > 0 && (
            <div className="bgt-items-total-bar num">
              <span>مجموع برآورد اقلام:</span>
              <b>{faNum(itemsTotal)} تومان</b>
            </div>
          )}
          <p className="expense-sub">هر قلم برچسب خودش را می‌گیرد؛ هزینه‌ای که با آن ثبت شود هم در آن قلم و هم در کل بودجه حساب می‌شود.</p>
        </Card>
      )}

      {!template && (
        <Card
          title="بودجه برای کدام دسته هزینه؟"
          aside={
            selected && !browsing ? (
              <button type="button" className="expense-link" onClick={() => setBrowsing(true)}>
                تغییر
              </button>
            ) : undefined
          }
        >
          {selected && !browsing ? (() => {
            const look = lookForExpenseAccount(selected.name);
            return (
              <div className="bgt-cat-picker">
                <button
                  type="button"
                  className="bgt-cat-pick"
                  data-on
                  style={toneVars(look.color) as CSSProperties}
                  onClick={() => setBrowsing(true)}
                >
                  <Check />
                  <span className="bgt-cat-pick-icon" aria-hidden="true">
                    <Icon name={look.icon} size={17} />
                  </span>
                  <span className="bgt-cat-pick-name">{selected.name}</span>
                </button>
              </div>
            );
          })() : (
            <>
              {uniqueAccounts.length > 6 && (
                <div className="expense-search">
                  <Icon name="search" size={16} />
                  <input
                    type="search"
                    className="field"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="جست‌وجوی دسته هزینه…"
                    aria-label="جست‌وجوی دسته هزینه"
                  />
                </div>
              )}
              {matches.length === 0 ? (
                <p className="expense-empty">دسته‌ای پیدا نشد.</p>
              ) : (
                <div className="bgt-cat-picker" role="radiogroup" aria-label="دسته هزینه">
                  {matches.map((a) => {
                    const on = a.id === accountId;
                    const look = lookForExpenseAccount(a.name);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className="bgt-cat-pick"
                        data-on={on || undefined}
                        style={toneVars(look.color) as CSSProperties}
                        onClick={() => pick(a)}
                      >
                        {on && <Check />}
                        <span className="bgt-cat-pick-icon" aria-hidden="true">
                          <Icon name={look.icon} size={17} />
                        </span>
                        <span className="bgt-cat-pick-name">{a.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </Card>
      )}

      {/* Redesigned Colourful Total Budget Cap Card */}
      <section className="card expense-card bgt-amount-card" style={toneVars("#0f8a7c") as CSSProperties}>
        <header className="expense-head">
          <div className="flex items-center gap-2">
            <span className="bgt-field-icon" style={{ ["--field-tone" as string]: "#0f8a7c" } as CSSProperties} aria-hidden="true">
              <Icon name="wallet" size={16} />
            </span>
            <h2>{template ? "سقف کل بودجه" : "سقف بودجه"}</h2>
          </div>
          <span className="bgt-unit-pill">تومان</span>
        </header>
        <AmountInput
          name="amountDisplay"
          value={effectiveAmount}
          onValueChange={(v) => {
            setAmount(v);
            setTouchedAmount(true);
          }}
          placeholder="۰"
          className="field num bgt-amount-field"
          unit="toman"
          aria-label={template ? "سقف کل بودجه" : "سقف بودجه"}
        />
        <div className="expense-presets" role="group" aria-label="مبلغ‌های آماده">
          {(template ? GOAL_PRESETS.slice(0, 4) : BUDGET_PRESETS).map(([label, presetVal]) => {
            const on = effectiveAmount === String(presetVal);
            return (
              <button
                key={presetVal}
                type="button"
                className="expense-preset bgt-preset-pill"
                data-on={on || undefined}
                aria-pressed={on}
                onClick={() => {
                  setAmount(String(presetVal));
                  setTouchedAmount(true);
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
        {effectiveAmount && (
          <SmartAmountPreview irtAmount={effectiveAmount} rate={rate ?? null} rateDate={rateDate} rateSource={rateSource} />
        )}
        <p className="expense-sub">مبلغ تومان ثابت می‌ماند؛ معادل دلاری فقط نمایشی است.</p>
      </section>

      {template && touchedAmount && itemsTotal > 0 && Number(amount) !== itemsTotal && (
        <p className="expense-sub -mt-2 px-1">
          {Number(amount) < itemsTotal ? "سقف کل از مجموع اقلام کمتر است. " : `${faNum(Number(amount) - itemsTotal)} تومان برای اقلام پیش‌بینی‌نشده می‌ماند. `}
          <button
            type="button"
            className="expense-link"
            onClick={() => {
              setAmount(String(itemsTotal));
              setTouchedAmount(false);
            }}
          >
            برابر مجموع اقلام
          </button>
        </p>
      )}

      {/* Redesigned Colourful Timeline, Start/End Dates, Budget Name & Tag */}
      <section className="card expense-card bgt-details-card">
        <div className="bgt-detail-tile" style={{ ["--field-tone" as string]: "#2d64b3" } as CSSProperties}>
          <div className="bgt-detail-head">
            <span className="bgt-field-icon" aria-hidden="true">
              <Icon name="calendar" size={15} />
            </span>
            <span className="bgt-detail-label">{template ? "تا کی؟" : "دوره بودجه"}</span>
            {durationDays && (
              <span className="bgt-duration-pill num">{faNum(durationDays)} روز</span>
            )}
          </div>

          {!template && (
            <Seg
              value={period}
              onChange={setPeriod}
              label="دوره بودجه"
              options={[
                ["month", "این ماه"],
                ["quarter", "سه ماه"],
                ["year", "امسال"],
                ["custom", "بازه دلخواه"],
              ]}
            />
          )}

          {period === "custom" ? (
            <div className="bgt-date-pair">
              <div className="bgt-date-subtile" style={{ ["--date-tone" as string]: "#2d64b3" } as CSSProperties}>
                <DualDateInput name="periodStart" value={start} onChange={setStart} label="شروع" required showGregorian={false} />
              </div>
              <div className="bgt-date-subtile" style={{ ["--date-tone" as string]: "#0f8a7c" } as CSSProperties}>
                <DualDateInput
                  name="periodEnd"
                  value={end}
                  onChange={setEnd}
                  label={template ? "تاریخ رویداد / پایان" : "پایان دوره"}
                  required
                  showGregorian={false}
                />
              </div>
            </div>
          ) : (
            <p className="bgt-date-summary num">
              <span>{formatJalaliIso(range.start)}</span>
              <span>←</span>
              <span>{formatJalaliIso(range.end)}</span>
            </p>
          )}
        </div>

        <div className="bgt-detail-tile" style={{ ["--field-tone" as string]: activeTone } as CSSProperties}>
          <div className="bgt-detail-head">
            <span className="bgt-field-icon" aria-hidden="true">
              <Icon name="edit" size={15} />
            </span>
            <label htmlFor="budget-name" className="bgt-detail-label">
              نام بودجه
            </label>
          </div>
          <input
            id="budget-name"
            className="field"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setTouchedName(true);
            }}
            placeholder={template ? "مثلاً خرید لوازم خانه یا عروسی" : "مثلاً خوراک ماهانه"}
            maxLength={120}
          />
        </div>

        {template && (
          <div className="bgt-detail-tile" style={{ ["--field-tone" as string]: "#b87a1a" } as CSSProperties}>
            <div className="bgt-detail-head">
              <span className="bgt-field-icon" aria-hidden="true">
                <Icon name="sparkle" size={15} />
              </span>
              <label htmlFor="budget-tag" className="bgt-detail-label">
                برچسب پیگیری
              </label>
            </div>
            <input
              id="budget-tag"
              className="field"
              dir="auto"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="مثلاً لوازم_خانه"
              maxLength={32}
            />
            {tags.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {tags.slice(0, 10).map((t) => (
                  <button key={t} type="button" className="shortcut-chip" aria-pressed={cleanTag === t} onClick={() => setTag(t)}>
                    #{t}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <Feedback state={state} />
      <Submit
        pending={pending}
        disabled={!ready}
        label="ایجاد بودجه"
        note={template ? `هزینه‌هایی که برچسب #${cleanTag || "…"} یا برچسب یکی از اقلام را داشته باشند، با این سقف سنجیده می‌شوند.` : "مصرف واقعی این دسته به‌طور خودکار با این سقف سنجیده می‌شود."}
      />
    </form>
  );
}

/* ────────────────────────── هدف مالی (Kashi 2.0 Colorful Tiles) ────────────────────────── */

const GOAL_TEMPLATES: Array<{ key: string; title: string; icon: IconName; tone: string }> = [
  { key: "home", title: "خرید خانه", icon: "home", tone: "#c2691b" },
  { key: "car", title: "خرید خودرو", icon: "car", tone: "#1e5fa8" },
  { key: "trip", title: "سفر و تفریح", icon: "plane", tone: "#0e7490" },
  { key: "wedding", title: "ازدواج و مراسم", icon: "sparkle", tone: "#c94a59" },
  { key: "gold", title: "طلا و سکه", icon: "wallet", tone: "#b87a1a" },
  { key: "emergency", title: "ذخیره امن", icon: "shield", tone: "#0f8a7c" },
  { key: "tech", title: "لوازم و دیجیتال", icon: "bag", tone: "#1f8a5b" },
  { key: "custom", title: "هدف دلخواه", icon: "goals", tone: "#2d64b3" },
];

const GOAL_PRIORITIES: Array<{ key: string; label: string; hint: string; tone: string; icon: IconName }> = [
  { key: "1", label: "بالا", hint: "اولویت اول", tone: "#c94a59", icon: "sparkle" },
  { key: "2", label: "متوسط", hint: "در برنامه", tone: "#0f8a7c", icon: "check" },
  { key: "3", label: "پایین", hint: "بلندمدت", tone: "#1e5fa8", icon: "clock" },
];

export function GoalCardForm({
  accounts,
  balances,
  today,
  onDone,
  rate,
  rateDate,
  rateSource,
}: { accounts: AccountOpt[]; balances?: Record<string, string>; today: string; onDone: () => void } & RateProps) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createGoalAction, null);
  useCloseOnSuccess(state, onDone);
  const [fundAccountId, setFundAccountId] = useState("");
  const [tplKey, setTplKey] = useState("custom");

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [priority, setPriority] = useState("2");
  const [when, setWhen] = useState<"6m" | "12m" | "custom" | "none">("12m");
  const [targetDate, setTargetDate] = useState(addMonthsIso(today, 12));

  const activeTpl = GOAL_TEMPLATES.find((t) => t.key === tplKey) ?? GOAL_TEMPLATES[GOAL_TEMPLATES.length - 1]!;
  const presetDate = when === "6m" ? addMonthsIso(today, 6) : when === "12m" ? addMonthsIso(today, 12) : "";
  const effectiveDate = when === "custom" ? targetDate : presetDate;
  const amountNum = Number(amount) || 0;
  const monthsEst = effectiveDate
    ? Math.max(1, Math.ceil((Date.parse(`${effectiveDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / (30 * 86_400_000)))
    : null;
  const monthlyPace = amountNum > 0 && monthsEst ? Math.ceil(amountNum / monthsEst) : null;
  const ready = name.trim().length >= 2 && amountNum > 0;

  return (
    <form action={action} className="expense-form gl-form p-3 sm:p-4">
      {when !== "custom" && <input type="hidden" name="targetDate" value={presetDate} />}
      <input type="hidden" name="priority" value={priority} />

      <div className="gl-form-hero" style={{ ["--gl-brand" as string]: activeTpl.tone } as CSSProperties}>
        <span className="gl-form-hero-icon" aria-hidden="true">
          <Icon name={activeTpl.icon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <span className="gl-form-hero-eyebrow">پیش‌نمایش هدف مالی</span>
          <b className="gl-form-hero-title">{name.trim() || "عنوان هدف را انتخاب یا وارد کنید"}</b>
          {monthlyPace != null && (
            <span className="gl-form-hero-pace num" dir="rtl">
              پس‌انداز ماهانه موردنیاز: <b>{faNum(monthlyPace)} تومان</b> / ماه
            </span>
          )}
        </div>
        {amountNum > 0 && (
          <span className="gl-form-hero-amt num" dir="rtl">
            {faNum(amountNum)} تومان
          </span>
        )}
      </div>

      <Card title="الگوی سریع هدف">
        <div className="gl-tpl-grid" role="radiogroup" aria-label="انتخاب سریع نوع هدف">
          {GOAL_TEMPLATES.map((t) => {
            const on = tplKey === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={on}
                className="gl-tpl-tile"
                data-on={on || undefined}
                style={toneVars(t.tone) as CSSProperties}
                onClick={() => {
                  setTplKey(t.key);
                  if (t.key !== "custom") setName(t.title);
                }}
              >
                {on && <Check />}
                <span className="gl-tpl-icon" aria-hidden="true">
                  <Icon name={t.icon} size={17} />
                </span>
                <span className="gl-tpl-label">{t.title}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card title="عنوان و اولویت هدف">
        <input
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          name="name"
          placeholder="مثلاً خرید خانه، سفر نوروز، خرید طلا…"
          maxLength={120}
          autoFocus
        />
        <div className="gl-prio-grid" role="radiogroup" aria-label="اولویت هدف">
          {GOAL_PRIORITIES.map((p) => {
            const on = priority === p.key;
            return (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={on}
                className="gl-prio-tile"
                data-on={on || undefined}
                style={toneVars(p.tone) as CSSProperties}
                onClick={() => setPriority(p.key)}
              >
                <span className="gl-prio-icon" aria-hidden="true">
                  <Icon name={p.icon} size={14} />
                </span>
                <b>{p.label}</b>
                <small>{p.hint}</small>
              </button>
            );
          })}
        </div>
      </Card>

      <section className="card expense-card bgt-amount-card" style={toneVars(activeTpl.tone) as CSSProperties}>
        <header className="expense-head">
          <div className="flex items-center gap-2">
            <span className="bgt-field-icon" style={{ ["--field-tone" as string]: activeTpl.tone } as CSSProperties} aria-hidden="true">
              <Icon name="wallet" size={16} />
            </span>
            <h2>مبلغ هدف</h2>
          </div>
          <span className="bgt-unit-pill">تومان</span>
        </header>
        <AmountInput
          name="targetBase"
          value={amount}
          onValueChange={setAmount}
          placeholder="۰"
          className="field num bgt-amount-field"
          unit="toman"
          aria-label="مبلغ هدف"
        />
        <div className="expense-presets" role="group" aria-label="مبلغ‌های آماده">
          {GOAL_PRESETS.map(([label, presetVal]) => {
            const on = amount === String(presetVal);
            return (
              <button
                key={presetVal}
                type="button"
                className="expense-preset bgt-preset-pill"
                data-on={on || undefined}
                aria-pressed={on}
                onClick={() => setAmount(String(presetVal))}
              >
                {label}
              </button>
            );
          })}
        </div>
        {amount && <SmartAmountPreview irtAmount={amount} rate={rate ?? null} rateDate={rateDate} rateSource={rateSource} />}
        <p className="expense-sub">مبلغ تومان ثابت می‌ماند؛ معادل دلاری فقط نمایشی است.</p>
      </section>

      <section className="card expense-card bgt-details-card">
        <div className="bgt-detail-tile" style={{ ["--field-tone" as string]: "#1e5fa8" } as CSSProperties}>
          <div className="bgt-detail-head">
            <span className="bgt-field-icon" style={{ ["--field-tone" as string]: "#1e5fa8" } as CSSProperties} aria-hidden="true">
              <Icon name="calendar" size={15} />
            </span>
            <span className="bgt-detail-label">تا چه زمانی</span>
            <span className="bgt-duration-pill num">
              {when === "none" ? "بدون محدودیت" : effectiveDate ? formatJalaliIso(effectiveDate) : "انتخاب تاریخ"}
            </span>
          </div>

          <div className="gl-when-grid" role="radiogroup" aria-label="تاریخ هدف">
            {(
              [
                ["6m", "۶ ماه دیگر", "کوتاه‌مدت"],
                ["12m", "یک سال دیگر", "میان‌مدت"],
                ["custom", "تاریخ دیگر", "انتخاب دلخواه"],
                ["none", "بدون تاریخ", "انعطاف‌پذیر"],
              ] as const
            ).map(([key, title, hint]) => {
              const on = when === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className="gl-when-tile"
                  data-on={on || undefined}
                  style={toneVars(activeTpl.tone) as CSSProperties}
                  onClick={() => setWhen(key)}
                >
                  <b>{title}</b>
                  <small>{hint}</small>
                </button>
              );
            })}
          </div>

          {when === "custom" ? (
            <div className="bgt-date-subtile" style={{ ["--date-tone" as string]: activeTpl.tone } as CSSProperties}>
              <DualDateInput name="targetDate" value={targetDate} onChange={setTargetDate} label="تاریخ هدف" showGregorian={false} />
            </div>
          ) : (
            presetDate && (
              <p className="bgt-date-summary num">
                <Icon name="clock" size={13} />
                <span>تاریخ هدف: {formatJalaliIso(presetDate)}</span>
                {monthsEst ? <span className="mr-auto text-[var(--text-3)]">({faNum(monthsEst)} ماه دیگر)</span> : null}
              </p>
            )
          )}
        </div>
      </section>

      <section className="card expense-card gl-account-card" style={toneVars(activeTpl.tone) as CSSProperties}>
        <SavingsAccountChooser
          name="fundAccountId"
          value={fundAccountId}
          options={accounts}
          balances={balances}
          onChange={setFundAccountId}
          noneLabel="بدون حساب اختصاصی"
          hint="پیشرفت هدف از موجودی همین حساب خوانده می‌شود."
        />
      </section>

      <Feedback state={state} />
      <Submit pending={pending} disabled={!ready} label="ثبت هدف مالی" note="پیشرفت هدف از موجودی حساب پس‌انداز یا واریزهای مستقیم شما محاسبه می‌شود." />
    </form>
  );
}

/* ────────────────────────── رویداد آینده (Kashi 2.0 Colorful Tiles) ────────────────────────── */

const EVENT_CATEGORIES: Array<{ key: string; label: string; icon: IconName; tone: string }> = [
  { key: "trip", label: "سفر", icon: "plane", tone: "#1e5fa8" },
  { key: "ceremony", label: "مراسم", icon: "sparkle", tone: "#c94a59" },
  { key: "gift", label: "هدیه", icon: "gift", tone: "#b8552a" },
  { key: "purchase", label: "خرید بزرگ", icon: "bag", tone: "#c2691b" },
  { key: "other", label: "سایر", icon: "calendar", tone: "#0f8a7c" },
];

export function EventCardForm({
  today,
  onDone,
  rate,
  rateDate,
  rateSource,
}: { today: string; onDone: () => void } & RateProps) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createEventAction, null);
  useCloseOnSuccess(state, onDone);

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("trip");
  const [eventDate, setEventDate] = useState(addMonthsIso(today, 1));

  const activeCat = EVENT_CATEGORIES.find((c) => c.key === category) ?? EVENT_CATEGORIES[0]!;
  const ready = name.trim().length >= 2 && Number(amount) > 0 && !!eventDate;

  return (
    <form action={action} className="expense-form gl-form p-3 sm:p-4">
      <input type="hidden" name="category" value={category} />

      <div className="gl-form-hero" style={{ ["--gl-brand" as string]: activeCat.tone } as CSSProperties}>
        <span className="gl-form-hero-icon" aria-hidden="true">
          <Icon name={activeCat.icon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <span className="gl-form-hero-eyebrow">رویداد آینده · {activeCat.label}</span>
          <b className="gl-form-hero-title">{name.trim() || "عنوان رویداد را وارد کنید"}</b>
        </div>
        {Number(amount) > 0 && (
          <span className="gl-form-hero-amt num" dir="rtl">
            {faNum(Number(amount))} تومان
          </span>
        )}
      </div>

      <Card title="دسته و عنوان رویداد">
        <div className="gl-event-grid" role="radiogroup" aria-label="دسته رویداد">
          {EVENT_CATEGORIES.map((c) => {
            const on = category === c.key;
            return (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={on}
                className="gl-tpl-tile"
                data-on={on || undefined}
                style={toneVars(c.tone) as CSSProperties}
                onClick={() => setCategory(c.key)}
              >
                {on && <Check />}
                <span className="gl-tpl-icon" aria-hidden="true">
                  <Icon name={c.icon} size={17} />
                </span>
                <span className="gl-tpl-label">{c.label}</span>
              </button>
            );
          })}
        </div>
        <input
          className="field"
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="مثلاً سفر نوروز، هدیه سالگرد…"
          maxLength={120}
          autoFocus
        />
      </Card>

      <AmountCard
        title="بودجه رویداد"
        name="budgetBase"
        value={amount}
        onChange={setAmount}
        presets={PLAN_PRESETS}
        rate={rate}
        rateDate={rateDate}
        rateSource={rateSource}
      />

      <section className="card expense-card expense-details">
        <Row label="تاریخ">
          <DualDateInput name="eventDate" value={eventDate} onChange={setEventDate} label="تاریخ رویداد" required showGregorian={false} />
        </Row>
      </section>

      <Feedback state={state} />
      <Submit pending={pending} disabled={!ready} label="ثبت رویداد" note="رویداد فقط برنامه است و در موجودی حساب‌ها اثری ندارد." />
    </form>
  );
}

/* ────────────────────── تراکنش برنامه‌ریزی‌شده ────────────────────── */

export function PlannedCardForm({
  accounts,
  balances,
  today,
  onDone,
  rate,
  rateDate,
  rateSource,
}: { accounts: AccountOpt[]; balances?: Record<string, string>; today: string; onDone: () => void } & RateProps) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createPlannedAction, null);
  useCloseOnSuccess(state, onDone);
  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");

  const [direction, setDirection] = useState<"outflow" | "inflow">("outflow");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [plannedDate, setPlannedDate] = useState(addMonthsIso(today, 1));
  const [recurrence, setRecurrence] = useState("none");

  const ready = title.trim().length >= 2 && Number(amount) > 0 && !!plannedDate;

  return (
    <form action={action} className="expense-form p-3 sm:p-4">
      <input type="hidden" name="direction" value={direction} />
      <input type="hidden" name="recurrence" value={recurrence} />

      <Card title="برنامه">
        <Seg
          value={direction}
          onChange={setDirection}
          label="جهت برنامه"
          options={[
            ["outflow", "خروج وجه"],
            ["inflow", "ورود وجه"],
          ]}
        />
        <input
          className="field"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="مثلاً شارژ صندوق اضطراری"
          maxLength={120}
        />
      </Card>

      <AmountCard
        title="مبلغ"
        name="amountBase"
        value={amount}
        onChange={setAmount}
        presets={PLAN_PRESETS}
        rate={rate}
        rateDate={rateDate}
        rateSource={rateSource}
      />

      <section className="card expense-card expense-details">
        <Row label="تاریخ برنامه">
          <DualDateInput name="plannedDate" value={plannedDate} onChange={setPlannedDate} label="تاریخ برنامه" required showGregorian={false} />
        </Row>
        <Row label="تکرار">
          <Seg
            value={recurrence}
            onChange={setRecurrence}
            label="تکرار برنامه"
            options={[
              ["none", "یک‌بار"],
              ["monthly", "ماهانه"],
              ["yearly", "سالانه"],
            ]}
          />
        </Row>
        <AccountPicker
          label={direction === "outflow" ? "از حساب" : "حساب مبدأ"}
          name="fromAccountId"
          value={fromAccountId}
          options={accounts}
          balances={balances}
          onChange={setFromAccountId}
          noneLabel="بدون حساب"
        />
        <AccountPicker
          label="به حساب"
          name="toAccountId"
          value={toAccountId}
          options={accounts.filter((a) => a.id !== fromAccountId)}
          balances={balances}
          onChange={setToAccountId}
          noneLabel="بدون حساب"
        />
      </section>

      <Feedback state={state} />
      <Submit pending={pending} disabled={!ready} label="ثبت برنامه" note="تا زدن «اجرا» چیزی در حساب‌ها ثبت نمی‌شود." />
    </form>
  );
}
