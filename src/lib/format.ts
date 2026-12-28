import {
  gregorianToJalali,
  isLeapJalaliYear as doranIsLeapJalaliYear,
  jalaliMonthLength as doranJalaliMonthLength,
  jalaliToGregorian,
} from "@doranjs/core";
import { D } from "@/domain/decimal";
import { SUPPORTED_CRYPTO_ASSETS } from "@/features/pricing/supportedAssets";

export type DigitStyle = "fa" | "en";

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function toFaDigits(input: string): string {
  return input.replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}

/**
 * Persian-digit rendering for UI counts & durations shown to the user
 * (e.g. «۳ قسط»، «۵ روز دیگر»، «۱۲ از ۲۰») — same numeric standard as money.
 */
export function faCount(n: number | string): string {
  return toFaDigits(String(n));
}

export function groupThousands(fixed: string): string {
  const neg = fixed.startsWith("-");
  const body = neg ? fixed.slice(1) : fixed;
  const [int, frac] = body.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
  // Display decimal separator is ASCII "." (never Persian ٫ which looks like /).
  return `${neg ? "−" : ""}${grouped}${frac ? "." + frac : ""}`;
}

/** Decimal places that make sense per asset kind. */
export function smartDecimals(value: string | number, assetDecimals = 2): number {
  const abs = Math.abs(Number(value));
  if (assetDecimals <= 2) return 2;
  if (abs === 0) return 2;
  if (abs >= 1000) return 2;
  if (abs >= 1) return Math.min(assetDecimals, 4);
  return Math.min(assetDecimals, 8);
}

/**
 * A grouped number in Persian digits. Wrapped in an LTR isolate (see ltrNum)
 * so a negative value reads «−۱٬۲۳۴», never «۱٬۲۳۴−», inside an RTL row.
 *
 * `isolate: false` is for callers that are *building* a larger numeric run
 * and will wrap it themselves (formatPct appending ٪, formatQty) — never for
 * a string that goes straight to the DOM.
 */
export function formatNumber(
  value: string | number,
  opts: { decimals?: number; digits?: DigitStyle; isolate?: boolean } = {},
): string {
  const dp = opts.decimals ?? 2;
  const grouped = groupThousands(D(value ?? 0).toFixed(dp));
  const out = opts.digits === "en" ? grouped.replace(/٬/g, ",") : toFaDigits(grouped);
  return opts.isolate === false ? out : ltrNum(out);
}

export function formatQty(
  value: string | number,
  assetDecimals = 8,
  digits: DigitStyle = "fa",
): string {
  const dp = smartDecimals(value, assetDecimals);
  const raw = D(value ?? 0).toFixed(dp).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  const grouped = groupThousands(raw);
  return ltrNum(digits === "en" ? grouped.replace(/٬/g, ",") : toFaDigits(grouped));
}

/**
 * Persian display label for currency/asset codes. Money rendered for the user
 * NEVER shows a Latin ticker or a currency sign ($ / € / ₮) — it uses the
 * Persian word instead. Unknown codes (e.g. crypto tickers) pass through.
 *
 * `ETH` is deliberately NOT left as the Latin ticker: in every table, card and
 * asset list that renders through this map the user reads «اتریوم», matching
 * the asset's own Persian name (assets.name) instead of showing a code only a
 * developer recognises.
 */
export const CURRENCY_LABELS: Record<string, string> = {
  USD: "دلار",
  USDT: "تتر",
  IRT: "تومان",
  IRR: "تومان",
  EUR: "یورو",
  GBP: "پوند انگلیس",
  AED: "درهم امارات",
  OMR: "ریال عمان",
  SAR: "ریال عربستان",
  KWD: "دینار کویت",
  TRY: "لیر ترکیه",
  ETH: "اتریوم",
  // Gold is held in grams: «۱۲۰ گرم», never «۱۲۰ GOLD18» or cluttered labels.
  GOLD18: "گرم",
  GOLD24: "گرم",
};

/**
 * Every supported coin reads by its Persian name too («۱۲۰ اتنا یو‌اس‌دی‌ای»,
 * never «۱۲۰ USDE»). The Latin ticker belongs to the market view only.
 */
const COIN_LABELS: Record<string, string> = Object.fromEntries(
  SUPPORTED_CRYPTO_ASSETS.map((c) => [c.symbol.toUpperCase(), c.displayName]),
);

function persianLabelOf(code: string): string | undefined {
  return CURRENCY_LABELS[code] ?? COIN_LABELS[code];
}

