import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, agentActionProposals, assistantMessages, budgets, cheques, entryFxSnapshots } from "@/db/schema";
import { D } from "@/domain/decimal";
import { ensureFeeExpenseAccount, ensureSystemAccount, MISC_EXPENSE_CODE, resolveExpenseCounterAccount, resolveIncomeCounterAccount } from "@/features/accounts/systemAccounts";
import { clearChequeInTx } from "@/features/cheques/service";
import { recordExpense, recordIncome, recordTransfer } from "@/features/ledger/service";
import {
  createFundingFlow,
  executeExpenseStep,
  executeFxStep,
  executeTransferStep,
} from "@/features/liquidity/service";
import { payInstallment } from "@/features/planning/service";
import { recordBnplPurchase } from "@/features/planning/bnplCreditService";
import { adjustToReported, recordBalanceCheckpoint } from "@/features/reconcile/service";
import { normalizeTag } from "@/features/tags/normalize";
import { confirmBankImportAction } from "@/app/actions/bankImport";
import { getLatestUsdIrtRateForUser } from "@/lib/fx";
import { addMonthsIso, todayIso } from "@/lib/format";
import type { AgentProposalMeta } from "./store";

export type AgentActionType =
  | "create_liquidity_flow"
  | "execute_liquidity_fx"
  | "execute_liquidity_transfer"
  | "execute_liquidity_expense"
  | "pay_installment"
  | "import_bank_sms"
  | "record_transaction"
  | "create_budget"
  | "update_budget"
  | "clear_cheque"
  | "reconcile_adjust"
  | "record_bnpl_purchase";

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
      const explicitExpected = numStr(p.expectedRate ?? p.expected_rate);
      const userFx = explicitExpected ? null : await getLatestUsdIrtRateForUser(userId).catch(() => null);
      const expectedRate = explicitExpected ?? (userFx && D(userFx.rate || "0").gt(0) ? D(userFx.rate).toFixed(0) : undefined);
      if (!expectedRate) {
        throw new Error("نرخ ارز فعلی برای ثبت تراکنش پیامکی ثبت نشده است. ابتدا نرخ دلار را در تنظیمات ثبت کنید.");
      }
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

    case "record_transaction": {
      const txType = (str(p.type) as "expense" | "income" | "transfer" | undefined) ?? "expense";
      const accountId = str(p.accountId ?? p.account_id);
      const amountToman = numStr(p.amountToman ?? p.amount_toman);
      const feeToman = numStr(p.feeToman ?? p.fee_toman);
      const entryDate = str(p.date ?? p.entryDate ?? p.entry_date) ?? todayIso();
      const description = str(p.description) ?? "تراکنش ثبت‌شده توسط دستیار";
      const categoryId = str(p.categoryId ?? p.category_id) ?? null;
      if (!accountId || !amountToman || D(amountToman).lte(0)) {
        throw new Error("شناسه حساب و مبلغ معتبر برای ثبت تراکنش الزامی هستند.");
      }
      const [acc] = await db
        .select({ id: accounts.id, assetId: accounts.assetId })
        .from(accounts)
        .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId), isNull(accounts.deletedAt)))
        .limit(1);
      if (!acc?.assetId) throw new Error("حساب انتخاب‌شده پیدا نشد.");

      if (!p.allowDuplicate && !p.allow_duplicate) {
        const dupCheck = await db.execute(sql`
          select je.id from journal_entries je
          join entry_fx_snapshots fs on fs.entry_id = je.id
          where je.user_id = ${userId} and je.status = 'posted' and je.entry_date = ${entryDate}
            and je.type = ${txType} and je.description = ${description}
            and abs(fs.irt_amount::numeric - ${D(amountToman).toFixed(0)}::numeric) < 1
          limit 1
        `);
        if (dupCheck.rows.length > 0) {
          throw new Error("تراکنش مشابهی با همین تاریخ، مبلغ و شرح قبلاً ثبت شده است.");
        }
      }

      const explicitRate = numStr(p.fxRateToman ?? p.fx_rate_toman);
      const userFx = explicitRate ? null : await getLatestUsdIrtRateForUser(userId).catch(() => null);
      const rateStr = explicitRate ?? (userFx && D(userFx.rate || "0").gt(0) ? D(userFx.rate).toFixed(0) : undefined);
      if (!rateStr || D(rateStr).lte(0)) {
        throw new Error("نرخ ارز فعلی برای محاسبه ارزش دلاری تراکنش موجود نیست. لطفاً نرخ دلار را تنظیم کنید.");
      }
      const rate = D(rateStr);
      const qty = D(amountToman);
      const baseValue = qty.div(rate).toString();

      if (txType === "transfer") {
        const destId = str(p.destinationAccountId ?? p.destination_account_id ?? p.destinationId ?? p.destination_id);
        if (!destId || destId === acc.id) throw new Error("حساب مقصد معتبر برای انتقال الزامی است.");
        const feeDec = feeToman && D(feeToman).gt(0) ? D(feeToman) : null;
        const feeAccount = feeDec ? await ensureFeeExpenseAccount(userId) : null;
        const entry = await recordTransfer({
          entryDate,
          description,
          fromAccountId: acc.id,
          toAccountId: destId,
          assetId: acc.assetId,
          quantity: qty.toFixed(0),
          unitPrice: D("1").div(rate).toString(),
          feeBase: feeDec ? feeDec.div(rate).toString() : undefined,
          feeAccountId: feeAccount?.id ?? undefined,
          feeAssetId: acc.assetId,
          userId,
          preventOverdraft: true,
        });
        return { entityType: "journal_entry", entityId: entry.id };
      }

      if (txType === "income") {
        const incAcc = (await resolveIncomeCounterAccount(userId)) ?? (await ensureSystemAccount({ code: "4090", name: "سایر درآمدها", type: "income", userId }));
        if (!incAcc) throw new Error("حساب سیستمی درآمد پیدا نشد.");
        const entry = await recordIncome({
          entryDate,
          description,
          cashAccountId: acc.id,
          categoryAccountId: incAcc.id,
          assetId: acc.assetId,
          quantity: qty.toFixed(0),
          baseValue,
          categoryId,
          userId,
        });
        await db.insert(entryFxSnapshots).values({ entryId: entry.id, irtAmount: qty.toFixed(0), usdAmount: baseValue, fxRate: rate.toFixed(0), rateSource: "manual", rateDate: entryDate }).onConflictDoNothing();
        return { entityType: "journal_entry", entityId: entry.id };
      }

      const expAcc = (await resolveExpenseCounterAccount(userId)) ?? (await ensureSystemAccount({ code: MISC_EXPENSE_CODE, name: "هزینه متفرقه", type: "expense", userId }));
      if (!expAcc) throw new Error("حساب سیستمی هزینه پیدا نشد.");
      const entry = await recordExpense({
        entryDate,
        description,
        cashAccountId: acc.id,
        categoryAccountId: expAcc.id,
        assetId: acc.assetId,
        quantity: qty.toFixed(0),
        baseValue,
        categoryId,
        userId,
        preventOverdraft: true,
      });
      await db.insert(entryFxSnapshots).values({ entryId: entry.id, irtAmount: qty.toFixed(0), usdAmount: baseValue, fxRate: rate.toFixed(0), rateSource: "manual", rateDate: entryDate }).onConflictDoNothing();
      return { entityType: "journal_entry", entityId: entry.id };
    }

    case "create_budget": {
      const name = str(p.name ?? p.title);
      const amountToman = numStr(p.amountToman ?? p.amount_toman ?? p.amountBase);
      if (!name || !amountToman || D(amountToman).lte(0)) {
        throw new Error("نام بودجه و مبلغ معتبر الزامی هستند.");
      }
      const today = todayIso();
      const periodStart = str(p.periodStart ?? p.period_start) ?? today;
      const periodEnd = str(p.periodEnd ?? p.period_end) ?? addMonthsIso(periodStart, 1);
      const tag = normalizeTag(str(p.tag) ?? name.replace(/\s+/g, "_").slice(0, 32)) ?? "بودجه_جدید";
      const [created] = await db
        .insert(budgets)
        .values({
          userId,
          name: name.slice(0, 80),
          tag,
          amountBase: D(amountToman).toFixed(0),
          periodStart,
          periodEnd,
          template: "custom",
        })
        .returning({ id: budgets.id });
      return { entityType: "budget", entityId: created.id };
    }

    case "update_budget": {
      const budgetId = str(p.budgetId ?? p.budget_id);
      if (!budgetId) throw new Error("شناسه بودجه (budgetId) برای ویرایش الزامی است.");
      const [existing] = await db
        .select({ id: budgets.id })
        .from(budgets)
        .where(and(eq(budgets.id, budgetId), eq(budgets.userId, userId), isNull(budgets.deletedAt)))
        .limit(1);
      if (!existing) throw new Error("بودجه مورد نظر پیدا نشد.");

      const updates: Partial<typeof budgets.$inferInsert> = { updatedAt: new Date() };
      let changed = 0;
      const nextName = str(p.name ?? p.title);
      if (nextName) {
        updates.name = nextName.slice(0, 80);
        changed++;
      }
      const nextAmount = numStr(p.amountToman ?? p.amount_toman ?? p.amountBase);
      if (nextAmount !== undefined) {
        if (D(nextAmount).lte(0)) throw new Error("مبلغ بودجه باید بیشتر از صفر باشد.");
        updates.amountBase = D(nextAmount).toFixed(0);
        changed++;
      }
      const nextStart = str(p.periodStart ?? p.period_start);
      if (nextStart) {
        updates.periodStart = nextStart;
        changed++;
      }
      const nextEnd = str(p.periodEnd ?? p.period_end);
      if (nextEnd) {
        updates.periodEnd = nextEnd;
        changed++;
      }
      const nextTag = str(p.tag);
      if (nextTag) {
        const norm = normalizeTag(nextTag);
        if (norm) {
          updates.tag = norm;
          changed++;
        }
      }
      const nextPriority = str(p.priority);
      if (nextPriority && ["urgent", "essential", "optional", "forgotten"].includes(nextPriority)) {
        updates.priority = nextPriority;
        changed++;
      }
      const nextStatus = str(p.itemStatus ?? p.item_status);
      if (nextStatus && ["registered", "awaiting_funding", "funded", "paid", "cancelled"].includes(nextStatus)) {
        updates.itemStatus = nextStatus;
        changed++;
      }
      if (changed === 0) throw new Error("حداقل یک فیلد معتبر برای ویرایش بودجه لازم است.");
      await db
        .update(budgets)
        .set(updates)
        .where(and(eq(budgets.id, budgetId), eq(budgets.userId, userId)));
      return { entityType: "budget", entityId: budgetId };
    }

    case "clear_cheque": {
      const chequeId = str(p.chequeId ?? p.cheque_id);
      const accountId = str(p.accountId ?? p.account_id);
      const entryDate = str(p.entryDate ?? p.entry_date) ?? todayIso();
      if (!chequeId) throw new Error("شناسه چک الزامی است.");
      return db.transaction(async (tx) => {
        const [chq] = await tx
          .select()
          .from(cheques)
          .where(and(eq(cheques.id, chequeId), eq(cheques.userId, userId)))
          .limit(1);
        if (!chq) throw new Error("چک پیدا نشد.");
        if (chq.status !== "pending") throw new Error("این چک قبلاً تعیین تکلیف شده است.");
        const payAccId = accountId ?? chq.accountId;
        if (!payAccId) throw new Error("حساب بانکی برای پاس کردن چک مشخص نشده است.");
        const [acc] = await tx
          .select({ id: accounts.id, assetId: accounts.assetId })
          .from(accounts)
          .where(and(eq(accounts.id, payAccId), eq(accounts.userId, userId), isNull(accounts.deletedAt)))
          .limit(1);
        if (!acc?.assetId) throw new Error("حساب بانکی چک پیدا نشد.");
        const userFx = await getLatestUsdIrtRateForUser(userId, tx).catch(() => null);
        if (!userFx || !D(userFx.rate || "0").gt(0)) {
          throw new Error("نرخ ارز فعلی برای ثبت تسویه چک موجود نیست.");
        }
        const rate = D(userFx.rate);
        const qty = D(chq.amountToman || "0");
        const baseValue = qty.div(rate).toString();
        const isIssued = chq.direction === "issued";
        const counter = isIssued
          ? (await resolveExpenseCounterAccount(userId, tx)) ?? (await ensureSystemAccount({ code: MISC_EXPENSE_CODE, name: "هزینه متفرقه", type: "expense", userId, client: tx }))
          : (await resolveIncomeCounterAccount(userId, tx)) ?? (await ensureSystemAccount({ code: "4090", name: "سایر درآمدها", type: "income", userId, client: tx }));
        if (!counter) throw new Error("حساب سیستمی طرف مقابل پیدا نشد.");
        const entry = isIssued
          ? await recordExpense({ entryDate, description: `پاس شدن چک صیادی ${chq.counterparty}`, cashAccountId: acc.id, categoryAccountId: counter.id, assetId: acc.assetId, quantity: qty.toFixed(0), baseValue, userId, preventOverdraft: true }, tx)
          : await recordIncome({ entryDate, description: `وصول چک صیادی ${chq.counterparty}`, cashAccountId: acc.id, categoryAccountId: counter.id, assetId: acc.assetId, quantity: qty.toFixed(0), baseValue, userId }, tx);
        await clearChequeInTx(tx, { chequeId: chq.id, userId, entryId: entry.id, type: isIssued ? "expense" : "income" });
        return { entityType: "cheque", entityId: chq.id };
      });
    }

    case "reconcile_adjust": {
      const checkpointId = str(p.checkpointId ?? p.checkpoint_id);
      const note = str(p.note) ?? "اصلاح مغایرت با تأیید از دستیار هوشمند";
      if (checkpointId) {
        const res = await adjustToReported(userId, checkpointId, { note });
        return { entityType: "journal_entry", entityId: res.entryId };
      }
      const accountId = str(p.accountId ?? p.account_id);
      const reportedQty = numStr(p.reportedQty ?? p.reported_qty ?? p.actualBalance);
      const asOf = str(p.asOf ?? p.as_of) ?? todayIso();
      if (!accountId || reportedQty === undefined) {
        throw new Error("شناسه حساب و موجودی واقعی برای اصلاح مغایرت الزامی هستند.");
      }
      const cp = await recordBalanceCheckpoint({
        userId,
        accountId,
        asOf,
        balance: reportedQty,
        source: "manual",
      });
      const res = await adjustToReported(userId, cp.id, { note });
      return { entityType: "journal_entry", entityId: res.entryId };
    }

    case "record_bnpl_purchase": {
      const title = str(p.title);
      const totalAmountToman = numStr(p.totalAmountToman ?? p.total_amount_toman ?? p.amountToman ?? p.amount_toman);
      const providerName = str(p.providerName ?? p.provider_name) ?? "سرویس اعتباری";
      if (!title || !totalAmountToman || D(totalAmountToman).lte(0)) {
        throw new Error("عنوان خرید و مبلغ کل معتبر برای ثبت خرید اعتباری الزامی هستند.");
      }
      const downPaymentToman = numStr(p.downPaymentToman ?? p.down_payment_toman) ?? "0";
      const bankAccountId = str(p.bankAccountId ?? p.bank_account_id ?? p.accountId ?? p.account_id) ?? null;
      const instCountRaw = Number(p.installmentCount ?? p.installment_count);
      const modeRaw = str(p.purchaseMode ?? p.purchase_mode);
      const purchaseMode = modeRaw === "in_person" ? "in_person" : "online";
      const res = await recordBnplPurchase(userId, {
        creditLineId: str(p.creditLineId ?? p.credit_line_id) ?? null,
        providerName,
        title,
        merchantName: str(p.merchantName ?? p.merchant_name) ?? null,
        purchaseMode,
        totalAmountToman,
        downPaymentToman,
        bankAccountId,
        categoryId: str(p.categoryId ?? p.category_id) ?? null,
        installmentCount: Number.isFinite(instCountRaw) && instCountRaw > 0 ? Math.round(instCountRaw) : 4,
        purchaseDate: str(p.purchaseDate ?? p.purchase_date) ?? null,
        firstDueDate: str(p.firstDueDate ?? p.first_due_date) ?? null,
        interestRate: numStr(p.interestRate ?? p.interest_rate) ?? "0",
        note: str(p.note) ?? null,
      });
      return { entityType: "debt", entityId: res.debtId };
    }

    default:
      throw new Error(`نوع اقدام پشتیبانی‌نشده: ${String(actionType)}`);
  }
}

