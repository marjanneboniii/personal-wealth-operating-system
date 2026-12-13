import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPeriodFinancialReport, parseReportPeriod } from "../src/features/ledger/periodReport";
import type { TxRow } from "../src/features/ledger/queries";

function makeExpense(id: string, entryDate: string, toman: string, bank: string, category: string, parent: string): TxRow {
  return {
    id,
    entryDate,
    type: "expense",
    description: `${category}`,
    status: "posted",
    source: "manual",
    categoryName: category,
    categoryParentName: parent,
    categoryCode: "5100",
    categoryParentCode: "5000",
    categoryNonCash: false,
    reviewed: true,
    tags: [],
    fxIrtAmount: toman,
    lines: [
      { account: "هزینه متفرقه", accountType: "expense", symbol: "IRT", decimals: 0, quantity: toman, baseValue: "10", memo: null },
      { account: bank, accountType: "asset", symbol: "IRT", decimals: 0, quantity: `-${toman}`, baseValue: "-10", memo: null },
    ],
  };
}

function makeIncome(id: string, entryDate: string, toman: string, bank: string): TxRow {
  return {
    id,
    entryDate,
    type: "income",
    description: "درآمد ماهانه",
    status: "posted",
    source: "manual",
    categoryName: "حقوق",
    categoryParentName: "درآمد",
    categoryCode: "4100",
    categoryParentCode: "4000",
    categoryNonCash: false,
    reviewed: true,
    tags: [],
    fxIrtAmount: toman,
    lines: [
      { account: bank, accountType: "asset", symbol: "IRT", decimals: 0, quantity: toman, baseValue: "50", memo: null },
      { account: "درآمد", accountType: "income", symbol: "IRT", decimals: 0, quantity: `-${toman}`, baseValue: "-50", memo: null },
    ],
  };
}

test("parseReportPeriod supports 1m, 3m, 6m, 9m and 12m", () => {
  assert.equal(parseReportPeriod(undefined), 1);
  assert.equal(parseReportPeriod("3"), 3);
  assert.equal(parseReportPeriod("6m"), 6);
  assert.equal(parseReportPeriod("9"), 9);
  assert.equal(parseReportPeriod("12m"), 12);
});

test("buildPeriodFinancialReport detects decreasing expense trajectory and bank/stablecoin engineering", () => {
  // 1405-07 (Mehr): 2026-09-23..2026-10-22
  // 1405-08 (Aban): 2026-10-23..2026-11-21
  // 1405-09 (Azar): 2026-11-22..2026-12-21
  const txs: TxRow[] = [
    makeIncome("inc-1", "2026-10-01", "20000000", "بانک سامان"),
    makeExpense("exp-1", "2026-10-05", "10000000", "بانک شهر", "مرغ", "خوراک"),
    makeExpense("exp-2", "2026-11-05", "6000000", "بانک شهر", "مرغ", "خوراک"),
    makeExpense("exp-3", "2026-12-05", "3000000", "بانک سامان", "دارو", "سلامت"),
    {
      id: "fx-1",
      entryDate: "2026-12-06",
      type: "fx",
      description: "فروش ۱۰۰ تتر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "10000000",
      lines: [
        { account: "تتر - بیت‌پین", accountType: "asset", symbol: "USDT", decimals: 2, quantity: "-100", baseValue: "-100", memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "10000000", baseValue: "100", memo: null },
      ],
    },
    {
      id: "tr-1",
      entryDate: "2026-12-07",
      type: "transfer",
      description: "انتقال از تومان - بیت‌پین به بانک شهر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "9950000",
      lines: [
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-10000000", baseValue: "-100", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "9950000", baseValue: "99.5", memo: null },
        { account: "کارمزد بانکی", accountType: "expense", symbol: "IRT", decimals: 0, quantity: "50000", baseValue: "0.5", memo: null },
      ],
    },
  ];

  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 9 }, 3, "100000");
  assert.equal(report.periodMonths, 3);
  assert.equal(report.monthlySeries.length, 3);
  assert.equal(report.expenseTrajectory.direction, "decreasing");
  assert.equal(report.expenseTrajectory.decreasingCategories[0]?.name, "خوراک");
  assert.equal(report.bankEngineering.accounts.length, 2);
  assert.equal(report.stablecoinEngineering.totalTomanOut, "10000000");
  assert.equal(report.stablecoinEngineering.totalBankNetToman, "9950000");
  assert.equal(report.stablecoinEngineering.totalTransferFeeToman, "50000");
  assert.equal(report.stablecoinEngineering.byMonth.length, 3);
  assert.equal(report.fxMacroEngineering.byMonth.length, 3);
  assert.equal(report.fxMacroEngineering.totalIncomeUsd, "50.00");
  assert.equal(report.fxMacroEngineering.totalExpenseUsd, "30.00");
  assert.ok(report.fxMacroEngineering.expenseCoveragePct !== null);
});

