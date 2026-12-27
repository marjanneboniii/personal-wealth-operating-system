"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, assets, entryFxSnapshots, wallets } from "@/db/schema";
import { D } from "@/domain/decimal";
import { ensureSystemAccount } from "@/features/accounts/systemAccounts";
import { RECONCILE_EQUITY_CODE, RECONCILE_EQUITY_NAME } from "@/features/reconcile/service";
import { postEntry } from "@/features/ledger/service";
import { ensureAuth } from "@/lib/authGuard";
import { todayIso } from "@/lib/format";
import { getWritableUsdIrtRateForUser } from "@/lib/fx";

export type CryptoHoldingOption = {
  accountId: string;
  assetId: string;
  name: string;
  symbol: string;
  walletName: string | null;
  decimals: number;
};

/** Active crypto holding accounts owned by the current user (volatile crypto only — excludes fiat & stablecoins). */
export async function listUserCryptoHoldingOptions(): Promise<CryptoHoldingOption[]> {
  const user = await ensureAuth();
  const rows = (await db.execute(sql`
    select
      a.id as "accountId",
      a.asset_id as "assetId",
      a.name,
      ast.symbol,
      w.name as "walletName",
      coalesce(ast.decimals, 8)::int as decimals
    from accounts a
    join assets ast on ast.id = a.asset_id and ast.deleted_at is null
    left join asset_classes ac on ac.id = ast.class_id
    left join wallets w on w.id = a.wallet_id
    where a.user_id = ${user.id}::uuid
      and a.type = 'asset'
      and a.deleted_at is null
      and a.is_active = true
      and upper(ast.symbol) not in ('IRT', 'IRR', 'USD', 'EUR', 'AED', 'SAR', 'OMR', 'TRY', 'GBP', 'KWD', 'USDT', 'USDC', 'USDG', 'USDE', 'USDS', 'PYUSD', 'DAI', 'BUSD', 'FDUSD', 'USDD')
      and (lower(coalesce(ac.code, '')) = 'crypto' or ac.name in ('رمزارز', 'رمز ارز', 'Crypto'))
    order by ast.symbol, a.name
  `)) as { rows: CryptoHoldingOption[] };
  return rows.rows;
}

const schema = z.object({
  accountId: z.string().uuid("حساب رمزارز را انتخاب کنید."),
  extraQuantity: z
    .string()
    .trim()
    .refine((v) => /^\d+(?:\.\d{1,12})?$/.test(v) && D(v).gt(0), "مقدار اضافی باید بزرگ‌تر از صفر باشد."),
  avgBuyPriceUsd: z
    .string()
    .trim()
    .refine((v) => /^\d+(?:\.\d{1,8})?$/.test(v) && D(v).gt(0), "میانگین خرید دلاری باید بزرگ‌تر از صفر باشد."),
  entryDate: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || todayIso())
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= todayIso(), "تاریخ باید امروز یا گذشته باشد."),
  note: z.string().trim().max(120).optional(),
});

export type AdjustCryptoResult = { ok: boolean; message: string; entryId?: string };

/**
 * Adds forgotten/unrecorded crypto balance to an existing holding account.
 *
 * ACCOUNTING INTEGRITY:
 *   • Posts a balanced `adjustment` entry against equity 3020 («اختلاف تطبیق حساب‌ها»).
 *   • Never touches bank/cash balances, income, expenses, budgets, or savings rate.
 *   • Opens a FIFO cost-basis lot at the user-entered average buy price (USD),
 *     so subsequent sells compute accurate realized P&L (4100).
 */
export async function addForgottenCryptoBalanceAction(input: {
  accountId: string;
  extraQuantity: string;
  avgBuyPriceUsd: string;
  entryDate?: string;
  note?: string;
}): Promise<AdjustCryptoResult> {
  const user = await ensureAuth();
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "اطلاعات واردشده معتبر نیست." };
  }

  const { accountId, extraQuantity, avgBuyPriceUsd, entryDate, note } = parsed.data;
  const qty = D(extraQuantity);
  const unitUsd = D(avgBuyPriceUsd);
  const costBase = qty.mul(unitUsd);

  const fx = await getWritableUsdIrtRateForUser(user.id);
  const fxRate = D(fx.rate);

  try {
    const entry = await db.transaction(async (tx) => {
      const [acc] = await tx
        .select({
          id: accounts.id,
          name: accounts.name,
          assetId: accounts.assetId,
          symbol: assets.symbol,
          walletName: wallets.name,
        })
        .from(accounts)
        .innerJoin(assets, eq(assets.id, accounts.assetId))
        .leftJoin(wallets, eq(wallets.id, accounts.walletId))
        .where(
          and(
            eq(accounts.id, accountId),
            eq(accounts.userId, user.id),
            eq(accounts.type, "asset"),
            isNull(accounts.deletedAt),
          ),
        )
        .limit(1);

      if (!acc || !acc.assetId) {
        throw new Error("حساب رمزارز انتخاب‌شده پیدا نشد.");
      }

      const equity = await ensureSystemAccount({
        code: RECONCILE_EQUITY_CODE,
        name: RECONCILE_EQUITY_NAME,
        type: "equity",
        userId: user.id,
        client: tx,
      });
      if (!equity) {
        throw new Error("حساب «اختلاف تطبیق» در دسترس نیست.");
      }

      const desc = `اصلاح موجودی رمزارز «${acc.name}» — موجودی فراموش‌شده${note ? `: ${note}` : ""}`;
      const posted = await postEntry(
        {
          entryDate,
          type: "adjustment",
          description: desc,
          source: "manual",
          userId: user.id,
          postings: [
            {
              accountId: acc.id,
              assetId: acc.assetId,
              quantity: qty.toString(),
              baseValue: costBase.toString(),
              memo: "افزودن موجودی فراموش‌شده",
            },
            {
              accountId: equity.id,
              assetId: acc.assetId,
              quantity: qty.neg().toString(),
              baseValue: costBase.neg().toString(),
              memo: "موازنه حقوق مالکانه (بدون تغییر پول نقد)",
            },
          ],
          openLot: {
            accountId: acc.id,
            assetId: acc.assetId,
            quantity: qty.toString(),
            costBase: costBase.toString(),
            openedAt: entryDate,
          },
        },
        tx,
      );

      await tx
        .insert(entryFxSnapshots)
        .values({
          entryId: posted.id,
          irtAmount: costBase.mul(fxRate).toFixed(0),
          usdAmount: costBase.toString(),
          fxRate: fxRate.toString(),
          rateSource: fx.source,
          rateDate: entryDate,
        })
        .onConflictDoNothing();

      return posted;
    });

    revalidatePath("/assets/financial");
    revalidatePath("/crypto");
    revalidatePath("/transactions");
    revalidatePath("/dashboard");

    return {
      ok: true,
      message: "موجودی فراموش‌شده همراه با لات میانگین خرید ثبت شد و اثری روی پول نقد، درآمد یا هزینه نداشت.",
      entryId: entry.id,
    };
  } catch (err: any) {
    return { ok: false, message: err?.message ?? "ثبت اصلاح موجودی انجام نشد." };
  }
}
