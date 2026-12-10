import type { LoanProviderType } from "./types";

export type SeedLoanProvider = {
  code: string;
  nameFa: string;
  shortNameFa: string;
  providerType: LoanProviderType;
  logoPath: string;
  brandColor: string;
  accentBg: string;
  officialWebsite: string | null;
  sortOrder: number;
};

export const SEED_LOAN_PROVIDERS: readonly SeedLoanProvider[] = [
  { code: "melli", nameFa: "بانک ملی ایران", shortNameFa: "ملی", providerType: "bank", logoPath: "/ir-icons/banks/melli.svg", brandColor: "#0c3558", accentBg: "#eef4f9", officialWebsite: null, sortOrder: 1 },
  { code: "mellat", nameFa: "بانک ملت", shortNameFa: "ملت", providerType: "bank", logoPath: "/ir-icons/banks/mellat.svg", brandColor: "#b91c1c", accentBg: "#fef2f2", officialWebsite: null, sortOrder: 2 },
  { code: "mehr-iran", nameFa: "بانک قرض‌الحسنه مهر ایران", shortNameFa: "مهر ایران", providerType: "bank", logoPath: "/ir-icons/banks/mehr-iran.svg", brandColor: "#0f766e", accentBg: "#f0fdfa", officialWebsite: null, sortOrder: 3 },
  { code: "resalat", nameFa: "بانک قرض‌الحسنه رسالت", shortNameFa: "رسالت", providerType: "bank", logoPath: "/ir-icons/banks/resalat.svg", brandColor: "#0369a1", accentBg: "#f0f9ff", officialWebsite: null, sortOrder: 4 },
  { code: "sepah", nameFa: "بانک سپه", shortNameFa: "سپه", providerType: "bank", logoPath: "/ir-icons/banks/sepah.svg", brandColor: "#b45309", accentBg: "#fffbeb", officialWebsite: null, sortOrder: 5 },
  { code: "saman", nameFa: "بانک سامان", shortNameFa: "سامان", providerType: "bank", logoPath: "/ir-icons/banks/saman.svg", brandColor: "#0284c7", accentBg: "#f0f9ff", officialWebsite: null, sortOrder: 6 },
  { code: "pasargad", nameFa: "بانک پاسارگاد", shortNameFa: "پاسارگاد", providerType: "bank", logoPath: "/ir-icons/banks/pasargad.svg", brandColor: "#a16207", accentBg: "#fefce8", officialWebsite: null, sortOrder: 7 },
  { code: "maskan", nameFa: "بانک مسکن", shortNameFa: "مسکن", providerType: "bank", logoPath: "/ir-icons/banks/maskan.svg", brandColor: "#c2410c", accentBg: "#fff7ed", officialWebsite: null, sortOrder: 8 },
  { code: "saderat", nameFa: "بانک صادرات ایران", shortNameFa: "صادرات", providerType: "bank", logoPath: "/ir-icons/banks/saderat.svg", brandColor: "#1d4ed8", accentBg: "#eff6ff", officialWebsite: null, sortOrder: 9 },
  { code: "tejarat", nameFa: "بانک تجارت", shortNameFa: "تجارت", providerType: "bank", logoPath: "/ir-icons/banks/tejarat.svg", brandColor: "#1e40af", accentBg: "#eff6ff", officialWebsite: null, sortOrder: 10 },
  { code: "refah", nameFa: "بانک رفاه کارگران", shortNameFa: "رفاه کارگران", providerType: "bank", logoPath: "/ir-icons/banks/refah.svg", brandColor: "#15803d", accentBg: "#f0fdf4", officialWebsite: null, sortOrder: 11 },
  { code: "keshavarzi", nameFa: "بانک کشاورزی", shortNameFa: "کشاورزی", providerType: "bank", logoPath: "/ir-icons/banks/keshavarzi.svg", brandColor: "#166534", accentBg: "#f0fdf4", officialWebsite: null, sortOrder: 12 },
  { code: "shahr", nameFa: "بانک شهر", shortNameFa: "شهر", providerType: "bank", logoPath: "/ir-icons/banks/shahr.svg", brandColor: "#b91c1c", accentBg: "#fef2f2", officialWebsite: null, sortOrder: 13 },
  { code: "parsian", nameFa: "بانک پارسیان", shortNameFa: "پارسیان", providerType: "bank", logoPath: "/ir-icons/banks/parsian.svg", brandColor: "#9a3412", accentBg: "#fff7ed", officialWebsite: null, sortOrder: 14 },
  { code: "sina", nameFa: "بانک سینا", shortNameFa: "سینا", providerType: "bank", logoPath: "/ir-icons/banks/sina.svg", brandColor: "#1e3a8a", accentBg: "#eff6ff", officialWebsite: null, sortOrder: 15 },
  { code: "eghtesad-novin", nameFa: "بانک اقتصاد نوین", shortNameFa: "اقتصاد نوین", providerType: "bank", logoPath: "/ir-icons/banks/eghtesad-novin.svg", brandColor: "#0f766e", accentBg: "#f0fdfa", officialWebsite: null, sortOrder: 16 },
  { code: "dey", nameFa: "بانک دی", shortNameFa: "دی", providerType: "bank", logoPath: "/ir-icons/banks/dey.svg", brandColor: "#0e7490", accentBg: "#ecfeff", officialWebsite: null, sortOrder: 17 },
  { code: "gardeshgari", nameFa: "بانک گردشگری", shortNameFa: "گردشگری", providerType: "bank", logoPath: "/ir-icons/banks/gardeshgari.svg", brandColor: "#be123c", accentBg: "#fff1f2", officialWebsite: null, sortOrder: 18 },
  { code: "tosee-taavon", nameFa: "بانک توسعه تعاون", shortNameFa: "توسعه تعاون", providerType: "bank", logoPath: "/ir-icons/banks/tosee-taavon.svg", brandColor: "#0f766e", accentBg: "#f0fdfa", officialWebsite: null, sortOrder: 19 },
  { code: "melall", nameFa: "مؤسسه اعتباری ملل", shortNameFa: "ملل", providerType: "credit_institution", logoPath: "/ir-icons/banks/melall.svg", brandColor: "#0d9488", accentBg: "#f0fdfa", officialWebsite: null, sortOrder: 30 },
  { code: "blubank", nameFa: "بلوبانک (بانک سامان)", shortNameFa: "بلوبانک", providerType: "neobank_credit", logoPath: "/ir-icons/banks/blubank.svg", brandColor: "#0284c7", accentBg: "#f0f9ff", officialWebsite: null, sortOrder: 40 },
  { code: "wepod", nameFa: "ویپاد (بانک پاسارگاد)", shortNameFa: "ویپاد", providerType: "neobank_credit", logoPath: "/ir-icons/banks/pasargad.svg", brandColor: "#b45309", accentBg: "#fffbeb", officialWebsite: null, sortOrder: 41 },
  { code: "snapppay", nameFa: "اسنپ‌پی (اعتبار اقساطی)", shortNameFa: "اسنپ‌پی", providerType: "neobank_credit", logoPath: "/ir-icons/payment-gateways/snap-pay.svg", brandColor: "#0284c7", accentBg: "#f0f9ff", officialWebsite: null, sortOrder: 42 },
  { code: "digipay", nameFa: "دیجی‌پی (اعتبار خرید کالا)", shortNameFa: "دیجی‌پی", providerType: "neobank_credit", logoPath: "/ir-icons/payment-gateways/digipay.svg", brandColor: "#1d4ed8", accentBg: "#eff6ff", officialWebsite: null, sortOrder: 43 },
  { code: "tara", nameFa: "تارا (اعتبار خرید اقساطی)", shortNameFa: "تارا", providerType: "neobank_credit", logoPath: "/ir-icons/payment-gateways/tara.svg", brandColor: "#5b21b6", accentBg: "#f5f3ff", officialWebsite: null, sortOrder: 44 },
  { code: "azkivam", nameFa: "ازکی‌وام (خرید اقساطی آنلاین)", shortNameFa: "ازکی‌وام", providerType: "neobank_credit", logoPath: "/ir-icons/payment-gateways/azkivam.svg", brandColor: "#0284c7", accentBg: "#f0f9ff", officialWebsite: null, sortOrder: 45 },
  { code: "torobpay", nameFa: "ترب‌پی (اعتبار خرید اقساطی)", shortNameFa: "ترب‌پی", providerType: "neobank_credit", logoPath: "/ir-icons/payment-gateways/torobpay.svg", brandColor: "#16a34a", accentBg: "#f0fdf4", officialWebsite: null, sortOrder: 46 },
  { code: "minipay", nameFa: "مینی‌پی (اعتبار خرد و اقساطی)", shortNameFa: "مینی‌پی", providerType: "neobank_credit", logoPath: "/ir-icons/payment-gateways/minipay.svg", brandColor: "#ea580c", accentBg: "#fff7ed", officialWebsite: null, sortOrder: 47 },
  { code: "doctorpay", nameFa: "دکترپی (اعتبار خدمات درمانی)", shortNameFa: "دکترپی", providerType: "neobank_credit", logoPath: "/ir-icons/payment-gateways/doctorpay.svg", brandColor: "#0369a1", accentBg: "#f0f9ff", officialWebsite: null, sortOrder: 48 },
  { code: "zarinplus", nameFa: "زرین‌پلاس (اعتبار اقساطی زرین‌پال)", shortNameFa: "زرین‌پلاس", providerType: "neobank_credit", logoPath: "/ir-icons/payment-gateways/zarinplus.svg", brandColor: "#7c3aed", accentBg: "#f5f3ff", officialWebsite: null, sortOrder: 49 },
];