export function currencyLabel(currency: string | null | undefined): string {
  if (!currency) return "";
  const code = String(currency).trim().toUpperCase();
  // A purely numeric code is the internal key of a real asset («002»). It is
  // global across users, so it must never reach the screen as a unit — the
  // asset is named «ملک ۱» / «خودرو ۱» instead.
  if (/^\d+$/.test(code)) return "";
  return persianLabelOf(code) ?? String(currency);
}

const PERSIAN_LETTER = /[؀-ۿ]/;

const ASSET_NAME_ALIASES: Record<string, string> = {
  "TETHER GOLD": "تتر گلد",
  "PAX GOLD": "پکس گلد",
  "تترگلد": "تتر گلد",
  "صندوق بازنشستگی تکمیلی آتیه مفید (آتیه مفید)": "صندوق آتیه مفید",
  "صندوق بازنشستگی تکمیلی آتیه مفید": "صندوق آتیه مفید",
  "آتیه مفید": "صندوق آتیه مفید",
  "صندوق طلای عیار مفید": "صندوق عیار مفید",
  "عیار": "صندوق عیار مفید",
};

/**
 * The Persian name an asset is shown by in lists: the supported coin's Persian
 * name when the symbol has one, otherwise the stored name without a trailing
 * Latin ticker («بیت‌کوین (BTC)» → «بیت‌کوین»). `fallback` is a Persian name
 * from a market catalogue for assets stored under a Latin name.
 */
export function persianAssetName(symbol: string | null | undefined, name: string, fallback?: string | null): string {
  const code = String(symbol ?? "").trim().toUpperCase();
  const coin = code ? COIN_LABELS[code] ?? (code === "ETH" ? CURRENCY_LABELS.ETH : undefined) : undefined;
  if (coin) return coin;
  const codeAlias = code ? ASSET_NAME_ALIASES[code] : undefined;
  if (codeAlias) return codeAlias;
  const stripped = name.replace(/\s*\([A-Za-z0-9.\-]+\)\s*$/, "").trim() || name;
  const nameAlias = ASSET_NAME_ALIASES[stripped.toUpperCase()] ?? ASSET_NAME_ALIASES[stripped];
  if (nameAlias) return nameAlias;
  if (PERSIAN_LETTER.test(stripped)) return stripped;
  return fallback && PERSIAN_LETTER.test(fallback) ? fallback : stripped;
}

/**
 * True when a code has a Persian display word (so a Latin ticker shown
 * alongside it would be a duplicate, e.g. «اتریوم (ETH)»).
 */
export function hasPersianCurrencyLabel(currency: string | null | undefined): boolean {
  if (!currency) return false;
  return persianLabelOf(String(currency).trim().toUpperCase()) !== undefined;
}


/*
 * Unicode bidi isolates (RLI … PDI). Every money string produced by
 * formatMoney is wrapped in them so its visual order is ALWAYS
 * «عدد فارسی → فاصله → نام فارسی ارز» — number first, currency word after —
 * no matter the direction (dir="ltr"/dir="rtl") of the surrounding container.
 * This is the single source of truth for money display in the whole UI.
 */
const RLI = "\u2067"; // RIGHT-TO-LEFT ISOLATE (invisible)
const LRI = "\u2066"; // LEFT-TO-RIGHT ISOLATE (invisible)
const PDI = "\u2069"; // POP DIRECTIONAL ISOLATE (invisible)
const NBSP = "\u00A0"; // non-breaking space — keeps number+unit on same line on mobile

/*
 * Persian digits (U+06F0…U+06F9) carry the Unicode bidi class AN (Arabic
 * Number), and "−" (U+2212) / "+" carry class ES. The bidi rule that binds a
 * sign to the number after it (W4) only fires for EUROPEAN numbers, so next
 * to Persian digits the sign stays a neutral: inside any RTL run it resolves
 * to the paragraph direction and is pushed to the FAR SIDE of the digits —
 * «۱۲۳٬۴۵۶−» instead of «−۱۲۳٬۴۵۶». That is why a loss used to render with
 * its minus trailing the amount.
 *
 * Wrapping the whole numeric run (sign + digits + separators + any ٪) in a
 * LEFT-TO-RIGHT ISOLATE fixes it structurally: inside an LTR isolate the
 * neutral sign takes the embedding direction L and lands to the LEFT of the
 * digits, which is where a Persian reader expects it — while the isolate
 * itself still sits in correct RTL order relative to the surrounding text.
 *
 * EVERY numeric string this module hands to the UI goes through here.
 */
