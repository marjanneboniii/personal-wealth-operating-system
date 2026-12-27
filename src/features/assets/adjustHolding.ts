import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { accounts, assets, entryFxSnapshots, entryReviews } from "@/db/schema";
import { D } from "@/domain/decimal";
import { isLiquidAccount } from "@/features/accounts/classification";
import { ensureSystemAccount } from "@/features/accounts/systemAccounts";
import { postEntry } from "@/features/ledger/service";
import { RECONCILE_EQUITY_CODE, RECONCILE_EQUITY_NAME } from "@/features/reconcile/service";
import { getWritableUsdIrtRateForUser } from "@/lib/fx";
import { todayIso } from "@/lib/format";

export type AdjustCryptoHoldingInput = {
  userId: string;
  accountId: string;
  /** Additional quantity discovered in the wallet (must be > 0). */
  extraQty: string;
  /** Average buy price per 1 unit in USD (must be > 0). */
  avgBuyPriceUsd: string;
  /** ISO date YYYY-MM-DD (defaults to today). */
  entryDate?: string;
  note?: string;
};

export type AdjustCryptoHoldingResult = {
  ok: boolean;
  message: string;
  entryId?: string;
  baseValue?: string;
};

/**
 * Adds forgotten/unrecorded quantity to an existing crypto holding WITHOUT
 * touching cash/bank accounts or inflating income/expense/budgets.
 *
 *   • Debit  crypto holding account  (+extraQty, +baseValue)
 *   • Credit 3020 اختلاف تطبیق حساب‌ها (-baseValue)
 *   • Open a FIFO lot at the user-supplied average buy price so future sells
 *     compute accurate realized P&L (4100).
 */
export async function adjustCryptoHoldingWithCostBasis(
  input: AdjustCryptoHoldingInput,
): Promise<AdjustCryptoHoldingResult> {
  const entryDate = input.entryDate?.trim() || todayIso();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate) || entryDate > todayIso()) {
    return { ok: false, message: "تاریخ باید امروز یا گذشته باشد." };
  }

  let extraQty;
  let avgPrice;
  try {
    extraQty = D(input.extraQty);
    avgPrice = D(input.avgBuyPriceUsd);
  } catch {
    return { ok: false, message: "مقدار و میانگین خرید باید عدد معتبر باشند." };
  }
  if (!extraQty.gt(0)) {
    return { ok: false, message: "مقدار اضافه‌شده باید بزرگ‌تر از صفر باشد." };
  }
  if (!avgPrice.gt(0)) {
    return { ok: false, message: "میانگین خرید باید بزرگ‌تر از صفر باشد." };
  }

  const baseValue = extraQty.mul(avgPrice);
  const fx = await getWritableUsdIrtRateForUser(input.userId);
  const fxRate = D(fx.rate);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        id: accounts.id,
        name: accounts.name,
        type: accounts.type,
        assetId: accounts.assetId,
        symbol: assets.symbol,
        assetName: assets.name,
      })
      .from(accounts)
      .innerJoin(assets, eq(assets.id, accounts.assetId))
      .where(
        and(
          eq(accounts.id, input.accountId),
          eq(accounts.userId, input.userId),
          eq(accounts.type, "asset"),
          eq(accounts.isActive, true),
          isNull(accounts.deletedAt),
          isNull(assets.deletedAt),
        ),
      )
      .limit(1);

    if (!row || !row.assetId) {
      return { ok: false, message: "دارایی رمزارزی انتخاب‌شده پیدا نشد." };
    }
    if (isLiquidAccount({ symbol: row.symbol })) {
      return { ok: false, message: "برای حساب‌های بانکی و نقدی از بخش تطبیق موجودی استفاده کنید." };
    }

    const equity = await ensureSystemAccount({
      code: RECONCILE_EQUITY_CODE,
      name: RECONCILE_EQUITY_NAME,
      type: "equity",
      userId: input.userId,
      client: tx,
    });
    if (!equity) {
      return { ok: false, message: "حساب «اختلاف تطبیق حساب‌ها» ساخته نشد." };
    }

    const note = (input.note ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    const description = `اصلاح موجودی «${row.name}» — موجودی فراموش‌شده${note ? `: ${note}` : ""}`;

    const entry = await postEntry(
      {
        entryDate,
        type: "adjustment",
        description,
        source: "manual",
        userId: input.userId,
        postings: [
          {
            accountId: row.id,
            assetId: row.assetId,
            quantity: extraQty.toString(),
            baseValue: baseValue.toString(),
            memo: "افزودن موجودی فراموش‌شده",
          },
          {
            accountId: equity.id,
            assetId: row.assetId,
            quantity: extraQty.neg().toString(),
            baseValue: baseValue.neg().toString(),
            memo: "موازنه حقوق مالکانه (بدون تغییر پول نقد)",
          },
        ],
        openLot: {
          accountId: row.id,
          assetId: row.assetId,
          quantity: extraQty.toString(),
          costBase: baseValue.toString(),
          openedAt: entryDate,
        },
      },
      tx,
    );

    const irtAmount = fxRate.gt(0) ? baseValue.mul(fxRate).toFixed(0) : "0";
    await tx
      .insert(entryFxSnapshots)
      .values({
        entryId: entry.id,
        irtAmount,
        usdAmount: baseValue.toString(),
        fxRate: fxRate.toString(),
        rateSource: fx.source,
        rateDate: entryDate,
      })
      .onConflictDoNothing();
    await tx.insert(entryReviews).values({ entryId: entry.id }).onConflictDoNothing();

    return {
      ok: true,
      message: `مقدار ${extraQty.toString()} به «${row.name}» اضافه شد و لات بهای تمام‌شده ثبت گردید.`,
      entryId: entry.id,
      baseValue: baseValue.toString(),
    };
  });
}
