/**
 * دفتر چک — cheques issued by the user and cheques the user holds.
 *
 * A pending cheque is PLANNING, never ledger: it moves the cash forecast and
 * raises reminders. It posts only when recorded as cleared through the
 * ordinary transaction form — `clearChequeInTx` runs inside that form's
 * database transaction, so a cheque is never «پاس شد» without its entry, nor
 * the entry without the cheque. Reversing that entry returns the cheque to
 * pending (`revertClearedChequeInTx`).
 *
 * Stablecoin Funding Plan (drizzle/0069):
 * Issued cheques can carry a funding plan (USDT/USDC sale -> bank transfer ->
 * cheque clearing) with direct links to real posted journal entries from `/new`.
 *
 * Every function takes the owner's id and scopes by it; there is no NULL-owner
 * cheque.
 */
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, cheques, debts, events, installments, journalEntries } from "@/db/schema";
import { D } from "@/domain/decimal";
import { resolveDirection } from "@/features/planning/obligations";

export type ChequeDirection = "issued" | "received";
export type ChequeStatus = "pending" | "cleared" | "bounced" | "cancelled";
export type ChequeFundingStatus = "unplanned" | "planned" | "sold" | "transferred" | "funded";
export type ChequeFundingAsset = "USDT" | "USDC";

export const CHEQUE_STATUS_LABEL: Record<ChequeStatus, string> = {
  pending: "در جریان",
  cleared: "پاس شد",
  bounced: "برگشتی",
  cancelled: "باطل / عودت",
};

export const CHEQUE_FUNDING_STATUS_LABEL: Record<ChequeFundingStatus, string> = {
  unplanned: "برنامه‌ریزی نشده",
  planned: "برنامه تأمین ثبت شد",
  sold: "استیبل‌کوین فروخته شد",
  transferred: "وجه به بانک منتقل شد",
  funded: "موجودی بانک آماده است",
};

export type ChequeFundingPlan = {
  assetSymbol: ChequeFundingAsset;
  sourceAccountId?: string | null;
  sourceAccountName?: string | null;
  sourceVenueName?: string | null;
  exchangeTomanAccountId?: string | null;
  exchangeTomanAccountName?: string | null;
  destBankAccountId?: string | null;
  targetToman: string;
  rateIrtPerUsd: string;
  plannedSellQty: string;
  note?: string | null;
  updatedAt?: string;
};

/** Transaction types that can settle a cheque, by the way money moves. */
export const CLEARING_TYPES: Record<ChequeDirection, readonly string[]> = {
  issued: ["expense", "debt_repayment", "transfer", "buy"],
  received: ["income", "debt_repayment", "transfer", "sell"],
};

/** Manual state changes. «پاس شد» is not here: it happens only with its entry. */
const TRANSITIONS: Record<ChequeStatus, readonly ChequeStatus[]> = {
  pending: ["bounced", "cancelled"],
  bounced: ["pending", "cancelled"],
  cancelled: ["pending"],
  cleared: [],
};

export type ChequeInput = {
  direction: ChequeDirection;
  counterparty: string;
  amountToman: string;
  dueDate: string;
  accountId?: string | null;
  sayadId?: string | null;
  serial?: string | null;
  bankName?: string | null;
  installmentId?: string | null;
  /** Issued toward a planned event (not with an installment). */
  eventId?: string | null;
  note?: string | null;
};