function ltrNum(text: string): string {
  return `${LRI}${text}${PDI}`;
}

/**
 * The digits of a money amount, already Persian and thousand-grouped, with
 * the currency's decimal rule applied. Kept separate from the isolate
 * wrapping so signed/unsigned money share ONE rounding + grouping path.
 */
function moneyDigits(value: string | number, currency: string): { n: string; label: string } {
  const label = currencyLabel(currency);
  const isZeroDecimals = label === "تومان" || label === "ریال";
  const dp = isZeroDecimals ? 0 : 2;
  // All financial amounts are rendered for the user in Persian digits with a
  // Persian thousand separator. Trailing zeros are trimmed so whole amounts
  // read naturally (۱۵٬۹۵۷ دلار instead of ۱۵٬۹۵۷.۰۰ دلار).
  const raw = D(value ?? 0)
    .toFixed(dp)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
  return { n: toFaDigits(groupThousands(raw)), label };
}

export function formatMoney(
  value: string | number,
  currency = "USD",
  _digits?: DigitStyle,
): string {
  const { n, label } = moneyDigits(value, currency);
  // Order is ALWAYS: [sign] number → NBSP → Persian currency word (IRT→تومان,
  // USD→دلار, USDT→تتر). NBSP prevents «تومان» wrapping under number on mobile
  // PWA; ltrNum keeps a negative amount's «−» to the LEFT of its digits.
  return `${RLI}${ltrNum(n)}${NBSP}${label}${PDI}`;
}

/**
 * Signed money inside a single bidi isolate so the minus/plus NEVER trails
 * the currency word in RTL (e.g. «−۸۹۳٬۷۴۶٬۱۷۱ تومان», never «تومان+ … تومان»)
 * and never trails the digits themselves («۸۹۳٬۷۴۶٬۱۷۱− تومان»).
 * Zero is unsigned and must be paired with trendTone() = neutral.
 */
export function formatSignedMoney(
  value: string | number,
  currency = "USD",
): string {
  const dec = D(value ?? 0);
  if (dec.isZero()) return formatMoney("0", currency);
  const { n, label } = moneyDigits(dec.abs().toString(), currency);
  const sign = dec.isNegative() ? "−" : "+";
  return `${RLI}${ltrNum(sign + n)}${NBSP}${label}${PDI}`;
}

/**
 * Money whose sign is decided by the CALLER, not by the amount — a ledger row
 * where direction comes from the entry (h.sign), not from a stored positive
 * figure. The sign, an optional prefix («≈ » for a live-FX equivalent) and the
 * digits share ONE left-to-right isolate, so the row can never render as
 * «۱۲۳٬۴۵۶− تومان» or float its «≈» to the wrong end.
 *
 * Prefer formatSignedMoney when the value itself already carries the sign.
 */
export function formatMoneyWithSign(
  sign: "+" | "−" | "",
  absValue: string | number,
  currency = "USD",
  prefix = "",
): string {
  const { n, label } = moneyDigits(absValue, currency);
  return `${RLI}${ltrNum(`${prefix}${sign}${n}`)}${NBSP}${label}${PDI}`;
}

/**
 * Quantity + unit with a caller-supplied sign inside ONE bidi isolate, matching
 * `formatMoneyWithSign`. Without this, prepending `+ ` or `− ` outside
 * `formatQty(...)` leaves the sign outside the LTR isolate so RTL pushes it to
 * the trailing side of the digits («۵ − تتر» instead of «−۵ تتر»).
 */
export function formatQtyWithSign(
  sign: "+" | "−" | "",
  absValue: string | number,
  unit: string,
  assetDecimals = 8,
  digits: DigitStyle = "fa",
): string {
  const dp = smartDecimals(absValue, assetDecimals);
  const raw = D(absValue ?? 0).abs().toFixed(dp).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  const grouped = groupThousands(raw);
  const num = digits === "en" ? grouped.replace(/٬/g, ",") : toFaDigits(grouped);
  const signed = ltrNum(`${sign}${num}`);
  return unit ? `${RLI}${signed}${NBSP}${unit}${PDI}` : `${RLI}${signed}${PDI}`;
}

/**
 * Signed percent with caller-chosen precision — «+۱۲.۵٪» / «−۸.۳۰٪» / «۰٪».
 * Zero is unsigned (Directive §4: zero is neutral) and, like every percent
 * here, sign and ٪ live inside the numeric isolate.
 */
