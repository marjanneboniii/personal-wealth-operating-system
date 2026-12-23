import { displayAccountName } from "@/lib/assetDisplay";
import { ENTRY_TYPE_LABELS, type EntryType } from "@/domain/accounting";
import { D, Decimal } from "@/domain/decimal";
import type { LedgerRow } from "@/features/ledger/queries";
import { currencyLabel, formatMoneyWithSign, formatQty, formatQtyWithSign } from "@/lib/format";

/**
 * The signed Toman amount shown for one transaction.
 *
 * ONE-WAY DYNAMIC EQUIVALENT (Directive §1): the native IRT leg first, then the
 * commit-time snapshot — both frozen, never re-derived from today's FX. Only
 * when neither exists is it computed live from the FULL-PRECISION base amount,
 * and then it is marked «≈». Without a rate it falls back to the base amount.
 * The sign and «≈» go through the formatter so they stay inside the amount's
 * own bidi isolate.
 */
export function txAmountLabel(h: HumanTx, frozenIrt: string | null | undefined, rate: string | null | undefined): string {
  const sign: "+" | "−" | "" = h.sign > 0 ? "+" : h.sign < 0 ? "−" : "";
  const frozen = h.nativeIrt || (frozenIrt ? D(frozenIrt).toFixed(0) : null);
  if (frozen) return formatMoneyWithSign(sign, frozen, "IRT");
  if (rate && D(rate).gt(0)) return formatMoneyWithSign(sign, D(h.amountExact).mul(rate).toFixed(0), "IRT", "≈ ");
  return formatMoneyWithSign(sign, h.amount, "USD");
}

/**
 * Human rendering of a ledger entry.
 * The Human Finance Layer shows ONE number with a direction;
 * the Accounting Truth Layer (ledger page) shows the full postings.
 */

export type HumanTx = {
  /** display amount in base currency, always positive */
  amount: string;
  /**
   * FULL-PRECISION base-currency amount (no 2-dp rounding). Any dynamic Toman
   * equivalent MUST be derived from this — never from `amount`, whose 2-dp
   * display rounding is exactly what produced the ۹۰۸٬۲۰۰-vs-۹۰۹٬۰۹۰ class of
   * discrepancy (Global System Directive §4 — Rounding Service Fix).
   */
  amountExact: string;
  /** native toman on IRT/IRR legs when present — never recomputed via today's FX */
  nativeIrt: string | null;
  /** fee leg in Toman when a fee expense posting is present */
  feeToman: string | null;
  /** fee leg in USD base currency when a non-Toman fee expense posting is present */
  feeBase: string | null;
  /** gross Toman before fee deduction (net + fee) for FX/transfer/sell entries */
  grossToman: string | null;
  /** sign for colour: +1 income-ish, -1 expense-ish, 0 neutral movement */
  sign: -1 | 0 | 1;
  from: string | null;
  to: string | null;
  typeLabel: string;
  /** quantity on the primary leg, e.g. "0.5 BTC" */
  qtyLabel: string | null;
};

const POSITIVE_TYPES = new Set(["income", "sell"]);
const NEGATIVE_TYPES = new Set(["expense", "buy", "installment", "debt", "debt_repayment"]);

