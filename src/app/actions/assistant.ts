"use server";

import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { budgetItems, budgets, journalEntries, plannedTransactions, purchaseDecisions } from "@/db/schema";
import { getSetupReadyUser } from "@/lib/authGuard";
import { recordAuditEvent } from "@/lib/audit";
import { addMonthsIso, todayIso } from "@/lib/format";
import { normalizeTag } from "@/features/tags/normalize";
import { setEmploymentProfile, type EmploymentStatus } from "@/features/preferences/service";
import { generateInsight } from "@/features/assistant/chat";
import { AssistantError, classifyGeminiError } from "@/features/assistant/gemini";
import { buildFinancialSnapshot, invalidateSnapshot } from "@/features/assistant/snapshot";
import { checkBudgetRegistration, evaluatePurchase, type PurchaseUrgency } from "@/features/assistant/purchaseAdvisor";
import { decideAgentProposal, listPendingAgentProposals } from "@/features/assistant/proposals";
import {
  appendMessage,
  createConversation,
  deleteConversation,
  deleteMemory,
  getConversation,
  getMessageMeta,
  listConversations,
  listMemories,
  listMessages,
  renameConversation,
  setMessageMeta,
  updateMemory,
  type AgentProposalMeta,
  type ConversationSummary,
  type Memory,
  type PurchaseCardMeta,
  type StoredMessage,
} from "@/features/assistant/store";
import { lookupCommodityHistory, validateRecategorization } from "@/features/assistant/tools";
import {
  compareFinancialScenarios,
  deleteSavedScenario,
  saveScenario,
  updateSavedScenario,
  type SavedScenarioRow,
  type ScenarioInput,
  type ScenarioResult,
} from "@/features/assistant/scenarioStudio";
import {
  createFinancialDecision,
  deleteFinancialDecision,
  updateFinancialDecision,
  updateFinancialDecisionOutcome,
  type DecisionCategory,
  type FinancialDecisionRecord,
} from "@/features/assistant/decisionIntelligence";
import {
  computeDebtOptimization,
  computeMonthlyWealthReview,
  computeSmartFinancingOptions,
  type DebtOptimizationReport,
  type MonthlyWealthReviewReport,
  type SmartFinancingReport,
} from "@/features/assistant/wealthEngine";

/**
 * دستیار هوشمند — conversation management and explicit user-approved actions:
 *  • moving a transaction to another category («اعمال»);
 *  • adding an evaluated purchase to budgets & planned cash flow or saving it
 *    as a deferred decision (never posts to the ledger automatically).
 */

type Result<T = undefined> = { ok: true; data: T; message?: string } | { ok: false; message: string };

async function signedIn() {
  try {
    return (await getSetupReadyUser()) ?? null;
  } catch {
    return null;
  }
}
const LOGIN = "برای استفاده از دستیار وارد شوید.";
const uuid = z.uuid();

export async function listConversationsAction(): Promise<Result<ConversationSummary[]>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  return { ok: true, data: await listConversations(user.id) };
}

export async function loadConversationAction(conversationId: string): Promise<Result<StoredMessage[]>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(conversationId).success) return { ok: false, message: "گفتگو معتبر نیست." };
  return { ok: true, data: await listMessages(user.id, conversationId) };
}

export async function renameConversationAction(conversationId: string, title: string): Promise<Result> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(conversationId).success) return { ok: false, message: "گفتگو معتبر نیست." };
  await renameConversation(user.id, conversationId, String(title ?? ""));
  return { ok: true, data: undefined };
}

export async function deleteConversationAction(conversationId: string): Promise<Result> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(conversationId).success) return { ok: false, message: "گفتگو معتبر نیست." };
  await deleteConversation(user.id, conversationId);
  return { ok: true, data: undefined, message: "گفتگو حذف شد." };
}

export async function listMemoriesAction(): Promise<Result<Memory[]>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  return { ok: true, data: await listMemories(user.id) };
}

export async function updateMemoryAction(id: string, content: string): Promise<Result> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(id).success) return { ok: false, message: "یادداشت معتبر نیست." };
  await updateMemory(user.id, id, String(content ?? ""));
  return { ok: true, data: undefined };
}

export async function deleteMemoryAction(id: string): Promise<Result> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(id).success) return { ok: false, message: "یادداشت معتبر نیست." };
  await deleteMemory(user.id, id);
  return { ok: true, data: undefined };
}