test("buildPeriodFinancialReport computes Tether FX price decomposition & stablecoin purpose attribution", () => {
  // 1405-08 (Aban): 2026-10-23..2026-11-21
  // 1405-09 (Azar): 2026-11-22..2026-12-21
  const txs: TxRow[] = [
    makeIncome("inc-1", "2026-11-01", "10000000", "بانک سامان"),
    // Aban: 100 USD expense = 6,000,000 IRT (rate ~60,000)
    {
      id: "exp-aban",
      entryDate: "2026-11-05",
      type: "expense",
      description: "خرید خوراک",
      status: "posted",
      source: "manual",
      categoryName: "خوراک",
      categoryParentName: "خوراک",
      categoryCode: "5100",
      categoryParentCode: "5000",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "6000000",
      lines: [
        { account: "خوراک", accountType: "expense", symbol: "IRT", decimals: 0, quantity: "6000000", baseValue: "100", memo: null },
        { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-6000000", baseValue: "-100", memo: null },
      ],
    },
    // Azar: 100 USD expense = 10,000,000 IRT (rate ~100,000) -> pure FX inflation!
    {
      id: "exp-azar",
      entryDate: "2026-12-05",
      type: "expense",
      description: "خرید خوراک",
      status: "posted",
      source: "manual",
      categoryName: "خوراک",
      categoryParentName: "خوراک",
      categoryCode: "5100",
      categoryParentCode: "5000",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "10000000",
      lines: [
        { account: "خوراک", accountType: "expense", symbol: "IRT", decimals: 0, quantity: "10000000", baseValue: "100", memo: null },
        { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-10000000", baseValue: "-100", memo: null },
      ],
    },
    // Stablecoin sell explicitly for budget in Azar
    {
      id: "fx-budget",
      entryDate: "2026-12-06",
      type: "fx",
      description: "فروش ۵۰ تتر برای تأمین بودجه «خرید جاروبرقی»",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "5000000",
      lines: [
        { account: "تتر - بیت‌پین", accountType: "asset", symbol: "USDT", decimals: 2, quantity: "-50", baseValue: "-50", memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "5000000", baseValue: "50", memo: null },
      ],
    },
    // Stablecoin sell for general operating expenses in Aban
    {
      id: "fx-op",
      entryDate: "2026-11-06",
      type: "fx",
      description: "فروش ۲۰ تتر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "1200000",
      lines: [
        { account: "تتر - بیت‌پین", accountType: "asset", symbol: "USDT", decimals: 2, quantity: "-20", baseValue: "-20", memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "1200000", baseValue: "20", memo: null },
      ],
    },
  ];

  // Aban+Azar -> use 3m ending Azar (1405-07, 1405-08, 1405-09) with current rate 110,000
  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 9 }, 3, "110000");
  assert.ok(report.fxMacroEngineering.tetherGrowthPct !== null && report.fxMacroEngineering.tetherGrowthPct > 0);
  assert.equal(report.fxMacroEngineering.totalExpenseUsd, "200.00");
  assert.ok(report.fxMacroEngineering.fxPriceEffectToman !== null && Number(report.fxMacroEngineering.fxPriceEffectToman) > 0);
  assert.equal(report.stablecoinEngineering.liquidationTrend, "increasing");
  assert.equal(report.stablecoinEngineering.purposeTotals.budgetToman, "5000000");
  assert.equal(report.stablecoinEngineering.purposeTotals.operatingToman, "1200000");
});

