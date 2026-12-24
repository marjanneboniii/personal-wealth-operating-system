"use client";

/**
 * بودجه‌ها — Kashi 2.0 Web & PWA redesign + Integrated Liquidity Funding Flow.
 *
 * Key upgrades:
 *  - Dedicated KPI tiles below the ring so 8-10 digit Toman figures never collide/overflow.
 *  - Priority tags (فوری، ضروری، اختیاری، ازقلم‌افتاده) & lifecycle statuses (ثبت‌شده، در انتظار تأمین وجه، تأمین‌شده، پرداخت‌شده، لغوشده).
 *  - Quick registration sheet for urgent, unplanned, or forgotten purchases.
 *  - Live Bank Toman & convertible stablecoin reserves in the hero + per-budget shortfall detection.
 *  - 1-click guided Liquidity Funding Flow (Cash Loop) sheet.
 */
import { useMemo, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  addBudgetItemAction,
  deleteBudgetAction,
  deleteBudgetItemAction,
  updateBudgetItemAction,
  type ActionResult,
} from "@/app/actions";
import {
  quickCreateBudgetPurchaseAction,
  updateBudgetMetaAction,
} from "@/app/actions/liquidity";
import AmountInput from "@/components/ui/AmountInput";
import AssetLogo from "@/components/ui/AssetLogo";
import { IranLogo } from "@/components/ui/IranLogo";
import Icon, { type IconName } from "@/components/ui/Icon";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import Sheet from "@/components/ui/Sheet";
import LiquidityFlowSheet, { type LiquidityFlowSeed } from "@/components/planning/LiquidityFlowSheet";
import { PaymentBrandMark } from "@/components/planning/PaymentBrandMark";
import { PresetItemLogo } from "@/components/assistant/PresetItemLogo";
import PurchaseFundingSheet, { type PurchaseFundingSeed } from "@/components/planning/PurchaseFundingSheet";
import { returnPurchaseCaseAction } from "@/app/actions/purchaseCase";
import { EXPENSE_GROUP_LOOK, FALLBACK_LOOK } from "@/components/forms/txKit";
import { EXPENSE_CATEGORY_CATALOG } from "@/features/categories/catalog";
import { budgetTemplate } from "@/features/planning/budgetTemplates";
import { knownWalletOf, walletLogoFor } from "@/features/setup/holdingWallets";
import type { listBudgets } from "@/features/planning/service";
import {
  PAYMENT_METHOD_LABELS,
  SAYAD_STAGE_LABELS,
  type BudgetObligationsOverview,
  type BudgetPlanStatus,
  type ExistingLoanOption,
  type FundingStatus,
  type PurchaseCaseView,
  type PurchaseStatus,
} from "@/features/budgets/purchaseCaseTypes";
import type {
  BudgetItemStatus,
  BudgetPriority,
  LiquidityAccountSummary,
  LiquidityFlowItem,
  LiquidityOverview,
} from "@/features/liquidity/service";
import { faCount, formatDate, formatJalaliIso, formatMoney } from "@/lib/format";
import { toneVars } from "@/lib/toneColors";

type Budget = Awaited<ReturnType<typeof listBudgets>>[number];
type Line = Budget["items"][number];

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const toman = (v: string | number) => formatMoney(String(Math.round(Number(v) || 0)), "IRT");
const usd = (v: string | number) => formatMoney(String(v || 0), "USD");
const pct = (n: number) => `${Math.round(n).toLocaleString("fa-IR")}٪`;

function isHistoryBudget(b: Budget, today: string): boolean {
  const s = (b.itemStatus || "registered") as BudgetItemStatus;
  return s === "paid" || s === "cancelled" || b.periodEnd < today;
}

// Kashi 2.0 semantic palette — zero purple
const ROTATING_TONES = ["#0f8a7c", "#2d64b3", "#b87a1a", "#c94a59", "#0f889e", "#3b8f5c"];

const PRIORITY_META: Record<
  BudgetPriority,
  { label: string; tone: "neg" | "teal" | "muted" | "warn"; icon: IconName }
> = {
  urgent: { label: "فوری", tone: "neg", icon: "sparkle" },
  essential: { label: "ضروری", tone: "teal", icon: "check" },
  optional: { label: "اختیاری", tone: "muted", icon: "budgets" },
  forgotten: { label: "ازقلم‌افتاده", tone: "warn", icon: "info" },
};

const STATUS_META: Record<
  BudgetItemStatus,
  { label: string; tone: "muted" | "warn" | "info" | "pos" | "neg" }
> = {
  registered: { label: "ثبت‌شده", tone: "muted" },
  awaiting_funding: { label: "در انتظار تأمین وجه", tone: "warn" },
  funded: { label: "تأمین‌شده", tone: "info" },
  paid: { label: "پرداخت‌شده", tone: "pos" },
  cancelled: { label: "لغوشده", tone: "neg" },
};

const FLOW_STEP_BADGE: Record<string, string> = {
  planned: "مرحله ۱ از ۳ — فروش استیبل‌کوین",
  converted: "مرحله ۲ از ۳ — انتقال به بانک",
  transferred: "مرحله ۳ از ۳ — پرداخت هزینه",
};

const PLAN_STATUS_FA: Record<BudgetPlanStatus, string> = {
  planned: "برنامه‌ریزی‌شده",
  in_progress: "در حال اجرا",
  completed: "تکمیل‌شده",
  cancelled: "لغوشده",
};

const FUNDING_STATUS_FA: Record<FundingStatus, string> = {
  unspecified: "منبع نامشخص",
  awaiting_funding: "در انتظار تأمین",
  partially_funded: "تأمین جزئی",
  fully_funded: "تأمین کامل",
};

const PURCHASE_STATUS_FA: Record<PurchaseStatus, { label: string; tone: "muted" | "info" | "warn" | "pos" | "neg" }> = {
  not_purchased: { label: "خرید انجام نشده", tone: "muted" },
  purchased: { label: "خریداری‌شده", tone: "info" },
  partially_paid: { label: "پرداخت جزئی", tone: "warn" },
  fully_paid: { label: "پرداخت کامل", tone: "pos" },
  active_debt: { label: "دارای بدهی و اقساط فعال", tone: "warn" },
  returned: { label: "مرجوع‌شده", tone: "neg" },
};

function categoryLookForBudget(name: string) {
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
  return { icon: "budgets" as const, color: ROTATING_TONES[hash % ROTATING_TONES.length]! };
}

function statusOf(usage: number, over: boolean, itemStatus?: BudgetItemStatus) {
  if (itemStatus === "paid") {
    if (over || usage > 100) return { color: "var(--negative)", label: "بیش از سقف", tone: "neg" as const };
    return { color: "var(--positive)", label: "تکمیل‌شده", tone: "pos" as const };
  }
  if (itemStatus === "cancelled") {
    return { color: "var(--text-3)", label: "لغوشده", tone: "muted" as const };
  }
  if (over || usage >= 100) return { color: "var(--negative)", label: "خارج از سقف", tone: "neg" as const };
  if (usage >= 80) return { color: "var(--warning)", label: "نزدیک به سقف", tone: "warn" as const };
  return { color: "var(--positive)", label: "در چارچوب", tone: "pos" as const };
}

function Ring({
  value,
  color,
  size = 68,
  stroke = 7,
  children,
}: {
  value: number;
  color: string;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <span className="bgt-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bgt-track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="bgt-ring-label">{children}</span>
    </span>
  );
}

function Countdown({ start, end, today }: { start: string; end: string; today: string }) {
  if (today > end) return <span className="bgt-pill">پایان یافته</span>;
  if (today < start) return <span className="bgt-pill">{faCount(daysBetween(today, start))} روز تا شروع</span>;
  const left = daysBetween(today, end);
  return <span className="bgt-pill">{left === 0 ? "امروز" : `${faCount(left)} روز مانده`}</span>;
}

/* ───────────── Quick Urgent / Unplanned / Forgotten Purchase Sheet ───────────── */