export function humanizeEntry(e: LedgerRow): HumanTx {
  const positives = e.lines.filter((l) => D(l.baseValue).gt(0));
  const negatives = e.lines.filter((l) => D(l.baseValue).lt(0));
  const isFeeLeg = (l: (typeof e.lines)[number]) =>
    l.accountType === "expense" &&
    (l.account.includes("کارمزد") || e.type === "fx" || e.type === "transfer" || e.type === "buy" || e.type === "sell");
  const feePositives = e.type !== "expense" ? positives.filter(isFeeLeg) : [];
  const primaryCandidate = e.type !== "expense" ? positives.filter((l) => !isFeeLeg(l)) : positives;
  const hasFeeSplit = primaryCandidate.length > 0 && feePositives.length > 0;
  const primaryPositives = hasFeeSplit ? primaryCandidate : positives;

  const legToman = (l: (typeof e.lines)[number]) =>
    l.symbol === "IRR" ? D(l.quantity).abs().div(10) : D(l.quantity).abs();
  const sideToman = (legs: typeof e.lines) =>
    legs.length > 0 && legs.every((l) => l.symbol === "IRT" || l.symbol === "IRR")
      ? legs.reduce((s, l) => s.add(legToman(l)), Decimal.zero())
      : null;

  const isSellAction =
    e.type === "sell" ||
    (e.type === "fx" &&
      (e.description.trim().startsWith("فروش") ||
        (primaryPositives.length > 0 && primaryPositives.every((l) => l.symbol === "IRT" || l.symbol === "IRR"))));
  const outAssetLeg =
    negatives.find((l) => {
      const sym = (l.symbol || "").toUpperCase();
      return l.accountType === "asset" && sym !== "" && sym !== "USD" && sym !== "IRT" && sym !== "IRR";
    }) ?? null;

  const useGrossSellAmount =
    isSellAction &&
    hasFeeSplit &&
    !!outAssetLeg &&
    !sideToman(primaryPositives);
  const amountDec = useGrossSellAmount
    ? negatives.reduce((s, l) => s.add(D(l.baseValue).abs()), Decimal.zero())
    : primaryPositives.reduce((s, l) => s.add(l.baseValue), Decimal.zero());
  const amount = amountDec.gt(0) ? amountDec : D(e.lines[0]?.baseValue ?? 0).abs();
  const amountExact = amount.toString();

  const frozenToman = e.realEstatePurchaseToman ?? e.fxIrtAmount;
  const nativeSideToman = sideToman(primaryPositives) ?? sideToman(negatives);
  const nativeIrt = nativeSideToman?.gt(0)
    ? nativeSideToman.toFixed(0)
    : frozenToman != null && D(frozenToman).gt(0)
      ? D(frozenToman).toFixed(0)
      : null;

  const feeSideToman = hasFeeSplit ? sideToman(feePositives) : null;
  const feeToman = feeSideToman?.gt(0) ? feeSideToman.toFixed(0) : null;
  const feeBaseDec = hasFeeSplit
    ? feePositives.reduce((s, l) => s.add(D(l.baseValue).abs()), Decimal.zero())
    : Decimal.zero();
  const feeBase = feeBaseDec.gt(0) ? feeBaseDec.toString() : null;
  const grossToman =
    feeToman && sideToman(primaryPositives)?.gt(0)
      ? sideToman(primaryPositives)!.add(feeSideToman!).toFixed(0)
      : null;

  // Trading result adjustment entry: a perp venue mark realized into the margin account
  // against 4100 «سود و زیان سرمایه‌گذاری».
  const isTradingAdjustment =
    e.type === "adjustment" &&
    (e.description.includes("معاملات") || e.lines.some((l) => l.account.includes("سود و زیان")));

  const tradingMarginLeg = isTradingAdjustment
    ? e.lines.find((l) => !l.account.includes("سود و زیان")) ?? e.lines[0]
    : null;

  let sign: -1 | 0 | 1 = 0;
  if (tradingMarginLeg) {
    const isProfit = D(tradingMarginLeg.quantity).gt(0) || e.description.startsWith("سود");
    sign = isProfit ? 1 : -1;
  } else if (POSITIVE_TYPES.has(e.type)) {
    sign = 1;
  } else if (NEGATIVE_TYPES.has(e.type)) {
    sign = -1;
  }

  // Category is the user's expense classification. The positive ledger leg
  // is a shared system bucket (often 5900 «هزینه متفرقه»), not the category.
  // Use the saved category in human-facing flows without altering postings.
  const from = tradingMarginLeg
    ? (sign < 0 ? tradingMarginLeg.account : null)
    : (negatives[0]?.account ?? null);
  const to = tradingMarginLeg
    ? (sign > 0 ? tradingMarginLeg.account : null)
    : (e.type === "expense" ? e.categoryName?.trim() || "هزینه" : (primaryPositives[0] ?? positives[0])?.account ?? null);

  const qtyLeg = tradingMarginLeg ?? (isSellAction && outAssetLeg ? outAssetLeg : (primaryPositives[0] ?? e.lines[0]));
  let qtyLabel: string | null = null;
  if (tradingMarginLeg && tradingMarginLeg.symbol && tradingMarginLeg.symbol !== "IRT") {
    const absQty = D(tradingMarginLeg.quantity).abs().toString();
    const coin = currencyLabel(tradingMarginLeg.symbol);
    qtyLabel = formatQtyWithSign(sign > 0 ? "+" : "−", absQty, coin, tradingMarginLeg.decimals ?? 4);
  } else if (qtyLeg && qtyLeg.symbol && qtyLeg.symbol !== "USD" && qtyLeg.symbol !== "IRT" && qtyLeg.symbol !== "IRR") {
    qtyLabel = `${formatQty(D(qtyLeg.quantity).abs().toString(), qtyLeg.decimals ?? 8)} ${currencyLabel(qtyLeg.symbol)}`;
  }

  const typeLabel = tradingMarginLeg
    ? "معاملات پرپ"
    : (ENTRY_TYPE_LABELS[e.type as EntryType] ?? e.type);

  return {
    amount: amount.toFixed(2),
    amountExact,
    nativeIrt,
    feeToman,
    feeBase,
    grossToman,
    sign,
    from,
    to,
    typeLabel,
    qtyLabel,
  };
}