export type ChequeRow = {
  id: string;
  direction: ChequeDirection;
  counterparty: string;
  amountToman: string;
  dueDate: string;
  accountId: string | null;
  accountName: string | null;
  accountBankName: string | null;
  accountWalletName: string | null;
  sayadId: string | null;
  serial: string | null;
  bankName: string | null;
  installmentId: string | null;
  installmentSeq: number | null;
  debtTitle: string | null;
  debtId: string | null;
  eventId: string | null;
  eventName: string | null;
  /** The event budget's hashtag — the cleared expense carries it, so it counts as spent. */
  eventTag: string | null;
  note: string | null;
  status: ChequeStatus;
  statusChangedAt: string | null;
  /** When the cheque was recorded (timestamptz text). */
  createdAt: string | null;
  clearedEntryId: string | null;
  clearedDate: string | null;
  issueDate: string | null;
  sayadStage: string | null;
  fundingStatus: ChequeFundingStatus;
  fundingPlan: ChequeFundingPlan | null;
  saleEntryId: string | null;
  saleEntryDate: string | null;
  saleEntryDescription: string | null;
  saleEntryAmountToman: string | null;
  transferEntryId: string | null;
  transferEntryDate: string | null;
  transferEntryDescription: string | null;
  transferEntryAmountToman: string | null;
};

export type FundingCandidateEntry = {
  id: string;
  entryDate: string;
  type: string;
  description: string;
  amountToman: string | null;
};

const clean = (v: string | null | undefined) => {
  const t = (v ?? "").trim();
  return t ? t : null;
};

let fundingSchemaReady: Promise<void> | null = null;

/**
 * Ensures 0069 cheque funding columns exist even if a live DB has not yet run
 * `npm run db:migrate`. Runs at most once per process.
 */
export async function ensureChequeFundingSchema(): Promise<void> {
  if (!fundingSchemaReady) {
    fundingSchemaReady = (async () => {
      await db.execute(sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS funding_status text NOT NULL DEFAULT 'unplanned'`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS funding_plan_json jsonb`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS sale_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS transfer_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS issue_date date`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS sayad_stage text NOT NULL DEFAULT 'registered_local'`)).catch(() => {});
    })().catch((err) => {
      fundingSchemaReady = null;
      throw err;
    });
  }
  return fundingSchemaReady;
}

/** Persian/Arabic digits → ASCII, everything else dropped. */
export function normalizeSayadId(v: string | null | undefined): string | null {
  const digits = (v ?? "")
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "");
  return digits ? digits : null;
}

async function assertOwnMoneyAccount(userId: string, accountId: string, client: any = db) {
  const [acc] = await client
    .select({ userId: accounts.userId, type: accounts.type, deletedAt: accounts.deletedAt, name: accounts.name })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .limit(1);
  if (!acc || acc.userId !== userId || acc.type !== "asset" || acc.deletedAt) {
    throw new Error("حساب انتخاب‌شده متعلق به شما نیست.");
  }
  return acc;
}

async function assertOwnPayableInstallment(userId: string, installmentId: string) {
  const [row] = await db
    .select({ owner: debts.userId, direction: debts.direction, status: installments.status })
    .from(installments)
    .innerJoin(debts, eq(debts.id, installments.debtId))
    .where(eq(installments.id, installmentId))
    .limit(1);
  if (!row || row.owner !== userId) throw new Error("قسط انتخاب‌شده متعلق به شما نیست.");
  if (resolveDirection(row.direction) !== "payable") throw new Error("چک صادره فقط به قسطی وصل می‌شود که شما می‌پردازید.");
  if (row.status === "paid") throw new Error("این قسط قبلاً پرداخت شده است.");
}