test("buildPeriodFinancialReport computes runway, tether stress tests, realized P&L, and group purchasing power", () => {
  // 1405-08 (Aban): 2026-10-23..2026-11-21
  // 1405-09 (Azar): 2026-11-22..2026-12-21
  const txs: TxRow[] = [
    // Mehr (first half): خوراک 50 USD = 3,000,000 IRT (unit rate 60k); تفریح 50 USD = 3,000,000 IRT
    {
      id: "exp-food-1",
      entryDate: "2026-10-05",
      type: "expense",
      description: "خوراک مهر",
      status: "posted",
      source: "manual",
      categoryName: "مرغ",
      categoryParentName: "خوراک",
      categoryCode: "5101",
      categoryParentCode: "5100",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "3000000",
      lines: [
        { account: "خوراک", accountType: "expense", symbol: "IRT", decimals: 0, quantity: "3000000", baseValue: "50", memo: null },
        { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-3000000", baseValue: "-50", memo: null },
      ],
    },
    {
      id: "exp-fun-1",
      entryDate: "2026-10-08",
      type: "expense",
      description: "تفریح مهر",
      status: "posted",
      source: "manual",
      categoryName: "کافه",
      categoryParentName: "تفریح",
      categoryCode: "5201",
      categoryParentCode: "5200",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "3000000",
      lines: [
        { account: "تفریح", accountType: "expense", symbol: "IRT", decimals: 0, quantity: "3000000", baseValue: "50", memo: null },
        { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-3000000", baseValue: "-50", memo: null },
      ],
    },
    // Second half (2 months): خوراک 100 USD = 10,000,000 IRT (50 USD/mo avg, unit rate 100k -> price_inflation!)
    // تفریح reduced to 10 USD = 1,000,000 IRT (5 USD/mo avg -> reduced_consumption!)
    {
      id: "exp-food-2",
      entryDate: "2026-12-05",
      type: "expense",
      description: "خوراک آذر",
      status: "posted",
      source: "manual",
      categoryName: "مرغ",
      categoryParentName: "خوراک",
      categoryCode: "5101",
      categoryParentCode: "5100",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "10000000",
      lines: [
        { account: "خوراک", accountType: "expense", symbol: "IRT", decimals: 0, quantity: "10000000", baseValue: "100", memo: null },
        { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-10000000", baseValue: "-100", memo: null },
      ],
    },
    {
      id: "exp-fun-2",
      entryDate: "2026-12-08",
      type: "expense",
      description: "تفریح آذر",
      status: "posted",
      source: "manual",
      categoryName: "کافه",
      categoryParentName: "تفریح",
      categoryCode: "5201",
      categoryParentCode: "5200",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "1000000",
      lines: [
        { account: "تفریح", accountType: "expense", symbol: "IRT", decimals: 0, quantity: "1000000", baseValue: "10", memo: null },
        { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-1000000", baseValue: "-10", memo: null },
      ],
    },
  ];

  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 9 }, 3, "100000", {
    liquidToman: "24000000",
    realizedStablecoinPnlToman: "1500000",
    fxHistory: [
      { effectiveDate: "2026-11-01", rate: "60000" },
      { effectiveDate: "2026-12-10", rate: "100000" },
    ],
  });

  assert.equal(report.fxMacroEngineering.hasActiveIncome, false);
  assert.ok(report.fxMacroEngineering.runwayMonths !== null && report.fxMacroEngineering.runwayMonths > 0);
  assert.ok(report.fxMacroEngineering.stress20ExtraMonthlyToman !== null && Number(report.fxMacroEngineering.stress20ExtraMonthlyToman) > 0);
  assert.ok(report.fxMacroEngineering.stress40ExtraMonthlyToman !== null && Number(report.fxMacroEngineering.stress40ExtraMonthlyToman) > 0);
  assert.equal(report.stablecoinEngineering.realizedPnlToman, "1500000");
  assert.equal(report.groupPurchasingPower.hasComparison, true);
  assert.ok(report.groupPurchasingPower.priceInflationGroups.some((g) => g.name === "خوراک"));
  assert.ok(report.groupPurchasingPower.reducedConsumptionGroups.some((g) => g.name === "تفریح"));
});

test("buildPeriodFinancialReport keeps byMonth bankNetToman, totalBankNetToman, and purposeTotals strictly consistent across split and cross-month transfers", () => {
  // 1405-06 (Shahrivar): 2026-08-23..2026-09-22 -> 1405-06-28 = 2026-09-19
  // 1405-07 (Mehr): 2026-09-23..2026-10-22
  const txs: TxRow[] = [
    // Sale on 28 Shahrivar: 109 USDT -> 24,938,110 IRT in Bitpin
    {
      id: "fx-shahrivar",
      entryDate: "2026-09-19",
      type: "fx",
      description: "فروش ۱۰۹ تتر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "24938110",
      lines: [
        { account: "تتر - بیت‌پین", accountType: "asset", symbol: "USDT", decimals: 2, quantity: "-109", baseValue: "-109", memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "24938110", baseValue: "109", memo: null },
      ],
    },
    // Split transfer 1 in Shahrivar
    {
      id: "tr-shahrivar-1",
      entryDate: "2026-09-19",
      type: "transfer",
      description: "انتقال به بانک شهر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "13788310",
      lines: [
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-13788310", baseValue: "-60", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "13788310", baseValue: "60", memo: null },
      ],
    },
    // Split transfer 2 crosses into Mehr (1405-07-02 = 2026-09-24) with a 50k fee
    {
      id: "tr-mehr-2",
      entryDate: "2026-09-24",
      type: "transfer",
      description: "انتقال به بانک سامان",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "11099800",
      lines: [
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-11149800", baseValue: "-49", memo: null },
        { account: "بانک سامان", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "11099800", baseValue: "48.8", memo: null },
      ],
    },
    // Mehr sale (100 USDT -> 26,000,000 IRT), withdrawn to بانک شهر (25,900,000 net)
    {
      id: "fx-mehr",
      entryDate: "2026-10-05",
      type: "fx",
      description: "فروش ۱۰۰ تتر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "26000000",
      lines: [
        { account: "تتر - بیت‌پین", accountType: "asset", symbol: "USDT", decimals: 2, quantity: "-100", baseValue: "-100", memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "26000000", baseValue: "100", memo: null },
      ],
    },
    {
      id: "tr-mehr-3",
      entryDate: "2026-10-06",
      type: "transfer",
      description: "انتقال به بانک شهر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "25900000",
      lines: [
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-26000000", baseValue: "-100", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "25900000", baseValue: "99.6", memo: null },
      ],
    },
    makeExpense("exp-mehr", "2026-10-10", "10000000", "بانک شهر", "خوراک", "خوراک"),
  ];

  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 7 }, 3, "260000");
  const st = report.stablecoinEngineering;
  const sumMonthlyBankNet = st.byMonth.reduce((s, m) => s + Number(m.bankNetToman), 0);
  const sumPurposes =
    Number(st.purposeTotals.operatingToman) +
    Number(st.purposeTotals.debtToman) +
    Number(st.purposeTotals.budgetToman) +
    Number(st.purposeTotals.reserveToman);

  assert.equal(st.byMonth[1].bankNetToman, String(13788310 + 11099800));
  assert.equal(st.byMonth[2].bankNetToman, "25900000");
  assert.equal(Number(st.totalBankNetToman), sumMonthlyBankNet);
  assert.equal(sumPurposes, Number(st.totalBankNetToman));
});

