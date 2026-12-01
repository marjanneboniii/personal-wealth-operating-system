/**
 * Client-safe types, categories, guarantee labels, and status metadata for
 * Tavazon's Smart Bank Loan Catalog & Economic Comparison module.
 *
 * PURE: zero DB or server imports so client components can safely import it.
 */

export type LoanProviderType = "bank" | "credit_institution" | "neobank_credit" | "non_bank_other";

export type LoanProductStatus =
  | "active_verified"
  | "pending_verification"
  | "suspended"
  | "expired"
  | "unknown";

export type LoanInterestType = "fixed" | "qarz_fee" | "tiered" | "variable" | "unknown";

export type LoanCategoryKey =
  | "qarz_al_hasanah"
  | "cash"
  | "instant"
  | "no_guarantor"
  | "housing_purchase"
  | "housing_repair"
  | "housing_deposit"
  | "auto"
  | "goods_purchase"
  | "marriage"
  | "childbirth"
  | "student"
  | "retiree"
  | "self_employment"
  | "business"
  | "other_banking";

export type LoanGuaranteeType =
  | "official_guarantor"
  | "credit_score"
  | "sayad_cheque"
  | "property_deed"
  | "deposit_block"
  | "asset_collateral"
  | "job_credit"
  | "promissory_note";

export const LOAN_PROVIDER_TYPE_LABELS: Record<LoanProviderType, string> = {
  bank: "بانک",
  credit_institution: "مؤسسه اعتباری مجاز",
  neobank_credit: "نئوبانک / اعتبار دیجیتال",
  non_bank_other: "ارائه‌دهنده غیربانکی",
};

export const LOAN_STATUS_LABELS: Record<LoanProductStatus, string> = {
  active_verified: "فعال و تأییدشده",
  pending_verification: "در انتظار تأیید",
  suspended: "متوقف‌شده",
  expired: "منقضی‌شده",
  unknown: "نامشخص",
};

export const LOAN_INTEREST_TYPE_LABELS: Record<LoanInterestType, string> = {
  fixed: "نرخ ثابت سالانه",
  qarz_fee: "کارمزد قرض‌الحسنه",
  tiered: "پلکانی / بر اساس معدل حساب",
  variable: "متغیر",
  unknown: "نامشخص",
};

export const LOAN_CATEGORIES: ReadonlyArray<{
  key: LoanCategoryKey;
  label: string;
  shortLabel: string;
}> = [
  { key: "qarz_al_hasanah", label: "وام قرض‌الحسنه", shortLabel: "قرض‌الحسنه" },
  { key: "cash", label: "وام نقدی", shortLabel: "نقدی" },
  { key: "instant", label: "وام فوری", shortLabel: "فوری" },
  { key: "no_guarantor", label: "وام بدون ضامن", shortLabel: "بدون ضامن" },
  { key: "housing_purchase", label: "وام خرید مسکن", shortLabel: "خرید مسکن" },
  { key: "housing_repair", label: "وام تعمیرات مسکن", shortLabel: "تعمیرات مسکن" },
  { key: "housing_deposit", label: "وام ودیعه مسکن", shortLabel: "ودیعه مسکن" },
  { key: "auto", label: "وام خودرو", shortLabel: "خودرو" },
  { key: "goods_purchase", label: "وام خرید کالا", shortLabel: "خرید کالا" },
  { key: "marriage", label: "وام ازدواج", shortLabel: "ازدواج" },
  { key: "childbirth", label: "وام فرزندآوری", shortLabel: "فرزندآوری" },
  { key: "student", label: "وام دانشجویی", shortLabel: "دانشجویی" },
  { key: "retiree", label: "وام بازنشستگان", shortLabel: "بازنشستگان" },
  { key: "self_employment", label: "وام خوداشتغالی", shortLabel: "خوداشتغالی" },
  { key: "business", label: "تسهیلات کسب‌وکار و مشاغل", shortLabel: "کسب‌وکار" },
  { key: "other_banking", label: "سایر تسهیلات بانکی", shortLabel: "سایر" },
];

export const LOAN_CATEGORY_LABELS: Record<LoanCategoryKey, string> = Object.fromEntries(
  LOAN_CATEGORIES.map((c) => [c.key, c.label]),
) as Record<LoanCategoryKey, string>;

export const LOAN_GUARANTEE_LABELS: Record<LoanGuaranteeType, string> = {
  official_guarantor: "ضامن رسمی",
  credit_score: "اعتبارسنجی بانکی",
  sayad_cheque: "چک صیادی",
  property_deed: "سند ملکی",
  deposit_block: "مسدودی سپرده",
  asset_collateral: "توثیق دارایی",
  job_credit: "اعتبار شغلی / کسر از حقوق",
  promissory_note: "سفته الکترونیک / کاغذی",
};