function QuickPurchaseSheet({
  open,
  onClose,
  today,
  liquidity,
  onStartFlow,
}: {
  open: boolean;
  onClose: () => void;
  today: string;
  liquidity: LiquidityOverview;
  onStartFlow: (seed: LiquidityFlowSeed) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [priority, setPriority] = useState<BudgetPriority>("urgent");
  const [periodStart, setPeriodStart] = useState(today);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  const amountNum = Number(amount) || 0;
  const bankTotal = Number(liquidity.totalBankToman || 0);
  const shortfall = Math.max(0, amountNum - bankTotal);

  const submit = (launchFunding: boolean) => {
    setErr(null);
    start(async () => {
      const res = await quickCreateBudgetPurchaseAction({
        name,
        amountToman: amount,
        priority,
        itemStatus: launchFunding && shortfall > 0 ? "awaiting_funding" : "registered",
        periodStart,
      });
      if (!res.ok) {
        setErr(res.message);
        return;
      }
      router.refresh();
      onClose();
      if (launchFunding && res.budgetId) {
        onStartFlow({
          title: name.trim(),
          targetToman: amount,
          budgetId: res.budgetId,
        });
      }
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title="ثبت سریع خرید فوری یا ازقلم‌افتاده">
      <div className="space-y-4 p-4">
        <p className="muted text-[length:var(--fs-xs)] leading-6">
          خریدهای پیش‌بینی‌نشده، فوری یا مواردی که قبلاً فراموش کرده‌اید را در چند ثانیه وارد بودجه کنید و در صورت کسری بانکی، مسیر تأمین وجه را شروع کنید.
        </p>

        <div className="bgt-priority-grid" role="radiogroup" aria-label="نوع و اولویت هزینه">
          {(["urgent", "essential", "optional", "forgotten"] as BudgetPriority[]).map((p) => {
            const m = PRIORITY_META[p];
            return (
              <button
                key={p}
                type="button"
                className="bgt-priority-tile"
                data-on={priority === p || undefined}
                data-tone={m.tone}
                onClick={() => setPriority(p)}
              >
                <Icon name={m.icon} size={15} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <label className="block">
          <span className="label">عنوان خرید یا هزینه</span>
          <input
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="مثلاً تعمیر ماشین، خرید لباسشویی، هدیه تولد"
          />
        </label>

        <div className="liq-grid-2">
          <label className="block">
            <span className="label">مبلغ برآوردی (تومان)</span>
            <AmountInput
              value={amount}
              onValueChange={setAmount}
              className="field num"
              unit="toman"
              aria-label="مبلغ برآوردی"
            />
          </label>
          <div className="block">
            <span className="label">تاریخ شروع</span>
            <JalaliDatePicker value={periodStart} onChange={setPeriodStart} />
          </div>
        </div>

        {amountNum > 0 && (
          <div className="liq-variance" data-tone={shortfall > 0 ? "warn" : "pos"}>
            <div className="liq-variance-row">
              <span>{shortfall > 0 ? "کسری نسبت به نقدینگی بانکی:" : "وضعیت پوشش بانکی:"}</span>
              <b className="num" dir="rtl">
                {shortfall > 0 ? toman(shortfall) : "از موجودی بانکی قابل پرداخت است"}
              </b>
            </div>
            {shortfall > 0 && Number(liquidity.totalStablecoinToman) > 0 && (
              <p className="liq-variance-note">
                موجودی استیبل‌کوین قابل تبدیل شما: {toman(liquidity.totalStablecoinToman)} — می‌توانید بلافاصله مسیر تأمین وجه را باز کنید.
              </p>
            )}
          </div>
        )}

        {err && <p className="neg text-[length:var(--fs-xs)]">{err}</p>}

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="btn btn-soft flex-1"
            disabled={pending || !name.trim() || amountNum <= 0}
            onClick={() => submit(false)}
          >
            {pending ? "در حال ثبت…" : "ثبت در بودجه"}
          </button>
          {shortfall > 0 && (
            <button
              type="button"
              className="btn btn-primary flex-1"
              disabled={pending || !name.trim() || amountNum <= 0}
              onClick={() => submit(true)}
            >
              ثبت و شروع تأمین وجه
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/* ───────────── Budget Priority & Status Editor Sheet ───────────── */

function MetaSheet({ budget, onClose }: { budget: Budget | null; onClose: () => void }) {
  const router = useRouter();
  const [priority, setPriority] = useState<BudgetPriority>(
    ((budget?.priority as BudgetPriority) || "essential"),
  );
  const [itemStatus, setItemStatus] = useState<BudgetItemStatus>(
    ((budget?.itemStatus as BudgetItemStatus) || "registered"),
  );
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  if (!budget) return null;

  const save = () => {
    setErr(null);
    start(async () => {
      const res = await updateBudgetMetaAction({
        budgetId: budget.id,
        priority,
        itemStatus,
      });
      if (!res.ok) {
        setErr(res.message);
        return;
      }
      router.refresh();
      onClose();
    });
  };

  return (
    <Sheet open onClose={onClose} title={`اولویت و وضعیت — ${budget.name}`}>
      <div className="space-y-4 p-4">
        <div className="space-y-2">
          <span className="label">اولویت هزینه</span>
          <div className="bgt-priority-grid">
            {(["urgent", "essential", "optional", "forgotten"] as BudgetPriority[]).map((p) => {
              const m = PRIORITY_META[p];
              return (
                <button
                  key={p}
                  type="button"
                  className="bgt-priority-tile"
                  data-on={priority === p || undefined}
                  data-tone={m.tone}
                  onClick={() => setPriority(p)}
                >
                  <Icon name={m.icon} size={15} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="label">وضعیت چرخه پرداخت</span>
          <div className="flex flex-wrap gap-2">
            {(["registered", "awaiting_funding", "funded", "paid", "cancelled"] as BudgetItemStatus[]).map(
              (st) => {
                const m = STATUS_META[st];
                return (
                  <button
                    key={st}
                    type="button"
                    className="bgt-chip"
                    data-on={itemStatus === st || undefined}
                    onClick={() => setItemStatus(st)}
                  >
                    {m.label}
                  </button>
                );
              },
            )}
          </div>
        </div>

        {err && <p className="neg text-[length:var(--fs-xs)]">{err}</p>}

        <button type="button" className="btn btn-primary w-full" disabled={pending} onClick={save}>
          {pending ? "در حال ذخیره…" : "ذخیره تغییرات"}
        </button>
      </div>
    </Sheet>
  );
}

/* ───────────── Line editor & Delete sheet ───────────── */

type Editing = { budget: Budget; line: Line | null } | null;

function LineSheet({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(editing?.line?.title ?? "");
  const [amount, setAmount] = useState(editing?.line && editing.line.amountToman !== "0" ? editing.line.amountToman : "");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  if (!editing) return null;
  const { budget, line } = editing;

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn();
      setResult(res);
      if (res.ok) {
        onClose();
        router.refresh();
      }
    });

  return (
    <Sheet open onClose={onClose} title={line ? `ویرایش «${line.title}»` : `قلم تازه — ${budget.name}`}>
      <div className="space-y-4 p-4">
        <label className="block">
          <span className="label">عنوان قلم</span>
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="مثلاً حلقه" />
        </label>
        <label className="block">
          <span className="label">سقف این قلم</span>
          <AmountInput value={amount} onValueChange={setAmount} className="field num" unit="toman" placeholder="اختیاری" aria-label="سقف این قلم" />
        </label>
        {line && (
          <p className="muted text-[length:var(--fs-xs)] leading-5">
            برچسب این قلم <b>#{line.tag}</b> است و با تغییر عنوان عوض نمی‌شود.
          </p>
        )}
        {result && !result.ok && <p className="neg text-[length:var(--fs-xs)]">{result.message}</p>}
        <div className="flex gap-2">
          {line && (
            <button type="button" className="btn btn-ghost" style={{ color: "var(--negative)" }} disabled={pending} onClick={() => run(() => deleteBudgetItemAction(line.id))}>
              <Icon name="trash" size={15} />
              حذف
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary flex-1 disabled:opacity-40"
            disabled={pending || !title.trim()}
            onClick={() =>
              run(() =>
                line
                  ? updateBudgetItemAction(line.id, { title, amountToman: amount || "0" })
                  : addBudgetItemAction(budget.id, { title, amountToman: amount || "0" }),
              )
            }
          >
            {pending ? "در حال ثبت…" : line ? "ذخیره" : "افزودن قلم"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function DeleteSheet({ budget, onClose }: { budget: Budget | null; onClose: () => void }) {
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  if (!budget) return null;
  return (
    <Sheet open onClose={onClose} title="حذف بودجه">
      <div className="space-y-4 p-4">
        <p className="text-[length:var(--fs-sm)] leading-6">
          بودجه «{budget.name}» {budget.items.length ? `و ${faCount(budget.items.length)} قلم آن ` : ""}حذف شود؟ هزینه‌های ثبت‌شده و برچسب‌هایشان دست‌نخورده می‌مانند.
        </p>
        {result && !result.ok && <p className="neg text-[length:var(--fs-xs)]">{result.message}</p>}
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost flex-1" onClick={onClose}>
            انصراف
          </button>
          <button
            type="button"
            className="btn btn-primary flex-1"
            style={{ background: "var(--negative)", borderColor: "var(--negative)" }}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await deleteBudgetAction(budget.id);
                setResult(res);
                if (res.ok) {
                  onClose();
                  router.refresh();
                }
              })
            }
          >
            {pending ? "در حال حذف…" : "حذف بودجه"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/* ───────────── Cards (Zero Number Overlap) ───────────── */

const expenseHref = (tag: string, title: string, capToman: string, spentToman: string) => {
  const left = Number(capToman) - Number(spentToman);
  const params: Record<string, string> = { type: "expense", tags: tag, title };
  if (Number(capToman) > 0 && left > 0) params.irtAmount = String(Math.round(left));
  return `/new?${new URLSearchParams(params).toString()}`;
};

function PurchaseCaseSummaryPanel({
  cases,
  onReturnCase,
}: {
  cases: PurchaseCaseView[];
  onReturnCase: (caseId: string) => void;
}) {
  if (cases.length === 0) return null;
  return (
    <div className="pf-case-list">
      {cases.map((c) => {
        const pBadge = PURCHASE_STATUS_FA[c.purchaseStatus] ?? PURCHASE_STATUS_FA.not_purchased;
        const actualNum = Number(c.actualPurchaseToman || 0);
        const snapRate = Number(c.snapshot?.fxRateIrtPerUsd || 0);
        const historicalUsd = actualNum > 0 && snapRate > 0 ? actualNum / snapRate : 0;
        return (
          <div key={c.id} className="pf-case-panel">
            <div className="pf-case-head">
              <div className="min-w-0">
                <b className="text-[length:var(--fs-xs)]">تأمین مالی و تعهدات</b>
                {c.merchantName && (
                  <span className="muted text-[length:var(--fs-micro)] mr-1.5">· {c.merchantName}</span>
                )}
                {c.purchaseDate && (
                  <span className="muted num text-[length:var(--fs-micro)] mr-1.5">
                    · {formatJalaliIso(c.purchaseDate)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {c.sources.length > 1 && (
                  <span className="bgt-status-pill" data-tone="info">پرداخت ترکیبی</span>
                )}
                <span className="bgt-status-pill" data-tone="muted">{PLAN_STATUS_FA[c.budgetPlanStatus]}</span>
                <span className="bgt-status-pill" data-tone="info">{FUNDING_STATUS_FA[c.fundingStatus]}</span>
                <span className="bgt-status-pill" data-tone={pBadge.tone}>{pBadge.label}</span>
              </div>
            </div>

            <div className="pf-case-metrics">
              <div data-tone="muted">
                <span>خرید واقعی</span>
                <b className="num" dir="rtl">{toman(c.actualPurchaseToman || c.estimatedToman)}</b>
                {historicalUsd > 0 && (
                  <small className="muted num text-[length:var(--fs-micro)] block" dir="rtl">
                    {usd(historicalUsd)} (نرخ {toman(snapRate)})
                  </small>
                )}
              </div>
              <div data-tone="pos">
                <span>پرداخت نقدی</span>
                <b className="num" dir="rtl">{toman(c.totalCashPaidToman)}</b>
              </div>
              <div data-tone={Number(c.remainingDebtToman) > 0 ? "warn" : "pos"}>
                <span>مانده بدهی</span>
                <b className="num" dir="rtl">
                  {toman(c.remainingDebtToman)}
                </b>
              </div>
            </div>

            {c.sources.length > 0 && (
              <ul className="pf-case-sources">
                {c.sources.map((s, idx) => {
                  const href =
                    s.sourceType === "sayad_cheque"
                      ? "/cheques"
                      : s.debtId
                        ? "/debts"
                        : s.entryId
                          ? "/transactions"
                          : null;
                  const markKind =
                    s.sourceType === "sayad_cheque"
                      ? "sayad_cheque"
                      : s.sourceType === "bnpl_installment" || s.sourceType === "wallet_credit"
                        ? "bnpl"
                        : s.sourceType === "bank_cash" || s.sourceType === "cash"
                          ? "bank"
                          : s.sourceType === "existing_loan" || s.sourceType === "new_loan"
                            ? "loan"
                            : s.sourceType === "asset_sale" || s.sourceType === "gold_asset_sale"
                              ? "asset"
                              : "other";
                  const valTone =
                    markKind === "bnpl" || markKind === "sayad_cheque"
                      ? "warn"
                      : markKind === "bank"
                        ? "pos"
                        : "info";
                  const inner = (
                    <>
                      <span className="min-w-0 flex items-center gap-2">
                        <span className="pf-source-mark-wrap">
                          <PaymentBrandMark
                            kind={markKind}
                            bankName={s.accountName}
                            providerName={s.providerName}
                            title={s.label}
                            size={26}
                          />
                          <span className="bgt-step-order-badge pf-source-order" aria-hidden="true">
                            {faCount(idx + 1)}
                          </span>
                        </span>
                        <span className="truncate">{s.label}</span>
                        <small className="pf-method-tag">{PAYMENT_METHOD_LABELS[s.paymentMethod]}</small>
                      </span>
                      <b className="bgt-step-val-pill bgt-step-val-nowrap num shrink-0" data-tone={valTone} dir="rtl">
                        {toman(s.amountToman)}
                      </b>
                    </>
                  );
                  return (
                    <li key={s.id} className="pf-case-source-item">
                      {href ? (
                        <Link href={href} className="pf-source-link">
                          {inner}
                        </Link>
                      ) : (
                        <span className="pf-source-link">{inner}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {(c.remainingInstallments > 0 || c.pendingChequesCount > 0) && (
              <div className="pf-case-obligation">
                <span>
                  {c.remainingInstallments > 0 ? `${faCount(c.remainingInstallments)} قسط باقی‌مانده` : ""}
                  {c.pendingChequesCount > 0
                    ? `${c.remainingInstallments > 0 ? " · " : ""}${faCount(c.pendingChequesCount)} چک در جریان`
                    : ""}
                  {c.nextInstallmentToman ? ` · قسط بعدی ${toman(c.nextInstallmentToman)}` : ""}
                  {c.nextDueDate ? ` (${formatDate(c.nextDueDate)})` : ""}
                </span>
                <Link href={c.pendingChequesCount > 0 ? "/cheques" : "/debts"} className="pf-case-nav">
                  مدیریت تعهدات ←
                </Link>
              </div>
            )}

            {c.purchaseStatus !== "returned" && (
              <div className="flex justify-end">
                <button
                  type="button"
                  className="liq-mini-btn"
                  style={{ color: "var(--negative)" }}
                  onClick={() => onReturnCase(c.id)}
                >
                  ثبت مرجوعی و برگشت سند
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const FLOW_ASSET_FA: Record<string, string> = {
  USDT: "تتر",
  USDC: "یو اس دی کوین",
  DAI: "دای",
  USDG: "دلار جهانی",
  USDE: "یو اس دی ای",
  USDS: "یو اس دی اس",
  USD: "دلار",
  IRT: "تومان",
};

function flowAssetName(symbol: string | null | undefined) {
  if (!symbol) return "استیبل‌کوین";
  return FLOW_ASSET_FA[symbol.trim().toUpperCase()] ?? symbol;
}

function AccountInlineBadge({
  acc,
  fallbackSymbol,
  fallbackKind,
}: {
  acc?: LiquidityAccountSummary;
  fallbackSymbol?: string | null;
  fallbackKind: "stable" | "exchange" | "bank" | "account";
}) {
  if (fallbackKind === "stable") {
    const sym = acc?.symbol || fallbackSymbol || "USDT";
    return (
      <span className="bgt-acc-chip">
        <AssetLogo
          symbol={sym}
          name={acc?.name ?? sym}
          logoUrl={acc?.logoUrl}
          coingeckoId={acc?.coingeckoId}
          size={16}
          radius={999}
          fill
        />
        <span>{flowAssetName(sym)}</span>
      </span>
    );
  }
  const label = acc?.bankName || acc?.walletName || acc?.name;
  if (!label) return null;
  if (fallbackKind === "bank" || acc?.walletKind === "bank" || acc?.bankName) {
    return (
      <span className="bgt-acc-chip">
        <IranLogo name={acc?.bankName || label} category="bank" size={16} />
        <span>{label}</span>
      </span>
    );
  }
  const rawCandidates = [acc?.walletName || "", acc?.name || "", label];
  const splitCandidates = rawCandidates.flatMap((raw) => {
    const parts = raw.trim().split(/\s+[-—–]\s+/);
    return parts.length >= 2 ? [raw, parts[parts.length - 1]!] : [raw];
  });
  let wallet = null;
  for (const cand of splitCandidates) {
    if (!cand) continue;
    const found = knownWalletOf(cand);
    if (found) {
      wallet = found;
      break;
    }
  }
  const resolvedLogo = (wallet ? walletLogoFor(wallet.name) : null) || acc?.logoUrl || null;
  return (
    <span className="bgt-acc-chip">
      <AssetLogo
        name={wallet?.name || label}
        brandName={wallet?.name || acc?.walletName || label}
        logoUrl={acc?.logoUrl}
        userLogoUrl={resolvedLogo}
        assetType="company"
        size={16}
        radius={5}
        fill
      />
      <span>{label}</span>
    </span>
  );
}

function BudgetFlowHistoryPanel({
  flows,
  onOpenFlow,
  inHistory = false,
  accountLookup,
}: {
  flows: LiquidityFlowItem[];
  onOpenFlow: (flow: LiquidityFlowItem) => void;
  inHistory?: boolean;
  accountLookup?: Map<string, LiquidityAccountSummary>;
}) {
  if (flows.length === 0) return null;
  return (
    <details className="bgt-history" open={flows.some((f) => f.status !== "paid")}>
      <summary className="bgt-history-summary">
        <span className="bgt-history-title">
          <span className="bgt-history-icon">
            <Icon name="clock" size={14} />
          </span>
          تاریخچه تأمین وجه و خرید
          <span className="bgt-history-count num">{faCount(flows.length)}</span>
        </span>
        <Icon name="chevronDown" size={14} className="bgt-history-chev" />
      </summary>

      <div className="bgt-history-list">
        {flows.map((f) => {
          const tradeFee = Number(f.tradeFeeToman || 0);
          const transferFee = Number(f.transferFeeToman || 0);
          const totalFees = tradeFee + transferFee;
          const netBank = Number(f.actualTransferToman || 0);
          const grossTransfer = netBank + transferFee;
          const actualExpense = Number(f.actualExpenseToman || 0);
          const variance = Number(f.expenseVarianceToman || 0);
          const isPaid = f.status === "paid";
          const qtyNum = Number(f.actualSellQty || 0);
          const step1Date = f.fxEntries?.[f.fxEntries.length - 1]?.date || f.fxDate;
          const step3Usd = Number(f.expenseUsd || 0);
          const step3Rate = Number(f.expenseFxRate || f.exchangeRateToman || 0);
          const srcAcc = f.sourceAccountId ? accountLookup?.get(f.sourceAccountId) : undefined;
          const exchAcc = f.exchangeTomanAccountId ? accountLookup?.get(f.exchangeTomanAccountId) : undefined;
          const bankAcc = f.destBankAccountId ? accountLookup?.get(f.destBankAccountId) : undefined;
          const payAccId = f.expenseEntries?.[f.expenseEntries.length - 1]?.accountId || f.destBankAccountId;
          const payAcc = payAccId ? accountLookup?.get(payAccId) : undefined;
          let stepOrder = 0;
          const step1Num = qtyNum > 0 ? ++stepOrder : 0;
          const step2Num = netBank > 0 ? ++stepOrder : 0;
          const step3Num = actualExpense > 0 ? ++stepOrder : 0;

          return (
            <div key={f.id} className="bgt-history-item" data-status={f.status}>
              <div className="bgt-history-head">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="bgt-history-badge"
                    style={{ ["--hist-tone" as string]: isPaid ? "#0f8a7c" : "#b87a1a" } as CSSProperties}
                  >
                    <Icon name={isPaid ? "check" : "wallet"} size={14} />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <b className="bgt-history-name">{f.title}</b>
                    <span className="bgt-hist-pill num" data-tone="muted" dir="rtl">
                      بودجه مصوب: <b>{toman(f.targetToman)}</b>
                    </span>
                  </div>
                </div>
                <span className="bgt-status-pill" data-tone={isPaid ? "pos" : "warn"}>
                  {isPaid ? "تکمیل‌شده" : FLOW_STEP_BADGE[f.status] || f.status}
                </span>
              </div>

              <div className="bgt-history-steps">
                {qtyNum > 0 && (
                  <div
                    className="bgt-history-step"
                    style={{ ["--step-tone" as string]: "#0f889e" } as CSSProperties}
                  >
                    <span className="bgt-history-step-logo-wrap">
                      <span className="bgt-history-step-logo">
                        <AssetLogo
                          symbol={f.assetSymbol || srcAcc?.symbol || "USDT"}
                          name={flowAssetName(f.assetSymbol)}
                          logoUrl={srcAcc?.logoUrl}
                          coingeckoId={srcAcc?.coingeckoId}
                          size={28}
                          radius={999}
                          fill
                        />
                      </span>
                      <span className="bgt-step-order-badge" aria-hidden="true">
                        {faCount(step1Num)}
                      </span>
                    </span>
                    <div className="bgt-history-step-body">
                      <div className="bgt-history-step-top">
                        <span className="bgt-history-step-title">
                          فروش {flowAssetName(f.assetSymbol)}
                          {exchAcc && (
                            <AccountInlineBadge acc={exchAcc} fallbackKind="exchange" />
                          )}
                          {step1Date ? (
                            <span className="bgt-step-date num"> · {formatJalaliIso(step1Date)}</span>
                          ) : null}
                        </span>
                        <b className="bgt-step-val-pill num" data-tone="cyan" dir="rtl">
                          {qtyNum.toLocaleString("fa-IR", { maximumFractionDigits: 4 })}{" "}
                          {flowAssetName(f.assetSymbol)}
                          {f.exchangeRateToman ? ` × ${toman(f.exchangeRateToman)}` : ""}
                        </b>
                      </div>
                      {(tradeFee > 0 || f.netTomanFromFx) && (
                        <div className="bgt-history-pills">
                          {tradeFee > 0 && (
                            <span className="bgt-hist-pill num" data-tone="neg" dir="rtl">
                              کارمزد: <b>{toman(tradeFee)}</b>
                            </span>
                          )}
                          {f.netTomanFromFx && (
                            <span className="bgt-hist-pill num" data-tone="pos" dir="rtl">
                              خالص صرافی: <b>{toman(f.netTomanFromFx)}</b>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {netBank > 0 && (
                  <div
                    className="bgt-history-step"
                    style={{ ["--step-tone" as string]: "#2d64b3" } as CSSProperties}
                  >
                    <span className="bgt-history-step-logo-wrap">
                      <span className="bgt-history-step-logo">
                        <IranLogo
                          name={bankAcc?.bankName || bankAcc?.name || "بانک"}
                          category="bank"
                          size={28}
                        />
                      </span>
                      <span className="bgt-step-order-badge" aria-hidden="true">
                        {faCount(step2Num)}
                      </span>
                    </span>
                    <div className="bgt-history-step-body">
                      <div className="bgt-history-step-top">
                        <span className="bgt-history-step-title">
                          واریز به {bankAcc?.bankName || bankAcc?.name || "بانک"}
                          {f.transferDate ? (
                            <span className="bgt-step-date num"> · {formatJalaliIso(f.transferDate)}</span>
                          ) : null}
                        </span>
                        <b className="bgt-step-val-pill bgt-step-val-nowrap num" data-tone="info" dir="rtl">
                          {toman(netBank)}
                        </b>
                      </div>
                      {transferFee > 0 && (
                        <div className="bgt-history-pills">
                          <span className="bgt-hist-pill num" data-tone="info" dir="rtl">
                            برداشت: <b>{toman(grossTransfer)}</b>
                          </span>
                          <span className="bgt-hist-pill num" data-tone="neg" dir="rtl">
                            کارمزد: <b>{toman(transferFee)}</b>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {actualExpense > 0 && (
                  <div
                    className="bgt-history-step"
                    style={{ ["--step-tone" as string]: "#0f8a7c" } as CSSProperties}
                  >
                    <span className="bgt-history-step-logo-wrap">
                      <span className="bgt-history-step-logo">
                        <PresetItemLogo title={f.title} size={28} />
                      </span>
                      <span className="bgt-step-order-badge" aria-hidden="true">
                        {faCount(step3Num)}
                      </span>
                    </span>
                    <div className="bgt-history-step-body">
                      <div className="bgt-history-step-top">
                        <span className="bgt-history-step-title">
                          خرید نهایی
                          {payAcc && (
                            <AccountInlineBadge
                              acc={payAcc}
                              fallbackKind={payAcc.walletKind === "bank" || payAcc.bankName ? "bank" : "account"}
                            />
                          )}
                          {f.expenseDate ? (
                            <span className="bgt-step-date num"> · {formatJalaliIso(f.expenseDate)}</span>
                          ) : null}
                        </span>
                        <b className="bgt-step-val-pill bgt-step-val-nowrap num" data-tone="pos" dir="rtl">
                          {toman(actualExpense)}
                        </b>
                      </div>
                      {(step3Usd > 0 || variance < -1000 || variance > 1000 || totalFees > 0) && (
                        <div className="bgt-history-pills">
                          {step3Usd > 0 && (
                            <span className="bgt-hist-pill num" data-tone="info" dir="rtl">
                              معادل تاریخی: <b>{usd(step3Usd)}</b>
                              {step3Rate > 0 ? ` (نرخ ${toman(step3Rate)})` : ""}
                            </span>
                          )}
                          {variance < -1000 && (
                            <span className="bgt-hist-pill num" data-tone="pos" dir="rtl">
                              صرفه‌جویی: <b>{toman(Math.abs(variance))}</b>
                            </span>
                          )}
                          {variance > 1000 && (
                            <span className="bgt-hist-pill num" data-tone="neg" dir="rtl">
                              بیش از سقف: <b>{toman(variance)}</b>
                            </span>
                          )}
                          {totalFees > 0 && (
                            <span className="bgt-hist-pill num" data-tone="warn" dir="rtl">
                              کل کارمزدها: <b>{toman(totalFees)}</b>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="bgt-history-foot">
                <div className="bgt-history-receipts">
                  {f.fxEntryId && (
                    <Link href={`/transactions/receipt?id=${f.fxEntryId}`} className="bgt-hist-action" data-tone="cyan">
                      <Icon name="receipt" size={12} />
                      رسید فروش
                    </Link>
                  )}
                  {f.transferEntryId && (
                    <Link href={`/transactions/receipt?id=${f.transferEntryId}`} className="bgt-hist-action" data-tone="blue">
                      <Icon name="receipt" size={12} />
                      رسید انتقال
                    </Link>
                  )}
                  {f.expenseEntryId && (
                    <Link href={`/transactions/receipt?id=${f.expenseEntryId}`} className="bgt-hist-action" data-tone="teal">
                      <Icon name="receipt" size={12} />
                      رسید خرید
                    </Link>
                  )}
                </div>
                {!inHistory && (
                  <button
                    type="button"
                    className="bgt-hist-action bgt-hist-action-primary"
                    onClick={() => onOpenFlow(f)}
                  >
                    {isPaid ? "جزئیات / اصلاح" : "ادامه مراحل"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </details>
  );
}

function BudgetPurchasesPanel({
  purchases,
  flows,
  cases,
}: {
  purchases: Budget["purchases"];
  flows: LiquidityFlowItem[];
  cases: PurchaseCaseView[];
}) {
  const linkedIds = new Set<string>();
  for (const f of flows) {
    if (f.expenseEntryId) linkedIds.add(f.expenseEntryId);
  }
  for (const c of cases) {
    for (const s of c.sources) {
      if (s.entryId) linkedIds.add(s.entryId);
    }
  }
  const direct = (purchases ?? []).filter((p) => !linkedIds.has(p.id));
  if (direct.length === 0) return null;

  return (
    <details className="bgt-history">
      <summary className="bgt-history-summary">
        <span className="bgt-history-title">
          <span className="bgt-history-icon">
            <Icon name="receipt" size={14} />
          </span>
          سابقه خریدها و اسناد مستقیم
          <span className="bgt-history-count num">{faCount(direct.length)}</span>
        </span>
        <Icon name="chevronDown" size={14} className="bgt-history-chev" />
      </summary>
      <ul className="bgt-purchase-list">
        {direct.map((p) => {
          const usdNum = Number(p.usdAmount || 0);
          const rateNum = Number(p.fxRate || 0);
          return (
            <li key={p.id} className="bgt-purchase-row">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <b className="text-[length:var(--fs-xs)] truncate">{p.description}</b>
                  <span className="bgt-step-date num">{formatJalaliIso(p.entryDate)}</span>
                </div>
                <div className="bgt-history-pills">
                  <span className="bgt-hist-pill num" data-tone="pos" dir="rtl">
                    مبلغ قطعی: <b>{toman(p.irtAmount)}</b>
                  </span>
                  {usdNum > 0 && (
                    <span className="bgt-hist-pill num" data-tone="info" dir="rtl">
                      معادل تاریخی: <b>{usd(usdNum)}</b>
                      {rateNum > 0 ? ` (نرخ ${toman(rateNum)})` : ""}
                    </span>
                  )}
                </div>
              </div>
              <Link href={`/transactions/receipt?id=${p.id}`} className="bgt-hist-action" data-tone="teal">
                <Icon name="receipt" size={12} />
                رسید
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function ProjectCard({
  b,
  today,
  bankTotal,
  inHistory = false,
  activeFlow,
  budgetFlows,
  accountLookup,
  cases,
  onEdit,
  onMeta,
  onDelete,
  onFund,
  onResumeFlow,
  onPurchase,
  onReturnCase,
}: {
  b: Budget;
  today: string;
  bankTotal: number;
  inHistory?: boolean;
  activeFlow?: LiquidityFlowItem;
  budgetFlows: LiquidityFlowItem[];
  accountLookup?: Map<string, LiquidityAccountSummary>;
  cases: PurchaseCaseView[];
  onEdit: (e: Editing) => void;
  onMeta: (b: Budget) => void;
  onDelete: (b: Budget) => void;
  onFund: (seed: LiquidityFlowSeed) => void;
  onResumeFlow: (flow: LiquidityFlowItem) => void;
  onPurchase: (seed: PurchaseFundingSeed) => void;
  onReturnCase: (caseId: string) => void;
}) {
  const t = budgetTemplate(b.template) ?? budgetTemplate("custom")!;
  const pKey: BudgetPriority =
    b.priority && b.priority in PRIORITY_META ? (b.priority as BudgetPriority) : "essential";
  const sKey: BudgetItemStatus =
    b.itemStatus && b.itemStatus in STATUS_META ? (b.itemStatus as BudgetItemStatus) : "registered";
  const pMeta = PRIORITY_META[pKey];
  const sMeta = STATUS_META[sKey];
  const isPaid = sKey === "paid";
  const isClosed = isPaid || sKey === "cancelled";
  const status = statusOf(b.usage, b.over, sKey);
  const planned = b.items.reduce((s, i) => s + Number(i.amountToman), 0);
  const unplanned = Number(b.amountToman) - planned;
  const left = Number(b.remainingToman);
  const neededForRemaining = isClosed ? 0 : Math.max(0, left);
  const bankShortfall = Math.max(0, neededForRemaining - bankTotal);

  return (
    <article className="bgt-project" style={toneVars(t.tone) as CSSProperties} data-cancelled={sKey === "cancelled" || undefined}>
      <header className="bgt-project-head">
        <PresetItemLogo title={b.name} size={46} className="bgt-project-emblem" />
        <div className="min-w-0 flex-1">
          <div className="bgt-title-line">
            <h3 className="bgt-project-name">{b.name}</h3>
            <button
              type="button"
              className="bgt-priority-pill"
              data-tone={pMeta.tone}
              onClick={() => onMeta(b)}
              title="تغییر اولویت یا وضعیت"
            >
              {pMeta.label}
            </button>
          </div>
          <div className="bgt-project-meta">
            <button
              type="button"
              className="bgt-status-pill"
              data-tone={sMeta.tone}
              onClick={() => onMeta(b)}
            >
              {sMeta.label}
            </button>
            <Link
              href={`/transactions?${new URLSearchParams({ tag: b.tag!, range: "all" }).toString()}`}
              className="bgt-tag"
            >
              #{b.tag}
            </Link>
            {!inHistory && <Countdown start={b.periodStart} end={b.periodEnd} today={today} />}
          </div>
        </div>
        <button type="button" className="icon-btn bgt-project-del" aria-label={`حذف بودجه ${b.name}`} onClick={() => onDelete(b)}>
          <Icon name="trash" size={15} />
        </button>
      </header>

      {/* Progress overview + dedicated non-overlapping KPI tiles */}
      <div className="bgt-progress-strip">
        <Ring value={b.usage} color={status.tone === "pos" ? "#2fa987" : status.color} size={58} stroke={5.5}>
          <b className="num bgt-ring-small">{pct(b.usage)}</b>
        </Ring>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="bgt-progress-caption">{status.label}</span>
            {activeFlow ? (
              <button
                type="button"
                className="bgt-shortfall-pill"
                data-tone="info"
                onClick={() => onResumeFlow(activeFlow)}
              >
                {FLOW_STEP_BADGE[activeFlow.status] || "مسیر تأمین فعال"}
              </button>
            ) : !inHistory && bankShortfall > 0 && sKey !== "paid" && sKey !== "cancelled" ? (
              <button
                type="button"
                className="bgt-shortfall-pill"
                data-tone="warn"
                onClick={() =>
                  onFund({
                    title: b.name,
                    targetToman: String(neededForRemaining),
                    budgetId: b.id,
                    budgetTag: b.tag,
                  })
                }
              >
                کسری بانکی: <span className="num">{toman(bankShortfall)}</span>
              </button>
            ) : null}
          </div>
          <span className="bgt-bar" aria-hidden="true">
            <i
              style={{
                width: `${Math.min(100, Math.max(0, b.usage))}%`,
                background: status.tone === "pos" ? "#2fa987" : status.color,
              }}
            />
          </span>
        </div>
      </div>

      {/* Dedicated KPI grid — shows صرفه‌جویی when closed with positive remainder */}
      <dl className="bgt-kpi-grid" data-cols="3">
        <div className="bgt-kpi-tile">
          <dt>خرج شده</dt>
          <dd className="num" dir="rtl">{toman(b.spentToman)}</dd>
        </div>
        <div className="bgt-kpi-tile">
          <dt>سقف بودجه</dt>
          <dd className="num" dir="rtl">{toman(b.amountToman)}</dd>
        </div>
        <div className="bgt-kpi-tile" data-tone={left < 0 ? "neg" : "pos"}>
          <dt>{left < 0 ? "بیش از سقف" : isClosed ? "صرفه‌جویی" : "مانده"}</dt>
          <dd className="num" dir="rtl">{toman(Math.abs(left))}</dd>
        </div>
      </dl>


      {b.items.length > 0 && (
        <ul className="bgt-lines">
          {b.items.map((i, idx) => {
            const s = statusOf(i.usage, i.over);
            const capped = i.amountToman !== "0";
            const lineLeft = Math.max(0, Number(i.amountToman) - Number(i.spentToman));
            const lineTone = ROTATING_TONES[idx % ROTATING_TONES.length]!;
            const barColor = capped && s.tone !== "pos" ? s.color : lineTone;
            return (
              <li
                key={i.id}
                className="bgt-line bgt-line-colorful"
                style={{ ["--line-tone" as string]: lineTone } as CSSProperties}
              >
                <button type="button" className="bgt-line-main" onClick={() => onEdit({ budget: b, line: i })} aria-label={`ویرایش ${i.title}`}>
                  <span className="bgt-line-top">
                    <span className="bgt-line-title-wrap">
                      <span className="bgt-line-dot" aria-hidden="true" />
                      <span className="bgt-line-title">{i.title}</span>
                    </span>
                    <span className="num bgt-line-amount" dir="rtl">
                      {toman(i.spentToman)}
                      {capped && <span className="muted"> از {toman(i.amountToman)}</span>}
                    </span>
                  </span>
                  {capped && i.over && (
                    <span className="bgt-line-over num" dir="rtl">
                      {toman(Number(i.spentToman) - Number(i.amountToman))} بیشتر از برآورد
                    </span>
                  )}
                  <span className="bgt-bar" aria-hidden="true">
                    <i style={{ width: `${capped ? Math.min(100, i.usage) : Number(i.spentToman) > 0 ? 100 : 0}%`, background: barColor }} />
                  </span>
                </button>
                {!inHistory && lineLeft > 0 && (
                  <button
                    type="button"
                    className="bgt-line-fund"
                    aria-label={`تأمین وجه برای ${i.title}`}
                    title="تأمین وجه برای این قلم"
                    onClick={() =>
                      onFund({
                        title: `${b.name} — ${i.title}`,
                        targetToman: String(lineLeft),
                        budgetId: b.id,
                        budgetItemId: i.id,
                        budgetTag: i.tag,
                      })
                    }
                  >
                    <Icon name="wallet" size={14} />
                  </button>
                )}
                {!inHistory && (
                  <Link href={expenseHref(i.tag, i.title, i.amountToman, i.spentToman)} className="bgt-line-add" aria-label={`ثبت هزینه برای ${i.title}`}>
                    <Icon name="plus" size={14} strokeWidth={2.4} />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!isClosed && b.items.length > 0 && unplanned !== 0 && (
        <p className="bgt-unplanned">
          {unplanned > 0 ? `${toman(unplanned)} برای اقلام پیش‌بینی‌نشده` : `مجموع اقلام ${toman(-unplanned)} بیشتر از سقف کل است`}
        </p>
      )}

      <BudgetFlowHistoryPanel flows={budgetFlows} onOpenFlow={onResumeFlow} inHistory={inHistory} accountLookup={accountLookup} />
      <BudgetPurchasesPanel purchases={b.purchases ?? []} flows={budgetFlows} cases={cases} />
      <PurchaseCaseSummaryPanel cases={cases} onReturnCase={onReturnCase} />

      {!inHistory && (
        <footer className="bgt-project-foot">
          <button
            type="button"
            className="bgt-foot-btn"
            onClick={() =>
              activeFlow
                ? onResumeFlow(activeFlow)
                : onFund({
                    title: b.name,
                    targetToman: String(neededForRemaining > 0 ? neededForRemaining : Number(b.amountToman)),
                    budgetId: b.id,
                    budgetTag: b.tag,
                  })
            }
          >
            <Icon name="wallet" size={14} />
            {activeFlow ? "ادامه تأمین وجه" : "تأمین وجه"}
          </button>
          <button type="button" className="bgt-foot-btn" onClick={() => onEdit({ budget: b, line: null })}>
            <Icon name="plus" size={14} strokeWidth={2.2} />
            {b.items.length ? "قلم تازه" : "ریز اقلام"}
          </button>
          <Link href={expenseHref(b.tag!, b.name, b.amountToman, b.spentToman)} className="bgt-foot-btn">
            ثبت هزینه
          </Link>
          <button
            type="button"
            className="bgt-foot-btn bgt-foot-primary"
            onClick={() =>
              onPurchase({
                title: b.name,
                estimatedToman: String(neededForRemaining > 0 ? neededForRemaining : Number(b.amountToman)),
                budgetId: b.id,
                budgetTag: b.tag,
              })
            }
          >
            <Icon name="receipt" size={14} />
            خرید / اقساط
          </button>
        </footer>
      )}
    </article>
  );
}

function CategoryRow({
  b,
  bankTotal,
  inHistory = false,
  budgetFlows,
  accountLookup,
  onMeta,
  onDelete,
  onFund,
  onResumeFlow,
}: {
  b: Budget;
  bankTotal: number;
  inHistory?: boolean;
  budgetFlows: LiquidityFlowItem[];
  accountLookup?: Map<string, LiquidityAccountSummary>;
  onMeta: (b: Budget) => void;
  onDelete: (b: Budget) => void;
  onFund: (seed: LiquidityFlowSeed) => void;
  onResumeFlow: (flow: LiquidityFlowItem) => void;
}) {
  const look = categoryLookForBudget(b.name);
  const pKey: BudgetPriority =
    b.priority && b.priority in PRIORITY_META ? (b.priority as BudgetPriority) : "essential";
  const sKey: BudgetItemStatus =
    b.itemStatus && b.itemStatus in STATUS_META ? (b.itemStatus as BudgetItemStatus) : "registered";
  const pMeta = PRIORITY_META[pKey];
  const isPaid = sKey === "paid";
  const isClosed = isPaid || sKey === "cancelled";
  const status = statusOf(b.usage, b.over, sKey);
  const left = Number(b.remainingToman);
  const ringColor = status.tone === "pos" ? look.color : status.color;
  const needed = isClosed ? 0 : Math.max(0, left);
  const shortfall = Math.max(0, needed - bankTotal);

  return (
    <li className="bgt-cat-card" style={toneVars(look.color) as CSSProperties}>
      <header className="bgt-cat-head">
        <span className="bgt-cat-icon" aria-hidden="true">
          <Icon name={look.icon} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="bgt-cat-title-row">
            <h3 className="bgt-cat-name">{b.name}</h3>
            <button
              type="button"
              className="bgt-priority-pill"
              data-tone={pMeta.tone}
              onClick={() => onMeta(b)}
            >
              {pMeta.label}
            </button>
            <span className={`badge ${status.tone === "neg" ? "badge-neg" : status.tone === "warn" ? "badge-warn" : "badge-pos"}`}>
              {status.label}
            </span>
          </div>
          <p className="bgt-cat-period num">
            {formatJalaliIso(b.periodStart)} ← {formatJalaliIso(b.periodEnd)}
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label={`حذف بودجه ${b.name}`} onClick={() => onDelete(b)}>
          <Icon name="trash" size={15} />
        </button>
      </header>

      <div className="bgt-progress-strip">
        <Ring value={b.usage} color={ringColor} size={54} stroke={6}>
          <b className="num bgt-ring-small">{pct(b.usage)}</b>
        </Ring>
        <div className="min-w-0 flex-1 space-y-1.5">
          {!inHistory && shortfall > 0 && (
            <button
              type="button"
              className="bgt-shortfall-pill"
              data-tone="warn"
              onClick={() => onFund({ title: b.name, targetToman: String(needed), budgetId: b.id })}
            >
              کسری بانکی: <span className="num">{toman(shortfall)}</span>
            </button>
          )}
          <span className="bgt-bar" aria-hidden="true">
            <i style={{ width: `${Math.min(100, Math.max(0, b.usage))}%`, background: ringColor }} />
          </span>
        </div>
      </div>

      <dl className="bgt-kpi-grid" data-cols="3">
        <div className="bgt-kpi-tile">
          <dt>خرج شده</dt>
          <dd className="num" dir="rtl">{toman(b.spentToman)}</dd>
        </div>
        <div className="bgt-kpi-tile">
          <dt>سقف</dt>
          <dd className="num" dir="rtl">{toman(b.amountToman)}</dd>
        </div>
        <div className="bgt-kpi-tile" data-tone={left < 0 ? "neg" : "pos"}>
          <dt>{left < 0 ? "بیش از سقف" : isClosed ? "صرفه‌جویی" : "مانده"}</dt>
          <dd className="num" dir="rtl">{toman(Math.abs(left))}</dd>
        </div>
      </dl>

      <BudgetFlowHistoryPanel flows={budgetFlows} onOpenFlow={onResumeFlow} inHistory={inHistory} accountLookup={accountLookup} />
      <BudgetPurchasesPanel purchases={b.purchases ?? []} flows={budgetFlows} cases={[]} />

      {!inHistory && (
        <footer className="bgt-cat-actions">
          <button
            type="button"
            className="bgt-cat-cta"
            onClick={() =>
              onFund({
                title: b.name,
                targetToman: String(needed > 0 ? needed : Number(b.amountToman)),
                budgetId: b.id,
              })
            }
          >
            <Icon name="wallet" size={13} />
            تأمین وجه
          </button>
          <Link href="/new?type=expense" className="bgt-cat-cta bgt-cat-cta-primary">
            <Icon name="plus" size={13} strokeWidth={2.4} />
            ثبت هزینه
          </Link>
        </footer>
      )}
    </li>
  );
}

/* ───────────── Main Board ───────────── */

const EMPTY_LIQUIDITY: LiquidityOverview = {
  rateIrtPerUsd: "0",
  bankAccounts: [],
  exchangeTomanAccounts: [],
  stablecoinAccounts: [],
  totalBankToman: "0",
  pendingIssuedChequesToman: "0",
  earmarkedToman: "0",
  freeBankToman: "0",
  totalExchangeToman: "0",
  totalStablecoinToman: "0",
};

export default function BudgetsView({
  budgets,
  today,
  liquidity = EMPTY_LIQUIDITY,
  flows = [],
  purchaseCases = [],
  existingLoans = [],
  obligations,
  initialScopeTab = "active",
}: {
  budgets: Budget[];
  today: string;
  liquidity?: LiquidityOverview;
  flows?: LiquidityFlowItem[];
  purchaseCases?: PurchaseCaseView[];
  existingLoans?: ExistingLoanOption[];
  obligations?: BudgetObligationsOverview;
  initialScopeTab?: "active" | "history";
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing>(null);
  const [metaEditing, setMetaEditing] = useState<Budget | null>(null);
  const [deleting, setDeleting] = useState<Budget | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [purchaseSeed, setPurchaseSeed] = useState<PurchaseFundingSeed | null>(null);
  const [, startReturnTransition] = useTransition();

  const [flowSheet, setFlowSheet] = useState<{
    flow?: LiquidityFlowItem | null;
    seed?: LiquidityFlowSeed | null;
  } | null>(null);

  const casesByBudget = useMemo(() => {
    const m = new Map<string, PurchaseCaseView[]>();
    for (const c of purchaseCases) {
      if (!c.budgetId) continue;
      const arr = m.get(c.budgetId) ?? [];
      arr.push(c);
      m.set(c.budgetId, arr);
    }
    return m;
  }, [purchaseCases]);

  const handleReturnCase = (caseId: string) => {
    startReturnTransition(async () => {
      const res = await returnPurchaseCaseAction(caseId, "مرجوعی از صفحه بودجه");
      if (res.ok) router.refresh();
    });
  };

  const [scopeTab, setScopeTab] = useState<"active" | "history">(initialScopeTab);
  const [priorityFilter, setPriorityFilter] = useState<"all" | BudgetPriority>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | BudgetItemStatus>("all");

  const bankTotal = Number(liquidity.totalBankToman || 0);
  const stableTotal = Number(liquidity.totalStablecoinToman || 0);

  const activeFlows = useMemo(
    () => flows.filter((f) => f.status === "planned" || f.status === "converted" || f.status === "transferred"),
    [flows],
  );
  const activeFlowByBudget = useMemo(() => {
    const m = new Map<string, LiquidityFlowItem>();
    for (const f of activeFlows) {
      if (f.budgetId && !m.has(f.budgetId)) m.set(f.budgetId, f);
    }
    return m;
  }, [activeFlows]);
  const accountLookup = useMemo(() => {
    const m = new Map<string, LiquidityAccountSummary>();
    for (const acc of [
      ...(liquidity.bankAccounts ?? []),
      ...(liquidity.exchangeTomanAccounts ?? []),
      ...(liquidity.stablecoinAccounts ?? []),
    ]) {
      m.set(acc.id, acc);
    }
    return m;
  }, [liquidity.bankAccounts, liquidity.exchangeTomanAccounts, liquidity.stablecoinAccounts]);
  const flowsByBudget = useMemo(() => {
    const m = new Map<string, LiquidityFlowItem[]>();
    for (const f of flows) {
      if (!f.budgetId || f.status === "cancelled") continue;
      const arr = m.get(f.budgetId) ?? [];
      arr.push(f);
      m.set(f.budgetId, arr);
    }
    return m;
  }, [flows]);

  const activeBudgets = useMemo(
    () => budgets.filter((b) => !isHistoryBudget(b, today)),
    [budgets, today],
  );
  const historyBudgets = useMemo(
    () => budgets.filter((b) => isHistoryBudget(b, today)),
    [budgets, today],
  );

  const scopedBudgets = scopeTab === "active" ? activeBudgets : historyBudgets;

  const filteredBudgets = useMemo(
    () =>
      scopedBudgets.filter((b) => {
        if (priorityFilter !== "all" && (b.priority || "essential") !== priorityFilter) return false;
        if (statusFilter !== "all" && (b.itemStatus || "registered") !== statusFilter) return false;
        return true;
      }),
    [scopedBudgets, priorityFilter, statusFilter],
  );

  const projects = filteredBudgets.filter((b) => b.tag);
  const categories = filteredBudgets.filter((b) => !b.tag);

  // Active Hero totals strictly from activeBudgets
  const limit = activeBudgets.reduce((s, b) => s + Number(b.amountToman), 0);
  const spent = activeBudgets.reduce((s, b) => s + Number(b.spentToman), 0);
  const usage = limit > 0 ? (spent / limit) * 100 : 0;
  const overCount = activeBudgets.filter((b) => b.over).length;

  // History Hero totals from historyBudgets
  const historyLimit = historyBudgets.reduce((s, b) => s + Number(b.amountToman), 0);
  const historySpent = historyBudgets.reduce((s, b) => s + Number(b.spentToman), 0);
  const historyNet = historyLimit - historySpent;

  const historyUsage = historyLimit > 0 ? (historySpent / historyLimit) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* Scope Switcher: Active Budgets vs. Budget History */}
      <div className="bgt-scope-tabs" role="tablist" aria-label="بخش بودجه‌ها">
        <button
          type="button"
          role="tab"
          aria-selected={scopeTab === "active"}
          className="bgt-scope-tab"
          data-on={scopeTab === "active" || undefined}
          onClick={() => setScopeTab("active")}
        >
          <span>بودجه‌های فعال</span>
          <span className="bgt-scope-count num">{faCount(activeBudgets.length)}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={scopeTab === "history"}
          className="bgt-scope-tab"
          data-on={scopeTab === "history" || undefined}
          onClick={() => setScopeTab("history")}
        >
          <span>تاریخچه بودجه‌ها</span>
          <span className="bgt-scope-count num">{faCount(historyBudgets.length)}</span>
        </button>
      </div>

      {/* Kashi 2.0 Hero */}
      {scopeTab === "active" ? (
        <section className="bgt-hero">
          <div className="bgt-hero-top">
            <Ring value={usage} color="var(--bgt-hero-accent)" size={86} stroke={9}>
              <b className="num">{pct(usage)}</b>
              <small>مصرف کل</small>
            </Ring>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="bgt-hero-label">خرج شده از مجموع سقف‌های بودجه فعال</p>
              <p className="num bgt-hero-figure" dir="rtl">
                {toman(spent)} <span>از {toman(limit)}</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                <span className="bgt-hero-chip">{faCount(activeBudgets.length)} بودجه فعال</span>
                {overCount > 0 && (
                  <span className="bgt-hero-chip" data-tone="neg">
                    {faCount(overCount)} خارج از سقف
                  </span>
                )}
                {activeFlows.length > 0 && (
                  <span className="bgt-hero-chip" data-tone="warn">
                    {faCount(activeFlows.length)} تأمین وجه در جریان
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              className="bgt-hero-cta"
              onClick={() => setQuickOpen(true)}
            >
              <Icon name="plus" size={16} strokeWidth={2.4} />
              خرید فوری / ازقلم‌افتاده
            </button>
          </div>

          <dl className="bgt-hero-kpis">
            <div className="bgt-hero-kpi">
              <dt>موجودی واقعی بانکی</dt>
              <dd className="num" dir="rtl">{toman(bankTotal)}</dd>
            </div>
            <div
              className="bgt-hero-kpi"
              data-tone={obligations && Number(obligations.freeBankBalanceToman) < 0 ? "neg" : "pos"}
            >
              <dt>
                موجودی آزاد
                {obligations && obligations.pendingIssuedChequesCount > 0
                  ? ` (پس از ${faCount(obligations.pendingIssuedChequesCount)} چک)`
                  : ""}
              </dt>
              <dd className="num" dir="rtl">
                {toman(obligations ? obligations.freeBankBalanceToman : bankTotal)}
              </dd>
            </div>
            <div className="bgt-hero-kpi">
              <dt>
                {obligations && Number(obligations.next30DaysObligationsToman) > 0
                  ? `تعهدات ۳۰ روز آینده (${faCount(obligations.next30DaysCount)})`
                  : "استیبل‌کوین قابل تبدیل"}
              </dt>
              <dd className="num" dir="rtl">
                {obligations && Number(obligations.next30DaysObligationsToman) > 0
                  ? toman(obligations.next30DaysObligationsToman)
                  : toman(stableTotal)}
              </dd>
            </div>
          </dl>

          {obligations?.hasFreeBalanceWarning && (
            <div className="bgt-free-warn">
              <Icon name="info" size={15} />
              <span>
                هشدار نقدینگی: موجودی آزاد بانکی شما ({toman(obligations.freeBankBalanceToman)}) برای پوشش چک‌ها و اقساط ۳۰ روز آینده ({toman(obligations.next30DaysObligationsToman)}) به میزان{" "}
                <b className="num" dir="rtl">{toman(obligations.freeBalanceShortfallToman)}</b> کمبود دارد.
              </span>
            </div>
          )}
        </section>
      ) : (
        <section className="bgt-hero bgt-history-hero">
          <div className="bgt-hero-top">
            <Ring value={historyUsage} color="#0f8a7c" size={86} stroke={9}>
              <b className="num">{pct(historyUsage)}</b>
              <small>تحقق کل</small>
            </Ring>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="bgt-hero-label">کارنامه تاریخچه بودجه‌های تکمیل‌شده و منقضی</p>
              <p className="num bgt-hero-figure" dir="rtl">
                {toman(historySpent)} <span>از {toman(historyLimit)}</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                <span className="bgt-hero-chip">{faCount(historyBudgets.length)} بودجه در تاریخچه</span>
              </div>
            </div>
          </div>

          <dl className="bgt-hero-kpis">
            <div className="bgt-hero-kpi">
              <dt>مجموع سقف‌های مصوب</dt>
              <dd className="num" dir="rtl">{toman(historyLimit)}</dd>
            </div>
            <div className="bgt-hero-kpi">
              <dt>مجموع هزینه قطعی</dt>
              <dd className="num" dir="rtl">{toman(historySpent)}</dd>
            </div>
            <div className="bgt-hero-kpi" data-tone={historyNet >= 0 ? "pos" : "neg"}>
              <dt>{historyNet >= 0 ? "صرفه‌جویی خالص" : "اضافه‌پرداخت خالص"}</dt>
              <dd className="num" dir="rtl">{toman(Math.abs(historyNet))}</dd>
            </div>
          </dl>
        </section>
      )}

      {/* Unified Financial Calendar: Sayad Cheques + BNPL + Loans (Active tab only) */}
      {scopeTab === "active" && obligations && obligations.calendarItems.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="bgt-section-title">
              <Icon name="calendar" size={15} />
              تقویم مالی تعهدات آینده (چک صیادی، اقساط اعتباری و وام)
            </h2>
            <Link href="/debts" className="text-[length:var(--fs-xs)] font-semibold text-[var(--action)]">
              مشاهده همه ←
            </Link>
          </div>
          <ul className="bgt-cal-list">
            {obligations.calendarItems.slice(0, 8).map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="bgt-cal-row" data-kind={item.kind}>
                  <PaymentBrandMark
                    kind={
                      item.kind === "sayad_cheque"
                        ? "sayad_cheque"
                        : item.kind === "bnpl_installment"
                          ? "bnpl"
                          : "loan"
                    }
                    bankName={item.bankName}
                    providerName={item.creditor}
                    title={item.title}
                    size={38}
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="bgt-status-pill"
                        data-tone={
                          item.kind === "sayad_cheque"
                            ? "warn"
                            : item.kind === "bnpl_installment"
                              ? "info"
                              : "muted"
                        }
                      >
                        {item.kind === "sayad_cheque"
                          ? "چک صیادی"
                          : item.kind === "bnpl_installment"
                            ? "قسط اعتباری"
                            : "قسط وام"}
                      </span>
                      <b className="text-[length:var(--fs-xs)] truncate">{item.title}</b>
                    </div>
                    <p className="text-[length:var(--fs-micro)] text-[var(--text-3)]">
                      {item.creditor}
                      {item.bankName ? ` · ${item.bankName}` : ""}
                      {item.sayadStage ? ` · ${SAYAD_STAGE_LABELS[item.sayadStage]}` : ""}
                    </p>
                  </div>
                  <div className="text-left shrink-0">
                    <b className="num text-[length:var(--fs-xs)] block" dir="rtl">
                      {toman(item.amountToman)}
                    </b>
                    <span className="num text-[length:var(--fs-micro)] text-[var(--text-3)]">
                      {formatDate(item.dueDate)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Active Liquidity Funding Flows Strip (Active tab only) */}
      {scopeTab === "active" && activeFlows.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="bgt-section-title">
            <Icon name="wallet" size={15} />
            جریان‌های تأمین نقدینگی در حال انجام
          </h2>
          <div className="bgt-flow-grid">
            {activeFlows.map((f) => (
              <div key={f.id} className="bgt-flow-card">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="bgt-flow-title">{f.title}</b>
                    <span className="bgt-status-pill" data-tone="warn">
                      {FLOW_STEP_BADGE[f.status] || f.status}
                    </span>
                  </div>
                  <p className="bgt-flow-sub num" dir="rtl">
                    هدف: {toman(f.targetToman)}
                    {Number(f.bankShortfallToman) > 0 && ` · نیاز تأمین: ${toman(f.bankShortfallToman)}`}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setFlowSheet({ flow: f })}
                >
                  ادامه مراحل
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Priority & Lifecycle Status Filter Strip */}
      {scopedBudgets.length > 0 && (
        <div className="bgt-filters-wrap">
          <div className="bgt-filter-strip" role="group" aria-label="فیلتر بر اساس اولویت">
            <button
              type="button"
              className="bgt-filter-pill"
              data-on={priorityFilter === "all" || undefined}
              onClick={() => setPriorityFilter("all")}
            >
              همه اولویت‌ها
            </button>
            {(["urgent", "essential", "optional", "forgotten"] as BudgetPriority[]).map((p) => (
              <button
                key={p}
                type="button"
                className="bgt-filter-pill"
                data-on={priorityFilter === p || undefined}
                onClick={() => setPriorityFilter(p)}
              >
                {PRIORITY_META[p].label}
              </button>
            ))}
          </div>

          <div className="bgt-filter-strip" role="group" aria-label="فیلتر بر اساس وضعیت">
            <button
              type="button"
              className="bgt-filter-pill"
              data-on={statusFilter === "all" || undefined}
              onClick={() => setStatusFilter("all")}
            >
              همه وضعیت‌ها
            </button>
            {(["registered", "awaiting_funding", "funded", "paid", "cancelled"] as BudgetItemStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                className="bgt-filter-pill"
                data-on={statusFilter === st || undefined}
                onClick={() => setStatusFilter(st)}
              >
                {STATUS_META[st].label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Empty states */}
      {budgets.length === 0 ? (
        <div className="card p-6 text-center space-y-3">
          <p className="font-bold text-[length:var(--fs-md)]">هنوز بودجه‌ای تعریف نشده است</p>
          <p className="muted text-[length:var(--fs-xs)] leading-6">
            برای شروع می‌توانید از دکمه «بودجه جدید» در بالای صفحه استفاده کنید یا همین حالا یک خرید فوری/ازقلم‌افتاده ثبت کنید.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => setQuickOpen(true)}>
            <Icon name="plus" size={15} />
            ثبت سریع خرید فوری یا ازقلم‌افتاده
          </button>
        </div>
      ) : scopedBudgets.length === 0 ? (
        <div className="card p-6 text-center space-y-2">
          <p className="font-semibold text-[length:var(--fs-sm)]">
            {scopeTab === "history"
              ? "هنوز بودجه تکمیل‌شده یا منقضی‌شده‌ای در تاریخچه ثبت نشده است"
              : "همه بودجه‌های شما تکمیل شده و به تاریخچه منتقل شده‌اند"}
          </p>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => setScopeTab(scopeTab === "history" ? "active" : "history")}
          >
            {scopeTab === "history" ? "مشاهده بودجه‌های فعال" : "مشاهده تاریخچه بودجه‌ها"}
          </button>
        </div>
      ) : filteredBudgets.length === 0 ? (
        <div className="card p-6 text-center space-y-2">
          <p className="font-semibold text-[length:var(--fs-sm)]">بودجه‌ای با این فیلتر پیدا نشد</p>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => {
              setPriorityFilter("all");
              setStatusFilter("all");
            }}
          >
            نمایش همه بودجه‌ها
          </button>
        </div>
      ) : null}

      {/* Projects / Events Grid */}
      {projects.length > 0 && (
        <section className="space-y-3">
          <h2 className="bgt-section-title">
            <Icon name="calendar" size={15} />
            رویدادها و پروژه‌ها
          </h2>
          <div className="bgt-project-grid">
            {projects.map((b) => (
              <ProjectCard
                key={b.id}
                b={b}
                today={today}
                bankTotal={bankTotal}
                inHistory={scopeTab === "history"}
                activeFlow={activeFlowByBudget.get(b.id)}
                budgetFlows={flowsByBudget.get(b.id) ?? []}
                accountLookup={accountLookup}
                cases={casesByBudget.get(b.id) ?? []}
                onEdit={setEditing}
                onMeta={setMetaEditing}
                onDelete={setDeleting}
                onFund={(seed) => setFlowSheet({ seed })}
                onResumeFlow={(flow) => setFlowSheet({ flow })}
                onPurchase={setPurchaseSeed}
                onReturnCase={handleReturnCase}
              />
            ))}
          </div>
        </section>
      )}

      {/* Monthly Category Budgets */}
      {categories.length > 0 && (
        <section className="space-y-3">
          <h2 className="bgt-section-title">
            <Icon name="budgets" size={15} />
            بودجه‌های ماهانه
          </h2>
          <ul className="bgt-cat-grid">
            {categories.map((b) => (
              <CategoryRow
                key={b.id}
                b={b}
                bankTotal={bankTotal}
                inHistory={scopeTab === "history"}
                budgetFlows={flowsByBudget.get(b.id) ?? []}
                accountLookup={accountLookup}
                onMeta={setMetaEditing}
                onDelete={setDeleting}
                onFund={(seed) => setFlowSheet({ seed })}
                onResumeFlow={(flow) => setFlowSheet({ flow })}
              />
            ))}
          </ul>
        </section>
      )}

      {/* Sheets */}
      <QuickPurchaseSheet
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        today={today}
        liquidity={liquidity}
        onStartFlow={(seed) => setFlowSheet({ seed })}
      />
      {metaEditing && <MetaSheet key={metaEditing.id} budget={metaEditing} onClose={() => setMetaEditing(null)} />}
      {editing && <LineSheet key={`${editing.budget.id}-${editing.line?.id ?? "new"}`} editing={editing} onClose={() => setEditing(null)} />}
      {deleting && <DeleteSheet budget={deleting} onClose={() => setDeleting(null)} />}
      {flowSheet && (
        <LiquidityFlowSheet
          key={flowSheet.flow?.id || flowSheet.seed?.budgetId || flowSheet.seed?.title || "new-flow"}
          open
          onClose={() => setFlowSheet(null)}
          today={today}
          liquidity={liquidity}
          initialFlow={flowSheet.flow}
          seed={flowSheet.seed}
        />
      )}
      {purchaseSeed && (
        <PurchaseFundingSheet
          key={purchaseSeed.budgetId || purchaseSeed.title}
          open
          onClose={() => setPurchaseSeed(null)}
          today={today}
          liquidity={liquidity}
          flows={flows}
          existingLoans={existingLoans}
          seed={purchaseSeed}
          onOpenAssetSaleFlow={() =>
            setFlowSheet({
              seed: {
                title: purchaseSeed.title,
                targetToman: purchaseSeed.estimatedToman,
                budgetId: purchaseSeed.budgetId,
                budgetItemId: purchaseSeed.budgetItemId,
                budgetTag: purchaseSeed.budgetTag,
              },
            })
          }
        />
      )}
    </div>
  );
}