export async function createCheque(userId: string, input: ChequeInput): Promise<string> {
  const counterparty = clean(input.counterparty);
  if (!counterparty || counterparty.length > 120) throw new Error("نام طرف حساب را وارد کنید.");
  let amount;
  try {
    amount = D(input.amountToman);
  } catch {
    throw new Error("مبلغ چک معتبر نیست.");
  }
  if (!amount.gt(0)) throw new Error("مبلغ چک باید بیشتر از صفر باشد.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) || Number.isNaN(Date.parse(`${input.dueDate}T00:00:00Z`))) {
    throw new Error("تاریخ سررسید معتبر نیست.");
  }
  const sayadId = normalizeSayadId(input.sayadId);
  if (sayadId && sayadId.length !== 16) throw new Error("شناسه صیادی باید ۱۶ رقم باشد.");
  const accountId = clean(input.accountId);
  if (input.direction === "issued" && !accountId) throw new Error("حسابی را که چک از آن کشیده شده انتخاب کنید.");
  if (accountId) await assertOwnMoneyAccount(userId, accountId);
  const installmentId = input.direction === "issued" ? clean(input.installmentId) : null;
  if (installmentId) await assertOwnPayableInstallment(userId, installmentId);
  const eventId = input.direction === "issued" && !installmentId ? clean(input.eventId) : null;
  if (eventId) {
    const [ev] = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.userId, userId), sql`${events.deletedAt} is null`, eq(events.status, "planned")))
      .limit(1);
    if (!ev) throw new Error("رویداد پیدا نشد.");
  }

  try {
    const [row] = await db
      .insert(cheques)
      .values({
        userId,
        direction: input.direction,
        counterparty,
        amountToman: amount.toFixed(0),
        dueDate: input.dueDate,
        accountId,
        sayadId,
        serial: clean(input.serial)?.slice(0, 40) ?? null,
        bankName: input.direction === "received" ? (clean(input.bankName)?.slice(0, 60) ?? null) : null,
        installmentId,
        eventId,
        note: clean(input.note)?.slice(0, 500) ?? null,
      })
      .returning({ id: cheques.id });
    return row.id;
  } catch (e: any) {
    if (String(e?.message ?? "").includes("cheques_user_sayad_uq") || e?.code === "23505" || e?.cause?.code === "23505") {
      throw new Error("چکی با این شناسه صیادی قبلاً ثبت شده است.");
    }
    throw e;
  }
}

export async function listCheques(userId: string): Promise<ChequeRow[]> {
  await ensureChequeFundingSchema().catch(() => {});
  const res = await db.execute(sql`
    select c.id, c.direction, c.counterparty, c.amount_toman::text as "amountToman",
           c.due_date::text as "dueDate", c.account_id as "accountId", a.name as "accountName",
           a.bank_name as "accountBankName", w.name as "accountWalletName",
           c.sayad_id as "sayadId", c.serial, c.bank_name as "bankName",
           c.installment_id as "installmentId",
           i.seq as "installmentSeq", d.title as "debtTitle",
           case when d.deleted_at is null and d.status <> 'cancelled' then d.id end as "debtId",
           c.event_id as "eventId", ev.name as "eventName", eb.tag as "eventTag",
           c.note, c.status, c.status_changed_at::text as "statusChangedAt",
           c.created_at::text as "createdAt",
           c.cleared_entry_id as "clearedEntryId", je.entry_date::text as "clearedDate",
           c.issue_date::text as "issueDate",
           c.sayad_stage as "sayadStage",
           coalesce(c.funding_status, 'unplanned') as "fundingStatus",
           c.funding_plan_json as "fundingPlan",
           c.sale_entry_id as "saleEntryId",
           se.entry_date::text as "saleEntryDate",
           se.description as "saleEntryDescription",
           sfx.irt_amount::text as "saleEntryAmountToman",
           c.transfer_entry_id as "transferEntryId",
           te.entry_date::text as "transferEntryDate",
           te.description as "transferEntryDescription",
           tfx.irt_amount::text as "transferEntryAmountToman"
    from cheques c
      left join accounts a on a.id = c.account_id
      left join wallets w on w.id = a.wallet_id
      left join installments i on i.id = c.installment_id
      left join debts d on d.id = i.debt_id
      left join events ev on ev.id = c.event_id and ev.deleted_at is null
      left join budgets eb on eb.event_id = c.event_id and eb.deleted_at is null
      left join journal_entries je on je.id = c.cleared_entry_id
      left join journal_entries se on se.id = c.sale_entry_id and se.status = 'posted'
      left join entry_fx_snapshots sfx on sfx.entry_id = se.id
      left join journal_entries te on te.id = c.transfer_entry_id and te.status = 'posted'
      left join entry_fx_snapshots tfx on tfx.entry_id = te.id
    where c.user_id = ${userId}
    order by (c.status = 'pending' or c.status = 'bounced') desc, c.due_date asc, c.created_at asc
    limit 500
  `);
  return (res.rows as any[]).map((r) => ({
    ...r,
    fundingStatus: (r.fundingStatus || "unplanned") as ChequeFundingStatus,
    fundingPlan: r.fundingPlan && typeof r.fundingPlan === "object" ? (r.fundingPlan as ChequeFundingPlan) : null,
  })) as ChequeRow[];
}