export function formatSignedPct(value: string | number, decimals = 1): string {
  const n = D(value ?? 0);
  if (n.isZero()) return formatPct(0, decimals);
  const sign = n.isNegative() ? "−" : "+";
  return ltrNum(`${sign}${formatNumber(n.abs().toString(), { decimals, isolate: false })}٪`);
}

/**
 * Percent with a FORCED sign: «+۱۲.۵٪» for a gain, «−۸.۳٪» for a loss.
 * The sign and the ٪ both live inside the numeric isolate, so neither can
 * drift to the wrong side of the digits in an RTL row.
 */
export function formatPercent(value: string | number, digits: DigitStyle = "fa"): string {
  const num = Number(value);
  // formatNumber already emits the "−" for a negative; only a gain needs "+".
  const sign = Number.isFinite(num) && num > 0 ? "+" : "";
  return ltrNum(`${sign}${formatNumber(value, { decimals: 2, digits, isolate: false })}٪`);
}

/**
 * Plain Persian percent — no forced sign, adjustable decimals.
 * e.g. formatPct("12.5", 1) → "۱۲.۵٪". Used by tables, charts and KPIs so
 * every percent in the UI follows the same Persian-digit standard. The ٪ is
 * inside the isolate so it always sits after the digits, and a negative
 * percent keeps its «−» in front of them.
 */
export function formatPct(value: string | number, decimals = 1): string {
  return ltrNum(`${formatNumber(value, { decimals, isolate: false })}٪`);
}

/* ════════════════════════════════════════════════════════════════════
   Day counts & percents — Persian phrases with a FORCED visual order.
   Same isolate technique formatMoney uses: the phrase is wrapped in
   RLI … PDI so its visual order is always «number → روز → قید»
   («۱۷ روز دیگر»), never «روز ۱۷ دیگر». The mobile installment card
   keeps its date row in a `dir="ltr"` flex (dates are Latin-ordered
   YYYY/MM/DD), and without the isolate the bidi algorithm breaks the
   Persian countdown phrase apart inside that LTR container.
   ════════════════════════════════════════════════════════════════════ */

/** Wrap an already-correct Persian phrase in a right-to-left isolate. */
export function rtlPhrase(text: string): string {
  return `${RLI}${text}${PDI}`;
}

/**
 * Countdown label for a due date — number FIRST, then «روز», then the qualifier:
 *   formatDaysUntil(17) → «۱۷ روز دیگر»
 *   formatDaysUntil(-3) → «۳ روز گذشته»
 *   formatDaysUntil(0)  → «امروز»
 */
export function formatDaysUntil(days: number): string {
  if (!Number.isFinite(days)) return rtlPhrase("زمان نامشخص");
  if (days === 0) return rtlPhrase("امروز");
  const n = faCount(Math.abs(Math.trunc(days)));
  return days < 0
    ? rtlPhrase(`${n}${NBSP}روز${NBSP}گذشته`)
    : rtlPhrase(`${n}${NBSP}روز${NBSP}دیگر`);
}

/** Window label for KPI captions — «۳۰ روز آینده», never «در ۳۰ روز آینده». */
export function formatDaysWindow(days: number): string {
  return rtlPhrase(`${faCount(days)}${NBSP}روز${NBSP}آینده`);
}

/**
 * Percent with a forced «number then ٪» order inside any container.
 * formatPct alone can trail its sign when it sits next to a Latin/number run
 * in a flex row (e.g. «۵٪ ۱۹.۷ دلار» reading backwards).
 */
export function formatPctIsolated(value: string | number, decimals = 1): string {
  return rtlPhrase(formatPct(value, decimals));
}

const FA_MONTHS = [
  "فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور",
  "مهر","آبان","آذر","دی","بهمن","اسفند",
];

/**
 * Persian month names, index 0 = فروردین. Exported for the Jalali date picker
 * so the month <select> and every formatter read from ONE list.
 */
export const JALALI_MONTHS: readonly string[] = FA_MONTHS;

const FA_WEEKDAYS = [
  "یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه",
];

/**
 * Jalali leap year, from @doranjs/core rather than a local 33-year rule.
 */
export function isJalaliLeapYear(jy: number): boolean {
  return doranIsLeapJalaliYear(jy);
}

export function jalaliMonthLength(jy: number, jm: number): number {
  return doranJalaliMonthLength(jy, jm);
}

