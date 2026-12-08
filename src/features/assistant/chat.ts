import type { Content, GenerateContentResponseUsageMetadata, Part } from "@google/genai";
import { checkRateLimit } from "@/lib/rateLimit";
import { AssistantError, attemptSignal, classifyGeminiError, getAssistantConfig, getGeminiClient, markModelUnavailable, shouldFallBack, thinkingConfigFor, usableModels } from "./gemini";
import { buildSystemInstruction, INSIGHT_PROMPT, splitFollowups } from "./prompt";
import { buildFinancialSnapshot, snapshotHash } from "./snapshot";
import { detectWealthIntent } from "./orchestrator";
import { reviewDueDecisions } from "./decisionIntelligence";
import {
  appendMessage,
  createConversation,
  getCachedInsight,
  getConversation,
  listMemories,
  listMessages,
  saveInsight,
  truncateFrom,
  type AgentProposalMeta,
  type PurchaseCardMeta,
  type RecategorizeProposal,
} from "./store";
import { runTool, TOOL_DECLARATIONS, type ToolContext } from "./tools";

export type ChatEvent =
  | { type: "meta"; conversationId: string; title: string }
  | { type: "status"; label: string }
  | { type: "text"; delta: string }
  /** A model failed mid-answer and the next one starts over: replace the streamed text with `content`. */
  | { type: "reset"; content: string }
  | { type: "done"; messageId: string; model: string; content: string; suggestions: string[]; proposals: RecategorizeProposal[]; purchaseCards: PurchaseCardMeta[]; actionProposals: AgentProposalMeta[]; memoryChanged: boolean }
  | { type: "error"; code: string; message: string };

export const MAX_MESSAGE_CHARS = 4000;
const HISTORY_MESSAGES = 16;
const HISTORY_CHARS_EACH = 3500;
const MAX_TOOL_ROUNDS = 6;
/** Whole-turn budget, inside the route's 60 s maxDuration with room to save the answer. */
const TURN_BUDGET_MS = 54_000;
const MIN_ATTEMPT_MS = 8_000;

/** Silence allowed for the next attempt: the per-model limit, cut to what is left of the turn. */
function attemptBudget(deadline: number, perModel: number): number {
  const left = deadline - Date.now();
  if (left < MIN_ATTEMPT_MS) throw new AssistantError("timeout", 504);
  return Math.min(perModel, left);
}