test("buildPeriodFinancialReport carries unspent stablecoin bank reserve into subsequent months to fund installments", () => {
  // 1405-06 (Shahrivar): 2026-08-23..2026-09-22
  // 1405-07 (Mehr):      2026-09-23..2026-10-22
  // 1405-08 (Aban):      2026-10-23..2026-11-21
  const makeDebt = (id: string, entryDate: string, toman: string, bank: string): TxRow => ({
    id,
    entryDate,
    type: "debt_repayment",
    description: "پرداخت قسط",
    status: "posted",
    source: "manual",
    categoryName: "اقساط",
    categoryParentName: "بدهی",
    categoryCode: "2100",
    categoryParentCode: "2000",
    categoryNonCash: false,
    reviewed: true,
    tags: [],
    fxIrtAmount: toman,
    lines: [
      { account: "بدهی قسطی", accountType: "liability", symbol: "IRT", decimals: 0, quantity: toman, baseValue: "10", memo: null },
      { account: bank, accountType: "asset", symbol: "IRT", decimals: 0, quantity: `-${toman}`, baseValue: "-10", memo: null },
    ],
  });

  const makeSaleAndTransfer = (suffix: string, entryDate: string, usdt: string, irt: string): TxRow[] => [
    {
      id: `fx-${suffix}`,
      entryDate,
      type: "fx",
      description: `فروش ${usdt} تتر`,
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: irt,
      lines: [
        { account: "تتر - بیت‌پین", accountType: "asset", symbol: "USDT", decimals: 2, quantity: `-${usdt}`, baseValue: `-${usdt}`, memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: irt, baseValue: usdt, memo: null },
      ],
    },
    {
      id: `tr-${suffix}`,
      entryDate,
      type: "transfer",
      description: "انتقال به بانک شهر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: irt,
      lines: [
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: `-${irt}`, baseValue: `-${usdt}`, memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: irt, baseValue: usdt, memo: null },
      ],
    },
  ];

  const txs: TxRow[] = [
    // Shahrivar: 24,938,110 bankNet, 909,090 debt -> 24,029,020 reserve
    ...makeSaleAndTransfer("shahrivar", "2026-09-10", "109", "24938110"),
    makeDebt("debt-shahrivar", "2026-09-15", "909090", "بانک شهر"),
    // Mehr: 39,759,774 bankNet, 12,209,090 debt, 18,476,481 expense -> +9,074,203 => 33,103,223 cumulative reserve
    ...makeSaleAndTransfer("mehr", "2026-10-05", "150", "39759774"),
    makeDebt("debt-mehr", "2026-10-10", "12209090", "بانک شهر"),
    makeExpense("exp-mehr", "2026-10-12", "18476481", "بانک شهر", "خوراک", "خوراک"),
    // Aban: 20,153,196 bankNet + 33,103,223 carryover = 53,256,419 pool -> covers full 41,300,000 debt + 11,000,000 expense, leaving 956,419 reserve
    ...makeSaleAndTransfer("aban", "2026-11-05", "75", "20153196"),
    makeDebt("debt-aban", "2026-11-10", "41300000", "بانک شهر"),
    makeExpense("exp-aban", "2026-11-12", "11000000", "بانک شهر", "خوراک", "خوراک"),
  ];

  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 8 }, 3, "268000");
  const st = report.stablecoinEngineering;

  assert.equal(st.byMonth[0].purpose.debtToman, "909090");
  assert.equal(st.byMonth[0].purpose.reserveToman, "24029020");

  assert.equal(st.byMonth[1].purpose.debtToman, "12209090");
  assert.equal(st.byMonth[1].purpose.operatingToman, "18476481");
  assert.equal(st.byMonth[1].purpose.reserveToman, "33103223");

  assert.equal(st.byMonth[2].purpose.debtToman, "41300000");
  assert.equal(st.byMonth[2].purpose.operatingToman, "11000000");
  assert.equal(st.byMonth[2].purpose.reserveToman, "956419");

  assert.equal(st.purposeTotals.reserveToman, "956419");
  const sumPurposes =
    Number(st.purposeTotals.operatingToman) +
    Number(st.purposeTotals.debtToman) +
    Number(st.purposeTotals.budgetToman) +
    Number(st.purposeTotals.reserveToman);
  assert.equal(sumPurposes, Number(st.totalBankNetToman));
});

