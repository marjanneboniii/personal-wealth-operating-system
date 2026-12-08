import { and, asc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { cheques, users } from "@/db/schema";
import { D } from "@/domain/decimal";
import { getLiquidityOverview } from "@/features/liquidity/service";
import { upcomingInstallments } from "@/features/planning/service";
import { listSmsDrafts } from "@/features/bankImport/sms";
import { formatShortDate, todayIso } from "@/lib/format";
import { createAgentProposal } from "./proposals";

const addDaysIso = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export type ProactiveCheckResult = {
  userId: string;
  createdCount: number;
  chequeAlerts: number;
  installmentAlerts: number;
  smsDraftAlerts: number;
};

/**
 * Scans a single user's upcoming obligations (issued cheques + installments
 * within the next 7 days) against `freeBankToman` and pending bank SMS drafts,
 * creating deduplicated pending `agent_action_proposals` (never mutating the ledger).
 */
export async function runProactiveCheckForUser(userId: string): Promise<ProactiveCheckResult> {
  const today = todayIso();
  const horizonDate = addDaysIso(today, 7);

  const [overview, upcomingInsts, upcomingCheques, smsDrafts] = await Promise.all([
    getLiquidityOverview(userId).catch(() => null),
    upcomingInstallments(20, userId).catch(() => []),
    db
      .select()
      .from(cheques)
      .where(
        and(
          eq(cheques.userId, userId),
          eq(cheques.direction, "issued"),
          eq(cheques.status, "pending"),
          lte(cheques.dueDate, horizonDate),
        ),
      )
      .orderBy(asc(cheques.dueDate))
      .catch(() => []),
    listSmsDrafts(userId).catch(() => []),
  ]);

  let createdCount = 0;
  let chequeAlerts = 0;
  let installmentAlerts = 0;
  let smsDraftAlerts = 0;

  let remainingBank = overview ? Number(overview.freeBankToman || 0) : 0;
  const rate = overview && Number(overview.rateIrtPerUsd) > 0 ? Number(overview.rateIrtPerUsd) : 100_000;
  const defaultSource = overview?.stablecoinAccounts[0]?.id ?? null;
  const defaultExch = overview?.exchangeTomanAccounts[0]?.id ?? null;
  const defaultBank = overview?.bankAccounts[0]?.id ?? null;

  // 1) Overdue + upcoming issued cheques within 7 days lacking liquidity flow
  for (const c of upcomingCheques) {
    if (c.liquidityFlowId) continue;
    const amount = Number(c.amountToman || 0);
    if (amount <= 0) continue;
    const isOverdue = c.dueDate < today;
    const shortfall = Math.max(0, amount - remainingBank);
    remainingBank = Math.max(0, remainingBank - amount);
    if (shortfall <= 0 && !isOverdue) continue;

    const idempotencyKey = `proactive:cheque:${c.id}:${c.dueDate}`;
    await createAgentProposal({
      userId,
      actionType: "create_liquidity_flow",
      title: isOverdue ? `پیگیری چک سررسیدگذشته ${c.counterparty}` : `تأمین نقدینگی چک ${c.counterparty}`,
      summary: isOverdue
        ? `چک ${Math.round(amount).toLocaleString("fa-IR")} تومانی در تاریخ ${formatShortDate(c.dueDate)} سررسید گذشته و هنوز در انتظار است (کسری تجمعی: ${Math.round(shortfall).toLocaleString("fa-IR")} تومان).`
        : `چک ${Math.round(amount).toLocaleString("fa-IR")} تومانی در سررسید ${formatShortDate(c.dueDate)} نزدیک است و موجودی آزاد بانکی کسری تجمعی ${Math.round(shortfall).toLocaleString("fa-IR")} تومانی دارد.`,
      payload: {
        title: `تأمین چک ${c.counterparty}`,
        targetToman: String(Math.round(amount)),
        bankShortfallToman: String(Math.round(shortfall)),
        targetKind: "cheque",
        chequeId: c.id,
        sourceAccountId: defaultSource,
        exchangeTomanAccountId: defaultExch,
        destBankAccountId: c.accountId ?? defaultBank,
        exchangeRateToman: String(Math.round(rate)),
        plannedSellQty: rate > 0 && shortfall > 0 ? D(shortfall).div(rate).toFixed(2) : null,
      },
      impactPreview: {
        shortfallToman: Math.round(shortfall),
        dueDate: c.dueDate,
        freeBankToman: Math.round(remainingBank),
        overdue: isOverdue,
      },
      idempotencyKey,
    });
    createdCount += 1;
    chequeAlerts += 1;
  }

  // 2) Overdue + upcoming installments within 7 days exceeding remaining freeBankToman
  for (const inst of upcomingInsts) {
    if (!inst.dueDate || inst.dueDate > horizonDate) continue;
    if (inst.direction === "receivable") continue;
    const dueToman = Number(inst.dueToman ?? inst.amountToman ?? 0);
    if (dueToman <= 0) continue;

    const isOverdue = inst.dueDate < today;
    const shortfall = Math.max(0, dueToman - remainingBank);
    remainingBank = Math.max(0, remainingBank - dueToman);
    if (shortfall > 0 || isOverdue) {
      const idempotencyKey = `proactive:inst:${inst.id}:${inst.dueDate}`;
      await createAgentProposal({
        userId,
        actionType: "create_liquidity_flow",
        title: isOverdue ? `قسط معوق ${inst.debtTitle}` : `تأمین نقدینگی قسط ${inst.debtTitle}`,
        summary: isOverdue
          ? `قسط ${inst.seq} از «${inst.debtTitle}» به مبلغ ${Math.round(dueToman).toLocaleString("fa-IR")} تومان در ${formatShortDate(inst.dueDate)} سررسید گذشته است (کسری تجمعی: ${Math.round(shortfall).toLocaleString("fa-IR")} تومان).`
          : `قسط ${inst.seq} از «${inst.debtTitle}» به مبلغ ${Math.round(dueToman).toLocaleString("fa-IR")} تومان در ${formatShortDate(inst.dueDate)} سررسید می‌شود و کسری تجمعی ${Math.round(shortfall).toLocaleString("fa-IR")} تومانی دارد.`,
        payload: {
          title: `تأمین قسط ${inst.seq} ${inst.debtTitle}`,
          targetToman: String(Math.round(dueToman)),
          bankShortfallToman: String(Math.round(shortfall)),
          targetKind: "installment",
          installmentId: inst.id,
          sourceAccountId: defaultSource,
          exchangeTomanAccountId: defaultExch,
          destBankAccountId: defaultBank,
          exchangeRateToman: String(Math.round(rate)),
          plannedSellQty: rate > 0 && shortfall > 0 ? D(shortfall).div(rate).toFixed(2) : null,
        },
        impactPreview: {
          shortfallToman: Math.round(shortfall),
          dueDate: inst.dueDate,
          freeBankToman: Math.round(remainingBank),
          overdue: isOverdue,
        },
        idempotencyKey,
      });
      createdCount += 1;
      installmentAlerts += 1;
    }
  }

  // 3) Pending bank SMS drafts ready for one-tap review & approval
  for (const draft of smsDrafts.slice(0, 5)) {
    if (!draft.inboxId || !draft.suggestedAccountId || !draft.amountToman) continue;
    const idempotencyKey = `proactive:sms:${draft.inboxId}`;
    const amt = Number(draft.amountToman || 0);
    await createAgentProposal({
      userId,
      actionType: "import_bank_sms",
      title: `ثبت پیامک بانکی (${Math.round(amt).toLocaleString("fa-IR")} تومان)`,
      summary: `پیامک دریافتی از ${draft.sender || "بانک"} در تاریخ ${formatShortDate(draft.date || today)} آماده بررسی و ثبت در دفتر کل است.`,
      payload: {
        inboxId: draft.inboxId,
        source: draft.source || draft.description || "پیامک بانکی",
        type: draft.direction === "deposit" ? "income" : "expense",
        accountId: draft.suggestedAccountId,
        amountToman: String(Math.round(amt)),
        date: draft.date || today,
        description: draft.description || "تراکنش پیامک بانکی",
        expectedRate: String(Math.round(rate)),
      },
      impactPreview: {
        amountToman: Math.round(amt),
        date: draft.date || today,
        sender: draft.sender,
      },
      idempotencyKey,
    });
    createdCount += 1;
    smsDraftAlerts += 1;
  }

  return { userId, createdCount, chequeAlerts, installmentAlerts, smsDraftAlerts };
}

export async function runProactiveCheckAllUsers(): Promise<{
  checkedUsers: number;
  totalProposalsCreated: number;
  results: ProactiveCheckResult[];
}> {
  const userRows = await db
    .select({ id: users.id })
    .from(users)
    .where(isNull(users.deletedAt))
    .limit(100);

  const results: ProactiveCheckResult[] = [];
  let totalProposalsCreated = 0;

  for (const u of userRows) {
    const res = await runProactiveCheckForUser(u.id).catch(() => ({
      userId: u.id,
      createdCount: 0,
      chequeAlerts: 0,
      installmentAlerts: 0,
      smsDraftAlerts: 0,
    }));
    results.push(res);
    totalProposalsCreated += res.createdCount;
  }

  return {
    checkedUsers: results.length,
    totalProposalsCreated,
    results,
  };
}

export type ProactiveAlertSeverity = "critical" | "important" | "notable" | "info";

export type ProactiveWealthAlert = {
  key: string;
  severity: ProactiveAlertSeverity;
  domain: "liquidity" | "obligations" | "budget" | "portfolio" | "goals" | "decisions";
  title: string;
  cause: string;
  expectedTiming: string;
  financialImpactToman: number;
  recommendedAction: string;
};

export type ProactiveWealthDigest = {
  asOf: string;
  period: "daily" | "weekly" | "monthly";
  alerts: ProactiveWealthAlert[];
  counts: Record<ProactiveAlertSeverity, number>;
  summaryLine: string;
};

/**
 * Deterministic Proactive Wealth Monitor: evaluates liquidity, obligations,
 * budgets, portfolio concentration, and goal lag without calling Gemini.
 */
export async function generateProactiveWealthDigest(
  userId: string,
  period: "daily" | "weekly" | "monthly" = "daily",
): Promise<ProactiveWealthDigest> {
  const { buildFinancialSnapshot } = await import("./snapshot");
  const { reviewDueDecisions } = await import("./decisionIntelligence");
  const snap = await buildFinancialSnapshot(userId);
  const { dueReviews } = await reviewDueDecisions(userId, snap).catch(() => ({ dueReviews: [], learnedPreferences: [] }));

  const seen = new Set<string>();
  const alerts: ProactiveWealthAlert[] = [];
  const push = (a: ProactiveWealthAlert) => {
    if (seen.has(a.key)) return;
    seen.add(a.key);
    alerts.push(a);
  };

  const reachable = snap.netWorth.availableCashToman + snap.netWorth.convertibleToman;
  const shortfall30 = Math.max(0, snap.obligations.next30Toman - reachable);

  if (snap.obligations.overdue.count > 0) {
    push({
      key: `overdue:${snap.obligations.overdue.count}:${snap.obligations.overdue.toman}`,
      severity: "critical",
      domain: "obligations",
      title: `${snap.obligations.overdue.count.toLocaleString("fa-IR")} تعهد سررسیدگذشته`,
      cause: "اقساط یا چک‌های سررسیدگذشته هنوز تسویه نشده‌اند.",
      expectedTiming: "فوری (هم‌اکنون)",
      financialImpactToman: snap.obligations.overdue.toman,
      recommendedAction: "در بخش لوپ نقد یا دفترکل، تسویه تعهدات معوق را در اولویت اول قرار دهید.",
    });
  }

  if (shortfall30 > 0) {
    push({
      key: `shortfall30:${shortfall30}`,
      severity: "critical",
      domain: "liquidity",
      title: "کسری نقدینگی پیش‌بینی‌شده در ۳۰ روز آینده",
      cause: `تعهدات ۳۰ روز آینده (${snap.obligations.next30Toman.toLocaleString("fa-IR")} تومان) از کل نقدینگی در دسترس بیشتر است.`,
      expectedTiming: "تا ۳۰ روز آینده",
      financialImpactToman: shortfall30,
      recommendedAction: "برنامه‌ریزی تأمین کسری از محل درآمد پیش‌رو یا فروش کنترل‌شده دارایی.",
    });
  }

  const defMonth = snap.projection.find((p) => p.deficit);
  if (defMonth && shortfall30 === 0) {
    push({
      key: `proj-deficit:${defMonth.month}`,
      severity: "important",
      domain: "liquidity",
      title: `احتمال کسری جریان نقدینگی در ${defMonth.month}`,
      cause: "روند هزینه‌ها و تعهدات ماهانه از ورودی پیش‌بینی‌شده فراتر می‌رود.",
      expectedTiming: defMonth.month,
      financialImpactToman: Math.abs(defMonth.cumulativeToman),
      recommendedAction: "کاهش هزینه‌های اختیاری یا زمان‌بندی تبدیل دارایی دلاری پیش از سررسید.",
    });
  }

  for (const b of snap.budgets) {
    if (b.status === "over" || b.status === "at_risk") {
      push({
        key: `budget:${b.name}:${b.status}`,
        severity: b.status === "over" ? "important" : "notable",
        domain: "budget",
        title: b.status === "over" ? `عبور از سقف بودجه «${b.name}»` : `نزدیک‌شدن به سقف بودجه «${b.name}»`,
        cause: `${Math.round(b.usagePct).toLocaleString("fa-IR")}٪ بودجه مصرف شده و ${b.daysLeft.toLocaleString("fa-IR")} روز باقی مانده است.`,
        expectedTiming: `${b.daysLeft.toLocaleString("fa-IR")} روز پایانی دوره`,
        financialImpactToman: Math.max(0, b.projectedToman - b.limitToman),
        recommendedAction: "توقف هزینه‌های اختیاری این دسته یا تعدیل بودجه ماهانه.",
      });
    }
  }

  const totalAssets = Math.max(1, snap.netWorth.totalAssetsToman);
  const topAsset = snap.topAssets[0];
  if (topAsset && (topAsset.valueToman / totalAssets) * 100 >= 40) {
    const share = Math.round((topAsset.valueToman / totalAssets) * 100);
    push({
      key: `conc:${topAsset.name}`,
      severity: "important",
      domain: "portfolio",
      title: `تمرکز بالای سرمایه روی «${topAsset.name}» (${share.toLocaleString("fa-IR")}٪)`,
      cause: "بیش از ۴۰٪ کل ثروت در یک دارایی متمرکز شده است.",
      expectedTiming: "ریسک ساختاری مداوم",
      financialImpactToman: topAsset.valueToman,
      recommendedAction: "تنوع‌بخشی تدریجی با سرمایه‌گذاری‌های جدید یا بازتوازن پرتفوی.",
    });
  }

  for (const g of snap.goals.filter((x) => x.status === "active" && x.progressPct < 40).slice(0, 2)) {
    push({
      key: `goal-lag:${g.name}`,
      severity: "notable",
      domain: "goals",
      title: `عقب‌ماندگی نسبی هدف «${g.name}»`,
      cause: `تاکنون ${g.progressPct.toLocaleString("fa-IR")}٪ از هدف (${g.savedToman.toLocaleString("fa-IR")} از ${g.targetToman.toLocaleString("fa-IR")} تومان) تأمین شده است.`,
      expectedTiming: g.targetDate ?? "میان‌مدت",
      financialImpactToman: Math.max(0, g.targetToman - g.savedToman),
      recommendedAction: "بررسی تخصیص ماهانه در بخش اهداف و خانواده.",
    });
  }

  for (const rev of dueReviews.slice(0, 2)) {
    push({
      key: `decision:${rev.decision.id}`,
      severity: "notable",
      domain: "decisions",
      title: `زمان بازبینی تصمیم «${rev.decision.title}»`,
      cause: rev.readinessNote,
      expectedTiming: rev.decision.reviewDate ?? snap.asOf,
      financialImpactToman: rev.decision.amountToman ?? 0,
      recommendedAction: "نتیجه تصمیم را در بخش «تصمیم‌های مالی» ثبت یا به‌روزرسانی کنید.",
    });
  }

  if (alerts.length === 0) {
    push({
      key: "all-clear",
      severity: "info",
      domain: "liquidity",
      title: "وضعیت مالی در تعادل است",
      cause: "کسری نقدینگی، تعهد معوق یا اضافه‌مصرف بحرانی شناسایی نشد.",
      expectedTiming: snap.asOfJalali,
      financialImpactToman: reachable,
      recommendedAction: "مازاد نقدینگی ماهانه را مطابق استراتژی ثروت و اهداف بلندمدت تخصیص دهید.",
    });
  }

  const order: Record<ProactiveAlertSeverity, number> = { critical: 0, important: 1, notable: 2, info: 3 };
  alerts.sort((a, b) => order[a.severity] - order[b.severity]);

  const counts: Record<ProactiveAlertSeverity, number> = { critical: 0, important: 0, notable: 0, info: 0 };
  for (const a of alerts) counts[a.severity]++;

  const summaryLine =
    counts.critical > 0
      ? `${counts.critical.toLocaleString("fa-IR")} هشدار بحرانی و ${counts.important.toLocaleString("fa-IR")} مورد مهم نیاز به توجه دارند.`
      : counts.important > 0
        ? `${counts.important.toLocaleString("fa-IR")} مورد مهم در وضعیت مالی شما شناسایی شد.`
        : "هیچ هشدار بحرانی یا فوری در وضعیت مالی شما وجود ندارد.";

  return { asOf: snap.asOf, period, alerts, counts, summaryLine };
}
