import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, assets, debts, entryFxSnapshots, installments } from "@/db/schema";
import { D, Decimal } from "@/domain/decimal";
import { MISC_EXPENSE_CODE, ensureSystemAccount, resolveExpenseCounterAccount } from "@/features/accounts/systemAccounts";
import { addJalaliMonths } from "@/features/income/recurring";
import { recordExpense } from "@/features/ledger/service";
import { createDebtRecord } from "@/features/planning/createDebt";
import { INSTALLMENT_PAID } from "@/features/planning/obligations";
import { todayIso } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";

export type BnplCreditLineView = {
  id: string;
  providerCode: string;
  providerName: string;
  title: string;
  creditLimitToman: string;
  initialUsedToman: string;
  usedToman: string;
  availableToman: string;
  utilizationPct: number;
  activePurchasesCount: number;
  nextDueDate: string | null;
  nextInstallmentToman: string | null;
  note: string | null;
  createdAt: string;
};

export type UpsertBnplCreditLineInput = {
  id?: string | null;
  providerCode: string;
  providerName: string;
  title?: string | null;
  creditLimitToman: string;
  initialUsedToman?: string | null;
  note?: string | null;
};

export type RecordBnplPurchaseInput = {
  creditLineId?: string | null;
  providerName: string;
  title: string;
  merchantName?: string | null;
  purchaseMode?: "online" | "in_person";
  totalAmountToman: string;
  downPaymentToman?: string | null;
  bankAccountId?: string | null;
  categoryId?: string | null;
  installmentCount?: number | null;
  purchaseDate?: string | null;
  firstDueDate?: string | null;
  interestRate?: string | null;
  note?: string | null;
};

const TOMAN_SYMBOLS = new Set(["IRT", "IRR"]);

let bnplSchemaReady: Promise<void> | null = null;

/**
 * Ensures `bnpl_credit_lines` table and `debts.bnpl_credit_line_id` column exist
 * on live databases without requiring a manual migration step.
 */