test("buildPeriodFinancialReport attributes early-paid installments to their dueDate month within the window", () => {
  // 1405-06 (Shahrivar): 2026-08-23..2026-09-22
  // 1405-07 (Mehr):      2026-09-23..2026-10-22
  // 1405-08 (Aban):      2026-10-23..2026-11-21
  const txs: TxRow[] = [
    // Shahrivar stablecoin sale -> 24,938,110 bankNet
    {
      id: "fx-sh",
      entryDate: "2026-09-19",
      type: "fx",
      description: "فروش ۱۰۹ تتر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "24938110",
      lines: [
        { account: "تتر - بیت‌پین", accountType: "asset", symbol: "USDT", decimals: 2, quantity: "-109", baseValue: "-109", memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "24938110", baseValue: "109", memo: null },
      ],
    },
    {
      id: "tr-sh",
      entryDate: "2026-09-19",
      type: "transfer",
      description: "انتقال به بانک شهر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "24938110",
      lines: [
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-24938110", baseValue: "-109", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "24938110", baseValue: "109", memo: null },
      ],
    },
    // Insurance #1 paid on 28 Shahrivar (2026-09-19) for 1 Mehr (2026-09-23)
    {
      id: "debt-ins-1",
      entryDate: "2026-09-19",
      installmentDueDate: "2026-09-23",
      type: "debt_repayment",
      description: "بیمه شخص ثالث ۱",
      status: "posted",
      source: "manual",
      categoryName: "اقساط",
      categoryParentName: "بدهی",
      categoryCode: "2100",
      categoryParentCode: "2000",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "909090",
      lines: [
        { account: "بدهی قسطی", accountType: "liability", symbol: "IRT", decimals: 0, quantity: "909090", baseValue: "4", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-909090", baseValue: "-4", memo: null },
      ],
    },
    // Insurance #2 paid on 30 Mehr (2026-10-22) for 1 Aban (2026-10-23)
    {
      id: "debt-ins-2",
      entryDate: "2026-10-22",
      installmentDueDate: "2026-10-23",
      type: "debt_repayment",
      description: "بیمه شخص ثالث ۲",
      status: "posted",
      source: "manual",
      categoryName: "اقساط",
      categoryParentName: "بدهی",
      categoryCode: "2100",
      categoryParentCode: "2000",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "909090",
      lines: [
        { account: "بدهی قسطی", accountType: "liability", symbol: "IRT", decimals: 0, quantity: "909090", baseValue: "4", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-909090", baseValue: "-4", memo: null },
      ],
    },
  ];

  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 8 }, 3, "268000");
  const st = report.stablecoinEngineering;

  // Shahrivar has 0 debt (early payment belongs to Mehr)
  assert.equal(report.monthlySeries[0].debtPaid, "0");
  assert.equal(st.byMonth[0].purpose.debtToman, "0");
  assert.equal(st.byMonth[0].purpose.reserveToman, "24938110");

  // Mehr gets Insurance #1 (due 1 Mehr)
  assert.equal(report.monthlySeries[1].debtPaid, "909090");
  assert.equal(st.byMonth[1].purpose.debtToman, "909090");
  assert.equal(st.byMonth[1].purpose.reserveToman, String(24938110 - 909090));

  // Aban gets Insurance #2 (due 1 Aban)
  assert.equal(report.monthlySeries[2].debtPaid, "909090");
  assert.equal(st.byMonth[2].purpose.debtToman, "909090");
  assert.equal(st.byMonth[2].purpose.reserveToman, String(24938110 - 909090 - 909090));
});

