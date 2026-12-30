import AssetLogo from "@/components/ui/AssetLogo";
import { getBankLogo, getCryptoLogo, normalizeBrandKey } from "@/features/branding/persianIcons";
import { SUPPORTED_CRYPTO_ASSETS } from "@/features/pricing/supportedAssets";
import { findOnlineGoldPlatform, knownWalletOf, walletLogoFor } from "@/features/setup/holdingWallets";
import { setupBankLogoFor, setupBankNetworkLogoFor } from "@/features/setup/bankCatalog";

const CRYPTO_SYMBOL_BY_NAME = new Map<string, string>();
for (const asset of SUPPORTED_CRYPTO_ASSETS) {
  CRYPTO_SYMBOL_BY_NAME.set(normalizeBrandKey(asset.symbol), asset.symbol);
  CRYPTO_SYMBOL_BY_NAME.set(normalizeBrandKey(asset.name), asset.symbol);
  CRYPTO_SYMBOL_BY_NAME.set(normalizeBrandKey(asset.displayName), asset.symbol);
}
// Keep legacy DB-stored Persian & English aliases mapped to their token logos.
for (const alias of ["یو اس دی سی", "یواس‌دی‌سی", "یو اس دی کوین", "usd coin", "usdc"]) {
  CRYPTO_SYMBOL_BY_NAME.set(normalizeBrandKey(alias), "USDC");
}
for (const alias of ["یو اس دی جی", "یواس‌دی‌جی", "دلار جهانی", "گلوبال دلار", "global dollar", "usdg"]) {
  CRYPTO_SYMBOL_BY_NAME.set(normalizeBrandKey(alias), "USDG");
}
for (const [symbol, aliases] of [
  ["ETH", ["اتریوم", "ethereum", "eth"]],
  ["BTC", ["بیت کوین", "بیت‌کوین", "bitcoin", "btc"]],
  ["USDT", ["تتر", "tether", "usdt"]],
  ["BNB", ["بایننس کوین", "بی ان بی", "bnb", "binancecoin"]],
  ["SOL", ["سولانا", "solana", "sol"]],
  ["HYPE", ["هایپ", "هایپرلیکویید", "هایپر لیکویید", "هایپرلیکوئید", "هایپر لیکوئید", "hyperliquid", "hype"]],
  ["XAUT", ["تتر گلد", "تترگلد", "tether gold", "xaut"]],
  ["PAXG", ["پکس گلد", "پکس‌گلد", "پاکس گلد", "pax gold", "paxg"]],
] as const) {
  for (const alias of aliases) {
    CRYPTO_SYMBOL_BY_NAME.set(normalizeBrandKey(alias), symbol);
  }
}

function inferSymbolFromName(rawName: string): string {
  const key = normalizeBrandKey(rawName);
  if (!key) return "";
  if (key === "تومان" || key === "ریال" || key === "irt" || key === "irr") return "IRT";
  if (key === "دلار" || key === "usd") return "USD";
  return CRYPTO_SYMBOL_BY_NAME.get(key) ?? "";
}

type SpecialAccountKind = "salary" | "income" | "profit" | "rent" | "cash" | "opening" | "debt" | "installment";

function detectSpecialAccountKind(name: string, entryType?: string | null): SpecialAccountKind | null {
  const n = name.trim().toLowerCase();
  if (/حقوق|دستمزد|فیش|مزایا|عیدی|پاداش|salary|payroll/.test(n)) return "salary";
  if (/سود|سپرده|سهام|بهره|dividend|profit|interest/.test(n)) return "profit";
  if (/اجاره|رهن|ملک|rent/.test(n)) return "rent";
  if (/نقد|کیف\s*پول\s*نقد|صندوق\s*نقد|cash/.test(n)) return "cash";
  if (/موجودی\s*آغازین|افتتاحیه|سرمایه/.test(n)) return "opening";
  if (/قسط|اقساط|بازپرداخت|installment/.test(n)) return "installment";
  if (/بدهی|وام|تسهیلات|چک/.test(n)) return "debt";
  if (/درآمد|فریلنس|پروژه|کسب|فروش|کارمزد|income|freelance/.test(n) || entryType === "income") return "income";
  return null;
}

