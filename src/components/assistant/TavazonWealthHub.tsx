"use client";

import { useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import AssetLogo from "@/components/ui/AssetLogo";
import Icon from "@/components/ui/Icon";
import { RealEstateMark } from "@/components/ui/AssetTypeMarks";
import { PaymentBrandMark } from "@/components/planning/PaymentBrandMark";
import { amountToWords, toLatinDigits } from "@/lib/numberToWords";
import { WealthHubLogo, type WealthGlyphKey } from "./WealthHubLogo";
import {
  compareScenariosAction,
  createFinancialDecisionAction,
  deleteDecisionAction,
  deleteScenarioAction,
  getMonthlyWealthReviewAction,
  recalculateDebtOptimizationAction,
  recalculateSmartFinancingAction,
  saveScenarioAction,
  updateDecisionAction,
  updateDecisionOutcomeAction,
  updateScenarioAction,
} from "@/app/actions/assistant";
import type {
  AdvancedPortfolioReport,
  DebtOptimizationReport,
  DebtStrategyComparison,
  GoalAndFamilyFundingReport,
  MonthlyWealthReviewReport,
  PortfolioHoldingAnalysis,
  SmartFinancingReport,
  WealthStrategyReport,
} from "@/features/assistant/wealthEngine";
import type { SavedScenarioRow, ScenarioInput, ScenarioResult } from "@/features/assistant/scenarioStudio";
import type { DecisionCategory, DueDecisionReview, FinancialDecisionRecord } from "@/features/assistant/decisionIntelligence";
import type { ProactiveWealthDigest } from "@/features/assistant/proactive";
import type { PeriodicReviewInsight } from "@/features/assistant/periodicReviewEngine";

export type HubSection = "strategy" | "debt_financing" | "scenarios" | "goals_review" | "periodic_reports" | "decisions";

const fmt = (n: number) => `${Math.round(n).toLocaleString("fa-IR")}`;
const fmtToman = (n: number) => `${Math.round(n).toLocaleString("fa-IR")} تومان`;

const MARKET_COLORS: Record<string, string> = {
  crypto: "var(--tw-indigo)",
  stablecoin: "var(--tw-cyan)",
  gold: "var(--tw-amber)",
  physical: "var(--tw-emerald)",
  foreign_stock: "var(--tw-violet)",
  iran_market: "var(--tw-rose)",
  cash: "#64748b",
};

const CHART_COLORS = ["#0284c7", "#059669", "#7c3aed", "#d97706"];

const CATEGORY_LABELS: Record<DecisionCategory, string> = {
  purchase: "خرید",
  sell_hold: "فروش یا نگهداری",
  invest_exit: "ورود یا خروج سرمایه",
  loan: "وام",
  debt_payoff: "تسویه بدهی",
  budget_change: "تغییر بودجه",
  allocation: "تخصیص سرمایه",
  goal_funding: "تأمین هدف",
  portfolio: "پرتفوی",
};

const DECISION_CATEGORY_META: Array<{
  value: DecisionCategory;
  label: string;
  glyph: WealthGlyphKey;
  color: string;
}> = [
  { value: "purchase", label: "خرید", glyph: "cat_purchase", color: "var(--tw-cyan)" },
  { value: "sell_hold", label: "فروش یا نگهداری", glyph: "cat_sell_hold", color: "var(--tw-indigo)" },
  { value: "debt_payoff", label: "تسویه بدهی", glyph: "cat_debt_payoff", color: "var(--tw-rose)" },
  { value: "allocation", label: "تخصیص سرمایه", glyph: "cat_allocation", color: "var(--tw-emerald)" },
  { value: "goal_funding", label: "تأمین هدف", glyph: "cat_goal_funding", color: "var(--tw-violet)" },
  { value: "loan", label: "وام", glyph: "cat_loan", color: "var(--tw-amber)" },
  { value: "portfolio", label: "پرتفوی", glyph: "cat_portfolio", color: "#0f7e6c" },
];

const STATUS_LABELS: Record<FinancialDecisionRecord["status"], string> = {
  active: "فعال",
  executed: "اجراشده",
  deferred: "به تعویق افتاده",
  reviewed: "بازبینی‌شده",
  cancelled: "لغوشده",
};

function askInChat(question: string) {
  window.dispatchEvent(new CustomEvent("assistant:ask", { detail: question }));
}

function getMonthSeasonStyle(label: string): { season: string; color: string; shortNum: string } {
  if (label.includes("فروردین")) return { season: "بهار", color: "var(--tw-emerald)", shortNum: "۰۱" };
  if (label.includes("اردیبهشت")) return { season: "بهار", color: "var(--tw-emerald)", shortNum: "۰۲" };
  if (label.includes("خرداد")) return { season: "بهار", color: "var(--tw-emerald)", shortNum: "۰۳" };
  if (label.includes("تیر")) return { season: "تابستان", color: "var(--tw-amber)", shortNum: "۰۴" };
  if (label.includes("مرداد")) return { season: "تابستان", color: "var(--tw-amber)", shortNum: "۰۵" };
  if (label.includes("شهریور")) return { season: "تابستان", color: "var(--tw-amber)", shortNum: "۰۶" };
  if (label.includes("مهر")) return { season: "پاییز", color: "var(--tw-rose)", shortNum: "۰۷" };
  if (label.includes("آبان")) return { season: "پاییز", color: "var(--tw-rose)", shortNum: "۰۸" };
  if (label.includes("آذر")) return { season: "پاییز", color: "var(--tw-rose)", shortNum: "۰۹" };
  if (label.includes("دی")) return { season: "زمستان", color: "var(--tw-cyan)", shortNum: "۱۰" };
  if (label.includes("بهمن")) return { season: "زمستان", color: "var(--tw-cyan)", shortNum: "۱۱" };
  if (label.includes("اسفند")) return { season: "زمستان", color: "var(--tw-cyan)", shortNum: "۱۲" };
  return { season: "گزارش", color: "var(--tw-indigo)", shortNum: "••" };
}

function HoldingEmblem({ holding }: { holding: PortfolioHoldingAnalysis }) {
  const sym = holding.symbol.trim();
  const combined = `${holding.name} ${holding.marketLabel} ${sym}`.toLowerCase();
  const isNumericCode = /^[0-9۰-۹]{2,4}$/.test(sym);
  const isVehicle = /خودرو|ماشین|پراید|پژو|سمند|دنا|تیبا|کوییک|ساینا|تارا|شاهین|موتور/.test(combined);
  const isProperty =
    holding.market === "physical" ||
    isNumericCode ||
    /ملک|املاک|خانه|آپارتمان|زمین|ویلا|مغازه/.test(combined);

  if (isVehicle) {
    return (
      <AssetLogo
        symbol={holding.symbol}
        name={holding.name}
        assetType="vehicle"
        assetClassName={holding.marketLabel}
        size={38}
      />
    );
  }

  if (isProperty) {
    return <RealEstateMark size={38} />;
  }

  return (
    <AssetLogo
      symbol={holding.symbol}
      name={holding.name}
      assetClassName={holding.marketLabel}
      size={38}
    />
  );
}

const DEBT_STRATEGY_META: Record<
  DebtStrategyComparison["strategy"],
  { label: string; glyph: WealthGlyphKey; color: string }
> = {
  avalanche: {
    label: "بهمن (بالاترین نرخ بهره اول)",
    glyph: "strat_avalanche",
    color: "#e11d48",
  },
  snowball: {
    label: "گلوله برفی (کوچک‌ترین بدهی اول)",
    glyph: "strat_snowball",
    color: "#0284c7",
  },
  current_schedule: {
    label: "برنامه زمان‌بندی فعلی اقساط",
    glyph: "strat_schedule",
    color: "#4f46e5",
  },
  partial_payoff: {
    label: "تسویه جزئی هدفمند",
    glyph: "strat_partial",
    color: "#059669",
  },
  hold_usd_pay_installments: {
    label: "حفظ دارایی ارزی و پرداخت قسطی",
    glyph: "strat_hold_usd",
    color: "#d97706",
  },
};

function financingMethodGlyph(method: string): { glyph: WealthGlyphKey; color: string; subtitle: string } {
  const m = method.toLowerCase();
  if (m.includes("cash") || m.includes("نقد")) {
    return { glyph: "method_cash", color: "#059669", subtitle: "نقدینگی بانکی · بدون کارمزد" };
  }
  if (m.includes("usdt") || m.includes("stable") || m.includes("تتر") || m.includes("استیبل")) {
    return { glyph: "method_stablecoin", color: "#0284c7", subtitle: "تبدیل به تومان · کارمزد ۰.۵٪" };
  }
  if (m.includes("bnpl") || m.includes("installment") || m.includes("اقساط")) {
    return { glyph: "method_installment", color: "#be123c", subtitle: "پیش‌پرداخت + اقساط ماهانه" };
  }
  if (m.includes("other") || m.includes("دارایی")) {
    return { glyph: "method_asset", color: "#4f46e5", subtitle: "نقدشدن پرتفوی · کارمزد ۱٪" };
  }
  if (m.includes("cheque") || m.includes("چک")) {
    return { glyph: "method_cheque", color: "#d97706", subtitle: "سررسید دوره‌ای · بدون بهره" };
  }
  return { glyph: "method_hybrid", color: "#0f7e6c", subtitle: "نقدینگی بانکی + استیبل‌کوین/قسط" };
}

const FA_NUMS = "۰۱۲۳۴۵۶۷۸۹";
function toPersianDigits(input: string): string {
  return input.replace(/[0-9]/g, (d) => FA_NUMS[Number(d)]!);
}

function formatPersianNumDisplay(val: number, grouping: boolean): string {
  if (!Number.isFinite(val)) return "۰";
  if (grouping) return Math.round(val).toLocaleString("fa-IR");
  const sign = val < 0 ? "-" : "";
  return `${sign}${toPersianDigits(String(Math.abs(val))).replace(".", "٫")}`;
}

function PersianNumInput({
  value,
  onChangeValue,
  min,
  max,
  fallback = 0,
  grouping = false,
  allowNegative = false,
  allowEmpty = false,
  onClear,
  placeholder,
}: {
  value: number | "";
  onChangeValue: (val: number) => void;
  min?: number;
  max?: number;
  fallback?: number;
  grouping?: boolean;
  allowNegative?: boolean;
  allowEmpty?: boolean;
  onClear?: () => void;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");

  const displayValue = focused
    ? draft
    : value === ""
      ? ""
      : formatPersianNumDisplay(value, grouping);

  return (
    <input
      type="text"
      dir="ltr"
      inputMode={allowNegative ? "text" : "numeric"}
      className="pa-field-input num tw-fa-input"
      placeholder={placeholder}
      value={displayValue}
      onFocus={() => {
        setFocused(true);
        setDraft(value === "" ? "" : formatPersianNumDisplay(value, false));
      }}
      onChange={(e) => {
        const latin = toLatinDigits(e.target.value)
          .replace(/[٬,،\s]/g, "")
          .replace(/٫/g, ".");
        let cleaned = latin.replace(allowNegative ? /[^0-9.-]/g : /[^0-9.]/g, "");
        if (allowNegative) {
          const neg = cleaned.startsWith("-");
          cleaned = (neg ? "-" : "") + cleaned.replace(/-/g, "");
        }
        const parts = cleaned.split(".");
        if (parts.length > 2) {
          cleaned = `${parts[0]}.${parts.slice(1).join("")}`;
        }
        setDraft(toPersianDigits(cleaned).replace(".", "٫"));
        if (cleaned === "" || cleaned === "-") {
          if (allowEmpty) onClear?.();
          return;
        }
        const parsed = Number(cleaned);
        if (Number.isFinite(parsed)) {
          onChangeValue(parsed);
        }
      }}
      onBlur={() => {
        setFocused(false);
        const latin = toLatinDigits(draft)
          .replace(/[٬,،\s]/g, "")
          .replace(/٫/g, ".");
        if ((latin === "" || latin === "-") && allowEmpty) {
          onClear?.();
          return;
        }
        let parsed = Number(latin);
        if (!Number.isFinite(parsed) || latin === "" || latin === "-") {
          parsed = fallback;
        }
        if (min !== undefined) parsed = Math.max(min, parsed);
        if (max !== undefined) parsed = Math.min(max, parsed);
        onChangeValue(parsed);
      }}
    />
  );
}

function ReturnBadge({ value }: { value: number | null }) {
  if (value == null) {
    return <span className="tw-ret-pill is-neutral num">—</span>;
  }
  const cls = value < 0 ? "is-neg" : "is-pos";
  return (
    <span className={`tw-ret-pill ${cls} num`} dir="ltr">
      {value > 0 ? "+" : ""}
      {value.toLocaleString("fa-IR")}٪
    </span>
  );
}

function ScenarioTrajectoryChart({ scenarios }: { scenarios: ScenarioResult[] }) {
  if (scenarios.length === 0) return null;
  const maxMonths = Math.max(1, ...scenarios.map((s) => s.timeline.length));
  const series = scenarios.map((sc, idx) => {
    const pts = [
      { month: 0, val: sc.baseline.netWorthToman },
      ...sc.timeline.map((p) => ({ month: p.monthIndex, val: p.netWorthToman })),
    ];
    return { title: sc.title, color: CHART_COLORS[idx % CHART_COLORS.length], pts };
  });

  const allVals = series.flatMap((s) => s.pts.map((p) => p.val));
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const span = Math.max(1, maxVal - minVal);
  const w = 640;
  const h = 190;
  const padX = 24;
  const padY = 18;

  const toX = (m: number) => padX + (m / maxMonths) * (w - padX * 2);
  const toY = (v: number) => h - padY - ((v - minVal) / span) * (h - padY * 2);

  return (
    <div className="tw-chart-wrap">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[var(--text)]">مسیر ماهانه ارزش خالص ثروت (شروع تا پایان افق)</span>
        <span className="text-[11px] text-[var(--text-3)] num">
          بازه: {fmtToman(minVal)} تا {fmtToman(maxVal)}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible" role="img" aria-label="نمودار مسیر ماهانه سناریوها">
        {[0, 0.5, 1].map((t) => {
          const y = padY + t * (h - padY * 2);
          return <line key={t} x1={padX} y1={y} x2={w - padX} y2={y} stroke="var(--border)" strokeDasharray="4 4" />;
        })}
        {series.map((s) => {
          const d = s.pts.map((p, i) => `${i === 0 ? "M" : "L"} ${toX(p.month).toFixed(1)} ${toY(p.val).toFixed(1)}`).join(" ");
          const last = s.pts[s.pts.length - 1];
          return (
            <g key={s.title}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              {last && <circle cx={toX(last.month)} cy={toY(last.val)} r={4.2} fill={s.color} />}
            </g>
          );
        })}
      </svg>
      <div className="tw-chart-legend">
        {series.map((s) => (
          <span key={s.title} className="inline-flex items-center text-[var(--text-2)]">
            <i className="tw-chart-dot" style={{ background: s.color }} />
            <span>{s.title}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function TavazonWealthHub(props: {
  netWorthSummary: {
    netWorthToman: number;
    totalAssetsToman: number;
    totalDebtToman: number;
    usdToToman: number;
  };
  strategy: WealthStrategyReport;
  portfolio: AdvancedPortfolioReport | null;
  debtReport: DebtOptimizationReport;
  defaultFinancing: SmartFinancingReport;
  initialScenariosComparison: {
    scenarios: ScenarioResult[];
    bestNetWorthTitle: string;
    safestLiquidityTitle: string;
  };
  savedScenarios: SavedScenarioRow[];
  goalFunding: GoalAndFamilyFundingReport;
  monthlyReview: MonthlyWealthReviewReport;
  proactiveDigest: ProactiveWealthDigest;
  decisions: FinancialDecisionRecord[];
  dueReviews: DueDecisionReview[];
  learnedPreferences: string[];
  initialSection?: HubSection;
}) {
  const [section, setSection] = useState<HubSection>(props.initialSection ?? "strategy");
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);

  // Portfolio market filter
  const [marketFilter, setMarketFilter] = useState<string>("all");

  // Debt & Smart Financing interactive states
  const [debtReport, setDebtReport] = useState<DebtOptimizationReport>(props.debtReport);
  const [extraDebtPay, setExtraDebtPay] = useState<number>(0);

  const [financingReport, setFinancingReport] = useState<SmartFinancingReport>(props.defaultFinancing);
  const [finTitle, setFinTitle] = useState("بررسی تأمین مالی خرید");
  const [finAmount, setFinAmount] = useState<number>(props.defaultFinancing.amountToman || 50_000_000);
  const [finDown, setFinDown] = useState<number>(Math.round((props.defaultFinancing.amountToman || 50_000_000) * 0.3));
  const [finMonths, setFinMonths] = useState<number>(6);
  const [finRate, setFinRate] = useState<number>(24);

  // Scenario Studio state (Create + Edit + Delete + Compare)
  const [scenarioComparison, setScenarioComparison] = useState(props.initialScenariosComparison);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioRow[]>(props.savedScenarios);
  const [editingScenarioId, setEditingScenarioId] = useState<string | null>(null);
  const [scenTitle, setScenTitle] = useState("سناریوی شخصی من");
  const [scenHorizon, setScenHorizon] = useState(6);
  const [scenUnemp, setScenUnemp] = useState(0);
  const [scenFxPct, setScenFxPct] = useState(10);
  const [scenCryptoPct, setScenCryptoPct] = useState(0);
  const [scenGoldPct, setScenGoldPct] = useState(5);
  const [scenPurchase, setScenPurchase] = useState(0);
  const [scenLoan, setScenLoan] = useState(0);
  const [scenDebtPayoff, setScenDebtPayoff] = useState(0);

  // Monthly Review state
  const [monthlyReview, setMonthlyReview] = useState<MonthlyWealthReviewReport>(props.monthlyReview);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const monthPickerRef = useRef<HTMLDivElement>(null);

  // Periodic Reports (1..12 months) on-demand state
  const [periodicPeriod, setPeriodicPeriod] = useState<1 | 3 | 6 | 9 | 12>(3);
  const [periodicCache, setPeriodicCache] = useState<Partial<Record<1 | 3 | 6 | 9 | 12, PeriodicReviewInsight>>>({});
  const [periodicLoading, setPeriodicLoading] = useState(false);
  const [periodicError, setPeriodicError] = useState<string | null>(null);
  const periodicInsight = periodicCache[periodicPeriod] ?? null;

  const fetchPeriodicReport = async (period: 1 | 3 | 6 | 9 | 12, force = false) => {
    if (!force && periodicCache[period]) return;
    setPeriodicLoading(true);
    setPeriodicError(null);
    try {
      const res = await fetch(`/api/assistant/periodic-report?period=${period}`, { cache: "no-store" });
      const data = (await res.json()) as { ok?: boolean; insight?: PeriodicReviewInsight; error?: string };
      if (!res.ok || !data.ok || !data.insight) {
        throw new Error(data.error || "خطا در دریافت گزارش دوره‌ای");
      }
      setPeriodicCache((prev) => ({ ...prev, [period]: data.insight! }));
    } catch (e) {
      setPeriodicError(e instanceof Error ? e.message : "خطا در دریافت گزارش دوره‌ای");
    } finally {
      setPeriodicLoading(false);
    }
  };

  useEffect(() => {
    if (section !== "periodic_reports") return;
    if (periodicCache[periodicPeriod]) return;
    let cancelled = false;
    fetch(`/api/assistant/periodic-report?period=${periodicPeriod}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as { ok?: boolean; insight?: PeriodicReviewInsight; error?: string };
        if (!res.ok || !data.ok || !data.insight) {
          throw new Error(data.error || "خطا در دریافت گزارش دوره‌ای");
        }
        if (!cancelled) {
          setPeriodicError(null);
          setPeriodicCache((prev) => ({ ...prev, [periodicPeriod]: data.insight! }));
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setPeriodicError(e instanceof Error ? e.message : "خطا در دریافت گزارش دوره‌ای");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [section, periodicPeriod, periodicCache]);

  useEffect(() => {
    if (!monthPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMonthPickerOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target as Node)) {
        setMonthPickerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [monthPickerOpen]);

  // Financial Decisions state (Create + Edit + Outcome + Delete)
  const [decisions, setDecisions] = useState<FinancialDecisionRecord[]>(props.decisions);
  const [dueReviews, setDueReviews] = useState<DueDecisionReview[]>(props.dueReviews);
  const [editingDecisionId, setEditingDecisionId] = useState<string | null>(null);
  const [decTitle, setDecTitle] = useState("");
  const [decCategory, setDecCategory] = useState<DecisionCategory>("purchase");
  const [decChosen, setDecChosen] = useState("");
  const [decReason, setDecReason] = useState("");
  const [decExpected, setDecExpected] = useState("");
  const [decAmount, setDecAmount] = useState("");
  const [outcomeEditId, setOutcomeEditId] = useState<string | null>(null);
  const [outcomeText, setOutcomeText] = useState("");

  // Macro Hero calculations
  const netWorthUsd = Math.round(props.netWorthSummary.netWorthToman / Math.max(1, props.netWorthSummary.usdToToman));
  const totalFxEffect = props.portfolio
    ? props.portfolio.holdings.reduce((s, h) => s + h.fxRateEffectToman, 0)
    : 0;
  const debtToAssetPct =
    props.netWorthSummary.totalAssetsToman > 0
      ? Math.round((props.netWorthSummary.totalDebtToman / props.netWorthSummary.totalAssetsToman) * 1000) / 10
      : 0;
  const midScenario =
    props.initialScenariosComparison.scenarios[1] ?? props.initialScenariosComparison.scenarios[0] ?? null;
  const projected6mNw = midScenario?.projected.netWorthToman ?? props.netWorthSummary.netWorthToman;

  const filteredHoldings = props.portfolio
    ? marketFilter === "all"
      ? props.portfolio.holdings
      : props.portfolio.holdings.filter((h) => h.market === marketFilter)
    : [];

  const maxScenNw = Math.max(
    1,
    ...scenarioComparison.scenarios.map((s) => Math.max(0, s.projected.netWorthToman)),
  );

  function handleRecalcDebt(extra: number) {
    setExtraDebtPay(extra);
    startTransition(async () => {
      const res = await recalculateDebtOptimizationAction(extra);
      if (res.ok) setDebtReport(res.data);
      else setNotice(res.message);
    });
  }

  function handleRecalcFinancing(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await recalculateSmartFinancingAction({
        title: finTitle,
        amountToman: finAmount,
        downPaymentToman: finDown,
        installmentMonths: finMonths,
        annualInterestPct: finRate,
      });
      if (res.ok) {
        setFinancingReport(res.data);
        setNotice("گزینه‌های تأمین مالی بر اساس مبلغ جدید محاسبه شد.");
      } else {
        setNotice(res.message);
      }
    });
  }

  function applyMacroPreset(preset: {
    title: string;
    fxPct: number;
    cryptoPct: number;
    goldPct: number;
    purchase: number;
    payoff: number;
  }) {
    setEditingScenarioId(null);
    setScenTitle(preset.title);
    setScenFxPct(preset.fxPct);
    setScenCryptoPct(preset.cryptoPct);
    setScenGoldPct(preset.goldPct);
    setScenPurchase(preset.purchase);
    setScenDebtPayoff(preset.payoff);
    setScenUnemp(0);
    setScenLoan(0);
    const input: ScenarioInput = {
      title: preset.title,
      horizonMonths: scenHorizon,
      usdRateShiftPct: preset.fxPct,
      cryptoShiftPct: preset.cryptoPct,
      goldShiftPct: preset.goldPct,
      oneTimePurchaseToman: preset.purchase,
      debtPayoffToman: preset.payoff,
    };
    startTransition(async () => {
      const compRes = await compareScenariosAction([
        ...props.initialScenariosComparison.scenarios.slice(0, 2).map((s) => ({
          title: s.title,
          horizonMonths: s.horizonMonths,
        })),
        input,
      ]);
      if (compRes.ok) {
        setScenarioComparison(compRes.data);
        setNotice(`پیش‌فرض «${preset.title}» اجرا و روی نمودار مقایسه شد.`);
      }
    });
  }

  function handleSaveOrUpdateScenario(e: React.FormEvent) {
    e.preventDefault();
    const input: ScenarioInput = {
      title: scenTitle.trim() || "سناریوی سفارشی",
      horizonMonths: scenHorizon,
      unemploymentMonths: scenUnemp,
      usdRateShiftPct: scenFxPct,
      cryptoShiftPct: scenCryptoPct,
      goldShiftPct: scenGoldPct,
      oneTimePurchaseToman: scenPurchase,
      newLoanPrincipalToman: scenLoan,
      debtPayoffToman: scenDebtPayoff,
    };
    startTransition(async () => {
      if (editingScenarioId) {
        const res = await updateScenarioAction(editingScenarioId, input);
        if (res.ok) {
          setSavedScenarios((prev) => prev.map((x) => (x.id === editingScenarioId ? res.data : x)));
          setEditingScenarioId(null);
          setNotice(res.message ?? "سناریو ویرایش شد.");
        } else {
          setNotice(res.message);
        }
      } else {
        const savedRes = await saveScenarioAction(input);
        if (savedRes.ok) {
          setSavedScenarios((prev) => [savedRes.data, ...prev]);
          setNotice(savedRes.message ?? "سناریو ذخیره شد.");
        } else {
          setNotice(savedRes.message);
        }
      }
      const compRes = await compareScenariosAction([
        ...props.initialScenariosComparison.scenarios.slice(0, 2).map((s) => ({
          title: s.title,
          horizonMonths: s.horizonMonths,
        })),
        input,
      ]);
      if (compRes.ok) setScenarioComparison(compRes.data);
    });
  }

  function startEditScenario(sv: SavedScenarioRow) {
    setEditingScenarioId(sv.id);
    setScenTitle(sv.title);
    setScenHorizon(sv.inputs.horizonMonths ?? 6);
    setScenUnemp(sv.inputs.unemploymentMonths ?? 0);
    setScenFxPct(sv.inputs.usdRateShiftPct ?? 0);
    setScenCryptoPct(sv.inputs.cryptoShiftPct ?? 0);
    setScenGoldPct(sv.inputs.goldShiftPct ?? 0);
    setScenPurchase(sv.inputs.oneTimePurchaseToman ?? 0);
    setScenLoan(sv.inputs.newLoanPrincipalToman ?? 0);
    setScenDebtPayoff(sv.inputs.debtPayoffToman ?? 0);
    setNotice(`در حال ویرایش سناریوی «${sv.title}»`);
  }

  function handleLoadSavedIntoCompare(sv: SavedScenarioRow) {
    startTransition(async () => {
      const compRes = await compareScenariosAction([
        ...props.initialScenariosComparison.scenarios.slice(0, 2).map((s) => ({
          title: s.title,
          horizonMonths: s.horizonMonths,
        })),
        sv.inputs,
      ]);
      if (compRes.ok) {
        setScenarioComparison(compRes.data);
        setNotice(`سناریوی «${sv.title}» روی نمودار مقایسه بارگذاری شد.`);
      }
    });
  }

  function handleDeleteScenario(id: string) {
    startTransition(async () => {
      const res = await deleteScenarioAction(id);
      if (res.ok) {
        setSavedScenarios((prev) => prev.filter((x) => x.id !== id));
        if (editingScenarioId === id) setEditingScenarioId(null);
        setNotice("سناریو حذف شد.");
      }
    });
  }

  function handleMonthChange(monthStart: string) {
    startTransition(async () => {
      const res = await getMonthlyWealthReviewAction(monthStart);
      if (res.ok) setMonthlyReview(res.data);
    });
  }

  function resetDecisionForm() {
    setEditingDecisionId(null);
    setDecTitle("");
    setDecCategory("purchase");
    setDecChosen("");
    setDecReason("");
    setDecExpected("");
    setDecAmount("");
  }

  function handleSaveOrUpdateDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!decTitle.trim() || !decChosen.trim() || !decExpected.trim()) return;
    startTransition(async () => {
      if (editingDecisionId) {
        const res = await updateDecisionAction(editingDecisionId, {
          title: decTitle.trim(),
          category: decCategory,
          chosenOption: decChosen.trim(),
          reason: decReason.trim() || "بر اساس ارزیابی نقدینگی و اهداف",
          expectedOutcome: decExpected.trim(),
          amountToman: decAmount ? Number(decAmount) : null,
        });
        if (res.ok) {
          setDecisions((prev) => prev.map((d) => (d.id === editingDecisionId ? res.data : d)));
          resetDecisionForm();
          setNotice(res.message ?? "تصمیم ویرایش شد.");
        } else {
          setNotice(res.message);
        }
      } else {
        const res = await createFinancialDecisionAction({
          title: decTitle.trim(),
          category: decCategory,
          chosenOption: decChosen.trim(),
          reason: decReason.trim() || "بر اساس ارزیابی نقدینگی و اهداف",
          expectedOutcome: decExpected.trim(),
          amountToman: decAmount ? Number(decAmount) : null,
        });
        if (res.ok) {
          setDecisions((prev) => [res.data, ...prev]);
          resetDecisionForm();
          setNotice(res.message ?? "تصمیم ثبت شد.");
        } else {
          setNotice(res.message);
        }
      }
    });
  }

  function startEditDecision(d: FinancialDecisionRecord) {
    setEditingDecisionId(d.id);
    setDecTitle(d.title);
    setDecCategory(d.category);
    setDecChosen(d.chosenOption);
    setDecReason(d.reason);
    setDecExpected(d.expectedOutcome);
    setDecAmount(d.amountToman != null ? String(d.amountToman) : "");
    setNotice(`در حال ویرایش تصمیم «${d.title}»`);
  }

  function handleDeleteDecision(id: string) {
    startTransition(async () => {
      const res = await deleteDecisionAction(id);
      if (res.ok) {
        setDecisions((prev) => prev.filter((d) => d.id !== id));
        setDueReviews((prev) => prev.filter((r) => r.decision.id !== id));
        if (editingDecisionId === id) resetDecisionForm();
        setNotice("تصمیم حذف شد.");
      }
    });
  }

  function handleSaveOutcome(id: string, wasAsExpected: "yes" | "partial" | "no" = "yes", customText?: string) {
    const text = (customText ?? outcomeText).trim();
    if (!text) return;
    startTransition(async () => {
      const res = await updateDecisionOutcomeAction(id, {
        status: "reviewed",
        actualOutcome: text,
        wasAsExpected,
      });
      if (res.ok) {
        setDecisions((prev) => prev.map((d) => (d.id === id ? res.data : d)));
        setDueReviews((prev) => prev.filter((r) => r.decision.id !== id));
        setOutcomeEditId(null);
        setOutcomeText("");
        setNotice(res.message ?? "نتیجه بازبینی ثبت شد.");
      }
    });
  }

  const subtabs: Array<{
    id: HubSection;
    label: string;
    glyph: WealthGlyphKey;
    color: string;
    badge?: string;
  }> = [
    {
      id: "strategy",
      label: "استراتژی و پرتفوی",
      glyph: "portfolio",
      color: "var(--tw-cyan)",
      badge: props.proactiveDigest.counts.critical > 0 ? `${props.proactiveDigest.counts.critical} فوری` : undefined,
    },
    {
      id: "debt_financing",
      label: "بدهی و تأمین مالی",
      glyph: "debt",
      color: "var(--tw-rose)",
    },
    {
      id: "scenarios",
      label: "استودیوی سناریو",
      glyph: "scenarios",
      color: "var(--tw-indigo)",
      badge: `${savedScenarios.length.toLocaleString("fa-IR")}`,
    },
    {
      id: "goals_review",
      label: "اهداف و گزارش ماهانه",
      glyph: "goals",
      color: "var(--tw-emerald)",
    },
    {
      id: "periodic_reports",
      label: "گزارش دوره‌ای",
      glyph: "monthly_review",
      color: "var(--tw-indigo)",
    },
    {
      id: "decisions",
      label: "هوش تصمیم‌گیری",
      glyph: "decisions",
      color: "var(--tw-amber)",
      badge: dueReviews.length > 0 ? `${dueReviews.length.toLocaleString("fa-IR")} بازبینی` : undefined,
    },
  ];

  return (
    <div className="tw-hub">
      {/* Macro Wealth Hero (distinct from Cash Loop) */}
      <section className="tw-hero">
        <div className="tw-hero-top">
          <div className="tw-hero-copy">
            <div className="tw-hero-badges">
              <span className="tw-hero-pill is-sky">هوش جامع ثروت</span>
              <span className="tw-hero-pill">پرتفوی، بدهی و شبیه‌سازی آینده</span>
            </div>
            <h2 className="tw-hero-title">میز کار ثروت و برنامه‌ریزی استراتژیک</h2>
            <p className="tw-hero-sub">
              پایش کلان ارزش خالص، تفکیک بازدهی واقعی دلاری از اثر نرخ ارز، مهندسی بدهی و شبیه‌سازی بلندمدت ثروت شما.
            </p>
          </div>
          <div className="tw-runway-card">
            <span className="tw-runway-label">ارزش خالص ثروت</span>
            <span className="tw-runway-val num">
              {fmt(props.netWorthSummary.netWorthToman)} <small>تومان</small>
            </span>
            <span className="tw-runway-note num">
              معادل دلاری: {netWorthUsd.toLocaleString("fa-IR")} دلار
            </span>
          </div>
        </div>

        {/* 4-Column Macro Wealth Strip */}
        <div className="tw-hero-kpis">
          <div className="tw-hkpi" style={{ "--tw-hkpi-c": "#38bdf8" } as CSSProperties}>
            <div className="tw-hkpi-head">
              <span className="tw-hkpi-label">سود/زیان واقعی دلاری پرتفوی</span>
            </div>
            <strong className="tw-hkpi-val num">
              {props.portfolio ? (
                <>
                  {Math.round(props.portfolio.totalUnrealizedPnlUsd).toLocaleString("fa-IR")} <small>دلار</small>
                </>
              ) : (
                <>
                  {fmt(props.netWorthSummary.totalAssetsToman)} <small>تومان</small>
                </>
              )}
            </strong>
          </div>
          <div className="tw-hkpi" style={{ "--tw-hkpi-c": "#34d399" } as CSSProperties}>
            <div className="tw-hkpi-head">
              <span className="tw-hkpi-label">اثر نرخ ارز بر ارزش پرتفوی</span>
            </div>
            <strong className="tw-hkpi-val num">
              {fmt(totalFxEffect)} <small>تومان</small>
            </strong>
          </div>
          <div className="tw-hkpi" style={{ "--tw-hkpi-c": "#fb7185" } as CSSProperties}>
            <div className="tw-hkpi-head">
              <span className="tw-hkpi-label">نسبت بدهی به دارایی کل</span>
              <span className="tw-hkpi-chip num">{debtToAssetPct.toLocaleString("fa-IR")}٪</span>
            </div>
            <strong className="tw-hkpi-val num">
              {fmt(props.netWorthSummary.totalDebtToman)} <small>تومان</small>
            </strong>
          </div>
          <div className="tw-hkpi" style={{ "--tw-hkpi-c": "#818cf8" } as CSSProperties}>
            <div className="tw-hkpi-head">
              <span className="tw-hkpi-label">پیش‌بینی ۶ ماه آینده</span>
            </div>
            <strong className="tw-hkpi-val num">
              {fmt(projected6mNw)} <small>تومان</small>
            </strong>
          </div>
        </div>
      </section>

      {notice && (
        <div className="ai-notice">
          <span>{notice}</span>
          <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>
            بستن
          </button>
        </div>
      )}

      {/* Hub Sub-tabs */}
      <div className="tw-subtabs" role="tablist" aria-label="بخش‌های میز کار ثروت">
        {subtabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={section === t.id}
            className={`tw-subtab ${section === t.id ? "is-on" : ""}`}
            style={{ "--tw-tab-c": t.color } as CSSProperties}
            onClick={() => setSection(t.id)}
          >
            <WealthHubLogo glyph={t.glyph} size={24} />
            <span>{t.label}</span>
            {t.badge && <span className="tw-badge num">{t.badge}</span>}
          </button>
        ))}
      </div>

      <details className="rounded-2xl border border-white/80 dark:border-white/10 bg-[var(--sunken)]/70 px-4 py-2.5 text-xs">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-bold text-[var(--text)]">
          <span className="flex items-center gap-1.5">
            <Icon name="sparkle" size={14} />
            <span>راهنمای سریع: کدام بخش برای چه کاری است؟</span>
          </span>
          <span className="text-[11px] font-normal text-[var(--text-2)]">برای مشاهده کلیک کنید</span>
        </summary>
        <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-[var(--border)] pt-2.5 text-[11.5px] leading-6 text-[var(--text-2)] sm:grid-cols-2 lg:grid-cols-3">
          <div><strong className="text-[var(--text)]">استراتژی و پرتفوی:</strong> ترکیب دارایی، بازدهی دلاری/تومانی و هشدار تمرکز.</div>
          <div><strong className="text-[var(--text)]">بدهی و تأمین مالی:</strong> روش تسویه وام‌ها (بهمن/گلوله برفی) و مقایسه خرید نقدی/قسطی.</div>
          <div><strong className="text-[var(--text)]">استودیوی سناریو:</strong> آزمایش شوک دلار، کریپتو، طلا یا تغییر درآمد.</div>
          <div><strong className="text-[var(--text)]">اهداف و گزارش ماهانه:</strong> پیشرفت اهداف پس‌انداز و تراز ثروت یک ماه.</div>
          <div><strong className="text-[var(--text)]">گزارش دوره‌ای (۱ تا ۱۲ ماه):</strong> روند چندماهه هزینه، فرسایش تتر، تورم سبد و راهکارها.</div>
          <div><strong className="text-[var(--text)]">هوش تصمیم‌گیری:</strong> ثبت تصمیم‌های مالی و بازبینی نتیجه واقعی آن‌ها.</div>
        </div>
      </details>

      {/* SECTION 1: Wealth Strategy + Proactive Alerts + Full Dual-Currency Portfolio */}
      {section === "strategy" && (
        <div className="space-y-4">
          <div className="tw-bento">
            <div className="tw-card" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
              <div className="tw-card-head">
                <h3 className="tw-card-title">
                  <WealthHubLogo glyph="strategy" size={38} />
                  <span>ساختار و تخصیص استراتژیک ثروت</span>
                </h3>
                <button
                  type="button"
                  className="btn btn-soft !min-h-8 !px-3 text-xs"
                  onClick={() => askInChat("استراتژی جامع ثروت و ترکیب فعلی دارایی‌هایم را تحلیل کن و برنامه بازتوازن بده.")}
                >
                  <Icon name="sparkle" size={13} /> تحلیل در گفتگو
                </button>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-bold text-[var(--text-2)]">تخصیص فعلی در برابر هدف پیشنهادی:</p>
                {props.strategy.allocations.map((a) => {
                  const allocMeta: Record<string, { glyph: WealthGlyphKey; color: string }> = {
                    emergency_cash: { glyph: "alloc_cash", color: "var(--tw-emerald)" },
                    convertible_liquidity: { glyph: "alloc_stablecoin", color: "var(--tw-cyan)" },
                    inflation_hedge: { glyph: "alloc_gold", color: "var(--tw-amber)" },
                    growth_investments: { glyph: "alloc_growth", color: "var(--tw-indigo)" },
                    real_assets: { glyph: "alloc_physical", color: "#0f7e6c" },
                  };
                  const meta = allocMeta[a.key] ?? { glyph: "strategy" as WealthGlyphKey, color: "var(--tw-cyan)" };
                  const actionLabel =
                    a.action === "reduce" ? "کاهش وزن" : a.action === "increase" ? "افزایش وزن" : "متعادل";
                  return (
                    <div key={a.key} className="tw-alloc-row" style={{ "--tw-c": meta.color } as CSSProperties}>
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <WealthHubLogo glyph={meta.glyph} size={34} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-extrabold text-[var(--text)]">{a.label}</span>
                              <span className="tw-code-pill" style={{ "--tw-c": meta.color } as CSSProperties}>
                                {actionLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--text-3)] num">
                              فعلی {a.currentPct.toLocaleString("fa-IR")}٪ · هدف {a.targetPct.toLocaleString("fa-IR")}٪
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-extrabold text-[var(--text)] num shrink-0">
                          {fmtToman(a.currentToman)}
                        </span>
                      </div>
                      <div className="ai-bar">
                        <b
                          style={{
                            width: `${Math.min(100, Math.max(2, a.currentPct))}%`,
                            background: meta.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="tw-rebalance-box">
                <WealthHubLogo glyph="rebalance" size={36} />
                <div className="text-xs text-[var(--text-2)] leading-relaxed">
                  <strong className="text-[var(--text)]">روش بازتوازن: </strong>
                  {props.strategy.rebalanceSummary.methodComparison}
                </div>
              </div>
            </div>

            <div className="tw-card" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
              <div className="tw-card-head">
                <h3 className="tw-card-title">
                  <WealthHubLogo glyph="alerts" size={38} />
                  <span>پایش فعال ثروت</span>
                </h3>
                {props.proactiveDigest.alerts.length > 0 && (
                  <span className="tw-code-pill num" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
                    {props.proactiveDigest.alerts.length.toLocaleString("fa-IR")} مورد
                  </span>
                )}
              </div>

              {props.proactiveDigest.alerts.length === 0 ? (
                <p className="text-xs text-[var(--text-3)]">هشدار بحرانی یا فوری فعال وجود ندارد.</p>
              ) : (
                <div className="space-y-2">
                  {props.proactiveDigest.alerts.map((al) => {
                    const tone =
                      al.severity === "critical"
                        ? "var(--tw-rose)"
                        : al.severity === "important"
                          ? "var(--tw-amber)"
                          : "var(--tw-cyan)";
                    const sevLabel =
                      al.severity === "critical" ? "بحرانی" : al.severity === "important" ? "مهم" : "قابل‌توجه";
                    return (
                      <div key={al.key} className="tw-alert-item" style={{ "--tw-c": tone } as CSSProperties}>
                        <WealthHubLogo
                          glyph={
                            al.severity === "critical"
                              ? "alert_critical"
                              : al.severity === "important"
                                ? "alert_important"
                                : "alert_notice"
                          }
                          size={36}
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="tw-code-pill" style={{ "--tw-c": tone } as CSSProperties}>
                              {sevLabel}
                            </span>
                            <p className="text-xs font-extrabold text-[var(--text)]">{al.title}</p>
                          </div>
                          <p className="text-[11px] text-[var(--text-2)] leading-relaxed">
                            {al.cause} — {al.recommendedAction}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="ai-ask shrink-0"
                          onClick={() => askInChat(`درباره این هشدار توضیح بده و راهکار بده: «${al.title}» — ${al.cause}`)}
                        >
                          بپرس
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Full Dual-Currency Portfolio Intelligence */}
          {props.portfolio && (
            <div className="tw-card" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
              <div className="tw-card-head">
                <h3 className="tw-card-title">
                  <WealthHubLogo glyph="portfolio" size={38} />
                  <span>هوش تحلیلی پرتفوی (تفکیک بازدهی دلاری و تومانی)</span>
                </h3>
                <button
                  type="button"
                  className="btn btn-soft !min-h-8 !px-3 text-xs"
                  onClick={() => askInChat("عملکرد پرتفوی من را به تفکیک بازدهی دلاری و تومانی و اثر نرخ ارز تحلیل کن.")}
                >
                  <Icon name="sparkle" size={13} /> تحلیل پرتفوی در گفتگو
                </button>
              </div>

              {/* Market Breakdown Segmented Bar */}
              {props.portfolio.marketBreakdown.length > 0 && (
                <div className="space-y-2">
                  <div className="tw-mkt-bar" aria-label="توزیع بازارهای پرتفوی">
                    {props.portfolio.marketBreakdown.map((mb) => (
                      <div
                        key={mb.market}
                        className="tw-mkt-seg"
                        style={{
                          width: `${Math.max(3, mb.sharePct)}%`,
                          background: MARKET_COLORS[mb.market] ?? "var(--tw-cyan)",
                        }}
                        title={`${mb.label}: ${mb.sharePct.toLocaleString("fa-IR")}٪`}
                      />
                    ))}
                  </div>
                  <div className="tw-filter-pills">
                    <button
                      type="button"
                      className={`tw-filter-pill ${marketFilter === "all" ? "is-on" : ""}`}
                      onClick={() => setMarketFilter("all")}
                    >
                      همه دارایی‌ها ({props.portfolio.holdings.length.toLocaleString("fa-IR")})
                    </button>
                    {props.portfolio.marketBreakdown.map((mb) => {
                      const c = MARKET_COLORS[mb.market] ?? "var(--tw-cyan)";
                      return (
                        <button
                          key={mb.market}
                          type="button"
                          className={`tw-filter-pill ${marketFilter === mb.market ? "is-on" : ""}`}
                          style={{ "--tw-c": c } as CSSProperties}
                          onClick={() => setMarketFilter(mb.market)}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ background: c }} />
                          <span>{mb.label}</span>
                          <span className="num">{mb.sharePct.toLocaleString("fa-IR")}٪</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}



              {/* Web Table (ALL filtered holdings) */}
              <div className="tw-desktop-only md-table-wrap">
                <table className="md-table">
                  <thead>
                    <tr>
                      <th>دارایی و توضیح عملکرد</th>
                      <th>بازار</th>
                      <th>سهم</th>
                      <th>بازدهی دلاری</th>
                      <th>بازدهی تومانی</th>
                      <th>اثر قیمت دارایی</th>
                      <th>اثر نرخ ارز</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHoldings.map((h) => (
                      <tr key={`${h.symbol}-${h.name}`}>
                        <td>
                          <div className="tw-sym-cell">
                            <HoldingEmblem holding={h} />
                            <div className="tw-sym-copy">
                              <span className="tw-sym-name">{h.name}</span>
                              <span className="text-[10.5px] text-[var(--text-3)] whitespace-normal">{h.explanation}</span>
                            </div>
                          </div>
                        </td>
                        <td className="text-xs text-[var(--text-2)]">{h.marketLabel}</td>
                        <td className="num font-bold">{h.sharePct.toLocaleString("fa-IR")}٪</td>
                        <td><ReturnBadge value={h.usdReturnPct} /></td>
                        <td><ReturnBadge value={h.tomanReturnPct} /></td>
                        <td className="num text-xs">{fmt(h.assetPriceEffectToman)}</td>
                        <td className="num text-xs">{fmt(h.fxRateEffectToman)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* PWA / Mobile Cards */}
              <div className="tw-mobile-only tw-mob-cards">
                {filteredHoldings.map((h) => (
                  <div
                    key={`mob-${h.symbol}-${h.name}`}
                    className="tw-mob-card"
                    style={{ "--tw-c": MARKET_COLORS[h.market] ?? "var(--tw-cyan)" } as CSSProperties}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="tw-sym-cell">
                        <HoldingEmblem holding={h} />
                        <div className="tw-sym-copy">
                          <span className="tw-sym-name">{h.name}</span>
                          <div className="tw-sym-tag">
                            <span>{h.marketLabel}</span>
                          </div>
                        </div>
                      </div>
                      <span className="tw-code-pill num" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                        {h.sharePct.toLocaleString("fa-IR")}٪ سهم
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-2)] leading-relaxed">{h.explanation}</p>
                    <div className="tw-mob-grid">
                      <div className="tw-mob-kv">
                        <span>بازدهی دلاری</span>
                        <div><ReturnBadge value={h.usdReturnPct} /></div>
                      </div>
                      <div className="tw-mob-kv">
                        <span>بازدهی تومانی</span>
                        <div><ReturnBadge value={h.tomanReturnPct} /></div>
                      </div>
                      <div className="tw-mob-kv">
                        <span>اثر قیمت دارایی</span>
                        <strong className="num">{fmtToman(h.assetPriceEffectToman)}</strong>
                      </div>
                      <div className="tw-mob-kv">
                        <span>اثر نرخ ارز</span>
                        <strong className="num">{fmtToman(h.fxRateEffectToman)}</strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: Interactive Debt Engineering + Live Smart Financing */}
      {section === "debt_financing" && (
        <div className="space-y-4">
          <div className="tw-card" style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="debt" size={38} />
                <span>مهندسی بدهی و مقایسه ۵ استراتژی تسویه</span>
              </h3>
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                onClick={() => askInChat("بهترین استراتژی برای تسویه یا مدیریت بدهی‌ها و اقساط من چیست؟")}
              >
                <Icon name="sparkle" size={13} /> مشاوره بدهی در گفتگو
              </button>
            </div>
            <p className="text-xs text-[var(--text-2)] leading-relaxed">{debtReport.recommendationReason}</p>

            {/* Interactive Extra Monthly Payment Slider */}
            <div className="tw-debt-slider-box">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[var(--text)]">پرداخت اضافه ماهانه برای تسویه سریع‌تر:</span>
                <span className="tw-code-pill num" style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}>
                  {fmtToman(extraDebtPay)} / ماه
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={50_000_000}
                step={1_000_000}
                value={extraDebtPay}
                onChange={(e) => handleRecalcDebt(Number(e.target.value))}
                className="tw-range"
              />
              <div className="flex flex-wrap gap-2">
                {[0, 5_000_000, 10_000_000, 20_000_000].map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`tw-filter-pill ${extraDebtPay === v ? "is-on" : ""}`}
                    style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}
                    onClick={() => handleRecalcDebt(v)}
                    disabled={pending}
                  >
                    {v === 0 ? "بدون پرداخت اضافه" : `${(v / 1_000_000).toLocaleString("fa-IR")} میلیون`}
                  </button>
                ))}
              </div>
            </div>

            {/* Web Table */}
            <div className="tw-desktop-only md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    <th>استراتژی</th>
                    <th>هزینه مالی (سود)</th>
                    <th>مدت تسویه</th>
                    <th>فشار ماهانه</th>
                    <th>سرمایه آزادشده</th>
                    <th>ریسک</th>
                  </tr>
                </thead>
                <tbody>
                  {debtReport.strategies.map((st) => {
                    const meta = DEBT_STRATEGY_META[st.strategy];
                    const isRec = st.strategy === debtReport.recommendedStrategy;
                    return (
                      <tr key={st.strategy} className={isRec ? "tw-rec-row" : undefined}>
                        <td>
                          <div className="tw-sym-cell">
                            <WealthHubLogo glyph={meta.glyph} size={38} />
                            <div className="tw-sym-copy">
                              <span className="tw-sym-name">{meta.label}</span>
                              {isRec && <span className="tw-rec-pill w-fit">پیشنهاد برتر</span>}
                            </div>
                          </div>
                        </td>
                        <td className="num">{fmtToman(st.financingCostToman)}</td>
                        <td className="num">{st.estimatedMonthsToFree.toLocaleString("fa-IR")} ماه</td>
                        <td className="num">{fmtToman(st.monthlyPressureToman)}</td>
                        <td className="num">{fmtToman(st.freedCapitalToman)}</td>
                        <td>
                          <span
                            className="tw-code-pill"
                            style={{
                              "--tw-c":
                                st.riskLevel === "low"
                                  ? "var(--tw-emerald)"
                                  : st.riskLevel === "medium"
                                    ? "var(--tw-amber)"
                                    : "var(--tw-rose)",
                            } as CSSProperties}
                          >
                            {st.riskLevel === "low" ? "کم" : st.riskLevel === "medium" ? "متوسط" : "بالا"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* PWA / Mobile Cards */}
            <div className="tw-mobile-only tw-mob-cards">
              {debtReport.strategies.map((st) => {
                const meta = DEBT_STRATEGY_META[st.strategy];
                const isRec = st.strategy === debtReport.recommendedStrategy;
                return (
                  <div
                    key={`mob-${st.strategy}`}
                    className={`tw-mob-card ${isRec ? "is-rec" : ""}`}
                    style={{ "--tw-c": meta.color } as CSSProperties}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="tw-sym-cell">
                        <WealthHubLogo glyph={meta.glyph} size={38} />
                        <span className="tw-sym-name">{meta.label}</span>
                      </div>
                      {isRec && <span className="tw-rec-pill">پیشنهاد برتر</span>}
                    </div>
                    <div className="tw-mob-grid">
                      <div className="tw-mob-kv">
                        <span>هزینه مالی (سود)</span>
                        <strong className="num">{fmtToman(st.financingCostToman)}</strong>
                      </div>
                      <div className="tw-mob-kv">
                        <span>مدت تسویه</span>
                        <strong className="num">{st.estimatedMonthsToFree.toLocaleString("fa-IR")} ماه</strong>
                      </div>
                      <div className="tw-mob-kv">
                        <span>فشار ماهانه</span>
                        <strong className="num">{fmtToman(st.monthlyPressureToman)}</strong>
                      </div>
                      <div className="tw-mob-kv">
                        <span>سرمایه آزادشده</span>
                        <strong className="num">{fmtToman(st.freedCapitalToman)}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Prioritized Debt Queue */}
            {debtReport.prioritizedDebts.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <p className="text-xs font-extrabold text-[var(--text)]">صف اولویت‌بندی بدهی‌ها و اقساط:</p>
                <div className="grid gap-2.5">
                  {debtReport.prioritizedDebts.map((pd, i) => {
                    const calmTones = ["var(--tw-cyan)", "var(--tw-indigo)", "var(--tw-emerald)", "var(--tw-violet)"];
                    const tone =
                      pd.overdueCount > 0
                        ? "var(--tw-rose)"
                        : pd.interestRatePct >= 20
                          ? "var(--tw-amber)"
                          : calmTones[i % calmTones.length]!;
                    return (
                      <div key={`${pd.title}-${i}`} className="tw-prio-item" style={{ "--tw-c": tone } as CSSProperties}>
                        <div className="tw-prio-main">
                          <PaymentBrandMark kind="loan" providerName={pd.creditor} title={pd.title} size={42} />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="tw-prio-title">{pd.title}</span>
                              <span className="tw-code-pill tw-prio-creditor" style={{ "--tw-c": tone } as CSSProperties}>
                                {pd.creditor}
                              </span>
                              {pd.overdueCount > 0 && (
                                <span className="tw-code-pill num" style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}>
                                  {pd.overdueCount.toLocaleString("fa-IR")} معوق
                                </span>
                              )}
                            </div>
                            <p className="tw-prio-reason">{pd.priorityReason}</p>
                          </div>
                        </div>
                        <div className="tw-prio-metrics num">
                          <div className="tw-prio-kv" style={{ "--tw-kvc": tone } as CSSProperties}>
                            <span>مانده بدهی</span>
                            <strong>{fmtToman(pd.outstandingToman)}</strong>
                          </div>
                          <div className="tw-prio-kv" style={{ "--tw-kvc": "var(--tw-cyan)" } as CSSProperties}>
                            <span>قسط ماهانه</span>
                            <strong>{fmtToman(pd.monthlyInstallmentToman)}</strong>
                          </div>
                          <div className="tw-prio-kv" style={{ "--tw-kvc": pd.interestRatePct === 0 ? "var(--tw-emerald)" : "var(--tw-amber)" } as CSSProperties}>
                            <span>نرخ بهره</span>
                            <strong>{pd.interestRatePct === 0 ? "۰٪ (بدون بهره)" : `${pd.interestRatePct.toLocaleString("fa-IR")}٪`}</strong>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Live Smart Financing Calculator */}
          <div className="tw-card" style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="financing" size={38} />
                <span>ماشین‌حساب زنده تأمین مالی ({fmtToman(financingReport.amountToman)})</span>
              </h3>
            </div>

            <form onSubmit={handleRecalcFinancing} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
                  <span className="tw-field-label">مبلغ موردنیاز (تومان)</span>
                  <PersianNumInput min={1_000_000} fallback={50_000_000} grouping value={finAmount} onChangeValue={setFinAmount} />
                  {amountToWords(finAmount, "toman") && (
                    <span className="tw-field-words">{amountToWords(finAmount, "toman")}</span>
                  )}
                </label>
                <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                  <span className="tw-field-label">پیش‌پرداخت نقدی (تومان)</span>
                  <PersianNumInput min={0} fallback={0} grouping value={finDown} onChangeValue={setFinDown} />
                  {amountToWords(finDown, "toman") && (
                    <span className="tw-field-words">{amountToWords(finDown, "toman")}</span>
                  )}
                </label>
                <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                  <span className="tw-field-label">تعداد اقساط (ماه)</span>
                  <PersianNumInput min={2} max={36} fallback={6} value={finMonths} onChangeValue={setFinMonths} />
                </label>
                <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
                  <span className="tw-field-label">نرخ سود سالانه (٪)</span>
                  <PersianNumInput min={0} max={100} fallback={0} value={finRate} onChangeValue={setFinRate} />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[20_000_000, 50_000_000, 100_000_000, 300_000_000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className={`tw-filter-pill ${finAmount === amt ? "is-on" : ""}`}
                      style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}
                      onClick={() => {
                        setFinAmount(amt);
                        setFinDown(Math.round(amt * 0.3));
                      }}
                    >
                      {(amt / 1_000_000).toLocaleString("fa-IR")} میلیون
                    </button>
                  ))}
                </div>
                <button type="submit" disabled={pending} className="btn btn-primary tw-btn-vibrant !min-h-9 text-xs">
                  {pending ? "در حال محاسبه…" : "محاسبه گزینه‌های تأمین مالی"}
                </button>
              </div>
            </form>

            <p className="text-xs text-[var(--text-2)] leading-relaxed">{financingReport.recommendationSummary}</p>

            {/* Web Table */}
            <div className="tw-desktop-only md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    <th>روش تأمین مالی</th>
                    <th>قابل اجرا</th>
                    <th>پرداخت نقدی اولیه</th>
                    <th>قسط/چک ماهانه</th>
                    <th>کارمزد/هزینه اضافه</th>
                    <th>هزینه کل نهایی</th>
                  </tr>
                </thead>
                <tbody>
                  {financingReport.options.map((opt) => {
                    const style = financingMethodGlyph(opt.method);
                    const isRec = opt.method === financingReport.recommendedMethod;
                    return (
                      <tr key={opt.method} className={isRec ? "tw-rec-row" : undefined}>
                        <td>
                          <div className="tw-sym-cell">
                            <WealthHubLogo glyph={style.glyph} size={38} />
                            <div className="tw-sym-copy">
                              <span className="tw-sym-name">{opt.title}</span>
                              <span className="text-[10.5px] font-semibold" style={{ color: style.color }}>{style.subtitle}</span>
                              {isRec && <span className="tw-rec-pill w-fit">بهترین گزینه</span>}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className="tw-code-pill"
                            style={{ "--tw-c": opt.feasible ? "var(--tw-emerald)" : "var(--tw-rose)" } as CSSProperties}
                          >
                            {opt.feasible ? "بله" : "خیر"}
                          </span>
                        </td>
                        <td className="num">{fmtToman(opt.upfrontToman)}</td>
                        <td className="num">{opt.installmentAmountToman > 0 ? fmtToman(opt.installmentAmountToman) : "—"}</td>
                        <td className="num">{fmtToman(opt.extraFeeOrInterestToman)}</td>
                        <td className="num font-bold">{fmtToman(opt.totalFinalCostToman)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* PWA / Mobile Cards */}
            <div className="tw-mobile-only tw-mob-cards">
              {financingReport.options.map((opt) => {
                const style = financingMethodGlyph(opt.method);
                const isRec = opt.method === financingReport.recommendedMethod;
                return (
                  <div
                    key={`mob-${opt.method}`}
                    className={`tw-mob-card tw-fin-card ${isRec ? "is-rec" : ""}`}
                    style={{ "--tw-c": style.color } as CSSProperties}
                  >
                    <div className="tw-fin-head">
                      <div className="tw-sym-cell min-w-0 flex-1">
                        <WealthHubLogo glyph={style.glyph} size={38} />
                        <div className="tw-sym-copy min-w-0">
                          <span className="tw-sym-name tw-fin-title">{opt.title}</span>
                          <span className="tw-fin-sub" style={{ color: style.color }}>{style.subtitle}</span>
                        </div>
                      </div>
                      {isRec ? (
                        <span className="tw-rec-pill">بهترین گزینه</span>
                      ) : (
                        <span
                          className="tw-code-pill"
                          style={{ "--tw-c": opt.feasible ? "var(--tw-emerald)" : "var(--tw-rose)" } as CSSProperties}
                        >
                          {opt.feasible ? "قابل اجرا" : "ناممکن"}
                        </span>
                      )}
                    </div>
                    <div className="tw-mob-grid">
                      <div className="tw-mob-kv tw-kv-tone" style={{ "--tw-kvc": "#0284c7" } as CSSProperties}>
                        <span>پرداخت اولیه</span>
                        <strong className="num">{fmtToman(opt.upfrontToman)}</strong>
                      </div>
                      <div className="tw-mob-kv tw-kv-tone" style={{ "--tw-kvc": "#4f46e5" } as CSSProperties}>
                        <span>قسط/چک ماهانه</span>
                        <strong className="num">{opt.installmentAmountToman > 0 ? fmtToman(opt.installmentAmountToman) : "—"}</strong>
                      </div>
                      <div className="tw-mob-kv tw-kv-tone" style={{ "--tw-kvc": opt.extraFeeOrInterestToman === 0 ? "#059669" : "#d97706" } as CSSProperties}>
                        <span>کارمزد/سود</span>
                        <strong className="num">{fmtToman(opt.extraFeeOrInterestToman)}</strong>
                      </div>
                      <div className="tw-mob-kv tw-kv-tone is-total" style={{ "--tw-kvc": style.color } as CSSProperties}>
                        <span>هزینه کل نهایی</span>
                        <strong className="num">{fmtToman(opt.totalFinalCostToman)}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Macro Scenario Studio + SVG Trajectory + Full CRUD */}
      {section === "scenarios" && (
        <div className="space-y-4">
          <div className="tw-card" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="scenarios" size={38} />
                <span>مقایسه و شبیه‌سازی سناریوهای کلان</span>
              </h3>
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                onClick={() =>
                  askInChat(
                    `این ۳ سناریو را تحلیل و مقایسه کن: ${scenarioComparison.scenarios.map((s) => `${s.title} (ارزش خالص پایانی ${fmtToman(s.projected.netWorthToman)}، پوشش ${s.projected.runwayMonths} ماه)`).join(" | ")}`,
                  )
                }
              >
                <Icon name="sparkle" size={13} /> ارسال به گفتگو
              </button>
            </div>

            {/* 1-Click Macro Stress Presets */}
            <div className="tw-filter-pills">
              {[
                { title: "شوک ۳۰٪ دلار", fxPct: 30, cryptoPct: 0, goldPct: 25, purchase: 0, payoff: 0 },
                { title: "اصلاح ۴۰٪ رمزارز", fxPct: 5, cryptoPct: -40, goldPct: 5, purchase: 0, payoff: 0 },
                { title: "خرید ملک/خودرو (۵۰۰ م)", fxPct: 10, cryptoPct: 0, goldPct: 5, purchase: 500_000_000, payoff: 0 },
                { title: "تسویه یکجای وام (۱۰۰ م)", fxPct: 5, cryptoPct: 0, goldPct: 5, purchase: 0, payoff: 100_000_000 },
              ].map((pr) => (
                <button
                  key={pr.title}
                  type="button"
                  className="tw-filter-pill"
                  style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}
                  onClick={() => applyMacroPreset(pr)}
                  disabled={pending}
                >
                  <Icon name="sparkle" size={12} /> {pr.title}
                </button>
              ))}
            </div>

            <ScenarioTrajectoryChart scenarios={scenarioComparison.scenarios} />

            <div className="grid gap-3 md:grid-cols-3">
              {scenarioComparison.scenarios.map((sc, idx) => {
                const scTone =
                  sc.riskLevel === "high"
                    ? "var(--tw-rose)"
                    : sc.riskLevel === "medium"
                      ? "var(--tw-amber)"
                      : idx === 0
                        ? "var(--tw-cyan)"
                        : idx === 1
                          ? "var(--tw-emerald)"
                          : "var(--tw-indigo)";
                const scGlyph: WealthGlyphKey =
                  idx === 0 ? "scen_conservative" : idx === 1 ? "scen_base" : "scen_optimistic";
                return (
                  <div key={sc.title} className="tw-scen-card" style={{ "--tw-c": scTone } as CSSProperties}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <WealthHubLogo glyph={scGlyph} size={36} />
                        <p className="text-xs font-extrabold text-[var(--text)] leading-snug">{sc.title}</p>
                      </div>
                      <span className="tw-code-pill shrink-0" style={{ "--tw-c": scTone } as CSSProperties}>
                        {sc.riskLevel === "high" ? "ریسک بالا" : sc.riskLevel === "medium" ? "ریسک متوسط" : "پایدار"}
                      </span>
                    </div>
                    <div className="tw-scen-stats text-xs">
                      <div className="tw-scen-stat">
                        <span className="text-[var(--text-3)]">ارزش خالص پایانی</span>
                        <strong className="num">{fmtToman(sc.projected.netWorthToman)}</strong>
                      </div>
                      <div className="tw-scen-stat">
                        <span className="text-[var(--text-3)]">نقدینگی پایانی</span>
                        <strong className="num">{fmtToman(sc.projected.liquidityToman)}</strong>
                      </div>
                      <div className="tw-scen-stat">
                        <span className="text-[var(--text-3)]">پوشش هزینه</span>
                        <strong className="num">{sc.projected.runwayMonths.toLocaleString("fa-IR")} ماه</strong>
                      </div>
                      <div className="tw-scen-stat">
                        <span className="text-[var(--text-3)]">کسری احتمالی</span>
                        <strong className="num text-[var(--negative)]">{fmtToman(sc.projected.deficitToman)}</strong>
                      </div>
                    </div>
                    <div className="ai-bar">
                      <b
                        style={{
                          width: `${Math.min(100, Math.max(8, (sc.projected.netWorthToman / maxScenNw) * 100))}%`,
                          background: scTone,
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--text-3)] leading-relaxed">{sc.projected.goalImpactNote}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Create / Edit Scenario Form */}
          <form onSubmit={handleSaveOrUpdateScenario} className="tw-card" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="scenarios" size={38} />
                <span>{editingScenarioId ? "ویرایش سناریوی انتخاب‌شده" : "ساخت و ذخیره سناریوی جدید"}</span>
              </h3>
              {editingScenarioId && (
                <button type="button" className="tw-action-btn" onClick={() => setEditingScenarioId(null)}>
                  انصراف از ویرایش
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                <span className="tw-field-label">عنوان سناریو</span>
                <input className="pa-field-input" value={scenTitle} onChange={(e) => setScenTitle(e.target.value)} />
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
                <span className="tw-field-label">افق زمانی (ماه)</span>
                <PersianNumInput min={1} max={36} fallback={6} value={scenHorizon} onChangeValue={setScenHorizon} />
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}>
                <span className="tw-field-label">ماه‌های بیکاری</span>
                <PersianNumInput min={0} max={24} fallback={0} value={scenUnemp} onChangeValue={setScenUnemp} />
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                <span className="tw-field-label">تغییر نرخ دلار (٪)</span>
                <PersianNumInput allowNegative fallback={0} value={scenFxPct} onChangeValue={setScenFxPct} />
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}>
                <span className="tw-field-label">تغییر بازار رمزارز (٪)</span>
                <PersianNumInput allowNegative fallback={0} value={scenCryptoPct} onChangeValue={setScenCryptoPct} />
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
                <span className="tw-field-label">تغییر طلا و سکه (٪)</span>
                <PersianNumInput allowNegative fallback={0} value={scenGoldPct} onChangeValue={setScenGoldPct} />
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                <span className="tw-field-label">خرید یک‌باره (تومان)</span>
                <PersianNumInput min={0} fallback={0} grouping value={scenPurchase} onChangeValue={setScenPurchase} />
                {amountToWords(scenPurchase, "toman") && (
                  <span className="tw-field-words">{amountToWords(scenPurchase, "toman")}</span>
                )}
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}>
                <span className="tw-field-label">وام جدید (تومان)</span>
                <PersianNumInput min={0} fallback={0} grouping value={scenLoan} onChangeValue={setScenLoan} />
                {amountToWords(scenLoan, "toman") && (
                  <span className="tw-field-words">{amountToWords(scenLoan, "toman")}</span>
                )}
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                <span className="tw-field-label">تسویه بدهی (تومان)</span>
                <PersianNumInput min={0} fallback={0} grouping value={scenDebtPayoff} onChangeValue={setScenDebtPayoff} />
                {amountToWords(scenDebtPayoff, "toman") && (
                  <span className="tw-field-words">{amountToWords(scenDebtPayoff, "toman")}</span>
                )}
              </label>
            </div>
            <button type="submit" disabled={pending} className="btn btn-primary tw-btn-vibrant w-full sm:w-auto">
              {pending ? "در حال ذخیره…" : editingScenarioId ? "ذخیره تغییرات سناریو" : "اجرا، مقایسه و ذخیره سناریو"}
            </button>
          </form>

          {savedScenarios.length > 0 && (
            <div className="tw-card" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="saved_scenarios" size={38} />
                <span>سناریوهای ذخیره‌شده ({savedScenarios.length.toLocaleString("fa-IR")})</span>
              </h3>
              <ul className="ai-list">
                {savedScenarios.map((sv) => (
                  <li key={sv.id} className="ai-finding flex-wrap">
                    <div className="min-w-0 flex-1">
                      <p className="ai-finding-title">{sv.title}</p>
                      <p className="ai-finding-text">
                        ارزش خالص پایانی: {fmtToman(sv.result.projected?.netWorthToman ?? 0)} · پوشش هزینه: {(sv.result.projected?.runwayMonths ?? 0).toLocaleString("fa-IR")} ماه
                      </p>
                    </div>
                    <div className="tw-action-group">
                      <button type="button" className="tw-action-btn" onClick={() => handleLoadSavedIntoCompare(sv)} disabled={pending}>
                        مقایسه
                      </button>
                      <button type="button" className="tw-action-btn" onClick={() => startEditScenario(sv)}>
                        <Icon name="edit" size={12} /> ویرایش
                      </button>
                      <button type="button" className="tw-action-btn is-danger" onClick={() => handleDeleteScenario(sv.id)} disabled={pending}>
                        <Icon name="trash" size={12} /> حذف
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: Goal & Family Funding + Monthly Wealth Review */}
      {section === "goals_review" && (
        <div className="space-y-4">
          <div className="tw-card" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="goals" size={38} />
                <span>بهینه‌ساز تأمین اهداف و صندوق‌های خانواده</span>
              </h3>
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                onClick={() => askInChat("برنامه مشترک تأمین اهداف مالی و صندوق خانواده من را اولویت‌بندی و تحلیل کن.")}
              >
                <Icon name="sparkle" size={13} /> تحلیل اهداف در گفتگو
              </button>
            </div>
            <p className="text-xs text-[var(--text-2)] leading-relaxed">{props.goalFunding.jointPlanSummary}</p>

            {props.goalFunding.conflicts.length > 0 && (
              <div className="p-3 rounded-xl bg-[var(--negative-soft)] border border-[var(--negative)] text-xs text-[var(--negative)] space-y-1">
                {props.goalFunding.conflicts.map((c, idx) => (
                  <p key={idx}>• {c}</p>
                ))}
              </div>
            )}

            {props.goalFunding.items.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2">
                {props.goalFunding.items.map((g) => (
                  <div key={g.id} className="tw-goal-tile">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <WealthHubLogo glyph="goals" size={34} />
                        <strong className="text-[var(--text)]">{g.name}</strong>
                      </div>
                      <span className="tw-code-pill num" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                        {g.progressPct.toLocaleString("fa-IR")}٪
                      </span>
                    </div>
                    <div className="text-xs num text-[var(--text-2)]">
                      {fmtToman(g.savedToman)} از {fmtToman(g.targetToman)}
                    </div>
                    <div className="ai-bar">
                      <b className="is-pos" style={{ width: `${Math.min(100, g.progressPct)}%` }} />
                    </div>
                    <p className="text-[11px] text-[var(--text-3)]">
                      منبع پیشنهادی: {g.recommendedSource} · سهم ماهانه: {fmtToman(g.allocatedMonthlyToman)}
                      {g.estimatedMonthsToReach != null ? ` · زمان تخمینی: ${g.estimatedMonthsToReach.toLocaleString("fa-IR")} ماه` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="tw-card" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="monthly_review" size={38} />
                <span>گزارش جامع ماهانه ثروت ({monthlyReview.monthLabel})</span>
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn btn-soft !min-h-8 !px-3 text-xs"
                  onClick={() =>
                    askInChat(
                      `گزارش ماهانه ${monthlyReview.monthLabel} را با ارزش خالص ${fmtToman(monthlyReview.wealthSection.currentNetWorthToman)} و پس‌انداز ${fmtToman(monthlyReview.incomeExpenseSection.savingsToman)} تحلیل کن.`,
                    )
                  }
                >
                  <Icon name="sparkle" size={13} /> تحلیل در گفتگو
                </button>
                <div className="tw-month-picker" ref={monthPickerRef}>
                  <button
                    type="button"
                    className={`tw-month-trigger ${monthPickerOpen ? "is-open" : ""}`}
                    style={{ "--tw-c": getMonthSeasonStyle(monthlyReview.monthLabel).color } as CSSProperties}
                    aria-expanded={monthPickerOpen}
                    aria-haspopup="dialog"
                    disabled={pending}
                    onClick={() => setMonthPickerOpen((prev) => !prev)}
                  >
                    <span className="tw-month-dot" />
                    <span>{monthlyReview.monthLabel}</span>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="tw-month-chevron"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>

                  {monthPickerOpen && (
                    <>
                      <div
                        className="tw-month-backdrop"
                        aria-hidden="true"
                        onClick={() => setMonthPickerOpen(false)}
                      />
                      <div className="tw-month-panel" role="dialog" aria-label="انتخاب ماه گزارش ثروت">
                        <div className="tw-month-handle" aria-hidden="true" />
                        <div className="tw-month-panel-head">
                          <div className="flex items-center gap-2.5">
                            <WealthHubLogo glyph="monthly_review" size={34} />
                            <div>
                              <p className="text-xs font-extrabold text-[var(--text)]">انتخاب ماه گزارش ثروت</p>
                              <p className="text-[10.5px] text-[var(--text-3)] num">
                                {monthlyReview.availableMonths.length.toLocaleString("fa-IR")} دوره ثبت‌شده
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="tw-month-close"
                            aria-label="بستن"
                            onClick={() => setMonthPickerOpen(false)}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M18 6 6 18M6 6l12 12" />
                            </svg>
                          </button>
                        </div>

                        <div className="tw-month-grid">
                          {monthlyReview.availableMonths.map((m) => {
                            const st = getMonthSeasonStyle(m.label);
                            const isSelected = m.start === monthlyReview.monthStart;
                            return (
                              <button
                                key={m.start}
                                type="button"
                                className={`tw-month-tile ${isSelected ? "is-on" : ""}`}
                                style={{ "--tw-c": st.color } as CSSProperties}
                                disabled={pending}
                                onClick={() => {
                                  setMonthPickerOpen(false);
                                  if (m.start !== monthlyReview.monthStart) {
                                    handleMonthChange(m.start);
                                  }
                                }}
                              >
                                <span className="tw-month-num num">{st.shortNum}</span>
                                <span className="min-w-0 flex-1 text-start">
                                  <span className="block text-xs font-extrabold text-[var(--text)] truncate">{m.label}</span>
                                  <span className="block text-[10px] font-bold tw-month-season">{st.season}</span>
                                </span>
                                {isSelected && (
                                  <span className="tw-month-check" aria-hidden="true">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M20 6 9 17l-5-5" />
                                    </svg>
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="tw-rev-tile" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
                <div className="flex items-center gap-2.5">
                  <WealthHubLogo glyph="rev_wealth" size={36} />
                  <span className="text-xs font-extrabold text-[var(--text)]">۱. ثروت و جریان نقدی</span>
                </div>
                <span className="text-xs font-bold num text-[var(--text)]">ارزش خالص: {fmtToman(monthlyReview.wealthSection.currentNetWorthToman)}</span>
                <span className="text-[11px] text-[var(--text-2)] leading-relaxed">{monthlyReview.wealthSection.attributionNote}</span>
              </div>
              <div className="tw-rev-tile" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                <div className="flex items-center gap-2.5">
                  <WealthHubLogo glyph="rev_income" size={36} />
                  <span className="text-xs font-extrabold text-[var(--text)]">۲. درآمد، هزینه و پس‌انداز</span>
                </div>
                <span className="text-xs num text-[var(--text)]">درآمد: {fmtToman(monthlyReview.incomeExpenseSection.incomeToman)}</span>
                <span className="text-xs num text-[var(--text)]">هزینه: {fmtToman(monthlyReview.incomeExpenseSection.expenseToman)}</span>
                <span className="tw-code-pill num w-fit" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                  نرخ پس‌انداز: {monthlyReview.incomeExpenseSection.savingsRatePct != null ? `${monthlyReview.incomeExpenseSection.savingsRatePct.toLocaleString("fa-IR")}٪` : "—"}
                </span>
              </div>
              <div className="tw-rev-tile" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
                <div className="flex items-center gap-2.5">
                  <WealthHubLogo glyph="rev_budget" size={36} />
                  <span className="text-xs font-extrabold text-[var(--text)]">۳. بودجه‌ها و تعهدات</span>
                </div>
                <span className="text-xs num text-[var(--text)]">میانگین مصرف بودجه: {monthlyReview.budgetSection.avgUsagePct.toLocaleString("fa-IR")}٪</span>
                <span className="text-xs num text-[var(--text)]">تعهد ماه بعد: {fmtToman(monthlyReview.nextMonthForecastSection.expectedOutflowToman)}</span>
                <span className="tw-code-pill w-fit" style={{ "--tw-c": monthlyReview.nextMonthForecastSection.shortfallRisk ? "var(--tw-rose)" : "var(--tw-emerald)" } as CSSProperties}>
                  {monthlyReview.nextMonthForecastSection.shortfallRisk
                    ? `هشدار کسری: ${fmtToman(monthlyReview.nextMonthForecastSection.deficitToman)}`
                    : "نقدینگی ماه بعد پوشش دارد"}
                </span>
              </div>
            </div>

            <div className="tw-actions-box">
              <div className="flex items-center gap-2.5">
                <WealthHubLogo glyph="rev_actions" size={34} />
                <p className="text-xs font-extrabold text-[var(--text)]">۳ اقدام اولویت‌دار ماه:</p>
              </div>
              <ol className="space-y-2">
                {monthlyReview.topThreeActions.map((act, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-[var(--text-2)] leading-relaxed">
                    <span className="tw-action-num num">{(idx + 1).toLocaleString("fa-IR")}</span>
                    <span>{act}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4B: Deep Periodic Financial Reports (1 to 12 Months) + Actionable Prescriptions */}
      {section === "periodic_reports" && (
        <div className="space-y-4">
          <div className="tw-card" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <WealthHubLogo glyph="monthly_review" size={38} />
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold leading-snug text-[var(--text)]">
                    تحلیل عمیق گزارش‌های دوره‌ای
                  </h3>
                  <p className="text-[11px] text-[var(--text-2)]">
                    {periodicInsight?.periodLabel ?? `بازه ${periodicPeriod.toLocaleString("fa-IR")} ماهه`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
                <div
                  className="grid w-full grid-cols-5 gap-1 rounded-xl border border-[var(--border)] bg-[var(--sunken)] p-1 sm:inline-grid sm:w-auto"
                  role="group"
                  aria-label="انتخاب بازه گزارش دوره‌ای"
                >
                  {([1, 3, 6, 9, 12] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriodicPeriod(p)}
                      className={`flex h-9 items-center justify-center rounded-lg px-1.5 text-[11px] font-bold whitespace-nowrap transition sm:px-3 sm:text-xs ${
                        periodicPeriod === p
                          ? "bg-[#0f766e] text-white shadow-sm"
                          : "text-[var(--text-2)] hover:text-[var(--text)]"
                      }`}
                    >
                      {p.toLocaleString("fa-IR")} ماهه
                    </button>
                  ))}
                </div>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                  <button
                    type="button"
                    className="btn btn-soft !min-h-10 justify-center !px-2.5 text-[11.5px] whitespace-nowrap sm:text-xs"
                    onClick={() =>
                      askInChat(
                        `گزارش دوره‌ای ${periodicPeriod} ماهه من را با ابزار get_periodic_financial_report تحلیل عمیق کن؛ روند هزینه‌ها، مصرف استیبل‌کوین، قدرت خرید دلاری و ۳ اقدام فوری این دوره را بگو.`,
                      )
                    }
                  >
                    <Icon name="sparkle" size={13} /> تحلیل با دستیار
                  </button>
                  <Link
                    href={`/periodic-reports?period=${periodicPeriod}`}
                    className="btn btn-soft !min-h-10 justify-center !px-2.5 text-[11.5px] whitespace-nowrap sm:text-xs"
                  >
                    نمای کامل گزارش
                  </Link>
                </div>
              </div>
            </div>

            {(periodicLoading || (!periodicInsight && !periodicError)) && (
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--sunken)] p-6 text-center text-xs text-[var(--text-2)]">
                در حال محاسبه مهندسی جریان نقدینگی، استیبل‌کوین و تورم سبد برای بازه {periodicPeriod.toLocaleString("fa-IR")} ماهه...
              </div>
            )}

            {periodicError && !periodicInsight && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
                <span>{periodicError}</span>
                <button type="button" className="btn btn-soft !min-h-9 !px-3 text-xs" onClick={() => void fetchPeriodicReport(periodicPeriod, true)}>
                  تلاش مجدد
                </button>
              </div>
            )}

            {periodicInsight && (
              <div className="space-y-4">
                {/* KPI Summary Row */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                    <p className="text-[11px] font-semibold text-[var(--text-2)]">درآمد دوره</p>
                    <p className="mt-1.5 flex items-baseline gap-1 text-[15px] font-black tabular-nums text-[var(--text)]">
                      <span>{fmt(periodicInsight.kpis.incomeToman)}</span>
                      <span className="text-[11px] font-semibold text-[var(--text-2)]">تومان</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-2)]">میانگین ماهانه: {fmtToman(periodicInsight.kpis.avgMonthlyIncomeToman)}</p>
                  </div>
                  <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                    <p className="text-[11px] font-semibold text-[var(--text-2)]">هزینه عملیاتی دوره</p>
                    <p className="mt-1.5 flex items-baseline gap-1 text-[15px] font-black tabular-nums text-[var(--text)]">
                      <span>{fmt(periodicInsight.kpis.expenseToman)}</span>
                      <span className="text-[11px] font-semibold text-[var(--text-2)]">تومان</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-2)]">
                      معادل دلاری: {fmt(periodicInsight.kpis.totalExpenseUsd)} دلار
                    </p>
                  </div>
                  <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                    <p className="text-[11px] font-semibold text-[var(--text-2)]">پس‌انداز خالص دوره</p>
                    <p className={`mt-1.5 flex items-baseline gap-1 text-[15px] font-black tabular-nums ${periodicInsight.kpis.netSavingsToman >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                      <span dir="ltr">{periodicInsight.kpis.netSavingsToman < 0 ? "−" : ""}{fmt(Math.abs(periodicInsight.kpis.netSavingsToman))}</span>
                      <span className="text-[11px] font-semibold text-[var(--text-2)]">تومان</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-2)]">
                      نرخ پس‌انداز:{" "}
                      <span dir="ltr" className="inline-block tabular-nums">
                        {periodicInsight.kpis.savingsRatePct != null ? `${periodicInsight.kpis.savingsRatePct.toLocaleString("fa-IR")}٪` : "—"}
                      </span>
                    </p>
                  </div>
                  <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                    <p className="text-[11px] font-semibold text-[var(--text-2)]">تاب‌آوری نقدینگی و بدهی</p>
                    <p className="mt-1.5 flex items-baseline gap-1 text-[15px] font-black tabular-nums text-[var(--text)]">
                      <span>{periodicInsight.kpis.runwayMonths != null ? periodicInsight.kpis.runwayMonths.toLocaleString("fa-IR") : "—"}</span>
                      {periodicInsight.kpis.runwayMonths != null && (
                        <span className="text-[11px] font-semibold text-[var(--text-2)]">ماه</span>
                      )}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-2)]">پرداخت اقساط: <span className="whitespace-nowrap font-semibold text-[var(--text)]">{fmtToman(periodicInsight.kpis.debtPaidToman)}</span></p>
                  </div>
                </div>

                {/* Actionable Prescriptions */}
                {periodicInsight.prescriptions.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-extrabold text-[var(--text)]">راهکارهای عملیاتی پیشنهادی برای این بازه</p>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {periodicInsight.prescriptions.map((rx) => {
                        const badgeCls =
                          rx.severity === "critical"
                            ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
                            : rx.severity === "warning"
                              ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                              : rx.severity === "good"
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                                : "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200";
                        return (
                          <div key={rx.id} className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <span className="text-xs font-extrabold leading-snug text-[var(--text)]">{rx.title}</span>
                                <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${badgeCls}`}>{rx.metricBadge}</span>
                              </div>
                              <p className="text-xs leading-6 text-[var(--text-2)]">{rx.detail}</p>
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                className="btn btn-soft !min-h-9 !px-3.5 text-xs"
                                onClick={() => {
                                  if (rx.actionType === "ask_chat" && rx.chatPrompt) {
                                    askInChat(rx.chatPrompt);
                                  } else if (rx.actionType === "open_loop") {
                                    window.dispatchEvent(new CustomEvent("assistant:open-loop"));
                                  } else if (rx.actionType === "open_section" && rx.targetSection) {
                                    setSection(rx.targetSection);
                                  }
                                }}
                              >
                                {rx.actionLabel}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Trajectory + Liquidity/FX Engineering */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="min-w-0 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)]/70 pb-2">
                      <span className="text-xs font-extrabold text-[var(--text)]">مسیر هزینه و پیشران‌های دوره</span>
                      <span className="rounded-full border border-[var(--border)] bg-[var(--sunken)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--text-2)]">
                        {periodicInsight.trajectory.direction === "increasing"
                          ? "روند صعودی"
                          : periodicInsight.trajectory.direction === "decreasing"
                            ? "روند نزولی"
                            : periodicInsight.trajectory.direction === "stable"
                              ? "روند پایدار"
                              : "داده محدود"}
                        {periodicInsight.trajectory.halfShiftPct != null ? (
                          <span dir="ltr" className="ms-1 inline-block tabular-nums">
                            ({periodicInsight.trajectory.halfShiftPct > 0 ? "+" : ""}{periodicInsight.trajectory.halfShiftPct.toLocaleString("fa-IR")}٪)
                          </span>
                        ) : null}
                      </span>
                    </div>
                    {periodicInsight.trajectory.increasingDrivers.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-rose-700 dark:text-rose-400">بیشترین رشد هزینه</p>
                        <div className="divide-y divide-[var(--border)]/60 rounded-xl border border-[var(--border)]/70 bg-[var(--sunken)]/60 px-2.5">
                          {periodicInsight.trajectory.increasingDrivers.slice(0, 3).map((d) => (
                            <div key={d.name} className="flex items-center justify-between gap-2 py-2 text-xs">
                              <span className="min-w-0 truncate text-[var(--text)]">
                                {d.name}
                                <span className="ms-1 text-[10.5px] text-[var(--text-2)]">({d.share.toLocaleString("fa-IR")}٪)</span>
                              </span>
                              <span className="inline-flex shrink-0 items-center gap-2 tabular-nums">
                                <span className="whitespace-nowrap font-bold text-[var(--text)]">{fmtToman(d.totalToman)}</span>
                                {d.deltaPct != null && (
                                  <span dir="ltr" className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                                    +{d.deltaPct.toLocaleString("fa-IR")}٪
                                  </span>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {periodicInsight.trajectory.decreasingDrivers.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">بیشترین کاهش هزینه</p>
                        <div className="divide-y divide-[var(--border)]/60 rounded-xl border border-[var(--border)]/70 bg-[var(--sunken)]/60 px-2.5">
                          {periodicInsight.trajectory.decreasingDrivers.slice(0, 3).map((d) => (
                            <div key={d.name} className="flex items-center justify-between gap-2 py-2 text-xs">
                              <span className="min-w-0 truncate text-[var(--text)]">
                                {d.name}
                                <span className="ms-1 text-[10.5px] text-[var(--text-2)]">({d.share.toLocaleString("fa-IR")}٪)</span>
                              </span>
                              <span className="inline-flex shrink-0 items-center gap-2 tabular-nums">
                                <span className="whitespace-nowrap font-bold text-[var(--text)]">{fmtToman(d.totalToman)}</span>
                                {d.deltaPct != null && (
                                  <span dir="ltr" className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                    {d.deltaPct.toLocaleString("fa-IR")}٪
                                  </span>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                    <span className="block border-b border-[var(--border)]/70 pb-2 text-xs font-extrabold text-[var(--text)]">
                      مهندسی بانک، استیبل‌کوین و تورم سبد
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="min-w-0 rounded-xl border border-[var(--border)]/45 bg-white/60 p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
                        <span className="block text-[10.5px] text-[var(--text-2)]">خالص جریان بانکی</span>
                        <p className={`mt-1 text-[12.5px] font-extrabold tabular-nums ${periodicInsight.liquidityEngineering.bankNetFlowToman >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                          <span dir="ltr">{periodicInsight.liquidityEngineering.bankNetFlowToman < 0 ? "−" : ""}{fmt(Math.abs(periodicInsight.liquidityEngineering.bankNetFlowToman))}</span>{" "}
                          <span className="text-[10.5px] font-semibold text-[var(--text-2)]">تومان</span>
                        </p>
                      </div>
                      <div className="min-w-0 rounded-xl border border-[var(--border)]/45 bg-white/60 p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
                        <span className="block text-[10.5px] text-[var(--text-2)]">نقدشدگی استیبل‌کوین</span>
                        <p className="mt-1 text-[12.5px] font-extrabold tabular-nums text-[var(--text)]">
                          {fmt(periodicInsight.liquidityEngineering.stablecoinSoldToman)}{" "}
                          <span className="text-[10.5px] font-semibold text-[var(--text-2)]">تومان</span>
                        </p>
                      </div>
                      <div className="min-w-0 rounded-xl border border-[var(--border)]/45 bg-white/60 p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
                        <span className="block text-[10.5px] text-[var(--text-2)]">جاری / بدهی / ذخیره</span>
                        <p className="mt-1 text-[12.5px] font-extrabold tabular-nums text-[var(--text)]">
                          {periodicInsight.liquidityEngineering.operatingPct.toLocaleString("fa-IR")}٪ / {periodicInsight.liquidityEngineering.debtPct.toLocaleString("fa-IR")}٪ / {periodicInsight.liquidityEngineering.reservePct.toLocaleString("fa-IR")}٪
                        </p>
                      </div>
                      <div className="min-w-0 rounded-xl border border-[var(--border)]/45 bg-white/60 p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
                        <span className="block text-[10.5px] text-[var(--text-2)]">رشد نرخ تتر در دوره</span>
                        <p className="mt-1 text-[12.5px] font-extrabold tabular-nums text-[var(--text)]">
                          {periodicInsight.fxMacro.tetherGrowthPct != null ? `${periodicInsight.fxMacro.tetherGrowthPct.toLocaleString("fa-IR")}٪` : "—"}
                        </p>
                      </div>
                    </div>
                    {periodicInsight.fxMacro.priceInflationGroups.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">گروه‌های با فشار تورم قیمتی</p>
                        <div className="divide-y divide-[var(--border)]/60 rounded-xl border border-amber-300/60 bg-amber-50/70 px-2.5 dark:border-amber-500/30 dark:bg-amber-500/10">
                          {periodicInsight.fxMacro.priceInflationGroups.slice(0, 3).map((g) => (
                            <div key={g.name} className="flex items-center justify-between gap-2 py-2 text-xs">
                              <span className="min-w-0 truncate text-[var(--text)]">{g.name}</span>
                              <span className="shrink-0 font-bold tabular-nums text-amber-800 dark:text-amber-200">
                                {g.priceInflationPct != null ? `تورم ${g.priceInflationPct.toLocaleString("fa-IR")}٪` : fmtToman(g.totalToman)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Monthly Series Compact Breakdown */}
                {periodicInsight.monthlySeries.length > 0 && (
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
                    <p className="mb-2.5 text-xs font-extrabold text-[var(--text)]">خلاصه ماه‌به‌ماه دوره</p>
                    <div className="space-y-2">
                      {periodicInsight.monthlySeries.map((m) => (
                        <div key={m.key} className="space-y-2 rounded-xl border border-[var(--border)]/70 bg-[var(--sunken)]/60 p-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[var(--text)]">{m.label}</span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${m.netToman >= 0 ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200" : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"}`}>
                              خالص:{" "}
                              <span dir="ltr" className="inline-block">
                                {m.netToman < 0 ? "−" : ""}{fmt(Math.abs(m.netToman))}
                              </span>{" "}
                              تومان
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)]/50 pt-1.5 text-[11px] tabular-nums">
                            <div className="flex items-baseline justify-between gap-1">
                              <span className="text-[var(--text-2)]">درآمد</span>
                              <span className="font-bold text-[var(--text)]">{fmtToman(m.incomeToman)}</span>
                            </div>
                            <div className="flex items-baseline justify-between gap-1">
                              <span className="text-[var(--text-2)]">هزینه</span>
                              <span className="font-bold text-[var(--text)]">{fmtToman(m.expenseToman)}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 5: Financial Decision Intelligence (Due Reviews + Full CRUD) */}
      {section === "decisions" && (
        <div className="space-y-4">
          {dueReviews.length > 0 && (
            <div className="tw-card" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="due_reviews" size={38} />
                <span>تصمیم‌های در انتظار بازبینی ({dueReviews.length.toLocaleString("fa-IR")})</span>
              </h3>
              <div className="space-y-2.5">
                {dueReviews.map((dr) => (
                  <div key={dr.decision.id} className="tw-due-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-xs text-[var(--text)]">{dr.decision.title}</strong>
                      <span className="tw-code-pill num" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
                        تغییر نقدینگی: {fmtToman(dr.cashDeltaToman)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-2)]">{dr.readinessNote}</p>
                    <div className="tw-action-group">
                      <button
                        type="button"
                        className="btn btn-primary !min-h-8 text-xs"
                        onClick={() => handleSaveOutcome(dr.decision.id, "yes", dr.decision.expectedOutcome)}
                        disabled={pending}
                      >
                        تأیید تحقق نتیجه
                      </button>
                      <button
                        type="button"
                        className="tw-action-btn"
                        onClick={() => {
                          setOutcomeEditId(dr.decision.id);
                          setOutcomeText("");
                        }}
                      >
                        ثبت نتیجه متفاوت
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {props.learnedPreferences.length > 0 && (
            <div className="tw-card" style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}>
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="preferences" size={38} />
                <span>الگوهای رفتاری و ترجیحات استخراج‌شده</span>
              </h3>
              <ul className="list-disc list-inside text-xs space-y-1 text-[var(--text-2)]">
                {props.learnedPreferences.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}

          <form onSubmit={handleSaveOrUpdateDecision} className="tw-card" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <WealthHubLogo glyph="decisions" size={38} />
                <span>{editingDecisionId ? "ویرایش تصمیم مالی" : "ثبت تصمیم مالی جدید برای پیگیری و بازبینی"}</span>
              </h3>
              {editingDecisionId && (
                <button type="button" className="tw-action-btn" onClick={resetDecisionForm}>
                  انصراف از ویرایش
                </button>
              )}
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="tw-field-tile sm:col-span-2" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
                <span className="tw-field-label">عنوان تصمیم</span>
                <input className="pa-field-input" placeholder="مثلاً نگهداری اتریوم یا تعویق خرید" value={decTitle} onChange={(e) => setDecTitle(e.target.value)} />
              </label>
              <div className="tw-dec-cat-wrap sm:col-span-2">
                <span className="tw-field-label" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>دسته‌بندی تصمیم</span>
                <div className="tw-dec-cat-grid" role="radiogroup" aria-label="دسته‌بندی تصمیم">
                  {DECISION_CATEGORY_META.map((cat) => {
                    const active = decCategory === cat.value;
                    return (
                      <button
                        key={cat.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`tw-dec-cat-tile ${active ? "is-on" : ""}`}
                        style={{ "--tw-c": cat.color } as CSSProperties}
                        onClick={() => setDecCategory(cat.value)}
                      >
                        <WealthHubLogo glyph={cat.glyph} size={32} />
                        <span className="tw-dec-cat-name">{cat.label}</span>
                        {active && <span className="tw-dec-cat-dot" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                <span className="tw-field-label">گزینه انتخاب‌شده</span>
                <input className="pa-field-input" placeholder="مثلاً پرداخت ترکیبی بدون فروش استیبل‌کوین" value={decChosen} onChange={(e) => setDecChosen(e.target.value)} />
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                <span className="tw-field-label">مبلغ مرتبط (تومان - اختیاری)</span>
                <PersianNumInput
                  min={0}
                  grouping
                  allowEmpty
                  placeholder="۰"
                  value={decAmount === "" ? "" : Number(decAmount) || 0}
                  onChangeValue={(v) => setDecAmount(String(v))}
                  onClear={() => setDecAmount("")}
                />
                {amountToWords(decAmount, "toman") && (
                  <span className="tw-field-words">{amountToWords(decAmount, "toman")}</span>
                )}
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}>
                <span className="tw-field-label">دلیل تصمیم</span>
                <input className="pa-field-input" placeholder="حفظ ذخیره اضطراری" value={decReason} onChange={(e) => setDecReason(e.target.value)} />
              </label>
              <label className="tw-field-tile" style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}>
                <span className="tw-field-label">نتیجه مورد انتظار</span>
                <input className="pa-field-input" placeholder="حفظ پوشش ۶ ماهه هزینه" value={decExpected} onChange={(e) => setDecExpected(e.target.value)} />
              </label>
            </div>
            <div className="flex justify-end pt-1">
              <button type="submit" disabled={pending} className="btn btn-primary tw-btn-vibrant w-full sm:w-auto sm:px-7">
                {pending ? "در حال ذخیره…" : editingDecisionId ? "ذخیره تغییرات تصمیم" : "ثبت در حافظه تصمیم‌گیری"}
              </button>
            </div>
          </form>

          <div className="tw-card" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
            <h3 className="tw-card-title">
              <WealthHubLogo glyph="history" size={38} />
              <span>تاریخچه تصمیم‌های مالی ({decisions.length.toLocaleString("fa-IR")})</span>
            </h3>
            {decisions.length === 0 ? (
              <p className="text-xs text-[var(--text-3)]">هنوز تصمیمی ثبت نشده است.</p>
            ) : (
              <ul className="ai-list">
                {decisions.map((d) => (
                  <li key={d.id} className="ai-finding flex-col items-stretch">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="ai-finding-title">{d.title}</p>
                        <span className="tw-code-pill" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                          {CATEGORY_LABELS[d.category] ?? d.category}
                        </span>
                        <span className="ai-chip">{STATUS_LABELS[d.status] ?? d.status}</span>
                      </div>
                      <div className="tw-action-group">
                        <button type="button" className="tw-action-btn" onClick={() => startEditDecision(d)}>
                          <Icon name="edit" size={12} /> ویرایش
                        </button>
                        <button type="button" className="tw-action-btn is-danger" onClick={() => handleDeleteDecision(d.id)} disabled={pending}>
                          <Icon name="trash" size={12} /> حذف
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--text-2)]">
                      انتخاب: {d.chosenOption} · انتظار: {d.expectedOutcome}
                      {d.amountToman ? ` · مبلغ: ${fmtToman(d.amountToman)}` : ""}
                    </p>
                    {d.actualOutcome ? (
                      <p className="text-xs text-[var(--positive)]">نتیجه واقعی: {d.actualOutcome}</p>
                    ) : outcomeEditId === d.id ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          className="pa-field-input flex-1 min-w-[200px] border border-[var(--border)] rounded-lg px-2"
                          placeholder="نتیجه واقعی چه شد؟"
                          value={outcomeText}
                          onChange={(e) => setOutcomeText(e.target.value)}
                        />
                        <button type="button" className="btn btn-primary !min-h-8 text-xs" onClick={() => handleSaveOutcome(d.id, "yes")} disabled={pending}>
                          ثبت نتیجه
                        </button>
                        <button type="button" className="tw-action-btn" onClick={() => setOutcomeEditId(null)}>
                          لغو
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="text-xs underline self-start text-[var(--text-3)]"
                        onClick={() => {
                          setOutcomeEditId(d.id);
                          setOutcomeText("");
                        }}
                      >
                        ثبت نتیجه واقعی و بازبینی
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
