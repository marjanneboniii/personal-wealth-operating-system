"use server";
import { getSetupReadyUser } from "@/lib/authGuard";

import { revalidatePath } from "next/cache";
import { normalizeNumericInput } from "@/lib/numericInput";
import type { ActionResult } from "@/app/actions";
import {
  createCheque,
  deleteCheque,
  linkChequeFundingEntry,
  saveChequeFundingPlan,
  setChequeStatus,
  type ChequeFundingAsset,
  type ChequeFundingStatus,
  type ChequeStatus,
} from "@/features/cheques/service";

/**
 * دفتر چک — registering, planning stablecoin funding, linking real sale/transfer
 * entries, and re-stating cheques. None of these write the ledger: a cheque posts
 * only when cleared through the transaction form.
 */

async function signedIn() {
  try {
    return (await getSetupReadyUser()) ?? null;
  } catch {
    return null;
  }
}

function refresh() {
  for (const p of [
    "/debts/cheques",
    "/debts/installments",
    "/debts/obligations",
    "/debts",
    "/planning",
    "/notifications",
    "/goals",
    "/",
  ]) {
    revalidatePath(p);
  }
}

const s = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

export async function createChequeAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: "برای ثبت چک وارد شوید." };
  const direction = s(fd, "direction");
  if (direction !== "issued" && direction !== "received") return { ok: false, message: "نوع چک را انتخاب کنید." };
  try {
    await createCheque(user.id, {
      direction,
      counterparty: s(fd, "counterparty"),
      amountToman: normalizeNumericInput(s(fd, "amountToman"), { decimal: false }) || "0",
      dueDate: s(fd, "dueDate"),
      accountId: s(fd, "accountId") || null,
      sayadId: s(fd, "sayadId") || null,
      serial: s(fd, "serial") || null,
      bankName: s(fd, "bankName") || null,
      installmentId: s(fd, "installmentId") || null,
      eventId: s(fd, "eventId") || null,
      note: s(fd, "note") || null,
    });
    refresh();
    return { ok: true, message: direction === "issued" ? "چک صادره ثبت شد." : "چک دریافتی ثبت شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ثبت چک" };
  }
}

export async function saveChequeFundingPlanAction(input: {
  chequeId: string;
  assetSymbol: ChequeFundingAsset;
  sourceAccountId?: string | null;
  sourceAccountName?: string | null;
  sourceVenueName?: string | null;
  exchangeTomanAccountId?: string | null;
  exchangeTomanAccountName?: string | null;
  destBankAccountId?: string | null;
  targetToman: string;
  rateIrtPerUsd: string;
  plannedSellQty?: string | null;
  fundingStatus?: ChequeFundingStatus | null;
  note?: string | null;
}): Promise<ActionResult> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: "برای ثبت برنامه تأمین وجه وارد شوید." };
  try {
    await saveChequeFundingPlan(user.id, input.chequeId, {
      assetSymbol: input.assetSymbol,
      sourceAccountId: input.sourceAccountId || null,
      sourceAccountName: input.sourceAccountName || null,
      sourceVenueName: input.sourceVenueName || null,
      exchangeTomanAccountId: input.exchangeTomanAccountId || null,
      exchangeTomanAccountName: input.exchangeTomanAccountName || null,
      destBankAccountId: input.destBankAccountId || null,
      targetToman: normalizeNumericInput(input.targetToman, { decimal: false }) || "0",
      rateIrtPerUsd: normalizeNumericInput(input.rateIrtPerUsd, { decimal: false }) || "0",
      plannedSellQty: input.plannedSellQty
        ? normalizeNumericInput(input.plannedSellQty, { decimal: true })
        : null,
      fundingStatus: input.fundingStatus ?? null,
      note: input.note || null,
    });
    refresh();
    return { ok: true, message: "برنامه تأمین وجه چک ذخیره شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در ذخیره برنامه تأمین وجه" };
  }
}

export async function linkChequeFundingEntryAction(input: {
  chequeId: string;
  kind: "sale" | "transfer";
  entryId: string | null;
}): Promise<ActionResult> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: "برای اتصال تراکنش وارد شوید." };
  try {
    await linkChequeFundingEntry(user.id, input.chequeId, input.kind, input.entryId);
    refresh();
    return {
      ok: true,
      message: input.entryId
        ? input.kind === "sale"
          ? "سند فروش استیبل‌کوین به چک متصل شد."
          : "سند انتقال به بانک به چک متصل شد."
        : "اتصال سند برداشته شد.",
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در اتصال سند" };
  }
}

export async function setChequeStatusAction(id: string, next: ChequeStatus, dueDate?: string | null): Promise<ActionResult> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: "برای تغییر وضعیت چک وارد شوید." };
  if (!["pending", "bounced", "cancelled"].includes(next)) return { ok: false, message: "وضعیت نامعتبر است." };
  try {
    await setChequeStatus(user.id, id, next, dueDate ?? null);
    refresh();
    return { ok: true, message: "وضعیت چک به‌روز شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا" };
  }
}

export async function deleteChequeAction(id: string): Promise<ActionResult> {
  const user = await signedIn();
  if (!user?.id) return { ok: false, message: "برای حذف چک وارد شوید." };
  try {
    await deleteCheque(user.id, id);
    refresh();
    return { ok: true, message: "چک حذف شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا" };
  }
}