export async function getPendingCheque(userId: string, id: string): Promise<ChequeRow | null> {
  const rows = await listCheques(userId);
  return rows.find((r) => r.id === id && r.status === "pending") ?? null;
}

/**
 * Save or update the stablecoin funding plan (USDT/USDC -> Toman -> Cheque Bank)
 * for an issued cheque. Planning metadata only — never mutates the ledger.
 */
export async function saveChequeFundingPlan(
  userId: string,
  chequeId: string,
  input: {
    assetSymbol: ChequeFundingAsset;
    sourceAccountId?: string | null;
    sourceAccountName?: string | null;
    sourceVenueName?: string | null;
    exchangeTomanAccountId?: string | null;
    exchangeTomanAccountName?: string | null;
    destBankAccountId?: string | null;
    targetToman: string;
    rateIrtPerUsd: string;
    plannedSellQty?: string | null;
    fundingStatus?: ChequeFundingStatus | null;
    note?: string | null;
  },
): Promise<{ fundingPlan: ChequeFundingPlan; fundingStatus: ChequeFundingStatus }> {
  await ensureChequeFundingSchema();
  if (input.assetSymbol !== "USDT" && input.assetSymbol !== "USDC") {
    throw new Error("دارایی تأمین وجه باید USDT یا USDC باشد.");
  }

  const [ch] = await db
    .select({
      id: cheques.id,
      direction: cheques.direction,
      status: cheques.status,
      accountId: cheques.accountId,
      fundingStatus: cheques.fundingStatus,
      saleEntryId: cheques.saleEntryId,
      transferEntryId: cheques.transferEntryId,
    })
    .from(cheques)
    .where(and(eq(cheques.id, chequeId), eq(cheques.userId, userId)))
    .limit(1);

  if (!ch) throw new Error("چک پیدا نشد.");
  if (ch.direction !== "issued") throw new Error("برنامه تأمین وجه فقط برای چک‌های صادره قابل تعریف است.");
  if (ch.status === "cleared" || ch.status === "cancelled") {
    throw new Error("برای چک پاس‌شده یا باطل‌شده نمی‌توان برنامه تأمین وجه تغییر داد.");
  }

  let target;
  let rate;
  try {
    target = D(input.targetToman);
    rate = D(input.rateIrtPerUsd);
  } catch {
    throw new Error("مبلغ هدف یا نرخ تبدیل معتبر نیست.");
  }
  if (!target.gt(0)) throw new Error("مبلغ هدف تأمین وجه باید بزرگ‌تر از صفر باشد.");
  if (!rate.gt(0)) throw new Error("نرخ تبدیل تومانی باید بزرگ‌تر از صفر باشد.");

  const sourceAccountId = clean(input.sourceAccountId);
  const exchangeTomanAccountId = clean(input.exchangeTomanAccountId);
  const destBankAccountId = clean(input.destBankAccountId) ?? ch.accountId;

  if (sourceAccountId) await assertOwnMoneyAccount(userId, sourceAccountId);
  if (exchangeTomanAccountId) await assertOwnMoneyAccount(userId, exchangeTomanAccountId);
  if (destBankAccountId) await assertOwnMoneyAccount(userId, destBankAccountId);

  let plannedQty = target.div(rate);
  if (input.plannedSellQty && clean(input.plannedSellQty)) {
    try {
      const explicit = D(input.plannedSellQty);
      if (explicit.gt(0)) plannedQty = explicit;
    } catch {
      // fall back to computed qty
    }
  }

  const plan: ChequeFundingPlan = {
    assetSymbol: input.assetSymbol,
    sourceAccountId,
    sourceAccountName: clean(input.sourceAccountName)?.slice(0, 120) ?? null,
    sourceVenueName: clean(input.sourceVenueName)?.slice(0, 80) ?? null,
    exchangeTomanAccountId,
    exchangeTomanAccountName: clean(input.exchangeTomanAccountName)?.slice(0, 120) ?? null,
    destBankAccountId,
    targetToman: target.toFixed(0),
    rateIrtPerUsd: rate.toFixed(0),
    plannedSellQty: plannedQty.toFixed(2),
    note: clean(input.note)?.slice(0, 300) ?? null,
    updatedAt: new Date().toISOString(),
  };

  const validStatuses: ChequeFundingStatus[] = ["unplanned", "planned", "sold", "transferred", "funded"];
  let nextStatus: ChequeFundingStatus =
    input.fundingStatus && validStatuses.includes(input.fundingStatus)
      ? input.fundingStatus
      : ch.transferEntryId
        ? "transferred"
        : ch.saleEntryId
          ? "sold"
          : (ch.fundingStatus as ChequeFundingStatus) === "unplanned"
            ? "planned"
            : ((ch.fundingStatus as ChequeFundingStatus) || "planned");

  if (nextStatus === "unplanned") nextStatus = "planned";

  await db
    .update(cheques)
    .set({
      fundingPlanJson: plan,
      fundingStatus: nextStatus,
      updatedAt: new Date(),
    })
    .where(and(eq(cheques.id, chequeId), eq(cheques.userId, userId)));

  return { fundingPlan: plan, fundingStatus: nextStatus };
}

