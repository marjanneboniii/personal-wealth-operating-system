import assert from "node:assert/strict";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { createSchemaIfNotExists } from "@/db/init-schema";
import {
  accounts,
  assetClasses,
  assets,
  budgets,
  cheques,
  debts,
  installments,
  journalEntries,
  users,
  wallets,
} from "@/db/schema";
import { D } from "@/domain/decimal";
import { getAccountBalances } from "@/features/ledger/queries";
import { postEntry } from "@/features/ledger/service";
import { createDebtRecord } from "@/features/planning/createDebt";
import { pendingChequesForForecast } from "@/features/cheques/service";
import {
  disburseNewLoanSource,
  listPurchaseCases,
  recordUnifiedPurchase,
  returnPurchaseCase,
} from "@/features/budgets/purchaseCaseService";

async function seedUserAndAccounts() {
  await createSchemaIfNotExists();
  const [user] = await db
    .insert(users)
    .values({ name: "Unified Purchase Tester", role: "user", username: `up_${Date.now()}_${Math.random()}` })
    .returning();

  const [cls] = await db
    .insert(assetClasses)
    .values({ code: `CASH_${Date.now()}_${Math.random()}`, name: "نقد" })
    .returning();

  let [irt] = await db.select().from(assets).where(eq(assets.symbol, "IRT")).limit(1);
  if (!irt) {
    [irt] = await db
      .insert(assets)
      .values({ symbol: "IRT", name: "تومان", classId: cls.id, decimals: 0 })
      .returning();
  }

  const [w1] = await db.insert(wallets).values({ userId: user.id, name: "بانک ملت", kind: "bank" }).returning();
  const [w2] = await db.insert(wallets).values({ userId: user.id, name: "بانک شهر", kind: "bank" }).returning();

  const [bank1] = await db
    .insert(accounts)
    .values({ userId: user.id, code: "1011", name: "حساب ملت", bankName: "بانک ملت", type: "asset", assetId: irt.id, walletId: w1.id })
    .returning();
  const [bank2] = await db
    .insert(accounts)
    .values({ userId: user.id, code: "1012", name: "حساب شهر", bankName: "بانک شهر", type: "asset", assetId: irt.id, walletId: w2.id })
    .returning();
  const [equity] = await db
    .insert(accounts)
    .values({ userId: user.id, code: "3010", name: "سرمایه افتتاحیه", type: "equity", assetId: irt.id })
    .returning();

  // Opening balances: Bank 1 = 300M Toman, Bank 2 = 200M Toman (rate = 100,000 IRT/USD)
  await postEntry({
    entryDate: "2026-01-01",
    type: "opening",
    description: "موجودی اولیه",
    userId: user.id,
    postings: [
      { accountId: bank1.id, assetId: irt.id, quantity: "300000000", baseValue: "3000" },
      { accountId: bank2.id, assetId: irt.id, quantity: "200000000", baseValue: "2000" },
      { accountId: equity.id, assetId: irt.id, quantity: "-500000000", baseValue: "-5000" },
    ],
  });

  const [budget] = await db
    .insert(budgets)
    .values({
      userId: user.id,
      name: "خرید لوازم خانگی",
      periodStart: "2026-01-01",
      periodEnd: "2026-12-29",
      tag: "خرید_لوازم_خانگی",
      amountBase: "200000000",
    })
    .returning();

  return { user, bank1, bank2, budget };
}

async function balanceOf(userId: string, accountId: string): Promise<string> {
  const bals = await getAccountBalances(userId);
  return D(bals.find((b) => b.accountId === accountId)?.quantity ?? "0").toFixed(0);
}