const TOOL_STATUS: Record<string, string> = {
  search_transactions: "در حال بررسی تراکنش‌ها…",
  get_category_history: "در حال مقایسه‌ی هزینه‌ها در ماه‌های گذشته…",
  get_installment_schedule: "در حال بررسی تقویم اقساط…",
  list_categories: "در حال خواندن دسته‌بندی‌ها…",
  propose_recategorization: "در حال آماده کردن پیشنهاد دسته‌بندی…",
  save_memory: "در حال به خاطر سپردن…",
  delete_memory: "در حال به‌روز کردن یادداشت‌ها…",
  evaluate_purchase: "در حال تحلیل نقدینگی، بودجه و منابع تأمین خرید…",
  update_employment_status: "در حال به‌روزرسانی وضعیت اشتغال و درآمد…",
  list_saved_purchases: "در حال خواندن خریدهای ذخیره‌شده…",
  get_liquidity_flows: "در حال بررسی جریان‌های نقدینگی و موجودی آزاد…",
  get_purchase_cases: "در حال بررسی پرونده‌های خرید و اقساط…",
  list_cheques: "در حال بررسی دفتر چک صیادی…",
  get_debts_and_deposits: "در حال بررسی جزئیات بدهی‌ها و سپرده‌ها…",
  list_pending_sms_drafts: "در حال بررسی پیش‌نویس‌های پیامک بانکی…",
  get_portfolio_analytics: "در حال بررسی تحلیل ریسک و بازدهی سبد دارایی…",
  list_accounts: "در حال خواندن لیست حساب‌ها و کیف‌پول‌ها…",
  get_recurring_payments: "در حال بررسی پرداخت‌های تکراری و اشتراک‌ها…",
  get_reconciliation_status: "در حال بررسی مغایرت‌های بانکی…",
  get_inflation_summary: "در حال بررسی ردیاب تورم شخصی…",
  get_physical_assets: "در حال بررسی جزئیات املاک و خودروها…",
  get_market_rates: "در حال خواندن نرخ لحظه‌ای ارز، طلا و رمزارز…",
  update_financial_profile: "در حال به‌روزرسانی پروفایل مالی ساختاریافته…",
  simulate_what_if: "در حال شبیه‌سازی سناریوی مالی…",
  propose_financial_action: "در حال آماده کردن پیشنهاد عملیات مالی (نیازمند تأیید شما)…",
  get_wealth_strategy: "در حال تحلیل استراتژی جامع ثروت و تخصیص سرمایه…",
  get_advanced_portfolio_intelligence: "در حال بررسی بازدهی دلاری و تومانی پرتفوی…",
  optimize_debt_repayment: "در حال مقایسه ۵ استراتژی بهینه‌سازی بدهی…",
  compare_financing_options: "در حال مقایسه ۶ روش تأمین مالی…",
  compare_financial_scenarios: "در حال شبیه‌سازی و مقایسه سناریوها…",
  analyze_goal_funding: "در حال بهینه‌سازی تأمین اهداف و صندوق‌های خانواده…",
  generate_monthly_wealth_review: "در حال تدوین گزارش جامع ماهانه ثروت…",
  manage_financial_decision: "در حال بررسی حافظه تصمیم‌های مالی…",
};

function summarizeMessageMeta(meta: {
  proposals?: RecategorizeProposal[];
  purchaseCards?: PurchaseCardMeta[];
  actionProposals?: AgentProposalMeta[];
}): string {
  const parts: string[] = [];
  if (meta.purchaseCards?.length) {
    parts.push(
      meta.purchaseCards
        .map((c) => `[کارت خرید: «${c.result.title}» — نتیجه: ${c.result.verdictLabel}، وضعیت: ${c.actionStatus}]`)
        .join(" "),
    );
  }
  if (meta.actionProposals?.length) {
    parts.push(
      meta.actionProposals
        .map((a) => `[پیشنهاد اقدام (${a.actionType}): «${a.title}» — وضعیت: ${a.status}]`)
        .join(" "),
    );
  }
  if (meta.proposals?.length) {
    const applied = meta.proposals.filter((p) => p.status === "applied").length;
    const pending = meta.proposals.filter((p) => p.status === "pending").length;
    parts.push(`[پیشنهادهای دسته‌بندی: ${meta.proposals.length} مورد (${applied} اعمال‌شده، ${pending} در انتظار)]`);
  }
  return parts.length ? `\n\n${parts.join(" ")}` : "";
}

