import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  assets,
  budgetItems,
  budgets,
  cheques,
  entryFxSnapshots,
  entryTags,
  journalEntries,
  liquidityFundingFlows,
  wallets,
} from "@/db/schema";
import { D, Decimal } from "@/domain/decimal";
import { getAccountBalances } from "@/features/ledger/queries";
import { recordExpense, recordFx, recordTransfer, reverseEntry } from "@/features/ledger/service";
import {
  ensureFeeExpenseAccount,
  ensureSystemAccount,
  MISC_EXPENSE_CODE,
  resolveExpenseCounterAccount,
} from "@/features/accounts/systemAccounts";
import { clearChequeInTx } from "@/features/cheques/service";
import { earmarkedToman } from "@/features/planning/planItems";
import { payInstallment } from "@/features/planning/service";
import { getLatestUsdIrtRate, getLatestUsdIrtRateForUser } from "@/lib/fx";
import { todayIso } from "@/lib/format";
import { STABLECOIN_SYMBOLS } from "@/lib/stablecoins";

export type BudgetPriority = "urgent" | "essential" | "optional" | "forgotten";
export type BudgetItemStatus = "registered" | "awaiting_funding" | "funded" | "paid" | "cancelled";
export type LiquidityFlowStatus = "planned" | "converted" | "transferred" | "paid" | "cancelled";
export type LiquidityTargetKind = "expense" | "installment" | "cheque";

export type LiquidityAccountSummary = {
  id: string;
  name: string;
  walletName: string | null;
  walletKind: string | null;
  bankName?: string | null;
  symbol: string;
  assetId: string;
  logoUrl?: string | null;
  coingeckoId?: string | null;
  decimals?: number;
  quantity: string;
  valueToman: string;
};

export type LiquidityOverview = {
  rateIrtPerUsd: string;
  bankAccounts: LiquidityAccountSummary[];
  exchangeTomanAccounts: LiquidityAccountSummary[];
  stablecoinAccounts: LiquidityAccountSummary[];
  totalBankToman: string;
  pendingIssuedChequesToman: string;
  earmarkedToman: string;
  freeBankToman: string;
  totalExchangeToman: string;
  totalStablecoinToman: string;
};

export type FxExecutionRecord = {
  entryId: string;
  date: string;
  qty: string;
  rateIrtPerUsd: string;
  grossToman: string;
  feeToman: string;
  netToman: string;
};

export type ExpenseExecutionRecord = {
  entryId: string;
  date: string;
  amountToman: string;
  accountId: string;
  usdAmount: string | null;
};

export type LiquidityFlowItem = {
  id: string;
  targetKind: LiquidityTargetKind;
  installmentId: string | null;
  chequeId: string | null;
  budgetId: string | null;
  budgetItemId: string | null;
  budgetTag: string | null;
  title: string;
  status: LiquidityFlowStatus;
  targetToman: string;
  bankShortfallToman: string;
  sourceAccountId: string | null;
  exchangeTomanAccountId: string | null;
  destBankAccountId: string | null;
  assetSymbol: string | null;
  plannedSellQty: string | null;
  actualSellQty: string | null;
  exchangeRateToman: string | null;
  tradeFeeToman: string;
  netTomanFromFx: string | null;
  actualTransferToman: string | null;
  transferFeeToman: string;
  actualExpenseToman: string | null;
  fxEntryId: string | null;
  transferEntryId: string | null;
  expenseEntryId: string | null;
  fxDate: string | null;
  transferDate: string | null;
  expenseDate: string | null;
  expenseUsd: string | null;
  expenseFxRate: string | null;
  fxEntries: FxExecutionRecord[];
  expenseEntries: ExpenseExecutionRecord[];
  notes: string | null;
  createdAt: string;
  /** Positive = sold more than planned; negative = sold less than planned */
  sellVarianceQty: string | null;
  /** Positive = surplus Toman in exchange/bank (مازاد تأمین‌شده); negative = remaining shortfall */
  fxSurplusOrShortfallToman: string | null;
  /** Negative = underspend (صرفه‌جویی نسبت به بودجه); positive = overspend (اضافه‌پرداخت) */
  expenseVarianceToman: string | null;
};

const TOMAN_SYMBOLS = new Set(["IRT", "IRR"]);

let liquiditySchemaReady: Promise<void> | null = null;

/**
 * Ensures `liquidity_funding_flows` and budget priority/status columns exist
 * even if the live DB has not run `npm run db:migrate` after pulling 0066.
 */