const SPECIAL_STYLES: Record<SpecialAccountKind, { bg: string; ink: string; label: string }> = {
  salary: { bg: "#e7f6f0", ink: "#157a5e", label: "حقوق و دستمزد" },
  income: { bg: "#e6faf4", ink: "#0f7e6c", label: "درآمد" },
  profit: { bg: "#e5f7fb", ink: "#0e7490", label: "سود و بازده" },
  rent: { bg: "#eef1f5", ink: "#2b3a4a", label: "اجاره" },
  cash: { bg: "#f5ebe4", ink: "#8b4c24", label: "نقد و صندوق" },
  opening: { bg: "#eef1f5", ink: "#334155", label: "موجودی آغازین" },
  debt: { bg: "#fdeced", ink: "#b4232c", label: "بدهی و تعهد" },
  installment: { bg: "#fef7e8", ink: "#b87a1a", label: "پرداخت اقساط" },
};

/** Circular pastel minimal Tavazon logo for single-logo non-bank/non-exchange accounts (salary, income, etc.). */
function SpecialAccountMark({ kind, size, title }: { kind: SpecialAccountKind; size: number; title: string }) {
  const style = SPECIAL_STYLES[kind];
  const svgSize = Math.round(size * 0.56);
  const stroke = {
    fill: "none",
    stroke: style.ink,
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <span
      className="acct-special-mark"
      style={{
        width: size,
        height: size,
        background: style.bg,
        color: style.ink,
      }}
      role="img"
      aria-label={title || style.label}
      title={title || style.label}
    >
      <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" aria-hidden="true">
        {kind === "salary" && (
          <>
            <rect x="3" y="7" width="18" height="13" rx="2.5" {...stroke} />
            <path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7" {...stroke} />
            <circle cx="12" cy="13.5" r="2.2" {...stroke} />
          </>
        )}
        {kind === "income" && (
          <>
            <path d="M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0Z" {...stroke} />
            <path d="M12 16V8" {...stroke} />
            <path d="M8.75 11.25 12 8l3.25 3.25" {...stroke} />
          </>
        )}
        {kind === "profit" && (
          <>
            <path d="M4 17l5-5 4 3 7-8" {...stroke} />
            <path d="M15 7h5v5" {...stroke} />
          </>
        )}
        {kind === "rent" && (
          <>
            <path d="M3.5 11 12 4l8.5 7" {...stroke} />
            <path d="M6 9.5V19h12V9.5" {...stroke} />
            <path d="M10 19v-5h4v5" {...stroke} />
          </>
        )}
        {kind === "cash" && (
          <>
            <rect x="3" y="6" width="18" height="12" rx="2.5" {...stroke} />
            <circle cx="12" cy="12" r="2.4" {...stroke} />
            <path d="M6.5 9.5v5M17.5 9.5v5" {...stroke} />
          </>
        )}
        {kind === "opening" && (
          <>
            <path d="M12 3 4 7.5 12 12l8-4.5L12 3Z" {...stroke} />
            <path d="M4 12l8 4.5 8-4.5" {...stroke} />
            <path d="M4 16.5 12 21l8-4.5" {...stroke} />
          </>
        )}
        {kind === "debt" && (
          <>
            <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z" {...stroke} />
            <path d="M9.5 12h5" {...stroke} />
          </>
        )}
        {kind === "installment" && (
          <>
            <rect x="4" y="5" width="16" height="15" rx="2.5" {...stroke} />
            <path d="M8 3.5v3M16 3.5v3M4 9.5h16" {...stroke} />
            <path d="m9.2 14.5 2 2 3.8-3.8" {...stroke} />
          </>
        )}
      </svg>
    </span>
  );
}

/**
 * Renders ONE unified account mark (never two logos side-by-side):
 * - Exchange/wallet + currency (e.g. «یو اس دی کوین - بیت‌پین», «تومان - بیت‌پین»):
 *   Exchange logo as the main plate with the currency logo neatly nested in its corner.
 * - Single-logo salary / income / profit / cash accounts:
 *   Dedicated circular pastel Tavazon icon.
 * - Regular bank account: bank logo.
 */