function runSelfCritique(answer: string, ctx: ToolContext): string {
  const notes: string[] = [];
  const hasPendingActions = (ctx.actionProposals?.length ?? 0) > 0;
  const hasPendingRecat = ctx.proposals.some((p) => p.status === "pending");
  if (hasPendingActions) {
    const hasMention = /تأیید|تایید|کارت|پیشنهاد/.test(answer);
    const falseClaim = /(?:ثبت|اعمال|اجرا|پرداخت)\s*شد/.test(answer) && !/تأیید|تایید/.test(answer);
    if (!hasMention || falseClaim) {
      notes.push("💡 **یادآوری تأیید:** کارت پیشنهاد اقدام مالی در پایین پیام قرار داده شد و تا زمان تأیید شما هیچ تغییری در دفترکل ثبت نمی‌شود.");
    }
  } else if (hasPendingRecat && /(?:تغییر|اصلاح|اعمال)\s*شد/.test(answer) && !/تأیید|تایید/.test(answer)) {
    notes.push("💡 **یادآوری تأیید:** تغییر دسته‌بندی تنها پس از کلیک روی دکمه «اعمال» انجام می‌شود.");
  }
  const latestCard = ctx.purchaseCards?.[ctx.purchaseCards.length - 1];
  if (latestCard) {
    const r = latestCard.result;
    if ((r.verdict === "do_not_buy" || r.verdict === "defer") && r.fundingPlan.shortfallToman > 0 && !/کسری|کمبود|تبدیل/.test(answer)) {
      notes.push(
        `⚠️ **نکته خودنقدی:** برای این خرید حدود ${r.fundingPlan.shortfallToman.toLocaleString("fa-IR")} تومان کسری نقدینگی بانکی وجود دارد که در کارت مشاور خرید لحاظ شده است.`,
      );
    }
  }
  return notes.length ? `${answer}\n\n${notes.join("\n")}` : answer;
}

/**
 * Thought signatures are bound to the model that produced them. When a later
 * round of the same turn runs on a different model, the documented
 * placeholder tells Gemini not to validate the foreign ones.
 */
function neutralizeSignatures(contents: Content[]): Content[] {
  return contents.map((c) =>
    c.role === "model" && c.parts?.some((p) => p.thoughtSignature)
      ? { ...c, parts: c.parts.map((p) => (p.thoughtSignature ? { ...p, thoughtSignature: "skip_thought_signature_validator" } : p)) }
      : c,
  );
}

/** Per-user request budget: protects the key's quota from a runaway client. */
async function enforceLimits(userId: string) {
  const minute = await checkRateLimit(`assistant:m:${userId}`, 10, 60);
  if (!minute.ok) throw new AssistantError("rate_limited", 429);
  const day = await checkRateLimit(`assistant:d:${userId}`, 200, 86_400);
  if (!day.ok) throw new AssistantError("quota", 429);
}

/**
 * One chat turn, as a stream of events. The user's message is stored before
 * the model is called (so it survives a failure); the answer is stored when it
 * is complete. Financial data is read fresh for every turn.
 */
