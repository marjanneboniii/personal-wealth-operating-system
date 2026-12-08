"use client";

import { useState, useTransition } from "react";
import Icon from "@/components/ui/Icon";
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
  GoalAndFamilyFundingReport,
  MonthlyWealthReviewReport,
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

  return (
    <div className="tw-hub space-y-4">
      {/* Banner */}
      <section className="cl-hero">
        <div className="cl-hero-top">
          <div className="cl-hero-copy">
            <div className="cl-hero-badges">
              <span className="cl-hero-pill is-mint">
                <Icon name="sparkle" size={12} /> TAVAZON WEALTH AI
              </span>
              <span className="cl-hero-pill">۹ موتور تحلیلی قطعی + حافظه تصمیم</span>
            </div>
            <h2 className="cl-hero-title">میز کار جامع مدیریت، بهینه‌سازی و شبیه‌سازی ثروت</h2>
            <p className="cl-hero-sub">
              تمامی ارقام این بخش به‌صورت قطعی از داده‌های زنده دفترکل، پرتفوی، بدهی‌ها، اهداف و صندوق‌های شما محاسبه می‌شوند و هیچ تغییری بدون تأیید شما ثبت نمی‌شود.
            </p>
          </div>
          <div className="cl-runway">
            <span className="cl-runway-label">پوشش نقدینگی (Runway)</span>
            <span className="cl-runway-val">
              {props.strategy.runwayMonths != null ? `${props.strategy.runwayMonths.toLocaleString("fa-IR")} ماه` : "نامحدود"}
            </span>
            <span className="cl-runway-note">
              وابستگی ارزی: {props.strategy.usdDependencyPct.toLocaleString("fa-IR")}٪
            </span>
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
      <div className="tw-subtabs" role="tablist" aria-label="بخش‌های هوش ثروت">
        {[
          { id: "strategy", label: "استراتژی و پرتفوی دوارزی", badge: props.proactiveDigest.counts.critical > 0 ? `${props.proactiveDigest.counts.critical} فوری` : undefined },
          { id: "debt_financing", label: "بدهی و تأمین مالی هوشمند" },
          { id: "scenarios", label: "استودیوی سناریو", badge: `${savedScenarios.length}` },
          { id: "goals_review", label: "اهداف، خانواده و گزارش ماهانه" },
          { id: "decisions", label: "هوش تصمیم‌گیری", badge: props.dueReviews.length > 0 ? `${props.dueReviews.length} بازبینی` : undefined },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={section === t.id}
            className={`tw-subtab ${section === t.id ? "is-on" : ""}`}
            onClick={() => setSection(t.id as HubSection)}
          >
            <span>{t.label}</span>
            {t.badge && <span className="tw-badge">{t.badge}</span>}
          </button>
        ))}
      </div>

      {/* SECTION 1: Wealth Strategy + Portfolio Dual-Currency + Proactive Alerts */}
      {section === "strategy" && (
        <div className="space-y-4">
          <div className="ai-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="ai-card-title !mb-0">
                <Icon name="overview" size={16} /> ساختار و تخصیص استراتژیک ثروت
              </h3>
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                onClick={() => askInChat("استراتژی جامع ثروت و ترکیب فعلی دارایی‌هایم را تحلیل کن و برنامه بازتوازن بده.")}
              >
                <Icon name="sparkle" size={13} /> تحلیل در گفتگو
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="pa-kpi-tile">
                <span className="text-xs text-[var(--text-3)]">نقدینگی بانکی</span>
                <strong className="num text-sm">{fmtToman(props.strategy.liquidityTiers.liquidBankToman)}</strong>
              </div>
              <div className="pa-kpi-tile">
                <span className="text-xs text-[var(--text-3)]">استیبل‌کوین و صرافی</span>
                <strong className="num text-sm">{fmtToman(props.strategy.liquidityTiers.convertibleToman)}</strong>
              </div>
              <div className="pa-kpi-tile">
                <span className="text-xs text-[var(--text-3)]">سرمایه‌گذاری مالی</span>
                <strong className="num text-sm">{fmtToman(props.strategy.liquidityTiers.investedFinancialToman)}</strong>
              </div>
              <div className="pa-kpi-tile">
                <span className="text-xs text-[var(--text-3)]">دارایی فیزیکی (کم‌نقدشونده)</span>
                <strong className="num text-sm">{fmtToman(props.strategy.liquidityTiers.illiquidPhysicalToman)}</strong>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <p className="text-xs font-bold text-[var(--text-2)]">تخصیص فعلی در برابر هدف پیشنهادی:</p>
              {props.strategy.allocations.map((a) => (
                <div key={a.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{a.label}</span>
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

            <p className="text-xs text-[var(--text-2)] bg-[var(--sunken)] p-3 rounded-xl border border-[var(--border)]">
              <strong>روش بازتوازن:</strong> {props.strategy.rebalanceSummary.methodComparison}
            </p>
          </div>

          {/* Dual-Currency Portfolio Intelligence */}
          {props.portfolio && (
            <div className="ai-card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="ai-card-title !mb-0">
                  <Icon name="trend-up" size={16} /> هوش تحلیلی پرتفوی (تفکیک بازدهی دلاری و تومانی)
                </h3>
                <button
                  type="button"
                  className="btn btn-soft !min-h-8 !px-3 text-xs"
                  onClick={() => askInChat("عملکرد پرتفوی من را به تفکیک بازدهی دلاری و تومانی و اثر نرخ ارز تحلیل کن.")}
                >
                  <Icon name="sparkle" size={13} /> تحلیل پرتفوی در گفتگو
                </button>
              </div>
              <div className="md-table-wrap">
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
                    {props.portfolio.holdings.slice(0, 10).map((h) => (
                      <tr key={h.symbol}>
                        <td>
                          <strong>{h.name}</strong> <small className="text-[var(--text-3)]">({h.symbol})</small>
                        </td>
                        <td>{h.marketLabel}</td>
                        <td className="num">{h.sharePct.toLocaleString("fa-IR")}٪</td>
                        <td className={`num ${h.usdReturnPct != null && h.usdReturnPct < 0 ? "text-[var(--negative)]" : "text-[var(--positive)]"}`}>
                          {h.usdReturnPct != null ? `${h.usdReturnPct.toLocaleString("fa-IR")}٪` : "—"}
                        </td>
                        <td className={`num ${h.tomanReturnPct != null && h.tomanReturnPct < 0 ? "text-[var(--negative)]" : "text-[var(--positive)]"}`}>
                          {h.tomanReturnPct != null ? `${h.tomanReturnPct.toLocaleString("fa-IR")}٪` : "—"}
                        </td>
                        <td className="num">{fmt(h.assetPriceEffectToman)}</td>
                        <td className="num">{fmt(h.fxRateEffectToman)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Proactive Alerts Digest */}
          <div className="ai-card space-y-2">
            <h3 className="ai-card-title !mb-0">
              <Icon name="alert" size={16} /> پایش فعال ثروت (هشدارهای طبقه‌بندی‌شده)
            </h3>
            {props.proactiveDigest.alerts.length === 0 ? (
              <p className="text-xs text-[var(--text-3)]">هشدار بحرانی یا فوری فعال وجود ندارد.</p>
            ) : (
              <ul className="ai-list">
                {props.proactiveDigest.alerts.map((al) => (
                  <li key={al.key} className="ai-finding">
                    <div className="min-w-0 flex-1">
                      <p className="ai-finding-title">
                        [{al.severity === "critical" ? "بحرانی" : al.severity === "important" ? "مهم" : "قابل‌توجه"}] {al.title}
                      </p>
                      <p className="ai-finding-text">{al.cause} — {al.recommendedAction}</p>
                    </div>
                    <button
                      type="button"
                      className="ai-ask"
                      onClick={() => askInChat(`درباره این هشدار توضیح بده و راهکار بده: «${al.title}» — ${al.cause}`)}
                    >
                      بپرس
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: Debt Optimization + Smart Financing */}
      {section === "debt_financing" && (
        <div className="space-y-4">
          <div className="ai-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="ai-card-title !mb-0">
                <Icon name="shield" size={16} /> مقایسه ۵ استراتژی بهینه‌سازی بدهی
              </h3>
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                onClick={() => askInChat("بهترین استراتژی برای تسویه یا مدیریت بدهی‌ها و اقساط من چیست؟")}
              >
                <Icon name="sparkle" size={13} /> مشاوره بدهی در گفتگو
              </button>
            </div>
            <p className="text-xs text-[var(--text-2)]">{props.debtReport.recommendationReason}</p>
            <div className="md-table-wrap">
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
                  {props.debtReport.strategies.map((st) => (
                    <tr key={st.strategy} className={st.strategy === props.debtReport.recommendedStrategy ? "bg-[var(--accent-soft)]" : ""}>
                      <td>
                        <strong>{st.title}</strong>
                      </td>
                      <td className="num">{fmtToman(st.financingCostToman)}</td>
                      <td className="num">{st.estimatedMonthsToFree.toLocaleString("fa-IR")} ماه</td>
                      <td className="num">{fmtToman(st.monthlyPressureToman)}</td>
                      <td className="num">{fmtToman(st.freedCapitalToman)}</td>
                      <td>{st.riskLevel === "low" ? "کم" : st.riskLevel === "medium" ? "متوسط" : "بالا"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="ai-card space-y-3">
            <h3 className="ai-card-title !mb-0">
              <Icon name="swap" size={16} /> مقایسه ۶ روش تأمین مالی (نمونه {fmtToman(props.defaultFinancing.amountToman)})
            </h3>
            <p className="text-xs text-[var(--text-2)]">{props.defaultFinancing.recommendationSummary}</p>
            <div className="md-table-wrap">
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
                  {props.defaultFinancing.options.map((opt) => (
                    <tr key={opt.method} className={opt.method === props.defaultFinancing.recommendedMethod ? "bg-[var(--accent-soft)]" : ""}>
                      <td><strong>{opt.title}</strong></td>
                      <td>{opt.feasible ? "بله" : "خیر"}</td>
                      <td className="num">{fmtToman(opt.upfrontToman)}</td>
                      <td className="num">{opt.installmentAmountToman > 0 ? fmtToman(opt.installmentAmountToman) : "—"}</td>
                      <td className="num">{fmtToman(opt.extraFeeOrInterestToman)}</td>
                      <td className="num">{fmtToman(opt.totalFinalCostToman)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Financial Scenario Studio */}
      {section === "scenarios" && (
        <div className="space-y-4">
          <div className="ai-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="ai-card-title !mb-0">
                <Icon name="cashflow" size={16} /> مقایسه چند سناریوی مالی در کنار هم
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
              {scenarioComparison.scenarios.map((sc) => (
                <div key={sc.title} className="pa-tile pa-tile-flow space-y-2">
                  <p className="text-xs font-bold">{sc.title}</p>
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between">
                      <span>ارزش خالص پایانی:</span>
                      <strong className="num">{fmtToman(sc.projected.netWorthToman)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>نقدینگی پایانی:</span>
                      <strong className="num">{fmtToman(sc.projected.liquidityToman)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>پوشش هزینه:</span>
                      <strong className="num">{sc.projected.runwayMonths.toLocaleString("fa-IR")} ماه</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>کسری احتمالی:</span>
                      <strong className="num text-[var(--negative)]">{fmtToman(sc.projected.deficitToman)}</strong>
                    </div>
                  </div>
                  <div className="ai-bar">
                    <b
                      className={sc.riskLevel === "high" ? "is-neg" : sc.riskLevel === "medium" ? "is-warn" : "is-pos"}
                      style={{ width: `${Math.min(100, Math.max(8, (sc.projected.netWorthToman / maxScenNw) * 100))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-3)]">{sc.projected.goalImpactNote}</p>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveAndCompareScenario} className="ai-card space-y-3">
            <h3 className="ai-card-title !mb-0">ساخت و ذخیره سناریوی جدید</h3>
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
            <button type="submit" disabled={pending} className="btn btn-primary">
              {pending ? "در حال شبیه‌سازی…" : "اجرا، مقایسه و ذخیره سناریو"}
            </button>
          </form>

          {savedScenarios.length > 0 && (
            <div className="ai-card space-y-2">
              <h3 className="ai-card-title !mb-0">سناریوهای ذخیره‌شده</h3>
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
          <div className="ai-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="ai-card-title !mb-0">
                <Icon name="budgets" size={16} /> بهینه‌ساز تأمین اهداف و صندوق‌های خانواده
              </h3>
              <button
                type="button"
                className="btn btn-soft !min-h-8 !px-3 text-xs"
                onClick={() => askInChat("برنامه مشترک تأمین اهداف مالی و صندوق خانواده من را اولویت‌بندی و تحلیل کن.")}
              >
                <Icon name="sparkle" size={13} /> تحلیل اهداف در گفتگو
              </button>
            </div>
            <p className="text-xs text-[var(--text-2)]">{props.goalFunding.jointPlanSummary}</p>
            {props.goalFunding.items.length > 0 && (
              <div className="space-y-2">
                {props.goalFunding.items.map((g) => (
                  <div key={g.id} className="p-3 rounded-xl bg-[var(--sunken)] border border-[var(--border)] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <strong>{g.name}</strong>
                      <span className="num">
                        {fmtToman(g.savedToman)} از {fmtToman(g.targetToman)} ({g.progressPct.toLocaleString("fa-IR")}٪)
                      </span>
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

          <div className="ai-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="ai-card-title !mb-0">
                <Icon name="calendar" size={16} /> گزارش جامع ماهانه ثروت ({monthlyReview.monthLabel})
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
                <span className="text-xs">ارزش خالص: {fmtToman(monthlyReview.wealthSection.currentNetWorthToman)}</span>
                <span className="text-[11px] text-[var(--text-3)]">{monthlyReview.wealthSection.attributionNote}</span>
              </div>
              <div className="pa-tile pa-tile-flow">
                <span className="text-xs font-bold">۲. درآمد، هزینه و پس‌انداز</span>
                <span className="text-xs">درآمد: {fmtToman(monthlyReview.incomeExpenseSection.incomeToman)}</span>
                <span className="text-xs">هزینه: {fmtToman(monthlyReview.incomeExpenseSection.expenseToman)}</span>
                <span className="text-[11px] text-[var(--text-3)]">
                  نرخ پس‌انداز: {monthlyReview.incomeExpenseSection.savingsRatePct != null ? `${monthlyReview.incomeExpenseSection.savingsRatePct.toLocaleString("fa-IR")}٪` : "—"}
                </span>
              </div>
              <div className="pa-tile pa-tile-cash">
                <span className="text-xs font-bold">۳. بودجه‌ها و تعهدات</span>
                <span className="text-xs">میانگین مصرف بودجه: {monthlyReview.budgetSection.avgUsagePct.toLocaleString("fa-IR")}٪</span>
                <span className="text-xs">تعهد ماه بعد: {fmtToman(monthlyReview.nextMonthForecastSection.expectedOutflowToman)}</span>
                <span className="text-[11px] text-[var(--text-3)]">
                  {monthlyReview.nextMonthForecastSection.shortfallRisk
                    ? `هشدار کسری: ${fmtToman(monthlyReview.nextMonthForecastSection.deficitToman)}`
                    : "نقدینگی ماه بعد پوشش دارد"}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--accent-soft)] space-y-1">
              <p className="text-xs font-bold">۳ اقدام اولویت‌دار ماه:</p>
              <ol className="list-decimal list-inside text-xs space-y-1">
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
            <div className="ai-card space-y-2">
              <h3 className="ai-card-title !mb-0">الگوهای رفتاری و ترجیحات استخراج‌شده</h3>
              <ul className="list-disc list-inside text-xs space-y-1 text-[var(--text-2)]">
                {props.learnedPreferences.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}

          <form onSubmit={handleCreateDecision} className="ai-card space-y-3">
            <h3 className="ai-card-title !mb-0">ثبت تصمیم مالی جدید برای پیگیری و بازبینی</h3>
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
            <button type="submit" disabled={pending} className="btn btn-primary">
              {pending ? "در حال ثبت…" : "ثبت در حافظه تصمیم‌گیری"}
            </button>
          </form>

          <div className="ai-card space-y-2">
            <h3 className="ai-card-title !mb-0">تاریخچه تصمیم‌های مالی ({decisions.length.toLocaleString("fa-IR")})</h3>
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