export async function ensureBnplSchema(): Promise<void> {
  if (!bnplSchemaReady) {
    bnplSchemaReady = (async () => {
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS bnpl_credit_lines (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz,
            deleted_at timestamptz,
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            provider_code text NOT NULL,
            provider_name text NOT NULL,
            title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
            credit_limit_toman numeric(38,18) NOT NULL CHECK (credit_limit_toman > 0),
            note text,
            status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived'))
          )
        `),
      );
      await db.execute(
        sql.raw(`ALTER TABLE bnpl_credit_lines ADD COLUMN IF NOT EXISTS initial_used_toman numeric(38,18) NOT NULL DEFAULT 0`),
      );
      await db.execute(
        sql.raw(`CREATE INDEX IF NOT EXISTS bnpl_credit_lines_user_idx ON bnpl_credit_lines(user_id)`),
      );
      await db.execute(
        sql.raw(`ALTER TABLE debts ADD COLUMN IF NOT EXISTS bnpl_credit_line_id uuid`),
      );
      await db.execute(
        sql.raw(`CREATE INDEX IF NOT EXISTS debts_bnpl_credit_line_idx ON debts(bnpl_credit_line_id)`),
      );
    })().catch((err) => {
      bnplSchemaReady = null;
      throw err;
    });
  }
  return bnplSchemaReady;
}

export async function listBnplCreditLines(userId: string | null | undefined): Promise<BnplCreditLineView[]> {
  if (!userId) return [];
  try {
    await ensureBnplSchema();
    const res = await db.execute(sql`
      SELECT id, provider_code, provider_name, title, credit_limit_toman, COALESCE(initial_used_toman, 0) AS initial_used_toman, note, created_at
      FROM bnpl_credit_lines
      WHERE user_id = ${userId} AND deleted_at IS NULL AND status = 'active'
      ORDER BY created_at DESC
    `);
    const rows = (res.rows ?? []) as Array<{
      id: string;
      provider_code: string;
      provider_name: string;
      title: string;
      credit_limit_toman: string;
      initial_used_toman: string | null;
      note: string | null;
      created_at: Date | string;
    }>;
    if (rows.length === 0) return [];

    const lineIds = rows.map((r) => r.id);
    const linkedDebtsRes = await db.execute(sql`
      SELECT d.id, d.bnpl_credit_line_id
      FROM debts d
      WHERE d.user_id = ${userId}
        AND d.deleted_at IS NULL
        AND d.status = 'active'
        AND d.direction = 'payable'
        AND d.bnpl_credit_line_id IN (${sql.join(lineIds.map((id) => sql`${id}`), sql`, `)})
    `);
    const linkedDebts = (linkedDebtsRes.rows ?? []) as Array<{ id: string; bnpl_credit_line_id: string }>;
    const debtToLine = new Map<string, string>();
    for (const d of linkedDebts) {
      if (d.bnpl_credit_line_id) debtToLine.set(d.id, d.bnpl_credit_line_id);
    }

    const debtIds = Array.from(debtToLine.keys());
    const usedByLine = new Map<string, Decimal>();
    const activeCountByLine = new Map<string, Set<string>>();
    const nextDueByLine = new Map<string, { dueDate: string; amountToman: string }>();

    if (debtIds.length > 0) {
      const instRows = await db
        .select({
          debtId: installments.debtId,
          dueDate: installments.dueDate,
          amountToman: installments.amountToman,
          paidToman: installments.paidToman,
          status: installments.status,
        })
        .from(installments)
        .where(inArray(installments.debtId, debtIds))
        .orderBy(asc(installments.dueDate), asc(installments.seq));

      for (const inst of instRows) {
        if (inst.status === INSTALLMENT_PAID) continue;
        const lineId = debtToLine.get(inst.debtId);
        if (!lineId) continue;
        const rem = D(inst.amountToman || "0").sub(D(inst.paidToman || "0"));
        if (!rem.gt(0)) continue;

        usedByLine.set(lineId, (usedByLine.get(lineId) ?? Decimal.zero()).add(rem));
        const set = activeCountByLine.get(lineId) ?? new Set<string>();
        set.add(inst.debtId);
        activeCountByLine.set(lineId, set);

        const prevNext = nextDueByLine.get(lineId);
        if (!prevNext || inst.dueDate < prevNext.dueDate) {
          nextDueByLine.set(lineId, { dueDate: inst.dueDate, amountToman: rem.toFixed(0) });
        }
      }
    }

    return rows.map((r) => {
      const limit = D(r.credit_limit_toman || "0");
      const initialUsed = D(r.initial_used_toman || "0");
      const debtUsed = usedByLine.get(r.id) ?? Decimal.zero();
      const used = initialUsed.add(debtUsed);
      const avail = limit.gt(used) ? limit.sub(used) : Decimal.zero();
      const pct = limit.gt(0) ? Math.min(100, Math.round(Number(used.div(limit).mul("100").toFixed(0)))) : 0;
      const next = nextDueByLine.get(r.id);

      return {
        id: r.id,
        providerCode: r.provider_code,
        providerName: r.provider_name,
        title: r.title,
        creditLimitToman: limit.toFixed(0),
        initialUsedToman: initialUsed.toFixed(0),
        usedToman: used.toFixed(0),
        availableToman: avail.toFixed(0),
        utilizationPct: pct,
        activePurchasesCount: activeCountByLine.get(r.id)?.size ?? 0,
        nextDueDate: next?.dueDate ?? null,
        nextInstallmentToman: next?.amountToman ?? null,
        note: r.note ?? null,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      };
    });
  } catch {
    return [];
  }
}

export async function upsertBnplCreditLine(
  userId: string,
  input: UpsertBnplCreditLineInput,
): Promise<{ id: string }> {
  await ensureBnplSchema();
  const providerName = input.providerName.trim();
  const providerCode = input.providerCode.trim() || "other";
  if (!providerName) throw new Error("نام پلتفرم اعتباری الزامی است.");

  const limit = D(input.creditLimitToman || "0");
  if (!limit.gt(0)) throw new Error("سقف اعتبار باید بیشتر از صفر باشد.");

  const initialUsed = D(input.initialUsedToman?.trim() || "0");
  if (initialUsed.lt(0)) throw new Error("مبلغ مصرف‌شده قبلی نمی‌تواند منفی باشد.");
  if (initialUsed.gt(limit)) throw new Error("مبلغ مصرف‌شده قبلی نمی‌تواند بیشتر از سقف اعتبار باشد.");

  const title = (input.title?.trim() || `اعتبار خرید ${providerName}`).slice(0, 120);
  const note = input.note?.trim().slice(0, 300) || null;

  if (input.id) {
    const existing = await db.execute(sql`
      SELECT id FROM bnpl_credit_lines
      WHERE id = ${input.id} AND user_id = ${userId} AND deleted_at IS NULL
      LIMIT 1
    `);
    if (!existing.rows?.length) throw new Error("خط اعتبار موردنظر پیدا نشد.");

    await db.execute(sql`
      UPDATE bnpl_credit_lines
      SET provider_code = ${providerCode},
          provider_name = ${providerName},
          title = ${title},
          credit_limit_toman = ${limit.toFixed(0)},
          initial_used_toman = ${initialUsed.toFixed(0)},
          note = ${note},
          updated_at = now()
      WHERE id = ${input.id} AND user_id = ${userId}
    `);
    return { id: input.id };
  }

  const inserted = await db.execute(sql`
    INSERT INTO bnpl_credit_lines (user_id, provider_code, provider_name, title, credit_limit_toman, initial_used_toman, note)
    VALUES (${userId}, ${providerCode}, ${providerName}, ${title}, ${limit.toFixed(0)}, ${initialUsed.toFixed(0)}, ${note})
    RETURNING id
  `);
  const id = (inserted.rows?.[0] as { id?: string } | undefined)?.id;
  if (!id) throw new Error("ثبت اعتبار انجام نشد.");
  return { id };
}

export async function deleteBnplCreditLine(userId: string, lineId: string): Promise<void> {
  await ensureBnplSchema();
  await db.execute(sql`
    UPDATE bnpl_credit_lines
    SET deleted_at = now(), updated_at = now()
    WHERE id = ${lineId} AND user_id = ${userId} AND deleted_at IS NULL
  `);
}

/**
 * Records a BNPL purchase (typically 4 installments) with optional cash down payment.
 * - Platform credit never enters any bank account (non-cash purchasing power).
 * - If `downPaymentToman > 0`, deducts that cash portion immediately from the chosen
 *   Toman bank account as a real categorized expense entry.
 * - Creates a linked payable debt + installment schedule for `total - downPayment`.
 */
export async function recordBnplPurchase(
  userId: string,
  input: RecordBnplPurchaseInput,
): Promise<{ debtId: string; expenseEntryId: string | null; financedToman: string; downPaymentToman: string }> {
  await ensureBnplSchema();
  const title = input.title.trim();
  if (!title) throw new Error("عنوان خرید را وارد کنید.");

  const providerName = input.providerName.trim() || "سرویس اعتباری";
  const total = D(input.totalAmountToman || "0");
  if (!total.gt(0)) throw new Error("مبلغ کل خرید باید بیشتر از صفر باشد.");

  const downPayment = D(input.downPaymentToman || "0");
  if (downPayment.lt(0)) throw new Error("پیش‌پرداخت نقدی نمی‌تواند منفی باشد.");
  if (downPayment.gte(total)) {
    throw new Error("پیش‌پرداخت نقدی باید کمتر از مبلغ کل خرید باشد؛ برای خرید تمام‌نقدی از ثبت هزینه عادی استفاده کنید.");
  }

  const financed = total.sub(downPayment);
  const count = Math.max(1, Math.min(48, Math.round(Number(input.installmentCount || 4))));
  const purchaseDate = input.purchaseDate?.trim() || todayIso();
  const firstDueDate = input.firstDueDate?.trim() || addJalaliMonths(purchaseDate, 1);

  if (downPayment.gt(0) && !input.bankAccountId) {
    throw new Error("برای پرداخت پیش‌پرداخت نقدی، حساب بانکی را انتخاب کنید.");
  }

  const fx = await getLatestUsdIrtRate().catch(() => ({ rate: "100000" }));
  const rate = D(fx.rate && D(fx.rate).gt(0) ? fx.rate : "100000");

  return db.transaction(async (tx) => {
    let validCreditLineId: string | null = null;
    if (input.creditLineId) {
      const checkLine = await tx.execute(sql`
        SELECT id FROM bnpl_credit_lines
        WHERE id = ${input.creditLineId} AND user_id = ${userId} AND deleted_at IS NULL
        LIMIT 1
      `);
      if (!checkLine.rows?.length) {
        throw new Error("اعتبار انتخاب‌شده پیدا نشد.");
      }
      validCreditLineId = input.creditLineId;
    }

    let expenseEntryId: string | null = null;
    if (downPayment.gt(0) && input.bankAccountId) {
      const [payAcc] = await tx
        .select({
          id: accounts.id,
          name: accounts.name,
          assetId: accounts.assetId,
          symbol: assets.symbol,
        })
        .from(accounts)
        .innerJoin(assets, eq(assets.id, accounts.assetId))
        .where(and(eq(accounts.id, input.bankAccountId), eq(accounts.userId, userId), isNull(accounts.deletedAt)))
        .limit(1);

      if (!payAcc || !payAcc.assetId) {
        throw new Error("حساب بانکی پیش‌پرداخت پیدا نشد یا به شما تعلق ندارد.");
      }
      if (!TOMAN_SYMBOLS.has((payAcc.symbol ?? "").toUpperCase())) {
        throw new Error("حساب پیش‌پرداخت نقدی باید یک حساب تومانی باشد.");
      }

      let expenseAcc = await resolveExpenseCounterAccount(userId, tx);
      if (!expenseAcc) {
        expenseAcc = await ensureSystemAccount({
          code: MISC_EXPENSE_CODE,
          name: "هزینه متفرقه",
          type: "expense",
          userId,
          client: tx,
        });
      }
      if (!expenseAcc) throw new Error("حساب سیستمی هزینه در دسترس نیست.");

      const baseUsd = downPayment.div(rate).toString();
      const merchantPart = input.merchantName?.trim() ? ` (${input.merchantName.trim()})` : "";
      const entry = await recordExpense(
        {
          entryDate: purchaseDate,
          description: `پیش‌پرداخت خرید اعتباری ${providerName}: ${title}${merchantPart}`,
          cashAccountId: payAcc.id,
          categoryAccountId: expenseAcc.id,
          assetId: payAcc.assetId,
          quantity: downPayment.toFixed(0),
          baseValue: baseUsd,
          categoryId: input.categoryId || undefined,
          userId,
          preventOverdraft: false,
        },
        tx,
      );
      expenseEntryId = entry.id;

      await tx
        .insert(entryFxSnapshots)
        .values({
          entryId: entry.id,
          irtAmount: downPayment.toFixed(0),
          usdAmount: baseUsd,
          fxRate: rate.toString(),
          rateSource: "manual",
          rateDate: purchaseDate,
        })
        .onConflictDoNothing();
    }

    const modeTag = input.purchaseMode === "in_person" ? "حضوری" : "آنلاین";
    const merchantLabel = input.merchantName?.trim() ? ` · ${input.merchantName.trim()}` : "";
    const noteLabel = input.note?.trim() ? ` (${input.note.trim()})` : "";
    const debtTitle = `خرید ${modeTag}: ${title}${merchantLabel}${noteLabel}`;

    const debtId = await createDebtRecord(
      {
        userId,
        title: debtTitle.slice(0, 120),
        creditor: providerName,
        principalIrt: financed.toFixed(0),
        interestRate: input.interestRate || "0",
        startDate: purchaseDate,
        direction: "payable",
        installmentCount: count,
        intervalMonths: 1,
        firstDueDate,
      },
      { usdIrtRate: rate.toString(), tx: tx as any },
    );

    if (validCreditLineId) {
      await tx.execute(sql`
        UPDATE debts
        SET bnpl_credit_line_id = ${validCreditLineId}
        WHERE id = ${debtId} AND user_id = ${userId}
      `);
    }

    return {
      debtId,
      expenseEntryId,
      financedToman: financed.toFixed(0),
      downPaymentToman: downPayment.toFixed(0),
    };
  });
}

export async function listUserTomanBankAccounts(userId: string) {
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      bankName: accounts.bankName,
      symbol: assets.symbol,
    })
    .from(accounts)
    .innerJoin(assets, eq(assets.id, accounts.assetId))
    .where(and(eq(accounts.userId, userId), eq(accounts.type, "asset"), isNull(accounts.deletedAt)))
    .orderBy(desc(accounts.createdAt));

  return rows.filter((r) => TOMAN_SYMBOLS.has((r.symbol ?? "").toUpperCase()));
}