async function syncProposalStatusInMessages(
  userId: string,
  conversationId: string | null | undefined,
  updated: AgentProposalMeta,
): Promise<void> {
  if (!conversationId) return;
  try {
    const rows = await db
      .select({ id: assistantMessages.id, meta: assistantMessages.meta })
      .from(assistantMessages)
      .where(
        and(
          eq(assistantMessages.userId, userId),
          eq(assistantMessages.conversationId, conversationId),
          sql`${assistantMessages.meta}::text like ${`%${updated.id}%`}`,
        ),
      );
    for (const row of rows) {
      const meta = (row.meta ?? {}) as { actionProposals?: AgentProposalMeta[]; [k: string]: unknown };
      if (!Array.isArray(meta.actionProposals)) continue;
      const idx = meta.actionProposals.findIndex((a) => a.id === updated.id);
      if (idx === -1) continue;
      const nextList = meta.actionProposals.map((a, i) => (i === idx ? updated : a));
      await db
        .update(assistantMessages)
        .set({ meta: { ...meta, actionProposals: nextList } })
        .where(and(eq(assistantMessages.id, row.id), eq(assistantMessages.userId, userId)));
      break;
    }
  } catch {
    // Non-fatal: history sync should never block proposal execution
  }
}

export async function decideAgentProposal(
  userId: string,
  proposalId: string,
  decision: "approve" | "reject",
): Promise<AgentProposalMeta> {
  await ensureAgentProposalSchema();

  const [existing] = await db
    .select()
    .from(agentActionProposals)
    .where(and(eq(agentActionProposals.id, proposalId), eq(agentActionProposals.userId, userId)))
    .limit(1);

  if (!existing) throw new Error("پیشنهاد اقدام پیدا نشد.");
  if (existing.status === "executed" || existing.status === "rejected" || existing.status === "approved") {
    return serializeProposal(existing);
  }

  if (decision === "reject") {
    const [updated] = await db
      .update(agentActionProposals)
      .set({
        status: "rejected",
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(agentActionProposals.id, proposalId),
          eq(agentActionProposals.userId, userId),
          inArray(agentActionProposals.status, ["pending", "failed"]),
        ),
      )
      .returning();
    if (!updated) {
      const [latest] = await db.select().from(agentActionProposals).where(eq(agentActionProposals.id, proposalId)).limit(1);
      return serializeProposal(latest ?? existing);
    }
    const serialized = serializeProposal(updated);
    await syncProposalStatusInMessages(userId, updated.conversationId, serialized);
    return serialized;
  }

  // Atomic lock: only transition pending/failed -> approved once to prevent double execution
  const [locked] = await db
    .update(agentActionProposals)
    .set({ status: "approved", decidedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(agentActionProposals.id, proposalId),
        eq(agentActionProposals.userId, userId),
        inArray(agentActionProposals.status, ["pending", "failed"]),
      ),
    )
    .returning();

  if (!locked) {
    const [latest] = await db.select().from(agentActionProposals).where(eq(agentActionProposals.id, proposalId)).limit(1);
    return serializeProposal(latest ?? existing);
  }

  try {
    const result = await executeProposalPayload(
      userId,
      locked.actionType as AgentActionType,
      (locked.payloadJson ?? {}) as Record<string, unknown>,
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
    const serialized = serializeProposal(executed);
    await syncProposalStatusInMessages(userId, executed.conversationId, serialized);
    return serialized;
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
    const serialized = serializeProposal(failed);
    await syncProposalStatusInMessages(userId, failed.conversationId, serialized);
    return serialized;
  }
}
