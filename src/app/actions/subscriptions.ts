"use server";

/**
 * Server Actions for Subscriptions & Payment Intermediaries.
 *
 * STRICT ACCOUNTING INVARIANT:
 * None of these actions ever call `postEntry()` or mutate balances.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { validateAccountOwnership } from "@/lib/validation";
import {
  createSubscription,
  deleteSubscription,
  resolveOrCreateIntermediary,
  toggleSubscriptionActive,
  updateSubscription,
} from "@/features/subscriptions/service";

export type SubscriptionActionResult = {
  ok: boolean;
  message: string;
  id?: string;
};

const subscriptionSchema = z.object({
  serviceSlug: z.string().trim().max(80).optional().nullable(),
  serviceName: z.string().trim().min(1, "نام سرویس اشتراکی را وارد کنید").max(100),
  logoUrl: z.string().trim().max(250).optional().nullable(),
  amount: z.string().trim().min(1, "مبلغ اشتراک را وارد کنید"),
  currency: z.enum(["USD", "IRT"]).default("USD"),
  cycle: z.enum(["monthly", "quarterly", "annual"]).default("monthly"),
  startDate: z.string().trim().optional().nullable(),
  endDate: z.string().trim().optional().nullable(),
  nextRenewalDate: z.string().trim().optional().nullable(),
  paymentAccountId: z.string().trim().optional().nullable(),
  intermediaryId: z.string().trim().optional().nullable(),
  customIntermediaryName: z.string().trim().max(80).optional().nullable(),
  isActive: z.boolean().optional(),
  note: z.string().trim().max(300).optional().nullable(),
});

function refreshSubscriptionPaths() {
  revalidatePath("/recurring");
  revalidatePath("/new");
  revalidatePath("/periodic-reports");
}

export async function createSubscriptionAction(input: unknown): Promise<SubscriptionActionResult> {
  const user = await getCurrentUser();
  if (!user?.id) return { ok: false, message: "برای ثبت اشتراک ابتدا وارد شوید." };
  try {
    const parsed = subscriptionSchema.parse(input);
    if (parsed.paymentAccountId && /^[0-9a-f-]{36}$/i.test(parsed.paymentAccountId)) {
      await validateAccountOwnership(parsed.paymentAccountId, user.id);
    }
    const id = await createSubscription(user.id, parsed);
    refreshSubscriptionPaths();
    return { ok: true, message: "اشتراک ذخیره شد.", id };
  } catch (e) {
    const msg = e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : "خطا در ذخیره اشتراک";
    return { ok: false, message: msg };
  }
}

export async function updateSubscriptionAction(id: string, input: unknown): Promise<SubscriptionActionResult> {
  const user = await getCurrentUser();
  if (!user?.id) return { ok: false, message: "برای ویرایش اشتراک ابتدا وارد شوید." };
  try {
    const parsed = subscriptionSchema.partial().parse(input);
    if (parsed.paymentAccountId && /^[0-9a-f-]{36}$/i.test(parsed.paymentAccountId)) {
      await validateAccountOwnership(parsed.paymentAccountId, user.id);
    }
    await updateSubscription(user.id, id, parsed);
    refreshSubscriptionPaths();
    return { ok: true, message: "اشتراک به‌روزرسانی شد.", id };
  } catch (e) {
    const msg = e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : "خطا در ویرایش اشتراک";
    return { ok: false, message: msg };
  }
}

export async function toggleSubscriptionAction(id: string, isActive: boolean): Promise<SubscriptionActionResult> {
  const user = await getCurrentUser();
  if (!user?.id) return { ok: false, message: "ابتدا وارد شوید." };
  try {
    await toggleSubscriptionActive(user.id, id, isActive);
    refreshSubscriptionPaths();
    return { ok: true, message: isActive ? "اشتراک فعال شد." : "اشتراک غیرفعال شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا" };
  }
}

export async function deleteSubscriptionAction(id: string): Promise<SubscriptionActionResult> {
  const user = await getCurrentUser();
  if (!user?.id) return { ok: false, message: "ابتدا وارد شوید." };
  try {
    await deleteSubscription(user.id, id);
    refreshSubscriptionPaths();
    return { ok: true, message: "اشتراک حذف شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا" };
  }
}

export async function createIntermediaryAction(input: {
  nameFa: string;
  logoUrl?: string | null;
}): Promise<SubscriptionActionResult & { intermediary?: { id: string; nameFa: string; slug: string | null; logoUrl: string | null } }> {
  const user = await getCurrentUser();
  if (!user?.id) return { ok: false, message: "ابتدا وارد شوید." };
  try {
    const nameFa = input.nameFa.trim();
    if (!nameFa) return { ok: false, message: "نام واسطه پرداخت را وارد کنید." };
    const created = await resolveOrCreateIntermediary(user.id, {
      customName: nameFa,
      logoUrl: input.logoUrl?.trim() || null,
    });
    if (!created) return { ok: false, message: "ذخیره واسطه انجام نشد." };
    refreshSubscriptionPaths();
    return { ok: true, message: "واسطه پرداخت ذخیره شد.", intermediary: created };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "خطا" };
  }
}