export async function* runChatTurn(input: {
  userId: string;
  conversationId?: string | null;
  message: string;
  /** Optional receipt/SMS screenshot attached by the user. */
  image?: { mimeType: "image/jpeg" | "image/png" | "image/webp"; data: string } | null;
  /** Edit-and-resend: replace this user message and everything after it. */
  editMessageId?: string | null;
  signal?: AbortSignal;
}): AsyncGenerator<ChatEvent> {
  const { userId } = input;
  const message = input.message.trim();
  const deadline = Date.now() + TURN_BUDGET_MS;
  try {
    if (!message && !input.image) throw new AssistantError("unknown", 400);
    const config = getAssistantConfig();
    if (!config.configured) throw new AssistantError("not_configured", 503);
    await enforceLimits(userId);

    let conversationId = input.conversationId ?? null;
    let title = "";
    if (conversationId) {
      const conv = await getConversation(userId, conversationId);
      if (!conv) {
        yield { type: "error", code: "not_found", message: "این گفتگو پیدا نشد." };
        return;
      }
      title = conv.title;
      if (input.editMessageId) await truncateFrom(userId, conversationId, input.editMessageId);
    } else {
      conversationId = await createConversation(userId, message || "تحلیل تصویر");
      title = (message || "تحلیل تصویر").slice(0, 60);
    }
    yield { type: "meta", conversationId, title };

    const history = await listMessages(userId, conversationId, HISTORY_MESSAGES);
    const storedUserText = input.image ? (message ? `${message}\n[تصویر پیوست‌شده]` : "[تصویر پیوست‌شده]") : message;
    await appendMessage(userId, conversationId, "user", storedUserText);

    yield { type: "status", label: "در حال خواندن داده‌های مالی شما…" };
    let [snapshot, memories] = await Promise.all([buildFinancialSnapshot(userId), listMemories(userId)]);
    const intent = detectWealthIntent(message);
    const dueReviewsData = await reviewDueDecisions(userId, snapshot).catch(() => null);
    const dueDecisionsSummary = dueReviewsData?.dueReviews.length
      ? dueReviewsData.dueReviews
          .slice(0, 3)
          .map((d) => `- [${d.decision.id}] «${d.decision.title}» (${d.decision.status}): ${d.readinessNote}`)
          .join("\n")
      : undefined;

    const userParts: Part[] = [];
    if (message) userParts.push({ text: message });
    if (input.image) {
      userParts.push({ inlineData: { mimeType: input.image.mimeType, data: input.image.data } });
    }

    const contents: Content[] = [
      ...history
        .filter((m) => m.content && !m.meta.error)
        .map((m) => ({
          role: m.role,
          parts: [{ text: (m.content.slice(0, HISTORY_CHARS_EACH) + (m.role === "model" ? summarizeMessageMeta(m.meta) : "")).slice(0, HISTORY_CHARS_EACH + 600) }],
        })),
      { role: "user", parts: userParts },
    ];
    // Gemini requires the conversation to start with a user turn and to
    // alternate; a turn that failed earlier leaves two user messages in a row.
    while (contents.length && contents[0].role !== "user") contents.shift();
    for (let i = contents.length - 1; i > 0; i--) {
      if (contents[i].role === contents[i - 1].role) {
        contents[i - 1] = { role: contents[i].role, parts: [...(contents[i - 1].parts ?? []), ...(contents[i].parts ?? [])] };
        contents.splice(i, 1);
      }
    }

    const ctx: ToolContext = { userId, conversationId, snapshot, proposals: [], purchaseCards: [], actionProposals: [], memoryChanged: false };
    const ai = getGeminiClient();
    let systemInstruction = buildSystemInstruction(snapshot, memories, { intent, dueDecisionsSummary });
    let fullText = "";
    const usage = { input: 0, output: 0 };

    yield { type: "status", label: "در حال تحلیل…" };
    // The chain, strongest first. Once a model answers, later tool rounds of
    // this turn start with it (no point re-trying one that just failed).
    const chain = usableModels(config.models);
    let modelIdx = 0;
    let usedModel = chain[0];
    let switchedModel = false;
    let firstPrimaryError: AssistantError | null = null;
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      let parts: Part[] = [];
      let calls: { name: string; args: Record<string, unknown>; id?: string }[] = [];
      let finish: string | undefined;
      let blocked = false;
      let roundUsage: GenerateContentResponseUsageMetadata | undefined;
      const textBefore = fullText;
      for (;;) {
        const model = chain[modelIdx];
        const attempt = attemptSignal(input.signal, attemptBudget(deadline, config.attemptTimeoutMs));
        parts = [];
        calls = [];
        finish = undefined;
        blocked = false;
        roundUsage = undefined;
        try {
          const thinkingConfig = thinkingConfigFor(model);
          const stream = await ai.models.generateContentStream({
            model,
            contents: switchedModel ? neutralizeSignatures(contents) : contents,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
              temperature: 0.2,
              maxOutputTokens: 8192,
              ...(thinkingConfig ? { thinkingConfig } : {}),
              abortSignal: attempt.signal,
            },
          });
          for await (const chunk of stream) {
            attempt.touch();
            if (chunk.promptFeedback?.blockReason) blocked = true;
            const cand = chunk.candidates?.[0];
            if (cand?.finishReason) finish = cand.finishReason;
            for (const part of cand?.content?.parts ?? []) {
              parts.push(part);
              if (part.functionCall?.name) calls.push({ name: part.functionCall.name, args: part.functionCall.args ?? {}, id: part.functionCall.id });
              else if (part.text && !part.thought) {
                fullText += part.text;
                yield { type: "text", delta: part.text };
              }
            }
            if (chunk.usageMetadata) roundUsage = chunk.usageMetadata;
          }
          attempt.done();
          usedModel = model;
          break;
        } catch (err) {
          attempt.done();
          if (input.signal?.aborted) throw err;
          const e = attempt.timedOut() ? new AssistantError("timeout", 504) : classifyGeminiError(err);
          if (!firstPrimaryError && e.code !== "bad_model") firstPrimaryError = e;
          if (e.code === "bad_model") {
            markModelUnavailable(model);
          } else if (e.code === "rate_limited" || e.code === "quota") {
            markModelUnavailable(model, 60_000);
          } else if (e.code === "unavailable") {
            markModelUnavailable(model, 30_000);
          }
          console.warn(`[assistant] model ${model} failed (${e.code}); ${modelIdx + 1 < chain.length && shouldFallBack(e) ? `falling back to ${chain[modelIdx + 1]}` : "no fallback left"}`);
          if (!shouldFallBack(e) || modelIdx + 1 >= chain.length || deadline - Date.now() < MIN_ATTEMPT_MS) {
            throw e.code === "bad_model" && firstPrimaryError ? firstPrimaryError : e;
          }
          modelIdx++;
          switchedModel = true;
          // Discard whatever the failed model streamed in this round.
          if (fullText !== textBefore) {
            fullText = textBefore;
            yield { type: "reset", content: textBefore };
          }
          yield { type: "status", label: "پاسخ طول کشید؛ در حال تلاش با مدل دیگر…" };
        }
      }
      // Each round is billed in full (the prompt is resent with the tool results).
      usage.input += roundUsage?.promptTokenCount ?? 0;
      usage.output += (roundUsage?.candidatesTokenCount ?? 0) + (roundUsage?.thoughtsTokenCount ?? 0);
      if (blocked || (!fullText && (finish === "SAFETY" || finish === "PROHIBITED_CONTENT" || finish === "BLOCKLIST"))) throw new AssistantError("blocked", 422);
      if (!calls.length) break;

      // Keep the model's own turn verbatim (thought signatures included) before answering its calls.
      contents.push({ role: "model", parts });
      const firstStatus = TOOL_STATUS[calls[0].name] ?? "در حال بررسی…";
      yield { type: "status", label: calls.length > 1 ? `${firstStatus} (${calls.length} مورد هم‌زمان)` : firstStatus };
      const prevMemChanged = ctx.memoryChanged;
      const results = await Promise.all(calls.map((call) => runTool(call.name, call.args, ctx)));
      const responses: Part[] = calls.map((call, idx) => ({
        functionResponse: { name: call.name, id: call.id, response: results[idx] },
      }));
      if (ctx.memoryChanged && !prevMemChanged) {
        memories = await listMemories(userId);
        systemInstruction = buildSystemInstruction(ctx.snapshot, memories, { intent, dueDecisionsSummary });
      } else if (calls.some((c) => c.name === "update_employment_status" || c.name === "update_financial_profile")) {
        systemInstruction = buildSystemInstruction(ctx.snapshot, memories, { intent, dueDecisionsSummary });
      }
      contents.push({ role: "user", parts: responses });
      if (fullText && !fullText.endsWith("\n")) {
        fullText += "\n\n";
        yield { type: "text", delta: "\n\n" };
      }
      if (round === MAX_TOOL_ROUNDS - 1) throw new AssistantError("timeout", 504);
    }

    const { answer: rawAnswer, suggestions } = splitFollowups(fullText);
    if (!rawAnswer) throw new AssistantError("blocked", 422);
    const answer = runSelfCritique(rawAnswer, ctx);
    const purchaseCards = ctx.purchaseCards ?? [];
    const actionProposals = ctx.actionProposals ?? [];
    const messageId = await appendMessage(userId, conversationId, "model", answer, {
      proposals: ctx.proposals,
      purchaseCards,
      actionProposals,
      suggestions,
      model: usedModel,
      usage,
    });
    // Operational visibility without content: who-agnostic token accounting.
    console.info(`[assistant] turn model=${usedModel} in=${usage.input} out=${usage.output} proposals=${ctx.proposals.length} purchaseCards=${purchaseCards.length} actionProposals=${actionProposals.length}`);
    yield { type: "done", messageId, model: usedModel, content: answer, suggestions, proposals: ctx.proposals, purchaseCards, actionProposals, memoryChanged: ctx.memoryChanged };
  } catch (err) {
    if (input.signal?.aborted) return;
    const e = classifyGeminiError(err);
    console.error(`[assistant] turn failed code=${e.code}`, e.code === "unknown" && err instanceof Error ? `${err.name}: ${err.message.slice(0, 200)}` : "");
    yield { type: "error", code: e.code, message: e.message };
  }
}

