import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPeriodCsv,
  buildPeriodFinancialReport,
} from "../src/features/ledger/periodReport";
import type { TxRow } from "../src/features/ledger/queries";

function makeTaggedExpense(
  id: string,
  entryDate: string,
  toman: string,
  tags: string[],
  opts?: { nonCash?: boolean; planned?: boolean; categoryName?: string | null },
): TxRow {
  return {
    id,
    entryDate,
    type: "expense",
    description: `هزینه ${id}`,
    status: "posted",
    source: "manual",
    categoryName: opts?.categoryName === undefined ? "خوراک" : opts.categoryName,
    categoryParentName: opts?.categoryName === null ? null : "روزمره",
    categoryCode: opts?.categoryName === null ? null : "5100",
    categoryParentCode: opts?.categoryName === null ? null : "5000",
    categoryNonCash: opts?.nonCash ?? false,
    reviewed: true,
    tags,
    fxIrtAmount: toman,
    isPlannedPurchase: opts?.planned ?? false,
    lines: [
      { account: "هزینه", accountType: "expense", symbol: "IRT", decimals: 0, quantity: toman, baseValue: "10", memo: null },
      { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: `-${toman}`, baseValue: "-10", memo: null },
    ],
  };
}

function makeTrade(
  id: string,
  entryDate: string,
  type: "buy" | "sell",
  symbol: string,
  qty: string,
  toman: string,
): TxRow {
  const signedQty = type === "buy" ? qty : `-${qty}`;
  const signedIrt = type === "buy" ? `-${toman}` : toman;
  return {
    id,
    entryDate,
    type,
    description: `${type} ${symbol}`,
    status: "posted",
    source: "manual",
    categoryName: null,
    categoryParentName: null,
    categoryCode: null,
    categoryParentCode: null,
    categoryNonCash: false,
    reviewed: true,
    tags: [],
    fxIrtAmount: toman,
    lines: [
      { account: "ربی والت", accountType: "asset", symbol, decimals: 8, quantity: signedQty, baseValue: "100", memo: null },
      { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: signedIrt, baseValue: "-100", memo: null },
    ],
  };
}

test("periodic report enhancements: assetTrades, expenseByTag, debtToAssetPct, assetClassMix, subscriptionReport & CSV", () => {
  const txs: TxRow[] = [
    // Cash expenses with #tags (English/Latin tags must be excluded; only Persian tags kept)
    makeTaggedExpense("e-1", "2026-12-01", "6000000", ["#سفر_دبی", "تفریح", "bnpl", "fx_convert"]),
    makeTaggedExpense("e-2", "2026-12-05", "4000000", ["سفر_دبی", "Dubai_trip", "سفر_Dubai"]),
    makeTaggedExpense("e-3", "2026-12-08", "2000000", ["بازسازی", "auto"]),
    // Non-cash and planned expenses should NOT pollute expenseByTag
    makeTaggedExpense("e-nc", "2026-12-09", "9000000", ["غیرنقدی"], { nonCash: true }),
    makeTaggedExpense("e-pl", "2026-12-10", "5000000", ["بودجه‌ای"], { planned: true }),
    // Capital asset trades (ETH, HYPE) + stablecoin trade (USDT must be excluded from assetTrades)
    makeTrade("t-1", "2026-12-02", "buy", "ETH", "0.25", "50000000"),
    makeTrade("t-2", "2026-12-12", "sell", "ETH", "0.10", "24000000"),
    makeTrade("t-3", "2026-12-14", "buy", "HYPE", "10", "15000000"),
    makeTrade("t-usdt", "2026-12-15", "sell", "USDT", "100", "9000000"),
  ];

  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 9 }, 1, "90000", {
    realizedPnlBySymbol: [
      { symbol: "ETH", pnlToman: "4000000" },
      { symbol: "USDT", pnlToman: "500000" },
    ],
    netWorthSnapshot: {
      totalAssetsToman: "500000000",
      totalLiabilitiesToman: "100000000",
      netWorthToman: "400000000",
      liquidToman: "200000000",
      availableCashToman: "80000000",
      byClass: [
        { className: "ارز دیجیتال", valueToman: "300000000", sharePct: 60, color: "#5b5bd6" },
        { className: "طلا و سکه", valueToman: "120000000", sharePct: 24, color: "#d4940a" },
        { className: "بانک و نقد", valueToman: "80000000", sharePct: 16, color: "#15803d" },
      ],
    },
    subscriptionSummary: {
      periodTotalToman: "3500000",
      annualTotalToman: "42000000",
      paymentCount: 2,
      topServices: [
        { name: "ChatGPT Plus", totalToman: "2000000", count: 1 },
        { name: "iCloud+", totalToman: "1500000", count: 1 },
      ],
    },
  });

  // 1. Non-stablecoin capital asset trades
  assert.ok(report.assetTrades);
  assert.equal(report.assetTrades.hasActivity, true);
  assert.equal(report.assetTrades.tradeCount, 3); // ETH buy, ETH sell, HYPE buy (USDT excluded)
  assert.equal(report.assetTrades.totalBuyToman, "65000000");
  assert.equal(report.assetTrades.totalSellToman, "24000000");
  assert.equal(report.assetTrades.totalRealizedPnlToman, "4000000");
  assert.deepEqual(
    report.assetTrades.items.map((i) => i.symbol),
    ["ETH", "HYPE"],
  );
  const eth = report.assetTrades.items.find((i) => i.symbol === "ETH");
  assert.ok(eth);
  assert.equal(eth.buyCount, 1);
  assert.equal(eth.sellCount, 1);
  assert.equal(eth.realizedPnlToman, "4000000");

  // 2. Expense by #tag (Persian-only, cash non-planned only, sorted descending)
  assert.ok(report.expenseByTag);
  assert.equal(report.expenseByTag.length, 3);
  assert.equal(report.expenseByTag[0].tag, "سفر_دبی");
  assert.equal(report.expenseByTag[0].totalToman, "10000000");
  assert.equal(report.expenseByTag[0].count, 2);
  assert.ok(!report.expenseByTag.some((t) => t.tag === "غیرنقدی" || t.tag === "بودجه‌ای" || /[A-Za-z]/.test(t.tag)));

  // 3. Net worth bridge debt-to-asset % & asset class mix
  assert.equal(report.netWorthBridge.debtToAssetPct, 20);
  assert.equal(report.netWorthBridge.assetClassMix?.length, 3);
  assert.equal(report.netWorthBridge.assetClassMix?.[0].className, "ارز دیجیتال");

  // 4. Subscription summary passthrough
  assert.equal(report.subscriptionReport?.periodTotalToman, "3500000");
  assert.equal(report.subscriptionReport?.topServices.length, 2);

  // 5. CSV export includes all new sections
  const csv = buildPeriodCsv(report, []);
  assert.match(csv, /نسبت بدهی به دارایی/);
  assert.match(csv, /جمع خرید دارایی‌ها/);
  assert.match(csv, /#سفر_دبی/);
  assert.match(csv, /اشتراک‌ها/);
});

