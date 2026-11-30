"use server";

import { revalidatePath } from "next/cache";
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
import { checkBudgetRegistration } from "@/features/assistant/purchaseAdvisor";
import {
  deleteConversation,
  deleteMemory,
  getMessageMeta,
  listConversations,
  listMemories,
  listMessages,
  renameConversation,
  setMessageMeta,
  updateMemory,
  type ConversationSummary,
  type Memory,
  type StoredMessage,
} from "@/features/assistant/store";
import { validateRecategorization } from "@/features/assistant/tools";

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