export type LoanProviderDTO = {
  id: string;
  code: string;
  nameFa: string;
  shortNameFa: string;
  providerType: LoanProviderType;
  logoPath: string;
  brandColor: string;
  accentBg: string;
  officialWebsite: string | null;
  isActive: boolean;
  sortOrder: number;
  activeProductCount: number;
  totalProductCount: number;
};

export type LoanProductDTO = {
  id: string;
  code: string;
  providerId: string;
  providerCode: string;
  providerNameFa: string;
  providerShortNameFa: string;
  providerType: LoanProviderType;
  providerLogoPath: string;
  providerBrandColor: string;
  providerAccentBg: string;
  nameFa: string;
  shortDescription: string;
  categories: LoanCategoryKey[];
  status: LoanProductStatus;
  isTemporaryOrLimited: boolean;
  capacityNote: string | null;
  offeredFrom: string | null;
  expiresAt: string | null;
  lastVerifiedAt: string | null;
  officialSourceUrl: string | null;
  sourceNote: string | null;
  // Financial specs — null means "نامشخص", never fabricated as 0
  minAmountToman: number | null;
  maxAmountToman: number | null;
  annualInterestRatePct: number | null;
  interestType: LoanInterestType;
  minTermMonths: number | null;
  maxTermMonths: number | null;
  defaultTermMonths: number | null;
  sampleAmountToman: number | null;
  sampleInstallmentToman: number | null;
  sampleTotalInterestToman: number | null;
  sampleTotalRepaymentToman: number | null;
  upfrontFeeToman: number | null;
  upfrontFeePct: number | null;
  mandatoryInsuranceToman: number | null;
  otherMandatoryCostsToman: number | null;
  otherCostsNote: string | null;
  earlySettlementAllowed: boolean | null;
  latePenaltyPct: number | null;
  // Eligibility & guarantee specs — null means "نامشخص"
  guaranteeTypes: LoanGuaranteeType[];
  guarantorCount: number | null;
  requiresCreditCheck: boolean | null;
  requiresCheque: boolean | null;
  requiresPropertyDeed: boolean | null;
  requiresDeposit: boolean | null;
  requiresDepositBlock: boolean | null;
  requiredDepositPct: number | null;
  minDepositToman: number | null;
  depositSleepMonths: number | null;
  depositBlockMonths: number | null;
  depositInterestRatePct: number | null;
  employmentConditions: string | null;
  customerConditions: string | null;
  restrictions: string | null;
};

export type LoanEconomicBreakdown = {
  productId: string;
  productCode: string;
  evaluatedAmountToman: number | null;
  evaluatedTermMonths: number | null;
  monthlyInstallmentToman: number | null;
  totalInterestToman: number | null;
  totalMandatoryFeesToman: number;
  totalRepaymentToman: number | null;
  blockedDepositToman: number | null;
  opportunityCostToman: number | null;
  depositInterestEarnedToman: number | null;
  /** Total economic cost = interest + mandatory fees + opportunity cost - verified deposit interest */
  trueEconomicCostToman: number | null;
  /** Effective Annual Cost (APR/EAC %) derived from real net cash flows; null when data incomplete */
  effectiveAnnualCostPct: number | null;
  eacStatus: "complete" | "partial_estimate" | "incomplete";
  missingFields: string[];
  guaranteeBurdenScore: number; // 0 (easiest) .. 100 (hardest)
  liquiditySpeedScore: number; // 0 (slowest) .. 100 (fastest)
  /** Transparent weighted economic value score (0..100) */
  economicValueScore: number | null;
  scoreBreakdown: {
    effectiveCostScore: number | null;
    installmentLoadScore: number | null;
    guaranteeEaseScore: number;
    flexibilityScore: number | null;
    dataCompletenessPenalty: number;
  };
};

export type LoanComparisonResult = {
  items: Array<{
    product: LoanProductDTO;
    economics: LoanEconomicBreakdown;
  }>;
  opportunityRatePct: number;
  weights: {
    effectiveCost: number;
    installmentLoad: number;
    guaranteeEase: number;
    flexibility: number;
  };
  winners: {
    lowestTotalCostId: string | null;
    lowestMonthlyInstallmentId: string | null;
    highestCeilingId: string | null;
    lowestGuaranteeBurdenId: string | null;
    fastestLiquidityId: string | null;
    lowestEffectiveCostId: string | null;
    bestEconomicValueId: string | null;
  };
};