function extractAccountPlace(account: string): string {
  const parts = plainAccountName(account).trim().split(/\s+[-—–]\s+/);
  return (parts.length >= 2 ? parts[parts.length - 1] : parts[0]).trim();
}

function isCurrencyPrefixedAccount(assetPart: string): boolean {
  return /^(?:تومان|ریال|دلار|یورو|تتر|یو\s*اس\s*دی\s*کوین|یو\s*اس\s*دی\s*سی|دلار\s*جهانی|یو\s*اس\s*دی\s*جی|یو‌اس‌دی‌اس|اتنا|پی‌پل|بیت‌کوین|اتریوم)$/.test(
    assetPart.trim(),
  );
}

/** Human money-flow sentence — concise, Persian-first, and never uses debit/credit jargon. */
export function moneyFlowLabel(from: string | null, to: string | null): string | null {
  const pFrom = from != null ? plainAccountName(from).trim() : "";
  const pTo = to != null ? plainAccountName(to).trim() : "";
  if (!pFrom && !pTo) return null;
  if (pFrom && !pTo) return `از ${pFrom}`;
  if (!pFrom && pTo) return `به ${pTo}`;
  const fParts = pFrom.split(/\s+[-—–]\s+/);
  const tParts = pTo.split(/\s+[-—–]\s+/);
  if (fParts.length === 2 && tParts.length === 2) {
    const [fAsset, fPlace] = fParts;
    const [tAsset, tPlace] = tParts;
    if (fAsset === tAsset) return `${fAsset}: ${fPlace} ← ${tPlace}`;
    if (fPlace === tPlace) return `${fPlace}: ${fAsset} ← ${tAsset}`;
  }
  const left = fParts.length === 2 && !isCurrencyPrefixedAccount(fParts[0]) ? `${fParts[0]} (${fParts[1]})` : pFrom;
  const right = tParts.length === 2 && !isCurrencyPrefixedAccount(tParts[0]) ? `${tParts[0]} (${tParts[1]})` : pTo;
  return `${left} ← ${right}`;
}

