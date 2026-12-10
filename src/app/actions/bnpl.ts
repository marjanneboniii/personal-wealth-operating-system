"use server";

import { revalidatePath } from "next/cache";
import { ensureAuth } from "@/lib/authGuard";
import {
  deleteBnplCreditLine,
  recordBnplPurchase,
  upsertBnplCreditLine,
  type RecordBnplPurchaseInput,
  type UpsertBnplCreditLineInput,
} from "@/features/planning/bnplCreditService";

export async function saveBnplCreditLineAction(
  input: UpsertBnplCreditLineInput,
): Promise<{ ok: boolean; message: string; id?: string }> {
  try {
    const user = await ensureAuth();
    const userId = (user as { id?: string } | null)?.id;
    if (!userId) return { ok: false, message: "لطفاً ابتدا وارد حساب کاربری شوید." };

    const res = await upsertBnplCreditLine(userId, input);
    revalidatePath("/debts");
    revalidatePath("/transactions");
    return {
      ok: true,
      id: res.id,
      message: input.id ? "اطلاعات اعتبار خرید به‌روزرسانی شد." : "خط اعتبار خرید با موفقیت ثبت شد.",
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "ثبت اعتبار انجام نشد." };
  }
}

export async function deleteBnplCreditLineAction(
  lineId: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const user = await ensureAuth();
    const userId = (user as { id?: string } | null)?.id;
    if (!userId) return { ok: false, message: "لطفاً ابتدا وارد حساب کاربری شوید." };

    await deleteBnplCreditLine(userId, lineId);
    revalidatePath("/debts");
    return { ok: true, message: "خط اعتبار حذف شد." };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "حذف اعتبار انجام نشد." };
  }
}

export async function recordBnplPurchaseAction(
  input: RecordBnplPurchaseInput,
): Promise<{ ok: boolean; message: string; debtId?: string }> {
  try {
    const user = await ensureAuth();
    const userId = (user as { id?: string } | null)?.id;
    if (!userId) return { ok: false, message: "لطفاً ابتدا وارد حساب کاربری شوید." };

    const res = await recordBnplPurchase(userId, input);
    revalidatePath("/debts");
    revalidatePath("/transactions");
    revalidatePath("/accounts");
    revalidatePath("/");
    return {
      ok: true,
      debtId: res.debtId,
      message:
        Number(res.downPaymentToman) > 0
          ? "خرید اعتباری ثبت شد؛ پیش‌پرداخت از حساب بانکی کسر و اقساط در بدهی‌ها ایجاد شد."
          : "خرید اعتباری ثبت شد و اقساط آن در بخش بدهی‌ها قرار گرفت.",
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "ثبت خرید اعتباری انجام نشد." };
  }
}
