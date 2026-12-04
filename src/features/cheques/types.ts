/**
 * Client-safe types and Persian label maps for the Cheques domain.
 * Kept separate from `service.ts` so `"use client"` components never pull
 * server/database modules (`pg`, `drizzle-orm`) into the browser bundle.
 */

export type ChequeDirection = "issued" | "received";
export type ChequeStatus = "pending" | "cleared" | "bounced" | "cancelled";
export type ChequeFundingStatus = "unplanned" | "planned" | "sold" | "transferred" | "funded";
export type ChequeFundingAsset = "USDT" | "USDC";

export const CHEQUE_STATUS_LABEL: Record<ChequeStatus, string> = {
  pending: "در جریان",
  cleared: "پاس شد",
  bounced: "برگشتی",
  cancelled: "باطل / عودت",
};

export const CHEQUE_FUNDING_STATUS_LABEL: Record<ChequeFundingStatus, string> = {
  unplanned: "برنامه‌ریزی نشده",
  planned: "برنامه تأمین ثبت شد",
  sold: "استیبل‌کوین فروخته شد",
  transferred: "وجه به بانک منتقل شد",
  funded: "موجودی بانک آماده است",
};

export type ChequeFundingPlan = {
  assetSymbol: ChequeFundingAsset;
  sourceAccountId?: string | null;
  sourceAccountName?: string | null;
  sourceVenueName?: string | null;
  exchangeTomanAccountId?: string | null;
  exchangeTomanAccountName?: string | null;
  destBankAccountId?: string | null;
  targetToman: string;
  rateIrtPerUsd: string;
  plannedSellQty: string;
  note?: string | null;
  updatedAt?: string;
};

export type ChequeInput = {
  direction: ChequeDirection;
  counterparty: string;
  amountToman: string;
  dueDate: string;
  accountId?: string | null;
  sayadId?: string | null;
  serial?: string | null;
  bankName?: string | null;
  installmentId?: string | null;
  /** Issued toward a planned event (not with an installment). */
  eventId?: string | null;
  note?: string | null;
};

export type ChequeRow = {
  id: string;
  direction: ChequeDirection;
  counterparty: string;
  amountToman: string;
  dueDate: string;
  accountId: string | null;
  accountName: string | null;
  accountBankName: string | null;
  accountWalletName: string | null;
  sayadId: string | null;
  serial: string | null;
  bankName: string | null;
  installmentId: string | null;
  installmentSeq: number | null;
  debtTitle: string | null;
  debtId: string | null;
  eventId: string | null;
  eventName: string | null;
  /** The event budget's hashtag — the cleared expense carries it, so it counts as spent. */
  eventTag: string | null;
  note: string | null;
  status: ChequeStatus;
  statusChangedAt: string | null;
  /** When the cheque was recorded (timestamptz text). */
  createdAt: string | null;
  clearedEntryId: string | null;
  clearedDate: string | null;
  issueDate: string | null;
  sayadStage: string | null;
  fundingStatus: ChequeFundingStatus;
  fundingPlan: ChequeFundingPlan | null;
  saleEntryId: string | null;
  saleEntryDate: string | null;
  saleEntryDescription: string | null;
  saleEntryAmountToman: string | null;
  transferEntryId: string | null;
  transferEntryDate: string | null;
  transferEntryDescription: string | null;
  transferEntryAmountToman: string | null;
  liquidityFlowId: string | null;
};

export type FundingCandidateEntry = {
  id: string;
  entryDate: string;
  type: string;
  description: string;
  amountToman: string | null;
};