export async function ensureLiquiditySchema(): Promise<void> {
  if (!liquiditySchemaReady) {
    liquiditySchemaReady = (async () => {
      await db.execute(sql.raw(`ALTER TABLE budgets ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'essential'`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE budgets ADD COLUMN IF NOT EXISTS item_status text NOT NULL DEFAULT 'registered'`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE budget_items ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'essential'`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE budget_items ADD COLUMN IF NOT EXISTS item_status text NOT NULL DEFAULT 'registered'`)).catch(() => {});
      await db.execute(sql.raw(`
        CREATE TABLE IF NOT EXISTS liquidity_funding_flows (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz,
          deleted_at timestamptz,
          user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          budget_id uuid REFERENCES budgets(id) ON DELETE SET NULL,
          budget_item_id uuid,
          budget_tag text,
          title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
          status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','converted','transferred','paid','cancelled')),
          target_toman numeric(38,18) NOT NULL CHECK (target_toman > 0),
          bank_shortfall_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (bank_shortfall_toman >= 0),
          source_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
          exchange_toman_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
          dest_bank_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
          asset_symbol text,
          planned_sell_qty numeric(38,18),
          actual_sell_qty numeric(38,18),
          exchange_rate_toman numeric(38,18),
          trade_fee_toman numeric(38,18) NOT NULL DEFAULT 0,
          net_toman_from_fx numeric(38,18),
          actual_transfer_toman numeric(38,18),
          transfer_fee_toman numeric(38,18) NOT NULL DEFAULT 0,
          actual_expense_toman numeric(38,18),
          fx_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
          transfer_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
          expense_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
          fx_entries_json jsonb NOT NULL DEFAULT '[]'::jsonb,
          expense_entries_json jsonb NOT NULL DEFAULT '[]'::jsonb,
          target_kind text NOT NULL DEFAULT 'expense',
          installment_id uuid,
          cheque_id uuid,
          notes text
        )
      `));
      await db.execute(sql.raw(`ALTER TABLE liquidity_funding_flows ADD COLUMN IF NOT EXISTS target_kind text NOT NULL DEFAULT 'expense'`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE liquidity_funding_flows ADD COLUMN IF NOT EXISTS installment_id uuid`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE liquidity_funding_flows ADD COLUMN IF NOT EXISTS cheque_id uuid`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE liquidity_funding_flows ADD COLUMN IF NOT EXISTS expense_entries_json jsonb NOT NULL DEFAULT '[]'::jsonb`)).catch(() => {});
      await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS liquidity_funding_flows_user_status_idx ON liquidity_funding_flows(user_id, status)`));
    })().catch((err) => {
      liquiditySchemaReady = null;
      throw err;
    });
  }
  return liquiditySchemaReady;
}

function isMissingSchema(e: unknown): boolean {
  const seen = new Set<unknown>();
  let cur: unknown = e;
  while (cur && typeof cur === "object" && !seen.has(cur)) {
    seen.add(cur);
    const err = cur as { code?: string; message?: string; cause?: unknown };
    if (err.code === "42P01" || err.code === "42703") return true;
    if (err.message && /does not exist|no such table|undefined_column/i.test(err.message)) return true;
    cur = err.cause;
  }
  return false;
}

function normalizeTag(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#+/, "").replace(/\s+/g, "_");
  return cleaned ? cleaned.slice(0, 32) : null;
}

/**
 * Live snapshot of the user's liquid bank Toman, exchange Toman, and convertible
 * stablecoins (USDT/USDC/...) used by `/budgets` and the Liquidity Flow sheet.
 */
export async function getLiquidityOverview(
  userId: string | null | undefined,
  rateOverride?: string | null,
): Promise<LiquidityOverview> {
  let rate = rateOverride && D(rateOverride).gt(0) ? D(rateOverride).toString() : "0";
  if (D(rate).lte(0)) {
    const fx = userId
      ? await getLatestUsdIrtRateForUser(userId).catch(() => ({ rate: "0" }))
      : await getLatestUsdIrtRate().catch(() => ({ rate: "0" }));
    rate = D(fx.rate || "0").toString();
  }
  if (!userId) {
    return {
      rateIrtPerUsd: rate,
      bankAccounts: [],
      exchangeTomanAccounts: [],
      stablecoinAccounts: [],
      totalBankToman: "0",
      pendingIssuedChequesToman: "0",
      earmarkedToman: "0",
      freeBankToman: "0",
      totalExchangeToman: "0",
      totalStablecoinToman: "0",
    };
  }

  const [rows, balances, pendingChequeRows, earmarkedStr] = await Promise.all([
    db
      .select({
        id: accounts.id,
        name: accounts.name,
        bankName: accounts.bankName,
        assetId: accounts.assetId,
        walletName: wallets.name,
        walletKind: wallets.kind,
        symbol: assets.symbol,
        logoUrl: assets.logoUrl,
        coingeckoId: assets.coingeckoId,
        decimals: assets.decimals,
      })
      .from(accounts)
      .innerJoin(assets, eq(assets.id, accounts.assetId))
      .leftJoin(wallets, eq(wallets.id, accounts.walletId))
      .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt), eq(accounts.type, "asset")))
      .orderBy(accounts.code),
    getAccountBalances(userId).catch(() => []),
    db
      .select({ amountToman: cheques.amountToman })
      .from(cheques)
      .where(and(eq(cheques.userId, userId), eq(cheques.direction, "issued"), eq(cheques.status, "pending")))
      .catch(() => []),
    earmarkedToman(userId).catch(() => "0"),
  ]);

  const balMap = new Map(balances.map((b) => [b.accountId, b.quantity]));
  const usdRate = D(rate);

  const bankAccounts: LiquidityAccountSummary[] = [];
  const exchangeTomanAccounts: LiquidityAccountSummary[] = [];
  const stablecoinAccounts: LiquidityAccountSummary[] = [];

  for (const r of rows) {
    if (!r.assetId) continue;
    const symbol = (r.symbol ?? "").toUpperCase();
    const qty = D(balMap.get(r.id) ?? "0");
    const kind = (r.walletKind ?? "").toLowerCase();

    if (TOMAN_SYMBOLS.has(symbol)) {
      const valueToman = symbol === "IRR" ? qty.div(10) : qty;
      const item: LiquidityAccountSummary = {
        id: r.id,
        name: r.name,
        walletName: r.walletName ?? null,
        walletKind: r.walletKind ?? null,
        bankName: r.bankName ?? null,
        symbol,
        assetId: r.assetId,
        logoUrl: r.logoUrl ?? null,
        coingeckoId: r.coingeckoId ?? null,
        decimals: r.decimals ?? 0,
        quantity: qty.toString(),
        valueToman: (valueToman.gt(0) ? valueToman : Decimal.zero()).toFixed(0),
      };
      if (kind === "exchange" || kind === "broker") {
        exchangeTomanAccounts.push(item);
      } else if (kind !== "fund") {
        bankAccounts.push(item);
      }
    } else if (STABLECOIN_SYMBOLS.has(symbol)) {
      if (!(r.walletName ?? "").trim()) continue;
      const valueToman = usdRate.gt(0) && qty.gt(0) ? qty.mul(usdRate) : Decimal.zero();
      stablecoinAccounts.push({
        id: r.id,
        name: r.name,
        walletName: r.walletName ?? null,
        walletKind: r.walletKind ?? null,
        bankName: r.bankName ?? null,
        symbol,
        assetId: r.assetId,
        logoUrl: r.logoUrl ?? null,
        coingeckoId: r.coingeckoId ?? null,
        decimals: r.decimals ?? 6,
        quantity: qty.toString(),
        valueToman: valueToman.toFixed(0),
      });
    }
  }

  const sumVal = (list: LiquidityAccountSummary[]) =>
    list.reduce((acc, a) => acc.add(a.valueToman), Decimal.zero()).toFixed(0);

  const totalBankToman = sumVal(bankAccounts);
  const pendingIssuedChequesDec = pendingChequeRows.reduce((s, r) => s.add(r.amountToman || "0"), Decimal.zero());
  const earmarkedDec = D(earmarkedStr || "0");
  const freeBankDec = D(totalBankToman).sub(pendingIssuedChequesDec).sub(earmarkedDec);

  return {
    rateIrtPerUsd: rate,
    bankAccounts,
    exchangeTomanAccounts,
    stablecoinAccounts,
    totalBankToman,
    pendingIssuedChequesToman: pendingIssuedChequesDec.toFixed(0),
    earmarkedToman: earmarkedDec.toFixed(0),
    freeBankToman: (freeBankDec.gt(0) ? freeBankDec : Decimal.zero()).toFixed(0),
    totalExchangeToman: sumVal(exchangeTomanAccounts),
    totalStablecoinToman: sumVal(stablecoinAccounts),
  };
}

type FlowEntryMeta = {
  entryDate: string;
  usdAmount: string | null;
  fxRate: string | null;
};

function serializeFlow(
  r: typeof liquidityFundingFlows.$inferSelect,
  entryMeta?: Map<string, FlowEntryMeta>,
): LiquidityFlowItem {
  const fxEntries = Array.isArray(r.fxEntriesJson) ? (r.fxEntriesJson as FxExecutionRecord[]) : [];
  const expenseEntries = Array.isArray(r.expenseEntriesJson) ? (r.expenseEntriesJson as ExpenseExecutionRecord[]) : [];
  const sellVarianceQty =
    r.actualSellQty && r.plannedSellQty ? D(r.actualSellQty).sub(r.plannedSellQty).toFixed(4) : null;
  const fxSurplusOrShortfallToman =
    r.netTomanFromFx != null ? D(r.netTomanFromFx).sub(r.bankShortfallToman || "0").toFixed(0) : null;
  const expenseVarianceToman =
    r.actualExpenseToman != null ? D(r.actualExpenseToman).sub(r.targetToman).toFixed(0) : null;

  const fxMeta = r.fxEntryId ? entryMeta?.get(r.fxEntryId) : undefined;
  const transferMeta = r.transferEntryId ? entryMeta?.get(r.transferEntryId) : undefined;
  const expenseMeta = r.expenseEntryId ? entryMeta?.get(r.expenseEntryId) : undefined;
  const fallbackFxDate = fxEntries.length > 0 ? fxEntries[fxEntries.length - 1]?.date ?? null : null;

  return {
    id: r.id,
    targetKind: (r.targetKind as LiquidityTargetKind) || "expense",
    installmentId: r.installmentId ?? null,
    chequeId: r.chequeId ?? null,
    budgetId: r.budgetId ?? null,
    budgetItemId: r.budgetItemId ?? null,
    budgetTag: r.budgetTag ?? null,
    title: r.title,
    status: r.status as LiquidityFlowStatus,
    targetToman: D(r.targetToman).toFixed(0),
    bankShortfallToman: D(r.bankShortfallToman).toFixed(0),
    sourceAccountId: r.sourceAccountId ?? null,
    exchangeTomanAccountId: r.exchangeTomanAccountId ?? null,
    destBankAccountId: r.destBankAccountId ?? null,
    assetSymbol: r.assetSymbol ?? null,
    plannedSellQty: r.plannedSellQty ? D(r.plannedSellQty).toFixed(4) : null,
    actualSellQty: r.actualSellQty ? D(r.actualSellQty).toFixed(4) : null,
    exchangeRateToman: r.exchangeRateToman ? D(r.exchangeRateToman).toFixed(0) : null,
    tradeFeeToman: D(r.tradeFeeToman ?? "0").toFixed(0),
    netTomanFromFx: r.netTomanFromFx ? D(r.netTomanFromFx).toFixed(0) : null,
    actualTransferToman: r.actualTransferToman ? D(r.actualTransferToman).toFixed(0) : null,
    transferFeeToman: D(r.transferFeeToman ?? "0").toFixed(0),
    actualExpenseToman: r.actualExpenseToman ? D(r.actualExpenseToman).toFixed(0) : null,
    fxEntryId: r.fxEntryId ?? null,
    transferEntryId: r.transferEntryId ?? null,
    expenseEntryId: r.expenseEntryId ?? null,
    fxDate: fxMeta?.entryDate ?? fallbackFxDate,
    transferDate: transferMeta?.entryDate ?? null,
    expenseDate: expenseMeta?.entryDate ?? null,
    expenseUsd: expenseMeta?.usdAmount ?? null,
    expenseFxRate: expenseMeta?.fxRate ?? (r.exchangeRateToman ? D(r.exchangeRateToman).toFixed(0) : null),
    fxEntries,
    expenseEntries,
    notes: r.notes ?? null,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    sellVarianceQty,
    fxSurplusOrShortfallToman,
    expenseVarianceToman,
  };
}

export async function listFundingFlows(userId: string | null | undefined): Promise<LiquidityFlowItem[]> {
  if (!userId) return [];
  try {
    await ensureLiquiditySchema().catch(() => {});
    const rows = await db
      .select()
      .from(liquidityFundingFlows)
      .where(and(eq(liquidityFundingFlows.userId, userId), isNull(liquidityFundingFlows.deletedAt)))
      .orderBy(desc(liquidityFundingFlows.createdAt))
      .limit(50);

    const entryIds = Array.from(
      new Set(
        rows
          .flatMap((r) => [r.fxEntryId, r.transferEntryId, r.expenseEntryId])
          .filter((id): id is string => Boolean(id)),
      ),
    );

    const entryMeta = new Map<string, FlowEntryMeta>();
    if (entryIds.length > 0) {
      const metaRows = await db
        .select({
          id: journalEntries.id,
          entryDate: journalEntries.entryDate,
          usdAmount: entryFxSnapshots.usdAmount,
          fxRate: entryFxSnapshots.fxRate,
        })
        .from(journalEntries)
        .leftJoin(entryFxSnapshots, eq(entryFxSnapshots.entryId, journalEntries.id))
        .where(inArray(journalEntries.id, entryIds));
      for (const m of metaRows) {
        entryMeta.set(m.id, {
          entryDate: m.entryDate,
          usdAmount: m.usdAmount ?? null,
          fxRate: m.fxRate ?? null,
        });
      }
    }

    return rows.map((r) => serializeFlow(r, entryMeta));
  } catch (e) {
    if (isMissingSchema(e)) return [];
    throw e;
  }
}

async function syncLinkedBudgetStatus(
  tx: any,
  userId: string,
  budgetId: string | null,
  budgetItemId: string | null,
  status: BudgetItemStatus,
) {
  try {
    if (budgetItemId && budgetId) {
      const [b] = await tx
        .select({ id: budgets.id })
        .from(budgets)
        .where(and(eq(budgets.id, budgetId), eq(budgets.userId, userId), isNull(budgets.deletedAt)))
        .limit(1);
      if (b) {
        await tx
          .update(budgetItems)
          .set({ itemStatus: status, updatedAt: new Date() })
          .where(and(eq(budgetItems.id, budgetItemId), eq(budgetItems.budgetId, budgetId)));
      }
    } else if (budgetId) {
      await tx
        .update(budgets)
        .set({ itemStatus: status, updatedAt: new Date() })
        .where(and(eq(budgets.id, budgetId), eq(budgets.userId, userId), isNull(budgets.deletedAt)));
    }
  } catch (e) {
    if (!isMissingSchema(e)) throw e;
  }
}

async function assertUserAccount(
  tx: any,
  userId: string,
  accountId: string,
  label: string,
): Promise<{ id: string; name: string; assetId: string; symbol: string; walletKind: string | null }> {
  const [row] = await tx
    .select({
      id: accounts.id,
      name: accounts.name,
      assetId: accounts.assetId,
      symbol: assets.symbol,
      walletKind: wallets.kind,
    })
    .from(accounts)
    .innerJoin(assets, eq(assets.id, accounts.assetId))
    .leftJoin(wallets, eq(wallets.id, accounts.walletId))
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId), isNull(accounts.deletedAt)))
    .limit(1);
  if (!row || !row.assetId) {
    throw new Error(`${label} پیدا نشد یا به حساب شما تعلق ندارد.`);
  }
  return {
    id: row.id,
    name: row.name,
    assetId: row.assetId,
    symbol: (row.symbol ?? "").toUpperCase(),
    walletKind: row.walletKind ?? null,
  };
}

export async function createFundingFlow(
  userId: string,
  input: {
    title: string;
    targetToman: string;
    bankShortfallToman?: string | null;
    targetKind?: LiquidityTargetKind | null;
    installmentId?: string | null;
    chequeId?: string | null;
    budgetId?: string | null;
    budgetItemId?: string | null;
    budgetTag?: string | null;
    sourceAccountId?: string | null;
    exchangeTomanAccountId?: string | null;
    destBankAccountId?: string | null;
    exchangeRateToman?: string | null;
    plannedSellQty?: string | null;
    alreadyTransferredToExchange?: boolean;
    notes?: string | null;
  },
): Promise<LiquidityFlowItem> {
  const title = input.title.trim();
  if (!title) throw new Error("عنوان هزینه را وارد کنید.");
  const target = D(input.targetToman);
  if (!target.gt(0)) throw new Error("مبلغ هدف باید بزرگ‌تر از صفر باشد.");

  await ensureLiquiditySchema();

  const overview = await getLiquidityOverview(userId, input.exchangeRateToman);
  const rate = D(input.exchangeRateToman && D(input.exchangeRateToman).gt(0) ? input.exchangeRateToman : overview.rateIrtPerUsd);

  const diff = target.sub(overview.freeBankToman);
  const shortfall =
    input.bankShortfallToman !== undefined && input.bankShortfallToman !== null && input.bankShortfallToman !== ""
      ? D(input.bankShortfallToman)
      : diff.isNegative()
        ? Decimal.zero()
        : diff;

  const targetKind: LiquidityTargetKind = input.targetKind ?? "expense";

  return db.transaction(async (tx) => {
    let sourceSymbol: string | null = null;
    let initialStatus: LiquidityFlowStatus = "planned";

    if (input.sourceAccountId) {
      const src = await assertUserAccount(tx, userId, input.sourceAccountId, "حساب مبدأ تأمین وجه");
      sourceSymbol = src.symbol;
      if (TOMAN_SYMBOLS.has(src.symbol)) {
        const kind = (src.walletKind ?? "").toLowerCase();
        initialStatus = kind === "exchange" || kind === "broker" ? "converted" : "transferred";
      }
    }
    if (input.exchangeTomanAccountId) {
      await assertUserAccount(tx, userId, input.exchangeTomanAccountId, "حساب تومان صرافی");
    }
    if (input.destBankAccountId) {
      await assertUserAccount(tx, userId, input.destBankAccountId, "حساب بانکی مقصد");
    }

    const explicitPlannedQty =
      input.plannedSellQty && D(input.plannedSellQty).gt(0) ? D(input.plannedSellQty).toFixed(4) : null;
    const plannedSellQty =
      explicitPlannedQty ??
      (sourceSymbol && STABLECOIN_SYMBOLS.has(sourceSymbol) && rate.gt(0) && shortfall.gt(0)
        ? shortfall.div(rate).toFixed(4)
        : null);

    const noteText =
      input.notes?.trim() ||
      (input.alreadyTransferredToExchange ? "انتقال‌داده‌شده به صرافی (در انتظار فروش)" : null);

    const [created] = await tx
      .insert(liquidityFundingFlows)
      .values({
        userId,
        targetKind,
        installmentId: input.installmentId || null,
        chequeId: input.chequeId || null,
        budgetId: input.budgetId || null,
        budgetItemId: input.budgetItemId || null,
        budgetTag: normalizeTag(input.budgetTag),
        title: title.slice(0, 120),
        status: initialStatus,
        targetToman: target.toFixed(0),
        bankShortfallToman: shortfall.toFixed(0),
        sourceAccountId: input.sourceAccountId || null,
        exchangeTomanAccountId: input.exchangeTomanAccountId || null,
        destBankAccountId: input.destBankAccountId || null,
        assetSymbol: sourceSymbol,
        plannedSellQty,
        exchangeRateToman: rate.gt(0) ? rate.toFixed(0) : null,
        notes: noteText,
      })
      .returning();

    if (input.chequeId) {
      await tx
        .update(cheques)
        .set({ liquidityFlowId: created.id, updatedAt: new Date() })
        .where(and(eq(cheques.id, input.chequeId), eq(cheques.userId, userId)))
        .catch(() => {});
    }

    await syncLinkedBudgetStatus(
      tx,
      userId,
      input.budgetId || null,
      input.budgetItemId || null,
      initialStatus === "transferred" ? "funded" : "awaiting_funding",
    );

    return serializeFlow(created);
  });
}

/**
 * Optional pre-sale step: Transfer stablecoin (e.g. 200 USDT/USDC) from a
 * wallet to an exchange account without selling yet. Uses `recordTransfer` and
 * keeps the flow in `planned` (در انتظار فروش).
 */
export async function executeCryptoTransferStep(
  userId: string,
  flowId: string,
  input: {
    fromCryptoAccountId: string;
    toCryptoAccountId: string;
    qty: string;
    entryDate?: string | null;
  },
): Promise<LiquidityFlowItem> {
  const qty = D(input.qty);
  if (!qty.gt(0)) throw new Error("مقدار انتقال استیبل‌کوین باید بزرگ‌تر از صفر باشد.");
  if (input.fromCryptoAccountId === input.toCryptoAccountId) {
    throw new Error("حساب مبدأ و مقصد انتقال نمی‌توانند یکسان باشند.");
  }
  const entryDate = input.entryDate?.trim() || todayIso();
  await ensureLiquiditySchema();

  return db.transaction(async (tx) => {
    const [flow] = await tx
      .select()
      .from(liquidityFundingFlows)
      .where(and(eq(liquidityFundingFlows.id, flowId), eq(liquidityFundingFlows.userId, userId), isNull(liquidityFundingFlows.deletedAt)))
      .limit(1);
    if (!flow) throw new Error("جریان تأمین نقدینگی پیدا نشد.");
    if (flow.status !== "planned") {
      throw new Error("انتقال استیبل‌کوین به صرافی فقط پیش از مرحله فروش انجام می‌شود.");
    }

    const fromAcc = await assertUserAccount(tx, userId, input.fromCryptoAccountId, "حساب استیبل‌کوین مبدأ");
    const toAcc = await assertUserAccount(tx, userId, input.toCryptoAccountId, "حساب استیبل‌کوین مقصد در صرافی");
    if (fromAcc.assetId !== toAcc.assetId) {
      throw new Error("حساب مبدأ و مقصد انتقال باید یک ارز یکسان داشته باشند.");
    }

    await recordTransfer(
      {
        entryDate,
        description: `انتقال ${qty.toFixed(2)} ${fromAcc.symbol} به صرافی برای بودجه «${flow.title}»`,
        fromAccountId: fromAcc.id,
        toAccountId: toAcc.id,
        assetId: fromAcc.assetId,
        quantity: qty.toString(),
        unitPrice: "1",
        userId,
        preventOverdraft: true,
      },
      tx,
    );

    const [updated] = await tx
      .update(liquidityFundingFlows)
      .set({
        sourceAccountId: toAcc.id,
        assetSymbol: toAcc.symbol,
        plannedSellQty: qty.toFixed(4),
        notes: "انتقال‌داده‌شده به صرافی (در انتظار فروش)",
        updatedAt: new Date(),
      })
      .where(eq(liquidityFundingFlows.id, flow.id))
      .returning();

    return serializeFlow(updated);
  });
}

/**
 * Step 1: Sell stablecoin (USDT/USDC) -> Exchange Toman via `recordFx`.
 * Asset-to-asset conversion (NOT income). Trade fee (optional) posts to 5040.
 * Supports supplementary sales when the user initially sold less than needed.
 */
export async function executeFxStep(
  userId: string,
  flowId: string,
  input: {
    sourceAccountId?: string | null;
    exchangeTomanAccountId?: string | null;
    actualSellQty: string;
    exchangeRateToman: string;
    tradeFeeToman?: string | null;
    entryDate?: string | null;
    isSupplementary?: boolean;
  },
): Promise<LiquidityFlowItem> {
  const qty = D(input.actualSellQty);
  const rate = D(input.exchangeRateToman);
  const feeToman = D(input.tradeFeeToman || "0");
  if (!qty.gt(0)) throw new Error("مقدار فروش استیبل‌کوین باید بزرگ‌تر از صفر باشد.");
  if (!rate.gt(0)) throw new Error("نرخ تبدیل تومانی باید بزرگ‌تر از صفر باشد.");
  if (feeToman.lt(0)) throw new Error("کارمزد معامله نمی‌تواند منفی باشد.");

  const grossToman = qty.mul(rate);
  if (feeToman.gte(grossToman)) throw new Error("کارمزد معامله باید کمتر از مبلغ کل فروش باشد.");
  const netToman = grossToman.sub(feeToman);
  const entryDate = input.entryDate?.trim() || todayIso();

  return db.transaction(async (tx) => {
    const [flow] = await tx
      .select()
      .from(liquidityFundingFlows)
      .where(and(eq(liquidityFundingFlows.id, flowId), eq(liquidityFundingFlows.userId, userId), isNull(liquidityFundingFlows.deletedAt)))
      .limit(1);
    if (!flow) throw new Error("جریان تأمین نقدینگی پیدا نشد.");
    if (flow.status === "paid" || flow.status === "cancelled") {
      throw new Error("این جریان بسته شده و امکان ثبت فروش جدید ندارد.");
    }
    if (flow.fxEntryId && !input.isSupplementary) {
      throw new Error("فروش مرحله ۱ قبلاً ثبت شده است. برای اصلاح، ابتدا سند قبلی را برگشت بزنید یا فروش تکمیلی ثبت کنید.");
    }

    const sourceId = input.sourceAccountId || flow.sourceAccountId;
    const exchangeId = input.exchangeTomanAccountId || flow.exchangeTomanAccountId;
    if (!sourceId || !exchangeId) {
      throw new Error("حساب استیبل‌کوین مبدأ و حساب تومان صرافی هر دو الزامی هستند.");
    }

    const src = await assertUserAccount(tx, userId, sourceId, "حساب استیبل‌کوین مبدأ");
    const exch = await assertUserAccount(tx, userId, exchangeId, "حساب تومان صرافی");
    if (!TOMAN_SYMBOLS.has(exch.symbol)) {
      throw new Error("حساب مقصد تبدیل باید تومانی باشد.");
    }
    if (src.assetId === exch.assetId) {
      throw new Error("حساب مبدأ و مقصد تبدیل باید ارز متفاوت داشته باشند.");
    }

    const feeBase = feeToman.gt(0) ? feeToman.div(rate).toString() : "0";
    const feeAccount = feeToman.gt(0) ? await ensureFeeExpenseAccount(userId, tx) : null;

    const entry = await recordFx(
      {
        entryDate,
        description: `${input.isSupplementary ? "فروش تکمیلی" : "فروش"} ${qty.toFixed(2)} ${src.symbol} برای تأمین بودجه «${flow.title}»`,
        fromAccountId: src.id,
        toAccountId: exch.id,
        fromAssetId: src.assetId,
        toAssetId: exch.assetId,
        fromQuantity: qty.toString(),
        toQuantity: grossToman.toFixed(0),
        bookValue: qty.toString(),
        rateIrtPerUsd: rate.toString(),
        feeBase,
        feeAccountId: feeAccount?.id ?? null,
        feeQuantity: feeToman.gt(0) ? feeToman.toFixed(0) : undefined,
        feePaidBy: feeToman.gt(0) ? "to" : undefined,
        userId,
        preventOverdraft: true,
      },
      tx,
    );

    const prevEntries = Array.isArray(flow.fxEntriesJson) ? (flow.fxEntriesJson as FxExecutionRecord[]) : [];
    const nextEntries: FxExecutionRecord[] = [
      ...prevEntries,
      {
        entryId: entry.id,
        date: entryDate,
        qty: qty.toFixed(4),
        rateIrtPerUsd: rate.toFixed(0),
        grossToman: grossToman.toFixed(0),
        feeToman: feeToman.toFixed(0),
        netToman: netToman.toFixed(0),
      },
    ];

    const totalSellQty = nextEntries.reduce((s, r) => s.add(r.qty), Decimal.zero());
    const totalGrossToman = nextEntries.reduce((s, r) => s.add(r.grossToman), Decimal.zero());
    const totalFeeToman = nextEntries.reduce((s, r) => s.add(r.feeToman), Decimal.zero());
    const totalNetToman = nextEntries.reduce((s, r) => s.add(r.netToman), Decimal.zero());
    const weightedRate = totalSellQty.gt(0) ? totalGrossToman.div(totalSellQty) : rate;

    const [updated] = await tx
      .update(liquidityFundingFlows)
      .set({
        sourceAccountId: src.id,
        exchangeTomanAccountId: exch.id,
        assetSymbol: src.symbol,
        actualSellQty: totalSellQty.toFixed(4),
        exchangeRateToman: weightedRate.toFixed(0),
        tradeFeeToman: totalFeeToman.toFixed(0),
        netTomanFromFx: totalNetToman.toFixed(0),
        fxEntryId: entry.id,
        fxEntriesJson: nextEntries,
        status: flow.status === "transferred" ? "transferred" : "converted",
        updatedAt: new Date(),
      })
      .where(eq(liquidityFundingFlows.id, flow.id))
      .returning();

    return serializeFlow(updated);
  });
}

/**
 * Step 2: Withdraw Exchange Toman -> Destination Bank Account via `recordTransfer`.
 * Pure internal transfer (NOT income, NOT expense).
 *
 * Fee model (Iranian exchanges): the user withdraws `grossAmount` from the
 * exchange Toman account and the exchange deducts `feeToman` from it, so:
 *   - Exchange Toman account is debited `grossAmount` (never `gross + fee`,
 *     preventing false overdrafts when withdrawing 100% of exchange Toman).
 *   - Destination Bank account is credited `netToBank = grossAmount - feeToman`.
 *   - Fee expense account (5040) is debited `feeToman`.
 */
export async function executeTransferStep(
  userId: string,
  flowId: string,
  input: {
    exchangeTomanAccountId?: string | null;
    destBankAccountId?: string | null;
    actualTransferToman: string;
    transferFeeToman?: string | null;
    entryDate?: string | null;
  },
): Promise<LiquidityFlowItem> {
  const grossAmount = D(input.actualTransferToman);
  const feeToman = D(input.transferFeeToman || "0");
  if (!grossAmount.gt(0)) throw new Error("مبلغ برداشت از صرافی باید بزرگ‌تر از صفر باشد.");
  if (feeToman.lt(0)) throw new Error("کارمزد انتقال نمی‌تواند منفی باشد.");
  if (feeToman.gte(grossAmount)) {
    throw new Error("کارمزد برداشت بانکی باید کمتر از مبلغ برداشت از صرافی باشد.");
  }
  const netToBank = grossAmount.sub(feeToman);

  const entryDate = input.entryDate?.trim() || todayIso();

  return db.transaction(async (tx) => {
    const [flow] = await tx
      .select()
      .from(liquidityFundingFlows)
      .where(and(eq(liquidityFundingFlows.id, flowId), eq(liquidityFundingFlows.userId, userId), isNull(liquidityFundingFlows.deletedAt)))
      .limit(1);
    if (!flow) throw new Error("جریان تأمین نقدینگی پیدا نشد.");
    if (flow.status === "paid" || flow.status === "cancelled") {
      throw new Error("این جریان بسته شده است.");
    }
    if (flow.transferEntryId) {
      throw new Error("انتقال مرحله ۲ قبلاً ثبت شده است. برای اصلاح، ابتدا سند قبلی را برگشت بزنید.");
    }

    const fromId = input.exchangeTomanAccountId || flow.exchangeTomanAccountId || flow.sourceAccountId;
    const toId = input.destBankAccountId || flow.destBankAccountId;
    if (!fromId || !toId) {
      throw new Error("حساب تومان صرافی و حساب بانکی مقصد هر دو الزامی هستند.");
    }
    if (fromId === toId) {
      throw new Error("حساب مبدأ و مقصد انتقال نمی‌توانند یکسان باشند.");
    }

    const fromAcc = await assertUserAccount(tx, userId, fromId, "حساب تومان صرافی");
    const toAcc = await assertUserAccount(tx, userId, toId, "حساب بانکی مقصد");
    if (fromAcc.assetId !== toAcc.assetId) {
      throw new Error("هر دو حساب انتقال باید تومانی باشند.");
    }

    let rate = D(flow.exchangeRateToman || "0");
    if (!rate.gt(0)) {
      const fx = await getLatestUsdIrtRate().catch(() => ({ rate: "100000" }));
      rate = D(fx.rate || "100000");
    }
    const unitPrice = D("1").div(rate).toString();
    const feeBase = feeToman.gt(0) ? feeToman.div(rate).toString() : "0";
    const feeAccount = feeToman.gt(0) ? await ensureFeeExpenseAccount(userId, tx) : null;

    // `recordTransfer` debits `fromAccountId` by `quantity + fee`, credits
    // `toAccountId` by `quantity`, and debits `feeAccountId` by `fee`.
    // Passing `netToBank` as `quantity` makes:
    //   fromAccountId: -(netToBank + fee) = -grossAmount
    //   toAccountId:   +netToBank
    //   feeAccountId:  +fee
    const fromParts = fromAcc.name.trim().split(/\s+[-—–]\s+/);
    const exchangeLabel = (fromParts.length >= 2 ? fromParts[fromParts.length - 1] : fromAcc.name).trim();
    const bankLabel = toAcc.name.trim();
    const entry = await recordTransfer(
      {
        entryDate,
        description: `برداشت از ${exchangeLabel} به ${bankLabel} (بودجه «${flow.title}»)`,
        fromAccountId: fromAcc.id,
        toAccountId: toAcc.id,
        assetId: fromAcc.assetId,
        quantity: netToBank.toFixed(0),
        unitPrice,
        feeBase,
        feeAccountId: feeAccount?.id ?? null,
        feeAssetId: fromAcc.assetId,
        userId,
        preventOverdraft: true,
      },
      tx,
    );

    const [updated] = await tx
      .update(liquidityFundingFlows)
      .set({
        exchangeTomanAccountId: fromAcc.id,
        destBankAccountId: toAcc.id,
        actualTransferToman: netToBank.toFixed(0),
        transferFeeToman: feeToman.toFixed(0),
        transferEntryId: entry.id,
        status: "transferred",
        updatedAt: new Date(),
      })
      .where(eq(liquidityFundingFlows.id, flow.id))
      .returning();

    await syncLinkedBudgetStatus(tx, userId, flow.budgetId, flow.budgetItemId, "funded");

    return serializeFlow(updated);
  });
}

/**
 * Step 3: Pay final budget expense via `recordExpense` + `entry_fx_snapshots` + `entry_tags`.
 * Never clamps actual expense to target; supports underspend (with user choice to close
 * or keep open as partial payment) and overspend (with optional alternate bank account).
 */
export async function executeExpenseStep(
  userId: string,
  flowId: string,
  input: {
    payAccountId?: string | null;
    actualExpenseToman: string;
    entryDate?: string | null;
    description?: string | null;
    categoryId?: string | null;
    /** When actual < target: true = close as paid (صرفه‌جویی), false = partial payment (keeps open) */
    closeItem?: boolean;
    preventOverdraft?: boolean;
  },
): Promise<LiquidityFlowItem> {
  const actual = D(input.actualExpenseToman);
  if (!actual.gt(0)) throw new Error("مبلغ واقعی هزینه باید بزرگ‌تر از صفر باشد.");
  const entryDate = input.entryDate?.trim() || todayIso();

  return db.transaction(async (tx) => {
    const [flow] = await tx
      .select()
      .from(liquidityFundingFlows)
      .where(and(eq(liquidityFundingFlows.id, flowId), eq(liquidityFundingFlows.userId, userId), isNull(liquidityFundingFlows.deletedAt)))
      .limit(1);
    if (!flow) throw new Error("جریان تأمین نقدینگی پیدا نشد.");
    if (flow.status === "paid" || flow.status === "cancelled") {
      throw new Error("هزینه این جریان قبلاً بسته شده است.");
    }

    const payId = input.payAccountId || flow.destBankAccountId;
    if (!payId) {
      throw new Error("حساب بانکی پرداخت هزینه را انتخاب کنید.");
    }
    const payAcc = await assertUserAccount(tx, userId, payId, "حساب پرداخت هزینه");
    if (!TOMAN_SYMBOLS.has(payAcc.symbol)) {
      throw new Error("پرداخت هزینه بودجه باید از یک حساب تومانی انجام شود.");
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
    if (!expenseAcc) throw new Error("حساب سیستمی هزینه پیدا نشد.");

    let rate = D(flow.exchangeRateToman || "0");
    if (!rate.gt(0)) {
      const fx = await getLatestUsdIrtRate().catch(() => ({ rate: "100000" }));
      rate = D(fx.rate || "100000");
    }
    const baseValue = actual.div(rate).toString();
    let entryId: string;

    if (flow.targetKind === "installment" && flow.installmentId) {
      const res = await payInstallment(
        flow.installmentId,
        payAcc.id,
        userId,
        actual.toFixed(0),
        tx,
      );
      entryId = res.id;
    } else {
      const entry = await recordExpense(
        {
          entryDate,
          description: input.description?.trim() || `پرداخت بودجه: ${flow.title}`,
          cashAccountId: payAcc.id,
          categoryAccountId: expenseAcc.id,
          assetId: payAcc.assetId,
          quantity: actual.toFixed(0),
          baseValue,
          categoryId: input.categoryId || null,
          userId,
          preventOverdraft: input.preventOverdraft ?? true,
        },
        tx,
      );
      entryId = entry.id;

      // Freeze historical Toman amount so `listBudgets()` counts the exact spend
      await tx
        .insert(entryFxSnapshots)
        .values({
          entryId: entry.id,
          irtAmount: actual.toFixed(0),
          usdAmount: baseValue,
          fxRate: rate.toString(),
          rateSource: "manual",
          rateDate: entryDate,
        })
        .onConflictDoNothing();

      if (flow.targetKind === "cheque" && flow.chequeId) {
        await clearChequeInTx(tx, {
          chequeId: flow.chequeId,
          userId,
          entryId: entry.id,
          type: "expense",
        });
      }
    }

    // Attach budget/item hashtag(s) so tag-based budgets immediately reflect this expense
    const tagsToAttach = new Set<string>();
    const flowTag = normalizeTag(flow.budgetTag);
    if (flowTag) tagsToAttach.add(flowTag);

    if (flow.budgetId) {
      const [b] = await tx
        .select({ tag: budgets.tag })
        .from(budgets)
        .where(and(eq(budgets.id, flow.budgetId), eq(budgets.userId, userId)))
        .limit(1);
      const bTag = normalizeTag(b?.tag);
      if (bTag) tagsToAttach.add(bTag);
    }

    if (flow.budgetItemId) {
      const [bi] = await tx
        .select({ tag: budgetItems.tag })
        .from(budgetItems)
        .where(eq(budgetItems.id, flow.budgetItemId))
        .limit(1);
      const biTag = normalizeTag(bi?.tag);
      if (biTag) tagsToAttach.add(biTag);
    }

    for (const t of tagsToAttach) {
      await tx.insert(entryTags).values({ entryId, tag: t }).onConflictDoNothing();
    }

    const prevExpenseEntries = Array.isArray(flow.expenseEntriesJson)
      ? (flow.expenseEntriesJson as ExpenseExecutionRecord[])
      : [];
    const nextExpenseEntries: ExpenseExecutionRecord[] = [
      ...prevExpenseEntries,
      {
        entryId,
        date: entryDate,
        amountToman: actual.toFixed(0),
        accountId: payAcc.id,
        usdAmount: baseValue,
      },
    ];

    const accumulatedExpense = D(flow.actualExpenseToman || "0").add(actual);
    const shouldClose = input.closeItem !== undefined ? input.closeItem : true;
    const nextFlowStatus: LiquidityFlowStatus = shouldClose ? "paid" : "transferred";

    const [updated] = await tx
      .update(liquidityFundingFlows)
      .set({
        destBankAccountId: payAcc.id,
        actualExpenseToman: accumulatedExpense.toFixed(0),
        expenseEntryId: entryId,
        expenseEntriesJson: nextExpenseEntries,
        status: nextFlowStatus,
        updatedAt: new Date(),
      })
      .where(eq(liquidityFundingFlows.id, flow.id))
      .returning();

    await syncLinkedBudgetStatus(
      tx,
      userId,
      flow.budgetId,
      flow.budgetItemId,
      shouldClose ? "paid" : "funded",
    );

    return serializeFlow(updated);
  });
}

/**
 * Immutable ledger step correction: calls `reverseEntry()` on the posted entry
 * for the requested step and re-opens that step cleanly for corrected entry.
 */
export async function correctFlowStep(
  userId: string,
  flowId: string,
  step: "fx" | "transfer" | "expense",
): Promise<LiquidityFlowItem> {
  return db.transaction(async (tx) => {
    const [flow] = await tx
      .select()
      .from(liquidityFundingFlows)
      .where(and(eq(liquidityFundingFlows.id, flowId), eq(liquidityFundingFlows.userId, userId), isNull(liquidityFundingFlows.deletedAt)))
      .limit(1);
    if (!flow) throw new Error("جریان تأمین نقدینگی پیدا نشد.");

    if (step === "expense") {
      const expenseEntries = Array.isArray(flow.expenseEntriesJson)
        ? (flow.expenseEntriesJson as ExpenseExecutionRecord[])
        : [];
      const lastRecorded = expenseEntries.length > 0 ? expenseEntries[expenseEntries.length - 1] : null;
      const targetEntryId = lastRecorded?.entryId ?? flow.expenseEntryId;
      if (!targetEntryId) throw new Error("سند پرداخت هزینه‌ای برای اصلاح وجود ندارد.");
      await reverseEntry(targetEntryId, tx);

      const remainingEntries = lastRecorded ? expenseEntries.slice(0, -1) : [];
      const remainingTotal = remainingEntries.reduce((sum, e) => sum.add(e.amountToman), Decimal.zero());

      const nextStatus: LiquidityFlowStatus = flow.transferEntryId
        ? "transferred"
        : flow.fxEntryId
          ? "converted"
          : "planned";
      const [updated] = await tx
        .update(liquidityFundingFlows)
        .set({
          expenseEntryId: null,
          expenseEntriesJson: remainingEntries,
          actualExpenseToman: remainingEntries.length > 0 ? remainingTotal.toFixed(0) : null,
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(liquidityFundingFlows.id, flow.id))
        .returning();
      await syncLinkedBudgetStatus(
        tx,
        userId,
        flow.budgetId,
        flow.budgetItemId,
        nextStatus === "transferred" ? "funded" : "awaiting_funding",
      );
      return serializeFlow(updated);
    }

    if (step === "transfer") {
      const hasExpenses =
        Boolean(flow.expenseEntryId) ||
        (Array.isArray(flow.expenseEntriesJson) && flow.expenseEntriesJson.length > 0);
      if (hasExpenses) {
        throw new Error("برای اصلاح مرحله انتقال، ابتدا سند پرداخت هزینه (مرحله ۳) را برگشت بزنید.");
      }
      if (!flow.transferEntryId) throw new Error("سند انتقالی برای اصلاح وجود ندارد.");
      await reverseEntry(flow.transferEntryId, tx);
      const nextStatus: LiquidityFlowStatus = flow.fxEntryId ? "converted" : "planned";
      const [updated] = await tx
        .update(liquidityFundingFlows)
        .set({
          transferEntryId: null,
          actualTransferToman: null,
          transferFeeToman: "0",
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(liquidityFundingFlows.id, flow.id))
        .returning();
      await syncLinkedBudgetStatus(tx, userId, flow.budgetId, flow.budgetItemId, "awaiting_funding");
      return serializeFlow(updated);
    }

    // step === "fx"
    const hasExpenses =
      Boolean(flow.expenseEntryId) ||
      (Array.isArray(flow.expenseEntriesJson) && flow.expenseEntriesJson.length > 0);
    if (hasExpenses || flow.transferEntryId) {
      throw new Error("برای اصلاح مرحله فروش استیبل‌کوین، ابتدا مراحل بعدی (پرداخت/انتقال) را برگشت بزنید.");
    }
    const entries = Array.isArray(flow.fxEntriesJson) ? (flow.fxEntriesJson as FxExecutionRecord[]) : [];
    const idsToReverse = entries.length > 0 ? entries.map((e) => e.entryId) : flow.fxEntryId ? [flow.fxEntryId] : [];
    if (idsToReverse.length === 0) throw new Error("سند فروش استیبل‌کوینی برای اصلاح وجود ندارد.");

    for (const entryId of idsToReverse) {
      await reverseEntry(entryId, tx);
    }

    const [updated] = await tx
      .update(liquidityFundingFlows)
      .set({
        fxEntryId: null,
        fxEntriesJson: [],
        actualSellQty: null,
        tradeFeeToman: "0",
        netTomanFromFx: null,
        status: "planned",
        updatedAt: new Date(),
      })
      .where(eq(liquidityFundingFlows.id, flow.id))
      .returning();

    return serializeFlow(updated);
  });
}

export async function cancelFundingFlow(userId: string, flowId: string): Promise<LiquidityFlowItem> {
  return db.transaction(async (tx) => {
    const [flow] = await tx
      .select()
      .from(liquidityFundingFlows)
      .where(and(eq(liquidityFundingFlows.id, flowId), eq(liquidityFundingFlows.userId, userId), isNull(liquidityFundingFlows.deletedAt)))
      .limit(1);
    if (!flow) throw new Error("جریان تأمین نقدینگی پیدا نشد.");
    if (flow.status === "paid") throw new Error("جریان پرداخت‌شده قابل لغو نیست؛ در صورت نیاز سند هزینه را برگشت بزنید.");

    const [updated] = await tx
      .update(liquidityFundingFlows)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(liquidityFundingFlows.id, flow.id))
      .returning();

    await syncLinkedBudgetStatus(tx, userId, flow.budgetId, flow.budgetItemId, "registered");
    return serializeFlow(updated);
  });
}

export async function updateBudgetMetadata(
  userId: string,
  input: {
    budgetId: string;
    priority?: BudgetPriority;
    itemStatus?: BudgetItemStatus;
  },
) {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.priority) patch.priority = input.priority;
  if (input.itemStatus) patch.itemStatus = input.itemStatus;
  const res = await db
    .update(budgets)
    .set(patch)
    .where(and(eq(budgets.id, input.budgetId), eq(budgets.userId, userId), isNull(budgets.deletedAt)))
    .returning({ id: budgets.id });
  if (res.length === 0) throw new Error("بودجه پیدا نشد.");
}

export async function updateBudgetItemMetadata(
  userId: string,
  input: {
    budgetId: string;
    itemId: string;
    priority?: BudgetPriority;
    itemStatus?: BudgetItemStatus;
  },
) {
  const [b] = await db
    .select({ id: budgets.id })
    .from(budgets)
    .where(and(eq(budgets.id, input.budgetId), eq(budgets.userId, userId), isNull(budgets.deletedAt)))
    .limit(1);
  if (!b) throw new Error("بودجه پیدا نشد.");

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.priority) patch.priority = input.priority;
  if (input.itemStatus) patch.itemStatus = input.itemStatus;
  const res = await db
    .update(budgetItems)
    .set(patch)
    .where(and(eq(budgetItems.id, input.itemId), eq(budgetItems.budgetId, input.budgetId)))
    .returning({ id: budgetItems.id });
  if (res.length === 0) throw new Error("قلم بودجه پیدا نشد.");
}
