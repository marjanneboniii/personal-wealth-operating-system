"use server";
import { getSetupReadyUser } from "@/lib/authGuard";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { commodityItems, commodityPriceRecords } from "@/db/schema";
import { D } from "@/domain/decimal";
import { authUsersExistCached } from "@/lib/tenantState";
import {
  recordInflationPrice,
  toggleInflationItemActive,
  updateInflationItemWeight,
} from "@/features/inflation/service";

export type InflationResult = { ok: boolean; message: string };

const refresh = () => {
  revalidatePath("/inflation");
};

/**
 * SECURITY: the tracker writes ONLY its own isolated tables. Identity always
 * comes from the server-side session — never from the payload.
 * FAIL-CLOSED: DB/auth errors DENY, never allow.
 */
async function guardInflation(): Promise<string | null> {
  try {
    const user = await getSetupReadyUser();
    let hasAuth = false;
    try {
      hasAuth = await authUsersExistCached();
    } catch {
      throw new Error("Authentication/Database error: Access denied");
    }
    if (hasAuth && !user) return "برای این عملیات ابتدا وارد شوید.";
  } catch (e: unknown) {
    if (e instanceof Error && e.message.includes("وارد شوید")) return e.message;
    if (e instanceof Error && e.message.includes("Authentication/Database error")) {
      return "خطای احراز هویت/پایگاه داده: دسترسی رد شد";
    }
    return "خطای احراز هویت: دسترسی رد شد";
  }
  return null;
}

