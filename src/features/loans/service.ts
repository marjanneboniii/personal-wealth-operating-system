/**
 * Smart Bank Loan Catalog & User Loan Registration Service.
 *
 * SECURITY & ARCHITECTURE GUARANTEES:
 *  - Public catalog tables (`loan_providers`, `loan_products`, `loan_product_revisions`)
 *    hold ZERO user PII and are strictly separated from tenant-owned `debts`.
 *  - Default queries return ONLY `status = 'active_verified'` products.
 *    Expired, suspended, pending_verification, and unknown products never leak
 *    into active selection or comparison lists.
 *  - Registering a loan delegates to Tavazon's existing `createDebtRecord()` so
 *    installments, cash-flow forecasts, and obligation calendars stay unified.
 *  - Optional disbursement into a user's bank account posts ONE balanced
 *    double-entry journal entry (`type: 'debt'`) via `postEntry()`:
 *      Bank Account (+netDisbursed) + Fee 5040 (+fees) = Loan Liability (-principal)
 *    Never booked as income, never double-counted, and strictly tenant-scoped.
 */
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  assets,
  debts,
  entryFxSnapshots,
  loanProductRevisions,
  loanProducts,
  loanProviders,
} from "@/db/schema";
import { D } from "@/domain/decimal";
import { createDebtRecord, validateDebtInput } from "@/features/planning/createDebt";
import { postEntry } from "@/features/ledger/service";
import { ensureFeeExpenseAccount } from "@/features/accounts/systemAccounts";
import { validateAccountOwnership } from "@/lib/validation";
import { isTomanBankAccount } from "@/features/accounts/classification";
import { getWritableUsdIrtRateForUser, assertRealUsdIrtRate, getLatestUsdIrtRate } from "@/lib/fx";
import { recordAuditEvent } from "@/lib/audit";
import { SEED_LOAN_PROVIDERS } from "./providersCatalog";
import { SEED_LOAN_PRODUCTS } from "./productsCatalog";
import { calculateLoanSchedule } from "./economics";
import type {
  LoanCategoryKey,
  LoanGuaranteeType,
  LoanInterestType,
  LoanProductDTO,
  LoanProductStatus,
  LoanProviderDTO,
  LoanProviderType,
} from "./types";

