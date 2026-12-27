import { normalizeBankName } from "@/features/bankImport/matching";
import { normalizeBankText } from "@/features/bankImport/parser";

/** `foreign`: a foreign account, card or payment service — held in its own currency (default USD). */
export type SetupBankOption = {
  name: string;
  value: string;
  logo: string;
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

const referenceLogos = new Set(["abank", "american-express", "paypal", "tobank", "farda", "mastercard"]);
const brandLogos = new Set([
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
  value: normalizeBankName(name),
  foreign: slug in FOREIGN_CURRENCY,
  currency: FOREIGN_CURRENCY[slug] ?? "IRT",
  logo: referenceLogos.has(slug) ? `/icons/banks/${slug}.png`
    : brandLogos.has(slug) ? `/icons/banks/${slug}.svg`
    : slug === "zarrinpal" ? `/ir-icons/payment-gateways/${slug}.svg`
    : `/ir-icons/banks/${slug}.svg`,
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
  return SETUP_BANKS.filter((bank) => normalizeBankText(bank.name).replace(/\s/g, "").toLowerCase().includes(normalized));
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

/** Match a bank, card, or payment service by name (tolerates trailing number suffixes like «ویزا ۲»). */
export function findSetupBankByName(name: string | null | undefined): SetupBankOption | null {
  if (!name?.trim()) return null;
  const exact = normalizeBankName(name);
  const direct = SETUP_BANKS.find((bank) => bank.value === exact);
  if (direct) return direct;
  const stripped = exact.replace(/\s+[0-9۰-۹]+$/, "").trim();
  if (stripped && stripped !== exact) {
    return SETUP_BANKS.find((bank) => bank.value === stripped) ?? null;
  }
  return null;
}

/** Local official logo path for any bank, card, or payment service in SETUP_BANKS. */
export function setupBankLogoFor(name: string | null | undefined): string | null {
  return findSetupBankByName(name)?.logo ?? null;
}

/** True for cards and payment services (Visa, Mastercard, PayPal, Wise, Revolut, Payoneer, Zarrinpal). */
export function isCardOrPaymentService(name: string | null | undefined): boolean {
  const found = findSetupBankByName(name);
  return found ? CARD_OR_PAYMENT_VALUES.has(found.value) : false;
}