/** Decide a recorded suggestion: apply (changes the transaction's category) or dismiss. */
export async function decideProposalAction(messageId: string, proposalId: string, decision: "apply" | "dismiss"): Promise<Result> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(messageId).success || !uuid.safeParse(proposalId).success) return { ok: false, message: "پیشنهاد معتبر نیست." };
  const stored = await getMessageMeta(user.id, messageId);
  const proposal = stored?.meta.proposals?.find((p) => p.id === proposalId);
  if (!stored || !proposal) return { ok: false, message: "پیشنهاد پیدا نشد." };
  if (proposal.status !== "pending") return { ok: false, message: "این پیشنهاد قبلاً بررسی شده است." };

  if (decision === "apply") {
    const v = await validateRecategorization(user.id, proposal.entryId, proposal.toCategoryId);
    if (!v.ok) return { ok: false, message: "این پیشنهاد دیگر قابل اعمال نیست (تراکنش یا دسته تغییر کرده است)." };
    await db
      .update(journalEntries)
      .set({ categoryId: proposal.toCategoryId })
      .where(and(eq(journalEntries.id, proposal.entryId), eq(journalEntries.userId, user.id)));
    await recordAuditEvent({
      action: "ENTRY_RECATEGORIZED",
      entityType: "journal_entry",
      entityId: proposal.entryId,
      userId: user.id,
      before: { categoryId: v.entry.categoryId },
      after: { categoryId: proposal.toCategoryId },
      metadata: { source: "assistant", confidence: proposal.confidence },
    });
    invalidateSnapshot(user.id);
    for (const p of ["/transactions", "/cash-flow", "/budgets", "/reports", "/insights", "/assistant"]) revalidatePath(p);
  }
  const proposals = (stored.meta.proposals ?? []).map((p) => (p.id === proposalId ? { ...p, status: decision === "apply" ? ("applied" as const) : ("dismissed" as const) } : p));
  await setMessageMeta(user.id, messageId, { ...stored.meta, proposals });
  return { ok: true, data: undefined, message: decision === "apply" ? `دسته به «${proposal.toCategoryName}» تغییر کرد.` : "پیشنهاد کنار گذاشته شد." };
}

export async function generateInsightAction(force = false): Promise<Result<{ content: string; createdAt: string; cached: boolean }>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  try {
    return { ok: true, data: await generateInsight(user.id, { force: Boolean(force) }) };
  } catch (e) {
    const err = e instanceof AssistantError ? e : classifyGeminiError(e);
    if (err.code === "unknown") console.error("[assistant] insight failed:", e instanceof Error ? e.message.slice(0, 200) : "error");
    return { ok: false, message: err.message };
  }
}

/**
 * Explicit user-confirmed action from a Purchase Advisor card:
 *  - mode 'defer': saves as a pending/deferred purchase decision without touching budgets, cashflow, or ledger.
 *  - mode 'budget_and_plan': checks duplicates first, then creates a budget (or budget_item) + planned_transaction
 *    and links them to purchase_decisions so nothing is double-recorded.
 */