/**
 * Connect (or unlink) an actual posted journal entry (stablecoin sale or bank transfer)
 * to an issued cheque so the user has end-to-end traceability:
 *   Stablecoin Sale (/new) <-> Bank Transfer (/new) <-> Cheque Clearing (/new).
 */
export async function linkChequeFundingEntry(
  userId: string,
  chequeId: string,
  kind: "sale" | "transfer",
  entryId: string | null,
): Promise<{ fundingStatus: ChequeFundingStatus }> {
  await ensureChequeFundingSchema();
  const [ch] = await db
    .select({
      id: cheques.id,
      direction: cheques.direction,
      status: cheques.status,
      fundingStatus: cheques.fundingStatus,
      fundingPlanJson: cheques.fundingPlanJson,
      saleEntryId: cheques.saleEntryId,
      transferEntryId: cheques.transferEntryId,
    })
    .from(cheques)
    .where(and(eq(cheques.id, chequeId), eq(cheques.userId, userId)))
    .limit(1);

  if (!ch) throw new Error("چک پیدا نشد.");
  if (ch.direction !== "issued") throw new Error("اتصال سند تأمین وجه فقط برای چک‌های صادره ممکن است.");

  const cleanedEntryId = clean(entryId);
  if (cleanedEntryId) {
    const [entry] = await db
      .select({ id: journalEntries.id, type: journalEntries.type, status: journalEntries.status })
      .from(journalEntries)
      .where(and(eq(journalEntries.id, cleanedEntryId), eq(journalEntries.userId, userId)))
      .limit(1);
    if (!entry || entry.status !== "posted") {
      throw new Error("تراکنش انتخاب‌شده پیدا نشد یا باطل شده است.");
    }
    if (kind === "sale" && !["sell", "fx"].includes(entry.type)) {
      throw new Error("برای مرحله فروش استیبل‌کوین باید یک تراکنش فروش یا تبدیل ارز انتخاب شود.");
    }
    if (kind === "transfer" && entry.type !== "transfer") {
      throw new Error("برای مرحله انتقال به بانک باید یک تراکنش انتقال انتخاب شود.");
    }
  }

  const nextSaleId = kind === "sale" ? cleanedEntryId : ch.saleEntryId;
  const nextTransferId = kind === "transfer" ? cleanedEntryId : ch.transferEntryId;
  const hasPlan = Boolean(ch.fundingPlanJson);

  let nextStatus: ChequeFundingStatus;
  if (nextTransferId) {
    nextStatus = "transferred";
  } else if (nextSaleId) {
    nextStatus = "sold";
  } else if (hasPlan) {
    nextStatus = "planned";
  } else {
    nextStatus = "unplanned";
  }

  await db
    .update(cheques)
    .set({
      saleEntryId: nextSaleId,
      transferEntryId: nextTransferId,
      fundingStatus: nextStatus,
      updatedAt: new Date(),
    })
    .where(and(eq(cheques.id, chequeId), eq(cheques.userId, userId)));

  return { fundingStatus: nextStatus };
}

