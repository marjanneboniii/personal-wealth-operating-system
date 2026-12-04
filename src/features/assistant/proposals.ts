import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { agentActionProposals } from "@/db/schema";
import {
  createFundingFlow,
  executeExpenseStep,
  executeFxStep,
  executeTransferStep,
} from "@/features/liquidity/service";
import { payInstallment } from "@/features/planning/service";
import { confirmBankImportAction } from "@/app/actions/bankImport";
import { todayIso } from "@/lib/format";
import type { AgentProposalMeta } from "./store";

export type AgentActionType =
  | "create_liquidity_flow"
  | "execute_liquidity_fx"
  | "execute_liquidity_transfer"
  | "execute_liquidity_expense"
  | "pay_installment"
  | "import_bank_sms";

export type AgentProposalStatus = "pending" | "approved" | "rejected" | "executed" | "failed";

let proposalSchemaReady: Promise<void> | null = null;

/**
 * Ensures `agent_action_proposals` exists on both pglite and live Postgres
 * even if Drizzle migrations have not yet been executed.
 */
export async function ensureAgentProposalSchema(): Promise<void> {
  if (!proposalSchemaReady) {
    proposalSchemaReady = (async () => {
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS agent_action_proposals (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz,
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            conversation_id uuid REFERENCES assistant_conversations(id) ON DELETE SET NULL,
            action_type text NOT NULL,
            title text NOT NULL,
            summary text NOT NULL,
            payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
            impact_preview_json jsonb NOT NULL DEFAULT '{}'::jsonb,
            status text NOT NULL DEFAULT 'pending',
            idempotency_key text,
            executed_entity_type text,
            executed_entity_id text,
            decided_at timestamptz,
            execution_error text
          )
        `),
      );
      await db
        .execute(
          sql.raw(
            `CREATE INDEX IF NOT EXISTS agent_action_proposals_user_status_idx ON agent_action_proposals(user_id, status)`,
          ),
        )
        .catch(() => {});
      await db
        .execute(
          sql.raw(
            `CREATE UNIQUE INDEX IF NOT EXISTS agent_action_proposals_user_idemp_uq ON agent_action_proposals(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL`,
          ),
        )
        .catch(() => {});
    })().catch((err) => {
      proposalSchemaReady = null;
      throw err;
    });
  }
  return proposalSchemaReady;
}

function serializeProposal(r: typeof agentActionProposals.$inferSelect): AgentProposalMeta {
  return {
    id: r.id,
    actionType: r.actionType,
    title: r.title,
    summary: r.summary,
    payload: (r.payloadJson ?? {}) as Record<string, unknown>,
    impactPreview: (r.impactPreviewJson ?? {}) as Record<string, unknown>,
    status: r.status as AgentProposalStatus,
    executedEntityType: r.executedEntityType ?? null,
    executedEntityId: r.executedEntityId ?? null,
    executionError: r.executionError ?? null,
  };
}

export async function createAgentProposal(input: {
  userId: string;
  conversationId?: string | null;
  actionType: AgentActionType;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  impactPreview?: Record<string, unknown>;
  idempotencyKey?: string | null;
}): Promise<AgentProposalMeta> {
  await ensureAgentProposalSchema();

  const key = input.idempotencyKey?.trim() || null;
  if (key) {
    const [existing] = await db
      .select()
      .from(agentActionProposals)
      .where(and(eq(agentActionProposals.userId, input.userId), eq(agentActionProposals.idempotencyKey, key)))
      .limit(1);
    if (existing) {
      return serializeProposal(existing);
    }
  }

  const [created] = await db
    .insert(agentActionProposals)
    .values({
      userId: input.userId,
      conversationId: input.conversationId || null,
      actionType: input.actionType,
      title: input.title.trim().slice(0, 140),
      summary: input.summary.trim().slice(0, 600),
      payloadJson: input.payload ?? {},
      impactPreviewJson: input.impactPreview ?? {},
      status: "pending",
      idempotencyKey: key,
    })
    .returning();

  return serializeProposal(created);
}

export async function listPendingAgentProposals(userId: string, limit = 20): Promise<AgentProposalMeta[]> {
  await ensureAgentProposalSchema();
  const rows = await db
    .select()
    .from(agentActionProposals)
    .where(and(eq(agentActionProposals.userId, userId), eq(agentActionProposals.status, "pending")))
    .orderBy(desc(agentActionProposals.createdAt))
    .limit(limit);
  return rows.map(serializeProposal);
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const numStr = (v: unknown): string | undefined => {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v === "string" && v.trim()) return v.trim();
  return undefined;
};

async function executeProposalPayload(
  userId: string,
  actionType: AgentActionType,
  p: Record<string, unknown>,
): Promise<{ entityType: string; entityId: string }> {
  switch (actionType) {
    case "create_liquidity_flow": {
      const title = str(p.title) ?? "تأمین نقدینگی پیشنهادی";
      const targetToman = numStr(p.targetToman ?? p.target_toman);
      if (!targetToman) throw new Error("مبلغ هدف (targetToman) در پیشنهاد مشخص نشده است.");
      const flow = await createFundingFlow(userId, {
        title,
        targetToman,
        bankShortfallToman: numStr(p.bankShortfallToman ?? p.bank_shortfall_toman) ?? null,
        targetKind: (str(p.targetKind ?? p.target_kind) as "expense" | "installment" | "cheque" | undefined) ?? "expense",
        installmentId: str(p.installmentId ?? p.installment_id) ?? null,
        chequeId: str(p.chequeId ?? p.cheque_id) ?? null,
        budgetId: str(p.budgetId ?? p.budget_id) ?? null,
        budgetItemId: str(p.budgetItemId ?? p.budget_item_id) ?? null,
        budgetTag: str(p.budgetTag ?? p.budget_tag) ?? null,
        sourceAccountId: str(p.sourceAccountId ?? p.source_account_id) ?? null,
        exchangeTomanAccountId: str(p.exchangeTomanAccountId ?? p.exchange_toman_account_id) ?? null,
        destBankAccountId: str(p.destBankAccountId ?? p.dest_bank_account_id) ?? null,
        exchangeRateToman: numStr(p.exchangeRateToman ?? p.exchange_rate_toman) ?? null,
        plannedSellQty: numStr(p.plannedSellQty ?? p.planned_sell_qty) ?? null,
        notes: str(p.notes) ?? null,
      });
      return { entityType: "liquidity_funding_flow", entityId: flow.id };
    }

    case "execute_liquidity_fx": {
      const flowId = str(p.flowId ?? p.flow_id);
      const actualSellQty = numStr(p.actualSellQty ?? p.actual_sell_qty);
      const exchangeRateToman = numStr(p.exchangeRateToman ?? p.exchange_rate_toman);
      if (!flowId || !actualSellQty || !exchangeRateToman) {
        throw new Error("شناسه جریان، مقدار فروش و نرخ تبدیل برای ثبت فروش الزامی هستند.");
      }
      const flow = await executeFxStep(userId, flowId, {
        sourceAccountId: str(p.sourceAccountId ?? p.source_account_id) ?? null,
        exchangeTomanAccountId: str(p.exchangeTomanAccountId ?? p.exchange_toman_account_id) ?? null,
        actualSellQty,
        exchangeRateToman,
        tradeFeeToman: numStr(p.tradeFeeToman ?? p.trade_fee_toman) ?? null,
        entryDate: str(p.entryDate ?? p.entry_date) ?? todayIso(),
        isSupplementary: Boolean(p.isSupplementary ?? p.is_supplementary),
      });
      return { entityType: "journal_entry", entityId: flow.fxEntryId ?? flow.id };
    }

    case "execute_liquidity_transfer": {
      const flowId = str(p.flowId ?? p.flow_id);
      const actualTransferToman = numStr(p.actualTransferToman ?? p.actual_transfer_toman);
      if (!flowId || !actualTransferToman) {
        throw new Error("شناسه جریان و مبلغ برداشت از صرافی برای ثبت انتقال الزامی هستند.");
      }
      const flow = await executeTransferStep(userId, flowId, {
        exchangeTomanAccountId: str(p.exchangeTomanAccountId ?? p.exchange_toman_account_id) ?? null,
        destBankAccountId: str(p.destBankAccountId ?? p.dest_bank_account_id) ?? null,
        actualTransferToman,
        transferFeeToman: numStr(p.transferFeeToman ?? p.transfer_fee_toman) ?? null,
        entryDate: str(p.entryDate ?? p.entry_date) ?? todayIso(),
      });
      return { entityType: "journal_entry", entityId: flow.transferEntryId ?? flow.id };
    }

    case "execute_liquidity_expense": {
      const flowId = str(p.flowId ?? p.flow_id);
      const actualExpenseToman = numStr(p.actualExpenseToman ?? p.actual_expense_toman);
      if (!flowId || !actualExpenseToman) {
        throw new Error("شناسه جریان و مبلغ پرداخت نهایی برای ثبت هزینه الزامی هستند.");
      }
      const flow = await executeExpenseStep(userId, flowId, {
        payAccountId: str(p.payAccountId ?? p.pay_account_id) ?? null,
        actualExpenseToman,
        entryDate: str(p.entryDate ?? p.entry_date) ?? todayIso(),
        description: str(p.description) ?? null,
        categoryId: str(p.categoryId ?? p.category_id) ?? null,
        closeItem: p.closeItem === undefined ? true : Boolean(p.closeItem),
      });
      return { entityType: "journal_entry", entityId: flow.expenseEntryId ?? flow.id };
    }

    case "pay_installment": {
      const installmentId = str(p.installmentId ?? p.installment_id);
      const cashAccountId = str(p.cashAccountId ?? p.cash_account_id ?? p.accountId ?? p.account_id);
      if (!installmentId || !cashAccountId) {
        throw new Error("شناسه قسط و حساب پرداخت بانکی برای پرداخت قسط الزامی هستند.");
      }
      const payToman = numStr(p.payToman ?? p.pay_toman ?? p.amountToman ?? p.amount_toman);
      const res = await payInstallment(installmentId, cashAccountId, userId, payToman);
      return { entityType: "journal_entry", entityId: res.id || installmentId };
    }

    case "import_bank_sms": {
      const inboxId = str(p.inboxId ?? p.inbox_id);
      const source = str(p.source) ?? "پیامک بانکی";
      const type = (str(p.type) as "expense" | "income" | "transfer" | undefined) ?? "expense";
      const accountId = str(p.accountId ?? p.account_id);
      const amountToman = numStr(p.amountToman ?? p.amount_toman);
      const date = str(p.date) ?? todayIso();
      const description = str(p.description) ?? "تراکنش پیامک بانکی";
      const expectedRate = numStr(p.expectedRate ?? p.expected_rate) ?? "100000";
      if (!accountId || !amountToman) {
        throw new Error("حساب بانکی و مبلغ تراکنش برای ثبت پیامک الزامی هستند.");
      }
      const fd = new FormData();
      if (inboxId) fd.set("inboxId", inboxId);
      fd.set("openingConfirmed", "yes");
      fd.set("source", source);
      fd.set("type", type);
      fd.set("accountId", accountId);
      const destId = str(p.destinationId ?? p.destination_id);
      if (destId) fd.set("destinationId", destId);
      const catId = str(p.categoryId ?? p.category_id);
      if (catId) fd.set("categoryId", catId);
      fd.set("amountToman", amountToman);
      fd.set("date", date);
      fd.set("description", description);
      fd.set("confirmed", "yes");
      fd.set("rateConfirmed", "yes");
      fd.set("expectedRate", expectedRate);
      if (p.allowSimilar) fd.set("allowSimilar", "yes");

      const res = await confirmBankImportAction(fd);
      if (!res.ok) throw new Error(res.message);
      return { entityType: "journal_entry", entityId: res.entryId ?? inboxId ?? "" };
    }

    default:
      throw new Error(`نوع اقدام پشتیبانی‌نشده: ${String(actionType)}`);
  }
}

export async function decideAgentProposal(
  userId: string,
  proposalId: string,
  decision: "approve" | "reject",
): Promise<AgentProposalMeta> {
  await ensureAgentProposalSchema();

  const [row] = await db
    .select()
    .from(agentActionProposals)
    .where(and(eq(agentActionProposals.id, proposalId), eq(agentActionProposals.userId, userId)))
    .limit(1);

  if (!row) throw new Error("پیشنهاد اقدام پیدا نشد.");

  if (row.status === "executed" || row.status === "rejected") {
    return serializeProposal(row);
  }

  if (decision === "reject") {
    const [updated] = await db
      .update(agentActionProposals)
      .set({
        status: "rejected",
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(agentActionProposals.id, proposalId), eq(agentActionProposals.userId, userId)))
      .returning();
    return serializeProposal(updated);
  }

  // Human explicitly approved — mark approved first, then execute idempotently
  await db
    .update(agentActionProposals)
    .set({ status: "approved", decidedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(agentActionProposals.id, proposalId), eq(agentActionProposals.userId, userId)));

  try {
    const result = await executeProposalPayload(
      userId,
      row.actionType as AgentActionType,
      (row.payloadJson ?? {}) as Record<string, unknown>,
    );
    const [executed] = await db
      .update(agentActionProposals)
      .set({
        status: "executed",
        executedEntityType: result.entityType,
        executedEntityId: result.entityId,
        executionError: null,
        updatedAt: new Date(),
      })
      .where(and(eq(agentActionProposals.id, proposalId), eq(agentActionProposals.userId, userId)))
      .returning();
    return serializeProposal(executed);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "خطا در اجرای اقدام پیشنهادی";
    const [failed] = await db
      .update(agentActionProposals)
      .set({
        status: "failed",
        executionError: msg,
        updatedAt: new Date(),
      })
      .where(and(eq(agentActionProposals.id, proposalId), eq(agentActionProposals.userId, userId)))
      .returning();
    return serializeProposal(failed);
  }
}
