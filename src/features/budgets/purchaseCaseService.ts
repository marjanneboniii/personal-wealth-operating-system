import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  assets,
  budgetFundingSources,
  budgetItems,
  budgetPurchaseCases,
  budgets,
  cheques,
  debts,
  entryFxSnapshots,
  entryTags,
  installments,
  liquidityFundingFlows,
} from "@/db/schema";
import { D, Decimal } from "@/domain/decimal";
import {
  ensureFeeExpenseAccount,
  ensureSystemAccount,
  MISC_EXPENSE_CODE,
  resolveExpenseCounterAccount,
} from "@/features/accounts/systemAccounts";
import { normalizeSayadId } from "@/features/cheques/service";
import { postEntry, recordExpense, reverseEntry } from "@/features/ledger/service";
import { ensureLiquiditySchema } from "@/features/liquidity/service";
import { createDebtRecord } from "@/features/planning/createDebt";
import { INSTALLMENT_PAID } from "@/features/planning/obligations";
import { addJalaliMonths } from "@/features/income/recurring";
import { todayIso } from "@/lib/format";
import { getLatestUsdIrtRate } from "@/lib/fx";

export type BudgetPlanStatus = "planned" | "in_progress" | "completed" | "cancelled";
export type FundingStatus = "unspecified" | "awaiting_funding" | "partially_funded" | "fully_funded";
export type PurchaseStatus =
  | "not_purchased"
  | "purchased"
  | "partially_paid"
  | "fully_paid"
  | "active_debt"
  | "returned";

/** الف) منابع تأمین مالی — where the money or credit comes from */
export type FundingSourceType =
  | "bank_cash"
  | "cash"
  | "existing_loan"
  | "new_loan"
  | "asset_sale"
  | "gold_asset_sale"
  | "bnpl_installment"
  | "wallet_credit"
  | "sayad_cheque"
  | "manual_other";

/** ب) ابزارها و روش‌های پرداخت — how the purchase is settled */
export type PaymentMethodType =
  | "bank_card_transfer"
  | "cash"
  | "sayad_cheque"
  | "bnpl_snapppay"
  | "bnpl_digipay"
  | "bnpl_torobpay"
  | "bnpl_other"
  | "store_installment"
  | "wallet_credit"
  | "hybrid";

/** وضعیت‌های ۱۲گانه چرخه چک صیادی (ثبت دستی با حفظ سابقه در history_json) */
export type SayadChequeStage =
  | "registered_local"
  | "awaiting_sayad_registration"
  | "registered_in_sayad"
  | "delivered_to_payee"
  | "awaiting_payee_confirmation"
  | "confirmed_by_payee"
  | "awaiting_due_date"
  | "cleared"
  | "settled"
  | "cancelled"
  | "replaced"
  | "bounced";