export async function applyPurchaseDecisionAction(input: {
  messageId: string;
  cardId: string;
  mode: "defer" | "budget_and_plan";
  plannedDate?: string | null;
  targetBudgetId?: string | null;
  customAmountToman?: number | null;
}): Promise<Result<{ status: "budgeted" | "deferred"; decisionId: string }>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(input.messageId).success || !uuid.safeParse(input.cardId).success) {
    return { ok: false, message: "شناسه‌ی پیشنهاد معتبر نیست." };
  }

  const stored = await getMessageMeta(user.id, input.messageId);
  const card = stored?.meta.purchaseCards?.find((c) => c.id === input.cardId);
  if (!stored || !card) return { ok: false, message: "کارت تحلیل خرید پیدا نشد." };

  const res = card.result;
  const amount = Math.round(input.customAmountToman && input.customAmountToman > 0 ? input.customAmountToman : res.estimatedToman ?? 0);
  const today = todayIso();
  const plannedDate = input.plannedDate && /^\d{4}-\d{2}-\d{2}$/.test(input.plannedDate) ? input.plannedDate : addMonthsIso(today, 1);
  const primaryStableStep = res.fundingPlan.steps.find((st) => st.isStablecoinSale) ?? res.fundingPlan.steps[0] ?? null;
  const sourceAccountId = primaryStableStep && uuid.safeParse(primaryStableStep.accountId).success ? primaryStableStep.accountId : null;

  if (input.mode === "defer") {
    const [saved] = await db
      .insert(purchaseDecisions)
      .values({
        userId: user.id,
        title: res.title.slice(0, 120),
        estimatedToman: String(Math.max(0, amount)),
        urgency: res.urgency,
        categoryName: res.suggestedCategory,
        reason: res.reason,
        status: "deferred",
        verdict: res.verdict,
        confidence: res.dataHealth.confidence,
        plannedDate,
        recommendedSourceAccountId: sourceAccountId,
        recommendedAssetSymbol: primaryStableStep?.symbol ?? null,
        recommendedSellQty: primaryStableStep?.isStablecoinSale ? String(primaryStableStep.useQty) : null,
        analysisJson: { verdict: res.verdict, verdictLabel: res.verdictLabel, summary: res.summaryParagraph },
      })
      .returning({ id: purchaseDecisions.id });

    const nextCards = (stored.meta.purchaseCards ?? []).map((c) =>
      c.id === input.cardId ? { ...c, actionStatus: "deferred" as const, decisionId: saved.id } : c,
    );
    await setMessageMeta(user.id, input.messageId, { ...stored.meta, purchaseCards: nextCards });
    invalidateSnapshot(user.id);
    revalidatePath("/assistant");
    return {
      ok: true,
      data: { status: "deferred", decisionId: saved.id },
      message: `«${res.title}» بدون ثبت هزینه، به‌عنوان خرید در انتظار تصمیم ذخیره شد.`,
    };
  }

  if (amount <= 0) return { ok: false, message: "برای ثبت در بودجه، مبلغ خرید باید بیشتر از صفر باشد." };

  const freshSnap = await buildFinancialSnapshot(user.id, { fresh: true });
  const dup = checkBudgetRegistration(res.title, freshSnap);
  if (dup.alreadyRegistered) {
    return { ok: false, message: dup.note };
  }

  const tag = normalizeTag(res.title.replace(/\s+/g, "_").slice(0, 32)) ?? "خرید_جدید";
  let linkedBudgetId: string | null = null;
  let linkedBudgetItemId: string | null = null;

  if (input.targetBudgetId && uuid.safeParse(input.targetBudgetId).success) {
    const [existingBudget] = await db
      .select({ id: budgets.id, tag: budgets.tag })
      .from(budgets)
      .where(and(eq(budgets.id, input.targetBudgetId), eq(budgets.userId, user.id), isNull(budgets.deletedAt)))
      .limit(1);
    if (existingBudget?.tag) {
      const [item] = await db
        .insert(budgetItems)
        .values({
          budgetId: existingBudget.id,
          title: res.title.slice(0, 60),
          amountToman: String(amount),
          tag,
          sort: 99,
        })
        .returning({ id: budgetItems.id });
      linkedBudgetId = existingBudget.id;
      linkedBudgetItemId = item.id;
    }
  }

  if (!linkedBudgetId) {
    const [newBudget] = await db
      .insert(budgets)
      .values({
        userId: user.id,
        name: res.title.slice(0, 80),
        tag,
        amountBase: String(amount),
        periodStart: today,
        periodEnd: plannedDate > today ? plannedDate : addMonthsIso(today, 1),
        template: "custom",
      })
      .returning({ id: budgets.id });
    linkedBudgetId = newBudget.id;
  }

  const [planned] = await db
    .insert(plannedTransactions)
    .values({
      userId: user.id,
      title: `خرید ${res.title}`.slice(0, 120),
      plannedDate,
      direction: "outflow",
      amountBase: String(amount),
      fromAccountId: sourceAccountId,
      recurrence: "none",
      status: "pending",
      note: `ثبت‌شده با تأیید کاربر از مشاور خرید (${res.suggestedCategory})`,
    })
    .returning({ id: plannedTransactions.id });

  const [saved] = await db
    .insert(purchaseDecisions)
    .values({
      userId: user.id,
      title: res.title.slice(0, 120),
      estimatedToman: String(amount),
      urgency: res.urgency,
      categoryName: res.suggestedCategory,
      reason: res.reason,
      status: "budgeted",
      verdict: res.verdict,
      confidence: res.dataHealth.confidence,
      plannedDate,
      recommendedSourceAccountId: sourceAccountId,
      recommendedAssetSymbol: primaryStableStep?.symbol ?? null,
      recommendedSellQty: primaryStableStep?.isStablecoinSale ? String(primaryStableStep.useQty) : null,
      linkedBudgetId,
      linkedBudgetItemId,
      linkedPlannedTxId: planned.id,
      analysisJson: { verdict: res.verdict, verdictLabel: res.verdictLabel, summary: res.summaryParagraph },
    })
    .returning({ id: purchaseDecisions.id });

  await recordAuditEvent({
    action: "PURCHASE_DECISION_BUDGETED",
    entityType: "purchase_decision",
    entityId: saved.id,
    userId: user.id,
    after: { title: res.title, amount, plannedDate, linkedBudgetId, linkedBudgetItemId, plannedTxId: planned.id },
    metadata: { source: "assistant_purchase_advisor" },
  });

  const nextCards = (stored.meta.purchaseCards ?? []).map((c) =>
    c.id === input.cardId ? { ...c, actionStatus: "budgeted" as const, decisionId: saved.id } : c,
  );
  await setMessageMeta(user.id, input.messageId, { ...stored.meta, purchaseCards: nextCards });
  invalidateSnapshot(user.id);
  for (const p of ["/assistant", "/budgets", "/planning"]) revalidatePath(p);

  return {
    ok: true,
    data: { status: "budgeted", decisionId: saved.id },
    message: `«${res.title}» در بودجه و برنامه‌ی جریان نقدی (${plannedDate}) ثبت شد.`,
  };
}