let catalogReady: Promise<void> | null = null;

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Ensures the catalog tables and additive columns on `debts` exist and seeds
 * the verified catalog idempotently (safe even if `db:migrate` hasn't run yet).
 */
export async function ensureLoanCatalogSchema(): Promise<void> {
  if (!catalogReady) {
    catalogReady = (async () => {
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS loan_providers (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz,
            deleted_at timestamptz,
            code text NOT NULL UNIQUE,
            name_fa text NOT NULL,
            short_name_fa text NOT NULL,
            provider_type text NOT NULL CHECK (provider_type IN ('bank', 'credit_institution', 'neobank_credit', 'non_bank_other')),
            logo_path text NOT NULL,
            brand_color text NOT NULL,
            accent_bg text NOT NULL,
            official_website text,
            is_active boolean NOT NULL DEFAULT true,
            sort_order integer NOT NULL DEFAULT 0
          )
        `),
      );
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS loan_products (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz,
            deleted_at timestamptz,
            code text NOT NULL UNIQUE,
            provider_id uuid NOT NULL REFERENCES loan_providers(id) ON DELETE CASCADE,
            name_fa text NOT NULL,
            short_description text NOT NULL,
            categories_json jsonb NOT NULL DEFAULT '[]'::jsonb,
            status text NOT NULL DEFAULT 'pending_verification'
              CHECK (status IN ('active_verified', 'pending_verification', 'suspended', 'expired', 'unknown')),
            is_temporary_or_limited boolean NOT NULL DEFAULT false,
            capacity_note text,
            offered_from date,
            expires_at date,
            last_verified_at date,
            official_source_url text,
            source_note text,
            min_amount_toman numeric(38,18),
            max_amount_toman numeric(38,18),
            annual_interest_rate_pct numeric(8,4),
            interest_type text NOT NULL DEFAULT 'unknown'
              CHECK (interest_type IN ('fixed', 'qarz_fee', 'tiered', 'variable', 'unknown')),
            min_term_months integer,
            max_term_months integer,
            default_term_months integer,
            sample_amount_toman numeric(38,18),
            sample_installment_toman numeric(38,18),
            sample_total_interest_toman numeric(38,18),
            sample_total_repayment_toman numeric(38,18),
            upfront_fee_toman numeric(38,18),
            upfront_fee_pct numeric(8,4),
            mandatory_insurance_toman numeric(38,18),
            other_mandatory_costs_toman numeric(38,18),
            other_costs_note text,
            early_settlement_allowed boolean,
            late_penalty_pct numeric(8,4),
            guarantee_types_json jsonb NOT NULL DEFAULT '[]'::jsonb,
            guarantor_count integer,
            requires_credit_check boolean,
            requires_cheque boolean,
            requires_property_deed boolean,
            requires_deposit boolean,
            requires_deposit_block boolean,
            required_deposit_pct numeric(8,4),
            min_deposit_toman numeric(38,18),
            deposit_sleep_months integer,
            deposit_block_months integer,
            deposit_interest_rate_pct numeric(8,4),
            employment_conditions text,
            customer_conditions text,
            restrictions text
          )
        `),
      );
      await db.execute(
        sql.raw(`
          CREATE TABLE IF NOT EXISTS loan_product_revisions (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            created_at timestamptz NOT NULL DEFAULT now(),
            product_id uuid NOT NULL REFERENCES loan_products(id) ON DELETE CASCADE,
            change_summary text NOT NULL,
            previous_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
            new_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
            verified_source_url text
          )
        `),
      );
      await db
        .execute(sql.raw(`ALTER TABLE debts ADD COLUMN IF NOT EXISTS loan_product_id uuid REFERENCES loan_products(id) ON DELETE SET NULL`))
        .catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE debts ADD COLUMN IF NOT EXISTS provider_code text`)).catch(() => {});
      await db.execute(sql.raw(`ALTER TABLE debts ADD COLUMN IF NOT EXISTS loan_metadata_json jsonb`)).catch(() => {});

      await seedLoanCatalogIfNeeded();
    })().catch((err) => {
      catalogReady = null;
      throw err;
    });
  }
  return catalogReady;
}

async function seedLoanCatalogIfNeeded(): Promise<void> {
  const providerIdByCode = new Map<string, string>();
  for (const p of SEED_LOAN_PROVIDERS) {
    const [existing] = await db
      .select({ id: loanProviders.id, logoPath: loanProviders.logoPath, brandColor: loanProviders.brandColor })
      .from(loanProviders)
      .where(eq(loanProviders.code, p.code))
      .limit(1);
    if (existing) {
      if (existing.logoPath !== p.logoPath || existing.brandColor !== p.brandColor) {
        await db
          .update(loanProviders)
          .set({ logoPath: p.logoPath, brandColor: p.brandColor, accentBg: p.accentBg, updatedAt: new Date() })
          .where(eq(loanProviders.id, existing.id));
      }
      providerIdByCode.set(p.code, existing.id);
      continue;
    }
    const [inserted] = await db
      .insert(loanProviders)
      .values({
        code: p.code,
        nameFa: p.nameFa,
        shortNameFa: p.shortNameFa,
        providerType: p.providerType,
        logoPath: p.logoPath,
        brandColor: p.brandColor,
        accentBg: p.accentBg,
        officialWebsite: p.officialWebsite,
        isActive: true,
        sortOrder: p.sortOrder,
      })
      .onConflictDoNothing()
      .returning({ id: loanProviders.id });
    if (inserted) {
      providerIdByCode.set(p.code, inserted.id);
    } else {
      const [row] = await db
        .select({ id: loanProviders.id })
        .from(loanProviders)
        .where(eq(loanProviders.code, p.code))
        .limit(1);
      if (row) providerIdByCode.set(p.code, row.id);
    }
  }

  for (const prod of SEED_LOAN_PRODUCTS) {
    const providerId = providerIdByCode.get(prod.providerCode);
    if (!providerId) continue;

    const [existing] = await db
      .select({ id: loanProducts.id })
      .from(loanProducts)
      .where(eq(loanProducts.code, prod.code))
      .limit(1);
    if (existing) continue;

    const sampleAmount = prod.maxAmountToman;
    const sampleTerm = prod.defaultTermMonths ?? prod.maxTermMonths;
    const sampleSched =
      sampleAmount != null && sampleTerm != null && prod.annualInterestRatePct != null
        ? calculateLoanSchedule({
            principalToman: sampleAmount,
            annualRatePct: prod.annualInterestRatePct,
            termMonths: sampleTerm,
            interestType: prod.interestType,
          })
        : null;

    await db
      .insert(loanProducts)
      .values({
        code: prod.code,
        providerId,
        nameFa: prod.nameFa,
        shortDescription: prod.shortDescription,
        categoriesJson: prod.categories,
        status: prod.status,
        isTemporaryOrLimited: Boolean(prod.isTemporaryOrLimited),
        capacityNote: prod.capacityNote ?? null,
        offeredFrom: prod.offeredFrom ?? null,
        expiresAt: prod.expiresAt ?? null,
        lastVerifiedAt: prod.lastVerifiedAt,
        officialSourceUrl: prod.officialSourceUrl,
        sourceNote: prod.sourceNote ?? null,
        minAmountToman: prod.minAmountToman != null ? String(prod.minAmountToman) : null,
        maxAmountToman: prod.maxAmountToman != null ? String(prod.maxAmountToman) : null,
        annualInterestRatePct: prod.annualInterestRatePct != null ? String(prod.annualInterestRatePct) : null,
        interestType: prod.interestType,
        minTermMonths: prod.minTermMonths,
        maxTermMonths: prod.maxTermMonths,
        defaultTermMonths: prod.defaultTermMonths,
        sampleAmountToman: sampleAmount != null ? String(sampleAmount) : null,
        sampleInstallmentToman: sampleSched ? String(sampleSched.monthlyInstallmentToman) : null,
        sampleTotalInterestToman: sampleSched ? String(sampleSched.totalInterestToman) : null,
        sampleTotalRepaymentToman: sampleSched ? String(sampleSched.totalRepaymentToman) : null,
        upfrontFeeToman: prod.upfrontFeeToman != null ? String(prod.upfrontFeeToman) : null,
        upfrontFeePct: prod.upfrontFeePct != null ? String(prod.upfrontFeePct) : null,
        mandatoryInsuranceToman: prod.mandatoryInsuranceToman != null ? String(prod.mandatoryInsuranceToman) : null,
        otherMandatoryCostsToman: prod.otherMandatoryCostsToman != null ? String(prod.otherMandatoryCostsToman) : null,
        otherCostsNote: prod.otherCostsNote ?? null,
        earlySettlementAllowed: prod.earlySettlementAllowed,
        latePenaltyPct: prod.latePenaltyPct != null ? String(prod.latePenaltyPct) : null,
        guaranteeTypesJson: prod.guaranteeTypes,
        guarantorCount: prod.guarantorCount,
        requiresCreditCheck: prod.requiresCreditCheck,
        requiresCheque: prod.requiresCheque,
        requiresPropertyDeed: prod.requiresPropertyDeed,
        requiresDeposit: prod.requiresDeposit,
        requiresDepositBlock: prod.requiresDepositBlock,
        requiredDepositPct: prod.requiredDepositPct != null ? String(prod.requiredDepositPct) : null,
        minDepositToman: prod.minDepositToman != null ? String(prod.minDepositToman) : null,
        depositSleepMonths: prod.depositSleepMonths ?? null,
        depositBlockMonths: prod.depositBlockMonths ?? null,
        depositInterestRatePct: prod.depositInterestRatePct != null ? String(prod.depositInterestRatePct) : null,
        employmentConditions: prod.employmentConditions ?? null,
        customerConditions: prod.customerConditions ?? null,
        restrictions: prod.restrictions ?? null,
      })
      .onConflictDoNothing();
  }
}

function mapProductRow(r: {
  product: typeof loanProducts.$inferSelect;
  provider: typeof loanProviders.$inferSelect;
}): LoanProductDTO {
  const p = r.product;
  const prov = r.provider;
  return {
    id: p.id,
    code: p.code,
    providerId: prov.id,
    providerCode: prov.code,
    providerNameFa: prov.nameFa,
    providerShortNameFa: prov.shortNameFa,
    providerType: prov.providerType as LoanProviderType,
    providerLogoPath: prov.logoPath,
    providerBrandColor: prov.brandColor,
    providerAccentBg: prov.accentBg,
    nameFa: p.nameFa,
    shortDescription: p.shortDescription,
    categories: Array.isArray(p.categoriesJson) ? (p.categoriesJson as LoanCategoryKey[]) : [],
    status: p.status as LoanProductStatus,
    isTemporaryOrLimited: Boolean(p.isTemporaryOrLimited),
    capacityNote: p.capacityNote ?? null,
    offeredFrom: p.offeredFrom ?? null,
    expiresAt: p.expiresAt ?? null,
    lastVerifiedAt: p.lastVerifiedAt ?? null,
    officialSourceUrl: p.officialSourceUrl ?? null,
    sourceNote: p.sourceNote ?? null,
    minAmountToman: numOrNull(p.minAmountToman),
    maxAmountToman: numOrNull(p.maxAmountToman),
    annualInterestRatePct: numOrNull(p.annualInterestRatePct),
    interestType: p.interestType as LoanInterestType,
    minTermMonths: p.minTermMonths ?? null,
    maxTermMonths: p.maxTermMonths ?? null,
    defaultTermMonths: p.defaultTermMonths ?? null,
    sampleAmountToman: numOrNull(p.sampleAmountToman),
    sampleInstallmentToman: numOrNull(p.sampleInstallmentToman),
    sampleTotalInterestToman: numOrNull(p.sampleTotalInterestToman),
    sampleTotalRepaymentToman: numOrNull(p.sampleTotalRepaymentToman),
    upfrontFeeToman: numOrNull(p.upfrontFeeToman),
    upfrontFeePct: numOrNull(p.upfrontFeePct),
    mandatoryInsuranceToman: numOrNull(p.mandatoryInsuranceToman),
    otherMandatoryCostsToman: numOrNull(p.otherMandatoryCostsToman),
    otherCostsNote: p.otherCostsNote ?? null,
    earlySettlementAllowed: p.earlySettlementAllowed ?? null,
    latePenaltyPct: numOrNull(p.latePenaltyPct),
    guaranteeTypes: Array.isArray(p.guaranteeTypesJson) ? (p.guaranteeTypesJson as LoanGuaranteeType[]) : [],
    guarantorCount: p.guarantorCount ?? null,
    requiresCreditCheck: p.requiresCreditCheck ?? null,
    requiresCheque: p.requiresCheque ?? null,
    requiresPropertyDeed: p.requiresPropertyDeed ?? null,
    requiresDeposit: p.requiresDeposit ?? null,
    requiresDepositBlock: p.requiresDepositBlock ?? null,
    requiredDepositPct: numOrNull(p.requiredDepositPct),
    minDepositToman: numOrNull(p.minDepositToman),
    depositSleepMonths: p.depositSleepMonths ?? null,
    depositBlockMonths: p.depositBlockMonths ?? null,
    depositInterestRatePct: numOrNull(p.depositInterestRatePct),
    employmentConditions: p.employmentConditions ?? null,
    customerConditions: p.customerConditions ?? null,
    restrictions: p.restrictions ?? null,
  };
}

export async function listLoanProviders(): Promise<LoanProviderDTO[]> {
  await ensureLoanCatalogSchema();
  const [providers, products] = await Promise.all([
    db
      .select()
      .from(loanProviders)
      .where(and(isNull(loanProviders.deletedAt), eq(loanProviders.isActive, true)))
      .orderBy(asc(loanProviders.sortOrder), asc(loanProviders.nameFa)),
    db
      .select({
        providerId: loanProducts.providerId,
        status: loanProducts.status,
      })
      .from(loanProducts)
      .where(isNull(loanProducts.deletedAt)),
  ]);

  const activeCounts = new Map<string, number>();
  const totalCounts = new Map<string, number>();
  for (const prod of products) {
    totalCounts.set(prod.providerId, (totalCounts.get(prod.providerId) ?? 0) + 1);
    if (prod.status === "active_verified") {
      activeCounts.set(prod.providerId, (activeCounts.get(prod.providerId) ?? 0) + 1);
    }
  }

  return providers.map((p) => ({
    id: p.id,
    code: p.code,
    nameFa: p.nameFa,
    shortNameFa: p.shortNameFa,
    providerType: p.providerType as LoanProviderType,
    logoPath: p.logoPath,
    brandColor: p.brandColor,
    accentBg: p.accentBg,
    officialWebsite: p.officialWebsite ?? null,
    isActive: p.isActive,
    sortOrder: p.sortOrder,
    activeProductCount: activeCounts.get(p.id) ?? 0,
    totalProductCount: totalCounts.get(p.id) ?? 0,
  }));
}

export type ListLoanProductsFilter = {
  /** Defaults to true: ONLY `active_verified` products are returned! */
  onlyActiveVerified?: boolean;
  providerCode?: string;
  providerType?: LoanProviderType;
  category?: LoanCategoryKey;
  search?: string;
  minAmountToman?: number;
  maxRatePct?: number;
  maxTermMonths?: number;
  guarantee?: LoanGuaranteeType;
};

/**
 * Lists loan products from the catalog.
 * STRICT DEFAULT: `onlyActiveVerified` defaults to `true`, so expired,
 * suspended, pending_verification, and unknown schemes NEVER appear in the
 * active selection or comparison catalog.
 */
export async function listLoanProducts(filter: ListLoanProductsFilter = {}): Promise<LoanProductDTO[]> {
  await ensureLoanCatalogSchema();
  const onlyActive = filter.onlyActiveVerified !== false;

  const conditions = [isNull(loanProducts.deletedAt), isNull(loanProviders.deletedAt)];
  if (onlyActive) {
    conditions.push(eq(loanProducts.status, "active_verified"));
  }
  if (filter.providerCode) {
    conditions.push(eq(loanProviders.code, filter.providerCode));
  }
  if (filter.providerType) {
    conditions.push(eq(loanProviders.providerType, filter.providerType));
  }

  const rows = await db
    .select({ product: loanProducts, provider: loanProviders })
    .from(loanProducts)
    .innerJoin(loanProviders, eq(loanProviders.id, loanProducts.providerId))
    .where(and(...conditions))
    .orderBy(asc(loanProviders.sortOrder), asc(loanProducts.annualInterestRatePct), desc(loanProducts.maxAmountToman));

  let mapped = rows.map(mapProductRow);

  if (filter.category) {
    mapped = mapped.filter((p) => p.categories.includes(filter.category!));
  }
  if (filter.guarantee) {
    mapped = mapped.filter((p) => p.guaranteeTypes.includes(filter.guarantee!));
  }
  if (filter.minAmountToman != null && filter.minAmountToman > 0) {
    mapped = mapped.filter((p) => p.maxAmountToman != null && p.maxAmountToman >= filter.minAmountToman!);
  }
  if (filter.maxRatePct != null && filter.maxRatePct >= 0) {
    mapped = mapped.filter((p) => p.annualInterestRatePct != null && p.annualInterestRatePct <= filter.maxRatePct!);
  }
  if (filter.maxTermMonths != null && filter.maxTermMonths > 0) {
    mapped = mapped.filter((p) => p.maxTermMonths != null && p.maxTermMonths >= filter.maxTermMonths!);
  }
  if (filter.search?.trim()) {
    const q = filter.search.trim().toLowerCase();
    mapped = mapped.filter(
      (p) =>
        p.nameFa.toLowerCase().includes(q) ||
        p.providerNameFa.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q),
    );
  }

  return mapped;
}

export async function getLoanProductByCode(code: string): Promise<LoanProductDTO | null> {
  await ensureLoanCatalogSchema();
  const [row] = await db
    .select({ product: loanProducts, provider: loanProviders })
    .from(loanProducts)
    .innerJoin(loanProviders, eq(loanProviders.id, loanProducts.providerId))
    .where(and(eq(loanProducts.code, code), isNull(loanProducts.deletedAt)))
    .limit(1);
  return row ? mapProductRow(row) : null;
}

export async function listLoanProductRevisions(productId: string) {
  await ensureLoanCatalogSchema();
  return db
    .select()
    .from(loanProductRevisions)
    .where(eq(loanProductRevisions.productId, productId))
    .orderBy(desc(loanProductRevisions.createdAt))
    .limit(20);
}

/**
 * Updates a catalog loan product (rate, ceiling, status, guarantee, etc.) and
 * appends an immutable revision row to `loan_product_revisions` so historical
 * changes are preserved for audit & trend analysis.
 */
export async function updateLoanProductWithRevision(input: {
  productId: string;
  changeSummary: string;
  verifiedSourceUrl?: string | null;
  patch: Partial<{
    status: LoanProductStatus;
    maxAmountToman: number | null;
    annualInterestRatePct: number | null;
    maxTermMonths: number | null;
    lastVerifiedAt: string;
    restrictions: string | null;
  }>;
}): Promise<LoanProductDTO> {
  await ensureLoanCatalogSchema();
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(loanProducts)
      .where(and(eq(loanProducts.id, input.productId), isNull(loanProducts.deletedAt)))
      .limit(1);
    if (!existing) throw new Error("طرح تسهیلاتی پیدا نشد.");

    const updateValues: Record<string, unknown> = { updatedAt: new Date() };
    if (input.patch.status !== undefined) updateValues.status = input.patch.status;
    if (input.patch.maxAmountToman !== undefined) {
      updateValues.maxAmountToman = input.patch.maxAmountToman != null ? String(input.patch.maxAmountToman) : null;
    }
    if (input.patch.annualInterestRatePct !== undefined) {
      updateValues.annualInterestRatePct =
        input.patch.annualInterestRatePct != null ? String(input.patch.annualInterestRatePct) : null;
    }
    if (input.patch.maxTermMonths !== undefined) updateValues.maxTermMonths = input.patch.maxTermMonths;
    if (input.patch.lastVerifiedAt !== undefined) updateValues.lastVerifiedAt = input.patch.lastVerifiedAt;
    if (input.patch.restrictions !== undefined) updateValues.restrictions = input.patch.restrictions;

    const [updated] = await tx
      .update(loanProducts)
      .set(updateValues)
      .where(eq(loanProducts.id, existing.id))
      .returning();

    await tx.insert(loanProductRevisions).values({
      productId: existing.id,
      changeSummary: input.changeSummary,
      previousSnapshotJson: {
        status: existing.status,
        maxAmountToman: existing.maxAmountToman,
        annualInterestRatePct: existing.annualInterestRatePct,
        maxTermMonths: existing.maxTermMonths,
        lastVerifiedAt: existing.lastVerifiedAt,
      },
      newSnapshotJson: {
        status: updated.status,
        maxAmountToman: updated.maxAmountToman,
        annualInterestRatePct: updated.annualInterestRatePct,
        maxTermMonths: updated.maxTermMonths,
        lastVerifiedAt: updated.lastVerifiedAt,
      },
      verifiedSourceUrl: input.verifiedSourceUrl ?? updated.officialSourceUrl ?? null,
    });

    const [prov] = await tx.select().from(loanProviders).where(eq(loanProviders.id, updated.providerId)).limit(1);
    if (!prov) throw new Error("ارائه‌دهنده وام پیدا نشد.");
    return mapProductRow({ product: updated, provider: prov });
  });
}

export type RegisterUserLoanInput = {
  userId: string;
  loanProductId?: string | null;
  providerCode?: string | null;
  title: string;
  creditor: string;
  principalToman: string;
  interestRatePct: string;
  startDate: string;
  firstDueDate: string;
  installmentCount: number;
  installmentToman: string;
  upfrontFeesToman?: string;
  guaranteeNote?: string;
  /** Optional: record actual loan disbursement into this Toman bank account (cash ↑, liability ↑ — never income!) */
  recordDisbursement?: boolean;
  disbursementBankAccountId?: string | null;
};

/**
 * Registers a user's real loan contract into Tavazon's `debts` + `installments`
 * system (reusing `createDebtRecord`) and optionally records the real bank
 * disbursement as a balanced double-entry liability entry (NEVER as income).
 */
export async function registerUserLoanFromCatalog(
  input: RegisterUserLoanInput,
): Promise<{ debtId: string; disbursementEntryId: string | null; liabilityAccountId: string | null }> {
  await ensureLoanCatalogSchema();

  const debtPayload = {
    userId: input.userId,
    title: input.title.trim(),
    creditor: input.creditor.trim(),
    principalIrt: D(input.principalToman).toFixed(0),
    interestRate: D(input.interestRatePct || "0").toString(),
    startDate: input.startDate,
    direction: "payable" as const,
    installmentCount: input.installmentCount,
    intervalMonths: 1,
    firstDueDate: input.firstDueDate,
    installmentIrt: D(input.installmentToman).toFixed(0),
  };

  const invalid = validateDebtInput(debtPayload);
  if (invalid) throw new Error(invalid);

  const principalToman = D(input.principalToman);
  const upfrontFeesToman = D(input.upfrontFeesToman || "0");
  if (upfrontFeesToman.isNegative()) throw new Error("کارمزد و هزینه‌ها نمی‌تواند منفی باشد.");
  if (upfrontFeesToman.gte(principalToman)) throw new Error("کارمزد اولیه باید کمتر از مبلغ وام باشد.");

  if (input.recordDisbursement) {
    if (!input.disbursementBankAccountId) {
      throw new Error("برای ثبت واریز وجه وام، حساب بانکی مقصد را انتخاب کنید.");
    }
    await validateAccountOwnership(input.disbursementBankAccountId, input.userId);
    const [bankRow] = await db
      .select({ symbol: assets.symbol, walletKind: sql<string | null>`(select kind from wallets w where w.id = ${accounts.walletId} limit 1)` })
      .from(accounts)
      .leftJoin(assets, eq(assets.id, accounts.assetId))
      .where(eq(accounts.id, input.disbursementBankAccountId))
      .limit(1);
    if (!bankRow || !isTomanBankAccount(bankRow)) {
      throw new Error("واریز وجه وام فقط به حساب بانکی تومانی مجاز است.");
    }
  }

  const fx = await getWritableUsdIrtRateForUser(input.userId).catch(async () =>
    assertRealUsdIrtRate(await getLatestUsdIrtRate()),
  );
  const rate = D(fx.rate);
  if (!rate.gt(0)) throw new Error("نرخ تبدیل دلار به تومان معتبر نیست.");

  return db.transaction(async (tx) => {
    const debtId = await createDebtRecord(debtPayload, {
      usdIrtRate: rate.toString(),
      tx: tx as unknown as typeof db,
    });

    let disbursementEntryId: string | null = null;
    let liabilityAccountId: string | null = null;

    if (input.recordDisbursement && input.disbursementBankAccountId) {
      const [bankAcct] = await tx
        .select({ id: accounts.id, assetId: accounts.assetId })
        .from(accounts)
        .where(and(eq(accounts.id, input.disbursementBankAccountId), eq(accounts.userId, input.userId), isNull(accounts.deletedAt)))
        .limit(1);
      if (!bankAcct?.assetId) throw new Error("حساب بانکی انتخاب‌شده معتبر نیست.");

      const liabCode = `L-LOAN-${debtId.slice(0, 8).toUpperCase()}`;
      const [liabAcct] = await tx
        .insert(accounts)
        .values({
          userId: input.userId,
          code: liabCode,
          name: `بدهی وام — ${input.title.trim().slice(0, 60)}`,
          type: "liability",
          assetId: bankAcct.assetId,
          isActive: true,
        })
        .returning({ id: accounts.id });
      liabilityAccountId = liabAcct.id;

      const netDisbursedToman = principalToman.sub(upfrontFeesToman);
      const principalUsd = principalToman.div(rate);
      const netDisbursedUsd = netDisbursedToman.div(rate);
      const feeUsd = principalUsd.sub(netDisbursedUsd);

      const entryPostings = [
        {
          accountId: bankAcct.id,
          assetId: bankAcct.assetId,
          quantity: netDisbursedToman.toFixed(0),
          baseValue: netDisbursedUsd.toString(),
          memo: "واریز اصل تسهیلات بانکی (غیر درآمدی)",
        },
        {
          accountId: liabilityAccountId,
          assetId: bankAcct.assetId,
          quantity: principalToman.neg().toFixed(0),
          baseValue: principalUsd.neg().toString(),
          memo: "ایجاد تعهد اصل وام بانکی",
        },
      ];

      if (upfrontFeesToman.gt(0)) {
        const feeAcct = await ensureFeeExpenseAccount(input.userId, tx);
        if (!feeAcct) throw new Error("حساب سیستمی کارمزد (۵۰۴۰) در دسترس نیست.");
        entryPostings.push({
          accountId: feeAcct.id,
          assetId: bankAcct.assetId,
          quantity: upfrontFeesToman.toFixed(0),
          baseValue: feeUsd.toString(),
          memo: "کارمزد و هزینه‌های دریافت وام",
        });
      }

      const entry = await postEntry(
        {
          entryDate: input.startDate,
          type: "debt",
          description: `دریافت وام بانکی — ${input.title.trim()} (${input.creditor.trim()})`,
          source: "manual",
          userId: input.userId,
          postings: entryPostings,
        },
        tx,
      );
      disbursementEntryId = entry.id;

      await tx.insert(entryFxSnapshots).values({
        entryId: entry.id,
        irtAmount: principalToman.toFixed(0),
        usdAmount: principalUsd.toString(),
        fxRate: rate.toString(),
        rateSource: fx.source,
        rateDate: fx.effectiveDate,
      });
    }

    await tx
      .update(debts)
      .set({
        accountId: liabilityAccountId,
        loanProductId: input.loanProductId ?? null,
        providerCode: input.providerCode ?? null,
        loanMetadataJson: {
          upfrontFeesToman: upfrontFeesToman.toFixed(0),
          guaranteeNote: input.guaranteeNote?.trim() || null,
          disbursementBankAccountId: input.recordDisbursement ? input.disbursementBankAccountId : null,
          disbursementEntryId,
          recordedVia: "loan_catalog",
        },
      } as never)
      .where(and(eq(debts.id, debtId), eq(debts.userId, input.userId)));

    await recordAuditEvent(
      {
        action: "REGISTER_BANK_LOAN",
        entityType: "debt",
        entityId: debtId,
        userId: input.userId,
        result: "SUCCESS",
        payload: {
          loanProductId: input.loanProductId ?? null,
          providerCode: input.providerCode ?? null,
          principalToman: principalToman.toFixed(0),
          interestRatePct: input.interestRatePct,
          installmentCount: input.installmentCount,
          recordedDisbursement: Boolean(disbursementEntryId),
        },
      },
      tx,
    );

    return { debtId, disbursementEntryId, liabilityAccountId };
  });
}
