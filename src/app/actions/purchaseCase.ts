"use server";

import { revalidatePath } from "next/cache";
import { getSetupReadyUser } from "@/lib/authGuard";
import {
  disburseNewLoanSource,
  recordUnifiedPurchase,
  replaceSayadCheque,
  returnPurchaseCase,
  updateChequeSayadStage,
  type PurchaseCaseView,
  type RecordUnifiedPurchaseInput,
  type SayadChequeStage,
} from "@/features/budgets/purchaseCaseService";

export type PurchaseCaseActionResult =
  | { ok: true; purchaseCase: PurchaseCaseView; message: string }
  | { ok: false; message: string };

async function requireActorId(): Promise<string> {
  const user = await getSetupReadyUser();
  if (!user?.id) throw new Error("ابتدا وارد حساب کاربری شوید.");
  return user.id;
}

function revalidateAll() {
  revalidatePath("/budgets");
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/debts");
  revalidatePath("/cheques");
  revalidatePath("/forecast");
  revalidatePath("/");
}

export async function recordUnifiedPurchaseAction(
  input: RecordUnifiedPurchaseInput,
): Promise<PurchaseCaseActionResult> {
  try {
    const userId = await requireActorId();
    const purchaseCase = await recordUnifiedPurchase(userId, input);
    revalidateAll();
    return { ok: true, purchaseCase, message: "پرونده خرید و منابع تأمین با موفقیت ثبت شد." };
  } catch (e: unknown) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "خطا در ثبت پرونده خرید.",
    };
  }
}

export async function disburseNewLoanSourceAction(
  sourceId: string,
  input: {
    bankAccountId: string;
    feeToman?: string | null;
    entryDate?: string | null;
    applyToPurchase?: boolean;
  },
): Promise<PurchaseCaseActionResult> {
  try {
    const userId = await requireActorId();
    const purchaseCase = await disburseNewLoanSource(userId, sourceId, input);
    revalidateAll();
    return { ok: true, purchaseCase, message: "واریز وام جدید (به‌عنوان بدهی، نه درآمد) ثبت شد." };
  } catch (e: unknown) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "خطا در ثبت واریز وام.",
    };
  }
}

export async function returnPurchaseCaseAction(
  caseId: string,
  reason?: string | null,
): Promise<PurchaseCaseActionResult> {
  try {
    const userId = await requireActorId();
    const purchaseCase = await returnPurchaseCase(userId, caseId, reason);
    revalidateAll();
    return { ok: true, purchaseCase, message: "مرجوعی خرید ثبت شد و سندها/تعهدات مرتبط برگشت خورد." };
  } catch (e: unknown) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "خطا در ثبت مرجوعی خرید.",
    };
  }
}

export async function updateChequeSayadStageAction(
  chequeId: string,
  input: {
    sayadStage: SayadChequeStage;
    dueDate?: string | null;
    note?: string | null;
  },
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  try {
    const userId = await requireActorId();
    await updateChequeSayadStage(userId, chequeId, input);
    revalidateAll();
    return { ok: true, message: "وضعیت صیاد چک با حفظ تاریخچه به‌روزرسانی شد." };
  } catch (e: unknown) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در به‌روزرسانی وضعیت چک." };
  }
}

export async function replaceSayadChequeAction(
  oldChequeId: string,
  input: {
    dueDate: string;
    amountToman: string;
    sayadId?: string | null;
    serial?: string | null;
    note?: string | null;
  },
): Promise<{ ok: true; newChequeId: string; message: string } | { ok: false; message: string }> {
  try {
    const userId = await requireActorId();
    const { newChequeId } = await replaceSayadCheque(userId, oldChequeId, input);
    revalidateAll();
    return { ok: true, newChequeId, message: "چک جایگزین ثبت شد و سابقه چک قبلی حفظ گردید." };
  } catch (e: unknown) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا در جایگزینی چک." };
  }
}
