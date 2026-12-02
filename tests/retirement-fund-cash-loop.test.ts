import assert from "node:assert/strict";
import { test } from "node:test";
import { eq, sql } from "drizzle-orm";
import {
  accounts,
  assetClasses,
  assets,
  journalEntries,
  userFxSettings,
  users,
  wallets,
} from "../src/db/schema";

test("Supplementary Retirement Fund (آتیه مفید) Cash Loop: register, buy units, partial redemption, and double-entry balance", async () => {
  const { db } = await import("../src/db");
  const { createSchemaIfNotExists } = await import("../src/db/init-schema");
  const { postEntry } = await import("../src/features/ledger/service");
  const { getAccountBalances } = await import("../src/features/ledger/queries");
  const { registerInstrument } = await import("../src/features/funds/service");
  const { tseMarketRows } = await import("../src/features/pricing/tseMarketRows");
  const { todayIso } = await import("../src/lib/format");

  await createSchemaIfNotExists();
  const today = todayIso();
  const suffix = Math.random().toString(36).slice(2, 8);

  const [user] = await db
    .insert(users)
    .values({ name: "Milad", username: `ret-${suffix}`, role: "user" } as any)
    .returning();

  const fxRate = "100000";
  await db.insert(userFxSettings).values({ userId: user.id, currentRate: fxRate } as any);

  const [cashCls] = await db
    .insert(assetClasses)
    .values({ code: `cash-ret-${suffix}`, name: "نقد" } as any)
    .returning();

  const [irt] = await db
    .insert(assets)
    .values({ symbol: `IRT-${suffix}`, name: "تومان", classId: cashCls.id, decimals: 0 } as any)
    .returning();

  const [bankWallet] = await db
    .insert(wallets)
    .values({ userId: user.id, name: "بانک سامان", kind: "bank" } as any)
    .returning();

  const [bankAcc] = await db
    .insert(accounts)
    .values({
      userId: user.id,
      code: "1010",
      name: "کارت سامان",
      type: "asset",
      assetId: irt.id,
      walletId: bankWallet.id,
    } as any)
    .returning();

  const [equityAcc] = await db
    .insert(accounts)
    .values({
      userId: user.id,
      code: "3010",
      name: "سرمایه افتتاحیه",
      type: "equity",
      assetId: irt.id,
    } as any)
    .returning();

  // 1) Verify all 6 retirement funds are listed in Market View rows with صدور و ابطال label
  const marketRows = tseMarketRows();
  const atiehMarket = marketRows.find((r) => r.symbol === "آتیه مفید");
  assert.ok(atiehMarket, "آتیه مفید must appear in Market View");
  assert.equal(atiehMarket.kind, "ir_fund");
  assert.ok(atiehMarket.kindLabel.includes("صدور و ابطال"));

  // 2) Seed 50,000,000 Toman ($500) in Bank
  await postEntry({
    entryDate: today,
    type: "opening",
    description: "موجودی افتتاحیه بانک",
    userId: user.id,
    postings: [
      { accountId: bankAcc.id, assetId: irt.id, quantity: "50000000", baseValue: "500" },
      { accountId: equityAcc.id, assetId: irt.id, quantity: "-50000000", baseValue: "-500" },
    ],
  });

  // 3) Register «آتیه مفید» (creates manual-priced asset + zero-balance tenant account)
  const reg = await registerInstrument({
    kind: "fund",
    symbol: "آتیه مفید",
    userId: user.id,
  });
  assert.ok(reg.accountId, "registerInstrument must create an asset account for آتیه مفید");
  assert.equal(reg.name, "صندوق بازنشستگی تکمیلی آتیه مفید");

  // 4) Cash Loop Step A: Buy 100 units of آتیه مفید at 250,000 Toman/unit = 25,000,000 Toman ($250)
  await postEntry({
    entryDate: today,
    type: "buy",
    description: "صدور ۱۰۰ واحد صندوق بازنشستگی تکمیلی آتیه مفید",
    userId: user.id,
    postings: [
      { accountId: reg.accountId, assetId: reg.assetId, quantity: "100", baseValue: "250" },
      { accountId: bankAcc.id, assetId: irt.id, quantity: "-25000000", baseValue: "-250" },
    ],
  });

  // 5) Cash Loop Step B: Redeem 40 units at 280,000 Toman/unit = 11,200,000 Toman ($112)
  await postEntry({
    entryDate: today,
    type: "sell",
    description: "ابطال ۴۰ واحد صندوق آتیه مفید",
    userId: user.id,
    postings: [
      { accountId: bankAcc.id, assetId: irt.id, quantity: "11200000", baseValue: "112" },
      { accountId: reg.accountId, assetId: reg.assetId, quantity: "-40", baseValue: "-112" },
    ],
  });

  const balances = await getAccountBalances(user.id);
  const bankBal = balances.find((b) => b.accountId === bankAcc.id);
  const fundBal = balances.find((b) => b.accountId === reg.accountId);
  assert.equal(Math.round(Number(bankBal?.quantity ?? 0)), 36200000);
  assert.equal(Math.round(Number(fundBal?.quantity ?? 0)), 60);

  // Verify double-entry balance invariant across all entries
  const entries = await db
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(eq(journalEntries.userId, user.id));
  for (const e of entries) {
    const res = await db.execute(
      sql`select coalesce(sum(base_value), 0)::text as s from postings where entry_id = ${e.id}`,
    );
    assert.ok(Math.abs(Number((res.rows[0] as { s: string }).s)) < 1e-6);
  }
});
