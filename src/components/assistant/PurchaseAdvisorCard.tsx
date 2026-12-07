"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "@/components/ui/Icon";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { applyPurchaseDecisionAction, updateEmploymentProfileAction } from "@/app/actions/assistant";
import type { PurchaseCardMeta } from "@/features/assistant/store";
import type { BudgetDetailSnapshot } from "@/features/assistant/snapshot";
import type { EmploymentStatus } from "@/features/preferences/service";

const fa = (n: number, maxDecimals = 0) =>
  Math.round(n * Math.pow(10, maxDecimals)) / Math.pow(10, maxDecimals) === 0
    ? "۰"
    : n.toLocaleString("fa-IR", { maximumFractionDigits: maxDecimals });

const toman = (n: number) => `${Math.round(n).toLocaleString("fa-IR")} تومان`;

const URGENCY_LABEL: Record<string, string> = {
  critical: "بسیار فوری",
  high: "ضروری",
  medium: "متوسط",
  low: "اختیاری",
};

const CONFIDENCE_BADGE: Record<string, string> = {
  high: "bg-[var(--positive-soft)] text-[var(--positive)] border-[var(--positive)]/30",
  medium: "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--border-strong)]",
  low: "bg-[var(--negative-soft)] text-[var(--negative)] border-[var(--negative)]/30",
};