export async function updateEmploymentProfileAction(input: {
  status: EmploymentStatus;
  activeMonthlyIncomeToman?: number | null;
}): Promise<Result> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  await setEmploymentProfile(user.id, input);
  invalidateSnapshot(user.id);
  revalidatePath("/assistant");
  return { ok: true, data: undefined, message: "وضعیت اشتغال و درآمد فعال به‌روزرسانی شد." };
}

/**
 * Instant, 100% deterministic Quick Purchase Advisor action.
 * Runs directly against live FinancialSnapshot + evaluatePurchase without
 * waiting on Gemini so it answers in <1 s with zero timeout or hallucination.
 */
export async function quickEvaluatePurchaseAction(input: {
  conversationId?: string | null;
  title: string;
  estimatedToman?: number | null;
  urgency?: PurchaseUrgency;
  reason?: string | null;
}): Promise<
  Result<{
    conversationId: string;
    conversationTitle: string;
    userMessage: StoredMessage;
    modelMessage: StoredMessage;
  }>
> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  const cleanTitle = String(input.title ?? "").trim().slice(0, 120);
  if (!cleanTitle) return { ok: false, message: "لطفاً نام کالا را وارد کنید." };

  const amount = input.estimatedToman != null && Number.isFinite(Number(input.estimatedToman)) && Number(input.estimatedToman) > 0
    ? Math.round(Number(input.estimatedToman))
    : null;
  const urgency: PurchaseUrgency = (["critical", "high", "medium", "low"] as const).includes(input.urgency as PurchaseUrgency)
    ? (input.urgency as PurchaseUrgency)
    : "medium";

  const urgencyFa =
    urgency === "critical"
      ? "بسیار فوری (وسیله فعلی خراب شده)"
      : urgency === "high"
        ? "ضروری"
        : urgency === "low"
          ? "اختیاری"
          : "متوسط (قابل زمان‌بندی)";

  const userText = amount != null
    ? `بررسی سریع خرید «${cleanTitle}» — مبلغ تقریبی: ${amount.toLocaleString("fa-IR")} تومان · فوریت: ${urgencyFa}`
    : `بررسی سریع خرید «${cleanTitle}» — مبلغ نامشخص · فوریت: ${urgencyFa}`;

  let conversationId = input.conversationId && uuid.safeParse(input.conversationId).success ? input.conversationId : null;
  let conversationTitle = `مشاوره خرید: ${cleanTitle}`.slice(0, 60);
  if (conversationId) {
    const conv = await getConversation(user.id, conversationId);
    if (conv) conversationTitle = conv.title;
    else conversationId = null;
  }
  if (!conversationId) {
    conversationId = await createConversation(user.id, conversationTitle);
  }

  const snapshot = await buildFinancialSnapshot(user.id, { fresh: true });

  const commodityHistory = await lookupCommodityHistory(user.id, cleanTitle);
  const result = evaluatePurchase(
    {
      title: cleanTitle,
      estimatedToman: amount,
      urgency,
      reason: input.reason ?? null,
      currentItemBroken: urgency === "critical",
      commodityHistory,
    },
    snapshot,
  );

  const card: PurchaseCardMeta = {
    id: crypto.randomUUID(),
    actionStatus: "idle",
    result,
  };

  const suggestions = amount != null
    ? [
        `اگر «${cleanTitle}» را با قیمت ارزان‌تر یا قسطی بخرم چه تغییری در نقدینگی‌ام ایجاد می‌شود؟`,
        `آیا فروش USDT/USDC برای خرید «${cleanTitle}» با توجه به تعهدات ماه‌های آینده منطقی است؟`,
      ]
    : [
        `قیمت «${cleanTitle}» حدود ۳۰ میلیون تومان است، دوباره بررسی کن.`,
        `برای خرید «${cleanTitle}» چه سقف قیمتی به نقدینگی من فشار نمی‌آورد؟`,
      ];

  const userMsgId = await appendMessage(user.id, conversationId, "user", userText);
  const modelMsgId = await appendMessage(user.id, conversationId, "model", result.summaryParagraph, {
    purchaseCards: [card],
    suggestions,
    model: "مشاور خرید قطعی",
  });

  const nowIso = new Date().toISOString();
  return {
    ok: true,
    data: {
      conversationId,
      conversationTitle,
      userMessage: { id: userMsgId, role: "user", content: userText, meta: {}, createdAt: nowIso },
      modelMessage: {
        id: modelMsgId,
        role: "model",
        content: result.summaryParagraph,
        meta: { purchaseCards: [card], suggestions, model: "مشاور خرید قطعی" },
        createdAt: nowIso,
      },
    },
  };
}

