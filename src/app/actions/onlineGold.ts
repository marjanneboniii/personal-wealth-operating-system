"use server";

/**
 * Server action for registering Iranian online/digital gold platforms
 * (طلاسی، ملی‌گلد، میلی‌گلد، تکنوگلد، همراه گلد، دیجی‌کالا گلد، طلاین)
 * and personal 18K melted gold («آب‌شده ۱۸ عیار»).
 *
 * SECURITY — fail-closed and login-gated. Posts NO journal entry and opens NO
 * FIFO lot; it only creates the asset account identity so the user can buy/sell
 * grams through the normal transaction form.
 */
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { accounts, assetClasses, assets, wallets } from "@/db/schema";
import { KNOWN_WALLETS, walletKeyOf } from "@/features/setup/holdingWallets";
import { getSetupReadyUser } from "@/lib/authGuard";

export type RegisterOnlineGoldResult = {
  ok: boolean;
  message?: string;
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
    walletKind: string | null;
    walletName: string | null;
  };
};

const PERSONAL_GOLD_LABEL = "آب‌شده ۱۸ عیار";

function slugCode(platformName: string | null): string {
  if (!platformName) return "1300-MELTED";
  const found = KNOWN_WALLETS.find((w) => w.kind === "online_gold" && w.name === platformName);
  const rawAlias = found?.aliases[0] ?? platformName;
  const clean = rawAlias.replace(/[^a-zA-Z0-9]+/g, "").toUpperCase().slice(0, 12);
  return clean ? `GLD-${clean}` : `GLD-${Math.abs(walletKeyOf(platformName).length * 997)}`;
}

export async function registerOnlineGoldAction(platformName: string): Promise<RegisterOnlineGoldResult> {
  const user = await getSetupReadyUser();
  if (!user) return { ok: false, message: "برای ثبت باید وارد شوید." };

  const trimmed = (platformName ?? "").trim();
  const isPersonal = trimmed === PERSONAL_GOLD_LABEL || trimmed === "نگهداری شخصی";
  const matchedPlatform = isPersonal
    ? null
    : KNOWN_WALLETS.find(
        (w) =>
          w.kind === "online_gold" &&
          (walletKeyOf(w.name) === walletKeyOf(trimmed) ||
            w.aliases.some((a) => walletKeyOf(a) === walletKeyOf(trimmed))),
      ) ?? null;

  if (!isPersonal && !matchedPlatform) {
    return { ok: false, message: "پلتفرم طلای دیجیتال انتخاب‌شده معتبر نیست." };
  }

  try {
    // 1) Ensure `gold` asset class exists
    let [goldClass] = await db
      .select({ id: assetClasses.id, code: assetClasses.code, name: assetClasses.name })
      .from(assetClasses)
      .where(eq(assetClasses.code, "gold"))
      .limit(1);
    if (!goldClass) {
      [goldClass] = await db
        .insert(assetClasses)
        .values({ code: "gold", name: "طلا" })
        .onConflictDoNothing()
        .returning({ id: assetClasses.id, code: assetClasses.code, name: assetClasses.name });
      if (!goldClass) {
        [goldClass] = await db
          .select({ id: assetClasses.id, code: assetClasses.code, name: assetClasses.name })
          .from(assetClasses)
          .where(eq(assetClasses.code, "gold"))
          .limit(1);
      }
    }

    // 2) Ensure `GOLD18` asset exists
    let [goldAsset] = await db
      .select({ id: assets.id, symbol: assets.symbol, decimals: assets.decimals })
      .from(assets)
      .where(eq(assets.symbol, "GOLD18"))
      .limit(1);
    if (!goldAsset) {
      [goldAsset] = await db
        .insert(assets)
        .values({
          symbol: "GOLD18",
          name: "طلای ۱۸ عیار (گرم)",
          classId: goldClass.id,
          decimals: 3,
          pricingMethod: "manual",
        })
        .onConflictDoNothing()
        .returning({ id: assets.id, symbol: assets.symbol, decimals: assets.decimals });
      if (!goldAsset) {
        [goldAsset] = await db
          .select({ id: assets.id, symbol: assets.symbol, decimals: assets.decimals })
          .from(assets)
          .where(eq(assets.symbol, "GOLD18"))
          .limit(1);
      }
    }

    // 3) Ensure wallet exists for digital gold platform
    let walletId: string | null = null;
    if (matchedPlatform) {
      const [existingWallet] = await db
        .select({ id: wallets.id })
        .from(wallets)
        .where(
          and(
            eq(wallets.userId, user.id),
            eq(wallets.name, matchedPlatform.name),
            eq(wallets.kind, "online_gold"),
          ),
        )
        .limit(1);
      if (existingWallet) {
        walletId = existingWallet.id;
      } else {
        const [createdWallet] = await db
          .insert(wallets)
          .values({ userId: user.id, name: matchedPlatform.name, kind: "online_gold" })
          .returning({ id: wallets.id });
        walletId = createdWallet.id;
      }
    }

    // 4) Find or create tenant-scoped asset account
    const accountName = matchedPlatform
      ? `طلای دیجیتال - ${matchedPlatform.name}`
      : PERSONAL_GOLD_LABEL;
    const logoUrl = matchedPlatform?.logo ?? "/icons/gold/melted-gold18.svg?v=2";

    const [existingAccount] = await db
      .select({
        id: accounts.id,
        code: accounts.code,
        name: accounts.name,
      })
      .from(accounts)
      .where(
        and(
          eq(accounts.userId, user.id),
          eq(accounts.type, "asset"),
          eq(accounts.name, accountName),
        ),
      )
      .limit(1);

    let acct = existingAccount;
    let created = false;
    if (!acct) {
      const baseCode = slugCode(matchedPlatform?.name ?? null);
      let code = baseCode;
      let suffix = 2;
      for (;;) {
        const [dup] = await db
          .select({ id: accounts.id })
          .from(accounts)
          .where(and(eq(accounts.userId, user.id), eq(accounts.code, code)))
          .limit(1);
        if (!dup) break;
        code = `${baseCode}-${suffix++}`;
      }
      const [inserted] = await db
        .insert(accounts)
        .values({
          userId: user.id,
          code,
          name: accountName,
          type: "asset",
          assetId: goldAsset.id,
          walletId,
        })
        .returning({
          id: accounts.id,
          code: accounts.code,
          name: accounts.name,
        });
      acct = inserted;
      created = true;
    }

    revalidatePath("/assets");
    revalidatePath("/assets/financial");
    revalidatePath("/onboarding");
    revalidatePath("/new");
    revalidatePath("/portfolio");

    return {
      ok: true,
      created,
      account: {
        id: acct.id,
        code: acct.code,
        name: acct.name,
        type: "asset",
        symbol: "GOLD18",
        decimals: goldAsset.decimals ?? 3,
        logoUrl,
        classCode: "gold",
        className: goldClass.name ?? "طلا",
        walletKind: matchedPlatform ? "online_gold" : null,
        walletName: matchedPlatform?.name ?? null,
      },
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "ثبت طلای دیجیتال ناموفق بود.",
    };
  }
}