export function localizeStablecoinsInText(text: string): string {
  return displayAccountName(
    text
      .replace(/\bUSDT\b/gi, "تتر")
      .replace(/\bUSDC\b/gi, "یو اس دی کوین")
      .replace(/\bUSDS\b/gi, "یو‌اس‌دی‌اس")
      .replace(/\bUSDE\b/gi, "اتنا یو‌اس‌دی‌ای")
      .replace(/\bUSDG\b/gi, "دلار جهانی")
      .replace(/\bPYUSD\b/gi, "پی‌پل یو‌اس‌دی"),
  );
}

/**
 * Makes verbose transfer / withdrawal / conversion descriptions concise and clear
 * while replacing generic «صرافی» / «بانک» with actual account names when available.
 */
export function formatConciseTxDescription(
  description: string,
  from: string | null,
  to: string | null
): string {
  const localized = localizeStablecoinsInText(description).trim();

  const withdrawMatch = /^برداشت از صرافی به بانک(?:\s+برای\s+(?:تأمین\s+)?بودجه\s+«(.+?)»)?/.exec(localized);
  if (withdrawMatch) {
    const exchangeName = from ? extractAccountPlace(from) : "صرافی";
    const bankName = to ? plainAccountName(to).trim() : "بانک";
    const budgetTitle = withdrawMatch[1];
    return budgetTitle
      ? `برداشت از ${exchangeName} به ${bankName} (بودجه «${budgetTitle}»)`
      : `برداشت از ${exchangeName} به ${bankName}`;
  }

  if (/^انتقال از\s+/.test(localized) && from && to) {
    const concise = moneyFlowLabel(from, to);
    if (concise) return `انتقال ${concise}`;
  }

  return localized;
}

/*
 * ──────────────────────────────────────────────────────────────────────────
 * UX TRANSLATION PIPE (Global Directive §4 — Accounting Abstraction Layer)
 *
 * Technical general-ledger account names (equity / opening-capital / reserve
 * accounts such as «سرمایه افتتاحیه تملک‌های تاریخی») are sanitized into
 * smooth, human category titles for the GENERAL UI layer (overview recent
 * activity, transactions). The accounting-truth layer — the /ledger page in
 * Pro Mode — keeps the exact names and codes; this pipe never touches data,
 * only presentation. Rules are ordered: first match wins, everything else
 * passes through untouched.
 * ────────────────────────────────────────────────────────────────────────── */
const PLAIN_ACCOUNT_RULES: { pattern: RegExp; label: string }[] = [
  // 3010 «سرمایه افتتاحیه» + 3015 «سرمایه افتتاحیه تملک‌های تاریخی (املاک)»
  { pattern: /^سرمایه\s+افتتاحیه/, label: "موجودی آغازین" },
  // 3000 «سرمایه» (bare equity root)
  { pattern: /^سرمایه$/, label: "موجودی آغازین" },
  // 3200 «ذخیره استهلاک و تعمیرات آتی» — non-cash reserve
  { pattern: /^ذخیره\s+استهلاک/, label: "ذخیره هزینه‌های آتی (غیرنقدی)" },
  // 4100 «سود سرمایه‌ای تحقق‌یافته»
  { pattern: /^سود\s+سرمایه‌ای\s+تحقق‌یافته/, label: "سود فروش دارایی" },
];

/**
 * Translate ONE technical ledger account name into its smooth human title.
 * Unknown names (real banks, wallets, user-created accounts) pass through
 * unchanged — the pipe only abstracts bookkeeping vocabulary, never the
 * user's own data.
 */
export function plainAccountName(name: string): string {
  name = displayAccountName(name);
  for (const rule of PLAIN_ACCOUNT_RULES) {
    if (rule.pattern.test(name)) return rule.label;
  }
  return name;
}

/** Badge tone per entry type — semantic, quiet. */
export function typeBadgeTone(type: string): "pos" | "neg" | "brand" | "neutral" | "warn" | "info" {
  if (type === "income") return "pos";
  if (type === "expense") return "neg";
  if (type === "transfer" || type === "fx" || type === "debt_repayment") return "info";
  if (type === "adjustment") return "warn";
  if (type === "buy" || type === "sell") return "brand";
  return "neutral";
}