export async function listPendingAgentProposalsAction(): Promise<Result<AgentProposalMeta[]>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  const items = await listPendingAgentProposals(user.id);
  return { ok: true, data: items };
}

export async function decideAgentProposalAction(
  proposalId: string,
  decision: "approve" | "reject",
): Promise<Result<AgentProposalMeta>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(proposalId).success) return { ok: false, message: "شناسه‌ی پیشنهاد معتبر نیست." };
  try {
    const proposal = await decideAgentProposal(user.id, proposalId, decision);
    if (proposal.status === "failed") {
      return { ok: false, message: proposal.executionError || "خطا در اجرای اقدام پیشنهادی." };
    }
    if (decision === "approve") {
      invalidateSnapshot(user.id);
      for (const p of ["/assistant", "/liquidity", "/budgets", "/debts", "/cheques", "/transactions", "/"]) {
        revalidatePath(p);
      }
    }
    const message =
      decision === "approve"
        ? `اقدام «${proposal.title}» با موفقیت اجرا و ثبت شد.`
        : `پیشنهاد «${proposal.title}» رد شد.`;
    return { ok: true, data: proposal, message };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در بررسی پیشنهاد." };
  }
}

export async function saveScenarioAction(
  input: ScenarioInput & { description?: string | null },
): Promise<Result<SavedScenarioRow>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!input.title?.trim()) return { ok: false, message: "عنوان سناریو الزامی است." };
  const snapshot = await buildFinancialSnapshot(user.id, { fresh: true });
  const saved = await saveScenario(user.id, snapshot, input);
  revalidatePath("/assistant");
  return { ok: true, data: saved, message: `سناریوی «${saved.title}» ذخیره شد.` };
}