test("buildPeriodFinancialReport prioritizes full debt/installment coverage over operating when pool < total outflows", () => {
  // 1405-08 (Aban): 2026-10-23..2026-11-21
  // Stablecoin bankNet = 54,165,509; debt = 42,209,090; operating = 16,381,871 (total outflows = 58,590,961 > pool)
  const txs: TxRow[] = [
    {
      id: "fx-ab",
      entryDate: "2026-10-28",
      type: "fx",
      description: "فروش تتر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "54165509",
      lines: [
        { account: "تتر - بیت‌پین", accountType: "asset", symbol: "USDT", decimals: 2, quantity: "-200", baseValue: "-200", memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "54165509", baseValue: "200", memo: null },
      ],
    },
    {
      id: "tr-ab",
      entryDate: "2026-10-28",
      type: "transfer",
      description: "انتقال به بانک شهر",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "54165509",
      lines: [
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-54165509", baseValue: "-200", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "54165509", baseValue: "200", memo: null },
      ],
    },
    {
      id: "debt-ab",
      entryDate: "2026-10-30",
      type: "debt_repayment",
      description: "اقساط آبان",
      status: "posted",
      source: "manual",
      categoryName: "اقساط",
      categoryParentName: "بدهی",
      categoryCode: "2100",
      categoryParentCode: "2000",
      categoryNonCash: false,
      reviewed: true,
      tags: [],
      fxIrtAmount: "42209090",
      lines: [
        { account: "بدهی قسطی", accountType: "liability", symbol: "IRT", decimals: 0, quantity: "42209090", baseValue: "155", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-42209090", baseValue: "-155", memo: null },
      ],
    },
    makeExpense("exp-ab", "2026-11-05", "16381871", "بانک شهر", "خوراک", "خوراک"),
  ];

  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 8 }, 1, "270000");
  const p = report.stablecoinEngineering.byMonth[0].purpose;
  assert.equal(p.debtToman, "42209090");
  assert.equal(p.operatingToman, String(54165509 - 42209090));
  assert.equal(p.reserveToman, "0");
});