/**
 * The dashboard's written analysis. Cached per user against a hash of the
 * data it was written from: the same data never costs a second API call; a
 * change in the data (or the model) makes the cached text stale.
 */
export async function generateInsight(userId: string, opts: { force?: boolean } = {}): Promise<{ content: string; createdAt: string; cached: boolean; model?: string }> {
  const config = getAssistantConfig();
  if (!config.configured) throw new AssistantError("not_configured", 503);
  const snapshot = await buildFinancialSnapshot(userId, { fresh: true });
  const hash = snapshotHash(snapshot);
  // Keyed by the chain, not the model that happened to answer: a fallback's
  // analysis is just as reusable for the same data.
  const cacheKey = config.models.join(",");
  if (!opts.force) {
    const hit = await getCachedInsight(userId, hash, cacheKey);
    if (hit) return { ...hit, cached: true };
  }
  const limit = await checkRateLimit(`assistant:insight:${userId}`, 6, 3600);
  if (!limit.ok) throw new AssistantError("rate_limited", 429);
  const chain = usableModels(config.models);
  const deadline = Date.now() + TURN_BUDGET_MS;
  for (let i = 0; i < chain.length; i++) {
    const model = chain[i];
    const attempt = attemptSignal(undefined, attemptBudget(deadline, config.attemptTimeoutMs));
    try {
      const thinkingConfig = thinkingConfigFor(model);
      const res = await getGeminiClient().models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: INSIGHT_PROMPT }] }],
        config: {
          systemInstruction: buildSystemInstruction(snapshot, []),
          temperature: 0.2,
          maxOutputTokens: 4096,
          ...(thinkingConfig ? { thinkingConfig } : {}),
          abortSignal: attempt.signal,
        },
      });
      attempt.done();
      const text = splitFollowups(res.text ?? "").answer;
      if (!text) throw new AssistantError("blocked", 422);
      await saveInsight(userId, hash, cacheKey, text);
      console.info(`[assistant] insight model=${model} in=${res.usageMetadata?.promptTokenCount ?? 0} out=${res.usageMetadata?.candidatesTokenCount ?? 0}`);
      return { content: text, createdAt: new Date().toISOString(), cached: false, model };
    } catch (err) {
      attempt.done();
      const e = attempt.timedOut() ? new AssistantError("timeout", 504) : classifyGeminiError(err);
      if (e.code === "bad_model") {
        markModelUnavailable(model);
      } else if (e.code === "rate_limited" || e.code === "quota") {
        markModelUnavailable(model, 60_000);
      } else if (e.code === "unavailable") {
        markModelUnavailable(model, 30_000);
      }
      if (!shouldFallBack(e) || i + 1 >= chain.length || deadline - Date.now() < MIN_ATTEMPT_MS) throw e;
      console.warn(`[assistant] insight model ${model} failed (${e.code}); falling back to ${chain[i + 1]}`);
    }
  }
  throw new AssistantError("unavailable", 503);
}