/**
 * Keeps an already-chosen day valid when the year or month changes:
 * ۳۱ مرداد → switching to شهریور yields ۳۰ شهریور, and ۳۰ اسفند ۱۴۰۳ →
 * switching to ۱۴۰۴ (a common year) yields ۲۹ اسفند. Exported so the rule is
 * unit-testable outside the picker component.
 */
export function clampJalaliDay(
  jy: number | null,
  jm: number | null,
  jd: number | null,
): number | null {
  if (jd == null) return null;
  if (jy == null || jm == null) return Math.min(jd, 31);
  return Math.min(jd, jalaliMonthLength(jy, jm));
}

/** Persian weekday name of a Gregorian ISO date (calendar date, TZ-independent). */
export function jalaliWeekdayName(iso: string): string {
  if (!iso) return "";
  const day = new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay();
  return FA_WEEKDAYS[day] ?? "";
}

/** Jalali parts of a Gregorian ISO date, or null when empty. */
export function isoToJalaliParts(iso: string): { y: number; m: number; d: number } | null {
  if (!iso) return null;
  return toJalali(iso);
}

/** Jalali year of the current date — the picker's default window anchor. */
export function currentJalaliYear(): number {
  return toJalali(todayIso()).y;
}

/** Gregorian ISO date -> Persian (Jalali) label, computed locally, no deps. */
export function toJalali(iso: string): { y: number; m: number; d: number } {
  const [gy, gm, gd] = iso.slice(0, 10).split("-").map(Number);
  const { year, month, day } = gregorianToJalali(gy, gm, gd);
  return { y: year, m: month, d: day };
}

export function formatDate(iso: string, digits: DigitStyle = "fa"): string {
  if (!iso) return "—";
  const { y, m, d } = toJalali(iso);
  const s = `${d} ${FA_MONTHS[m - 1]} ${y}`;
  return digits === "fa" ? toFaDigits(s) : s;
}

export function formatShortDate(iso: string): string {
  if (!iso) return "—";
  const { m, d } = toJalali(iso);
  return toFaDigits(`${d} ${FA_MONTHS[m - 1]}`);
}

const TEHRAN_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * Today's calendar date in Tehran, as ISO «YYYY-MM-DD». `toISOString()` is
 * UTC, which is still yesterday until 03:30 Tehran time: an expense recorded
 * at 01:00 on ۱ آذر defaulted to ۳۰ آبان and landed in the wrong month.
 */
export function todayIso(now: Date = new Date()): string {
  return TEHRAN_DAY.format(now);
}

/**
 * Whole calendar days from Tehran's today to `iso` (0 = today, 1 = tomorrow,
 * −1 = yesterday). Counting from the clock instead (`iso − Date.now()`,
 * rounded up) made today+90 read 91 just after midnight and dropped it from
 * a 90-day window.
 */