export default function PurchaseAdvisorCard({
  messageId,
  card,
  budgets = [],
  onUpdated,
}: {
  messageId: string;
  card: PurchaseCardMeta;
  budgets?: BudgetDetailSnapshot[];
  onUpdated?: (status: "budgeted" | "deferred", message: string) => void;
}) {
  const router = useRouter();
  const r = card.result;
  const [actionStatus, setActionStatus] = useState(card.actionStatus);
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [plannedDate, setPlannedDate] = useState(() => {
    const d = new Date(Date.now() + 14 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [targetBudgetId, setTargetBudgetId] = useState<string>("");
  const [empStatus, setEmpStatus] = useState<EmploymentStatus>(
    (["unemployed", "temporary_contract", "stable", "self_employed", "unknown"].includes(r.dataHealth.employmentStatus)
      ? r.dataHealth.employmentStatus
      : "unemployed") as EmploymentStatus,
  );
  const [empIncome, setEmpIncome] = useState<string>(
    r.dataHealth.activeMonthlyIncomeToman > 0 ? String(r.dataHealth.activeMonthlyIncomeToman) : "0",
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const tagBudgets = budgets.filter((b) => Boolean(b.tag));

  const handleDecision = (mode: "defer" | "budget_and_plan") => {
    startTransition(async () => {
      setFeedback(null);
      const res = await applyPurchaseDecisionAction({
        messageId,
        cardId: card.id,
        mode,
        plannedDate,
        targetBudgetId: targetBudgetId || null,
      });
      if (res.ok) {
        setActionStatus(res.data.status);
        setShowBudgetForm(false);
        setFeedback(res.message ?? null);
        onUpdated?.(res.data.status, res.message ?? "");
        router.refresh();
      } else {
        setFeedback(res.message);
      }
    });
  };

  const handleSaveEmployment = () => {
    startTransition(async () => {
      setFeedback(null);
      const parsed = Number(empIncome.replace(/[^\d]/g, "")) || 0;
      const res = await updateEmploymentProfileAction({
        status: empStatus,
        activeMonthlyIncomeToman: empStatus === "unemployed" ? 0 : parsed,
      });
      setFeedback(res.message ?? null);
      if (res.ok) {
        setShowEmpForm(false);
        router.refresh();
      }
    });
  };

  return (
    <section
      className="pa-card text-xs"
      data-tone={r.verdictTone}
      dir="rtl"
      aria-label={`تحلیل مشاور خرید: ${r.title}`}
    >
      {/* ── ۱. هدر کاشی ۲.۰: مشخصات و مبلغ خرید ── */}
      <div className="pa-card-hero">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-soft)] text-[var(--ai-mint-ink)]">
              <Icon name="sparkle" size={12} />
              مشاور خرید
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--sunken)] text-[var(--text-2)] border border-[var(--border)]">
              {URGENCY_LABEL[r.urgency] ?? "متوسط"}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-[var(--sunken)] text-[var(--text-3)] border border-[var(--border)]">
              {r.suggestedCategory}
            </span>
          </div>
          <h4 className="text-[15px] font-black text-[var(--text)] leading-snug">{r.title}</h4>
          {r.reason && <p className="text-[11px] text-[var(--text-3)]">دلیل خرید: {r.reason}</p>}
        </div>

        <div className="pa-price-tile">
          <span className="block text-[10.5px] text-[var(--text-3)]">مبلغ برآوردی</span>
          <div>
            <span className="num text-base font-black text-[var(--text)] block">
              {r.estimatedToman != null ? toman(r.estimatedToman) : "نامشخص"}
            </span>
            {r.estimatedToman != null && r.dataHealth.fxRateToman > 0 && (
              <span className="block num text-[10.5px] text-[var(--text-3)]">
                ≈ {fa(r.estimatedToman / r.dataHealth.fxRateToman, 1)} دلار{r.dataHealth.fxIsEstimated ? " (تخمینی)" : ""}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="pa-body">
        {/* ── ۲. سه کاشی وضعیت بودجه، جریان نقدی و اطمینان تحلیل ── */}
        <div className="pa-status-grid">
          <div className={`pa-tile ${r.budgetCheck.alreadyRegistered ? "pa-tile-pos" : "pa-tile-bank"}`}>
            <span className="text-[10.5px] text-[var(--text-3)]">وضعیت بودجه</span>
            <p className="font-bold text-[var(--text)]">
              {r.budgetCheck.alreadyRegistered ? "قبلاً ثبت شده است" : "خارج از بودجه (ثبت‌نشده)"}
            </p>
            <p className="text-[10.5px] text-[var(--text-2)] leading-relaxed">{r.budgetCheck.note}</p>
          </div>

          <div className="pa-tile pa-tile-flow">
            <span className="text-[10.5px] text-[var(--text-3)]">درآمد و جریان نقدی</span>
            <p className="font-bold text-[var(--text)]">{r.dataHealth.employmentLabel}</p>
            <p className="text-[10.5px] text-[var(--text-2)] leading-relaxed">{r.dataHealth.cashflowLabel}</p>
          </div>

          <div className={`pa-tile ${r.dataHealth.confidence === "high" ? "pa-tile-pos" : r.dataHealth.confidence === "low" ? "pa-tile-neg" : "pa-tile-stock"}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] text-[var(--text-3)]">اطمینان تحلیل</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${CONFIDENCE_BADGE[r.dataHealth.confidence]}`}>
                {r.dataHealth.confidence === "high" ? "بالا" : r.dataHealth.confidence === "medium" ? "متوسط" : "ناقص"}
              </span>
            </div>
            <p className="text-[10.5px] text-[var(--text-2)] leading-relaxed">
              نرخ مبنا: <span className="num font-bold text-[var(--text)]">{toman(r.dataHealth.fxRateToman)}</span>
              {r.dataHealth.fxIsStale ? " (نیاز به به‌روزرسانی)" : ""}
            </p>
            {(r.dataHealth.missingItems.length > 0 || r.dataHealth.stalenessWarnings.length > 0) && (
              <p className="text-[10px] text-[var(--negative)] leading-relaxed">
                {[...r.dataHealth.missingItems, ...r.dataHealth.stalenessWarnings][0]}
              </p>
            )}
          </div>
        </div>

        {/* ── ۳. تأثیر خرید بر نقدینگی و تعهدات (۴ کاشی KPI) ── */}
        {r.estimatedToman != null && (
          <div className="space-y-2">
            <p className="font-bold text-[var(--text)] flex items-center gap-1.5">
              <Icon name="swap" size={13} />
              تأثیر خرید بر نقدینگی و تعهدات
            </p>
            <div className="pa-kpi-grid">
              <div className="pa-kpi-tile">
                <span className="text-[10px] text-[var(--text-3)]">نقدینگی آزاد فعلی</span>
                <span className="num font-extrabold text-[13px] text-[var(--text)]">{toman(r.liquidityImpact.totalLiquidBeforeToman)}</span>
              </div>
              <div className="pa-kpi-tile">
                <span className="text-[10px] text-[var(--text-3)]">تعهدات ۳۰ روز آینده</span>
                <span className="num font-extrabold text-[13px] text-[var(--negative)]">{toman(r.liquidityImpact.obligationsNext30Toman)}</span>
              </div>
              <div className="pa-kpi-tile">
                <span className="text-[10px] text-[var(--text-3)]">نقدینگی پس از خرید</span>
                <span className={`num font-extrabold text-[13px] ${r.liquidityImpact.threatensObligations ? "text-[var(--negative)]" : "text-[var(--positive)]"}`}>
                  {toman(r.liquidityImpact.liquidAfterPurchaseToman)}
                </span>
              </div>
              <div className="pa-kpi-tile">
                <span className="text-[10px] text-[var(--text-3)]">پوشش هزینه‌های ضروری</span>
                <span className="num font-extrabold text-[13px] text-[var(--text)]">
                  {r.liquidityImpact.runwayBeforeMonths != null && r.liquidityImpact.runwayAfterMonths != null
                    ? `${fa(r.liquidityImpact.runwayBeforeMonths, 1)} ← ${fa(r.liquidityImpact.runwayAfterMonths, 1)} ماه`
                    : "نامشخص"}
                </span>
              </div>
            </div>
            {r.liquidityImpact.goalImpactNote && (
              <p className="text-[11px] text-[var(--negative)] bg-[var(--negative-soft)] px-3 py-2 rounded-xl border border-[var(--negative)]/25">
                {r.liquidityImpact.goalImpactNote}
              </p>
            )}
          </div>
        )}

        {/* ── ۴. تحلیل ضرورت، جایگزین‌ها و تورم ── */}
        <div className="pa-tile pa-tile-stock">
          <p className="font-bold text-[var(--text)]">تحلیل ضرورت، جایگزین‌ها و تورم</p>
          <ul className="space-y-1 text-[11px] text-[var(--text-2)] list-disc pr-4">
            {r.necessityAnalysis.points.map((pt, idx) => (
              <li key={idx}>{pt}</li>
            ))}
          </ul>
          <p className="text-[11px] text-[var(--text-3)] leading-relaxed pt-1.5 mt-1 border-t border-[var(--border)]">
            {r.necessityAnalysis.inflationNote}
          </p>
        </div>

        {/* ── ۵. منبع پیشنهادی تأمین پول و فروش USDT / USDC (جدول وب + کارت‌های PWA) ── */}
        {r.estimatedToman != null && (
          <div className="space-y-2">
            <p className="font-bold text-[var(--text)] flex items-center gap-1.5">
              <Icon name="crypto" size={13} />
              منبع پیشنهادی تأمین پول
            </p>
            <p className="text-[11px] text-[var(--text-2)] leading-relaxed">{r.fundingPlan.summaryText}</p>

            {r.fundingPlan.steps.length > 0 && r.dataHealth.canRecommendAssetSale && (
              <>
                {/* نمای وب (جدول) */}
                <div className="pa-wallet-table overflow-x-auto rounded-xl border border-[var(--border)]">
                  <table className="w-full text-[11px] text-right border-collapse">
                    <thead>
                      <tr className="bg-[var(--sunken)] text-[var(--text-3)] border-b border-[var(--border)]">
                        <th className="py-2 px-2.5">منبع / کیف‌پول</th>
                        <th className="py-2 px-2.5">دارایی و شبکه</th>
                        <th className="py-2 px-2.5">مقدار پیشنهادی</th>
                        <th className="py-2 px-2.5">کارمزد تخمینی</th>
                        <th className="py-2 px-2.5">خالص دریافتی</th>
                        <th className="py-2 px-2.5">مانده پس از برداشت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {r.fundingPlan.steps.map((st) => (
                        <tr key={st.accountId}>
                          <td className="py-2 px-2.5 font-bold text-[var(--text)]">{st.walletName || st.sourceName}</td>
                          <td className="py-2 px-2.5 text-[var(--text-2)]">
                            {st.symbol}
                            {st.networkName ? ` · ${st.networkName}` : ""}
                          </td>
                          <td className="py-2 px-2.5 num font-bold text-[var(--text)]">
                            {st.isStablecoinSale ? `${fa(st.useQty, 2)} ${st.symbol}` : toman(st.useQty)}
                          </td>
                          <td className="py-2 px-2.5 num text-[var(--text-3)]">
                            {st.estimatedFeeToman > 0 ? toman(st.estimatedFeeToman) : "۰ تومان"}
                          </td>
                          <td className="py-2 px-2.5 num font-semibold text-[var(--positive)]">{toman(st.netProceedsToman)}</td>
                          <td className="py-2 px-2.5 num text-[var(--text-2)]">
                            {st.isStablecoinSale ? `${fa(st.remainingBalance, 2)} ${st.symbol}` : toman(st.remainingBalance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* نمای موبایل و PWA (کاشی‌های پشته) */}
                <div className="pa-wallet-cards">
                  {r.fundingPlan.steps.map((st) => (
                    <div key={st.accountId} className="pa-wallet-card">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--text)]">{st.walletName || st.sourceName}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--surface)] border border-[var(--border)] text-[var(--text-2)]">
                          {st.symbol}{st.networkName ? ` · ${st.networkName}` : ""}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="block text-[10px] text-[var(--text-3)]">مقدار پیشنهادی</span>
                          <span className="num font-bold text-[var(--text)]">
                            {st.isStablecoinSale ? `${fa(st.useQty, 2)} ${st.symbol}` : toman(st.useQty)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[var(--text-3)]">خالص دریافتی</span>
                          <span className="num font-bold text-[var(--positive)]">{toman(st.netProceedsToman)}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[var(--text-3)]">کارمزد تخمینی</span>
                          <span className="num text-[var(--text-2)]">{st.estimatedFeeToman > 0 ? toman(st.estimatedFeeToman) : "۰ تومان"}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[var(--text-3)]">مانده پس از برداشت</span>
                          <span className="num text-[var(--text-2)]">
                            {st.isStablecoinSale ? `${fa(st.remainingBalance, 2)} ${st.symbol}` : toman(st.remainingBalance)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ── ۶. پیشنهاد نهایی دستیار ── */}
        <div className="pa-verdict-box">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] font-black text-[var(--text)]">پیشنهاد نهایی دستیار: {r.verdictLabel}</span>
            {actionStatus !== "idle" && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--surface)] text-[var(--positive)] border border-[var(--positive)]/35">
                {actionStatus === "budgeted" ? "در بودجه ثبت شد ✓" : "برای بررسی بعدی ذخیره شد ✓"}
              </span>
            )}
          </div>
          <p className="text-[11.5px] leading-relaxed text-[var(--text-2)]">{r.summaryParagraph}</p>
        </div>

        {/* ── ۷. اقدام‌های تأییدمحور ── */}
        <div className="pa-action-bar">
          {r.actions.canAddToBudget && actionStatus !== "budgeted" && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setShowBudgetForm((v) => !v)}
              className="btn btn-primary !min-h-9 !px-3.5 text-[11.5px]"
            >
              <Icon name="budgets" size={13} />
              ثبت در بودجه و جریان نقدی
            </button>
          )}

          {r.actions.canSaveForLater && actionStatus === "idle" && (
            <button
              type="button"
              disabled={pending}
              onClick={() => handleDecision("defer")}
              className="btn btn-soft !min-h-9 !px-3.5 text-[11.5px]"
            >
              <Icon name="clock" size={13} />
              ذخیره برای بررسی بعدی
            </button>
          )}

          {r.actions.needsEmploymentUpdate && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setShowEmpForm((v) => !v)}
              className="btn btn-ghost !min-h-9 !px-3 text-[11.5px]"
            >
              <Icon name="briefcase" size={13} />
              ثبت وضعیت اشتغال و درآمد
            </button>
          )}

          {r.actions.needsCashflowCompletion && (
            <Link href="/planning" className="btn btn-ghost !min-h-9 !px-3 text-[11.5px]">
              <Icon name="calendar" size={13} />
              تکمیل جریان نقدی
            </Link>
          )}
        </div>

        {/* فرم تأیید ثبت در بودجه و جریان نقدی */}
        {showBudgetForm && (
          <div className="p-3.5 rounded-2xl bg-[var(--sunken)] border border-[var(--border-strong)] space-y-3">
            <p className="font-bold text-[var(--text)]">تأیید ثبت «{r.title}» در بودجه و برنامه‌ی جریان نقدی</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10.5px] text-[var(--text-3)] mb-1">تاریخ احتمالی پرداخت:</label>
                <JalaliDatePicker
                  value={plannedDate}
                  onChange={setPlannedDate}
                  ariaLabel="تاریخ احتمالی پرداخت"
                  showGregorian={false}
                />
              </div>
              <div>
                <label className="block text-[10.5px] text-[var(--text-3)] mb-1">محل ثبت در بودجه:</label>
                <select
                  value={targetBudgetId}
                  onChange={(e) => setTargetBudgetId(e.target.value)}
                  className="w-full min-h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]"
                >
                  <option value="">ساخت بودجه‌ی جدید برای این خرید</option>
                  {tagBudgets.map((b) => (
                    <option key={b.id} value={b.id}>
                      افزودن به ریز اقلام بودجه‌ی «{b.name}»
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => handleDecision("budget_and_plan")}
                className="btn btn-primary !min-h-9 !px-4 text-[11.5px]"
              >
                تأیید و ثبت نهایی
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => setShowBudgetForm(false)}
                className="btn btn-ghost !min-h-9 !px-3 text-[11.5px]"
              >
                انصراف
              </button>
            </div>
          </div>
        )}

        {/* فرم سریع ثبت وضعیت اشتغال و درآمد فعال */}
        {showEmpForm && (
          <div className="p-3.5 rounded-2xl bg-[var(--sunken)] border border-[var(--border-strong)] space-y-3">
            <p className="font-bold text-[var(--text)]">به‌روزرسانی وضعیت اشتغال و درآمد فعال</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={empStatus}
                onChange={(e) => setEmpStatus(e.target.value as EmploymentStatus)}
                className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]"
              >
                <option value="unemployed">بیکار (بدون درآمد فعال)</option>
                <option value="temporary_contract">قرارداد موقت</option>
                <option value="stable">شاغل با درآمد پایدار</option>
                <option value="self_employed">درآمد آزاد / پروژه‌ای</option>
              </select>
              {empStatus !== "unemployed" && (
                <input
                  type="number"
                  min={0}
                  value={empIncome}
                  onChange={(e) => setEmpIncome(e.target.value)}
                  placeholder="درآمد ماهانه (تومان)"
                  className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] num"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={pending} onClick={handleSaveEmployment} className="btn btn-primary !min-h-9 !px-4 text-[11.5px]">
                ذخیره وضعیت
              </button>
              <button type="button" disabled={pending} onClick={() => setShowEmpForm(false)} className="btn btn-ghost !min-h-9 !px-3 text-[11.5px]">
                بستن
              </button>
            </div>
          </div>
        )}

        {feedback && <p className="text-[11.5px] font-semibold text-[var(--action)]">{feedback}</p>}
      </div>
    </section>
  );
}
