"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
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

const TONE_CLASS: Record<string, string> = {
  pos: "bg-[var(--positive-soft)] border-[var(--positive)] text-[var(--positive)]",
  neg: "bg-[var(--negative-soft)] border-[var(--negative)] text-[var(--negative)]",
  warn: "bg-[var(--sunken)] border-[var(--border-strong)] text-[var(--text)]",
  info: "bg-[var(--accent-soft)] border-[var(--action)] text-[var(--action)]",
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
      if (res.ok) setShowEmpForm(false);
    });
  };

  return (
    <section
      className="mt-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-4 text-xs shadow-xs"
      dir="rtl"
      aria-label={`تحلیل مشاور خرید: ${r.title}`}
    >
      {/* ── ۱. مشخصات و مبلغ خرید ── */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-soft)] text-[var(--action)]">
              <Icon name="sparkle" size={12} />
              مشاور خرید
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-[var(--sunken)] text-[var(--text-2)] border border-[var(--border)]">
              {URGENCY_LABEL[r.urgency] ?? "متوسط"}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-[var(--sunken)] text-[var(--text-3)] border border-[var(--border)]">
              {r.suggestedCategory}
            </span>
          </div>
          <h4 className="text-sm font-black text-[var(--text)]">تحلیل خرید: {r.title}</h4>
          {r.reason && <p className="text-[11px] text-[var(--text-3)]">دلیل خرید: {r.reason}</p>}
        </div>
        <div className="text-left shrink-0">
          <span className="block text-[10.5px] text-[var(--text-3)]">مبلغ برآوردی</span>
          <span className="num text-base font-black text-[var(--text)]">
            {r.estimatedToman != null ? toman(r.estimatedToman) : "نامشخص"}
          </span>
          {r.estimatedToman != null && r.dataHealth.fxRateToman > 0 && (
            <span className="block num text-[10.5px] text-[var(--text-3)]">
              ≈ {fa(r.estimatedToman / r.dataHealth.fxRateToman, 1)} دلار{r.dataHealth.fxIsEstimated ? " (تخمینی)" : ""}
            </span>
          )}
        </div>
      </div>

      {/* ── ۲. وضعیت بودجه، جریان نقدی و سطح اطمینان ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="p-3 rounded-xl bg-[var(--sunken)] border border-[var(--border)] space-y-1">
          <span className="text-[10.5px] text-[var(--text-3)] block">وضعیت بودجه</span>
          <p className="font-bold text-[var(--text)]">
            {r.budgetCheck.alreadyRegistered ? "قبلاً ثبت شده است" : "خارج از بودجه (ثبت‌نشده)"}
          </p>
          <p className="text-[10.5px] text-[var(--text-2)] leading-relaxed">{r.budgetCheck.note}</p>
        </div>

        <div className="p-3 rounded-xl bg-[var(--sunken)] border border-[var(--border)] space-y-1">
          <span className="text-[10.5px] text-[var(--text-3)] block">وضعیت درآمد و جریان نقدی</span>
          <p className="font-bold text-[var(--text)]">{r.dataHealth.employmentLabel}</p>
          <p className="text-[10.5px] text-[var(--text-2)] leading-relaxed">{r.dataHealth.cashflowLabel}</p>
        </div>

        <div className="p-3 rounded-xl bg-[var(--sunken)] border border-[var(--border)] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] text-[var(--text-3)]">اطمینان تحلیل</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${CONFIDENCE_BADGE[r.dataHealth.confidence]}`}>
              {r.dataHealth.confidence === "high" ? "بالا" : r.dataHealth.confidence === "medium" ? "متوسط" : "ناقص"}
            </span>
          </div>
          <p className="text-[10.5px] text-[var(--text-2)] leading-relaxed">
            نرخ مبنا: <span className="num font-bold">{toman(r.dataHealth.fxRateToman)}</span>
            {r.dataHealth.fxIsStale ? " (نیاز به به‌روزرسانی)" : ""}
          </p>
          {(r.dataHealth.missingItems.length > 0 || r.dataHealth.stalenessWarnings.length > 0) && (
            <p className="text-[10px] text-[var(--negative)] leading-relaxed">
              {[...r.dataHealth.missingItems, ...r.dataHealth.stalenessWarnings][0]}
            </p>
          )}
        </div>
      </div>

      {/* ── ۳. تحلیل ضرورت و زمان‌بندی ── */}
      <div className="p-3 rounded-xl bg-[var(--sunken)] border border-[var(--border)] space-y-1.5">
        <p className="font-bold text-[var(--text)]">تحلیل ضرورت، جایگزین‌ها و تورم</p>
        <ul className="space-y-1 text-[11px] text-[var(--text-2)] list-disc pr-4">
          {r.necessityAnalysis.points.map((pt, idx) => (
            <li key={idx}>{pt}</li>
          ))}
        </ul>
        <p className="text-[11px] text-[var(--text-3)] leading-relaxed pt-1 border-t border-[var(--border)]">
          {r.necessityAnalysis.inflationNote}
        </p>
      </div>

      {/* ── ۴. تأثیر خرید بر موجودی و تعهدات ── */}
      {r.estimatedToman != null && (
        <div className="space-y-2">
          <p className="font-bold text-[var(--text)]">تأثیر خرید بر نقدینگی و تعهدات</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 rounded-xl bg-[var(--sunken)] border border-[var(--border)]">
              <span className="text-[10px] text-[var(--text-3)] block">نقدینگی آزاد فعلی</span>
              <span className="num font-bold text-[var(--text)]">{toman(r.liquidityImpact.totalLiquidBeforeToman)}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--sunken)] border border-[var(--border)]">
              <span className="text-[10px] text-[var(--text-3)] block">تعهدات ۳۰ روز آینده</span>
              <span className="num font-bold text-[var(--negative)]">{toman(r.liquidityImpact.obligationsNext30Toman)}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--sunken)] border border-[var(--border)]">
              <span className="text-[10px] text-[var(--text-3)] block">نقدینگی پس از خرید</span>
              <span className={`num font-bold ${r.liquidityImpact.threatensObligations ? "text-[var(--negative)]" : "text-[var(--positive)]"}`}>
                {toman(r.liquidityImpact.liquidAfterPurchaseToman)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--sunken)] border border-[var(--border)]">
              <span className="text-[10px] text-[var(--text-3)] block">پوشش هزینه‌های ضروری</span>
              <span className="num font-bold text-[var(--text)]">
                {r.liquidityImpact.runwayBeforeMonths != null && r.liquidityImpact.runwayAfterMonths != null
                  ? `${fa(r.liquidityImpact.runwayBeforeMonths, 1)} ← ${fa(r.liquidityImpact.runwayAfterMonths, 1)} ماه`
                  : "نامشخص"}
              </span>
            </div>
          </div>
          {r.liquidityImpact.goalImpactNote && (
            <p className="text-[11px] text-[var(--negative)] bg-[var(--negative-soft)] px-3 py-2 rounded-xl">
              {r.liquidityImpact.goalImpactNote}
            </p>
          )}
        </div>
      )}

      {/* ── ۵. منبع پیشنهادی تأمین پول و فروش USDT / USDC ── */}
      {r.estimatedToman != null && (
        <div className="space-y-2">
          <p className="font-bold text-[var(--text)]">منبع پیشنهادی تأمین پول</p>
          <p className="text-[11px] text-[var(--text-2)] leading-relaxed">{r.fundingPlan.summaryText}</p>
          {r.fundingPlan.steps.length > 0 && r.dataHealth.canRecommendAssetSale && (
            <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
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
          )}
        </div>
      )}

      {/* ── ۶. پیشنهاد نهایی دستیار ── */}
      <div className={`p-3.5 rounded-xl border space-y-1.5 ${TONE_CLASS[r.verdictTone] ?? TONE_CLASS.info}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black">پیشنهاد نهایی دستیار: {r.verdictLabel}</span>
          {actionStatus !== "idle" && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]">
              {actionStatus === "budgeted" ? "در بودجه ثبت شد ✓" : "برای بررسی بعدی ذخیره شد ✓"}
            </span>
          )}
        </div>
        <p className="text-[11.5px] leading-relaxed text-[var(--text)]">{r.summaryParagraph}</p>
      </div>

      {/* ── ۷. اقدام‌های تأییدمحور (ثبت در بودجه / ذخیره برای بعد / تکمیل اطلاعات) ── */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {r.actions.canAddToBudget && actionStatus !== "budgeted" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => setShowBudgetForm((v) => !v)}
            className="btn btn-primary !min-h-8 !px-3 text-[11px]"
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
            className="btn btn-soft !min-h-8 !px-3 text-[11px]"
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
            className="btn btn-ghost !min-h-8 !px-3 text-[11px]"
          >
            <Icon name="briefcase" size={13} />
            ثبت وضعیت اشتغال و درآمد
          </button>
        )}

        {r.actions.needsCashflowCompletion && (
          <Link href="/planning" className="btn btn-ghost !min-h-8 !px-3 text-[11px]">
            <Icon name="calendar" size={13} />
            تکمیل جریان نقدی
          </Link>
        )}
      </div>

      {/* فرم تأیید ثبت در بودجه و جریان نقدی */}
      {showBudgetForm && (
        <div className="p-3 rounded-xl bg-[var(--sunken)] border border-[var(--border)] space-y-2.5">
          <p className="font-bold text-[var(--text)]">تأیید ثبت «{r.title}» در بودجه و برنامه‌ی جریان نقدی</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10.5px] text-[var(--text-3)] mb-1">تاریخ احتمالی پرداخت:</label>
              <input
                type="date"
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-[10.5px] text-[var(--text-3)] mb-1">محل ثبت در بودجه:</label>
              <select
                value={targetBudgetId}
                onChange={(e) => setTargetBudgetId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)]"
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => handleDecision("budget_and_plan")}
              className="btn btn-primary !min-h-8 !px-3 text-[11px]"
            >
              تأیید و ثبت نهایی
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setShowBudgetForm(false)}
              className="btn btn-ghost !min-h-8 !px-2.5 text-[11px]"
            >
              انصراف
            </button>
          </div>
        </div>
      )}

      {/* فرم سریع ثبت وضعیت اشتغال و درآمد فعال */}
      {showEmpForm && (
        <div className="p-3 rounded-xl bg-[var(--sunken)] border border-[var(--border)] space-y-2.5">
          <p className="font-bold text-[var(--text)]">به‌روزرسانی وضعیت اشتغال و درآمد فعال</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={empStatus}
              onChange={(e) => setEmpStatus(e.target.value as EmploymentStatus)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)]"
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
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] num"
              />
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={pending} onClick={handleSaveEmployment} className="btn btn-primary !min-h-8 !px-3 text-[11px]">
              ذخیره وضعیت
            </button>
            <button type="button" disabled={pending} onClick={() => setShowEmpForm(false)} className="btn btn-ghost !min-h-8 !px-2.5 text-[11px]">
              بستن
            </button>
          </div>
        </div>
      )}

      {feedback && <p className="text-[11px] font-medium text-[var(--action)]">{feedback}</p>}
    </section>
  );
}