test("buildPeriodFinancialReport caps direct budgetToman at actual plannedPurchase and keeps remainder in reserve", () => {
  // 1405-09 (Azar): 2026-11-22..2026-12-21
  // FX sale for budget yields 59,257,679 in bank, actual planned purchase is 55,000,000 -> 4,257,679 remains in reserve
  const txs: TxRow[] = [
    {
      id: "fx-vac",
      entryDate: "2026-12-02",
      type: "fx",
      description: "فروش 199.80 USDC برای تأمین بودجه «خرید جاروبرقی»",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "59262179",
      lines: [
        { account: "یو اس دی سی - بیت‌پین", accountType: "asset", symbol: "USDC", decimals: 2, quantity: "-199.8", baseValue: "-199.8", memo: null },
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "59262179", baseValue: "199.8", memo: null },
      ],
    },
    {
      id: "tr-vac",
      entryDate: "2026-12-02",
      type: "transfer",
      description: "برداشت از صرافی به بانک برای بودجه «خرید جاروبرقی»",
      status: "posted",
      source: "manual",
      categoryName: null,
      categoryParentName: null,
      reviewed: true,
      tags: [],
      fxIrtAmount: "59257679",
      lines: [
        { account: "تومان - بیت‌پین", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-59262179", baseValue: "-199.8", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "59257679", baseValue: "199.78", memo: null },
      ],
    },
    {
      id: "exp-vac",
      entryDate: "2026-12-03",
      type: "expense",
      description: "خرید جاروبرقی",
      status: "posted",
      source: "manual",
      categoryName: "لوازم خانگی",
      categoryParentName: "خانه",
      categoryCode: "5301",
      categoryParentCode: "5300",
      categoryNonCash: false,
      isPlannedPurchase: true,
      reviewed: true,
      tags: [],
      fxIrtAmount: "55000000",
      lines: [
        { account: "لوازم خانگی", accountType: "expense", symbol: "IRT", decimals: 0, quantity: "55000000", baseValue: "185", memo: null },
        { account: "بانک شهر", accountType: "asset", symbol: "IRT", decimals: 0, quantity: "-55000000", baseValue: "-185", memo: null },
      ],
    },
  ];

  const report = buildPeriodFinancialReport(txs, { y: 1405, m: 9 }, 1, "296000");
  const p = report.stablecoinEngineering.byMonth[0].purpose;
  assert.equal(p.budgetToman, "55000000");
  assert.equal(p.reserveToman, "4257679");
  assert.equal(report.stablecoinEngineering.purposeTotals.budgetToman, "55000000");
  assert.equal(report.stablecoinEngineering.purposeTotals.reserveToman, "4257679");
});