export default function ReceiptAccountLogo({
  accountName,
  symbol,
  size = 26,
  entryType,
}: {
  accountName: string;
  symbol?: string | null;
  size?: number;
  entryType?: string | null;
}) {
  const trimmed = accountName.trim();
  const parts = trimmed.split(/\s+[-—–]\s+/);
  const hasPlaceSeparator = parts.length >= 2;
  const assetPart = hasPlaceSeparator ? parts.slice(0, -1).join(" - ").trim() : trimmed;
  const placePart = hasPlaceSeparator ? parts[parts.length - 1].trim() : "";

  const placeWallet = knownWalletOf(placePart) ?? knownWalletOf(trimmed);
  const placeLogo = placeWallet ? walletLogoFor(placeWallet.name) : null;
  const placeLabel = placeWallet?.name ?? (placePart || trimmed);

  const explicitSymbol = (symbol ?? "").trim().toUpperCase();
  const effectiveSymbol = explicitSymbol || inferSymbolFromName(assetPart);
  const isToman = effectiveSymbol === "IRT" || effectiveSymbol === "IRR";
  const isCrypto = Boolean(effectiveSymbol && getCryptoLogo(effectiveSymbol));
  const isMeltedGold = /آب[\s‌]*شده/.test(assetPart) || /آب[\s‌]*شده/.test(trimmed);
  const isGold18 =
    effectiveSymbol === "GOLD18" ||
    effectiveSymbol === "GOLD24" ||
    /طلای\s*(دیجیتال|۱۸|18|۲۴|24)/.test(assetPart) ||
    isMeltedGold;
  const subSize = Math.max(12, Math.round(size * 0.46));

  // 0) Digital Gold Platform + 18K Gold badge (e.g. «طلای دیجیتال - طلاسی», «طلای دیجیتال - تکنوگلد»):
  //    Platform logo as base, dedicated 18K gold emblem nested inside its corner.
  const goldPlatformMatch = isGold18 && !isMeltedGold ? findOnlineGoldPlatform(trimmed) : null;
  const effectiveGoldPlaceLogo = placeLogo ?? goldPlatformMatch?.logo ?? null;
  const effectiveGoldPlaceLabel = placeWallet?.name ?? goldPlatformMatch?.name ?? placeLabel;
  if (isGold18 && !isMeltedGold && effectiveGoldPlaceLogo) {
    return (
      <span className="acct-composed-mark" style={{ width: size, height: size }}>
        <AssetLogo
          userLogoUrl={effectiveGoldPlaceLogo}
          brandName={effectiveGoldPlaceLabel}
          name={effectiveGoldPlaceLabel}
          size={size}
          title={effectiveGoldPlaceLabel}
          fill
        />
        <span className="acct-composed-sub">
          <AssetLogo
            userLogoUrl="/icons/gold/gold18.svg?v=2"
            name="طلای ۱۸ عیار"
            size={subSize}
            title="طلای ۱۸ عیار"
            fill
          />
        </span>
      </span>
    );
  }

  // 0b) Standalone melted 18K gold («آب‌شده ۱۸ عیار») or generic 18K gold («طلای ۱۸ عیار»)
  if (isGold18) {
    const goldLogo = isMeltedGold ? "/icons/gold/melted-gold18.svg?v=2" : "/icons/gold/gold18.svg?v=2";
    return (
      <AssetLogo
        userLogoUrl={goldLogo}
        name={isMeltedGold ? "آب‌شده ۱۸ عیار" : "طلای ۱۸ عیار"}
        size={size}
        title={isMeltedGold ? "آب‌شده ۱۸ عیار" : "طلای ۱۸ عیار"}
        fill
      />
    );
  }

  // 1) Exchange/Wallet + Cryptocurrency (e.g. «یو اس دی کوین - بیت‌پین»):
  //    Exchange logo as base, currency logo nested inside its corner.
  if (isCrypto && placeLogo) {
    return (
      <span className="acct-composed-mark" style={{ width: size, height: size }}>
        <AssetLogo
          userLogoUrl={placeLogo}
          brandName={placeLabel}
          name={placeLabel}
          size={size}
          title={placeLabel}
          fill
        />
        <span className="acct-composed-sub">
          <AssetLogo
            symbol={effectiveSymbol}
            name={assetPart || trimmed}
            assetClassName="رمزارز"
            size={subSize}
            title={assetPart || effectiveSymbol}
            fill
          />
        </span>
      </span>
    );
  }

  // 2) Exchange/Brokerage + Toman (e.g. «تومان - بیت‌پین», «تومان - کارگزاری مفید»):
  //    Exchange logo as base, Toman «ت» logo nested inside its corner.
  if (isToman && placeLogo) {
    return (
      <span className="acct-composed-mark" style={{ width: size, height: size }}>
        <AssetLogo
          userLogoUrl={placeLogo}
          brandName={placeLabel}
          name={placeLabel}
          size={size}
          title={placeLabel}
          fill
        />
        <span className="acct-composed-sub">
          <AssetLogo symbol="IRT" name="تومان" size={subSize} title="تومان" fill />
        </span>
      </span>
    );
  }

  // 3) Standalone Cryptocurrency (no exchange/wallet)
  if (isCrypto) {
    return (
      <AssetLogo
        symbol={effectiveSymbol}
        name={assetPart || trimmed}
        assetClassName="رمزارز"
        size={size}
        title={assetPart || effectiveSymbol}
      />
    );
  }

  // 4) Named exchange/wallet without an explicit asset symbol
  if (placeLogo) {
    return (
      <AssetLogo
        userLogoUrl={placeLogo}
        brandName={placeLabel}
        name={placeLabel}
        size={size}
        title={placeLabel}
      />
    );
  }

  // 5) Official bank / payment-institution / international card or service logo (e.g. Sunrate + Visa, PayPal, Wise, Bank Muscat)
  const setupLogo = setupBankLogoFor(trimmed) ?? setupBankLogoFor(placePart) ?? setupBankLogoFor(assetPart);
  if (setupLogo) {
    const setupNetworkLogo =
      setupBankNetworkLogoFor(trimmed) ?? setupBankNetworkLogoFor(placePart) ?? setupBankNetworkLogoFor(assetPart);
    if (setupNetworkLogo) {
      return (
        <span className="acct-composed-mark" style={{ width: size, height: size }}>
          <AssetLogo assetType="bank" brandName={trimmed} name={trimmed} userLogoUrl={setupLogo} size={size} title={trimmed} fill />
          <span className="acct-composed-sub">
            <AssetLogo userLogoUrl={setupNetworkLogo} name="ویزا" size={subSize} title="ویزا" fill />
          </span>
        </span>
      );
    }
    return <AssetLogo assetType="bank" brandName={trimmed} name={trimmed} userLogoUrl={setupLogo} size={size} title={trimmed} />;
  }

  // 5b) Iranian bank account (check before special/income fallback so real banks always keep their logo)
  if (getBankLogo(trimmed)) {
    return <AssetLogo assetType="bank" brandName={trimmed} name={trimmed} size={size} />;
  }

  // 6) Foreign fiat currency (e.g. USD, EUR)
  if (effectiveSymbol && !isToman) {
    return <AssetLogo symbol={effectiveSymbol} name={assetPart || trimmed} size={size} title={assetPart || effectiveSymbol} />;
  }

  // 7) Dedicated single circular pastel logo for salary, income, profit, rent, cash, opening, debt
  const specialKind = detectSpecialAccountKind(trimmed, entryType);
  if (specialKind) {
    return <SpecialAccountMark kind={specialKind} size={size} title={trimmed} />;
  }

  // 8) Literal «تومان» cash account
  if (isToman && (normalizeBrandKey(assetPart) === "تومان" || normalizeBrandKey(trimmed) === "تومان")) {
    return <AssetLogo symbol="IRT" name="تومان" size={size} title="تومان" />;
  }

  return <AssetLogo assetType="bank" brandName={trimmed} name={trimmed} size={size} />;
}
