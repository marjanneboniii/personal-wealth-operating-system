"use server";
import {getCurrentUser} from "@/lib/auth";
import { getSetupReadyUser } from "@/lib/authGuard";

/**
 * Server actions for registering funds and exchange-listed shares.
 *
 * SECURITY — fail-closed and login-gated, like every other write action. An
 * anonymous caller registers nothing.
 *
 * These create an asset IDENTITY. They post no journal entry and open no
 * position, so nothing here can move a balance or fabricate a FIFO lot.
 */
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { accounts, assetClasses, assets } from "@/db/schema";
import { registerInstrument, type InstrumentKind } from "@/features/funds/service";
import { searchFunds } from "@/features/funds/search";

export type RegisterInstrumentResult = {
  ok: boolean;
  message?: string;
  assetId?: string;
  created?: boolean;
  account?: {
    id: string;
    code: string;
    name: string;
    type: "asset";
    symbol: string;
    decimals: number;
    logoUrl: string | null;
    classCode: string | null;
    className: string | null;
  };
};

export async function searchFundsAction(query: string, kind?: string) {
  const user = await getCurrentUser();
  if (!user) return [];
  const validKind =
    kind === "gold" || kind === "fixed_income" || kind === "etf" || kind === "commodity" || kind === "retirement"
      ? kind
      : undefined;
  return searchFunds(query, { kind: validKind });
}

export async function registerInstrumentAction(
  kind: string,
  symbol: string,
  name?: string,
): Promise<RegisterInstrumentResult> {
  const user = await getSetupReadyUser();
  if (!user) return { ok: false, message: "برای ثبت باید وارد شوید." };
  if (kind !== "fund" && kind !== "stock") {
    return { ok: false, message: "نوع دارایی نامعتبر است." };
  }
  const trimmed = (symbol ?? "").trim();
  if (!trimmed) return { ok: false, message: "نماد را وارد کنید." };
  if (trimmed.length > 40) return { ok: false, message: "نماد بیش از حد طولانی است." };

  try {
    const result = await registerInstrument({
      kind: kind as InstrumentKind,
      symbol: trimmed,
      name,
      // The asset ACCOUNT this instrument is bought into belongs to the caller.
      // Never take an owner from the client — the session decides.
      userId: user.id,
    });
    let account: RegisterInstrumentResult["account"];
    if (result.accountId) {
      const [row] = await db
        .select({
          id: accounts.id,
          code: accounts.code,
          name: accounts.name,
          symbol: assets.symbol,
          decimals: assets.decimals,
          logoUrl: assets.logoUrl,
          classCode: assetClasses.code,
          className: assetClasses.name,
        })
        .from(accounts)
        .leftJoin(assets, eq(assets.id, accounts.assetId))
        .leftJoin(assetClasses, eq(assetClasses.id, assets.classId))
        .where(eq(accounts.id, result.accountId))
        .limit(1);
      if (row) {
        account = {
          id: row.id,
          code: row.code,
          name: row.name,
          type: "asset",
          symbol: row.symbol ?? result.symbol,
          decimals: row.decimals ?? 2,
          logoUrl: row.logoUrl ?? null,
          classCode: row.classCode ?? (kind === "fund" ? "fund" : "stock"),
          className: row.className ?? (kind === "fund" ? "صندوق سرمایه‌گذاری" : "سهام"),
        };
      }
    }
    revalidatePath("/assets");
    revalidatePath("/assets/financial");
    revalidatePath("/onboarding");
    // The purchase form lists asset accounts, so a newly registered instrument
    // must appear there on the very next visit rather than a cache lifetime later.
    revalidatePath("/new");
    revalidatePath("/portfolio");
    return { ok: true, assetId: result.assetId, created: result.created, account };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "ثبت ناموفق بود.",
    };
  }
}