test("isDomesticTomanBankCash includes domestic Toman banks/cash and excludes Sunrate, virtual/international cards, foreign banks, and FX balances", async () => {
  const { isDomesticTomanBankCash } = await import("../src/features/accounts/classification");

  // Domestic Iranian Toman/Rial banks and Toman cash box -> included
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "bank", walletName: "بانک سامان", name: "بانک سامان" }), true);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRR", walletKind: "bank", walletName: "بانک ملت", name: "حساب جاری ملت" }), true);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "bank", walletName: "بلوبانک", name: "بلوبانک" }), true);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: null, walletName: null, name: "حساب بانکی اصلی", code: "1010" }), true);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "cash", walletName: "صندوق نقد", name: "صندوق نقد", code: "1020" }), true);

  // Sunrate virtual card & international cards/payment services -> excluded (both USD and IRT)
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "USD", walletKind: "bank", walletName: "کارت مجازی سان‌رایت", name: "کارت مجازی سان‌رایت" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "bank", walletName: "سان رایت", name: "کارت مجازی سان رایت" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "USD", walletKind: "bank", walletName: "Sunrate", name: "Sunrate Virtual Card" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "USD", walletKind: "bank", walletName: "ویزا", name: "کارت ویزا ۲" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "bank", walletName: "مستر کارت", name: "مسترکارت" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "USD", walletKind: "bank", walletName: "پی پال", name: "PayPal" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "USD", walletKind: "bank", walletName: "وایز", name: "Wise" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "bank", walletName: "زرین پال", name: "زرین پال" }), false);

  // Foreign banks -> excluded
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "USD", walletKind: "bank", walletName: "بانک مسقط", name: "بانک مسقط" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "AED", walletKind: "bank", walletName: "امارات ان‌بی‌دی", name: "Emirates NBD" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "bank", walletName: "بانک مسقط", name: "حساب مسقط" }), false);

  // Foreign cash box, exchanges, brokerages, stablecoins, inactive/liability accounts -> excluded
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "USD", walletKind: "cash", walletName: "صندوق دلار", name: "دلار نقد" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "USDT", walletKind: "hot", walletName: "ربی والت", name: "تتر" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "exchange", walletName: "نوبیتکس", name: "تومان نوبیتکس" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: true, symbol: "IRT", walletKind: "broker", walletName: "کارگزاری مفید", name: "کارگزاری مفید" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "asset", isActive: false, symbol: "IRT", walletKind: "bank", walletName: "بانک سامان", name: "سامان غیرفعال" }), false);
  assert.equal(isDomesticTomanBankCash({ type: "liability", isActive: true, symbol: "IRT", walletKind: "bank", walletName: "بانک سامان", name: "بدهی بانکی" }), false);
});
