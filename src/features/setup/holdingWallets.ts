/**
 * Where a coin is HELD — pure helpers shared by the setup wizard (client), the
 * setup service (server) and the accounts page.
 *
 * A coin is not a wallet. The same stablecoin lives in many places (USDT alone
 * circulates on 100+ chains and sits on every exchange), and one place holds
 * many coins: an exchange account may hold USDT and USDC, a Safe may hold
 * USDe, a Ledger only DAI. So every holding line is (coin, place); lines of
 * the same place share one `wallets` row, each coin being its own account
 * inside it, named «<ارز> - <محل>».
 *
 * The wizard offers places ONLY as a pick list (no free typing), so the stored
 * name is always the catalogue's Persian name below. Aliases keep older or
 * API-supplied spellings («MetaMask», «gnosis safe») mapping to the same place.
 *
 * LOGOS are local files (CSP allows only same-origin images, and remote CDNs
 * are unreliable from Iran). Global wallets and exchanges come from
 * DefiLlama's protocol icons; Iranian exchanges and Ledger from their own
 * sites' icons.
 */

/** Grouping key for a place name: case, spacing, ZWNJ and Arabic ی/ک folded. */
export function walletKeyOf(name: string | null | undefined): string {
  return (name ?? "")
    .replace(/‌/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Identity of one holding line: the same coin may sit in two places, never twice in one. */
export function holdingKeyOf(symbol: string, walletName: string | null | undefined): string {
  return `${symbol.trim().toUpperCase()}@${walletKeyOf(canonicalWalletName(walletName))}`;
}

export type WalletKind = "exchange" | "hot" | "cold" | "broker" | "online_gold";

export type KnownWallet = {
  /** Persian display name — what is stored and shown. */
  name: string;
  kind: WalletKind;
  /** «ir» = an Iranian exchange: the only kind of exchange that holds Toman. */
  region?: "ir";
  /** Local logo, when one exists. */
  logo?: string;
  /** Other spellings (English, spaced, without ZWNJ). */
  aliases: string[];
};

const L = "/icons/wallets";
const G = "/icons/gold";

/** The pick list, in display order: Iranian exchanges, global exchanges, brokerages, gold platforms, then wallets. */
export const KNOWN_WALLETS: KnownWallet[] = [
  { name: "نوبیتکس", kind: "exchange", region: "ir", logo: "/ir-icons/brands/nobitex.svg", aliases: ["nobitex"] },
  { name: "بیت‌پین", kind: "exchange", region: "ir", logo: `${L}/bitpin.png`, aliases: ["bitpin", "بیت پین"] },
  { name: "آبان‌تتر", kind: "exchange", region: "ir", logo: `${L}/abantether.png`, aliases: ["abantether", "aban tether", "آبان تتر"] },
  { name: "والکس", kind: "exchange", region: "ir", logo: `${L}/wallex.png`, aliases: ["wallex"] },
  { name: "رمزینکس", kind: "exchange", region: "ir", logo: `${L}/ramzinex.png`, aliases: ["ramzinex"] },
  { name: "تبدیل", kind: "exchange", region: "ir", logo: `${L}/tabdeal.png`, aliases: ["tabdeal"] },
  { name: "بایننس", kind: "exchange", logo: `${L}/binance.png`, aliases: ["binance"] },
  { name: "او‌کی‌ایکس", kind: "exchange", logo: `${L}/okx.png`, aliases: ["okx", "اوکی ایکس"] },
  { name: "بای‌بیت", kind: "exchange", logo: `${L}/bybit.png`, aliases: ["bybit", "بای بیت"] },
  { name: "کوکوین", kind: "exchange", logo: `${L}/kucoin.png`, aliases: ["kucoin"] },
  { name: "بیت‌گت", kind: "exchange", logo: `${L}/bitget.png`, aliases: ["bitget", "بیت گت"] },
  { name: "ال‌بانک", kind: "exchange", logo: `${L}/lbank.png`, aliases: ["lbank", "l bank", "ال بانک", "البانک"] },
  { name: "بیت‌یونیکس", kind: "exchange", logo: `${L}/bitunix.png`, aliases: ["bitunix", "بیت یونیکس", "بیتیونیکس"] },
  { name: "کوین‌بیس", kind: "exchange", logo: `${L}/coinbase.png`, aliases: ["coinbase", "کوین بیس"] },

  // Perp DEXes — on-chain trading venues. Margin is a stablecoin (USDC) moved
  // in from a self-custody wallet; what it is worth today is the venue's own
  // account value, which goes up and down with open positions.
  { name: "هایپرلیکوئید", kind: "exchange", logo: `${L}/hyperliquid.png`, aliases: ["hyperliquid", "hyper liquid", "هایپر لیکوئید"] },
  { name: "لایتر", kind: "exchange", logo: `${L}/lighter.png`, aliases: ["lighter", "lighter.xyz"] },
  // Lighter's separate venue on Robinhood Chain (robinhoodchain.lighter.xyz).
  { name: "لایتر رابین‌هود", kind: "exchange", logo: `${L}/lighter.png`, aliases: ["lighter robinhood", "robinhood lighter", "لایتر رابین هود"] },
  { name: "اوندو پرپس", kind: "exchange", logo: `${L}/ondo-perps.png`, aliases: ["ondo perps", "ondoperps", "ondo perp", "اوندو پرپ"] },
  { name: "آرکوس", kind: "exchange", logo: `${L}/arcus.png`, aliases: ["arcus", "arcus.xyz"] },
  { name: "تی‌ایکس‌فلو", kind: "exchange", logo: `${L}/txflow.png`, aliases: ["txflow", "tx flow", "txflow.com", "تی ایکس فلو"] },
  { name: "هیباچی", kind: "exchange", logo: `${L}/hibachi.png`, aliases: ["hibachi", "hibachi.xyz"] },
  { name: "واریشنال", kind: "exchange", logo: `${L}/variational.png`, aliases: ["variational", "variational.io", "omni", "واریاشنال"] },
  { name: "انتروپی", kind: "exchange", logo: `${L}/entropy.png`, aliases: ["entropy", "entropy.io"] },

  // Brokerages — Toman only. Tehran-exchange shares, gold and fixed-income
  // funds and online gold are bought and sold with the Toman held here.
  { name: "کارگزاری مفید", kind: "broker", logo: "/icons/brokers/mofid.png", aliases: ["mofid", "emofid", "مفید", "کارگزاری مفيد"] },
  { name: "کارگزاری آگاه", kind: "broker", logo: "/icons/brokers/agah.png", aliases: ["agah", "آگاه"] },
  { name: "کارگزاری فارابی", kind: "broker", logo: "/icons/brokers/farabi.png", aliases: ["farabi", "farabixo", "فارابی"] },
  { name: "کارگزاری کاریزما", kind: "broker", logo: "/icons/brokers/charisma.png", aliases: ["charisma", "کاریزما"] },

  // Iranian digital gold platforms (18K online gold, stored in grams).
  { name: "طلاسی", kind: "online_gold", region: "ir", logo: `${G}/talasea.svg`, aliases: ["talasea", "talasea.ir", "طلا سی"] },
  { name: "ملی‌گلد", kind: "online_gold", region: "ir", logo: `${G}/melligold.svg`, aliases: ["melligold", "melli gold", "ملی گلد"] },
  { name: "میلی‌گلد", kind: "online_gold", region: "ir", logo: `${G}/milli.svg`, aliases: ["milli", "milli.gold", "milli gold", "میلی", "میلی گلد"] },
  { name: "تکنوگلد", kind: "online_gold", region: "ir", logo: `${G}/technogold.svg`, aliases: ["technogold", "techno gold", "تکنو گلد"] },
  { name: "همراه گلد", kind: "online_gold", region: "ir", logo: `${G}/hamrahgold.svg`, aliases: ["hamrahgold", "hamrah gold", "همراه‌گلد"] },
  { name: "دیجی‌کالا گلد", kind: "online_gold", region: "ir", logo: `${G}/digikala-gold.svg`, aliases: ["digikala gold", "digikalagold", "دیجی کالا گلد", "دیجیکالا گلد"] },
  { name: "طلاین", kind: "online_gold", region: "ir", logo: `${G}/talaein.svg`, aliases: ["talaein", "talaein.ir", "talain", "طلا این", "طلای‌این"] },

  { name: "لجر", kind: "cold", logo: `${L}/ledger.png`, aliases: ["ledger", "ledger nano", "ledger live"] },
  // Safe (app.safe.global) — a multisig smart-contract wallet.
  { name: "سیف", kind: "hot", logo: `${L}/safe.png`, aliases: ["safe", "safe wallet", "safe global", "safe{wallet}", "gnosis safe", "سیف والت"] },
  { name: "متامسک", kind: "hot", logo: `${L}/metamask.png`, aliases: ["metamask", "meta mask", "متا مسک"] },
  { name: "ربی والت", kind: "hot", logo: `${L}/rabby.png`, aliases: ["rabby", "rabby wallet", "ربی"] },
  { name: "تراست والت", kind: "hot", logo: `${L}/trust.png`, aliases: ["trust wallet", "trust", "تراست"] },
  { name: "فانتوم", kind: "hot", logo: `${L}/phantom.png`, aliases: ["phantom", "phantom wallet"] },
  { name: "او‌کی‌ایکس والت", kind: "hot", logo: `${L}/okx.png`, aliases: ["okx wallet", "okx web3", "اوکی ایکس والت"] },
  { name: "کوین‌بیس والت", kind: "hot", logo: `${L}/coinbase.png`, aliases: ["coinbase wallet", "base wallet", "کوین بیس والت"] },
];

/** Label of the «not in the list» pick. Its stored place name is empty. */
export const OTHER_PLACE_LABEL = "سایر";

const KNOWN_BY_KEY = new Map<string, KnownWallet>();
for (const w of KNOWN_WALLETS) {
  for (const spelling of [w.name, ...w.aliases]) KNOWN_BY_KEY.set(walletKeyOf(spelling), w);
}

export function knownWalletOf(name: string | null | undefined): KnownWallet | null {
  const key = walletKeyOf(name);
  return key ? KNOWN_BY_KEY.get(key) ?? null : null;
}

/**
 * Find an Iranian online-gold platform inside any display name or account label
 * (e.g. «طلای دیجیتال - دیجی‌کالا گلد», «طلای دیجیتال تکنوگلد», «طلاسی»).
 */
export function findOnlineGoldPlatform(name: string | null | undefined): KnownWallet | null {
  if (!name) return null;
  const direct = knownWalletOf(name);
  if (direct?.kind === "online_gold") return direct;
  const parts = name.trim().split(/\s+[-—–]\s+/);
  for (let i = parts.length - 1; i >= 0; i--) {
    const match = knownWalletOf(parts[i]);
    if (match?.kind === "online_gold") return match;
  }
  const folded = walletKeyOf(name);
  if (!folded) return null;
  for (const w of KNOWN_WALLETS) {
    if (w.kind !== "online_gold") continue;
    const keys = [w.name, ...(w.aliases ?? [])].map(walletKeyOf).filter(Boolean);
    if (keys.some((k) => folded.includes(k))) return w;
  }
  return null;
}

/** «metamask» → «متامسک»; an unknown place keeps its own spelling (tidied). */
export function canonicalWalletName(name: string | null | undefined): string {
  return knownWalletOf(name)?.name ?? (name ?? "").replace(/\s+/g, " ").trim();
}

/** Iranian exchanges — the only exchanges with a Toman account. */
export const IRANIAN_EXCHANGE_NAMES: readonly string[] = KNOWN_WALLETS.filter((w) => w.kind === "exchange" && w.region === "ir").map((w) => w.name);
export const BROKERAGE_NAMES: readonly string[] = KNOWN_WALLETS.filter((w) => w.kind === "broker").map((w) => w.name);

export function isIranianExchange(name: string | null | undefined): boolean {
  const w = knownWalletOf(name);
  return w?.kind === "exchange" && w.region === "ir";
}

export function isBrokerage(name: string | null | undefined): boolean {
  return knownWalletOf(name)?.kind === "broker";
}

/**
 * Whether a money account of this kind and unit may sit at this place.
 * Shared by the accounts form, the account service and the setup wizard.
 *
 *   • a brokerage holds Toman only;
 *   • a crypto wallet holds no Toman;
 *   • Toman at an exchange exists only at an Iranian exchange — Bybit, Binance
 *     and the other foreign exchanges have no Toman account.
 */
export function moneyPlaceError(kind: string, symbol: string, placeName?: string | null): string | null {
  const unit = symbol.trim().toUpperCase();
  const toman = unit === "IRT" || unit === "IRR";
  if (kind === "broker" && !toman) return "کارگزاری فقط موجودی تومانی دارد.";
  if ((kind === "hot" || kind === "cold") && toman) return "کیف پول رمزارزی تومان نگهداری نمی‌کند.";
  if (!placeName?.trim()) return null;
  const known = knownWalletOf(placeName);
  if (kind === "broker") return known?.kind === "broker" ? null : "کارگزاری را از فهرست انتخاب کنید.";
  if (kind === "exchange") {
    if (known && known.kind !== "exchange") return "صرافی را از فهرست انتخاب کنید.";
    if (toman && !isIranianExchange(placeName)) {
      return "صرافی‌های خارجی حساب تومانی ندارند؛ تومان فقط در صرافی داخلی نگهداری می‌شود.";
    }
    return null;
  }
  if (kind === "hot" || kind === "cold") {
    return known && known.kind !== "hot" && known.kind !== "cold" ? "کیف پول را از فهرست انتخاب کنید." : null;
  }
  return null;
}

export function walletKindOf(name: string): WalletKind {
  return knownWalletOf(name)?.kind ?? "hot";
}

export function walletLogoFor(name: string | null | undefined): string | null {
  return knownWalletOf(name)?.logo ?? null;
}

/** Account name of a coin line: «تتر - بیت‌پین», or just «تتر» without a place. */
export function holdingAccountName(coinName: string, walletName: string | null | undefined): string {
  const place = canonicalWalletName(walletName);
  return place ? `${coinName} - ${place}` : coinName;
}
