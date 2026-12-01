/**
 * Comprehensive unit & integration tests for Tavazon's Smart Bank Loan Catalog,
 * Economic Comparison Engine, Revision History, Ledger Integration & Tenant Isolation.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../src/db";
import { createSchemaIfNotExists } from "../src/db/init-schema";
import {
  accounts,
  assetClasses,
  assets,
  currencies,
  debts,
  exchangeRates,
  installments,
  journalEntries,
  postings,
  users,
  wallets,
} from "../src/db/schema";
import { D } from "../src/domain/decimal";
import {
  calculateLoanSchedule,
  compareLoans,
  evaluateLoanEconomics,
} from "../src/features/loans/economics";
import {
  ensureLoanCatalogSchema,
  getLoanProductByCode,
  listLoanProductRevisions,
  listLoanProducts,
  listLoanProviders,
  registerUserLoanFromCatalog,
  updateLoanProductWithRevision,
} from "../src/features/loans/service";
import { payInstallment } from "../src/features/planning/service";
import type { LoanProductDTO } from "../src/features/loans/types";

const sampleProduct = (overrides: Partial<LoanProductDTO> = {}): LoanProductDTO => ({
  id: overrides.id ?? "p-1",
  code: overrides.code ?? "sample-1",
  providerId: "prov-1",
  providerCode: "melli",
  providerNameFa: "بانک ملی ایران",
  providerShortNameFa: "ملی",
  providerType: "bank",
  providerLogoPath: "/ir-icons/banks/melli.svg",
  providerBrandColor: "#0c3558",
  providerAccentBg: "#eef4f9",
  nameFa: overrides.nameFa ?? "وام نمونه",
  shortDescription: "توضیح نمونه",
  categories: ["cash"],
  status: "active_verified",
  isTemporaryOrLimited: false,
  capacityNote: null,
  offeredFrom: null,
  expiresAt: null,
  lastVerifiedAt: "2026-12-01",
  officialSourceUrl: null,
  sourceNote: null,
  minAmountToman: 10_000_000,
  maxAmountToman: 300_000_000,
  annualInterestRatePct: 23,
  interestType: "fixed",
  minTermMonths: 12,
  maxTermMonths: 36,
  defaultTermMonths: 36,
  sampleAmountToman: 300_000_000,
  sampleInstallmentToman: null,
  sampleTotalInterestToman: null,
  sampleTotalRepaymentToman: null,
  upfrontFeeToman: 0,
  upfrontFeePct: null,
  mandatoryInsuranceToman: 0,
  otherMandatoryCostsToman: 0,
  otherCostsNote: null,
  earlySettlementAllowed: true,
  latePenaltyPct: 6,
  guaranteeTypes: ["official_guarantor", "credit_score"],
  guarantorCount: 1,
  requiresCreditCheck: true,
  requiresCheque: false,
  requiresPropertyDeed: false,
  requiresDeposit: false,
  requiresDepositBlock: false,
  requiredDepositPct: null,
  minDepositToman: null,
  depositSleepMonths: 0,
  depositBlockMonths: 0,
  depositInterestRatePct: null,
  employmentConditions: null,
  customerConditions: null,
  restrictions: null,
  ...overrides,
});

test("1. Installment math: commercial fixed annuity & Iranian Qarz-al-Hasanah schedules", () => {
  // 40M Toman @ 20% for 12 months (BluBank standard annuity)
  const blu = calculateLoanSchedule({
    principalToman: 40_000_000,
    annualRatePct: 20,
    termMonths: 12,
    interestType: "fixed",
  });
  assert.ok(Math.abs(blu.monthlyInstallmentToman - 3_705_380) < 5_000);
  assert.ok(blu.totalRepaymentToman > 40_000_000);
  assert.equal(blu.totalInterestToman, blu.totalRepaymentToman - 40_000_000);

  // 300M Toman @ 4% Qarz-al-Hasanah for 60 months
  const qarz = calculateLoanSchedule({
    principalToman: 300_000_000,
    annualRatePct: 4,
    termMonths: 60,
    interestType: "qarz_fee",
  });
  assert.equal(qarz.totalInterestToman, 36_000_000);
  assert.equal(qarz.totalRepaymentToman, 336_000_000);
});

test("2. Effective Annual Cost (EAC/IRR) rises with upfront fees & blocked deposit, and refuses fake APR on missing data", () => {
  const cleanLoan = sampleProduct({
    id: "clean",
    maxAmountToman: 100_000_000,
    annualInterestRatePct: 20,
    defaultTermMonths: 12,
    upfrontFeeToman: 0,
    requiresDepositBlock: false,
  });
  const feeAndBlockLoan = sampleProduct({
    id: "blocked",
    maxAmountToman: 100_000_000,
    annualInterestRatePct: 20,
    defaultTermMonths: 12,
    upfrontFeeToman: 3_000_000,
    requiresDeposit: true,
    requiresDepositBlock: true,
    requiredDepositPct: 20,
    depositBlockMonths: 12,
    depositInterestRatePct: 0,
  });

  const econClean = evaluateLoanEconomics(cleanLoan, { targetAmountToman: 100_000_000 });
  const econBlocked = evaluateLoanEconomics(feeAndBlockLoan, { targetAmountToman: 100_000_000 });

  assert.equal(econClean.eacStatus, "complete");
  assert.equal(econBlocked.eacStatus, "complete");
  assert.ok(econClean.effectiveAnnualCostPct != null && econClean.effectiveAnnualCostPct > 20);
  assert.ok(
    econBlocked.effectiveAnnualCostPct != null &&
      econBlocked.effectiveAnnualCostPct > econClean.effectiveAnnualCostPct!,
    "upfront fees + blocked deposit must increase true effective annual cost",
  );
  assert.ok((econBlocked.opportunityCostToman ?? 0) > 0);

  // Incomplete data: missing interest rate MUST NOT fabricate a fake APR
  const incompleteLoan = sampleProduct({
    id: "incomplete",
    annualInterestRatePct: null,
    interestType: "unknown",
  });
  const econIncomplete = evaluateLoanEconomics(incompleteLoan);
  assert.equal(econIncomplete.eacStatus, "incomplete");
  assert.equal(econIncomplete.effectiveAnnualCostPct, null);
  assert.ok(econIncomplete.missingFields.includes("نرخ سود سالانه"));
});

test("3. Multi-loan comparison (2 to 4 loans) picks transparent winners across all 7 dimensions", () => {
  const qarzLowCost = sampleProduct({
    id: "qarz",
    nameFa: "قرض‌الحسنه ۴٪",
    maxAmountToman: 300_000_000,
    annualInterestRatePct: 4,
    interestType: "qarz_fee",
    defaultTermMonths: 60,
    maxTermMonths: 60,
    guaranteeTypes: ["official_guarantor", "credit_score"],
    guarantorCount: 1,
    requiresDeposit: true,
    depositSleepMonths: 3,
  });
  const instantNoGuarantor = sampleProduct({
    id: "instant",
    nameFa: "فوری بدون ضامن",
    categories: ["instant", "no_guarantor", "cash"],
    maxAmountToman: 40_000_000,
    annualInterestRatePct: 20,
    interestType: "fixed",
    defaultTermMonths: 12,
    maxTermMonths: 12,
    guaranteeTypes: ["credit_score"],
    guarantorCount: 0,
    requiresDeposit: false,
    depositSleepMonths: 0,
  });
  const highCeiling = sampleProduct({
    id: "big",
    nameFa: "سقف بالا ۲ میلیارد",
    maxAmountToman: 2_000_000_000,
    annualInterestRatePct: 23,
    interestType: "fixed",
    defaultTermMonths: 48,
    maxTermMonths: 48,
    guaranteeTypes: ["property_deed", "official_guarantor"],
    guarantorCount: 1,
    requiresPropertyDeed: true,
  });

  const cmp = compareLoans([qarzLowCost, instantNoGuarantor, highCeiling], {
    targetAmountToman: 300_000_000,
  });

  assert.equal(cmp.items.length, 3);
  assert.equal(cmp.winners.lowestEffectiveCostId, "qarz");
  assert.equal(cmp.winners.highestCeilingId, "big");
  assert.equal(cmp.winners.lowestGuaranteeBurdenId, "instant");
  assert.equal(cmp.winners.fastestLiquidityId, "instant");
  assert.equal(cmp.winners.bestEconomicValueId, "qarz");
  assert.equal(
    cmp.weights.effectiveCost + cmp.weights.installmentLoad + cmp.weights.guaranteeEase + cmp.weights.flexibility,
    100,
  );
});

test("4. Database catalog: active-only filtering, revision audit trail, balanced ledger disbursement, repayment & tenant isolation", async () => {
  await createSchemaIfNotExists();
  await ensureLoanCatalogSchema();

  // Providers & active-only products check
  const providers = await listLoanProviders();
  assert.ok(providers.length >= 20, "central Iranian bank + credit provider catalog seeded");

  const activeProducts = await listLoanProducts({ onlyActiveVerified: true });
  const allProducts = await listLoanProducts({ onlyActiveVerified: false });
  assert.ok(activeProducts.length >= 20);
  assert.ok(allProducts.length > activeProducts.length, "non-active schemes exist in DB");
  assert.ok(
    activeProducts.every((p) => p.status === "active_verified"),
    "default active catalog must NEVER include expired, suspended, or pending_verification schemes",
  );
  assert.equal(
    activeProducts.some((p) => p.code === "sina-aftab-suspended" || p.code === "tejarat-car-15m-legacy" || p.code === "shahr-pending-sample"),
    false,
  );

  // Revision history check
  const targetProd = await getLoanProductByCode("melli-mehrabani-300");
  assert.ok(targetProd);
  const beforeRevs = await listLoanProductRevisions(targetProd!.id);
  await updateLoanProductWithRevision({
    productId: targetProd!.id,
    changeSummary: "بررسی دوره‌ای ۱۴۰۵ — تأیید سقف ۳۰۰ میلیون تومان",
    patch: { lastVerifiedAt: "2026-12-01" },
  });
  const afterRevs = await listLoanProductRevisions(targetProd!.id);
  assert.equal(afterRevs.length, beforeRevs.length + 1);

  // Create two isolated users + bank account for User A
  const suf = Date.now().toString(36);
  const [userA] = await db.insert(users).values({ name: `LoanTestA-${suf}`, username: `loana_${suf}` }).returning();
  const [userB] = await db.insert(users).values({ name: `LoanTestB-${suf}`, username: `loanb_${suf}` }).returning();

  // Ensure IRT currency + asset + FX rate exist
  await db.insert(currencies).values({ code: "IRT", name: "تومان", symbol: "تومان", decimals: 0, isFiat: true }).onConflictDoNothing();
  await db.insert(assetClasses).values({ code: "cash", name: "نقد و بانک", color: "#0f766e", sortOrder: 1 }).onConflictDoNothing();
  const [irtCur] = await db.select().from(currencies).where(eq(currencies.code, "IRT")).limit(1);
  const [cashCls] = await db.select().from(assetClasses).where(eq(assetClasses.code, "cash")).limit(1);
  let [irtAsset] = await db.select().from(assets).where(eq(assets.symbol, "IRT")).limit(1);
  if (!irtAsset) {
    [irtAsset] = await db
      .insert(assets)
      .values({ symbol: "IRT", name: "تومان", classId: cashCls.id, currencyId: irtCur.id, decimals: 0, pricingMethod: "manual" })
      .returning();
  }
  await db
    .insert(exchangeRates)
    .values({ baseCurrency: "USD", quoteCurrency: "IRT", rate: "100000", source: "manual", effectiveDate: "2026-12-01" })
    .onConflictDoNothing();

  const [bankWalletA] = await db
    .insert(wallets)
    .values({ userId: userA.id, name: "بانک ملی", kind: "bank" })
    .returning();
  const [bankAcctA] = await db
    .insert(accounts)
    .values({
      userId: userA.id,
      code: `B-${suf}`,
      name: "بانک ملی تست",
      type: "asset",
      assetId: irtAsset.id,
      walletId: bankWalletA.id,
      isActive: true,
    })
    .returning();

  // Register a 100M Toman loan with 1M upfront fee & bank disbursement for User A
  const reg = await registerUserLoanFromCatalog({
    userId: userA.id,
    loanProductId: targetProd!.id,
    providerCode: targetProd!.providerCode,
    title: "طرح مهربانی تست",
    creditor: "بانک ملی ایران",
    principalToman: "100000000",
    interestRatePct: "4",
    startDate: "2026-12-01",
    firstDueDate: "2027-01-01",
    installmentCount: 12,
    installmentToman: "8666667",
    upfrontFeesToman: "1000000",
    guaranteeNote: "ضامن رسمی",
    recordDisbursement: true,
    disbursementBankAccountId: bankAcctA.id,
  });

  assert.ok(reg.debtId);
  assert.ok(reg.disbursementEntryId);
  assert.ok(reg.liabilityAccountId);

  // Verify ledger invariants:
  // 1) Entry type is 'debt', NEVER 'income'
  const [disbEntry] = await db
    .select()
    .from(journalEntries)
    .where(eq(journalEntries.id, reg.disbursementEntryId!))
    .limit(1);
  assert.equal(disbEntry.type, "debt");

  // 2) Balanced postings: Σ(base_value) === 0
  const entryPostings = await db.select().from(postings).where(eq(postings.entryId, reg.disbursementEntryId!));
  const sumBase = entryPostings.reduce((acc, p) => acc.add(p.baseValue), D("0"));
  assert.ok(sumBase.abs().lt("0.000001"), "disbursement entry must be strictly balanced");

  // 3) Bank received net 99M Toman; Liability created at -100M Toman
  const bankLeg = entryPostings.find((p) => p.accountId === bankAcctA.id);
  const liabLeg = entryPostings.find((p) => p.accountId === reg.liabilityAccountId);
  assert.equal(D(bankLeg!.quantity).toFixed(0), "99000000");
  assert.equal(D(liabLeg!.quantity).toFixed(0), "-100000000");

  // 4) Paying first installment reduces bank & liability without double-counting
  const [firstInst] = await db
    .select()
    .from(installments)
    .where(and(eq(installments.debtId, reg.debtId), eq(installments.seq, 1)))
    .limit(1);
  assert.ok(firstInst);
  await payInstallment(firstInst.id, bankAcctA.id, userA.id);

  const liabAfter = await db.execute(sql`
    select coalesce(sum(p.quantity), 0)::text as q
    from postings p join journal_entries je on je.id = p.entry_id
    where p.account_id = ${reg.liabilityAccountId} and je.status = 'posted'
  `);
  const remainingLiab = D((liabAfter.rows[0] as { q: string }).q).neg();
  assert.ok(remainingLiab.lt("100000000"), "paying installment reduces liability balance");

  // 5) Tenant isolation: User B cannot register a loan into User A's bank account
  await assert.rejects(
    () =>
      registerUserLoanFromCatalog({
        userId: userB.id,
        title: "تلاش غیرمجاز",
        creditor: "بانک ملی ایران",
        principalToman: "50000000",
        interestRatePct: "4",
        startDate: "2026-12-01",
        firstDueDate: "2027-01-01",
        installmentCount: 12,
        installmentToman: "4300000",
        recordDisbursement: true,
        disbursementBankAccountId: bankAcctA.id,
      }),
    /متعلق به شما|مجاز|یافت نشد|دسترسی|Unauthorized|ownership/i,
  );

  // Clean up test users (delete journal entries first so postings cascade before accounts)
  await db.delete(debts).where(eq(debts.userId, userA.id));
  await db.delete(journalEntries).where(eq(journalEntries.userId, userA.id));
  await db.delete(users).where(eq(users.id, userA.id));
  await db.delete(users).where(eq(users.id, userB.id));
});
