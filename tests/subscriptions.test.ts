import test from "node:test";
import assert from "node:assert/strict";
import {
  addCycleMonths,
  canUseSunrateForTransaction,
  daysRemainingUntil,
  isSubscriptionCategoryCode,
  isSunrateAccount,
  PRESET_INTERMEDIARIES,
  PRESET_SUBSCRIPTION_SERVICES,
} from "@/features/subscriptions/catalog";

test("preset subscription services use exact Persian spelling کلاد (never کلود)", () => {
  const names = PRESET_SUBSCRIPTION_SERVICES.map((s) => s.nameFa);
  assert.ok(names.includes("کلاد پرو پلن"));
  assert.ok(names.includes("کلاد مکس پلن"));
  assert.ok(names.includes("کلاد اولترا پلن"));
  for (const name of names) {
    assert.ok(!name.includes("کلود"), `Unexpected spelling کلود in: ${name}`);
  }
});

test("preset intermediaries include جمینو شاپ and ایرانیکارت", () => {
  const gemino = PRESET_INTERMEDIARIES.find((i) => i.slug === "gemino-shop");
  assert.ok(gemino);
  assert.equal(gemino.nameFa, "جمینو شاپ");
  assert.equal(gemino.websiteUrl, "https://mygemino.ir");

  const iranicard = PRESET_INTERMEDIARIES.find((i) => i.slug === "iranicard");
  assert.ok(iranicard);
  assert.equal(iranicard.nameFa, "ایرانیکارت");
});

test("isSubscriptionCategoryCode matches digital subscriptions and excludes unrelated expenses", () => {
  assert.equal(isSubscriptionCategoryCode("COM-SUB"), true);
  assert.equal(isSubscriptionCategoryCode("COM-AI"), true);
  assert.equal(isSubscriptionCategoryCode("COM-SOFTWARE"), true);
  assert.equal(isSubscriptionCategoryCode("COM-CLOUD"), true);
  assert.equal(isSubscriptionCategoryCode("COM-NEWS"), true);
  assert.equal(isSubscriptionCategoryCode("SUB-CUSTOM", "SUB"), true);

  assert.equal(isSubscriptionCategoryCode("COM-MOBILE"), false);
  assert.equal(isSubscriptionCategoryCode("COM-INTERNET"), false);
  assert.equal(isSubscriptionCategoryCode("COM-OTHER"), false);
  assert.equal(isSubscriptionCategoryCode("FOD-REST"), false);
  assert.equal(isSubscriptionCategoryCode("BIL-ELEC"), false);
  assert.equal(isSubscriptionCategoryCode("ENT-FUN"), false);
  assert.equal(isSubscriptionCategoryCode("HLT-DR"), false);
});

test("isSunrateAccount detects Sunrate virtual card accurately", () => {
  assert.equal(isSunrateAccount({ name: "کارت مجازی سان‌رایت", bankName: "سان‌رایت" }), true);
  assert.equal(isSunrateAccount({ name: "Sunrate USD Card" }), true);
  assert.equal(isSunrateAccount({ walletName: "سان رایت" }), true);
  assert.equal(isSunrateAccount({ name: "بانک ملت", bankName: "ملت" }), false);
  assert.equal(isSunrateAccount({ name: "صندوق نقدی" }), false);
});

test("canUseSunrateForTransaction enforces app-level restriction", () => {
  // Allowed: digital subscription expenses
  assert.equal(canUseSunrateForTransaction({ type: "expense", categoryCode: "COM-AI" }), true);
  assert.equal(canUseSunrateForTransaction({ type: "expense", categoryCode: "COM-SUB" }), true);
  assert.equal(canUseSunrateForTransaction({ type: "expense", categoryCode: "COM-CLOUD" }), true);

  // Denied: non-subscription expenses and other transaction types
  assert.equal(canUseSunrateForTransaction({ type: "expense", categoryCode: "FOD-REST" }), false);
  assert.equal(canUseSunrateForTransaction({ type: "expense", categoryCode: "BIL-ELEC" }), false);
  assert.equal(canUseSunrateForTransaction({ type: "expense", categoryCode: "COM-MOBILE" }), false);
  assert.equal(canUseSunrateForTransaction({ type: "income", categoryCode: "COM-SUB" }), false);
  assert.equal(canUseSunrateForTransaction({ type: "buy", categoryCode: "COM-SUB" }), false);
  assert.equal(canUseSunrateForTransaction({ type: "sell", categoryCode: "COM-SUB" }), false);
  assert.equal(canUseSunrateForTransaction({ type: "debt_repayment", categoryCode: "COM-SUB" }), false);
});

test("addCycleMonths and daysRemainingUntil compute renewal dates cleanly", () => {
  assert.equal(addCycleMonths("2026-01-15", "monthly"), "2026-02-15");
  assert.equal(addCycleMonths("2026-01-15", "quarterly"), "2026-04-15");
  assert.equal(addCycleMonths("2026-01-15", "annual"), "2027-01-15");

  assert.equal(daysRemainingUntil("2026-01-20", "2026-01-15"), 5);
  assert.equal(daysRemainingUntil("2026-01-10", "2026-01-15"), -5);
  assert.equal(daysRemainingUntil(null, "2026-01-15"), null);
});
