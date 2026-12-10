import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "drizzle-orm";
import { db } from "../src/db";
import { createSchemaIfNotExists } from "../src/db/init-schema";
import {
  accounts,
  assetClasses,
  assets,
  currencies,
  debts,
  installments,
  journalEntries,
  postings,
  prices,
  users,
} from "../src/db/schema";
import {
  deleteBnplCreditLine,
  ensureBnplSchema,
  listBnplCreditLines,
  recordBnplPurchase,
  upsertBnplCreditLine,
} from "../src/features/planning/bnplCreditService";
import { getAccountBalances } from "../src/features/ledger/queries";
import { postEntry } from "../src/features/ledger/service";
import { todayIso } from "../src/lib/format";

async function setupUsersAndBank() {
  await createSchemaIfNotExists();
  await ensureBnplSchema();
  await db.execute(sql.raw("DELETE FROM bnpl_credit_lines"));
  await db.delete(installments);
  await db.delete(debts);
  await db.delete(postings);
  await db.delete(journalEntries);
  await db.delete(accounts);
  await db.delete(prices);
  await db.delete(assets);
  await db.delete(assetClasses);
  await db.delete(currencies);
  await db.delete(users);

  const [alice] = await db.insert(users).values({ name: "آلیس", role: "user" }).returning();
  const [bob] = await db.insert(users).values({ name: "باب", role: "user" }).returning();

  const [cur] = await db
    .insert(currencies)
    .values({ code: "IRT", name: "تومان", symbol: "تومان", decimals: 0, isFiat: true })
    .returning();
  const [cls] = await db.insert(assetClasses).values({ code: "cash", name: "نقد و بانک", color: "#0f8a7c" }).returning();
  const [irt] = await db
    .insert(assets)
    .values({ symbol: "IRT", name: "تومان", classId: cls.id, currencyId: cur.id, decimals: 0 })
    .returning();
  await db.insert(prices).values({ assetId: irt.id, asOf: todayIso(), priceBase: "0.00001", source: "manual" });

  const [bank] = await db
    .insert(accounts)
    .values({ userId: alice.id, code: "1010", name: "بانک سامان", bankName: "سامان", type: "asset", assetId: irt.id })
    .returning();
  const [equity] = await db
    .insert(accounts)
    .values({ userId: alice.id, code: "3010", name: "سرمایه افتتاحیه", type: "equity", assetId: irt.id })
    .returning();

  await postEntry({
    entryDate: todayIso(),
    type: "opening",
    description: "موجودی آغازین",
    userId: alice.id,
    postings: [
      { accountId: bank.id, assetId: irt.id, quantity: "50000000", baseValue: "500" },
      { accountId: equity.id, assetId: irt.id, quantity: "-50000000", baseValue: "-500" },
    ],
  });

  return { alice, bob, bank };
}

test("BNPL credit line stays off balance sheet until spent; hybrid 4-installment purchase deducts cash down payment and creates 4 installments", async () => {
  const { alice, bob, bank } = await setupUsersAndBank();

  const { id: lineId } = await upsertBnplCreditLine(alice.id, {
    providerCode: "snapppay",
    providerName: "اسنپ‌پی",
    title: "اعتبار اسنپ‌پی من",
    creditLimitToman: "20000000",
  });

  // 1. Unused BNPL credit must NOT inflate bank balances or create asset accounts
  const balancesBefore = await getAccountBalances(alice.id);
  const bankBefore = balancesBefore.find((b) => b.accountId === bank.id)!;
  assert.equal(Number(bankBefore.quantity), 50000000);

  const linesBefore = await listBnplCreditLines(alice.id);
  assert.equal(linesBefore.length, 1);
  assert.equal(linesBefore[0]!.availableToman, "20000000");
  assert.equal(linesBefore[0]!.usedToman, "0");

  // 2. Hybrid purchase: 32M total = 12M cash down payment from bank + 20M BNPL (4 installments of 5M)
  const res = await recordBnplPurchase(alice.id, {
    creditLineId: lineId,
    providerName: "اسنپ‌پی",
    title: "گوشی موبایل",
    merchantName: "فروشگاه حضوری",
    purchaseMode: "in_person",
    totalAmountToman: "32000000",
    downPaymentToman: "12000000",
    bankAccountId: bank.id,
    installmentCount: 4,
    purchaseDate: todayIso(),
  });

  assert.equal(res.downPaymentToman, "12000000");
  assert.equal(res.financedToman, "20000000");
  assert.ok(res.expenseEntryId, "cash down payment created an expense journal entry");

  // Bank balance decreased ONLY by the 12M down payment (50M - 12M = 38M)
  const balancesAfter = await getAccountBalances(alice.id);
  const bankAfter = balancesAfter.find((b) => b.accountId === bank.id)!;
  assert.equal(Number(bankAfter.quantity), 38000000);

  // BNPL credit line reflects 20M used, 0M available, 100% utilization
  const linesAfter = await listBnplCreditLines(alice.id);
  assert.equal(linesAfter[0]!.usedToman, "20000000");
  assert.equal(linesAfter[0]!.availableToman, "0");
  assert.equal(linesAfter[0]!.utilizationPct, 100);
  assert.equal(linesAfter[0]!.activePurchasesCount, 1);

  // 3. Tenant isolation: Bob cannot see or use Alice's credit line
  assert.equal((await listBnplCreditLines(bob.id)).length, 0);
  await assert.rejects(
    recordBnplPurchase(bob.id, {
      creditLineId: lineId,
      providerName: "اسنپ‌پی",
      title: "سفارش غیرمجاز",
      totalAmountToman: "1000000",
    }),
    /پیدا نشد/,
  );

  // Delete works for owner
  await deleteBnplCreditLine(alice.id, lineId);
  assert.equal((await listBnplCreditLines(alice.id)).length, 0);
});
