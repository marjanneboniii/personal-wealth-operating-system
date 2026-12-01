/**
 * Pure client-safe types and Persian label maps for the Unified Budget Purchase Case
 * & Multi-Source Funding system. Zero server/DB imports so client components can
 * safely import labels and types without pulling `pg` or `next/headers` into the browser bundle.
 */

export type BudgetPlanStatus = "planned" | "in_progress" | "completed" | "cancelled";
export type FundingStatus = "unspecified" | "awaiting_funding" | "partially_funded" | "fully_funded";
export type PurchaseStatus =
  | "not_purchased"
  | "purchased"
  | "partially_paid"
  | "fully_paid"
  | "active_debt"
  | "returned";

/** الف) منابع تأمین مالی — where the money or credit comes from */
export type FundingSourceType =
  | "bank_cash"
  | "cash"
  | "existing_loan"
  | "new_loan"
  | "asset_sale"
  | "gold_asset_sale"
  | "bnpl_installment"
  | "wallet_credit"
  | "sayad_cheque"
  | "manual_other";

/** ب) ابزارها و روش‌های پرداخت — how the purchase is settled */
export type PaymentMethodType =
  | "bank_card_transfer"
  | "cash"
  | "sayad_cheque"
  | "bnpl_snapppay"
  | "bnpl_digipay"
  | "bnpl_torobpay"
  | "bnpl_other"
  | "store_installment"
  | "wallet_credit"
  | "hybrid";

/** وضعیت‌های ۱۲گانه چرخه چک صیادی (ثبت دستی با حفظ سابقه در history_json) */
export type SayadChequeStage =
  | "registered_local"
  | "awaiting_sayad_registration"
  | "registered_in_sayad"
  | "delivered_to_payee"
  | "awaiting_payee_confirmation"
  | "confirmed_by_payee"
  | "awaiting_due_date"
  | "cleared"
  | "settled"
  | "cancelled"
  | "replaced"
  | "bounced";

