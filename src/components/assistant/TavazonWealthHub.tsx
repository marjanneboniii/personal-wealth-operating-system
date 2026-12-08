"use client";

import { useState, useTransition, type CSSProperties } from "react";
import AssetLogo from "@/components/ui/AssetLogo";
import Icon, { type IconName } from "@/components/ui/Icon";
import {
  compareScenariosAction,
  createFinancialDecisionAction,
  deleteScenarioAction,
  getMonthlyWealthReviewAction,
  saveScenarioAction,
  updateDecisionOutcomeAction,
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

type HubSection = "strategy" | "debt_financing" | "scenarios" | "goals_review" | "decisions";

const fmt = (n: number) => `${Math.round(n).toLocaleString("fa-IR")}`;
const fmtToman = (n: number) => `${Math.round(n).toLocaleString("fa-IR")} تومان`;

function askInChat(question: string) {
  window.dispatchEvent(new CustomEvent("assistant:ask", { detail: question }));
}

function toPersianDigits(input: string): string {
  return input.replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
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
      <span className="tw-kashi-badge" style={{ "--tw-c": "#0284c7" } as CSSProperties} aria-hidden="true">
        <Icon name="car" size={17} />
      </span>
    );
  }

  if (isProperty) {
    const codeTone = sym.includes("2") || sym.includes("۲") ? "#7c3aed" : "#2563eb";
    return (
      <span className="tw-kashi-badge" style={{ "--tw-c": codeTone } as CSSProperties} aria-hidden="true">
        <Icon name="home" size={17} />
      </span>
    );
  }

  return (
    <AssetLogo
      symbol={holding.symbol}
      name={holding.name}
      assetClassName={holding.marketLabel}
      size={34}
    />
  );
}

function HoldingSymbolPill({ holding }: { holding: PortfolioHoldingAnalysis }) {
  const sym = holding.symbol.trim();
  const isNumericCode = /^[0-9۰-۹]{2,4}$/.test(sym);
  const isPhysical = holding.market === "physical" || isNumericCode;

  if (isPhysical) {
    const tone = sym.includes("2") || sym.includes("۲") ? "#7c3aed" : "#2563eb";
    return (
      <span className="tw-code-pill num" style={{ "--tw-c": tone } as CSSProperties}>
        {isNumericCode ? `کد ${toPersianDigits(sym)}` : holding.marketLabel}
      </span>
    );
  }

  return (
    <span className="tw-code-pill" style={{ "--tw-c": "#0284c7" } as CSSProperties} dir="ltr">
      {sym}
    </span>
  );
}

const DEBT_STRATEGY_META: Record<
  DebtStrategyComparison["strategy"],
  { label: string; icon: IconName; color: string }
> = {
  avalanche: {
    label: "روش بهمن (بالاترین نرخ بهره اول)",
    icon: "trend-up",
    color: "#e11d48",
  },
  snowball: {
    label: "روش گلوله برفی (کوچک‌ترین بدهی اول)",
    icon: "sparkle",
    color: "#0284c7",
  },
  current_schedule: {
    label: "برنامه زمان‌بندی فعلی اقساط",
    icon: "calendar",
    color: "#4f46e5",
  },
  partial_payoff: {
    label: "تسویه جزئی هدفمند",
    icon: "check-circle",
    color: "#059669",
  },
  hold_usd_pay_installments: {
    label: "حفظ دارایی ارزی و پرداخت قسطی",
    icon: "shield",
    color: "#d97706",
  },
};