/**
 * Recent posted sell/fx and transfer entries belonging to the user so they can
 * attach real transactions from `/new` directly to a cheque's funding chain.
 */
export async function listRecentFundingCandidateEntries(userId: string): Promise<{
  sales: FundingCandidateEntry[];
  transfers: FundingCandidateEntry[];
}> {
  const res = await db.execute(sql`
    select je.id, je.entry_date::text as "entryDate", je.type, je.description,
           fx.irt_amount::text as "amountToman"
    from journal_entries je
      left join entry_fx_snapshots fx on fx.entry_id = je.id
    where je.user_id = ${userId}
      and je.status = 'posted'
      and je.type in ('sell', 'fx', 'transfer')
    order by je.entry_date desc, je.created_at desc
    limit 50
  `);
  const sales: FundingCandidateEntry[] = [];
  const transfers: FundingCandidateEntry[] = [];
  for (const r of res.rows as FundingCandidateEntry[]) {
    if (r.type === "sell" || r.type === "fx") {
      if (sales.length < 20) sales.push(r);
    } else if (r.type === "transfer") {
      if (transfers.length < 20) transfers.push(r);
    }
  }
  return { sales, transfers };
}

export async function setChequeStatus(userId: string, id: string, next: ChequeStatus, dueDate?: string | null): Promise<void> {
  const [row] = await db
    .select({ status: cheques.status })
    .from(cheques)
    .where(and(eq(cheques.id, id), eq(cheques.userId, userId)))
    .limit(1);
  if (!row) throw new Error("چک پیدا نشد.");
  const current = row.status as ChequeStatus;
  if (!TRANSITIONS[current]?.includes(next)) {
    throw new Error(
      current === "cleared"
        ? "چک پاس‌شده را فقط با ابطال سند آن می‌توان برگرداند."
        : `تغییر وضعیت از «${CHEQUE_STATUS_LABEL[current]}» به «${CHEQUE_STATUS_LABEL[next]}» ممکن نیست.`,
    );
  }
  const patch: Partial<typeof cheques.$inferInsert> = { status: next, statusChangedAt: new Date(), updatedAt: new Date() };
  // A bounced cheque presented again usually gets a new date.
  if (next === "pending" && dueDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new Error("تاریخ سررسید معتبر نیست.");
    patch.dueDate = dueDate;
  }
  await db
    .update(cheques)
    .set(patch)
    .where(and(eq(cheques.id, id), eq(cheques.userId, userId), eq(cheques.status, current)));
}

/** Only a cheque that never posted can be deleted. */
export async function deleteCheque(userId: string, id: string): Promise<void> {
  const res = await db
    .delete(cheques)
    .where(and(eq(cheques.id, id), eq(cheques.userId, userId), sql`${cheques.status} <> 'cleared'`))
    .returning({ id: cheques.id });
  if (!res.length) throw new Error("چک پیدا نشد یا پاس شده است؛ چک پاس‌شده حذف نمی‌شود.");
}