export const SAYAD_STAGE_LABELS: Record<SayadChequeStage, string> = {
  registered_local: "ثبت اولیه در توازن",
  awaiting_sayad_registration: "در انتظار ثبت در صیاد",
  registered_in_sayad: "ثبت‌شده در صیاد",
  delivered_to_payee: "تحویل به ذی‌نفع",
  awaiting_payee_confirmation: "در انتظار تأیید دریافت",
  confirmed_by_payee: "تأییدشده توسط دریافت‌کننده",
  awaiting_due_date: "در انتظار سررسید",
  cleared: "وصول‌شده",
  settled: "پرداخت‌شده و تسویه‌شده",
  cancelled: "لغوشده یا مستردشده",
  replaced: "جایگزین‌شده با چک دیگر",
  bounced: "برگشتی یا دارای مشکل",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodType, string> = {
  bank_card_transfer: "کارت بانکی / انتقال",
  cash: "پرداخت نقدی",
  sayad_cheque: "چک صیادی شخصی",
  bnpl_snapppay: "اعتبار اسنپ‌پی",
  bnpl_digipay: "اعتبار دیجی‌پی",
  bnpl_torobpay: "اعتبار ترب‌پی",
  bnpl_other: "سایر سرویس‌های اعتباری",
  store_installment: "اقساطی مستقیم فروشگاه",
  wallet_credit: "اعتبار کیف پول / تسهیلات",
  hybrid: "پرداخت ترکیبی",
};

export type BnplCreditMode = "direct_merchant_credit" | "cash_wallet_loan";

export type FundingSourceStatus =
  | "planned"
  | "requested"
  | "disbursed"
  | "applied"
  | "active_debt"
  | "settled"
  | "reversed"
  | "cancelled";

export type ExistingLoanOption = {
  id: string;
  title: string;
  creditor: string;
  principalToman: string;
  remainingToman: string;
  remainingCount: number;
  nextDueDate: string | null;
};

export type FundingSourceView = {
  id: string;
  caseId: string;
  sourceType: FundingSourceType;
  paymentMethod: PaymentMethodType;
  label: string;
  providerName: string | null;
  amountToman: string;
  cashPaidToman: string;
  feeOrInterestToman: string;
  status: FundingSourceStatus;
  accountId: string | null;
  accountName: string | null;
  entryId: string | null;
  disbursementEntryId: string | null;
  debtId: string | null;
  liquidityFlowId: string | null;
  snapshot: Record<string, unknown>;
  /** Live obligation telemetry derived from `debts` + `installments` (zero duplication) */
  liveRemainingDebtToman: string;
  liveRemainingInstallments: number;
  liveTotalInstallments: number;
  liveNextDueDate: string | null;
  liveNextInstallmentToman: string | null;
  /** Live Sayad cheque count if sourceType === 'sayad_cheque' */
  livePendingCheques: number;
  createdAt: string;
};

export type PurchaseCaseView = {
  id: string;
  budgetId: string | null;
  budgetItemId: string | null;
  budgetTag: string | null;
  title: string;
  merchantName: string | null;
  estimatedToman: string;
  actualPurchaseToman: string | null;
  varianceToman: string | null;
  purchaseDate: string | null;
  budgetPlanStatus: BudgetPlanStatus;
  fundingStatus: FundingStatus;
  purchaseStatus: PurchaseStatus;
  notes: string | null;
  snapshot: Record<string, unknown>;
  sources: FundingSourceView[];
  totalAllocatedToman: string;
  totalCashPaidToman: string;
  fromBankToman: string;
  fromAssetSaleToman: string;
  fromLoanToman: string;
  fromInstallmentToman: string;
  fromChequeToman: string;
  fromOtherToman: string;
  remainingDebtToman: string;
  remainingInstallments: number;
  nextDueDate: string | null;
  nextInstallmentToman: string | null;
  pendingChequesCount: number;
  createdAt: string;
};

export type CalendarObligationItem = {
  id: string;
  kind: "sayad_cheque" | "bnpl_installment" | "loan_installment";
  title: string;
  creditor: string;
  bankName?: string | null;
  amountToman: string;
  dueDate: string;
  sayadStage?: SayadChequeStage | null;
  sayadId?: string | null;
  href: string;
};

export type BudgetObligationsOverview = {
  realBankBalanceToman: string;
  pendingIssuedChequesToman: string;
  pendingIssuedChequesCount: number;
  freeBankBalanceToman: string;
  next30DaysObligationsToman: string;
  next30DaysCount: number;
  freeBalanceShortfallToman: string;
  hasFreeBalanceWarning: boolean;
  calendarItems: CalendarObligationItem[];
};

export type SayadChequeDraft = {
  dueDate: string;
  amountToman: string;
  issueDate?: string | null;
  sayadId?: string | null;
  serial?: string | null;
  sayadStage?: SayadChequeStage | null;
  payeeName?: string | null;
  purpose?: string | null;
};

export type PurchaseFundingLegInput = {
  sourceType: FundingSourceType;
  paymentMethod?: PaymentMethodType | null;
  label?: string | null;
  providerName?: string | null;
  amountToman: string;
  feeOrInterestToman?: string | null;
  accountId?: string | null;
  existingDebtId?: string | null;
  liquidityFlowId?: string | null;
  downPaymentToman?: string | null;
  installmentCount?: number | null;
  intervalMonths?: number | null;
  firstDueDate?: string | null;
  interestRate?: string | null;
  installmentIrt?: string | null;
  creditMode?: BnplCreditMode | null;
  orderId?: string | null;
  approvalStatus?: string | null;
  merchantSettlementStatus?: string | null;
  loanDisbursed?: boolean;
  applyCashNow?: boolean;
  cheques?: SayadChequeDraft[];
};

export type RecordUnifiedPurchaseInput = {
  title: string;
  budgetId?: string | null;
  budgetItemId?: string | null;
  budgetTag?: string | null;
  merchantName?: string | null;
  estimatedToman: string;
  actualPurchaseToman?: string | null;
  purchaseDate?: string | null;
  notes?: string | null;
  legs: PurchaseFundingLegInput[];
  preventOverdraft?: boolean;
};