function financingMethodStyle(method: string): { icon: IconName; color: string } {
  const m = method.toLowerCase();
  if (m.includes("cash") || m.includes("نقد")) return { icon: "wallet", color: "#059669" };
  if (m.includes("usdt") || m.includes("crypto") || m.includes("تتر")) return { icon: "coins", color: "#0284c7" };
  if (m.includes("bnpl") || m.includes("اعتبار")) return { icon: "card", color: "#7c3aed" };
  if (m.includes("loan") || m.includes("وام")) return { icon: "shield", color: "#4f46e5" };
  if (m.includes("cheque") || m.includes("چک")) return { icon: "calendar", color: "#d97706" };
  return { icon: "swap", color: "#db2777" };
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

export default function TavazonWealthHub(props: {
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
}) {
  const [section, setSection] = useState<HubSection>("strategy");
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);

  // Scenario Studio state
  const [scenarioComparison, setScenarioComparison] = useState(props.initialScenariosComparison);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioRow[]>(props.savedScenarios);
  const [scenTitle, setScenTitle] = useState("سناریوی شخصی من");
  const [scenHorizon, setScenHorizon] = useState(6);
  const [scenUnemp, setScenUnemp] = useState(0);
  const [scenFxPct, setScenFxPct] = useState(10);
  const [scenCryptoPct, setScenCryptoPct] = useState(0);
  const [scenPurchase, setScenPurchase] = useState(0);
  const [scenLoan, setScenLoan] = useState(0);
  const [scenDebtPayoff, setScenDebtPayoff] = useState(0);

  // Monthly Review state
  const [monthlyReview, setMonthlyReview] = useState<MonthlyWealthReviewReport>(props.monthlyReview);

  // Financial Decisions state
  const [decisions, setDecisions] = useState<FinancialDecisionRecord[]>(props.decisions);
  const [decTitle, setDecTitle] = useState("");
  const [decCategory, setDecCategory] = useState<DecisionCategory>("purchase");
  const [decChosen, setDecChosen] = useState("");
  const [decReason, setDecReason] = useState("");
  const [decExpected, setDecExpected] = useState("");
  const [decAmount, setDecAmount] = useState("");
  const [outcomeEditId, setOutcomeEditId] = useState<string | null>(null);
  const [outcomeText, setOutcomeText] = useState("");

  const maxScenNw = Math.max(
    1,
    ...scenarioComparison.scenarios.map((s) => Math.max(0, s.projected.netWorthToman)),
  );

  function handleSaveAndCompareScenario(e: React.FormEvent) {
    e.preventDefault();
    const input: ScenarioInput = {
      title: scenTitle.trim() || "سناریوی سفارشی",
      horizonMonths: scenHorizon,
      unemploymentMonths: scenUnemp,
      usdRateShiftPct: scenFxPct,
      cryptoShiftPct: scenCryptoPct,
      oneTimePurchaseToman: scenPurchase,
      newLoanPrincipalToman: scenLoan,
      debtPayoffToman: scenDebtPayoff,
    };
    startTransition(async () => {
      const savedRes = await saveScenarioAction(input);
      if (savedRes.ok) {
        setSavedScenarios((prev) => [savedRes.data, ...prev]);
        setNotice(savedRes.message ?? "سناریو ذخیره شد.");
      } else {
        setNotice(savedRes.message);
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

  function handleDeleteScenario(id: string) {
    startTransition(async () => {
      const res = await deleteScenarioAction(id);
      if (res.ok) {
        setSavedScenarios((prev) => prev.filter((x) => x.id !== id));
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

  function handleCreateDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!decTitle.trim() || !decChosen.trim() || !decExpected.trim()) return;
    startTransition(async () => {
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
        setDecTitle("");
        setDecChosen("");
        setDecReason("");
        setDecExpected("");
        setDecAmount("");
        setNotice(res.message ?? "تصمیم ثبت شد.");
      } else {
        setNotice(res.message);
      }
    });
  }

  function handleSaveOutcome(id: string) {
    if (!outcomeText.trim()) return;
    startTransition(async () => {
      const res = await updateDecisionOutcomeAction(id, {
        status: "reviewed",
        actualOutcome: outcomeText.trim(),
        wasAsExpected: "yes",
      });
      if (res.ok) {
        setDecisions((prev) => prev.map((d) => (d.id === id ? res.data : d)));
        setOutcomeEditId(null);
        setOutcomeText("");
        setNotice(res.message ?? "نتیجه ثبت شد.");
      }
    });
  }

  const subtabs: Array<{
    id: HubSection;
    label: string;
    icon: IconName;
    color: string;
    badge?: string;
  }> = [
    {
      id: "strategy",
      label: "استراتژی و پرتفوی دوارزی",
      icon: "pie",
      color: "var(--tw-cyan)",
      badge: props.proactiveDigest.counts.critical > 0 ? `${props.proactiveDigest.counts.critical} فوری` : undefined,
    },
    {
      id: "debt_financing",
      label: "بدهی و تأمین مالی",
      icon: "shield",
      color: "var(--tw-rose)",
    },
    {
      id: "scenarios",
      label: "استودیوی سناریو",
      icon: "cashflow",
      color: "var(--tw-indigo)",
      badge: `${savedScenarios.length.toLocaleString("fa-IR")}`,
    },
    {
      id: "goals_review",
      label: "اهداف و گزارش ماهانه",
      icon: "budgets",
      color: "var(--tw-emerald)",
    },
    {
      id: "decisions",
      label: "هوش تصمیم‌گیری",
      icon: "sparkle",
      color: "var(--tw-amber)",
      badge: props.dueReviews.length > 0 ? `${props.dueReviews.length} بازبینی` : undefined,
    },
  ];

  return (
    <div className="tw-hub">
      {/* Hero Command Stage */}
      <section className="tw-hero">
        <div className="tw-hero-top">
          <div className="tw-hero-copy">
            <div className="tw-hero-badges">
              <span className="tw-hero-pill is-sky">
                <Icon name="sparkle" size={12} /> مرکز فرماندهی ثروت
              </span>
              <span className="tw-hero-pill">تحلیل زنده پرتفوی، بدهی و اهداف</span>
            </div>
            <h2 className="tw-hero-title">میز کار جامع مدیریت، بهینه‌سازی و شبیه‌سازی ثروت</h2>
            <p className="tw-hero-sub">
              تصویر یکپارچه از ترکیب دارایی‌ها، بازدهی دلاری و تومانی، راهبرد تسویه بدهی‌ها و شبیه‌سازی آینده مالی شما.
            </p>
          </div>
          <div className="tw-runway-card">
            <span className="tw-runway-label">پوشش نقدینگی</span>
            <span className="tw-runway-val num">
              {props.strategy.runwayMonths != null ? `${props.strategy.runwayMonths.toLocaleString("fa-IR")} ماه` : "نامحدود"}
            </span>
            <span className="tw-runway-note">
              وابستگی ارزی: {props.strategy.usdDependencyPct.toLocaleString("fa-IR")}٪
            </span>
          </div>
        </div>

        {/* 4-Column Live Liquidity Strip inside Hero */}
        <div className="tw-hero-kpis">
          <div className="tw-hkpi" style={{ "--tw-hkpi-c": "#38bdf8" } as CSSProperties}>
            <span className="tw-hkpi-label">نقدینگی بانکی</span>
            <strong className="tw-hkpi-val num">{fmtToman(props.strategy.liquidityTiers.liquidBankToman)}</strong>
          </div>
          <div className="tw-hkpi" style={{ "--tw-hkpi-c": "#34d399" } as CSSProperties}>
            <span className="tw-hkpi-label">استیبل‌کوین و صرافی</span>
            <strong className="tw-hkpi-val num">{fmtToman(props.strategy.liquidityTiers.convertibleToman)}</strong>
          </div>
          <div className="tw-hkpi" style={{ "--tw-hkpi-c": "#818cf8" } as CSSProperties}>
            <span className="tw-hkpi-label">سرمایه‌گذاری مالی</span>
            <strong className="tw-hkpi-val num">{fmtToman(props.strategy.liquidityTiers.investedFinancialToman)}</strong>
          </div>
          <div className="tw-hkpi" style={{ "--tw-hkpi-c": "#fbbf24" } as CSSProperties}>
            <span className="tw-hkpi-label">دارایی فیزیکی (کم‌نقدشونده)</span>
            <strong className="tw-hkpi-val num">{fmtToman(props.strategy.liquidityTiers.illiquidPhysicalToman)}</strong>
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

      {/* Hub Sub-tabs (scrollable on PWA/mobile) */}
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
            <Icon name={t.icon} size={14} />
            <span>{t.label}</span>
            {t.badge && <span className="tw-badge num">{t.badge}</span>}
          </button>
        ))}
      </div>

      {/* SECTION 1: Wealth Strategy + Proactive Alerts + Dual-Currency Portfolio */}
      {section === "strategy" && (
        <div className="space-y-4">
          <div className="tw-bento">
            {/* Left: Strategic Allocation */}
            <div className="tw-card" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
              <div className="tw-card-head">
                <h3 className="tw-card-title">
                  <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                    <Icon name="overview" size={16} />
                  </span>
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
                {props.strategy.allocations.map((a) => (
                  <div key={a.key} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="font-bold text-[var(--text)]">{a.label}</span>
                      <span className="num text-[var(--text-3)]">
                        فعلی {a.currentPct.toLocaleString("fa-IR")}٪ · هدف {a.targetPct.toLocaleString("fa-IR")}٪ ({fmtToman(a.currentToman)})
                      </span>
                    </div>
                    <div className="ai-bar">
                      <b
                        className={a.action === "reduce" ? "is-warn" : a.action === "increase" ? "is-mint" : "is-pos"}
                        style={{ width: `${Math.min(100, a.currentPct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-[var(--text-2)] bg-[var(--sunken)] p-3 rounded-xl border border-[var(--border)] leading-relaxed">
                <strong>روش بازتوازن:</strong> {props.strategy.rebalanceSummary.methodComparison}
              </p>
            </div>

            {/* Right: Proactive Alerts Digest */}
            <div className="tw-card" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
              <div className="tw-card-head">
                <h3 className="tw-card-title">
                  <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
                    <Icon name="alert" size={16} />
                  </span>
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
                        <span className="tw-kashi-badge" style={{ "--tw-c": tone } as CSSProperties}>
                          <Icon name="alert" size={15} />
                        </span>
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

          {/* Dual-Currency Portfolio Intelligence */}
          {props.portfolio && (
            <div className="tw-card" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
              <div className="tw-card-head">
                <h3 className="tw-card-title">
                  <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
                    <Icon name="trend-up" size={16} />
                  </span>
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

              {/* Web Table */}
              <div className="tw-desktop-only md-table-wrap">
                <table className="md-table">
                  <thead>
                    <tr>
                      <th>دارایی</th>
                      <th>بازار</th>
                      <th>سهم</th>
                      <th>بازدهی دلاری</th>
                      <th>بازدهی تومانی</th>
                      <th>اثر قیمت دارایی</th>
                      <th>اثر نرخ ارز</th>
                    </tr>
                  </thead>
                  <tbody>
                    {props.portfolio.holdings.slice(0, 12).map((h) => (
                      <tr key={`${h.symbol}-${h.name}`}>
                        <td>
                          <div className="tw-sym-cell">
                            <HoldingEmblem holding={h} />
                            <div className="tw-sym-copy">
                              <span className="tw-sym-name">{h.name}</span>
                              <div className="tw-sym-tag">
                                <HoldingSymbolPill holding={h} />
                              </div>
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
                {props.portfolio.holdings.slice(0, 12).map((h) => (
                  <div
                    key={`mob-${h.symbol}-${h.name}`}
                    className="tw-mob-card"
                    style={{ "--tw-c": h.market === "physical" ? "var(--tw-indigo)" : "var(--tw-cyan)" } as CSSProperties}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="tw-sym-cell">
                        <HoldingEmblem holding={h} />
                        <div className="tw-sym-copy">
                          <span className="tw-sym-name">{h.name}</span>
                          <div className="tw-sym-tag">
                            <HoldingSymbolPill holding={h} />
                            <span>· {h.marketLabel}</span>
                          </div>
                        </div>
                      </div>
                      <span className="tw-code-pill num" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                        {h.sharePct.toLocaleString("fa-IR")}٪ سهم
                      </span>
                    </div>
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

      {/* SECTION 2: Debt Optimization + Smart Financing */}
      {section === "debt_financing" && (
        <div className="space-y-4">
          <div className="tw-card" style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-rose)" } as CSSProperties}>
                  <Icon name="shield" size={16} />
                </span>
                <span>مقایسه ۵ استراتژی بهینه‌سازی بدهی</span>
              </h3>
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                onClick={() => askInChat("بهترین استراتژی برای تسویه یا مدیریت بدهی‌ها و اقساط من چیست؟")}
              >
                <Icon name="sparkle" size={13} /> مشاوره بدهی در گفتگو
              </button>
            </div>
            <p className="text-xs text-[var(--text-2)] leading-relaxed">{props.debtReport.recommendationReason}</p>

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
                  {props.debtReport.strategies.map((st) => {
                    const meta = DEBT_STRATEGY_META[st.strategy];
                    const isRec = st.strategy === props.debtReport.recommendedStrategy;
                    return (
                      <tr key={st.strategy} className={isRec ? "tw-rec-row" : undefined}>
                        <td>
                          <div className="tw-sym-cell">
                            <span className="tw-kashi-badge" style={{ "--tw-c": meta.color } as CSSProperties} aria-hidden="true">
                              <Icon name={meta.icon} size={16} />
                            </span>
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
              {props.debtReport.strategies.map((st) => {
                const meta = DEBT_STRATEGY_META[st.strategy];
                const isRec = st.strategy === props.debtReport.recommendedStrategy;
                return (
                  <div
                    key={`mob-${st.strategy}`}
                    className={`tw-mob-card ${isRec ? "is-rec" : ""}`}
                    style={{ "--tw-c": meta.color } as CSSProperties}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="tw-sym-cell">
                        <span className="tw-kashi-badge" style={{ "--tw-c": meta.color } as CSSProperties} aria-hidden="true">
                          <Icon name={meta.icon} size={16} />
                        </span>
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
          </div>

          <div className="tw-card" style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}>
                  <Icon name="swap" size={16} />
                </span>
                <span>مقایسه ۶ روش تأمین مالی (نمونه {fmtToman(props.defaultFinancing.amountToman)})</span>
              </h3>
            </div>
            <p className="text-xs text-[var(--text-2)] leading-relaxed">{props.defaultFinancing.recommendationSummary}</p>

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
                  {props.defaultFinancing.options.map((opt) => {
                    const style = financingMethodStyle(opt.method);
                    const isRec = opt.method === props.defaultFinancing.recommendedMethod;
                    return (
                      <tr key={opt.method} className={isRec ? "tw-rec-row" : undefined}>
                        <td>
                          <div className="tw-sym-cell">
                            <span className="tw-kashi-badge" style={{ "--tw-c": style.color } as CSSProperties} aria-hidden="true">
                              <Icon name={style.icon} size={16} />
                            </span>
                            <div className="tw-sym-copy">
                              <span className="tw-sym-name">{opt.title}</span>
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
              {props.defaultFinancing.options.map((opt) => {
                const style = financingMethodStyle(opt.method);
                const isRec = opt.method === props.defaultFinancing.recommendedMethod;
                return (
                  <div
                    key={`mob-${opt.method}`}
                    className={`tw-mob-card ${isRec ? "is-rec" : ""}`}
                    style={{ "--tw-c": style.color } as CSSProperties}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="tw-sym-cell">
                        <span className="tw-kashi-badge" style={{ "--tw-c": style.color } as CSSProperties} aria-hidden="true">
                          <Icon name={style.icon} size={16} />
                        </span>
                        <span className="tw-sym-name">{opt.title}</span>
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
                      <div className="tw-mob-kv">
                        <span>پرداخت اولیه</span>
                        <strong className="num">{fmtToman(opt.upfrontToman)}</strong>
                      </div>
                      <div className="tw-mob-kv">
                        <span>قسط/چک ماهانه</span>
                        <strong className="num">{opt.installmentAmountToman > 0 ? fmtToman(opt.installmentAmountToman) : "—"}</strong>
                      </div>
                      <div className="tw-mob-kv">
                        <span>کارمزد/سود</span>
                        <strong className="num">{fmtToman(opt.extraFeeOrInterestToman)}</strong>
                      </div>
                      <div className="tw-mob-kv">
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

      {/* SECTION 3: Financial Scenario Studio */}
      {section === "scenarios" && (
        <div className="space-y-4">
          <div className="tw-card" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
            <div className="tw-card-head">
              <h3 className="tw-card-title">
                <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-indigo)" } as CSSProperties}>
                  <Icon name="cashflow" size={16} />
                </span>
                <span>مقایسه چند سناریوی مالی در کنار هم</span>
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

            <div className="grid gap-3 md:grid-cols-3">
              {scenarioComparison.scenarios.map((sc) => {
                const scTone =
                  sc.riskLevel === "high"
                    ? "var(--tw-rose)"
                    : sc.riskLevel === "medium"
                      ? "var(--tw-amber)"
                      : "var(--tw-emerald)";
                return (
                  <div key={sc.title} className="tw-scen-card" style={{ "--tw-c": scTone } as CSSProperties}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-[var(--text)]">{sc.title}</p>
                      <span className="tw-code-pill" style={{ "--tw-c": scTone } as CSSProperties}>
                        {sc.riskLevel === "high" ? "ریسک بالا" : sc.riskLevel === "medium" ? "ریسک متوسط" : "پایدار"}
                      </span>
                    </div>
                    <div className="text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-[var(--text-3)]">ارزش خالص پایانی:</span>
                        <strong className="num">{fmtToman(sc.projected.netWorthToman)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-3)]">نقدینگی پایانی:</span>
                        <strong className="num">{fmtToman(sc.projected.liquidityToman)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-3)]">پوشش هزینه:</span>
                        <strong className="num">{sc.projected.runwayMonths.toLocaleString("fa-IR")} ماه</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-3)]">کسری احتمالی:</span>
                        <strong className="num text-[var(--negative)]">{fmtToman(sc.projected.deficitToman)}</strong>
                      </div>
                    </div>
                    <div className="ai-bar">
                      <b
                        className={sc.riskLevel === "high" ? "is-neg" : sc.riskLevel === "medium" ? "is-warn" : "is-pos"}
                        style={{ width: `${Math.min(100, Math.max(8, (sc.projected.netWorthToman / maxScenNw) * 100))}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--text-3)] leading-relaxed">{sc.projected.goalImpactNote}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSaveAndCompareScenario} className="tw-card" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
            <h3 className="tw-card-title">
              <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                <Icon name="plus" size={16} />
              </span>
              <span>ساخت و ذخیره سناریوی جدید</span>
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="pa-field-tile">
                <span className="pa-field-label">عنوان سناریو</span>
                <input className="pa-field-input" value={scenTitle} onChange={(e) => setScenTitle(e.target.value)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">افق زمانی (ماه)</span>
                <input type="number" min={1} max={36} className="pa-field-input num" value={scenHorizon} onChange={(e) => setScenHorizon(Number(e.target.value) || 6)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">ماه‌های بیکاری</span>
                <input type="number" min={0} max={24} className="pa-field-input num" value={scenUnemp} onChange={(e) => setScenUnemp(Number(e.target.value) || 0)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">تغییر نرخ دلار (٪)</span>
                <input type="number" className="pa-field-input num" value={scenFxPct} onChange={(e) => setScenFxPct(Number(e.target.value) || 0)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">تغییر بازار رمزارز (٪)</span>
                <input type="number" className="pa-field-input num" value={scenCryptoPct} onChange={(e) => setScenCryptoPct(Number(e.target.value) || 0)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">خرید یک‌باره (تومان)</span>
                <input type="number" min={0} className="pa-field-input num" value={scenPurchase} onChange={(e) => setScenPurchase(Number(e.target.value) || 0)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">وام جدید (تومان)</span>
                <input type="number" min={0} className="pa-field-input num" value={scenLoan} onChange={(e) => setScenLoan(Number(e.target.value) || 0)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">تسویه بدهی (تومان)</span>
                <input type="number" min={0} className="pa-field-input num" value={scenDebtPayoff} onChange={(e) => setScenDebtPayoff(Number(e.target.value) || 0)} />
              </label>
            </div>
            <button type="submit" disabled={pending} className="btn btn-primary w-full sm:w-auto">
              {pending ? "در حال شبیه‌سازی…" : "اجرا، مقایسه و ذخیره سناریو"}
            </button>
          </form>

          {savedScenarios.length > 0 && (
            <div className="tw-card" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
              <h3 className="tw-card-title">
                <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                  <Icon name="layers" size={16} />
                </span>
                <span>سناریوهای ذخیره‌شده</span>
              </h3>
              <ul className="ai-list">
                {savedScenarios.map((sv) => (
                  <li key={sv.id} className="ai-finding">
                    <div className="min-w-0 flex-1">
                      <p className="ai-finding-title">{sv.title}</p>
                      <p className="ai-finding-text">
                        ارزش خالص پایانی: {fmtToman(sv.result.projected?.netWorthToman ?? 0)} · پوشش هزینه: {(sv.result.projected?.runwayMonths ?? 0).toLocaleString("fa-IR")} ماه
                      </p>
                    </div>
                    <button type="button" className="ai-ask" onClick={() => handleDeleteScenario(sv.id)}>
                      حذف
                    </button>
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
                <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-emerald)" } as CSSProperties}>
                  <Icon name="budgets" size={16} />
                </span>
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
            {props.goalFunding.items.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2">
                {props.goalFunding.items.map((g) => (
                  <div key={g.id} className="p-3.5 rounded-2xl bg-[var(--sunken)] border border-[var(--border)] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <strong className="text-[var(--text)]">{g.name}</strong>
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
                <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                  <Icon name="calendar" size={16} />
                </span>
                <span>گزارش جامع ماهانه ثروت ({monthlyReview.monthLabel})</span>
              </h3>
              <select
                className="cl-pill-btn"
                value={monthlyReview.monthStart}
                onChange={(e) => handleMonthChange(e.target.value)}
                disabled={pending}
              >
                {monthlyReview.availableMonths.map((m) => (
                  <option key={m.start} value={m.start}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="pa-tile pa-tile-bank">
                <span className="text-xs font-bold">۱. ثروت و جریان نقدی</span>
                <span className="text-xs num">ارزش خالص: {fmtToman(monthlyReview.wealthSection.currentNetWorthToman)}</span>
                <span className="text-[11px] text-[var(--text-3)]">{monthlyReview.wealthSection.attributionNote}</span>
              </div>
              <div className="pa-tile pa-tile-flow">
                <span className="text-xs font-bold">۲. درآمد، هزینه و پس‌انداز</span>
                <span className="text-xs num">درآمد: {fmtToman(monthlyReview.incomeExpenseSection.incomeToman)}</span>
                <span className="text-xs num">هزینه: {fmtToman(monthlyReview.incomeExpenseSection.expenseToman)}</span>
                <span className="text-[11px] text-[var(--text-3)]">
                  نرخ پس‌انداز: {monthlyReview.incomeExpenseSection.savingsRatePct != null ? `${monthlyReview.incomeExpenseSection.savingsRatePct.toLocaleString("fa-IR")}٪` : "—"}
                </span>
              </div>
              <div className="pa-tile pa-tile-cash">
                <span className="text-xs font-bold">۳. بودجه‌ها و تعهدات</span>
                <span className="text-xs num">میانگین مصرف بودجه: {monthlyReview.budgetSection.avgUsagePct.toLocaleString("fa-IR")}٪</span>
                <span className="text-xs num">تعهد ماه بعد: {fmtToman(monthlyReview.nextMonthForecastSection.expectedOutflowToman)}</span>
                <span className="text-[11px] text-[var(--text-3)]">
                  {monthlyReview.nextMonthForecastSection.shortfallRisk
                    ? `هشدار کسری: ${fmtToman(monthlyReview.nextMonthForecastSection.deficitToman)}`
                    : "نقدینگی ماه بعد پوشش دارد"}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border)] space-y-1.5">
              <p className="text-xs font-extrabold text-[var(--text)]">۳ اقدام اولویت‌دار ماه:</p>
              <ol className="list-decimal list-inside text-xs space-y-1 text-[var(--text-2)]">
                {monthlyReview.topThreeActions.map((act, idx) => (
                  <li key={idx}>{act}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: Financial Decision Intelligence */}
      {section === "decisions" && (
        <div className="space-y-4">
          {props.learnedPreferences.length > 0 && (
            <div className="tw-card" style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}>
              <h3 className="tw-card-title">
                <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-violet)" } as CSSProperties}>
                  <Icon name="info" size={16} />
                </span>
                <span>الگوهای رفتاری و ترجیحات استخراج‌شده</span>
              </h3>
              <ul className="list-disc list-inside text-xs space-y-1 text-[var(--text-2)]">
                {props.learnedPreferences.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}

          <form onSubmit={handleCreateDecision} className="tw-card" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
            <h3 className="tw-card-title">
              <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-amber)" } as CSSProperties}>
                <Icon name="sparkle" size={16} />
              </span>
              <span>ثبت تصمیم مالی جدید برای پیگیری و بازبینی</span>
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="pa-field-tile">
                <span className="pa-field-label">عنوان تصمیم</span>
                <input className="pa-field-input" placeholder="مثلاً نگهداری اتریوم یا تعویق خرید" value={decTitle} onChange={(e) => setDecTitle(e.target.value)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">دسته</span>
                <select className="pa-field-input" value={decCategory} onChange={(e) => setDecCategory(e.target.value as DecisionCategory)}>
                  <option value="purchase">خرید</option>
                  <option value="sell_hold">فروش یا نگهداری</option>
                  <option value="debt_payoff">تسویه بدهی</option>
                  <option value="allocation">تخصیص سرمایه</option>
                  <option value="goal_funding">تأمین هدف</option>
                </select>
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">مبلغ مرتبط (تومان - اختیاری)</span>
                <input type="number" className="pa-field-input num" value={decAmount} onChange={(e) => setDecAmount(e.target.value)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">گزینه انتخاب‌شده</span>
                <input className="pa-field-input" placeholder="مثلاً پرداخت ترکیبی بدون فروش تتر" value={decChosen} onChange={(e) => setDecChosen(e.target.value)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">دلیل تصمیم</span>
                <input className="pa-field-input" placeholder="حفظ ذخیره اضطراری" value={decReason} onChange={(e) => setDecReason(e.target.value)} />
              </label>
              <label className="pa-field-tile">
                <span className="pa-field-label">نتیجه مورد انتظار</span>
                <input className="pa-field-input" placeholder="حفظ پوشش ۶ ماهه هزینه" value={decExpected} onChange={(e) => setDecExpected(e.target.value)} />
              </label>
            </div>
            <button type="submit" disabled={pending} className="btn btn-primary w-full sm:w-auto">
              {pending ? "در حال ثبت…" : "ثبت در حافظه تصمیم‌گیری"}
            </button>
          </form>

          <div className="tw-card" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
            <h3 className="tw-card-title">
              <span className="tw-card-ico" style={{ "--tw-c": "var(--tw-cyan)" } as CSSProperties}>
                <Icon name="clock" size={16} />
              </span>
              <span>تاریخچه تصمیم‌های مالی ({decisions.length.toLocaleString("fa-IR")})</span>
            </h3>
            {decisions.length === 0 ? (
              <p className="text-xs text-[var(--text-3)]">هنوز تصمیمی ثبت نشده است.</p>
            ) : (
              <ul className="ai-list">
                {decisions.map((d) => (
                  <li key={d.id} className="ai-finding flex-col items-stretch">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="ai-finding-title">{d.title}</p>
                      <span className="ai-chip">{d.status}</span>
                    </div>
                    <p className="text-xs text-[var(--text-2)]">
                      انتخاب: {d.chosenOption} · انتظار: {d.expectedOutcome}
                    </p>
                    {d.actualOutcome ? (
                      <p className="text-xs text-[var(--positive)]">نتیجه واقعی: {d.actualOutcome}</p>
                    ) : outcomeEditId === d.id ? (
                      <div className="flex gap-2 pt-1">
                        <input
                          className="pa-field-input border border-[var(--border)] rounded-lg px-2"
                          placeholder="نتیجه واقعی چه شد؟"
                          value={outcomeText}
                          onChange={(e) => setOutcomeText(e.target.value)}
                        />
                        <button type="button" className="btn btn-primary !min-h-8 text-xs" onClick={() => handleSaveOutcome(d.id)}>
                          ثبت نتیجه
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
