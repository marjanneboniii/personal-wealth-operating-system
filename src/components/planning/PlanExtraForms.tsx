"use client";

import { useActionState, useState, useTransition, type CSSProperties } from "react";
import Icon, { type IconName } from "@/components/ui/Icon";
import type { ActionResult } from "@/app/actions";
import { createFundAction, createUndatedAction, deleteUndatedAction } from "@/app/actions/planning";
import { type PickerAccount } from "@/components/ui/AccountPicker";
import SavingsAccountChooser from "./SavingsAccountChooser";
import AmountInput from "@/components/ui/AmountInput";
import DualDateInput from "@/components/ui/DualDateInput";
import { FormStatus } from "@/components/ui/FormStatus";
import { toneVars } from "@/lib/toneColors";
import UndatedItemMark from "./UndatedItemMark";

function useResetOnOk(state: ActionResult | null, reset: () => void, onDone?: () => void) {
  const [handled, setHandled] = useState(state);
  if (state !== handled) {
    setHandled(state);
    if (state?.ok) {
      reset();
      onDone?.();
    }
  }
}

const FUND_KINDS: Array<{
  key: "emergency" | "reserve" | "family_support";
  title: string;
  meta: string;
  icon: IconName;
  tone: string;
}> = [
  { key: "emergency", title: "اضطراری", meta: "برای روز مبادا", icon: "shield", tone: "#c94a59" },
  { key: "reserve", title: "ذخیره", meta: "پس‌انداز آزاد", icon: "wallet", tone: "#0e7490" },
  { key: "family_support", title: "خانواده", meta: "حمایت از عزیزان", icon: "users", tone: "#0f8a7c" },
];

const FUND_PRESETS: Array<[string, string]> = [
  ["۲۰ میلیون", "20000000"],
  ["۵۰ میلیون", "50000000"],
  ["۱۰۰ میلیون", "100000000"],
  ["۲۵۰ میلیون", "250000000"],
  ["۵۰۰ میلیون", "500000000"],
];