test("Unified Budget Purchase Cases: Cash, BNPL, Sayad Cheques, Existing/New Loans, Multi-Source, Return & Zero Income Contamination", async () => {
  const { user, bank1, bank2, budget } = await seedUserAndAccounts();

  // 1. Scenario 1: Full Cash Purchase (60M from Bank 1)
  const cashCase = await recordUnifiedPurchase(user.id, {
    title: "خرید جاروبرقی",
    budgetId: budget.id,
    budgetTag: budget.tag,
    merchantName: "نمایندگی بوش",
    estimatedToman: "65000000",
    actualPurchaseToman: "60000000",
    purchaseDate: "2026-02-01",
    legs: [{ sourceType: "bank_cash", accountId: bank1.id, amountToman: "60000000" }],
  });
  assert.equal(cashCase.purchaseStatus, "fully_paid");
  assert.equal(cashCase.budgetPlanStatus, "completed");
  assert.equal(cashCase.fundingStatus, "fully_funded");
  assert.equal(cashCase.varianceToman, "-5000000"); // 5M savings vs estimate
  assert.equal(cashCase.remainingDebtToman, "0");
  assert.equal(await balanceOf(user.id, bank1.id), "240000000");

  // 2. Scenario 5 & 6: Hybrid Cash (50M) + SnappPay BNPL (100M in 4 installments)
  const hybridBnpl = await recordUnifiedPurchase(user.id, {
    title: "خرید تلویزیون",
    budgetId: budget.id,
    budgetTag: budget.tag,
    estimatedToman: "150000000",
    actualPurchaseToman: "150000000",
    purchaseDate: "2026-02-05",
    legs: [
      { sourceType: "bank_cash", accountId: bank1.id, amountToman: "50000000" },
      {
        sourceType: "bnpl_installment",
        providerName: "اسنپ‌پی",
        amountToman: "100000000",
        downPaymentToman: "0",
        installmentCount: 4,
        firstDueDate: "2026-03-05",
      },
    ],
  });
  assert.equal(hybridBnpl.purchaseStatus, "active_debt");
  assert.equal(hybridBnpl.totalCashPaidToman, "50000000");
  assert.equal(hybridBnpl.remainingDebtToman, "100000000");
  assert.equal(hybridBnpl.remainingInstallments, 4);
  // Bank 1 decreased ONLY by 50M (240M -> 190M), NOT 150M!
  assert.equal(await balanceOf(user.id, bank1.id), "190000000");

  // 3. Sayad Cheque Book Purchase: 90M total = 30M cash down payment + 2 Sayad cheques (30M each)
  const sayadCase = await recordUnifiedPurchase(user.id, {
    title: "خرید مبل",
    budgetId: budget.id,
    budgetTag: budget.tag,
    merchantName: "مبل ایران",
    estimatedToman: "90000000",
    actualPurchaseToman: "90000000",
    purchaseDate: "2026-02-10",
    legs: [
      {
        sourceType: "sayad_cheque",
        accountId: bank2.id,
        providerName: "مبل ایران",
        amountToman: "90000000",
        downPaymentToman: "30000000",
        cheques: [
          { dueDate: "2026-03-10", amountToman: "30000000", sayadId: "1234567890123456", serial: "S-101" },
          { dueDate: "2026-04-10", amountToman: "30000000", sayadId: "1234567890123457", serial: "S-102" },
        ],
      },
    ],
  });
  assert.equal(sayadCase.purchaseStatus, "active_debt");
  assert.equal(sayadCase.totalCashPaidToman, "30000000");
  assert.equal(sayadCase.remainingDebtToman, "60000000");
  assert.equal(sayadCase.pendingChequesCount, 2);
  // Bank 2 decreased ONLY by 30M down payment (200M -> 170M)
  assert.equal(await balanceOf(user.id, bank2.id), "170000000");

  // Verify Sayad cheques exist in `cheques` table AND are linked to installments (no forecast double count!)
  const userCheques = await db.select().from(cheques).where(eq(cheques.userId, user.id));
  assert.equal(userCheques.length, 2);
  assert.ok(userCheques.every((c) => c.installmentId !== null));
  const standaloneForecastCheques = await pendingChequesForForecast(user.id);
  assert.equal(standaloneForecastCheques.length, 0);

  // 4. Scenario 2: Existing Loan + Scenario 7: Multi-Source (Bank 1 + Bank 2 + Existing Loan + TorobPay)
  const existingLoanId = await createDebtRecord(
    {
      userId: user.id,
      title: "وام مسکن قبلی",
      creditor: "بانک مسکن",
      principalIrt: "200000000",
      startDate: "2025-12-01",
      installmentCount: 12,
      firstDueDate: "2026-01-01",
    },
    { usdIrtRate: "100000" },
  );

  const debtsBeforeMulti = await db.select().from(debts).where(eq(debts.userId, user.id));
  const multiCase = await recordUnifiedPurchase(user.id, {
    title: "تجهیز آشپزخانه",
    budgetId: budget.id,
    budgetTag: budget.tag,
    estimatedToman: "120000000",
    actualPurchaseToman: "120000000",
    purchaseDate: "2026-02-15",
    legs: [
      { sourceType: "bank_cash", accountId: bank1.id, amountToman: "30000000" },
      { sourceType: "existing_loan", existingDebtId: existingLoanId, accountId: bank2.id, amountToman: "40000000" },
      { sourceType: "bnpl_installment", providerName: "ترب‌پی", amountToman: "50000000", installmentCount: 4, firstDueDate: "2026-03-15" },
    ],
  });
  assert.equal(multiCase.totalAllocatedToman, "120000000");
  assert.equal(multiCase.totalCashPaidToman, "70000000");
  assert.equal(multiCase.remainingDebtToman, "50000000"); // Only new TorobPay debt; existing loan not double-counted
  const debtsAfterMulti = await db.select().from(debts).where(eq(debts.userId, user.id));
  assert.equal(debtsAfterMulti.length, debtsBeforeMulti.length + 1); // Only TorobPay created, NOT duplicate loan

  // 5. Scenario 3: New Loan — Requested first (0 bank cash), then Disbursed (liability, NOT income)
  const bank2BeforeLoan = await balanceOf(user.id, bank2.id); // 130M
  const newLoanCase = await recordUnifiedPurchase(user.id, {
    title: "خرید لپ‌تاپ",
    budgetId: budget.id,
    estimatedToman: "80000000",
    actualPurchaseToman: "80000000",
    purchaseDate: "2026-02-20",
    legs: [
      {
        sourceType: "new_loan",
        providerName: "بلوبانک",
        amountToman: "80000000",
        installmentCount: 12,
        firstDueDate: "2026-03-20",
        loanDisbursed: false,
      },
    ],
  });
  assert.equal(newLoanCase.fundingStatus, "awaiting_funding");
  assert.equal(await balanceOf(user.id, bank2.id), bank2BeforeLoan); // Unchanged while requested!

  // Now disburse the loan into Bank 2 with 1M fee (net +79M into Bank 2, applyToPurchase = false)
  const loanSrc = newLoanCase.sources[0];
  await disburseNewLoanSource(user.id, loanSrc.id, {
    bankAccountId: bank2.id,
    feeToman: "1000000",
    entryDate: "2026-02-22",
    applyToPurchase: false,
  });
  assert.equal(await balanceOf(user.id, bank2.id), D(bank2BeforeLoan).add("79000000").toFixed(0));

  // 6. Return / Refund of Sayad Cheque Purchase: reverses 30M cash, cancels 2 Sayad cheques & debt
  const bank2BeforeReturn = await balanceOf(user.id, bank2.id);
  const returned = await returnPurchaseCase(user.id, sayadCase.id, "نقص فنی");
  assert.equal(returned.purchaseStatus, "returned");
  assert.equal(returned.budgetPlanStatus, "cancelled");
  assert.equal(returned.remainingDebtToman, "0");
  assert.equal(returned.pendingChequesCount, 0);
  // 30M down payment refunded to Bank 2!
  assert.equal(await balanceOf(user.id, bank2.id), D(bank2BeforeReturn).add("30000000").toFixed(0));

  // 7. Scenario 8 & 9: 200M Hybrid Purchase (40M Bank + 40M DigiPay + 120M in 3 Sayad Cheques) + Sayad Stage & Replacement + Free Balance / Unified Calendar
  const bank1Before200 = await balanceOf(user.id, bank1.id);
  const hybrid200 = await recordUnifiedPurchase(user.id, {
    title: "خرید یخچال ساید",
    budgetId: budget.id,
    budgetTag: budget.tag,
    merchantName: "نمایندگی ال‌جی",
    estimatedToman: "200000000",
    actualPurchaseToman: "200000000",
    purchaseDate: "2026-02-25",
    legs: [
      { sourceType: "bank_cash", paymentMethod: "bank_card_transfer", accountId: bank1.id, amountToman: "40000000" },
      {
        sourceType: "bnpl_installment",
        paymentMethod: "bnpl_digipay",
        providerName: "دیجی‌پی",
        creditMode: "direct_merchant_credit",
        orderId: "DG-9001",
        amountToman: "40000000",
        installmentCount: 4,
        firstDueDate: "2026-03-10",
      },
      {
        sourceType: "sayad_cheque",
        paymentMethod: "sayad_cheque",
        accountId: bank1.id,
        providerName: "نمایندگی ال‌جی",
        amountToman: "120000000",
        cheques: [
          { dueDate: "2026-03-12", amountToman: "40000000", sayadId: "2234567890123451", serial: "C-1", sayadStage: "registered_in_sayad" },
          { dueDate: "2026-04-12", amountToman: "40000000", sayadId: "2234567890123452", serial: "C-2", sayadStage: "awaiting_sayad_registration" },
          { dueDate: "2026-05-12", amountToman: "40000000", sayadId: "2234567890123453", serial: "C-3", sayadStage: "awaiting_sayad_registration" },
        ],
      },
    ],
  });
  assert.equal(hybrid200.totalCashPaidToman, "40000000");
  assert.equal(hybrid200.remainingDebtToman, "160000000");
  assert.equal(hybrid200.pendingChequesCount, 3);
  assert.equal(hybrid200.sources[0].paymentMethod, "bank_card_transfer");
  assert.equal(hybrid200.sources[1].paymentMethod, "bnpl_digipay");
  assert.equal(hybrid200.sources[2].paymentMethod, "sayad_cheque");
  // Bank 1 decreased ONLY by 40M cash (NOT by 40M DigiPay or 120M Sayad cheques!)
  assert.equal(await balanceOf(user.id, bank1.id), D(bank1Before200).sub("40000000").toFixed(0));

  // Verify Sayad stage update + replacement preserve append-only audit history
  const { updateChequeSayadStage, replaceSayadCheque, getBudgetObligationsOverview } = await import(
    "@/features/budgets/purchaseCaseService"
  );
  const chequeSrc = hybrid200.sources[2];
  const chequeIds = (chequeSrc.snapshot.chequeIds as string[]) ?? [];
  assert.equal(chequeIds.length, 3);

  await updateChequeSayadStage(user.id, chequeIds[1], {
    sayadStage: "confirmed_by_payee",
    note: "تأیید توسط فروشنده در سامانه صیاد",
  });
  const [updatedCh] = await db.select().from(cheques).where(eq(cheques.id, chequeIds[1]));
  assert.equal(updatedCh.sayadStage, "confirmed_by_payee");
  assert.ok(Array.isArray(updatedCh.historyJson) && (updatedCh.historyJson as unknown[]).length >= 2);

  const { newChequeId } = await replaceSayadCheque(user.id, chequeIds[2], {
    dueDate: "2026-05-20",
    amountToman: "40000000",
    sayadId: "2234567890123459",
    serial: "C-3R",
    note: "تمدید سررسید با توافق",
  });
  const [oldCh] = await db.select().from(cheques).where(eq(cheques.id, chequeIds[2]));
  assert.equal(oldCh.status, "cancelled");
  assert.equal(oldCh.sayadStage, "replaced");
  assert.equal(oldCh.replacedByChequeId, newChequeId);

  // Verify Real Balance vs Free Balance (Real - Pending Issued Cheques) + Unified Financial Calendar
  const overview = await getBudgetObligationsOverview(user.id, "100000000", "2026-02-26");
  assert.equal(overview.realBankBalanceToman, "100000000");
  assert.equal(overview.pendingIssuedChequesToman, "120000000");
  assert.equal(overview.freeBankBalanceToman, "-20000000");
  assert.equal(overview.hasFreeBalanceWarning, true);
  assert.ok(overview.calendarItems.some((i) => i.kind === "sayad_cheque"));
  assert.ok(overview.calendarItems.some((i) => i.kind === "bnpl_installment"));

  // 8. Accounting Invariant: ZERO income journal entries created across ALL scenarios!
  const incomeEntries = await db
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.userId, user.id), eq(journalEntries.type, "income")));
  assert.equal(incomeEntries.length, 0);

  const allCases = await listPurchaseCases(user.id);
  assert.equal(allCases.length, 6);
});
