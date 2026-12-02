"use client";

/**
 * «+ افزودن» — one button, one sheet, the same everywhere.
 * Upgraded AddGoalButton with colorful Kashi 2.0 mode tiles (هدف مالی · صندوق ذخیره · رویداد آینده).
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import Icon, { type IconName } from "@/components/ui/Icon";
import Sheet from "@/components/ui/Sheet";
import {
  BudgetCardForm,
  EventCardForm,
  GoalCardForm,
  PlannedCardForm,
  type AccountOpt,
  type RateProps,
} from "./PlanningForms";
import { FundCardForm, UndatedForm } from "./PlanExtraForms";
import { toneVars } from "@/lib/toneColors";

type LauncherProps = {
  /** Header button caption — the empty states pass their own wording. */
  label?: string;
  /** Soft inside an empty state, primary in a page header, hero inside dark-ink hero. */
  variant?: "primary" | "soft" | "hero";
};

function Launcher({
  label,
  variant = "primary",
  title,
  children,
}: LauncherProps & { title: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const btnClass =
    variant === "hero"
      ? "gl-hero-cta"
      : variant === "soft"
        ? "btn btn-soft"
        : "btn btn-primary";
  return (
    <>
      <button
        type="button"
        className={btnClass}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Icon name="plus" size={16} strokeWidth={2.4} />
        {label ?? title}
      </button>
      <Sheet open={open} onClose={close} title={title} wide>
        {/* Mounted per open: every visit starts from a clean form. */}
        {open && children(close)}
      </Sheet>
    </>
  );
}

/** Sheet-level segment — which of the things this page can add. */
function KindSeg<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<[T, string]>;
}) {
  return (
    <div className="expense-seg mx-3 mt-3 sm:mx-4" role="tablist" aria-label="چه چیزی اضافه می‌کنید؟">
      {options.map(([key, text]) => {
        const on = value === key;
        return (
          <button key={key} type="button" role="tab" aria-selected={on} data-on={on || undefined} onClick={() => onChange(key)}>
            {text}
          </button>
        );
      })}
    </div>
  );
}

type FormProps = { accounts: AccountOpt[]; balances?: Record<string, string>; today: string } & RateProps;

export function AddBudgetButton({ accounts, tags, today, label, variant, ...rate }: FormProps & LauncherProps & { tags?: string[] }) {
  return (
    <Launcher title="بودجه جدید" label={label} variant={variant}>
      {(close) => <BudgetCardForm accounts={accounts} tags={tags} today={today} onDone={close} {...rate} />}
    </Launcher>
  );
}

const GOAL_SHEET_MODES: Array<{
  key: "goal" | "fund" | "event";
  title: string;
  hint: string;
  icon: IconName;
  tone: string;
}> = [
  { key: "goal", title: "هدف مالی", hint: "پس‌انداز با سقف و سررسید", icon: "goals", tone: "#0f8a7c" },
  { key: "fund", title: "صندوق ذخیره", hint: "اضطراری، ذخیره یا خانواده", icon: "shield", tone: "#1e5fa8" },
  { key: "event", title: "رویداد آینده", hint: "سفر، مراسم، هدیه یا خرید", icon: "calendar", tone: "#c2691b" },
];

/** اهداف و صندوق‌ها — colorful Kashi 2.0 mode tiles for Goal, Fund, or Event. */
export function AddGoalButton({
  accounts,
  balances,
  today,
  label,
  variant,
  initialKind = "goal",
  ...rate
}: FormProps & LauncherProps & { initialKind?: "goal" | "fund" | "event" }) {
  const [kind, setKind] = useState<"goal" | "fund" | "event">(initialKind);
  const sheetTitle = kind === "goal" ? "هدف جدید" : kind === "fund" ? "صندوق جدید" : "رویداد جدید";
  return (
    <Launcher title={sheetTitle} label={label ?? "افزودن"} variant={variant}>
      {(close) => (
        <div className="gl-sheet-wrap">
          <div className="gl-mode-tiles" role="tablist" aria-label="چه چیزی اضافه می‌کنید؟">
            {GOAL_SHEET_MODES.map((m) => {
              const on = kind === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  className="gl-mode-tile"
                  data-on={on || undefined}
                  style={toneVars(m.tone) as CSSProperties}
                  onClick={() => setKind(m.key)}
                >
                  <span className="gl-mode-icon" aria-hidden="true">
                    <Icon name={m.icon} size={18} />
                  </span>
                  <span className="gl-mode-copy">
                    <b>{m.title}</b>
                    <small>{m.hint}</small>
                  </span>
                  {on && (
                    <span className="gl-mode-check" aria-hidden="true">
                      <Icon name="check" size={11} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {kind === "goal" && <GoalCardForm accounts={accounts} balances={balances} today={today} onDone={close} {...rate} />}
          {kind === "fund" && <FundCardForm accounts={accounts} balances={balances} onDone={close} />}
          {kind === "event" && <EventCardForm today={today} onDone={close} {...rate} />}
        </div>
      )}
    </Launcher>
  );
}

/** پیش‌بینی مالی — a planned transaction, a goal or an event. */
export function AddPlanButton({ accounts, balances, today, label, variant, ...rate }: FormProps & LauncherProps) {
  const [kind, setKind] = useState<"planned" | "goal" | "event">("planned");
  return (
    <Launcher title="افزودن برنامه" label={label ?? "برنامه جدید"} variant={variant}>
      {(close) => (
        <>
          <KindSeg
            value={kind}
            onChange={setKind}
            options={[
              ["planned", "تراکنش برنامه‌ریزی‌شده"],
              ["goal", "هدف مالی"],
              ["event", "رویداد آینده"],
            ]}
          />
          {kind === "planned" && <PlannedCardForm accounts={accounts} balances={balances} today={today} onDone={close} {...rate} />}
          {kind === "goal" && <GoalCardForm accounts={accounts} balances={balances} today={today} onDone={close} {...rate} />}
          {kind === "event" && <EventCardForm today={today} onDone={close} {...rate} />}
        </>
      )}
    </Launcher>
  );
}

/**
 * تعهدات آینده — a planned payment (rent, tuition, a monthly transfer) or a
 * future event. Installments are not added here: they come from the debt they
 * belong to («ثبت بدهی یا طلب»).
 */
export function AddCommitmentButton({ accounts, balances, today, label, variant, ...rate }: FormProps & LauncherProps) {
  const [kind, setKind] = useState<"planned" | "event">("planned");
  return (
    <Launcher title="ثبت تعهد" label={label ?? "ثبت تعهد"} variant={variant}>
      {(close) => (
        <>
          <KindSeg
            value={kind}
            onChange={setKind}
            options={[
              ["planned", "پرداخت برنامه‌ریزی‌شده"],
              ["event", "رویداد آینده"],
            ]}
          />
          {kind === "planned" && <PlannedCardForm accounts={accounts} balances={balances} today={today} onDone={close} {...rate} />}
          {kind === "event" && <EventCardForm today={today} onDone={close} {...rate} />}
        </>
      )}
    </Launcher>
  );
}

/** بدهی بدون سررسید. */
export function AddUndatedButton({ label, variant }: LauncherProps) {
  return (
    <Launcher title="بدهی بدون سررسید" label={label ?? "بدهی بدون سررسید"} variant={variant}>
      {(close) => <UndatedForm onDone={close} />}
    </Launcher>
  );
}