/** صندوق اختصاصی — Kashi 2.0 colorful tiles with live preview & quick presets. */
export function FundCardForm({ accounts, balances, onDone }: { accounts: PickerAccount[]; balances?: Record<string, string>; onDone?: () => void }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createFundAction, null);
  const [kind, setKind] = useState<(typeof FUND_KINDS)[number]["key"]>("emergency");
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [accountId, setAccountId] = useState("");
  useResetOnOk(state, () => (setName(""), setTarget("")), onDone);

  const activeKind = FUND_KINDS.find((f) => f.key === kind) ?? FUND_KINDS[0]!;
  const targetNum = Number(target) || 0;

  return (
    <form action={action} className="expense-form gl-form space-y-3 p-3 sm:p-4" dir="rtl">
      <input type="hidden" name="kind" value={kind} />

      <div className="gl-form-hero" style={{ ["--gl-brand" as string]: activeKind.tone } as CSSProperties}>
        <span className="gl-form-hero-icon" aria-hidden="true">
          <Icon name={activeKind.icon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <span className="gl-form-hero-eyebrow">صندوق {activeKind.title}</span>
          <b className="gl-form-hero-title">{name.trim() || `صندوق ${activeKind.title}`}</b>
        </div>
        {targetNum > 0 && (
          <span className="gl-form-hero-amt num" dir="rtl">
            {targetNum.toLocaleString("fa-IR")} تومان
          </span>
        )}
      </div>

      <section className="card expense-card" aria-labelledby="fund-kind-title">
        <header className="expense-head">
          <h2 id="fund-kind-title">صندوق برای چیست؟</h2>
        </header>
        <div className="gl-prio-grid" role="radiogroup" aria-label="نوع صندوق">
          {FUND_KINDS.map((f) => {
            const on = kind === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="radio"
                aria-checked={on}
                className="gl-prio-tile"
                data-on={on || undefined}
                style={toneVars(f.tone) as CSSProperties}
                onClick={() => setKind(f.key)}
              >
                <span className="gl-prio-icon" aria-hidden="true">
                  <Icon name={f.icon} size={16} />
                </span>
                <b>{f.title}</b>
                <small>{f.meta}</small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card expense-card" aria-labelledby="fund-details-title">
        <header className="expense-head">
          <h2 id="fund-details-title">مشخصات و سقف صندوق</h2>
        </header>
        <div>
          <label className="label" htmlFor="fund-name">نام صندوق</label>
          <input id="fund-name" name="name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً صندوق اضطراری خانه" maxLength={80} autoComplete="off" required />
        </div>
        <div className="space-y-2">
          <label className="label">مبلغ هدف به تومان</label>
          <AmountInput name="target" value={target} onValueChange={setTarget} className="field num" unit="toman" placeholder="۰" aria-label="مبلغ هدف" />
          <div className="expense-presets" role="group" aria-label="مبالغ آماده صندوق">
            {FUND_PRESETS.map(([lbl, val]) => (
              <button
                key={val}
                type="button"
                className="expense-preset"
                data-on={target === val || undefined}
                onClick={() => setTarget(val)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card expense-card">
        <SavingsAccountChooser
          name="accountId"
          value={accountId}
          options={accounts}
          balances={balances}
          onChange={setAccountId}
          noneLabel="بدون حساب اختصاصی"
          hint="اختیاری — موجودی صندوق از همین حساب خوانده می‌شود."
        />
      </section>

      <FormStatus state={state} />
      <button type="submit" className="btn btn-primary w-full" disabled={pending || name.trim().length < 2 || !(Number(target) > 0)}>
        ساخت صندوق
      </button>
    </form>
  );
}

const COINS = [
  ["EMAMI", "سکه تمام", "امامی"],
  ["BAHAR", "بهار آزادی", "طرح قدیم"],
  ["NIM", "نیم سکه", "½ سکه"],
  ["ROB", "ربع سکه", "¼ سکه"],
] as const;

type Coin = (typeof COINS)[number][0];

const UNDATED_MODES = [
  { key: "coin", label: "سکه", sub: "تمام، بهار، نیم، ربع", unit: "EMAMI", tone: "#a16207", defaultTitle: "تعهد سکه" },
  { key: "toman", label: "تومان", sub: "مبلغ نقدی یا شاخص تورم", unit: "toman", tone: "#0369a1", defaultTitle: "قرض بدون سررسید" },
  { key: "quran", label: "جلد کلام‌الله", sub: "قرآن مجید", unit: "QURAN", tone: "#15803d", defaultTitle: "یک جلد کلام‌الله مجید" },
  { key: "flower", label: "شاخه گل", sub: "تعهد غیرنقدی", unit: "FLOWER", tone: "#be123c", defaultTitle: "شاخه گل" },
  { key: "hajj_trip", label: "سفر زیارتی", sub: "مکه و مدینه", unit: "HAJJ_TRIP", tone: "#0e7490", defaultTitle: "سفر زیارتی مکه و مدینه" },
  { key: "item", label: "مورد دیگر", sub: "تعهد غیرسکه دلخواه", unit: "ITEM", tone: "#8b4c24", defaultTitle: "" },
] as const;

type UndatedModeKey = (typeof UNDATED_MODES)[number]["key"];

function Check() {
  return (
    <span className="expense-check" aria-hidden="true">
      <Icon name="check" size={11} strokeWidth={3} />
    </span>
  );
}

/**
 * بدهی بدون سررسید — Kashi 2.0 colourful form with dedicated minimal pastel
 * line-SVG logos for coins, Toman, کلام‌الله, شاخه گل, سفر زیارتی مکه و مدینه,
 * and custom items. Kept out of net worth.
 */
export function UndatedForm({ onDone }: { onDone?: () => void }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createUndatedAction, null);
  const [mode, setMode] = useState<UndatedModeKey>("coin");
  const [coin, setCoin] = useState<Coin>("EMAMI");
  const [title, setTitle] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [startDate, setStartDate] = useState("");
  const [inflation, setInflation] = useState("");
  useResetOnOk(state, () => (setTitle(""), setQty(""), setNote(""), setInflation("")), onDone);

  const activeMode = UNDATED_MODES.find((m) => m.key === mode) ?? UNDATED_MODES[0]!;
  const isCoin = mode === "coin";
  const isToman = mode === "toman";
  const unitValue = isCoin ? coin : activeMode.unit;

  function selectMode(next: UndatedModeKey) {
    setMode(next);
    const m = UNDATED_MODES.find((x) => x.key === next);
    if (m && m.defaultTitle && (!title.trim() || UNDATED_MODES.some((x) => x.defaultTitle === title.trim()))) {
      setTitle(m.defaultTitle);
    }
    if (next === "quran" || next === "hajj_trip") {
      setQty((prev) => (prev.trim() ? prev : "1"));
    } else if (next === "toman" || next === "coin") {
      setQty("");
    }
  }

  return (
    <form action={action} className="expense-form gl-form undated-form space-y-3 p-3 sm:p-4" dir="rtl">
      <input type="hidden" name="direction" value="payable" />
      <input type="hidden" name="unit" value={unitValue} />

      <div className="undated-hero" style={{ ["--und-tone" as string]: activeMode.tone } as CSSProperties}>
        <UndatedItemMark unit={unitValue} title={title} size={42} />
        <div className="min-w-0 flex-1">
          <span className="undated-hero-eyebrow">بدهی بدون سررسید · {activeMode.label}</span>
          <b className="undated-hero-title">{title.trim() || activeMode.defaultTitle || "عنوان تعهد"}</b>
        </div>
        {qty.trim() && (
          <span className="undated-hero-qty num" dir="rtl">
            {isToman ? `${Number(qty).toLocaleString("fa-IR")} تومان` : `${qty} ${activeMode.label}`}
          </span>
        )}
      </div>

      <section className="card expense-card" aria-label="نوع قلم تعهدی">
        <header className="expense-head">
          <h2>نوع قلم تعهدی</h2>
        </header>
        <div className="undated-mode-grid" role="radiogroup" aria-label="نوع بدهی بدون سررسید">
          {UNDATED_MODES.map((m) => {
            const on = mode === m.key;
            return (
              <button
                key={m.key}
                type="button"
                role="radio"
                aria-checked={on}
                className="undated-mode-card"
                data-on={on || undefined}
                style={toneVars(m.tone) as CSSProperties}
                onClick={() => selectMode(m.key)}
              >
                <UndatedItemMark unit={m.unit} size={32} />
                <span className="undated-mode-copy">
                  <b>{m.label}</b>
                  <small>{m.sub}</small>
                </span>
                {on && <Check />}
              </button>
            );
          })}
        </div>
      </section>

      <section className="card expense-card" aria-label="جزئیات تعهد">
        <div>
          <label className="label" htmlFor="undated-title">عنوان</label>
          <input
            id="undated-title"
            name="title"
            className="field"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={activeMode.defaultTitle || "مثلاً تعهد خانوادگی"}
            maxLength={80}
            autoComplete="off"
            required
          />
        </div>

        {isToman ? (
          <>
            <div>
              <label className="label">مبلغ به تومان</label>
              <AmountInput name="quantity" value={qty} onValueChange={setQty} className="field num" unit="toman" placeholder="۰" aria-label="مبلغ" />
            </div>
            <details className="plan-menu-edit">
              <summary>
                <Icon name="trend-up" size={16} />
                به‌روز با تورم (اختیاری)
              </summary>
              <div className="plan-menu-form">
                <DualDateInput name="startDate" value={startDate} onChange={setStartDate} label="از تاریخ" showGregorian={false} />
                <input
                  name="inflationPct"
                  className="field num"
                  inputMode="decimal"
                  value={inflation}
                  onChange={(e) => setInflation(e.target.value)}
                  placeholder="تورم سالانه ٪"
                  aria-label="تورم سالانه به درصد"
                  maxLength={6}
                />
                <p className="expense-sub">تخمینی است؛ مبنای رسمی، شاخص روز پرداخت است.</p>
              </div>
            </details>
          </>
        ) : isCoin ? (
          <>
            <div className="expense-squares undated-coins" role="radiogroup" aria-label="نوع سکه">
              {COINS.map(([k, label, meta]) => {
                const on = coin === k;
                return (
                  <button key={k} type="button" role="radio" aria-checked={on} className="expense-square" data-on={on || undefined} onClick={() => setCoin(k)}>
                    {on && <Check />}
                    <span className="expense-square-label">{label}</span>
                    <span className="expense-square-meta">{meta}</span>
                  </button>
                );
              })}
            </div>
            <div>
              <label className="label" htmlFor="undated-qty">تعداد</label>
              <input
                id="undated-qty"
                name="quantity"
                className="field num"
                inputMode="decimal"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="۰"
                maxLength={8}
                autoComplete="off"
              />
            </div>
          </>
        ) : (
          <div>
            <label className="label" htmlFor="undated-qty">
              {mode === "quran" ? "تعداد جلد" : mode === "flower" ? "تعداد شاخه" : mode === "hajj_trip" ? "تعداد سفر" : "تعداد / مقدار"}
            </label>
            <input
              id="undated-qty"
              name="quantity"
              className="field num"
              inputMode="decimal"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="۱"
              maxLength={8}
              autoComplete="off"
            />
          </div>
        )}

        <div>
          <label className="label" htmlFor="undated-note">توضیحات (اختیاری)</label>
          <input
            id="undated-note"
            name="note"
            className="field"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثلاً مشخصات یا شرط اجرا…"
            maxLength={300}
            autoComplete="off"
          />
        </div>

        <p className="expense-note">
          {isCoin ? "ارزش سکه هر روز با قیمت بازار حساب می‌شود. " : ""}در دارایی خالص حساب نمی‌شود.
        </p>
      </section>

      <FormStatus state={state} />
      <button
        type="submit"
        className="btn btn-primary w-full"
        disabled={pending || title.trim().length < 2 || !qty.trim() || (isToman && !!inflation.trim() && !startDate)}
      >
        ثبت بدهی
      </button>
    </form>
  );
}

export function UndatedDeleteButton({ id, title }: { id: string; title: string }) {
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      className="plan-menu-btn"
      aria-label={`حذف ${title}`}
      disabled={busy}
      onClick={() => {
        if (!window.confirm(`«${title}» حذف شود؟`)) return;
        start(async () => {
          const r = await deleteUndatedAction(id);
          if (!r.ok) window.alert(r.message);
        });
      }}
    >
      <Icon name="trash" size={16} />
    </button>
  );
}
