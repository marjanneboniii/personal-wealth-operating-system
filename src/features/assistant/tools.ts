import crypto from "node:crypto";
import { Type, type FunctionDeclaration } from "@google/genai";
import { and, asc, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { commodityItems, commodityPriceRecords, journalEntries, purchaseDecisions } from "@/db/schema";
import { getAnalyticsSummary } from "@/features/analytics/service";
import { listSmsDrafts } from "@/features/bankImport/sms";
import { listPurchaseCases } from "@/features/budgets/purchaseCaseService";
import { listCheques } from "@/features/cheques/service";
import { listDeposits } from "@/features/deposits/service";
import { getTransactions } from "@/features/ledger/queries";
import { getCategoryById, getFlowByCategory, listCategoryTree, type CategoryRow } from "@/features/categories/service";
import { getLiquidityOverview, listFundingFlows } from "@/features/liquidity/service";
import { listDebts, listInstallmentSchedule } from "@/features/planning/service";
import { setEmploymentProfile, type EmploymentStatus } from "@/features/preferences/service";
import { recentJalaliMonths, todayIso } from "@/lib/format";
import { evaluatePurchase, type CommodityPriceHistory, type PurchaseUrgency } from "./purchaseAdvisor";
import { invalidateSnapshot, txToman, type FinancialSnapshot } from "./snapshot";
import { createAgentProposal, type AgentActionType } from "./proposals";
import { addMemory, deleteMemory, type AgentProposalMeta, type MemoryKind, type PurchaseCardMeta, type RecategorizeProposal } from "./store";

/**
 * Tools the model may call to look deeper than the summary snapshot.
 *
 * Every executor runs with the AUTHENTICATED user's id, fixed by the server —
 * the model can never name a user, and every read goes through the same
 * tenant-scoped services the pages use. No tool ever posts to the ledger or
 * sells assets automatically; purchase actions require explicit user approval.
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_transactions",
    description:
      "Search the user's posted transactions. Use it for questions about specific spending, merchants, descriptions, duplicates, or to inspect transactions before suggesting a category. Returns at most 60 rows, newest first; amounts in Toman.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        from: { type: Type.STRING, description: "Start date, ISO YYYY-MM-DD (Gregorian). Default: 30 days ago." },
        to: { type: Type.STRING, description: "End date inclusive, ISO YYYY-MM-DD. Default: today." },
        type: {
          type: Type.STRING,
          description: "Entry type filter.",
          enum: ["expense", "income", "transfer", "debt_repayment", "buy", "sell", "fx", "adjustment"],
        },
        query: { type: Type.STRING, description: "Text that must appear in the description (merchant, keyword)." },
        category: { type: Type.STRING, description: "Category or category-group name to filter by (substring match)." },
        min_toman: { type: Type.NUMBER, description: "Only transactions of at least this many Toman." },
        limit: { type: Type.INTEGER, description: "Max rows (1-60). Default 40." },
      },
    },
  },
  {
    name: "get_category_history",
    description: "Monthly totals per category group for the last N Jalali months (current month included, partial). Use for trends and month-over-month comparisons.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        months: { type: Type.INTEGER, description: "Number of months, 2-12. Default 6." },
        kind: { type: Type.STRING, enum: ["expense", "income"], description: "Default expense." },
      },
    },
  },
  {
    name: "get_installment_schedule",
    description: "Every unpaid installment (payable and receivable) due within the next N months, grouped by month. Use for the obligations calendar and cash-pressure questions.",
    parameters: {
      type: Type.OBJECT,
      properties: { months: { type: Type.INTEGER, description: "Horizon in months, 1-24. Default 6." } },
    },
  },
  {
    name: "list_categories",
    description: "The user's category tree (leaf ids, names and their group). Call before propose_recategorization to get a valid category_id.",
    parameters: {
      type: Type.OBJECT,
      properties: { kind: { type: Type.STRING, enum: ["expense", "income"], description: "Default expense." } },
    },
  },
  {
    name: "propose_recategorization",
    description:
      "Record a SUGGESTION to move one transaction to another category. Nothing changes until the user approves it in the UI. Only suggest when the evidence (description, amount, similar transactions) supports it; state confidence honestly. Max 10 per answer.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        entry_id: { type: Type.STRING, description: "Transaction id from search_transactions." },
        category_id: { type: Type.STRING, description: "Target leaf category id from list_categories." },
        confidence: { type: Type.NUMBER, description: "0..1 — how sure you are." },
        reason: { type: Type.STRING, description: "One short sentence, in the user's language, why." },
      },
      required: ["entry_id", "category_id", "confidence", "reason"],
    },
  },
  {
    name: "save_memory",
    description:
      "Remember a durable fact the user stated about themselves: a financial goal, a preference, a constraint (e.g. 'rent is fixed, cannot be reduced'), or a fact the data cannot show. Never store numbers that the app's data already holds (balances, totals) — those must always be read fresh.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: { type: Type.STRING, enum: ["goal", "preference", "constraint", "fact"] },
        content: { type: Type.STRING, description: "One short sentence." },
      },
      required: ["kind", "content"],
    },
  },
  {
    name: "delete_memory",
    description: "Forget a remembered note that the user says is wrong or no longer true (id from the memory list). Save the corrected version with save_memory.",
    parameters: { type: Type.OBJECT, properties: { id: { type: Type.STRING } }, required: ["id"] },
  },
  {
    name: "evaluate_purchase",
    description:
      "Run the deterministic Purchase Advisor for any item or product the user is considering buying (budgeted or unbudgeted). Checks whether it is already in budgets/plans, assesses liquidity, runway, obligations, data completeness/freshness, and prioritizes real bank/USDT/USDC wallet sources with estimated fees. Renders a structured 7-section advisor card in the UI. NEVER invent estimated_toman — omit if the user did not provide a price.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Name of the item or product in Persian (e.g. 'ماشین لباسشویی')." },
        estimated_toman: { type: Type.NUMBER, description: "Approximate price in Toman provided by the user. Omit if unknown." },
        urgency: { type: Type.STRING, enum: ["critical", "high", "medium", "low"], description: "Urgency level extracted from the user's message." },
        reason: { type: Type.STRING, description: "Short reason for the purchase stated by the user." },
        current_item_broken: { type: Type.BOOLEAN, description: "True if the user's current appliance/item is broken or unusable." },
        repair_cost_toman: { type: Type.NUMBER, description: "Estimated repair cost in Toman if mentioned." },
        cheaper_alternative_toman: { type: Type.NUMBER, description: "Price of a cheaper acceptable alternative in Toman if mentioned." },
        can_defer_months: { type: Type.INTEGER, description: "Number of months the purchase could be deferred (e.g. 1-3) if mentioned." },
        custom_usd_rate_toman: { type: Type.NUMBER, description: "User-provided USD/USDT to Toman rate if they specified one." },
      },
      required: ["title"],
    },
  },
  {
    name: "update_employment_status",
    description:
      "Save the user's verified current employment status and active monthly income in Toman (0 when unemployed) so future purchase and cash-flow analyses never rely on stale past income.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: { type: Type.STRING, enum: ["unemployed", "temporary_contract", "stable", "self_employed", "unknown"] },
        active_monthly_income_toman: { type: Type.NUMBER, description: "Verified active monthly income in Toman (0 when unemployed)." },
      },
      required: ["status"],
    },
  },
  {
    name: "list_saved_purchases",
    description: "List the user's saved purchase decisions (considering, deferred, budgeted) so they can revisit postponed items.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_liquidity_flows",
    description:
      "Read live bank free balance (after pending issued cheques and earmarked goals), exchange Toman, stablecoins, and all active/historical 3-step liquidity funding flows (FX sale -> bank transfer -> expense/installment/cheque).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          enum: ["planned", "converted", "transferred", "paid", "cancelled"],
          description: "Optional status filter.",
        },
      },
    },
  },
  {
    name: "get_purchase_cases",
    description:
      "List unified multi-leg purchase cases (cash, asset sale, installment/loan, Sayad cheque) including return status and installment counts.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "list_cheques",
    description:
      "List the user's issued and received cheques (pending, cleared, bounced, cancelled) with Sayad IDs, due dates, and funding flow status.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          enum: ["pending", "cleared", "bounced", "cancelled"],
          description: "Optional status filter.",
        },
      },
    },
  },
  {
    name: "get_debts_and_deposits",
    description:
      "Return full details of active debts/loans/receivables and bank deposits/funds (principal, interest rates, maturity dates, remaining balances).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "list_pending_sms_drafts",
    description:
      "List unreviewed bank SMS inbox drafts waiting for user import confirmation (amount, date, counterparty/note, suggested account).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_portfolio_analytics",
    description:
      "Return portfolio-level analytics: cumulative growth, asset-class attribution, benchmarks, and risk metrics (drawdown, volatility, Sharpe-like ratios).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "propose_financial_action",
    description:
      "Create a human-in-the-loop financial action proposal for the user to explicitly approve or reject in the UI. NEVER mutates the ledger or database until the user clicks Approve. Use for creating/advancing liquidity funding flows (FX sale -> bank transfer -> expense/installment/cheque), paying an installment, or importing a pending bank SMS draft.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action_type: {
          type: Type.STRING,
          enum: [
            "create_liquidity_flow",
            "execute_liquidity_fx",
            "execute_liquidity_transfer",
            "execute_liquidity_expense",
            "pay_installment",
            "import_bank_sms",
          ],
          description: "Type of financial action to propose.",
        },
        title: { type: Type.STRING, description: "Short Persian title (max 140 chars) for the approval card." },
        summary: { type: Type.STRING, description: "Clear Persian explanation of what will be recorded upon approval (max 600 chars)." },
        payload: {
          type: Type.OBJECT,
          description: "Structured parameters required for execution (e.g. targetToman, flowId, actualSellQty, exchangeRateToman, installmentId, cashAccountId, etc.).",
        },
        impact_preview: {
          type: Type.OBJECT,
          description: "Optional summary of expected balance/obligation impact shown to the user.",
        },
        idempotency_key: { type: Type.STRING, description: "Optional deduplication key." },
      },
      required: ["action_type", "title", "summary"],
    },
  },
];

export type ToolContext = {
  userId: string;
  conversationId?: string;
  snapshot: FinancialSnapshot;
  proposals: RecategorizeProposal[];
  purchaseCards?: PurchaseCardMeta[];
  actionProposals?: AgentProposalMeta[];
  memoryChanged: boolean;
};

const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : dflt;
};
const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);

export async function runTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  try {
    switch (name) {
      case "search_transactions":
        return await searchTransactions(args, ctx);
      case "get_category_history":
        return await categoryHistory(args, ctx);
      case "get_installment_schedule":
        return await installmentSchedule(args, ctx);
      case "list_categories":
        return await categories(args, ctx);
      case "propose_recategorization":
        return await propose(args, ctx);
      case "save_memory": {
        const kind = String(args.kind) as MemoryKind;
        if (!["goal", "preference", "constraint", "fact"].includes(kind)) return { error: "invalid kind" };
        const m = await addMemory(ctx.userId, kind, String(args.content ?? ""));
        ctx.memoryChanged = ctx.memoryChanged || m != null;
        return m ? { saved: true, id: m.id } : { saved: false, reason: "empty or already remembered" };
      }
      case "delete_memory": {
        const id = String(args.id ?? "");
        if (!UUID.test(id)) return { error: "invalid id" };
        await deleteMemory(ctx.userId, id);
        ctx.memoryChanged = true;
        return { deleted: true };
      }
      case "evaluate_purchase":
        return await runEvaluatePurchase(args, ctx);
      case "update_employment_status":
        return await runUpdateEmployment(args, ctx);
      case "list_saved_purchases":
        return await runListSavedPurchases(ctx);
      case "get_liquidity_flows":
        return await runGetLiquidityFlows(args, ctx);
      case "get_purchase_cases":
        return await runGetPurchaseCases(ctx);
      case "list_cheques":
        return await runListCheques(args, ctx);
      case "get_debts_and_deposits":
        return await runGetDebtsAndDeposits(ctx);
      case "list_pending_sms_drafts":
        return await runListPendingSmsDrafts(ctx);
      case "get_portfolio_analytics":
        return await runGetPortfolioAnalytics(ctx);
      case "propose_financial_action":
        return await runProposeFinancialAction(args, ctx);
      default:
        return { error: `unknown tool ${name}` };
    }
  } catch (e) {
    console.error("[assistant] tool failed:", name, e instanceof Error ? e.message : e);
    return { error: "tool failed; answer from the summary data and say this detail could not be loaded" };
  }
}

async function searchTransactions(args: Record<string, unknown>, ctx: ToolContext) {
  const today = todayIso();
  const from = typeof args.from === "string" && ISO.test(args.from) ? args.from : addDays(today, -30);
  const to = typeof args.to === "string" && ISO.test(args.to) ? args.to : today;
  const limit = clampInt(args.limit, 1, 60, 40);
  const query = typeof args.query === "string" ? args.query.trim().slice(0, 60) : "";
  const category = typeof args.category === "string" ? args.category.trim() : "";
  const minToman = Number(args.min_toman) || 0;
  const type = typeof args.type === "string" && /^[a-z_]{2,20}$/.test(args.type) ? args.type : undefined;
  const rows = await getTransactions({ userId: ctx.userId, from, to, type, q: query || undefined, limit: category || minToman ? 500 : limit });
  const rate = ctx.snapshot.usdToToman;
  const out = rows
    .map((t) => {
      const assetLeg = t.lines.find((l) => l.accountType === "asset" && Number(l.quantity) < 0) ?? t.lines.find((l) => l.accountType === "asset");
      return {
        id: t.id,
        date: t.entryDate,
        type: t.type,
        description: (t.description ?? "").slice(0, 90),
        amountToman: txToman(t, rate),
        category: t.categoryName ?? null,
        group: t.categoryParentName ?? null,
        account: assetLeg?.account ?? null,
        reviewed: t.reviewed,
      };
    })
    .filter((t) => !category || `${t.category ?? ""} ${t.group ?? ""}`.includes(category))
    .filter((t) => t.amountToman >= minToman)
    .slice(0, limit);
  return { from, to, count: out.length, transactions: out };
}

async function categoryHistory(args: Record<string, unknown>, ctx: ToolContext) {
  const months = clampInt(args.months, 2, 12, 6);
  const kind = args.kind === "income" ? "income" : "expense";
  const rate = ctx.snapshot.usdToToman;
  const today = todayIso();
  const buckets = recentJalaliMonths(months, today);
  const results = await Promise.all(
    buckets.map((b) => getFlowByCategory(1, ctx.userId, kind, { from: b.start, to: b.end > today ? addDays(today, 1) : b.end })),
  );
  return {
    kind,
    months: buckets.map((b, i) => {
      const groups = new Map<string, number>();
      for (const r of results[i]) {
        const toman = r.entries > 0 && r.entriesWithSnap === r.entries ? Number(r.totalToman) : Number(r.total) * rate;
        const g = r.parentName ?? r.name;
        groups.set(g, (groups.get(g) ?? 0) + toman);
      }
      return {
        monthStart: b.start,
        partial: b.end > today,
        totalToman: Math.round([...groups.values()].reduce((s, v) => s + v, 0)),
        groups: Object.fromEntries([...groups.entries()].sort((a, c) => c[1] - a[1]).map(([k, v]) => [k, Math.round(v)])),
      };
    }),
  };
}

async function installmentSchedule(args: Record<string, unknown>, ctx: ToolContext) {
  const months = clampInt(args.months, 1, 24, 6);
  const today = todayIso();
  const end = addDays(today, months * 31);
  const { rows } = await listInstallmentSchedule(ctx.userId);
  const open = rows.filter((r) => r.status !== "paid" && r.dueDate <= end && Number(r.dueToman) > 0);
  const byMonth = new Map<string, { payableToman: number; receivableToman: number; items: unknown[] }>();
  for (const r of open) {
    const key = String(r.dueDate).slice(0, 7);
    const b = byMonth.get(key) ?? { payableToman: 0, receivableToman: 0, items: [] };
    const toman = Math.round(Number(r.dueToman));
    if (r.direction === "receivable") b.receivableToman += toman;
    else b.payableToman += toman;
    b.items.push({ date: r.dueDate, title: r.title, toman, direction: r.direction, overdue: r.dueDate < today });
    byMonth.set(key, b);
  }
  return { horizonEnd: end, months: Object.fromEntries([...byMonth.entries()].sort()) };
}

async function categories(args: Record<string, unknown>, ctx: ToolContext) {
  const kind = args.kind === "income" ? "income" : "expense";
  const tree = await listCategoryTree(ctx.userId, kind);
  return {
    kind,
    groups: tree.map((g) => ({
      group: g.name,
      leaves: (g.children.length ? g.children : [g]).filter((c) => c.nature === "cash").map((c) => ({ id: c.id, name: c.name, rule: c.description?.slice(0, 80) ?? undefined })),
    })),
  };
}

/** Validates a suggestion against the same rules the apply step enforces, so the UI never offers one that would be refused. */
export async function validateRecategorization(userId: string, entryId: string, categoryId: string): Promise<{ ok: true; entry: { type: string; categoryId: string | null }; category: CategoryRow; from: CategoryRow | null } | { ok: false; error: string }> {
  if (!UUID.test(entryId) || !UUID.test(categoryId)) return { ok: false, error: "invalid id" };
  const [entry] = await db
    .select({ id: journalEntries.id, type: journalEntries.type, status: journalEntries.status, categoryId: journalEntries.categoryId })
    .from(journalEntries)
    .where(and(eq(journalEntries.id, entryId), eq(journalEntries.userId, userId)))
    .limit(1);
  if (!entry) return { ok: false, error: "transaction not found" };
  if (entry.status !== "posted") return { ok: false, error: "transaction is not posted" };
  if (entry.type !== "expense" && entry.type !== "income") return { ok: false, error: "only expense/income transactions carry a category" };
  const category = await getCategoryById(categoryId, userId);
  if (!category || !category.isActive) return { ok: false, error: "category not found" };
  if (category.kind !== entry.type) return { ok: false, error: `category kind ${category.kind} does not match transaction type ${entry.type}` };
  if (category.nature !== "cash") return { ok: false, error: "non-cash categories cannot be assigned here" };
  const from = entry.categoryId ? await getCategoryById(entry.categoryId, userId) : null;
  if (from && from.nature !== "cash") return { ok: false, error: "transaction is in a non-cash category" };
  if (entry.categoryId === categoryId) return { ok: false, error: "already in that category" };
  return { ok: true, entry, category, from };
}

async function propose(args: Record<string, unknown>, ctx: ToolContext) {
  if (ctx.proposals.length >= 10) return { error: "limit of 10 suggestions per answer reached" };
  const entryId = String(args.entry_id ?? "");
  const categoryId = String(args.category_id ?? "");
  const v = await validateRecategorization(ctx.userId, entryId, categoryId);
  if (!v.ok) return { accepted: false, error: v.error };
  const [tx] = await getTransactions({ userId: ctx.userId, id: entryId, limit: 1 });
  const confidence = Math.min(1, Math.max(0, Number(args.confidence) || 0));
  const proposal: RecategorizeProposal = {
    id: crypto.randomUUID(),
    kind: "recategorize",
    entryId,
    entryDate: tx?.entryDate ?? "",
    description: (tx?.description ?? "").slice(0, 90),
    amountToman: tx ? txToman(tx, ctx.snapshot.usdToToman) : 0,
    fromCategory: v.from?.name ?? null,
    toCategoryId: categoryId,
    toCategoryName: v.category.name,
    confidence,
    reason: String(args.reason ?? "").slice(0, 200),
    status: "pending",
  };
  ctx.proposals.push(proposal);
  return { accepted: true, note: "Shown to the user as a suggestion with an approve button. Do not claim it has been applied." };
}

export async function lookupCommodityHistory(userId: string, title: string): Promise<CommodityPriceHistory | null> {
  const keyword = title.trim().slice(0, 40);
  if (keyword.length < 2) return null;
  try {
    const [item] = await db
      .select({ id: commodityItems.id, name: commodityItems.name })
      .from(commodityItems)
      .where(and(ilike(commodityItems.name, `%${keyword}%`), or(eq(commodityItems.userId, userId), isNull(commodityItems.userId))))
      .limit(1);
    if (!item) return null;
    const rows = await db
      .select({ unitPrice: commodityPriceRecords.unitPrice, purchasedAt: commodityPriceRecords.purchasedAt })
      .from(commodityPriceRecords)
      .where(and(eq(commodityPriceRecords.commodityId, item.id), or(eq(commodityPriceRecords.userId, userId), isNull(commodityPriceRecords.userId))))
      .orderBy(asc(commodityPriceRecords.purchasedAt))
      .limit(30);
    if (rows.length === 0) return null;
    const earliest = rows[0];
    const latest = rows[rows.length - 1];
    const earliestPrice = Math.round(Number(earliest.unitPrice) || 0);
    const latestPrice = Math.round(Number(latest.unitPrice) || 0);
    let annualizedInflationPct: number | null = null;
    if (rows.length >= 2 && earliestPrice > 0 && latestPrice > 0) {
      const ms = new Date(latest.purchasedAt).getTime() - new Date(earliest.purchasedAt).getTime();
      const years = ms / (365.25 * 86_400_000);
      if (years >= 0.08) {
        annualizedInflationPct = Math.round((Math.pow(latestPrice / earliestPrice, 1 / years) - 1) * 1000) / 10;
      }
    }
    return {
      itemName: item.name,
      latestPriceToman: latestPrice,
      earliestPriceToman: earliestPrice,
      annualizedInflationPct,
      recordCount: rows.length,
      latestDate: new Date(latest.purchasedAt).toISOString().slice(0, 10),
    };
  } catch {
    return null;
  }
}

async function runEvaluatePurchase(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const title = String(args.title ?? "").trim().slice(0, 120);
  if (!title) return { error: "title is required" };
  const numOrNull = (v: unknown) => {
    const x = Number(v);
    return Number.isFinite(x) && x > 0 ? x : null;
  };
  const urgencyRaw = String(args.urgency ?? "");
  const urgency: PurchaseUrgency | undefined = ["critical", "high", "medium", "low"].includes(urgencyRaw) ? (urgencyRaw as PurchaseUrgency) : undefined;
  const commodityHistory = await lookupCommodityHistory(ctx.userId, title);
  const result = evaluatePurchase(
    {
      title,
      estimatedToman: numOrNull(args.estimated_toman),
      urgency,
      reason: typeof args.reason === "string" ? args.reason.trim().slice(0, 200) : null,
      currentItemBroken: typeof args.current_item_broken === "boolean" ? args.current_item_broken : null,
      repairCostToman: numOrNull(args.repair_cost_toman),
      cheaperAlternativeToman: numOrNull(args.cheaper_alternative_toman),
      canDeferMonths: numOrNull(args.can_defer_months),
      customUsdRateToman: numOrNull(args.custom_usd_rate_toman),
      commodityHistory,
    },
    ctx.snapshot,
  );
  ctx.purchaseCards ??= [];
  if (ctx.purchaseCards.length < 3) {
    ctx.purchaseCards.push({
      id: crypto.randomUUID(),
      result,
      actionStatus: result.budgetCheck.alreadyRegistered ? "budgeted" : "idle",
    });
  }
  return {
    cardRenderedInUi: true,
    note: "A structured 7-section Purchase Advisor card has been attached to your response. Explain the verdict and key figures clearly in Persian without repeating raw JSON or inventing numbers.",
    result,
  };
}

async function runUpdateEmployment(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const statusRaw = String(args.status ?? "unknown");
  const status: EmploymentStatus = ["unemployed", "temporary_contract", "stable", "self_employed", "unknown"].includes(statusRaw)
    ? (statusRaw as EmploymentStatus)
    : "unknown";
  const income = args.active_monthly_income_toman != null ? Number(args.active_monthly_income_toman) : null;
  const profile = await setEmploymentProfile(ctx.userId, {
    status,
    activeMonthlyIncomeToman: income != null && Number.isFinite(income) && income >= 0 ? income : null,
  });
  ctx.snapshot.employment = profile;
  invalidateSnapshot(ctx.userId);
  return { updated: true, employment: profile };
}

async function runListSavedPurchases(ctx: ToolContext): Promise<Record<string, unknown>> {
  const rows = await db
    .select({
      id: purchaseDecisions.id,
      title: purchaseDecisions.title,
      estimatedToman: purchaseDecisions.estimatedToman,
      urgency: purchaseDecisions.urgency,
      status: purchaseDecisions.status,
      verdict: purchaseDecisions.verdict,
      plannedDate: purchaseDecisions.plannedDate,
    })
    .from(purchaseDecisions)
    .where(and(eq(purchaseDecisions.userId, ctx.userId), isNull(purchaseDecisions.deletedAt)))
    .orderBy(desc(purchaseDecisions.createdAt))
    .limit(30);
  return {
    count: rows.length,
    purchases: rows.map((r) => ({
      ...r,
      estimatedToman: Math.round(Number(r.estimatedToman) || 0),
    })),
  };
}

async function runGetLiquidityFlows(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const statusFilter = typeof args.status === "string" ? args.status : null;
  const [overview, flows] = await Promise.all([getLiquidityOverview(ctx.userId), listFundingFlows(ctx.userId)]);
  const filtered = statusFilter ? flows.filter((f) => f.status === statusFilter) : flows;
  return {
    rateIrtPerUsd: overview.rateIrtPerUsd,
    totalBankToman: overview.totalBankToman,
    pendingIssuedChequesToman: overview.pendingIssuedChequesToman,
    earmarkedToman: overview.earmarkedToman,
    freeBankToman: overview.freeBankToman,
    totalExchangeToman: overview.totalExchangeToman,
    totalStablecoinToman: overview.totalStablecoinToman,
    bankAccounts: overview.bankAccounts,
    exchangeTomanAccounts: overview.exchangeTomanAccounts,
    stablecoinAccounts: overview.stablecoinAccounts,
    flowCount: filtered.length,
    flows: filtered.slice(0, 25),
  };
}

async function runGetPurchaseCases(ctx: ToolContext): Promise<Record<string, unknown>> {
  const cases = await listPurchaseCases(ctx.userId);
  return {
    count: cases.length,
    cases: cases.slice(0, 30),
  };
}

async function runListCheques(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const statusFilter = typeof args.status === "string" ? args.status : null;
  const rows = await listCheques(ctx.userId);
  const filtered = statusFilter ? rows.filter((c) => c.status === statusFilter) : rows;
  return {
    count: filtered.length,
    cheques: filtered.slice(0, 40),
  };
}

async function runGetDebtsAndDeposits(ctx: ToolContext): Promise<Record<string, unknown>> {
  const [debts, deposits] = await Promise.all([listDebts(ctx.userId), listDeposits(ctx.userId)]);
  return {
    debtCount: debts.length,
    debts: debts.map((d) => ({
      id: d.id,
      title: d.title,
      creditor: d.creditor,
      direction: d.direction,
      status: d.status,
      principalToman: Math.round(Number(d.principalToman) || 0),
      outstandingToman: Math.round(Number(d.outstandingToman) || 0),
      paidToman: Math.round(Number(d.paidToman) || 0),
      nextDue: d.nextDue,
    })),
    depositCount: deposits.length,
    deposits: deposits.map((d) => ({
      id: d.id,
      kind: d.kind,
      title: d.title,
      institution: d.institution,
      principalToman: Math.round(Number(d.principalToman) || 0),
      annualRate: d.annualRate,
      monthlyInterestToman: Math.round(Number(d.monthlyInterestToman) || 0),
      maturityDate: d.maturityDate,
      status: d.status,
      nextPayoutDate: d.nextPayoutDate,
    })),
  };
}

async function runListPendingSmsDrafts(ctx: ToolContext): Promise<Record<string, unknown>> {
  const drafts = await listSmsDrafts(ctx.userId);
  return {
    count: drafts.length,
    drafts: drafts.slice(0, 30),
  };
}

async function runGetPortfolioAnalytics(ctx: ToolContext): Promise<Record<string, unknown>> {
  const analytics = await getAnalyticsSummary(ctx.userId);
  return {
    growth: analytics.growth,
    attribution: analytics.attribution,
    benchmarks: analytics.benchmarks,
    risk: analytics.risk,
  };
}

const ALLOWED_ACTION_TYPES = new Set<AgentActionType>([
  "create_liquidity_flow",
  "execute_liquidity_fx",
  "execute_liquidity_transfer",
  "execute_liquidity_expense",
  "pay_installment",
  "import_bank_sms",
]);

function parseObj(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  if (typeof v === "string" && v.trim()) {
    try {
      const parsed = JSON.parse(v);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

async function runProposeFinancialAction(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>> {
  const actionType = String(args.action_type ?? "") as AgentActionType;
  if (!ALLOWED_ACTION_TYPES.has(actionType)) {
    return { error: "invalid action_type" };
  }
  const title = String(args.title ?? "").trim().slice(0, 140);
  const summary = String(args.summary ?? "").trim().slice(0, 600);
  if (!title || !summary) {
    return { error: "title and summary are required" };
  }
  const payload = parseObj(args.payload);
  const impactPreview = parseObj(args.impact_preview);
  const idempotencyKey = typeof args.idempotency_key === "string" && args.idempotency_key.trim() ? args.idempotency_key.trim() : null;

  const proposal = await createAgentProposal({
    userId: ctx.userId,
    conversationId: ctx.conversationId ?? null,
    actionType,
    title,
    summary,
    payload,
    impactPreview,
    idempotencyKey,
  });

  ctx.actionProposals ??= [];
  if (!ctx.actionProposals.some((x) => x.id === proposal.id)) {
    ctx.actionProposals.push(proposal);
  }
  return {
    proposed: true,
    proposal,
    note: "پیشنهاد در کارت تأیید به کاربر نمایش داده شد و تا زمان تأیید صریح کاربر اجرا نمی‌شود.",
  };
}

