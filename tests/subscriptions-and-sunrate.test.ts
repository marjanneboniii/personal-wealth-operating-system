import assert from "node:assert/strict";
import test from "node:test";
import {
  PRESET_INTERMEDIARIES,
  PRESET_SUBSCRIPTION_SERVICES,
  SUBSCRIPTION_GROUP_NAME,
  SUNRATE_RESTRICTION_MESSAGE,
  addCycleMonths,
  canUseSunrateForTransaction,
  daysRemainingUntil,
  findPresetIntermediaryBySlug,
  findPresetServiceByName,
  findPresetServiceBySlug,
  isSubscriptionCategoryCode,
  isSunrateAccount,
} from "@/features/subscriptions/catalog";

test("Subscription group name and presets include requested Persian services", () => {
  assert.equal(SUBSCRIPTION_GROUP_NAME, "اشتراک‌ها و خدمات دیجیتال");

  const expectedSlugs = [
    "chatgpt-plus",
    "claude-pro",
    "claude-max",
    "claude-ultra",
    "google-ai-plus",
    "google-ai-pro",
    "google-ai-ultra",
    "grok",
    "x-premium",
    "netflix",
    "apple-music",
    "playstation",
  ];
  for (const slug of expectedSlugs) {
    const svc = findPresetServiceBySlug(slug);
    assert.ok(svc, `missing preset service: ${slug}`);
    assert.ok(svc.nameFa.length > 0);
    assert.equal(findPresetServiceByName(svc.nameFa)?.slug, slug);
  }
  assert.ok(PRESET_SUBSCRIPTION_SERVICES.length >= expectedSlugs.length);
});

test("Preset intermediaries include جمینو شاپ (mygemino.ir) and ایرانیکارت", () => {
  const gemino = findPresetIntermediaryBySlug("gemino-shop");
  assert.ok(gemino);
  assert.equal(gemino.nameFa, "جمینو شاپ");
  assert.equal(gemino.websiteUrl, "https://mygemino.ir");

  const iranicard = findPresetIntermediaryBySlug("iranicard");
  assert.ok(iranicard);
  assert.equal(iranicard.nameFa, "ایرانیکارت");
  assert.ok(PRESET_INTERMEDIARIES.length >= 2);
});

test("isSunrateAccount detects Sunrate via bankName, walletName, or Persian/Latin name", () => {
  assert.equal(isSunrateAccount({ bankName: "سان‌رایت" }), true);
  assert.equal(isSunrateAccount({ bankName: "Sunrate" }), true);
  assert.equal(isSunrateAccount({ walletName: "Sunrate Virtual Card" }), true);
  assert.equal(isSunrateAccount({ name: "کارت مجازی سان رایت" }), true);
  assert.equal(isSunrateAccount({ bankName: "ملت", name: "حساب اصلی" }), false);
  assert.equal(isSunrateAccount(null), false);
});

test("isSubscriptionCategoryCode allows subscription leaves and excludes daily bills/other", () => {
  for (const code of ["COM-SUB", "COM-AI", "COM-SOFTWARE", "COM-CLOUD", "COM-NEWS"]) {
    assert.equal(isSubscriptionCategoryCode(code), true, `${code} should be eligible`);
  }
  assert.equal(isSubscriptionCategoryCode("SUB-CUSTOM"), true);
  assert.equal(isSubscriptionCategoryCode("ANY", "SUB"), true);

  for (const excluded of ["COM-MOBILE", "COM-INTERNET", "COM-OTHER", "FOOD-REST", "UTIL-ELEC", "HEALTH-MED"]) {
    assert.equal(isSubscriptionCategoryCode(excluded), false, `${excluded} should be excluded`);
  }
});

test("canUseSunrateForTransaction restricts Sunrate to subscription expenses only", () => {
  assert.equal(
    canUseSunrateForTransaction({ type: "expense", categoryCode: "COM-SUB" }),
    true,
  );
  assert.equal(
    canUseSunrateForTransaction({ type: "expense", categoryCode: "COM-AI" }),
    true,
  );
  assert.equal(
    canUseSunrateForTransaction({ type: "expense", categoryCode: "COM-MOBILE" }),
    false,
  );
  assert.equal(
    canUseSunrateForTransaction({ type: "expense", categoryCode: "FOOD-REST" }),
    false,
  );
  for (const blockedType of ["income", "debt_repayment", "buy", "sell"]) {
    assert.equal(
      canUseSunrateForTransaction({ type: blockedType, categoryCode: "COM-SUB" }),
      false,
      `${blockedType} must be disallowed for Sunrate`,
    );
  }
  assert.ok(SUNRATE_RESTRICTION_MESSAGE.includes("در اپلیکیشن"));
});

test("addCycleMonths and daysRemainingUntil compute renewal dates accurately in UTC", () => {
  assert.equal(addCycleMonths("2026-01-15", "monthly"), "2026-02-15");
  assert.equal(addCycleMonths("2026-01-15", "quarterly"), "2026-04-15");
  assert.equal(addCycleMonths("2026-01-15", "annual"), "2027-01-15");

  assert.equal(daysRemainingUntil("2026-12-31", "2026-12-28"), 3);
  assert.equal(daysRemainingUntil("2026-12-25", "2026-12-28"), -3);
  assert.equal(daysRemainingUntil(null, "2026-12-28"), null);
});
