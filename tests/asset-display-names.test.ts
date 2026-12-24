import assert from "node:assert/strict";
import { test } from "node:test";
import { displayAccountName } from "../src/lib/assetDisplay";
import { formatConciseTxDescription, localizeStablecoinsInText, moneyFlowLabel, plainAccountName } from "../src/lib/tx";
import { INFLATION_CATEGORY_SUGGESTIONS } from "../src/features/inflation/constants";

test("USDG legacy display names retain custom prefixes and normalize everywhere", () => {
  for (const name of ["Global Dollar", "گلوبال دلار", "USDG", "global dollar", "Global Dollar (USDG)"]) {
    assert.equal(displayAccountName(name), "دلار جهانی");
    assert.equal(plainAccountName(`کیف من · ${name}`), "کیف من · دلار جهانی");
  }
  assert.equal(displayAccountName("بانک ملت"), "بانک ملت");
  assert.equal(displayAccountName(displayAccountName("Global Dollar")), "دلار جهانی");
});

test("transaction descriptions and flows normalize legacy Persian and English USDC/USDG names", () => {
  assert.equal(
    localizeStablecoinsInText("انتقال یو اس دی سی: ربی والت ← بیت‌پین"),
    "انتقال یو اس دی کوین: ربی والت ← بیت‌پین",
  );
  assert.equal(
    localizeStablecoinsInText("خرید یو اس دی جی در ربی والت"),
    "خرید دلار جهانی در ربی والت",
  );
  assert.equal(
    formatConciseTxDescription("انتقال از ربی والت به بیت‌پین", "یو اس دی سی - ربی والت", "یو اس دی سی - بیت‌پین"),
    "انتقال یو اس دی کوین: ربی والت ← بیت‌پین",
  );
  assert.equal(
    moneyFlowLabel("یو اس دی جی - ربی والت", "یو اس دی سی - بیت‌پین"),
    "دلار جهانی - ربی والت ← یو اس دی کوین - بیت‌پین",
  );
});

test("inflation suggestions cover everyday services as well as groceries without duplicates", () => {
  const names = [...INFLATION_CATEGORY_SUGGESTIONS];
  assert.equal(new Set(names).size, names.length);
  for (const name of ["مسکن و اجاره", "قبوض و انرژی", "درمان و دارو", "آموزش", "حمل‌ونقل", "ارتباطات و اینترنت"]) assert.ok(names.includes(name as typeof names[number]));
});