export const SAYAD_STAGE_LABELS: Record<SayadChequeStage, string> = {
  registered_local: "ثبت اولیه در توازن",
  awaiting_sayad_registration: "در انتظار ثبت در صیاد",
  registered_in_sayad: "ثبت‌شده در صیاد",
  delivered_to_payee: "تحویل به ذی‌نفع",
  awaiting_payee_confirmation: "در انتظار تأیید دریافت",
  confirmed_by_payee: "تأییدشده توسط دریافت‌کننده",
  awaiting_due_date: "در انتظار سررسید",
  cleared: "وصول‌شده",
  settled: "پرداخت‌شده و تسویه‌شده",
  cancelled: "لغوشده یا مستردشده",
  replaced: "جایگزین‌شده با چک دیگر",
  bounced: "برگشتی یا دارای مشکل",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodType, string> = {
  bank_card_transfer: "کارت بانکی / انتقال",
  cash: "پرداخت نقدی",
  sayad_cheque: "چک صیادی شخصی",
  bnpl_snapppay: "اعتبار اسنپ‌پی",
  bnpl_digipay: "اعتبار دیجی‌پی",
  bnpl_torobpay: "اعتبار ترب‌پی",
  bnpl_other: "سایر سرویس‌های اعتباری",
  store_installment: "اقساطی مستقیم فروشگاه",
  wallet_credit: "اعتبار کیف پول / تسهیلات",
  hybrid: "پرداخت ترکیبی",
};

export type BnplCreditMode = "direct_merchant_credit" | "cash_wallet_loan";

export type FundingSourceStatus =
  | "planned"
  | "requested"
  | "disbursed"
  | "applied"
  | "active_debt"
  | "settled"
  | "reversed"
  | "cancelled";

export type ExistingLoanOption = {
  id: string;
  title: string;
  creditor: string;
  principalToman: string;
  remainingToman: string;
  remainingCount: number;
  nextDueDate: string | null;
};

export type FundingSourceView = {
  id: string;
  caseId: string;
  sourceType: FundingSourceType;
  paymentMethod: PaymentMethodType;
  label: string;
  providerName: string | null;
  amountToman: string;
  cashPaidToman: string;
  feeOrInterestToman: string;
  status: FundingSourceStatus;
  accountId: string | null;
  accountName: string | null;
  entryId: string | null;
  disbursementEntryId: string | null;
  debtId: string | null;
  liquidityFlowId: string | null;
  snapshot: Record<string, unknown>;
  /** Live obligation telemetry derived from `debts` + `installments` (zero duplication) */
  liveRemainingDebtToman: string;
  liveRemainingInstallments: number;
  liveTotalInstallments: number;
  liveNextDueDate: string | null;
  liveNextInstallmentToman: string | null;
  /** Live Sayad cheque count if sourceType === 'sayad_cheque' */
  livePendingCheques: number;
  createdAt: string;
};

export type PurchaseCaseView = {
  id: string;
  budgetId: string | null;
  budgetItemId: string | null;
  budgetTag: string | null;
  title: string;
  merchantName: string | null;
  estimatedToman: string;
  actualPurchaseToman: string | null;
  varianceToman: string | null;
  purchaseDate: string | null;
  budgetPlanStatus: BudgetPlanStatus;
  fundingStatus: FundingStatus;
  purchaseStatus: PurchaseStatus;
  notes: string | null;
  snapshot: Record<string, unknown>;
  sources: FundingSourceView[];
  /** Totals — strictly distinguishing allocated funding vs cash actually paid vs remaining debt */
  totalAllocatedToman: string;
  totalCashPaidToman: string;
  fromBankToman: string;
  fromAssetSaleToman: string;
  fromLoanToman: string;
  fromInstallmentToman: string;
  fromChequeToman: string;
  fromOtherToman: string;
  remainingDebtToman: string;
  remainingInstallments: number;
  nextDueDate: string | null;
  nextInstallmentToman: string | null;
  pendingChequesCount: number;
  createdAt: string;
};

export type CalendarObligationItem = {
  id: string;
  kind: "sayad_cheque" | "bnpl_installment" | "loan_installment";
  title: string;
  creditor: string;
  bankName?: string | null;
  amountToman: string;
  dueDate: string;
  sayadStage?: SayadChequeStage | null;
  sayadId?: string | null;
  href: string;
};

export type BudgetObligationsOverview = {
  realBankBalanceToman: string;
  pendingIssuedChequesToman: string;
  pendingIssuedChequesCount: number;
  /** موجودی آزاد = موجودی واقعی بانکی − چک‌های صادرشده و وصول‌نشده */
  freeBankBalanceToman: string;
  /** مجموع تمام اقساط و چک‌های مستقل سررسیدشونده در ۳۰ روز آینده */
  next30DaysObligationsToman: string;
  next30DaysCount: number;
  freeBalanceShortfallToman: string;
  hasFreeBalanceWarning: boolean;
  calendarItems: CalendarObligationItem[];
};

export type SayadChequeDraft = {
  dueDate: string;
  amountToman: string;
  issueDate?: string | null;
  sayadId?: string | null;
  serial?: string | null;
  sayadStage?: SayadChequeStage | null;
  payeeName?: string | null;
  purpose?: string | null;
};

export type PurchaseFundingLegInput = {
  sourceType: FundingSourceType;
  paymentMethod?: PaymentMethodType | null;
  label?: string | null;
  providerName?: string | null;
  amountToman: string;
  feeOrInterestToman?: string | null;
  /** Bank/cash account for cash payment, down payment, loan deposit, or cheque drawing account */
  accountId?: string | null;
  /** Existing loan ID */
  existingDebtId?: string | null;
  /** Linked liquidity funding flow ID */
  liquidityFlowId?: string | null;
  /** Down payment paid immediately from `accountId` for BNPL or Sayad cheque purchases */
  downPaymentToman?: string | null;
  /** Installment schedule fields for BNPL / store installment / new loan */
  installmentCount?: number | null;
  intervalMonths?: number | null;
  firstDueDate?: string | null;
  interestRate?: string | null;
  installmentIrt?: string | null;
  /** BNPL accounting model: direct_merchant_credit (no bank cash inflow) vs cash_wallet_loan (loan deposited to wallet/bank first) */
  creditMode?: BnplCreditMode | null;
  orderId?: string | null;
  approvalStatus?: string | null;
  merchantSettlementStatus?: string | null;
  /** For `new_loan`: true = already disbursed to bank account; false = requested/pending */
  loanDisbursed?: boolean;
  /** For `new_loan` or `asset_sale`: true = immediately spend from `accountId` toward this purchase */
  applyCashNow?: boolean;
  /** For `sayad_cheque`: individual cheques from the user's cheque book */
  cheques?: SayadChequeDraft[];
};

export type RecordUnifiedPurchaseInput = {
  title: string;
  budgetId?: string | null;
  budgetItemId?: string | null;
  budgetTag?: string | null;
  merchantName?: string | null;
  estimatedToman: string;
  actualPurchaseToman?: string | null;
  purchaseDate?: string | null;
  notes?: string | null;
  legs: PurchaseFundingLegInput[];
  preventOverdraft?: boolean;
};

const TOMAN_SYMBOLS = new Set(["IRT", "IRR"]);
const LOAN_LIABILITY_CODE = "2010";
const BNPL_KEYWORDS = ["اسنپ", "دیجی", "ترب", "تارا", "ازکی", "لندو", "اعتبار", "snapp", "digi", "torob"];

let purchaseCaseSchemaReady: Promise<void> | null = null;

/**
 * Ensures `budget_purchase_cases`, `budget_funding_sources`, and Sayad cheque
 * lifecycle columns exist even on live databases before `npm run db:migrate`.
 */
export async function ensurePurchaseCaseSchema(): Promise<void> {
  if (!purchaseCaseSchemaReady) {
    purchaseCaseSchemaReady = (async () => {
      await ensureLiquiditySchema();
      await db.execute(sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS issue_date date`));
      await db.execute(
        sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS sayad_stage text NOT NULL DEFAULT 'registered_local'`),
      );
      await db.execute(
        sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS replaced_by_cheque_id uuid REFERENCES cheques(id) ON DELETE SET NULL`),
      );
      await db.execute(
        sql.raw(`ALTER TABLE cheques ADD COLUMN IF NOT EXISTS history_json jsonb NOT NULL DEFAULT '[]'::jsonb`),
      );
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS budget_purchase_cases (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz,
            deleted_at timestamptz,
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            budget_id uuid REFERENCES budgets(id) ON DELETE SET NULL,
            budget_item_id uuid,
            budget_tag text,
            title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
            merchant_name text,
            estimated_toman numeric(38,18) NOT NULL CHECK (estimated_toman > 0),
            actual_purchase_toman numeric(38,18),
            purchase_date date,
            budget_plan_status text NOT NULL DEFAULT 'planned' CHECK (budget_plan_status IN ('planned','in_progress','completed','cancelled')),
            funding_status text NOT NULL DEFAULT 'unspecified' CHECK (funding_status IN ('unspecified','awaiting_funding','partially_funded','fully_funded')),
            purchase_status text NOT NULL DEFAULT 'not_purchased' CHECK (purchase_status IN ('not_purchased','purchased','partially_paid','fully_paid','active_debt','returned')),
            notes text,
            snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb
          )
        `),
      );
      await db.execute(
        sql.raw(
          `CREATE INDEX IF NOT EXISTS budget_purchase_cases_user_budget_idx ON budget_purchase_cases(user_id, budget_id)`,
        ),
      );
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS budget_funding_sources (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz,
            deleted_at timestamptz,
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            case_id uuid NOT NULL REFERENCES budget_purchase_cases(id) ON DELETE CASCADE,
            source_type text NOT NULL,
            payment_method text NOT NULL DEFAULT 'bank_card_transfer',
            label text NOT NULL,
            provider_name text,
            amount_toman numeric(38,18) NOT NULL CHECK (amount_toman > 0),
            cash_paid_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (cash_paid_toman >= 0),
            fee_or_interest_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (fee_or_interest_toman >= 0),
            status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','requested','disbursed','applied','active_debt','settled','reversed','cancelled')),
            account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
            entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
            disbursement_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
            debt_id uuid REFERENCES debts(id) ON DELETE SET NULL,
            liquidity_flow_id uuid REFERENCES liquidity_funding_flows(id) ON DELETE SET NULL,
            snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb
          )
        `),
      );
      await db.execute(
        sql.raw(
          `ALTER TABLE budget_funding_sources ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'bank_card_transfer'`,
        ),
      );
      await db.execute(
        sql.raw(`CREATE INDEX IF NOT EXISTS budget_funding_sources_case_idx ON budget_funding_sources(case_id)`),
      );
      await db.execute(
        sql.raw(`CREATE INDEX IF NOT EXISTS budget_funding_sources_user_idx ON budget_funding_sources(user_id)`),
      );
    })().catch((err) => {
      purchaseCaseSchemaReady = null;
      throw err;
    });
  }
  return purchaseCaseSchemaReady;
}

function normalizeTag(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#+/, "").replace(/\s+/g, "_");
  return cleaned ? cleaned.slice(0, 32) : null;
}

function resolvePaymentMethod(
  sourceType: FundingSourceType,
  explicit?: PaymentMethodType | null,
  providerName?: string | null,
): PaymentMethodType {
  if (explicit) return explicit;
  const p = (providerName ?? "").trim();
  if (sourceType === "cash") return "cash";
  if (sourceType === "sayad_cheque") return "sayad_cheque";
  if (sourceType === "wallet_credit") return "wallet_credit";
  if (sourceType === "bnpl_installment") {
    if (p.includes("اسنپ")) return "bnpl_snapppay";
    if (p.includes("دیجی")) return "bnpl_digipay";
    if (p.includes("ترب")) return "bnpl_torobpay";
    if (p.includes("فروشگاه")) return "store_installment";
    return "bnpl_other";
  }
  return "bank_card_transfer";
}

async function assertOwnTomanAccount(
  tx: any,
  userId: string,
  accountId: string,
  label: string,
): Promise<{ id: string; name: string; assetId: string; symbol: string }> {
  const [row] = await tx
    .select({
      id: accounts.id,
      name: accounts.name,
      assetId: accounts.assetId,
      symbol: assets.symbol,
    })
    .from(accounts)
    .innerJoin(assets, eq(assets.id, accounts.assetId))
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId), isNull(accounts.deletedAt)))
    .limit(1);
  if (!row || !row.assetId) {
    throw new Error(`${label} پیدا نشد یا به حساب شما تعلق ندارد.`);
  }
  const symbol = (row.symbol ?? "").toUpperCase();
  if (!TOMAN_SYMBOLS.has(symbol)) {
    throw new Error(`${label} باید یک حساب تومانی باشد.`);
  }
  return { id: row.id, name: row.name, assetId: row.assetId, symbol };
}

async function postBudgetExpenseLeg(
  tx: any,
  p: {
    userId: string;
    accountId: string;
    amountToman: Decimal;
    rateIrtPerUsd: Decimal;
    entryDate: string;
    description: string;
    budgetId: string | null;
    budgetTag: string | null;
    preventOverdraft?: boolean;
  },
): Promise<{ entryId: string; accountName: string }> {
  const payAcc = await assertOwnTomanAccount(tx, p.userId, p.accountId, "حساب بانکی پرداخت");
  let expenseAcc = await resolveExpenseCounterAccount(p.userId, tx);
  if (!expenseAcc) {
    expenseAcc = await ensureSystemAccount({
      code: MISC_EXPENSE_CODE,
      name: "هزینه متفرقه",
      type: "expense",
      userId: p.userId,
      client: tx,
    });
  }
  if (!expenseAcc) throw new Error("حساب سیستمی هزینه پیدا نشد.");

  const baseValue = p.amountToman.div(p.rateIrtPerUsd).toString();
  const entry = await recordExpense(
    {
      entryDate: p.entryDate,
      description: p.description,
      cashAccountId: payAcc.id,
      categoryAccountId: expenseAcc.id,
      assetId: payAcc.assetId,
      quantity: p.amountToman.toFixed(0),
      baseValue,
      userId: p.userId,
      preventOverdraft: p.preventOverdraft ?? true,
    },
    tx,
  );

  // Immutable historical Toman & FX snapshot
  await tx
    .insert(entryFxSnapshots)
    .values({
      entryId: entry.id,
      irtAmount: p.amountToman.toFixed(0),
      usdAmount: baseValue,
      fxRate: p.rateIrtPerUsd.toString(),
      rateSource: "manual",
      rateDate: p.entryDate,
    })
    .onConflictDoNothing();

  // Attach budget hashtag(s) so tag-based budgets reflect this exact spend
  const tagsToAttach = new Set<string>();
  const directTag = normalizeTag(p.budgetTag);
  if (directTag) tagsToAttach.add(directTag);

  if (p.budgetId) {
    const [b] = await tx
      .select({ tag: budgets.tag })
      .from(budgets)
      .where(and(eq(budgets.id, p.budgetId), eq(budgets.userId, p.userId)))
      .limit(1);
    const bTag = normalizeTag(b?.tag);
    if (bTag) tagsToAttach.add(bTag);
  }
  for (const t of tagsToAttach) {
    await tx.insert(entryTags).values({ entryId: entry.id, tag: t }).onConflictDoNothing();
  }

  return { entryId: entry.id, accountName: payAcc.name };
}

/**
 * Posts loan disbursement into a bank/wallet account as a LIABILITY increase (NOT income!).
 * Bank Cash (+net), Fee 5040 (+fee, if any), Loan Liability 2010 (-gross).
 */
async function postLoanDisbursement(
  tx: any,
  p: {
    userId: string;
    bankAccountId: string;
    grossToman: Decimal;
    feeToman: Decimal;
    rateIrtPerUsd: Decimal;
    entryDate: string;
    description: string;
  },
): Promise<{ entryId: string; netToman: Decimal }> {
  const bankAcc = await assertOwnTomanAccount(tx, p.userId, p.bankAccountId, "حساب بانکی واریز وام");
  if (p.feeToman.gte(p.grossToman)) {
    throw new Error("کارمزد وام باید کمتر از مبلغ کل وام باشد.");
  }
  const netToman = p.grossToman.sub(p.feeToman);

  const loanLiability = await ensureSystemAccount({
    code: LOAN_LIABILITY_CODE,
    name: "تسهیلات و وام‌های دریافتی",
    type: "liability",
    userId: p.userId,
    client: tx,
  });
  if (!loanLiability) throw new Error("حساب سیستمی بدهی وام در دسترس نیست.");

  const grossUsd = p.grossToman.div(p.rateIrtPerUsd);
  const netUsd = netToman.div(p.rateIrtPerUsd);
  const feeUsd = p.feeToman.div(p.rateIrtPerUsd);

  const lines = [
    {
      accountId: bankAcc.id,
      assetId: bankAcc.assetId,
      quantity: netToman.toFixed(0),
      baseValue: netUsd.toString(),
      memo: "واریز خالص تسهیلات به حساب",
    },
    {
      accountId: loanLiability.id,
      assetId: bankAcc.assetId,
      quantity: p.grossToman.neg().toFixed(0),
      baseValue: grossUsd.neg().toString(),
      memo: "ایجاد بدهی وام (درآمد نیست)",
    },
  ];

  if (p.feeToman.gt(0)) {
    const feeAcc = await ensureFeeExpenseAccount(p.userId, tx);
    if (feeAcc) {
      lines.push({
        accountId: feeAcc.id,
        assetId: bankAcc.assetId,
        quantity: p.feeToman.toFixed(0),
        baseValue: feeUsd.toString(),
        memo: "کارمزد تشکیل پرونده / تسهیلات",
      });
    }
  }

  const entry = await postEntry(
    {
      entryDate: p.entryDate,
      type: "debt",
      description: p.description,
      postings: lines,
      userId: p.userId,
    },
    tx,
  );

  await tx
    .insert(entryFxSnapshots)
    .values({
      entryId: entry.id,
      irtAmount: netToman.toFixed(0),
      usdAmount: netUsd.toString(),
      fxRate: p.rateIrtPerUsd.toString(),
      rateSource: "manual",
      rateDate: p.entryDate,
    })
    .onConflictDoNothing();

  return { entryId: entry.id, netToman };
}

function defaultLabelForSource(type: FundingSourceType, providerName?: string | null): string {
  const p = providerName?.trim();
  switch (type) {
    case "bank_cash":
      return p ? `حساب بانکی (${p})` : "موجودی آزاد حساب بانکی";
    case "cash":
      return "وجه نقد";
    case "existing_loan":
      return p ? `وام موجود (${p})` : "وام بانکی دریافت‌شده";
    case "new_loan":
      return p ? `وام جدید (${p})` : "وام جدید دریافتی";
    case "asset_sale":
      return p ? `فروش دارایی دیجیتال (${p})` : "فروش دارایی دیجیتال";
    case "gold_asset_sale":
      return p ? `فروش طلا/دارایی (${p})` : "فروش طلا یا سایر دارایی‌ها";
    case "bnpl_installment":
      return p ? `اعتبار خرید ${p}` : "خرید اقساطی / اعتباری";
    case "wallet_credit":
      return p ? `اعتبار کیف پول (${p})` : "اعتبار کیف پول / تسهیلات";
    case "sayad_cheque":
      return p ? `چک صیادی (${p})` : "چک صیادی شخصی";
    default:
      return p || "سایر منابع مالی";
  }
}

/**
 * Atomic unified purchase & multi-source funding recorder.
 * Cleanly separates Funding Source (منبع تأمین) from Payment Instrument (ابزار پرداخت),
 * distinguishes Direct BNPL Merchant Credit from Cash Wallet Loans, and preserves
 * immutable snapshots + Sayad cheque audit trails without double-counting.
 */
export async function recordUnifiedPurchase(
  userId: string,
  input: RecordUnifiedPurchaseInput,
): Promise<PurchaseCaseView> {
  const title = input.title.trim();
  if (!title) throw new Error("عنوان بودجه یا خرید را وارد کنید.");
  const estimated = D(input.estimatedToman);
  if (!estimated.gt(0)) throw new Error("مبلغ تخمینی باید بزرگ‌تر از صفر باشد.");

  await ensurePurchaseCaseSchema();

  const purchaseDate = input.purchaseDate?.trim() || todayIso();
  const fx = await getLatestUsdIrtRate().catch(() => ({ rate: "100000" }));
  const rate = D(fx.rate && D(fx.rate).gt(0) ? fx.rate : "100000");

  const validLegs = (input.legs ?? []).filter((l) => D(l.amountToman || "0").gt(0));
  const actualPurchase =
    input.actualPurchaseToman && D(input.actualPurchaseToman).gt(0)
      ? D(input.actualPurchaseToman)
      : validLegs.length > 0
        ? validLegs.reduce((s, l) => s.add(D(l.amountToman)), Decimal.zero())
        : null;

  const caseId = await db.transaction(async (tx) => {
    const [createdCase] = await tx
      .insert(budgetPurchaseCases)
      .values({
        userId,
        budgetId: input.budgetId || null,
        budgetItemId: input.budgetItemId || null,
        budgetTag: normalizeTag(input.budgetTag),
        title: title.slice(0, 120),
        merchantName: input.merchantName?.trim().slice(0, 100) || null,
        estimatedToman: estimated.toFixed(0),
        actualPurchaseToman: actualPurchase ? actualPurchase.toFixed(0) : null,
        purchaseDate: actualPurchase ? purchaseDate : null,
        budgetPlanStatus: "planned",
        fundingStatus: "unspecified",
        purchaseStatus: "not_purchased",
        notes: input.notes?.trim() || null,
        snapshotJson: {
          fxRateIrtPerUsd: rate.toString(),
          createdDate: purchaseDate,
          merchantName: input.merchantName?.trim() || null,
          isHybrid: validLegs.length > 1,
        },
      })
      .returning();

    let totalAllocated = Decimal.zero();
    let totalFundedReady = Decimal.zero();
    let totalCashPaid = Decimal.zero();
    let hasActiveDebt = false;
    let hasRequestedOnly = false;
    let hasAnyAppliedPurchase = false;

    for (const leg of validLegs) {
      const amount = D(leg.amountToman);
      const fee = D(leg.feeOrInterestToman || "0");
      if (fee.lt(0)) throw new Error("کارمزد یا سود نمی‌تواند منفی باشد.");
      totalAllocated = totalAllocated.add(amount);

      const provider = leg.providerName?.trim() || input.merchantName?.trim() || null;
      const paymentMethod = resolvePaymentMethod(leg.sourceType, leg.paymentMethod, provider);
      const label = leg.label?.trim() || defaultLabelForSource(leg.sourceType, provider);

      let status: FundingSourceStatus = "planned";
      let cashPaid = Decimal.zero();
      let entryId: string | null = null;
      let disbursementEntryId: string | null = null;
      let debtId: string | null = null;
      const snap: Record<string, unknown> = {
        fxRateIrtPerUsd: rate.toString(),
        date: purchaseDate,
        providerName: provider,
        paymentMethod,
        merchantName: input.merchantName?.trim() || null,
      };

      if (leg.sourceType === "bank_cash" || leg.sourceType === "cash") {
        if (!leg.accountId) throw new Error("برای بخش نقدی، حساب بانکی یا صندوق نقد را انتخاب کنید.");
        const posted = await postBudgetExpenseLeg(tx, {
          userId,
          accountId: leg.accountId,
          amountToman: amount,
          rateIrtPerUsd: rate,
          entryDate: purchaseDate,
          description: `خرید نقدی: ${title}${input.merchantName ? ` (${input.merchantName.trim()})` : ""}`,
          budgetId: input.budgetId || null,
          budgetTag: input.budgetTag || null,
          preventOverdraft: input.preventOverdraft,
        });
        entryId = posted.entryId;
        cashPaid = amount;
        status = "applied";
        totalFundedReady = totalFundedReady.add(amount);
        totalCashPaid = totalCashPaid.add(amount);
        hasAnyAppliedPurchase = true;
        snap.accountName = posted.accountName;
      } else if (leg.sourceType === "existing_loan") {
        if (!leg.existingDebtId) throw new Error("وام قبلی مرتبط را انتخاب کنید.");
        const [loanRow] = await tx
          .select({ id: debts.id, title: debts.title, creditor: debts.creditor })
          .from(debts)
          .where(and(eq(debts.id, leg.existingDebtId), eq(debts.userId, userId), isNull(debts.deletedAt)))
          .limit(1);
        if (!loanRow) throw new Error("وام انتخاب‌شده پیدا نشد.");
        debtId = loanRow.id;
        snap.existingLoanTitle = loanRow.title;
        snap.existingLoanCreditor = loanRow.creditor;
        snap.isExistingLoan = true;

        if (!leg.accountId) throw new Error("حساب بانکی که مبلغ وام در آن است را انتخاب کنید.");
        const posted = await postBudgetExpenseLeg(tx, {
          userId,
          accountId: leg.accountId,
          amountToman: amount,
          rateIrtPerUsd: rate,
          entryDate: purchaseDate,
          description: `خرید از محل وام «${loanRow.title}»: ${title}`,
          budgetId: input.budgetId || null,
          budgetTag: input.budgetTag || null,
          preventOverdraft: input.preventOverdraft,
        });
        entryId = posted.entryId;
        cashPaid = amount;
        status = "applied";
        totalFundedReady = totalFundedReady.add(amount);
        totalCashPaid = totalCashPaid.add(amount);
        hasAnyAppliedPurchase = true;
        snap.accountName = posted.accountName;
      } else if (leg.sourceType === "new_loan") {
        const creditor = provider || "بانک / مؤسسه وام‌دهنده";
        const count = Math.max(1, Number(leg.installmentCount || 12));
        const firstDue = leg.firstDueDate?.trim() || addJalaliMonths(purchaseDate, 1);

        debtId = await createDebtRecord(
          {
            userId,
            title: `وام ${title}`,
            creditor,
            principalIrt: amount.toFixed(0),
            interestRate: leg.interestRate || "0",
            startDate: purchaseDate,
            direction: "payable",
            installmentCount: count,
            intervalMonths: Number(leg.intervalMonths || 1),
            firstDueDate: firstDue,
            installmentIrt: leg.installmentIrt || undefined,
          },
          { usdIrtRate: rate.toString(), tx: tx as any },
        );
        snap.installmentCount = count;
        snap.firstDueDate = firstDue;
        snap.interestRate = leg.interestRate || "0";
        snap.feeToman = fee.toFixed(0);
        hasActiveDebt = true;

        if (leg.loanDisbursed) {
          if (!leg.accountId) throw new Error("حساب بانکی دریافت‌کننده مبلغ وام جدید را انتخاب کنید.");
          const disb = await postLoanDisbursement(tx, {
            userId,
            bankAccountId: leg.accountId,
            grossToman: amount,
            feeToman: fee,
            rateIrtPerUsd: rate,
            entryDate: purchaseDate,
            description: `دریافت وام جدید (${creditor}) برای بودجه «${title}»`,
          });
          disbursementEntryId = disb.entryId;
          snap.netDisbursedToman = disb.netToman.toFixed(0);

          if (leg.applyCashNow !== false) {
            const spendAmount = disb.netToman;
            const posted = await postBudgetExpenseLeg(tx, {
              userId,
              accountId: leg.accountId,
              amountToman: spendAmount,
              rateIrtPerUsd: rate,
              entryDate: purchaseDate,
              description: `خرید از محل وام جدید (${creditor}): ${title}`,
              budgetId: input.budgetId || null,
              budgetTag: input.budgetTag || null,
              preventOverdraft: input.preventOverdraft,
            });
            entryId = posted.entryId;
            cashPaid = spendAmount;
            status = "active_debt";
            totalFundedReady = totalFundedReady.add(amount);
            totalCashPaid = totalCashPaid.add(spendAmount);
            hasAnyAppliedPurchase = true;
          } else {
            status = "disbursed";
            totalFundedReady = totalFundedReady.add(amount);
          }
        } else {
          status = "requested";
          hasRequestedOnly = true;
        }
      } else if (leg.sourceType === "asset_sale" || leg.sourceType === "gold_asset_sale") {
        const flowId = leg.liquidityFlowId || null;
        let linkedFlowStatus: string | null = null;
        if (flowId) {
          const [flowRow] = await tx
            .select({
              id: liquidityFundingFlows.id,
              status: liquidityFundingFlows.status,
              destBankAccountId: liquidityFundingFlows.destBankAccountId,
            })
            .from(liquidityFundingFlows)
            .where(and(eq(liquidityFundingFlows.id, flowId), eq(liquidityFundingFlows.userId, userId), isNull(liquidityFundingFlows.deletedAt)))
            .limit(1);
          if (!flowRow) throw new Error("مسیر تأمین نقدینگی انتخاب‌شده پیدا نشد.");
          linkedFlowStatus = flowRow.status;
          snap.linkedFlowStatus = flowRow.status;
          if (!leg.accountId && flowRow.destBankAccountId) {
            leg.accountId = flowRow.destBankAccountId;
          }
        }
        snap.liquidityFlowId = flowId;
        if (leg.applyCashNow && leg.accountId) {
          const posted = await postBudgetExpenseLeg(tx, {
            userId,
            accountId: leg.accountId,
            amountToman: amount,
            rateIrtPerUsd: rate,
            entryDate: purchaseDate,
            description: `خرید از محل فروش دارایی: ${title}`,
            budgetId: input.budgetId || null,
            budgetTag: input.budgetTag || null,
            preventOverdraft: input.preventOverdraft,
          });
          entryId = posted.entryId;
          cashPaid = amount;
          status = "applied";
          totalFundedReady = totalFundedReady.add(amount);
          totalCashPaid = totalCashPaid.add(amount);
          hasAnyAppliedPurchase = true;
          snap.accountName = posted.accountName;
          if (flowId) {
            await tx
              .update(liquidityFundingFlows)
              .set({
                status: "paid",
                expenseEntryId: posted.entryId,
                actualExpenseToman: amount.toFixed(0),
                updatedAt: new Date(),
              })
              .where(and(eq(liquidityFundingFlows.id, flowId), eq(liquidityFundingFlows.userId, userId)));
          }
        } else if (linkedFlowStatus === "transferred" || linkedFlowStatus === "paid") {
          status = "applied";
          totalFundedReady = totalFundedReady.add(amount);
        } else {
          status = "planned";
        }
      } else if (leg.sourceType === "bnpl_installment" || leg.sourceType === "wallet_credit") {
        const downPayment = D(leg.downPaymentToman || "0");
        if (downPayment.lt(0) || downPayment.gte(amount)) {
          throw new Error("پیش‌پرداخت خرید اعتباری باید کمتر از کل مبلغ این بخش باشد.");
        }
        const financed = amount.sub(downPayment);
        const creditor = provider || "سرویس اعتبار خرید";
        const count = Math.max(1, Number(leg.installmentCount || 4));
        const firstDue = leg.firstDueDate?.trim() || addJalaliMonths(purchaseDate, 1);
        const creditMode: BnplCreditMode =
          leg.creditMode ?? (leg.sourceType === "wallet_credit" ? "cash_wallet_loan" : "direct_merchant_credit");

        if (creditMode === "cash_wallet_loan") {
          // Model B: Provider actually disbursed a loan into user's bank/wallet account
          if (!leg.accountId) {
            throw new Error("برای وام نقدی/کیف پول اعتباری، حساب دریافت‌کننده را انتخاب کنید.");
          }
          const disb = await postLoanDisbursement(tx, {
            userId,
            bankAccountId: leg.accountId,
            grossToman: financed,
            feeToman: fee,
            rateIrtPerUsd: rate,
            entryDate: purchaseDate,
            description: `واریز تسهیلات اعتباری (${creditor}) برای «${title}»`,
          });
          disbursementEntryId = disb.entryId;

          const spendNow = downPayment.add(disb.netToman);
          const posted = await postBudgetExpenseLeg(tx, {
            userId,
            accountId: leg.accountId,
            amountToman: spendNow,
            rateIrtPerUsd: rate,
            entryDate: purchaseDate,
            description: `خرید با تسهیلات کیف پول (${creditor}): ${title}`,
            budgetId: input.budgetId || null,
            budgetTag: input.budgetTag || null,
            preventOverdraft: input.preventOverdraft,
          });
          entryId = posted.entryId;
          cashPaid = downPayment; // only down payment came from user's own cash
          totalCashPaid = totalCashPaid.add(downPayment);
          snap.accountName = posted.accountName;
          snap.netDisbursedToman = disb.netToman.toFixed(0);
        } else if (downPayment.gt(0)) {
          // Model A: Direct merchant BNPL credit — NEVER deposits into bank; only down payment leaves bank!
          if (!leg.accountId) throw new Error("برای ثبت پیش‌پرداخت خرید اعتباری، حساب بانکی را انتخاب کنید.");
          const posted = await postBudgetExpenseLeg(tx, {
            userId,
            accountId: leg.accountId,
            amountToman: downPayment,
            rateIrtPerUsd: rate,
            entryDate: purchaseDate,
            description: `پیش‌پرداخت خرید اعتباری (${creditor}): ${title}`,
            budgetId: input.budgetId || null,
            budgetTag: input.budgetTag || null,
            preventOverdraft: input.preventOverdraft,
          });
          entryId = posted.entryId;
          cashPaid = downPayment;
          totalCashPaid = totalCashPaid.add(downPayment);
          snap.downPaymentAccountName = posted.accountName;
        }

        debtId = await createDebtRecord(
          {
            userId,
            title: `اقساط ${title} (${creditor})`,
            creditor,
            principalIrt: financed.toFixed(0),
            interestRate: leg.interestRate || "0",
            startDate: purchaseDate,
            direction: "payable",
            installmentCount: count,
            intervalMonths: Number(leg.intervalMonths || 1),
            firstDueDate: firstDue,
            installmentIrt: leg.installmentIrt || undefined,
          },
          { usdIrtRate: rate.toString(), tx: tx as any },
        );

        status = "active_debt";
        totalFundedReady = totalFundedReady.add(amount);
        hasActiveDebt = true;
        hasAnyAppliedPurchase = true;
        snap.creditMode = creditMode;
        snap.orderId = leg.orderId?.trim() || null;
        snap.approvalStatus = leg.approvalStatus?.trim() || "confirmed";
        snap.merchantSettlementStatus = leg.merchantSettlementStatus?.trim() || null;
        snap.downPaymentToman = downPayment.toFixed(0);
        snap.financedToman = financed.toFixed(0);
        snap.totalRepaymentToman = financed.add(fee).toFixed(0);
        snap.installmentCount = count;
        snap.firstDueDate = firstDue;
        snap.interestRate = leg.interestRate || "0";
      } else if (leg.sourceType === "sayad_cheque") {
        if (!leg.accountId) {
          throw new Error("برای صدور چک صیادی، حساب بانکی متصل به دسته‌چک را انتخاب کنید.");
        }
        const chequeAcc = await assertOwnTomanAccount(tx, userId, leg.accountId, "حساب بانکی دسته‌چک");
        const downPayment = D(leg.downPaymentToman || "0");
        if (downPayment.lt(0) || downPayment.gte(amount)) {
          throw new Error("پیش‌پرداخت نقدی خرید چکی باید کمتر از مبلغ کل این بخش باشد.");
        }
        const chequeTotal = amount.sub(downPayment);
        const creditor = provider || input.merchantName?.trim() || "فروشنده (چک صیادی)";

        if (downPayment.gt(0)) {
          const posted = await postBudgetExpenseLeg(tx, {
            userId,
            accountId: chequeAcc.id,
            amountToman: downPayment,
            rateIrtPerUsd: rate,
            entryDate: purchaseDate,
            description: `پیش‌پرداخت نقدی خرید چکی (${creditor}): ${title}`,
            budgetId: input.budgetId || null,
            budgetTag: input.budgetTag || null,
            preventOverdraft: input.preventOverdraft,
          });
          entryId = posted.entryId;
          cashPaid = downPayment;
          totalCashPaid = totalCashPaid.add(downPayment);
        }

        let chequeDrafts: SayadChequeDraft[] = (leg.cheques ?? []).filter(
          (c) => c.dueDate && D(c.amountToman || "0").gt(0),
        );
        if (chequeDrafts.length === 0) {
          const count = Math.max(1, Number(leg.installmentCount || 1));
          const firstDue = leg.firstDueDate?.trim() || addJalaliMonths(purchaseDate, 1);
          const interval = Number(leg.intervalMonths || 1);
          const basePer = D(Math.floor(Number(chequeTotal.toFixed(0)) / count));
          let rem = chequeTotal.sub(basePer.mul(String(count)));
          chequeDrafts = Array.from({ length: count }, (_, idx) => {
            const extra = rem.gt(0) ? D("1") : Decimal.zero();
            if (rem.gt(0)) rem = rem.sub(D("1"));
            return {
              dueDate: idx === 0 ? firstDue : addJalaliMonths(firstDue, idx * interval),
              amountToman: basePer.add(extra).toFixed(0),
            };
          });
        }

        for (const c of chequeDrafts) {
          const norm = normalizeSayadId(c.sayadId);
          if (norm && norm.length !== 16) {
            throw new Error("شناسه صیادی هر چک باید دقیقاً ۱۶ رقم باشد (یا خالی بگذارید).");
          }
        }

        const sumCheques = chequeDrafts.reduce((s, c) => s.add(D(c.amountToman)), Decimal.zero());

        // 1. Create parent debt + installments using exact cheque due dates (NO bank outflow now!)
        debtId = await createDebtRecord(
          {
            userId,
            title: `چک‌های صیادی ${title} (${creditor})`,
            creditor,
            principalIrt: sumCheques.toFixed(0),
            interestRate: "0",
            startDate: purchaseDate,
            direction: "payable",
            customDueDates: chequeDrafts.map((c) => c.dueDate),
          },
          { usdIrtRate: rate.toString(), tx: tx as any },
        );

        // 2. Link each Sayad cheque to its installment (prevents double-counting in forecast!)
        const createdInstallments = await tx
          .select({ id: installments.id, seq: installments.seq, dueDate: installments.dueDate })
          .from(installments)
          .where(eq(installments.debtId, debtId))
          .orderBy(asc(installments.seq));

        const chequeIds: string[] = [];
        const sayadIds: string[] = [];

        for (let i = 0; i < chequeDrafts.length; i++) {
          const draft = chequeDrafts[i];
          const linkedInst = createdInstallments[i];
          const normSayad = normalizeSayadId(draft.sayadId);
          const stage: SayadChequeStage =
            draft.sayadStage ?? (normSayad ? "registered_in_sayad" : "awaiting_sayad_registration");
          const issueDate = draft.issueDate?.trim() || purchaseDate;

          if (linkedInst) {
            const amt = D(draft.amountToman);
            await tx
              .update(installments)
              .set({
                amountToman: amt.toFixed(0),
                amountBase: amt.div(rate).toString(),
                amountUsdCreated: amt.div(rate).toString(),
              })
              .where(eq(installments.id, linkedInst.id));
          }

          const [ch] = await tx
            .insert(cheques)
            .values({
              userId,
              direction: "issued",
              counterparty: (draft.payeeName?.trim() || creditor).slice(0, 120),
              amountToman: D(draft.amountToman).toFixed(0),
              dueDate: draft.dueDate,
              issueDate,
              accountId: chequeAcc.id,
              sayadId: normSayad,
              serial: draft.serial?.trim().slice(0, 40) || null,
              installmentId: linkedInst?.id ?? null,
              note: draft.purpose?.trim() || `چک خرید بودجه: ${title}`,
              status: "pending",
              sayadStage: stage,
              historyJson: [
                {
                  at: new Date().toISOString(),
                  action: "created",
                  stage,
                  dueDate: draft.dueDate,
                  amountToman: D(draft.amountToman).toFixed(0),
                },
              ],
            })
            .returning({ id: cheques.id });
          chequeIds.push(ch.id);
          if (normSayad) sayadIds.push(normSayad);
        }

        status = "active_debt";
        totalFundedReady = totalFundedReady.add(amount);
        hasActiveDebt = true;
        hasAnyAppliedPurchase = true;
        snap.accountName = chequeAcc.name;
        snap.downPaymentToman = downPayment.toFixed(0);
        snap.chequeCount = chequeIds.length;
        snap.chequeIds = chequeIds;
        snap.sayadIds = sayadIds;
      } else {
        // manual_other
        status = "applied";
        totalFundedReady = totalFundedReady.add(amount);
        hasAnyAppliedPurchase = true;
      }

      await tx.insert(budgetFundingSources).values({
        userId,
        caseId: createdCase.id,
        sourceType: leg.sourceType,
        paymentMethod,
        label: label.slice(0, 120),
        providerName: provider?.slice(0, 100) || null,
        amountToman: amount.toFixed(0),
        cashPaidToman: cashPaid.toFixed(0),
        feeOrInterestToman: fee.toFixed(0),
        status,
        accountId: leg.accountId || null,
        entryId,
        disbursementEntryId,
        debtId,
        liquidityFlowId: leg.liquidityFlowId || null,
        snapshotJson: snap,
      });
    }

    const targetRef = actualPurchase ?? estimated;
    let fundingStatus: FundingStatus = "unspecified";
    if (validLegs.length > 0) {
      if (totalFundedReady.gte(targetRef)) {
        fundingStatus = "fully_funded";
      } else if (totalFundedReady.gt(0)) {
        fundingStatus = "partially_funded";
      } else {
        fundingStatus = "awaiting_funding";
      }
    }

    let purchaseStatus: PurchaseStatus = "not_purchased";
    if (hasActiveDebt) {
      purchaseStatus = "active_debt";
    } else if (hasAnyAppliedPurchase) {
      purchaseStatus = totalCashPaid.gte(targetRef) ? "fully_paid" : "partially_paid";
    } else if (hasRequestedOnly) {
      purchaseStatus = "not_purchased";
    }

    const budgetPlanStatus: BudgetPlanStatus =
      purchaseStatus === "fully_paid"
        ? "completed"
        : validLegs.length > 0
          ? "in_progress"
          : "planned";

    await tx
      .update(budgetPurchaseCases)
      .set({
        budgetPlanStatus,
        fundingStatus,
        purchaseStatus,
        updatedAt: new Date(),
      })
      .where(eq(budgetPurchaseCases.id, createdCase.id));

    const legacyStatus =
      purchaseStatus === "fully_paid"
        ? "paid"
        : purchaseStatus === "active_debt" || fundingStatus === "fully_funded"
          ? "funded"
          : fundingStatus === "awaiting_funding" || fundingStatus === "partially_funded"
            ? "awaiting_funding"
            : "registered";
    try {
      if (input.budgetItemId && input.budgetId) {
        await tx
          .update(budgetItems)
          .set({ itemStatus: legacyStatus, updatedAt: new Date() })
          .where(and(eq(budgetItems.id, input.budgetItemId), eq(budgetItems.budgetId, input.budgetId)));
      } else if (input.budgetId) {
        await tx
          .update(budgets)
          .set({ itemStatus: legacyStatus, updatedAt: new Date() })
          .where(and(eq(budgets.id, input.budgetId), eq(budgets.userId, userId)));
      }
    } catch {
      /* ignore */
    }

    return createdCase.id;
  });

  const all = await listPurchaseCases(userId);
  const found = all.find((c) => c.id === caseId);
  if (!found) throw new Error("پرونده خرید ذخیره نشد.");
  return found;
}

/**
 * Updates a Sayad cheque's manual lifecycle stage or due date while preserving
 * full append-only history in `history_json` (never silently overwrites history).
 */
export async function updateChequeSayadStage(
  userId: string,
  chequeId: string,
  input: {
    sayadStage: SayadChequeStage;
    dueDate?: string | null;
    note?: string | null;
  },
): Promise<void> {
  await ensurePurchaseCaseSchema();
  await db.transaction(async (tx) => {
    const [ch] = await tx
      .select()
      .from(cheques)
      .where(and(eq(cheques.id, chequeId), eq(cheques.userId, userId)))
      .limit(1);
    if (!ch) throw new Error("چک پیدا نشد.");

    const prevHistory = Array.isArray(ch.historyJson) ? (ch.historyJson as Array<Record<string, unknown>>) : [];
    const nextDue = input.dueDate?.trim() || ch.dueDate;
    const nextCoreStatus =
      input.sayadStage === "cancelled" || input.sayadStage === "replaced"
        ? "cancelled"
        : input.sayadStage === "bounced"
          ? "bounced"
          : ch.status;

    const historyEntry = {
      at: new Date().toISOString(),
      action: "stage_updated",
      fromStage: ch.sayadStage,
      toStage: input.sayadStage,
      fromDueDate: ch.dueDate,
      toDueDate: nextDue,
      note: input.note?.trim() || null,
    };

    await tx
      .update(cheques)
      .set({
        sayadStage: input.sayadStage,
        status: nextCoreStatus,
        dueDate: nextDue,
        statusChangedAt: new Date(),
        updatedAt: new Date(),
        historyJson: [...prevHistory, historyEntry],
      })
      .where(eq(cheques.id, ch.id));

    if (ch.installmentId && nextDue !== ch.dueDate) {
      await tx.update(installments).set({ dueDate: nextDue }).where(eq(installments.id, ch.installmentId));
    }
  });
}

/**
 * Replaces an existing pending/bounced Sayad cheque with a new cheque while
 * preserving the original cheque as `cancelled` + `sayadStage = 'replaced'`
 * and linking `replacedByChequeId` + full audit history.
 */
export async function replaceSayadCheque(
  userId: string,
  oldChequeId: string,
  input: {
    dueDate: string;
    amountToman: string;
    sayadId?: string | null;
    serial?: string | null;
    note?: string | null;
  },
): Promise<{ newChequeId: string }> {
  await ensurePurchaseCaseSchema();
  const amt = D(input.amountToman);
  if (!amt.gt(0)) throw new Error("مبلغ چک جایگزین باید بیشتر از صفر باشد.");
  const normSayad = normalizeSayadId(input.sayadId);
  if (normSayad && normSayad.length !== 16) throw new Error("شناسه صیادی باید دقیقاً ۱۶ رقم باشد.");

  const newChequeId = await db.transaction(async (tx) => {
    const [old] = await tx
      .select()
      .from(cheques)
      .where(and(eq(cheques.id, oldChequeId), eq(cheques.userId, userId)))
      .limit(1);
    if (!old) throw new Error("چک قبلی پیدا نشد.");
    if (old.status === "cleared") throw new Error("چک وصول‌شده قابل جایگزینی نیست.");

    const stage: SayadChequeStage = normSayad ? "registered_in_sayad" : "awaiting_sayad_registration";
    const [created] = await tx
      .insert(cheques)
      .values({
        userId,
        direction: old.direction,
        counterparty: old.counterparty,
        amountToman: amt.toFixed(0),
        dueDate: input.dueDate,
        issueDate: todayIso(),
        accountId: old.accountId,
        sayadId: normSayad,
        serial: input.serial?.trim().slice(0, 40) || null,
        installmentId: old.installmentId,
        note: input.note?.trim() || `جایگزین چک قبلی (${old.serial || old.dueDate})`,
        status: "pending",
        sayadStage: stage,
        historyJson: [
          {
            at: new Date().toISOString(),
            action: "created_as_replacement",
            replacedChequeId: old.id,
            dueDate: input.dueDate,
            amountToman: amt.toFixed(0),
          },
        ],
      })
      .returning({ id: cheques.id });

    const prevHistory = Array.isArray(old.historyJson) ? (old.historyJson as Array<Record<string, unknown>>) : [];
    await tx
      .update(cheques)
      .set({
        status: "cancelled",
        sayadStage: "replaced",
        replacedByChequeId: created.id,
        statusChangedAt: new Date(),
        updatedAt: new Date(),
        historyJson: [
          ...prevHistory,
          {
            at: new Date().toISOString(),
            action: "replaced",
            replacedByChequeId: created.id,
            note: input.note?.trim() || null,
          },
        ],
      })
      .where(eq(cheques.id, old.id));

    if (old.installmentId) {
      await tx
        .update(installments)
        .set({ dueDate: input.dueDate, amountToman: amt.toFixed(0) })
        .where(eq(installments.id, old.installmentId));
    }

    return created.id;
  });

  return { newChequeId };
}

/**
 * Marks a previously `requested` new loan source as actually disbursed to a bank account.
 * Posts balanced `debt` entry (Bank +, Loan Liability 2010 -) — NEVER income.
 */
export async function disburseNewLoanSource(
  userId: string,
  sourceId: string,
  input: {
    bankAccountId: string;
    feeToman?: string | null;
    entryDate?: string | null;
    applyToPurchase?: boolean;
  },
): Promise<PurchaseCaseView> {
  await ensurePurchaseCaseSchema();
  const entryDate = input.entryDate?.trim() || todayIso();
  const fx = await getLatestUsdIrtRate().catch(() => ({ rate: "100000" }));
  const rate = D(fx.rate && D(fx.rate).gt(0) ? fx.rate : "100000");

  const caseId = await db.transaction(async (tx) => {
    const [src] = await tx
      .select()
      .from(budgetFundingSources)
      .where(
        and(eq(budgetFundingSources.id, sourceId), eq(budgetFundingSources.userId, userId), isNull(budgetFundingSources.deletedAt)),
      )
      .limit(1);
    if (!src) throw new Error("منبع وام پیدا نشد.");
    if (src.sourceType !== "new_loan") throw new Error("این منبع از نوع وام جدید نیست.");
    if (src.disbursementEntryId) throw new Error("واریز این وام قبلاً ثبت شده است.");

    const [pCase] = await tx
      .select()
      .from(budgetPurchaseCases)
      .where(and(eq(budgetPurchaseCases.id, src.caseId), eq(budgetPurchaseCases.userId, userId)))
      .limit(1);
    if (!pCase) throw new Error("پرونده خرید پیدا نشد.");

    const gross = D(src.amountToman);
    const fee = D(input.feeToman ?? src.feeOrInterestToman ?? "0");
    const disb = await postLoanDisbursement(tx, {
      userId,
      bankAccountId: input.bankAccountId,
      grossToman: gross,
      feeToman: fee,
      rateIrtPerUsd: rate,
      entryDate,
      description: `واریز وام جدید (${src.providerName || "وام"}) برای بودجه «${pCase.title}»`,
    });

    let expenseEntryId: string | null = src.entryId;
    let cashPaid = D(src.cashPaidToman);
    let nextStatus: FundingSourceStatus = "disbursed";

    if (input.applyToPurchase) {
      const posted = await postBudgetExpenseLeg(tx, {
        userId,
        accountId: input.bankAccountId,
        amountToman: disb.netToman,
        rateIrtPerUsd: rate,
        entryDate,
        description: `خرید از محل وام جدید (${src.providerName || "وام"}): ${pCase.title}`,
        budgetId: pCase.budgetId,
        budgetTag: pCase.budgetTag,
      });
      expenseEntryId = posted.entryId;
      cashPaid = disb.netToman;
      nextStatus = "active_debt";
    }

    const prevSnap = (src.snapshotJson ?? {}) as Record<string, unknown>;
    await tx
      .update(budgetFundingSources)
      .set({
        accountId: input.bankAccountId,
        disbursementEntryId: disb.entryId,
        entryId: expenseEntryId,
        cashPaidToman: cashPaid.toFixed(0),
        feeOrInterestToman: fee.toFixed(0),
        status: nextStatus,
        snapshotJson: { ...prevSnap, disbursedDate: entryDate, netDisbursedToman: disb.netToman.toFixed(0) },
        updatedAt: new Date(),
      })
      .where(eq(budgetFundingSources.id, src.id));

    await tx
      .update(budgetPurchaseCases)
      .set({
        fundingStatus: "fully_funded",
        purchaseStatus: input.applyToPurchase ? "active_debt" : pCase.purchaseStatus,
        budgetPlanStatus: "in_progress",
        updatedAt: new Date(),
      })
      .where(eq(budgetPurchaseCases.id, pCase.id));

    return pCase.id;
  });

  const all = await listPurchaseCases(userId);
  const found = all.find((c) => c.id === caseId);
  if (!found) throw new Error("پرونده خرید پیدا نشد.");
  return found;
}

/**
 * Full return / refund of a purchase case (مرجوعی کالا / لغو سفارش):
 * - Reverses every posted purchase expense entry via `reverseEntry` (restores bank balance)
 * - Cancels newly created BNPL / wallet credit / Sayad cheque debts (never touches an unrelated existing loan!)
 * - Cancels pending Sayad cheques issued for this purchase with history entry
 * - Marks purchase_status = 'returned' and budget_plan_status = 'cancelled' with audit trail
 */
export async function returnPurchaseCase(
  userId: string,
  caseId: string,
  reason?: string | null,
): Promise<PurchaseCaseView> {
  await ensurePurchaseCaseSchema();

  await db.transaction(async (tx) => {
    const [pCase] = await tx
      .select()
      .from(budgetPurchaseCases)
      .where(and(eq(budgetPurchaseCases.id, caseId), eq(budgetPurchaseCases.userId, userId), isNull(budgetPurchaseCases.deletedAt)))
      .limit(1);
    if (!pCase) throw new Error("پرونده خرید پیدا نشد.");
    if (pCase.purchaseStatus === "returned") throw new Error("این خرید قبلاً مرجوع شده است.");

    const sources = await tx
      .select()
      .from(budgetFundingSources)
      .where(and(eq(budgetFundingSources.caseId, caseId), eq(budgetFundingSources.userId, userId), isNull(budgetFundingSources.deletedAt)));

    for (const s of sources) {
      if (s.entryId) {
        try {
          await reverseEntry(s.entryId, tx);
        } catch {
          /* already voided */
        }
      }
      const snap = (s.snapshotJson ?? {}) as Record<string, unknown>;
      const isLoanDisbursed = s.sourceType === "new_loan" || (s.sourceType === "wallet_credit" && snap.creditMode === "cash_wallet_loan");
      let canCancelDebt = false;
      if (s.debtId) {
        if (s.sourceType === "bnpl_installment" || s.sourceType === "wallet_credit" || s.sourceType === "sayad_cheque") {
          canCancelDebt = true;
        } else if (s.sourceType === "new_loan") {
          const [paidRow] = await tx
            .select({ c: sql<number>`count(*)::int` })
            .from(installments)
            .where(and(eq(installments.debtId, s.debtId), sql`${installments.status} <> 'pending'`));
          canCancelDebt = (paidRow?.c ?? 0) === 0;
        }
        if (canCancelDebt) {
          if (isLoanDisbursed && s.disbursementEntryId) {
            const [paidRow] = await tx
              .select({ c: sql<number>`count(*)::int` })
              .from(installments)
              .where(and(eq(installments.debtId, s.debtId), sql`${installments.status} <> 'pending'`));
            if ((paidRow?.c ?? 0) === 0) {
              try {
                await reverseEntry(s.disbursementEntryId, tx);
              } catch {
                /* already voided */
              }
            }
          }
          await tx
            .update(debts)
            .set({ status: "cancelled", updatedAt: new Date() })
            .where(and(eq(debts.id, s.debtId), eq(debts.userId, userId)));
        }
      }
      const chequeIds = Array.isArray(snap.chequeIds) ? (snap.chequeIds as string[]) : [];
      if (chequeIds.length > 0) {
        await tx
          .update(cheques)
          .set({
            status: "cancelled",
            sayadStage: "cancelled",
            statusChangedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(inArray(cheques.id, chequeIds), eq(cheques.userId, userId), eq(cheques.status, "pending")));
      }

      await tx
        .update(budgetFundingSources)
        .set({
          status: s.entryId ? "reversed" : "cancelled",
          updatedAt: new Date(),
        })
        .where(eq(budgetFundingSources.id, s.id));
    }

    const prevSnap = (pCase.snapshotJson ?? {}) as Record<string, unknown>;
    await tx
      .update(budgetPurchaseCases)
      .set({
        purchaseStatus: "returned",
        budgetPlanStatus: "cancelled",
        snapshotJson: {
          ...prevSnap,
          returnedAt: new Date().toISOString(),
          returnReason: reason?.trim() || "مرجوعی کالا",
        },
        updatedAt: new Date(),
      })
      .where(eq(budgetPurchaseCases.id, pCase.id));

    try {
      if (pCase.budgetItemId && pCase.budgetId) {
        await tx
          .update(budgetItems)
          .set({ itemStatus: "cancelled", updatedAt: new Date() })
          .where(and(eq(budgetItems.id, pCase.budgetItemId), eq(budgetItems.budgetId, pCase.budgetId)));
      } else if (pCase.budgetId) {
        await tx
          .update(budgets)
          .set({ itemStatus: "cancelled", updatedAt: new Date() })
          .where(and(eq(budgets.id, pCase.budgetId), eq(budgets.userId, userId)));
      }
    } catch {
      /* ignore */
    }
  });

  const all = await listPurchaseCases(userId);
  const found = all.find((c) => c.id === caseId);
  if (!found) throw new Error("پرونده خرید پیدا نشد.");
  return found;
}

/**
 * Lists all purchase cases for a user, enriched with live debt/installment/cheque
 * state directly from the canonical `debts`, `installments`, and `cheques` tables.
 */
export async function listPurchaseCases(userId: string | null | undefined): Promise<PurchaseCaseView[]> {
  if (!userId) return [];
  try {
    await ensurePurchaseCaseSchema().catch(() => {});
    const cases = await db
      .select()
      .from(budgetPurchaseCases)
      .where(and(eq(budgetPurchaseCases.userId, userId), isNull(budgetPurchaseCases.deletedAt)))
      .orderBy(desc(budgetPurchaseCases.createdAt))
      .limit(100);

    if (cases.length === 0) return [];
    const caseIds = cases.map((c) => c.id);

    const sources = await db
      .select({
        source: budgetFundingSources,
        accountName: accounts.name,
      })
      .from(budgetFundingSources)
      .leftJoin(accounts, eq(accounts.id, budgetFundingSources.accountId))
      .where(and(inArray(budgetFundingSources.caseId, caseIds), isNull(budgetFundingSources.deletedAt)))
      .orderBy(asc(budgetFundingSources.createdAt));

    const debtIds = Array.from(new Set(sources.map((s) => s.source.debtId).filter(Boolean))) as string[];
    const instByDebt = new Map<string, Array<typeof installments.$inferSelect>>();
    const debtStatusMap = new Map<string, string>();
    if (debtIds.length > 0) {
      const [debtRows, instRows] = await Promise.all([
        db
          .select({ id: debts.id, status: debts.status })
          .from(debts)
          .where(inArray(debts.id, debtIds)),
        db
          .select()
          .from(installments)
          .where(inArray(installments.debtId, debtIds))
          .orderBy(asc(installments.dueDate), asc(installments.seq)),
      ]);
      for (const d of debtRows) debtStatusMap.set(d.id, d.status);
      for (const inst of instRows) {
        const arr = instByDebt.get(inst.debtId) ?? [];
        arr.push(inst);
        instByDebt.set(inst.debtId, arr);
      }
    }

    const allChequeIds: string[] = [];
    for (const s of sources) {
      const snap = (s.source.snapshotJson ?? {}) as Record<string, unknown>;
      if (Array.isArray(snap.chequeIds)) {
        for (const id of snap.chequeIds) {
          if (typeof id === "string") allChequeIds.push(id);
        }
      }
    }
    const chequeStatusMap = new Map<string, string>();
    if (allChequeIds.length > 0) {
      const chRows = await db
        .select({ id: cheques.id, status: cheques.status })
        .from(cheques)
        .where(and(inArray(cheques.id, allChequeIds), eq(cheques.userId, userId)));
      for (const c of chRows) chequeStatusMap.set(c.id, c.status);
    }

    const sourcesByCase = new Map<string, FundingSourceView[]>();
    for (const row of sources) {
      const s = row.source;
      const snap = (s.snapshotJson ?? {}) as Record<string, unknown>;
      const isCancelledOrReversed = s.status === "reversed" || s.status === "cancelled";

      let liveRemainingDebt = Decimal.zero();
      let liveRemainingInst = 0;
      let liveTotalInst = 0;
      let liveNextDue: string | null = null;
      let liveNextAmt: string | null = null;

      if (s.debtId && !isCancelledOrReversed && debtStatusMap.get(s.debtId) !== "cancelled") {
        const insts = instByDebt.get(s.debtId) ?? [];
        liveTotalInst = insts.length;
        for (const inst of insts) {
          if (inst.status !== INSTALLMENT_PAID) {
            const rem = D(inst.amountToman || "0").sub(D(inst.paidToman || "0"));
            if (rem.gt(0)) {
              liveRemainingDebt = liveRemainingDebt.add(rem);
              liveRemainingInst += 1;
              if (!liveNextDue || inst.dueDate < liveNextDue) {
                liveNextDue = inst.dueDate;
                liveNextAmt = rem.toFixed(0);
              }
            }
          }
        }
      }

      let livePendingCheques = 0;
      if (Array.isArray(snap.chequeIds)) {
        for (const id of snap.chequeIds) {
          if (typeof id === "string" && chequeStatusMap.get(id) === "pending") {
            livePendingCheques += 1;
          }
        }
      }

      const view: FundingSourceView = {
        id: s.id,
        caseId: s.caseId,
        sourceType: s.sourceType as FundingSourceType,
        paymentMethod: (s.paymentMethod || "bank_card_transfer") as PaymentMethodType,
        label: s.label,
        providerName: s.providerName ?? null,
        amountToman: D(s.amountToman).toFixed(0),
        cashPaidToman: D(s.cashPaidToman).toFixed(0),
        feeOrInterestToman: D(s.feeOrInterestToman).toFixed(0),
        status:
          s.debtId &&
          !isCancelledOrReversed &&
          s.sourceType !== "existing_loan" &&
          liveTotalInst > 0 &&
          liveRemainingInst === 0
            ? "settled"
            : (s.status as FundingSourceStatus),
        accountId: s.accountId ?? null,
        accountName: row.accountName ?? null,
        entryId: s.entryId ?? null,
        disbursementEntryId: s.disbursementEntryId ?? null,
        debtId: s.debtId ?? null,
        liquidityFlowId: s.liquidityFlowId ?? null,
        snapshot: snap,
        liveRemainingDebtToman: liveRemainingDebt.toFixed(0),
        liveRemainingInstallments: liveRemainingInst,
        liveTotalInstallments: liveTotalInst,
        liveNextDueDate: liveNextDue,
        liveNextInstallmentToman: liveNextAmt,
        livePendingCheques,
        createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString() : String(s.createdAt),
      };

      const arr = sourcesByCase.get(s.caseId) ?? [];
      arr.push(view);
      sourcesByCase.set(s.caseId, arr);
    }

    return cases.map((c) => {
      const list = sourcesByCase.get(c.id) ?? [];
      let totalAllocated = Decimal.zero();
      let totalCashPaid = Decimal.zero();
      let fromBank = Decimal.zero();
      let fromAssetSale = Decimal.zero();
      let fromLoan = Decimal.zero();
      let fromInstallment = Decimal.zero();
      let fromCheque = Decimal.zero();
      let fromOther = Decimal.zero();
      let remainingDebt = Decimal.zero();
      let remainingInst = 0;
      let pendingCheques = 0;
      let nextDue: string | null = null;
      let nextAmt: string | null = null;

      for (const s of list) {
        if (s.status === "reversed" || s.status === "cancelled") continue;
        const amt = D(s.amountToman);
        totalAllocated = totalAllocated.add(amt);
        totalCashPaid = totalCashPaid.add(D(s.cashPaidToman));
        if (s.sourceType === "bank_cash" || s.sourceType === "cash") fromBank = fromBank.add(amt);
        else if (s.sourceType === "asset_sale" || s.sourceType === "gold_asset_sale") fromAssetSale = fromAssetSale.add(amt);
        else if (s.sourceType === "existing_loan" || s.sourceType === "new_loan") fromLoan = fromLoan.add(amt);
        else if (s.sourceType === "bnpl_installment" || s.sourceType === "wallet_credit") fromInstallment = fromInstallment.add(amt);
        else if (s.sourceType === "sayad_cheque") fromCheque = fromCheque.add(amt);
        else fromOther = fromOther.add(amt);

        if (s.sourceType !== "existing_loan" && D(s.liveRemainingDebtToman).gt(0)) {
          remainingDebt = remainingDebt.add(D(s.liveRemainingDebtToman));
          remainingInst += s.liveRemainingInstallments;
          if (s.liveNextDueDate && (!nextDue || s.liveNextDueDate < nextDue)) {
            nextDue = s.liveNextDueDate;
            nextAmt = s.liveNextInstallmentToman;
          }
        }
        pendingCheques += s.livePendingCheques;
      }

      const estimated = D(c.estimatedToman);
      const actual = c.actualPurchaseToman ? D(c.actualPurchaseToman) : null;
      const variance = actual ? actual.sub(estimated).toFixed(0) : null;

      let purchaseStatus = c.purchaseStatus as PurchaseStatus;
      let budgetPlanStatus = c.budgetPlanStatus as BudgetPlanStatus;
      if (purchaseStatus === "active_debt" && remainingDebt.isZero() && remainingInst === 0) {
        purchaseStatus = "fully_paid";
        budgetPlanStatus = "completed";
      }

      return {
        id: c.id,
        budgetId: c.budgetId ?? null,
        budgetItemId: c.budgetItemId ?? null,
        budgetTag: c.budgetTag ?? null,
        title: c.title,
        merchantName: c.merchantName ?? null,
        estimatedToman: estimated.toFixed(0),
        actualPurchaseToman: actual ? actual.toFixed(0) : null,
        varianceToman: variance,
        purchaseDate: c.purchaseDate ?? null,
        budgetPlanStatus,
        fundingStatus: c.fundingStatus as FundingStatus,
        purchaseStatus,
        notes: c.notes ?? null,
        snapshot: (c.snapshotJson ?? {}) as Record<string, unknown>,
        sources: list,
        totalAllocatedToman: totalAllocated.toFixed(0),
        totalCashPaidToman: totalCashPaid.toFixed(0),
        fromBankToman: fromBank.toFixed(0),
        fromAssetSaleToman: fromAssetSale.toFixed(0),
        fromLoanToman: fromLoan.toFixed(0),
        fromInstallmentToman: fromInstallment.toFixed(0),
        fromChequeToman: fromCheque.toFixed(0),
        fromOtherToman: fromOther.toFixed(0),
        remainingDebtToman: remainingDebt.toFixed(0),
        remainingInstallments: remainingInst,
        nextDueDate: nextDue,
        nextInstallmentToman: nextAmt,
        pendingChequesCount: pendingCheques,
        createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
      };
    });
  } catch {
    return [];
  }
}

/**
 * Computes Real Bank Balance vs. Free Available Balance (after issued pending Sayad cheques)
 * vs. Future Obligations (next 30 days & 90-day unified financial calendar) with ZERO double-counting.
 */
export async function getBudgetObligationsOverview(
  userId: string | null | undefined,
  realBankBalanceToman: string,
  asOfDate?: string,
): Promise<BudgetObligationsOverview> {
  const realBank = D(realBankBalanceToman || "0");
  if (!userId) {
    return {
      realBankBalanceToman: realBank.toFixed(0),
      pendingIssuedChequesToman: "0",
      pendingIssuedChequesCount: 0,
      freeBankBalanceToman: realBank.toFixed(0),
      next30DaysObligationsToman: "0",
      next30DaysCount: 0,
      freeBalanceShortfallToman: "0",
      hasFreeBalanceWarning: false,
      calendarItems: [],
    };
  }

  try {
    await ensurePurchaseCaseSchema().catch(() => {});
    const today = asOfDate || todayIso();
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    const next30Iso = new Date(todayMs + 30 * 86_400_000).toISOString().slice(0, 10);
    const next90Iso = new Date(todayMs + 90 * 86_400_000).toISOString().slice(0, 10);

    const [pendingIssuedCheques, upcomingInstallments] = await Promise.all([
      db
        .select({
          id: cheques.id,
          counterparty: cheques.counterparty,
          amountToman: cheques.amountToman,
          dueDate: cheques.dueDate,
          installmentId: cheques.installmentId,
          sayadId: cheques.sayadId,
          sayadStage: cheques.sayadStage,
          bankName: sql<string | null>`coalesce(${accounts.bankName}, ${accounts.name}, ${cheques.bankName})`,
          note: cheques.note,
        })
        .from(cheques)
        .leftJoin(accounts, eq(accounts.id, cheques.accountId))
        .where(
          and(
            eq(cheques.userId, userId),
            eq(cheques.direction, "issued"),
            eq(cheques.status, "pending"),
          ),
        )
        .orderBy(asc(cheques.dueDate)),
      db
        .select({
          id: installments.id,
          debtId: installments.debtId,
          seq: installments.seq,
          dueDate: installments.dueDate,
          amountToman: installments.amountToman,
          paidToman: installments.paidToman,
          status: installments.status,
          debtTitle: debts.title,
          creditor: debts.creditor,
        })
        .from(installments)
        .innerJoin(debts, eq(debts.id, installments.debtId))
        .where(
          and(
            eq(debts.userId, userId),
            eq(debts.direction, "payable"),
            eq(debts.status, "active"),
            isNull(debts.deletedAt),
            sql`${installments.status} <> ${INSTALLMENT_PAID}`,
          ),
        )
        .orderBy(asc(installments.dueDate), asc(installments.seq)),
    ]);

    let pendingChequesSum = Decimal.zero();
    const chequeByInstallmentId = new Map<string, (typeof pendingIssuedCheques)[number]>();
    for (const ch of pendingIssuedCheques) {
      pendingChequesSum = pendingChequesSum.add(D(ch.amountToman));
      if (ch.installmentId) chequeByInstallmentId.set(ch.installmentId, ch);
    }

    const freeBank = realBank.sub(pendingChequesSum);

    const calendarItems: CalendarObligationItem[] = [];
    let next30Sum = Decimal.zero();
    let next30Count = 0;

    // 1. Add all upcoming payable installments (if backed by a Sayad cheque, surface as `sayad_cheque` once — ZERO double-counting!)
    const seenChequeIds = new Set<string>();
    for (const inst of upcomingInstallments) {
      const rem = D(inst.amountToman || "0").sub(D(inst.paidToman || "0"));
      if (!rem.gt(0)) continue;

      const backedCheque = chequeByInstallmentId.get(inst.id);
      if (backedCheque) {
        seenChequeIds.add(backedCheque.id);
      }

      const isBnpl = BNPL_KEYWORDS.some((k) =>
        `${inst.creditor} ${inst.debtTitle}`.toLowerCase().includes(k),
      );
      const kind: CalendarObligationItem["kind"] = backedCheque
        ? "sayad_cheque"
        : isBnpl
          ? "bnpl_installment"
          : "loan_installment";

      if (inst.dueDate <= next30Iso) {
        next30Sum = next30Sum.add(rem);
        next30Count += 1;
      }

      if (inst.dueDate <= next90Iso) {
        calendarItems.push({
          id: backedCheque ? `ch-${backedCheque.id}` : `inst-${inst.id}`,
          kind,
          title: backedCheque ? backedCheque.note || inst.debtTitle : `${inst.debtTitle} (قسط ${inst.seq})`,
          creditor: backedCheque ? backedCheque.counterparty : inst.creditor,
          bankName: backedCheque?.bankName ?? null,
          amountToman: rem.toFixed(0),
          dueDate: inst.dueDate,
          sayadStage: backedCheque ? ((backedCheque.sayadStage || "registered_local") as SayadChequeStage) : null,
          sayadId: backedCheque?.sayadId ?? null,
          href: backedCheque ? "/cheques" : "/debts",
        });
      }
    }

    // 2. Add standalone pending issued cheques NOT tied to any active installment
    for (const ch of pendingIssuedCheques) {
      if (seenChequeIds.has(ch.id)) continue;
      const amt = D(ch.amountToman);
      if (ch.dueDate <= next30Iso) {
        next30Sum = next30Sum.add(amt);
        next30Count += 1;
      }
      if (ch.dueDate <= next90Iso) {
        calendarItems.push({
          id: `ch-${ch.id}`,
          kind: "sayad_cheque",
          title: ch.note || `چک صیادی در وجه ${ch.counterparty}`,
          creditor: ch.counterparty,
          bankName: ch.bankName ?? null,
          amountToman: amt.toFixed(0),
          dueDate: ch.dueDate,
          sayadStage: (ch.sayadStage || "registered_local") as SayadChequeStage,
          sayadId: ch.sayadId ?? null,
          href: "/cheques",
        });
      }
    }

    calendarItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const shortfall = next30Sum.gt(freeBank)
      ? next30Sum.sub(freeBank.lt(0) ? Decimal.zero() : freeBank)
      : freeBank.lt(0)
        ? freeBank.abs()
        : Decimal.zero();

    return {
      realBankBalanceToman: realBank.toFixed(0),
      pendingIssuedChequesToman: pendingChequesSum.toFixed(0),
      pendingIssuedChequesCount: pendingIssuedCheques.length,
      freeBankBalanceToman: freeBank.toFixed(0),
      next30DaysObligationsToman: next30Sum.toFixed(0),
      next30DaysCount: next30Count,
      freeBalanceShortfallToman: shortfall.toFixed(0),
      hasFreeBalanceWarning: freeBank.lt(0) || next30Sum.gt(freeBank),
      calendarItems: calendarItems.slice(0, 30),
    };
  } catch {
    return {
      realBankBalanceToman: realBank.toFixed(0),
      pendingIssuedChequesToman: "0",
      pendingIssuedChequesCount: 0,
      freeBankBalanceToman: realBank.toFixed(0),
      next30DaysObligationsToman: "0",
      next30DaysCount: 0,
      freeBalanceShortfallToman: "0",
      hasFreeBalanceWarning: false,
      calendarItems: [],
    };
  }
}

/**
 * Lists active payable debts/loans for the user so Scenario 2 ("استفاده از وام قبلاً دریافت‌شده")
 * can link directly to an existing loan without duplicating it.
 */
export async function listExistingLoansForFunding(
  userId: string | null | undefined,
): Promise<ExistingLoanOption[]> {
  if (!userId) return [];
  try {
    const debtRows = await db
      .select()
      .from(debts)
      .where(
        and(
          eq(debts.userId, userId),
          eq(debts.direction, "payable"),
          eq(debts.status, "active"),
          isNull(debts.deletedAt),
        ),
      )
      .orderBy(desc(debts.createdAt))
      .limit(50);

    if (debtRows.length === 0) return [];
    const ids = debtRows.map((d) => d.id);
    const instRows = await db
      .select()
      .from(installments)
      .where(inArray(installments.debtId, ids))
      .orderBy(asc(installments.dueDate));

    const byDebt = new Map<string, Array<typeof installments.$inferSelect>>();
    for (const i of instRows) {
      const arr = byDebt.get(i.debtId) ?? [];
      arr.push(i);
      byDebt.set(i.debtId, arr);
    }

    return debtRows.map((d) => {
      const insts = byDebt.get(d.id) ?? [];
      let rem = Decimal.zero();
      let remCount = 0;
      let nextDue: string | null = null;
      for (const i of insts) {
        if (i.status !== INSTALLMENT_PAID) {
          const r = D(i.amountToman || "0").sub(D(i.paidToman || "0"));
          if (r.gt(0)) {
            rem = rem.add(r);
            remCount += 1;
            if (!nextDue || i.dueDate < nextDue) nextDue = i.dueDate;
          }
        }
      }
      const principal = D(d.principalToman || "0").toFixed(0);
      return {
        id: d.id,
        title: d.title,
        creditor: d.creditor,
        principalToman: principal,
        remainingToman: insts.length > 0 ? rem.toFixed(0) : principal,
        remainingCount: remCount,
        nextDueDate: nextDue,
      };
    });
  } catch {
    return [];
  }
}