export function daysUntilIso(iso: string, today: string = todayIso()): number {
  return Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/**
 * The Tehran calendar day of a Postgres `timestamptz::text`
 * («2026-10-28 21:12:33.1+00»), or null when it cannot be read.
 */
export function tehranDateOf(timestamp: string | null | undefined): string | null {
  if (!timestamp) return null;
  const iso = timestamp.trim().replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : todayIso(d);
}

export function addMonthsIso(iso: string, months: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

/* ════════════════════════════════════════════════════════════════════
   Shared Calendar Engine — Single Source of Truth (Gregorian ↔ Jalali)
   Used by ALL date inputs & displays: TransactionForm, Planning, Debts,
   Ledger, Reports, etc. No duplicate conversion logic elsewhere.

   The arithmetic now comes from @doranjs/core instead of the 33-year cycle
   that used to be written out by hand here. The FUNCTION SIGNATURES are
   unchanged on purpose — every call site in the app keeps working untouched,
   and the app's existing date tests validate the swap rather than a rewritten
   surface.

   The swap was gated on a differential test, not on trust: across 31,411 days
   (1990-2075) and 29,585 Jalali dates (1370-1450), in BOTH directions, the two
   implementations agreed on every single date. Zero mismatches. A financial
   app puts transaction dates and installment due dates through this path, so
   a library at 0.3.0 does not get adopted on its README.
   ════════════════════════════════════════════════════════════════════ */

/** Jalali → Gregorian (reverse of toJalali). No external deps. */
export function fromJalali(
  jy: number,
  jm: number,
  jd: number,
): { gy: number; gm: number; gd: number } {
  const { year, month, day } = jalaliToGregorian(jy, jm, jd);
  return { gy: year, gm: month, gd: day };
}

export function jalaliToIso(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = fromJalali(jy, jm, jd);
  return `${String(gy).padStart(4, "0")}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}

/** ISO first day of the Jalali month `iso` falls in (۶ آبان → ۱ آبان). */
export function jalaliMonthStartIso(iso: string): string {
  const { y, m } = toJalali(iso);
  return jalaliToIso(y, m, 1);
}

/**
 * The last `months` Jalali months up to and including the month of `today`,
 * oldest first, each as a half-open ISO range [start, end). Month reports
 * bucket by these — never by the Gregorian `YYYY-MM-01`, which starts ~10 days
 * before the Jalali month and filed ۱–۹ آبان under مهر.
 */
export function recentJalaliMonths(months: number, today: string = todayIso()): { start: string; end: string }[] {
  let { y, m } = toJalali(today);
  m += 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  let end = jalaliToIso(y, m, 1);
  const out: { start: string; end: string }[] = [];
  for (let i = 0; i < Math.max(1, months); i++) {
    m -= 1;
    if (m < 1) {
      m = 12;
      y -= 1;
    }
    const start = jalaliToIso(y, m, 1);
    out.unshift({ start, end });
    end = start;
  }
  return out;
}

/** Persian/Arabic digits → Latin digits. */
export function toLatinDigits(input: string): string {
  return (input ?? "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/** Parse Jalali string "YYYY/MM/DD" or "YYYY-MM-DD" → {y,m,d} | null */
export function parseJalaliString(input: string): { y: number; m: number; d: number } | null {
  if (!input) return null;
  const parts = toLatinDigits(input).trim().replace(/-/g, "/").split("/").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  if (y < 1200 || y > 1600 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

export function formatJalaliIso(iso: string, digits: DigitStyle = "fa"): string {
  if (!iso) return "—";
  const { y, m, d } = toJalali(iso);
  const s = `${String(y).padStart(4, "0")}/${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}`;
  return digits === "fa" ? toFaDigits(s) : s;
}

export function formatGregorianIso(iso: string): string {
  if (!iso) return "—";
  return iso.slice(0, 10);
}

/**
 * Standard dual-date text: Jalali primary (Persian digits) followed by the
 * Gregorian date in a fully standard, Latin ISO "YYYY-MM-DD" form. The Latin
 * segment is wrapped in Unicode first-strong-isolate marks so it always
 * renders left-to-right, even inside plain RTL strings.
 */
export function formatDualDate(iso: string): string {
  if (!iso) return "—";
  return `${formatJalaliIso(iso)} (\u2068${formatGregorianIso(iso)}\u2069)`;
}

/** Returns both representations for dual display */
export function getDualDate(iso: string): { iso: string; jalali: string; gregorian: string; jalaliDigits: string } {
  if (!iso) return { iso: "", jalali: "—", gregorian: "—", jalaliDigits: "—" };
  return {
    iso: iso.slice(0, 10),
    jalali: formatJalaliIso(iso, "fa"),
    gregorian: formatGregorianIso(iso),
    jalaliDigits: formatJalaliIso(iso, "en"),
  };
}

/* ════════════════════════════════════════════════════════════════════
   FX Preview Helpers — Single Source of Truth for IRT ↔ USD
   Uses latest USD→IRT rate from exchange_rates / settings.irt_rate
   Pure functions, no side effects, no ledger writes.
   ════════════════════════════════════════════════════════════════════ */

export function irtToUsd(irtAmount: string | number, usdToIrtRate: string | number): string {
  const rate = D(usdToIrtRate);
  if (rate.lte(0)) return "0";
  return D(irtAmount).div(rate).toFixed(2);
}

export function usdToIrt(usdAmount: string | number, usdToIrtRate: string | number): string {
  return D(usdAmount).mul(usdToIrtRate).toFixed(0);
}

/*
 * ──────────────────────────────────────────────────────────────────────────
 * SINGLE SOURCE OF TRUTH for the dynamic Toman equivalent of a base-currency
 * (USD) amount — Global System Directive §1 + §4 (Rounding Service Fix).
 *
 * Rules enforced here for the WHOLE app:
 *   • EXACT decimal arithmetic (src/domain/decimal) — never JS floats, never
 *     `Math.round(Number(a) * Number(b))` (float drift on IRT-scale values).
 *   • ONE rounding step only, half-up, at the final display digit (whole
 *     Toman). No intermediate 2-digit rounding that could turn ۹۰۹٬۰۹۰ into
 *     ۹۰۸٬۲۰۰/۹۱۰٬۱۰۰.
 *   • This is the one-way DYNAMIC equivalent only (مانده تومانی ÷ نرخ روز).
 *     It can NEVER mutate a stored Toman balance — those are rendered from
 *     the ledger/snapshot value directly.
 *   • Missing/invalid rate → null (the caller shows «—»), never a silent 1:1.
 * ────────────────────────────────────────────────────────────────────────── */
export function toIrtMoney(
  usdAmount: string | number,
  usdToIrtRate: string | number | null | undefined,
): string | null {
  if (usdToIrtRate == null || D(usdToIrtRate).lte(0)) return null;
  return formatMoney(usdToIrt(usdAmount, usdToIrtRate), "IRT");
}

/* ──────────────────────────────────────────────────────────────────────────
 * Trend tone & arrow — Global System Directive §4 (منطق رنگ صفر):
 * ZERO IS ALWAYS NEUTRAL. It is never painted green (var(--positive)) nor
 * red (var(--negative)), and gets no up/down arrow. Every chart, KPI and
 * delta in the app resolves its colour through these helpers.
 * ────────────────────────────────────────────────────────────────────────── */
export type TrendTone = "up" | "down" | "neutral";

export function trendTone(value: string | number): TrendTone {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n === 0) return "neutral";
  return n > 0 ? "up" : "down";
}

export function trendArrow(value: string | number): "↑" | "↓" | "—" {
  const tone = trendTone(value);
  return tone === "up" ? "↑" : tone === "down" ? "↓" : "—";
}

export function trendColor(value: string | number): string {
  return toneColor(trendTone(value));
}

/** Resolve an already-computed tone to its CSS colour (zero → neutral grey). */
export function toneColor(tone: TrendTone): string {
  return tone === "up" ? "var(--positive)" : tone === "down" ? "var(--negative)" : "var(--text-2)";
}

/*
 * ──────────────────────────────────────────────────────────────────────────
 * Directional KPI tones — SSOT for income/expense metric colouring.
 *
 * A KPI that measured NOTHING (۰ تومان) is ALWAYS neutral (Directive §3:
 * «رنگ‌بندی هزینه صفر از قرمز به رنگ خنثی تغییر یابد»). Only money that
 * actually moved gets a semantic colour. Pages must never hard-wire
 * tone="down"/tone="up" on a value that can be zero.
 * ────────────────────────────────────────────────────────────────────────── */
export function inflowTone(value: string | number): TrendTone {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || Math.abs(n) === 0) return "neutral";
  return "up";
}

/** Any real outflow (spend) reads as "down"; a zero outflow is neutral. */
export function outflowTone(value: string | number): TrendTone {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || Math.abs(n) === 0) return "neutral";
  return "down";
}

/*
 * SSOT for SIGNED dynamic Toman equivalents of a USD amount — used by every
 * KPI delta («خالص این ماه»، «سود تحقق‌یافته»، …). The sign ALWAYS lives
 * inside the single bidi isolate produced by formatSignedMoney, so a page
 * can never again glue a manual "+/−" onto a formatted money string and
 * reproduce the «تومان+ ۸۹۳٬۷۴۶٬۱۷۱ تومان» / trailing-minus class of bug.
 * Conversion uses the FULL-PRECISION amount and one half-up rounding step
 * (same rules as usdToIrt). Zero → unsigned, paired with a neutral tone.
 */
export function formatSignedMoneyFromUsd(
  usdAmount: string | number,
  usdToIrtRate: string | number | null | undefined,
): string {
  if (usdToIrtRate == null || D(usdToIrtRate).lte(0)) {
    return formatSignedMoney(usdAmount, "USD");
  }
  return formatSignedMoney(usdToIrt(usdAmount, usdToIrtRate), "IRT");
}

export function formatDualMoneyFromIrt(irtAmount: string | number, usdToIrtRate: string | number | null, _digits: DigitStyle = "fa"): { irt: string; usd: string; rateLabel: string } {
  const irtStr = D(irtAmount).toFixed(0);
  if (!usdToIrtRate || D(usdToIrtRate).lte(0)) {
    return {
      irt: formatMoney(irtStr, "IRT"),
      usd: "—",
      rateLabel: "نرخ ثبت نشده",
    };
  }
  const usd = irtToUsd(irtStr, usdToIrtRate);
  return {
    irt: formatMoney(irtStr, "IRT"),
    usd: formatMoney(usd, "USD"),
    rateLabel: `نرخ: ${formatMoney(usdToIrtRate, "IRT")} ≈ ۱ دلار`,
  };
}

/*
 * ──────────────────────────────────────────────────────────────────────────
 * Debt + Planning modules — Toman is AUTHORITATIVE, USD is display-only.
 *
 * Hard invariants (never violate):
 *   • Contractual amounts (debt principal, installment, obligation, goal
 *     target, fund target, budget ceiling, planned txn, event budget) are
 *     stored and rendered in Toman. An FX-rate change MUST NOT rewrite or
 *     recompute those Toman figures.
 *   • The USD line is always `toman ÷ currentRate` (preview only).
 *   • Never call toIrtMoney / usd→irt on these amounts: that path treats the
 *     stored figure as USD and multiplies by the live rate, so raising the
 *     dollar rate inflates the Toman label — the exact bug users reported.
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * Resolve the authoritative Toman figure for a debt/planning row.
 * Prefers an explicit Toman field; only falls back to a legacy USD×rate
 * conversion when no Toman was ever stored (pre-Phase-3 rows).
 */
export function resolveTomanAmount(
  toman: string | number | null | undefined,
  usdFallback: string | number | null | undefined,
  usdToIrtRate: string | number | null | undefined,
): string | null {
  if (toman != null && toman !== "") {
    try {
      return D(toman).toFixed(0);
    } catch {
      return null;
    }
  }
  if (usdFallback == null || usdFallback === "" || usdToIrtRate == null || D(usdToIrtRate).lte(0)) {
    return null;
  }
  try {
    return usdToIrt(usdFallback, usdToIrtRate);
  } catch {
    return null;
  }
}

/** Primary Toman label + optional USD-equivalent hint (display only). */
export function formatTomanPrimary(
  tomanAmount: string | number | null | undefined,
  usdToIrtRate: string | number | null | undefined,
): { primary: string; usdHint: string | null; toman: string | null; usd: string | null } {
  if (tomanAmount == null || tomanAmount === "") {
    return { primary: "—", usdHint: null, toman: null, usd: null };
  }
  const tomanStr = D(tomanAmount).toFixed(0);
  const primary = formatMoney(tomanStr, "IRT");
  if (usdToIrtRate == null || D(usdToIrtRate).lte(0)) {
    return { primary, usdHint: null, toman: tomanStr, usd: null };
  }
  const usd = irtToUsd(tomanStr, usdToIrtRate);
  return {
    primary,
    usdHint: formatMoney(usd, "USD"),
    toman: tomanStr,
    usd,
  };
}

/** Sum a list of Toman amounts with exact decimal arithmetic. */
export function sumToman(values: Array<string | number | null | undefined>): string {
  let total = D("0");
  for (const v of values) {
    if (v == null || v === "") continue;
    try {
      total = total.add(D(v));
    } catch {
      /* skip unparseable */
    }
  }
  return total.toFixed(0);
}

export function formatDualMoneyFromUsd(usdAmount: string | number, usdToIrtRate: string | number | null, _digits: DigitStyle = "fa"): { irt: string; usd: string; rateLabel: string } {
  const usdExact = D(usdAmount);
  const usdStr = usdExact.toFixed(2);
  if (!usdToIrtRate || D(usdToIrtRate).lte(0)) {
    return {
      irt: "—",
      usd: formatMoney(usdStr, "USD"),
      rateLabel: "نرخ ثبت نشده",
    };
  }
  // Convert the exact USD figure — never the 2-dp display string — so
  // ۹۰۹٬۰۹۰ cannot collapse to ۹۰۸٬۲۰۰ via float/2-dp pre-rounding.
  const irt = usdToIrt(usdExact.toString(), usdToIrtRate);
  return {
    irt: formatMoney(irt, "IRT"),
    usd: formatMoney(usdStr, "USD"),
    rateLabel: `نرخ: ${formatMoney(usdToIrtRate, "IRT")} ≈ ۱ دلار`,
  };
}

/** Group ISO dates by Jalali month key "YYYY/MM" */
export function jalaliMonthKey(iso: string): string {
  const { y, m } = toJalali(iso);
  return `${String(y).padStart(4, "0")}/${String(m).padStart(2, "0")}`;
}

export function jalaliMonthLabel(key: string, digits: DigitStyle = "fa"): string {
  const [y, m] = key.split("/").map(Number);
  if (!y || !m) return key;
  const s = `${FA_MONTHS[m - 1]} ${y}`;
  return digits === "fa" ? toFaDigits(s) : s;
}
