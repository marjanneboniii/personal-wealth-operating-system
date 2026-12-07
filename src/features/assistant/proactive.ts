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