async function currentUserId(): Promise<string | null> {
  try {
    const user = await getSetupReadyUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

const val = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
const optional = (f: FormData, key: string) => val(f, key) || undefined;
const numeric = (f: FormData, key: string) => val(f, key).replace(/[,٬\s]/g, "");

const savePriceSchema = z.object({
  commodityId: z.string().uuid().optional(),
  itemName: z.string().max(200).optional(),
  categoryId: z.string().uuid().optional().nullable(),
  newCategory: z.string().max(100).optional().nullable(),
  unit: z.string().max(50).optional(),
  packSize: z.string().max(40).optional().nullable(),
  packUnit: z.string().max(50).optional().nullable(),
  unitPrice: z.string().min(1, "قیمت هر واحد الزامی است."),
  recordedAt: z.string().optional(),
  merchantName: z.string().max(200).optional().nullable(),
  region: z.string().max(200).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

/**
 * «ثبت قیمت جدید کالا» — a market-price observation, NOT a purchase.
 * Supports optional packSize / packUnit for unit normalization.
 * No ledger/journal/account/asset effect.
 */
export async function saveInflationPriceAction(
  _previous: InflationResult | null,
  form: FormData,
): Promise<InflationResult> {
  const denied = await guardInflation();
  if (denied) return { ok: false, message: denied };
  try {
    const parsed = savePriceSchema.parse({
      commodityId: optional(form, "commodityId") || undefined,
      itemName: optional(form, "itemName") || undefined,
      categoryId: optional(form, "categoryId") || undefined,
      newCategory: optional(form, "newCategory") || undefined,
      unit: optional(form, "unit") || undefined,
      packSize: numeric(form, "packSize") || undefined,
      packUnit: optional(form, "packUnit") || undefined,
      unitPrice: numeric(form, "unitPrice"),
      recordedAt: optional(form, "recordedAt") || undefined,
      merchantName: optional(form, "merchant") || undefined,
      region: optional(form, "region") || undefined,
      notes: optional(form, "notes") || undefined,
    });
    if (!parsed.commodityId && !parsed.itemName) {
      throw new Error("نام کالا الزامی است.");
    }
    const userId = await currentUserId();
    await recordInflationPrice(
      {
        commodityId: parsed.commodityId,
        itemName: parsed.itemName,
        categoryId: parsed.categoryId,
        newCategory: parsed.newCategory,
        unit: parsed.unit,
        packSize: parsed.packSize,
        packUnit: parsed.packUnit,
        unitPrice: parsed.unitPrice,
        recordedAt: parsed.recordedAt,
        merchantName: parsed.merchantName,
        region: parsed.region,
        notes: parsed.notes,
      },
      userId,
    );
    refresh();
    return { ok: true, message: "قیمت جدید کالا ثبت شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "ثبت قیمت ناموفق بود." };
  }
}

/** Rename an item / change its default unit (own rows only). */
export async function updateInflationItemAction(
  _previous: InflationResult | null,
  form: FormData,
): Promise<InflationResult> {
  const denied = await guardInflation();
  if (denied) return { ok: false, message: denied };
  try {
    const id = val(form, "id");
    const name = val(form, "name");
    const unit = val(form, "unit");
    if (!id || !name) throw new Error("اطلاعات قلم ناقص است.");
    const userId = await currentUserId();
    if (!userId) throw new Error("برای ویرایش ابتدا وارد شوید.");
    const scope = eq(commodityItems.userId, userId);
    const [existing] = await db
      .select({ id: commodityItems.id })
      .from(commodityItems)
      .where(and(eq(commodityItems.id, id), scope))
      .limit(1);
    if (!existing) throw new Error("قلم کالا یافت نشد یا در دسترس نیست.");
    await db
      .update(commodityItems)
      .set({ name, defaultUnit: unit || "عدد" })
      .where(and(eq(commodityItems.id, id), eq(commodityItems.userId, userId)));
    refresh();
    return { ok: true, message: "قلم کالا ویرایش شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "ویرایش ناموفق بود." };
  }
}

/** Enable or disable an item in the personal inflation basket without deleting price history. */
export async function toggleInflationItemActiveAction(
  commodityId: string,
  isActive: boolean,
): Promise<InflationResult> {
  const denied = await guardInflation();
  if (denied) return { ok: false, message: denied };
  try {
    const userId = await currentUserId();
    await toggleInflationItemActive(commodityId, isActive, userId);
    refresh();
    return {
      ok: true,
      message: isActive ? "کالا در سبد تورم فعال شد." : "کالا غیرفعال شد؛ تاریخچه قیمت‌ها حفظ می‌شود.",
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "تغییر وضعیت ناموفق بود." };
  }
}

/** Update an item's household consumption/expenditure weight for weighted inflation math. */
export async function updateInflationItemWeightAction(
  _previous: InflationResult | null,
  form: FormData,
): Promise<InflationResult> {
  const denied = await guardInflation();
  if (denied) return { ok: false, message: denied };
  try {
    const id = val(form, "id");
    const weight = numeric(form, "householdWeight") || null;
    if (!id) throw new Error("شناسه کالا یافت نشد.");
    const userId = await currentUserId();
    await updateInflationItemWeight(id, weight, userId);
    refresh();
    return { ok: true, message: "وزن مصرف کالا ذخیره شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "ذخیره وزن مصرف ناموفق بود." };
  }
}

/** Correct an owned price observation; shared catalog rows are read-only. */
export async function updateInflationPriceAction(
  _previous: InflationResult | null,
  form: FormData,
): Promise<InflationResult> {
  const denied = await guardInflation();
  if (denied) return { ok: false, message: denied };
  try {
    const id = val(form, "id");
    const price = numeric(form, "unitPrice");
    if (!id || !price) throw new Error("قیمت را وارد کنید.");
    const unitPriceDec = D(price);
    if (unitPriceDec.lte(0)) throw new Error("قیمت باید بزرگ‌تر از صفر باشد.");
    const userId = await currentUserId();
    if (!userId) throw new Error("برای ویرایش ابتدا وارد شوید.");
    const scope = eq(commodityPriceRecords.userId, userId);
    const [existing] = await db
      .select({ id: commodityPriceRecords.id, quantity: commodityPriceRecords.quantity })
      .from(commodityPriceRecords)
      .where(and(eq(commodityPriceRecords.id, id), scope))
      .limit(1);
    if (!existing) throw new Error("رکورد قیمت یافت نشد یا در دسترس نیست.");
    // Preserve legacy quantities precisely: total = unitPrice × stored quantity.
    const totalAmount = unitPriceDec.mul(D(existing.quantity)).toString();
    await db
      .update(commodityPriceRecords)
      .set({
        unitPrice: unitPriceDec.toString(),
        totalAmount,
        merchantName: optional(form, "merchant") || null,
        region: optional(form, "region") || null,
        notes: optional(form, "notes") || null,
      })
      .where(and(eq(commodityPriceRecords.id, id), eq(commodityPriceRecords.userId, userId)));
    refresh();
    return { ok: true, message: "رکورد قیمت ویرایش شد." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "ویرایش ناموفق بود." };
  }
}
