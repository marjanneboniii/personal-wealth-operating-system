import { normalizeBankName } from "@/features/bankImport/matching";
import { normalizeBankText } from "@/features/bankImport/parser";

export type SetupBankCategory =
  | "ir_bank"
  | "intl_bank"
  | "payment_institution"
  | "intl_card"
  | "intl_service";

/** `foreign`: a foreign account, card or payment service — held in its own currency (default USD). */
export type SetupBankOption = {
  name: string;
  /** Label shown inside the bank/payment picker when different from the account list name. */
  optionLabel?: string;
  value: string;
  logo: string;
  /** Optional smaller payment-network badge logo (e.g. Visa badge on Sunrate virtual card). */
  networkLogo?: string;
  category: SetupBankCategory;
  foreign: boolean;
  currency?: string;
};

// The institutions in the supplied reference, in display order. Bitcoin is
// intentionally excluded: it belongs to the separate crypto holdings step.
const entries = [
  ["آبانک", "abank"],
  ["آمریکن اکسپرس", "american-express"],
  ["بانک آینده", "ayandeh"],
  ["بانک اقتصاد نوین", "eghtesad-novin"],
  ["بانک ایران زمین", "iran-zamin"],
  ["بانک ایران ونزوئلا", "iran-venezuela"],
  ["بانک پارسیان", "parsian"],
  ["بانک پاسارگاد", "pasargad"],
  ["بانک تجارت", "tejarat"],
  ["بانک توسعه تعاون", "tosee-taavon"],
  ["بانک توسعه صادرات ایران", "tosee-saderat"],
  ["بانک خاورمیانه", "khavar-mianeh"],
  ["بانک دی", "dey"],
  ["بانک رفاه کارگران", "refah"],
  ["بانک سامان", "saman"],
  ["بانک سپه", "sepah"],
  ["بانک سرمایه", "sarmayeh"],
  ["بانک سینا", "sina"],
  ["بانک شهر", "shahr"],
  ["بانک صادرات ایران", "saderat"],
  ["بانک صنعت و معدن", "sanat-madan"],
  ["بانک قرض‌الحسنه رسالت", "resalat"],
  ["بانک قرض‌الحسنه مهر ایران", "mehr-iran"],
  ["بانک کارآفرین", "karafarin"],
  ["بانک کشاورزی", "keshavarzi"],
  ["بانک گردشگری", "gardeshgari"],
  ["بانک مسکن", "maskan"],
  ["بانک ملت", "mellat"],
  ["بانک ملی ایران", "melli"],
  ["بانکینو", "bankino"],
  ["بلوبانک", "blubank"],
  ["پست بانک ایران", "postbank"],
  ["پی پال", "paypal"],
  ["تو بانک", "tobank"],
  ["زرین پال", "zarrinpal"],
  ["سان‌رایت", "sunrate"],
  ["فردا بانک", "farda"],
  ["مستر کارت", "mastercard"],
  ["موسسه اعتباری کاسپین", "caspian"],
  ["ویزا", "visa"],
  ["پایونیر", "payoneer"],
  ["وایز", "wise"],
  ["رولوت", "revolut"],
  ["بانک مسقط", "bank-muscat"],
  ["امارات ان‌بی‌دی", "emirates-nbd"],
  ["بانک الراجحی", "al-rajhi"],
  ["زراعت بانک", "ziraat-bank"],
  ["دویچه بانک", "deutsche-bank"],
  ["اچ‌اس‌بی‌سی", "hsbc"],
] as const;

// Foreign accounts, cards and payment services: their native currency is locked per institution.
const FOREIGN_CURRENCY: Record<string, string> = {
  "american-express": "USD",
  mastercard: "USD",
  paypal: "USD",
  sunrate: "USD",
  visa: "USD",
  payoneer: "USD",
  wise: "USD",
  revolut: "USD",
  "bank-muscat": "OMR",
  "emirates-nbd": "AED",
  "al-rajhi": "SAR",
  "ziraat-bank": "TRY",
  "deutsche-bank": "EUR",
  hsbc: "GBP",
};

const OPTION_LABEL: Record<string, string> = {
  sunrate: "کارت مجازی سان‌رایت",
};

const NETWORK_LOGO: Record<string, string> = {
  sunrate: "/icons/banks/visa.svg",
};

const INTL_BANK_SLUGS = new Set([
  "bank-muscat",
  "emirates-nbd",
  "al-rajhi",
  "ziraat-bank",
  "deutsche-bank",
  "hsbc",
]);

const PAYMENT_INSTITUTION_SLUGS = new Set(["sunrate"]);

const INTL_CARD_SLUGS = new Set(["visa", "mastercard", "american-express"]);

const INTL_SERVICE_SLUGS = new Set(["paypal", "payoneer", "wise", "revolut", "zarrinpal"]);

function categoryForSlug(slug: string): SetupBankCategory {
  if (PAYMENT_INSTITUTION_SLUGS.has(slug)) return "payment_institution";
  if (INTL_CARD_SLUGS.has(slug)) return "intl_card";
  if (INTL_SERVICE_SLUGS.has(slug)) return "intl_service";
  if (INTL_BANK_SLUGS.has(slug)) return "intl_bank";
  return "ir_bank";
}

