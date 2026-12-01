"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { registerUserLoanFromCatalog, type RegisterUserLoanInput } from "@/features/loans/service";

export type LoanActionResult = {
  ok: boolean;
  message: string;
  debtId?: string;
  disbursementEntryId?: string | null;
};

function revalidateLoanPaths() {
  for (const p of [
    "/",
    "/debts",
    "/debts/loans",
    "/debts/installments",
    "/debts/obligations",
    "/accounts",
    "/cash-flow",
    "/net-worth",
    "/transactions",
    "/budgets",
  ]) {
    revalidatePath(p);
  }
}

/**
 * Registers a user's real loan contract (pre-filled from a bank catalog scheme
 * or entered manually) into their tenant-scoped `debts` + `installments` and
 * optionally books the real disbursement into a Toman bank account (never income).
 */
export async function registerUserLoanAction(
  input: Omit<RegisterUserLoanInput, "userId">,
): Promise<LoanActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user?.id) {
      return { ok: false, message: "برای ثبت وام ابتدا وارد حساب کاربری خود شوید." };
    }
    const res = await registerUserLoanFromCatalog({
      ...input,
      userId: user.id,
    });
    revalidateLoanPaths();
    return {
      ok: true,
      message: res.disbursementEntryId
        ? "وام در بدهی‌های شما ثبت شد و واریز وجه آن به حساب بانکی (به‌عنوان بدهی، نه درآمد) در دفتر کل سند خورد."
        : "وام و برنامه اقساط آن در بدهی‌های شما ثبت شد.",
      debtId: res.debtId,
      disbursementEntryId: res.disbursementEntryId,
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "خطا در ثبت وام بانکی.",
    };
  }
}