/**
 * Inside the transaction form's database transaction: mark the cheque cleared
 * by `entryId`. Throws (rolling the entry back) when the cheque is not this
 * user's, is not pending, or the entry type moves money the wrong way.
 */
export async function clearChequeInTx(tx: any, p: { chequeId: string; userId: string; entryId: string; type: string }) {
  const [row] = await tx
    .select({ direction: cheques.direction })
    .from(cheques)
    .where(and(eq(cheques.id, p.chequeId), eq(cheques.userId, p.userId), eq(cheques.status, "pending")))
    .for("update")
    .limit(1);
  if (!row) throw new Error("چک پیدا نشد یا قبلاً تعیین تکلیف شده است.");
  const allowed = CLEARING_TYPES[row.direction as ChequeDirection] ?? [];
  if (!allowed.includes(p.type)) {
    throw new Error(row.direction === "issued" ? "چک صادره پول را از حساب شما خارج می‌کند؛ نوع تراکنش را درست انتخاب کنید." : "چک دریافتی پول را به حساب شما وارد می‌کند؛ نوع تراکنش را درست انتخاب کنید.");
  }
  await tx
    .update(cheques)
    .set({
      status: "cleared",
      clearedEntryId: p.entryId,
      fundingStatus: "funded",
      statusChangedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(cheques.id, p.chequeId));
}

/** Inside a reversal: the cheque that entry cleared is pending again. */
export async function revertClearedChequeInTx(tx: any, entryId: string) {
  await tx
    .update(cheques)
    .set({ status: "pending", clearedEntryId: null, statusChangedAt: new Date(), updatedAt: new Date() })
    .where(eq(cheques.clearedEntryId, entryId));
}

/** Pending cheques for the forecast; one tied to an installment is counted there, not here. */
export async function pendingChequesForForecast(userId: string) {
  return db
    .select({ direction: cheques.direction, amountToman: cheques.amountToman, dueDate: cheques.dueDate })
    .from(cheques)
    // One tied to an installment the forecast still counts is left to it; a
    // cheque whose installment's debt was deleted or cancelled counts itself.
    .where(
      and(
        eq(cheques.userId, userId),
        eq(cheques.status, "pending"),
        sql`not exists (
          select 1 from installments i join debts d on d.id = i.debt_id
          where i.id = ${cheques.installmentId} and i.status <> 'paid'
            and d.deleted_at is null and d.status <> 'cancelled'
        )`,
      ),
    )
    .orderBy(asc(cheques.dueDate));
}

/** Pending cheques due up to `until`, and every bounced cheque — for reminders. */
export async function chequesNeedingAttention(userId: string, until: string) {
  return db
    .select({
      id: cheques.id,
      direction: cheques.direction,
      counterparty: cheques.counterparty,
      amountToman: cheques.amountToman,
      dueDate: cheques.dueDate,
      status: cheques.status,
      statusChangedAt: cheques.statusChangedAt,
    })
    .from(cheques)
    .where(
      and(
        eq(cheques.userId, userId),
        sql`((${cheques.status} = 'pending' and ${cheques.dueDate} < ${until}) or ${cheques.status} = 'bounced')`,
      ),
    )
    .orderBy(asc(cheques.dueDate));
}

/** Pending cheques written toward each event — taken off what is left of it. */
export async function pendingChequesByEvent(userId: string | null): Promise<Map<string, string>> {
  if (!userId) return new Map();
  try {
    const rows = await db
      .select({ eventId: cheques.eventId, total: sql<string>`sum(${cheques.amountToman})::text` })
      .from(cheques)
      .where(and(eq(cheques.userId, userId), eq(cheques.status, "pending"), sql`${cheques.eventId} is not null`))
      .groupBy(cheques.eventId);
    return new Map(rows.map((r) => [r.eventId!, r.total]));
  } catch {
    return new Map();
  }
}