const referenceLogos = new Set(["abank", "american-express", "paypal", "tobank", "farda", "mastercard"]);
const brandLogos = new Set([
  "sunrate",
  "visa",
  "payoneer",
  "wise",
  "revolut",
  "bank-muscat",
  "emirates-nbd",
  "al-rajhi",
  "ziraat-bank",
  "deutsche-bank",
  "hsbc",
]);

export const SETUP_BANKS: readonly SetupBankOption[] = entries.map(([name, slug]) => ({
  name,
  optionLabel: OPTION_LABEL[slug],
  value: normalizeBankName(name),
  foreign: slug in FOREIGN_CURRENCY,
  currency: FOREIGN_CURRENCY[slug] ?? "IRT",
  category: categoryForSlug(slug),
  logo: referenceLogos.has(slug)
    ? `/icons/banks/${slug}.png`
    : brandLogos.has(slug)
      ? `/icons/banks/${slug}.svg`
      : slug === "zarrinpal"
        ? `/ir-icons/payment-gateways/${slug}.svg`
        : `/ir-icons/banks/${slug}.svg`,
  networkLogo: NETWORK_LOGO[slug],
}));

/** True when the institution is a foreign account/card/payment service. */
export function isForeignSetupBank(bankName: string) {
  const value = normalizeBankName(bankName);
  return SETUP_BANKS.some((bank) => bank.foreign && bank.value === value);
}

/** Native ISO currency for a foreign bank/card (e.g. OMR, AED, SAR, TRY, EUR, GBP, USD), or null for Iranian banks. */
export function foreignBankCurrency(bankName: string): string | null {
  const value = normalizeBankName(bankName);
  const found = SETUP_BANKS.find((bank) => bank.foreign && bank.value === value);
  return found?.currency ?? null;
}

export function searchSetupBanks(query: string) {
  const normalized = normalizeBankText(query).replace(/\s/g, "").toLowerCase();
  if (!normalized) return [...SETUP_BANKS];
  return SETUP_BANKS.filter((bank) => {
    const baseMatch = normalizeBankText(bank.name).replace(/\s/g, "").toLowerCase().includes(normalized);
    const labelMatch = bank.optionLabel
      ? normalizeBankText(bank.optionLabel).replace(/\s/g, "").toLowerCase().includes(normalized)
      : false;
    return baseMatch || labelMatch;
  });
}

export function suggestedBankAccountName(bank: SetupBankOption, otherNames: string[]) {
  let name = bank.name;
  let suffix = 2;
  const used = new Set(otherNames.map(normalizeBankText));
  while (used.has(normalizeBankText(name))) name = `${bank.name} ${suffix++}`;
  return name;
}

export function isSuggestedBankAccountName(name: string, bank?: SetupBankOption) {
  if (!name.trim()) return true;
  if (!bank) return false;
  const normalized = normalizeBankText(name);
  return normalized === bank.name || (normalized.startsWith(`${bank.name} `) && /^\d+$/.test(normalized.slice(bank.name.length + 1)));
}

const CARD_OR_PAYMENT_SLUGS = new Set([
  "american-express",
  "mastercard",
  "paypal",
  "sunrate",
  "visa",
  "payoneer",
  "wise",
  "revolut",
  "zarrinpal",
]);

const CARD_OR_PAYMENT_VALUES = new Set(
  entries
    .filter(([, slug]) => CARD_OR_PAYMENT_SLUGS.has(slug))
    .map(([name]) => normalizeBankName(name)),
);

/** Match a bank, card, or payment service by name (tolerates trailing number suffixes like «ویزا ۲» or «کارت مجازی سان‌رایت»). */
export function findSetupBankByName(name: string | null | undefined): SetupBankOption | null {
  if (!name?.trim()) return null;
  const exact = normalizeBankName(name);
  // Explicit resilient match for Sunrate across spelling variants (سان‌رایت / سان رایت / سانرایت / sunrate).
  if (/sunrate|سان[\s‌]*رایت/i.test(exact)) {
    return SETUP_BANKS.find((bank) => bank.logo.endsWith("/sunrate.svg")) ?? null;
  }
  const direct = SETUP_BANKS.find(
    (bank) =>
      bank.value === exact ||
      (bank.optionLabel ? normalizeBankName(bank.optionLabel) === exact : false),
  );
  if (direct) return direct;
  const stripped = exact.replace(/\s+[0-9۰-۹]+$/, "").trim();
  if (stripped && stripped !== exact) {
    return (
      SETUP_BANKS.find(
        (bank) =>
          bank.value === stripped ||
          (bank.optionLabel ? normalizeBankName(bank.optionLabel) === stripped : false),
      ) ?? null
    );
  }
  return null;
}

/** Local official logo path for any bank, card, or payment service in SETUP_BANKS. */
export function setupBankLogoFor(name: string | null | undefined): string | null {
  return findSetupBankByName(name)?.logo ?? null;
}

/** Smaller payment-network logo badge (e.g. Visa logo on Sunrate virtual card). */
export function setupBankNetworkLogoFor(name: string | null | undefined): string | null {
  return findSetupBankByName(name)?.networkLogo ?? null;
}

/** True for cards, payment institutions, and payment services (Sunrate, Visa, Mastercard, PayPal, Wise, Revolut, Payoneer, Zarrinpal). */
export function isCardOrPaymentService(name: string | null | undefined): boolean {
  const found = findSetupBankByName(name);
  return found ? CARD_OR_PAYMENT_VALUES.has(found.value) : false;
}