export async function updateScenarioAction(
  id: string,
  input: ScenarioInput & { description?: string | null },
): Promise<Result<SavedScenarioRow>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(id).success) return { ok: false, message: "شناسه‌ی سناریو معتبر نیست." };
  if (!input.title?.trim()) return { ok: false, message: "عنوان سناریو الزامی است." };
  try {
    const snapshot = await buildFinancialSnapshot(user.id, { fresh: true });
    const updated = await updateSavedScenario(user.id, id, snapshot, input);
    revalidatePath("/assistant");
    return { ok: true, data: updated, message: `سناریوی «${updated.title}» ویرایش شد.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ویرایش سناریو." };
  }
}

export async function deleteScenarioAction(id: string): Promise<Result> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(id).success) return { ok: false, message: "شناسه‌ی سناریو معتبر نیست." };
  await deleteSavedScenario(user.id, id);
  revalidatePath("/assistant");
  return { ok: true, data: undefined, message: "سناریو حذف شد." };
}

export async function compareScenariosAction(scenarios?: ScenarioInput[]): Promise<
  Result<{
    scenarios: ScenarioResult[];
    bestNetWorthTitle: string;
    safestLiquidityTitle: string;
  }>
> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  const snapshot = await buildFinancialSnapshot(user.id, { fresh: true });
  return { ok: true, data: compareFinancialScenarios(snapshot, scenarios) };
}

export async function createFinancialDecisionAction(input: {
  title: string;
  category: DecisionCategory;
  optionsConsidered?: string[];
  chosenOption: string;
  reason: string;
  amountToman?: number | null;
  assetSymbol?: string | null;
  expectedOutcome: string;
  reviewDate?: string | null;
  status?: "active" | "executed" | "deferred";
}): Promise<Result<FinancialDecisionRecord>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!input.title?.trim() || !input.chosenOption?.trim() || !input.expectedOutcome?.trim()) {
    return { ok: false, message: "عنوان، گزینه انتخابی و نتیجه مورد انتظار الزامی هستند." };
  }
  const snapshot = await buildFinancialSnapshot(user.id, { fresh: true });
  const record = await createFinancialDecision(user.id, snapshot, input);
  revalidatePath("/assistant");
  return { ok: true, data: record, message: `تصمیم «${record.title}» در حافظه تصمیم‌گیری ثبت شد.` };
}

export async function updateDecisionAction(
  decisionId: string,
  input: {
    title?: string;
    category?: DecisionCategory;
    chosenOption?: string;
    reason?: string;
    expectedOutcome?: string;
    amountToman?: number | null;
    status?: FinancialDecisionRecord["status"];
  },
): Promise<Result<FinancialDecisionRecord>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(decisionId).success) return { ok: false, message: "شناسه‌ی تصمیم معتبر نیست." };
  try {
    const updated = await updateFinancialDecision(user.id, decisionId, input);
    revalidatePath("/assistant");
    return { ok: true, data: updated, message: `تصمیم «${updated.title}» ویرایش شد.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ویرایش تصمیم." };
  }
}

export async function deleteDecisionAction(decisionId: string): Promise<Result> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(decisionId).success) return { ok: false, message: "شناسه‌ی تصمیم معتبر نیست." };
  await deleteFinancialDecision(user.id, decisionId);
  revalidatePath("/assistant");
  return { ok: true, data: undefined, message: "تصمیم حذف شد." };
}

export async function updateDecisionOutcomeAction(
  decisionId: string,
  input: {
    status?: FinancialDecisionRecord["status"];
    actualOutcome?: string;
    outcomeVarianceNote?: string;
    wasAsExpected?: "yes" | "partial" | "no" | "unknown";
  },
): Promise<Result<FinancialDecisionRecord>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  if (!uuid.safeParse(decisionId).success) return { ok: false, message: "شناسه‌ی تصمیم معتبر نیست." };
  try {
    const updated = await updateFinancialDecisionOutcome(user.id, decisionId, input);
    revalidatePath("/assistant");
    return { ok: true, data: updated, message: "نتیجه واقعی تصمیم ثبت شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در به‌روزرسانی تصمیم." };
  }
}

export async function recalculateDebtOptimizationAction(
  extraMonthlyPaymentToman: number,
): Promise<Result<DebtOptimizationReport>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  const snapshot = await buildFinancialSnapshot(user.id, { fresh: true });
  const extra = Math.max(0, Math.round(Number(extraMonthlyPaymentToman) || 0));
  return { ok: true, data: computeDebtOptimization(snapshot, extra) };
}

export async function recalculateSmartFinancingAction(input: {
  title?: string;
  amountToman: number;
  downPaymentToman?: number;
  installmentMonths?: number;
  annualInterestPct?: number;
}): Promise<Result<SmartFinancingReport>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  const amount = Math.max(1_000_000, Math.round(Number(input.amountToman) || 50_000_000));
  const snapshot = await buildFinancialSnapshot(user.id, { fresh: true });
  return {
    ok: true,
    data: computeSmartFinancingOptions(snapshot, {
      title: input.title?.trim() || `تأمین مالی ${amount.toLocaleString("fa-IR")} تومان`,
      amountToman: amount,
      downPaymentToman: input.downPaymentToman != null ? Math.max(0, Math.round(Number(input.downPaymentToman))) : undefined,
      installmentMonths: input.installmentMonths != null ? Math.max(1, Math.min(60, Math.round(Number(input.installmentMonths)))) : undefined,
      annualInterestPct: input.annualInterestPct != null ? Math.max(0, Math.min(100, Number(input.annualInterestPct))) : undefined,
    }),
  };
}

export async function getMonthlyWealthReviewAction(
  monthStart?: string,
): Promise<Result<MonthlyWealthReviewReport>> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: LOGIN };
  const snapshot = await buildFinancialSnapshot(user.id, { fresh: true });
  const report = await computeMonthlyWealthReview(user.id, snapshot, monthStart);
  return { ok: true, data: report };
}
