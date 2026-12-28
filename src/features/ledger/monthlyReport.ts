/**
 * «گزارش ماهانه» — one Jalali month of transactions summed for the printable
 * report on /transactions/report.
 *
 * Every Toman figure follows the list's own rule (txAmountLabel): the native
 * Toman leg or the commit-time snapshot first — frozen, never re-derived — and
 * only an entry with neither is converted at today's rate and counted in
 * `approxCount`, so the report can say how many figures are «≈».
 *
 * What counts where:
 *   income        type income
 *   expense       type expense with a cash category
 *   nonCash       type expense with a non-cash category (depreciation) —
 *                 an expense in the books, never money that left an account
 *   debtPaid      debt repayments and installments — cash out, not an expense
 *   everything else (transfers, buys, sells…) is listed, never summed.
 */
import { D, Decimal } from "@/domain/decimal";
import {
  getBankLogo,
  getIranianBrandLogo,
  getPaymentGatewayLogo,
  normalizeBrandKey,
} from "@/features/branding/persianIcons";
import type { TxRow } from "@/features/ledger/queries";
import { getSupportedCryptoBySymbol } from "@/features/pricing/supportedAssets";
import { currencyLabel, formatQty, jalaliMonthLength, jalaliToIso, toJalali } from "@/lib/format";
import { formatConciseTxDescription, humanizeEntry, moneyFlowLabel, plainAccountName, type HumanTx } from "@/lib/tx";

export type ReportMonth = { y: number; m: number };

/** «1405-08» → {y: 1405, m: 8}; anything else → null. */
export function parseReportMonth(value: string | undefined | null): ReportMonth | null {
  const match = /^(\d{4})-(\d{1,2})$/.exec(value ?? "");
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  return y >= 1300 && y <= 1500 && m >= 1 && m <= 12 ? { y, m } : null;
}

export function reportMonthKey({ y, m }: ReportMonth): string {
  return `${y}-${String(m).padStart(2, "0")}`;
}

export function shiftReportMonth({ y, m }: ReportMonth, by: number): ReportMonth {
  const index = y * 12 + (m - 1) + by;
  return { y: Math.floor(index / 12), m: (index % 12) + 1 };
}

/** The month as an inclusive ISO range, ۱ to the last day. */
export function reportMonthRange({ y, m }: ReportMonth): { from: string; to: string; days: number } {
  const days = jalaliMonthLength(y, m);
  return { from: jalaliToIso(y, m, 1), to: jalaliToIso(y, m, days), days };
}

export type ReportRow = {
  id: string;
  entryDate: string;
  /** Jalali day of month, 1-based */
  day: number;
  type: string;
  typeLabel: string;
  description: string;
  category: string | null;
  categoryCode: string | null;
  categoryParentCode: string | null;
  flow: string | null;
  accountName?: string | null;
  qtyLabel?: string | null;
  sign: HumanTx["sign"];
  /** Toman, whole; null when neither a frozen figure nor a rate exists */
  toman: string | null;
  approx: boolean;
  nonCash: boolean;
  isPlannedPurchase: boolean;
  fundingLabel: string | null;
  creditProvider: string | null;
};

export type CategoryShare = {
  name: string;
  code: string | null;
  toman: string;
  share: number;
  count: number;
  leaves: { name: string; toman: string; count: number }[];
};

export type AccountFlowSummary = {
  name: string;
  inflow: string;
  outflow: string;
  count: number;
};

export type StablecoinOutflowItem = {
  symbol: string;
  persianName: string;
  logoUrl: string | null;
  soldQty: string;
  boughtQty: string;
  tomanOut: string;
  sellCount: number;
};

export type StablecoinConversionPath = {
  symbol: string;
  persianName: string;
  logoUrl: string | null;
  qty: string;
  toman: string;
  netBankToman: string | null;
  transferFeeToman: string;
  sourceAccount: string;
  intermediateAccount: string;
  destinationBank: string | null;
};

export type StablecoinLiquiditySummary = {
  totalTomanOut: string;
  totalBankNetToman: string;
  totalTransferFeeToman: string;
  items: StablecoinOutflowItem[];
  paths: StablecoinConversionPath[];
};

export type CreditActivityKind = "disbursed" | "bnpl" | "repayment";

export type CreditAndLoanItem = {
  kind: CreditActivityKind;
  providerName: string;
  logoPath: string | null;
  sourceAccount: string | null;
  toman: string;
  count: number;
};

export type CreditAndLoanSummary = {
  hasActivity: boolean;
  totalDisbursed: string;
  totalBnpl: string;
  totalRepayment: string;
  disbursedItems: CreditAndLoanItem[];
  bnplItems: CreditAndLoanItem[];
  repaymentItems: CreditAndLoanItem[];
};

export type MonthlyReport = {
  rows: ReportRow[];
  income: string;
  expense: string;
  nonCash: string;
  debtPaid: string;
  plannedPurchase: string;
  plannedPurchaseCount: number;
  plannedPurchases: ReportRow[];
  /** income − operating expense */
  net: string;
  /** (income − operating expense) / income, null without income */
  savingsRate: number | null;
  expenseCount: number;
  incomeCount: number;
  approxCount: number;
  /** rows whose amount could not be put in Toman at all */
  missingCount: number;
  expenseByGroup: CategoryShare[];
  incomeByCategory: CategoryShare[];
  accountFlows: AccountFlowSummary[];
  stablecoinLiquidity: StablecoinLiquiditySummary;
  creditSummary: CreditAndLoanSummary;
  /** cash operating expense per day of the month, index 0 = day ۱ */
  dailyExpense: string[];
  topExpenses: ReportRow[];
};

const DEBT_TYPES = new Set(["debt_repayment", "installment"]);
const TOP_EXPENSES = 25;
const STABLECOIN_SYMBOLS = new Set(["USDT", "USDC", "USDS", "USDE", "USDG", "PYUSD"]);
const STABLECOIN_PERSIAN: Record<string, string> = {
  USDT: "تتر",
  USDC: "یو اس دی کوین",
  USDS: "یو‌اس‌دی‌اس",
  USDE: "اتنا یو‌اس‌دی‌ای",
  USDG: "دلار جهانی",
  PYUSD: "پی‌پل یو‌اس‌دی",
};

const ACTIVE_BNPL_PROVIDERS: { nameFa: string; logoPath: string; aliases: string[] }[] = [
  { nameFa: "اسنپ‌پی", logoPath: "/ir-icons/payment-gateways/snap-pay.svg", aliases: ["اسنپ پی", "اسنپپی", "snapppay", "snapp pay", "snap pay", "snappay"] },
  { nameFa: "دیجی‌پی", logoPath: "/ir-icons/payment-gateways/digipay.svg", aliases: ["دیجی پی", "دیجیپی", "digipay", "تکنوپی", "تکنو پی"] },
  { nameFa: "تارا", logoPath: "/ir-icons/payment-gateways/tara.svg", aliases: ["تارا", "tara"] },
  { nameFa: "ازکی‌وام", logoPath: "/ir-icons/payment-gateways/azkivam.svg", aliases: ["ازکی وام", "ازکیوام", "azkivam", "azki vam"] },
  { nameFa: "ترب‌پی", logoPath: "/ir-icons/payment-gateways/torobpay.svg", aliases: ["ترب پی", "تربپی", "torobpay", "torob pay"] },
  { nameFa: "مینی‌پی", logoPath: "/ir-icons/payment-gateways/minipay.svg", aliases: ["مینی پی", "مینیپی", "minipay", "mini pay"] },
  { nameFa: "دکترپی", logoPath: "/ir-icons/payment-gateways/doctorpay.svg", aliases: ["دکترپی", "دکتر پی", "doctorpay", "doctor pay"] },
  { nameFa: "زرین‌پلاس", logoPath: "/ir-icons/payment-gateways/zarinplus.svg", aliases: ["زرین پلاس", "زرینپلاس", "zarinplus", "zarin plus"] },
];

function detectBnplProvider(text: string | null | undefined): { nameFa: string; logoPath: string } | null {
  const norm = normalizeBrandKey(text);
  if (!norm) return null;
  const haystack = ` ${norm} `;
  for (const p of ACTIVE_BNPL_PROVIDERS) {
    for (const alias of p.aliases) {
      const normAlias = normalizeBrandKey(alias);
      if (normAlias && haystack.includes(` ${normAlias} `)) {
        return { nameFa: p.nameFa, logoPath: p.logoPath };
      }
    }
  }
  return null;
}

export function resolveCreditLogo(name: string | null | undefined, fallbackText?: string | null): string | null {
  const bnpl = detectBnplProvider(name) ?? detectBnplProvider(fallbackText);
  if (bnpl) return bnpl.logoPath;
  return (
    getPaymentGatewayLogo(name) ??
    getBankLogo(name) ??
    getIranianBrandLogo(name) ??
    getPaymentGatewayLogo(fallbackText) ??
    getBankLogo(fallbackText) ??
    getIranianBrandLogo(fallbackText)
  );
}

function tomanOf(h: HumanTx, rate: string | null): { toman: Decimal | null; approx: boolean } {
  if (h.nativeIrt) return { toman: D(h.nativeIrt), approx: false };
  if (rate && D(rate).gt(0)) return { toman: D(D(h.amountExact).mul(rate).toFixed(0)), approx: true };
  return { toman: null, approx: false };
}

function shares(entries: { group: string; code: string | null; leaf: string; toman: Decimal }[]): CategoryShare[] {
  const total = entries.reduce((s, e) => s.add(e.toman), Decimal.zero());
  const groups = new Map<string, { code: string | null; toman: Decimal; count: number; leaves: Map<string, { toman: Decimal; count: number }> }>();
  for (const e of entries) {
    const g = groups.get(e.group) ?? { code: e.code, toman: Decimal.zero(), count: 0, leaves: new Map() };
    if (!g.code && e.code) g.code = e.code;
    g.toman = g.toman.add(e.toman);
    g.count += 1;
    const leaf = g.leaves.get(e.leaf) ?? { toman: Decimal.zero(), count: 0 };
    leaf.toman = leaf.toman.add(e.toman);
    leaf.count += 1;
    g.leaves.set(e.leaf, leaf);
    groups.set(e.group, g);
  }
  return [...groups.entries()]
    .map(([name, g]) => ({
      name,
      code: g.code,
      toman: g.toman.toFixed(0),
      share: total.gt(0) ? Number(g.toman.div(total).toFixed(4)) : 0,
      count: g.count,
      leaves: [...g.leaves.entries()]
        .map(([leafName, l]) => ({ name: leafName, toman: l.toman.toFixed(0), count: l.count }))
        .sort((a, b) => D(b.toman).cmp(D(a.toman))),
    }))
    .sort((a, b) => D(b.toman).cmp(D(a.toman)));
}

export type BuildMonthlyReportOptions = {
  contextTxs?: TxRow[];
  consumedTransferGross?: Map<string, Decimal>;
};

export function buildMonthlyReport(
  txs: TxRow[],
  month: ReportMonth,
  rate: string | null,
  options?: BuildMonthlyReportOptions,
): MonthlyReport {
  const { days } = reportMonthRange(month);
  let income = Decimal.zero();
  let expense = Decimal.zero();
  let nonCash = Decimal.zero();
  let debtPaid = Decimal.zero();
  let plannedPurchase = Decimal.zero();
  let plannedPurchaseCount = 0;
  let approxCount = 0;
  let missingCount = 0;
  let expenseCount = 0;
  let incomeCount = 0;
  const daily = Array.from({ length: days }, () => Decimal.zero());
  const expenseParts: { group: string; code: string | null; leaf: string; toman: Decimal }[] = [];
  const incomeParts: { group: string; code: string | null; leaf: string; toman: Decimal }[] = [];
  const acctMap = new Map<string, { inflow: Decimal; outflow: Decimal; count: number }>();
  const stablecoinMap = new Map<
    string,
    { soldQty: Decimal; boughtQty: Decimal; tomanOut: Decimal; sellCount: number }
  >();
  const routeMap = new Map<
    string,
    {
      symbol: string;
      sourceAccount: string;
      intermediateAccount: string;
      destinationBank: string | null;
      qty: Decimal;
      toman: Decimal;
      netBankToman: Decimal | null;
      transferFeeToman: Decimal;
    }
  >();
  const creditMap = new Map<
    string,
    {
      kind: CreditActivityKind;
      providerName: string;
      logoPath: string | null;
      sourceAccount: string | null;
      toman: Decimal;
      count: number;
    }
  >();
  const addCreditItem = (
    kind: CreditActivityKind,
    providerName: string,
    logoPath: string | null,
    amount: Decimal,
    sourceAccount: string | null = null
  ) => {
    const key = `${kind}::${providerName}::${sourceAccount ?? ""}`;
    const cur = creditMap.get(key) ?? {
      kind,
      providerName,
      logoPath,
      sourceAccount,
      toman: Decimal.zero(),
      count: 0,
    };
    if (!cur.logoPath && logoPath) cur.logoPath = logoPath;
    cur.toman = cur.toman.add(amount);
    cur.count += 1;
    creditMap.set(key, cur);
  };

  const toTomanQty = (line: TxRow["lines"][number] | undefined): Decimal => {
    if (!line) return Decimal.zero();
    const sym = (line.symbol || "").toUpperCase();
    const q = D(line.quantity).abs();
    return sym === "IRR" ? q.div(10) : q;
  };

  const transferPoolTxs = options?.contextTxs ?? txs;
  const consumedMap = options?.consumedTransferGross ?? new Map<string, Decimal>();

  const transferOutbounds = transferPoolTxs
    .filter((tx) => tx.type === "transfer")
    .map((tx) => {
      const h = humanizeEntry(tx);
      const fromLine = tx.lines.find((l) => l.accountType === "asset" && D(l.quantity).lt(0));
      const toLine = tx.lines.find((l) => l.accountType === "asset" && D(l.quantity).gt(0));
      const from = plainAccountName(fromLine?.account ?? h.from ?? "");
      const to = plainAccountName(toLine?.account ?? h.to ?? "");
      const fromSym = (fromLine?.symbol || "").toUpperCase();
      const toSym = (toLine?.symbol || "").toUpperCase();
      const grossFromExchange =
        fromLine && (fromSym === "IRT" || fromSym === "IRR")
          ? toTomanQty(fromLine)
          : h.nativeIrt
            ? D(h.nativeIrt)
            : Decimal.zero();
      const netToBank =
        toLine && (toSym === "IRT" || toSym === "IRR")
          ? toTomanQty(toLine)
          : grossFromExchange;
      const feeToman = grossFromExchange.gt(netToBank)
        ? grossFromExchange.sub(netToBank)
        : Decimal.zero();
      const alreadyConsumed = consumedMap.get(tx.id) ?? Decimal.zero();
      const remRaw = grossFromExchange.sub(alreadyConsumed);
      const remainingGross = remRaw.gt(0) ? remRaw : Decimal.zero();
      let remainingFee = Decimal.zero();
      let remainingNet = Decimal.zero();
      if (remainingGross.gt(0) && grossFromExchange.gt(0)) {
        if (alreadyConsumed.lte(0)) {
          remainingFee = feeToman;
          remainingNet = netToBank;
        } else {
          const ratio = remainingGross.div(grossFromExchange);
          remainingFee = D(feeToman.mul(ratio).toFixed(0));
          remainingNet = remainingGross.sub(remainingFee);
        }
      }
      return {
        txId: tx.id,
        entryDate: tx.entryDate,
        from,
        to,
        grossFromExchange,
        netToBank,
        feeToman,
        remainingGross,
        remainingNet,
        remainingFee,
      };
    })
    .filter((t) => t.from && t.to && t.from !== t.to);

  type MatchedOutboundLeg = {
    destinationBank: string;
    grossMatched: Decimal;
    netBankToman: Decimal;
    transferFeeToman: Decimal;
  };

  const matchOutboundTransfers = (
    intermediateAccount: string,
    entryDate: string,
    legToman: Decimal,
  ): { results: MatchedOutboundLeg[]; unmatchedGross: Decimal } => {
    if (!intermediateAccount || legToman.lte(0)) {
      return { results: [], unmatchedGross: legToman };
    }
    const candidates = transferOutbounds.filter(
      (t) => t.from === intermediateAccount && t.remainingGross.gt(1),
    );
    if (candidates.length === 0) return { results: [], unmatchedGross: legToman };
    const onOrAfter = candidates.filter((t) => t.entryDate >= entryDate);
    const pool = (onOrAfter.length > 0 ? onOrAfter : candidates).sort((a, b) =>
      a.entryDate.localeCompare(b.entryDate),
    );

    const exact = pool.find((t) => t.remainingGross.sub(legToman).abs().lte(1));
    if (exact) {
      const matched: MatchedOutboundLeg = {
        destinationBank: exact.to,
        grossMatched: exact.remainingGross,
        netBankToman: exact.remainingNet,
        transferFeeToman: exact.remainingFee,
      };
      exact.remainingGross = Decimal.zero();
      exact.remainingNet = Decimal.zero();
      exact.remainingFee = Decimal.zero();
      consumedMap.set(exact.txId, exact.grossFromExchange);
      return { results: [matched], unmatchedGross: Decimal.zero() };
    }

    const results: MatchedOutboundLeg[] = [];
    let remainingToMatch = legToman;
    for (const t of pool) {
      if (remainingToMatch.lte(1)) break;
      if (t.remainingGross.lte(1)) continue;
      const takeGross = t.remainingGross.lte(remainingToMatch) ? t.remainingGross : remainingToMatch;
      let netBankToman: Decimal;
      let transferFeeToman: Decimal;
      if (t.remainingGross.sub(takeGross).abs().lte(1)) {
        netBankToman = t.remainingNet;
        transferFeeToman = t.remainingFee;
        t.remainingGross = Decimal.zero();
        t.remainingNet = Decimal.zero();
        t.remainingFee = Decimal.zero();
        consumedMap.set(t.txId, t.grossFromExchange);
      } else {
        const ratio = takeGross.div(t.remainingGross);
        transferFeeToman = D(t.remainingFee.mul(ratio).toFixed(0));
        netBankToman = takeGross.sub(transferFeeToman);
        t.remainingGross = t.remainingGross.sub(takeGross);
        t.remainingFee = t.remainingFee.sub(transferFeeToman);
        t.remainingNet = t.remainingNet.sub(netBankToman);
        consumedMap.set(t.txId, (consumedMap.get(t.txId) ?? Decimal.zero()).add(takeGross));
      }
      results.push({
        destinationBank: t.to,
        grossMatched: takeGross,
        netBankToman,
        transferFeeToman,
      });
      remainingToMatch = remainingToMatch.sub(takeGross);
    }

    return {
      results,
      unmatchedGross: remainingToMatch.gt(1) ? remainingToMatch : Decimal.zero(),
    };
  };

  const rows: ReportRow[] = txs.map((tx) => {
    const h = humanizeEntry(tx);
    const { toman, approx } = tomanOf(h, rate);
    if (approx) approxCount += 1;
    if (!toman) missingCount += 1;
    const day = toJalali(tx.entryDate).d;
    const nonCashRow = tx.type === "expense" && !!tx.categoryNonCash;
    const isPlannedPurchase = tx.type === "expense" && !nonCashRow && !!tx.isPlannedPurchase;
    const fundingLabel = isPlannedPurchase ? (tx.plannedPurchaseFundingLabel ?? "تأمین از موجودی نقد") : null;
    const leaf = tx.categoryName?.trim() || null;
    const categoryCode = tx.categoryCode ?? null;
    const categoryParentCode = tx.categoryParentCode ?? null;

    if (toman) {
      if (tx.type === "income") {
        income = income.add(toman);
        incomeCount += 1;
        incomeParts.push({ group: leaf ?? "بدون دسته", code: categoryCode, leaf: leaf ?? "بدون دسته", toman });
      } else if (tx.type === "expense" && nonCashRow) {
        nonCash = nonCash.add(toman);
      } else if (tx.type === "expense" && isPlannedPurchase) {
        plannedPurchase = plannedPurchase.add(toman);
        plannedPurchaseCount += 1;
      } else if (tx.type === "expense") {
        expense = expense.add(toman);
        expenseCount += 1;
        if (day >= 1 && day <= days) daily[day - 1] = daily[day - 1].add(toman);
        expenseParts.push({
          group: tx.categoryParentName?.trim() || "بدون دسته",
          code: categoryParentCode ?? categoryCode,
          leaf: leaf ?? "بدون دسته",
          toman,
        });
      } else if (DEBT_TYPES.has(tx.type)) {
        debtPaid = debtPaid.add(toman);
        const liabAcct = tx.lines.find((l) => l.accountType === "liability")?.account;
        const paidFromAsset = tx.lines.find((l) => l.accountType === "asset" && D(l.quantity).lt(0))?.account;
        const sourceAccount = plainAccountName(paidFromAsset || "").trim() || null;
        const rawProvider = plainAccountName(liabAcct || h.to || h.from || "").trim();
        const providerName = rawProvider || "پرداخت قسط و بدهی";
        addCreditItem("repayment", providerName, resolveCreditLogo(providerName, tx.description), toman, sourceAccount);
      } else if (tx.type === "debt") {
        const liabAcct = tx.lines.find((l) => l.accountType === "liability")?.account;
        const rawProvider = plainAccountName(liabAcct || h.from || h.to || "").trim();
        const providerName = rawProvider || "تسهیلات جدید";
        addCreditItem("disbursed", providerName, resolveCreditLogo(providerName, tx.description), toman);
      }

      if ((tx.type === "income" || (tx.type === "expense" && !nonCashRow)) && tx.lines.length > 0) {
        const assetLines = tx.lines.filter((l) => l.accountType === "asset" && l.account);
        if (assetLines.length > 0) {
          const totalAbs = assetLines.reduce((sum, l) => sum.add(D(l.baseValue).abs()), Decimal.zero());
          const seen = new Set<string>();
          for (const line of assetLines) {
            const accName = line.account;
            const ratio = totalAbs.gt(0) ? D(line.baseValue).abs().div(totalAbs) : D(1).div(assetLines.length);
            const part = toman.mul(ratio);
            const cur = acctMap.get(accName) ?? { inflow: Decimal.zero(), outflow: Decimal.zero(), count: 0 };
            if (tx.type === "income") cur.inflow = cur.inflow.add(part);
            else cur.outflow = cur.outflow.add(part);
            if (!seen.has(accName)) {
              cur.count += 1;
              seen.add(accName);
            }
            acctMap.set(accName, cur);
          }
        }
      }
    }

    if (tx.type === "sell" || tx.type === "fx" || tx.type === "fx_convert" || tx.type === "buy") {
      const assetLines = tx.lines.filter((l) => {
        const sym = (l.symbol || "").toUpperCase();
        return l.accountType === "asset" && sym !== "" && sym !== "IRT" && sym !== "IRR";
      });
      if (tx.type === "buy") {
        for (const line of assetLines) {
          const qty = D(line.quantity);
          if (qty.gt(0)) {
            const sym = line.symbol.toUpperCase();
            const cur = stablecoinMap.get(sym) ?? {
              soldQty: Decimal.zero(),
              boughtQty: Decimal.zero(),
              tomanOut: Decimal.zero(),
              sellCount: 0,
            };
            cur.boughtQty = cur.boughtQty.add(qty);
            stablecoinMap.set(sym, cur);
          }
        }
      } else {
        const outLines = assetLines.filter((l) => D(l.quantity).lt(0));
        const irtLeg = tx.lines.find(
          (l) => l.accountType === "asset" && (l.symbol === "IRT" || l.symbol === "IRR") && D(l.quantity).gt(0)
        );
        if (outLines.length > 0 && irtLeg) {
          const legToman = irtLeg.symbol === "IRR" ? D(irtLeg.quantity).div(10) : D(irtLeg.quantity);
          const totalOutQty = outLines.reduce((s, l) => s.add(D(l.quantity).abs()), Decimal.zero());
          for (const outLine of outLines) {
            const sym = outLine.symbol.toUpperCase();
            const qty = D(outLine.quantity).abs();
            const partToman = totalOutQty.gt(0) ? legToman.mul(qty.div(totalOutQty)) : legToman;

            const cur = stablecoinMap.get(sym) ?? {
              soldQty: Decimal.zero(),
              boughtQty: Decimal.zero(),
              tomanOut: Decimal.zero(),
              sellCount: 0,
            };
            cur.soldQty = cur.soldQty.add(qty);
            cur.tomanOut = cur.tomanOut.add(partToman);
            cur.sellCount += 1;
            stablecoinMap.set(sym, cur);

            const sourceAccount = plainAccountName(outLine.account || h.from || "");
            const intermediateAccount = plainAccountName(irtLeg.account || h.to || "کیف پول ریالی");
            const { results: matchedLegs, unmatchedGross } = matchOutboundTransfers(
              intermediateAccount,
              tx.entryDate,
              partToman,
            );
            const pushRoute = (
              destinationBank: string | null,
              legQty: Decimal,
              legTomanVal: Decimal,
              netBankToman: Decimal | null,
              transferFeeToman: Decimal,
            ) => {
              const routeKey = `${sym}::${sourceAccount}::${intermediateAccount}::${destinationBank ?? ""}`;
              const rCur = routeMap.get(routeKey) ?? {
                symbol: sym,
                sourceAccount,
                intermediateAccount,
                destinationBank,
                qty: Decimal.zero(),
                toman: Decimal.zero(),
                netBankToman: null,
                transferFeeToman: Decimal.zero(),
              };
              rCur.qty = rCur.qty.add(legQty);
              rCur.toman = rCur.toman.add(legTomanVal);
              if (netBankToman !== null) {
                rCur.netBankToman = (rCur.netBankToman ?? Decimal.zero()).add(netBankToman);
                rCur.transferFeeToman = rCur.transferFeeToman.add(transferFeeToman);
              }
              routeMap.set(routeKey, rCur);
            };

            if (matchedLegs.length === 0) {
              pushRoute(null, qty, partToman, null, Decimal.zero());
            } else {
              for (const mLeg of matchedLegs) {
                const legQty = partToman.gt(0) ? qty.mul(mLeg.grossMatched.div(partToman)) : qty;
                pushRoute(
                  mLeg.destinationBank,
                  legQty,
                  mLeg.grossMatched,
                  mLeg.netBankToman,
                  mLeg.transferFeeToman,
                );
              }
              if (unmatchedGross.gt(1)) {
                const remQty = partToman.gt(0) ? qty.mul(unmatchedGross.div(partToman)) : Decimal.zero();
                pushRoute(null, remQty, unmatchedGross, null, Decimal.zero());
              }
            }
          }
        }
      }
    }

    let creditProvider: string | null = null;
    if (tx.type === "expense" && !nonCashRow) {
      const acctCandidate = tx.lines.find((l) => l.accountType === "asset" || l.accountType === "liability")?.account;
      const bnpl = detectBnplProvider(acctCandidate) ?? detectBnplProvider(tx.description);
      if (bnpl) {
        creditProvider = bnpl.nameFa;
        if (toman) {
          addCreditItem("bnpl", bnpl.nameFa, bnpl.logoPath, toman);
        }
      }
    }

    const localizedDescription = formatConciseTxDescription(tx.description, h.from, h.to);
    const conciseFlow = tx.type === "expense" ? null : moneyFlowLabel(h.from, h.to);
    const accountName = tx.type === "income" || tx.type === "opening" ? (h.to ?? h.from ?? null) : (h.from ?? h.to ?? null);
    let qtyLabel = h.qtyLabel;
    if (!qtyLabel && (tx.type === "sell" || tx.type === "fx" || tx.type === "fx_convert" || tx.type === "expense")) {
      const outAssetLeg = tx.lines.find((l) => {
        const sym = (l.symbol || "").toUpperCase();
        return l.accountType === "asset" && D(l.quantity).lt(0) && sym !== "" && sym !== "IRT" && sym !== "IRR" && sym !== "USD";
      });
      if (outAssetLeg) {
        qtyLabel = `${formatQty(D(outAssetLeg.quantity).abs().toString(), outAssetLeg.decimals ?? 8)} ${currencyLabel(outAssetLeg.symbol)}`;
      }
    }

    return {
      id: tx.id,
      entryDate: tx.entryDate,
      day,
      type: tx.type,
      typeLabel: h.typeLabel,
      description: localizedDescription,
      category: leaf,
      categoryCode,
      categoryParentCode,
      flow: conciseFlow,
      accountName,
      qtyLabel,
      sign: h.sign,
      toman: toman ? toman.toFixed(0) : null,
      approx,
      nonCash: nonCashRow,
      isPlannedPurchase,
      fundingLabel,
      creditProvider,
    };
  });

  const stablecoinItems: StablecoinOutflowItem[] = [...stablecoinMap.entries()]
    .filter(([, v]) => v.soldQty.gt(0))
    .map(([symbol, v]) => {
      const meta = getSupportedCryptoBySymbol(symbol);
      return {
        symbol,
        persianName: STABLECOIN_PERSIAN[symbol] ?? meta?.displayName ?? currencyLabel(symbol),
        logoUrl: meta?.logoUrl ?? null,
        soldQty: v.soldQty.toFixed(6).replace(/\.?0+$/, ""),
        boughtQty: v.boughtQty.toFixed(6).replace(/\.?0+$/, ""),
        tomanOut: v.tomanOut.toFixed(0),
        sellCount: v.sellCount,
      };
    })
    .sort((a, b) => D(b.tomanOut).cmp(D(a.tomanOut)));

  const allAssetPaths: StablecoinConversionPath[] = [...routeMap.values()]
    .filter((r) => r.qty.gt(0))
    .map((r) => {
      const meta = getSupportedCryptoBySymbol(r.symbol);
      return {
        symbol: r.symbol,
        persianName: STABLECOIN_PERSIAN[r.symbol] ?? meta?.displayName ?? currencyLabel(r.symbol),
        logoUrl: meta?.logoUrl ?? null,
        qty: r.qty.toFixed(6).replace(/\.?0+$/, ""),
        toman: r.toman.toFixed(0),
        netBankToman: r.netBankToman ? r.netBankToman.toFixed(0) : null,
        transferFeeToman: r.transferFeeToman.toFixed(0),
        sourceAccount: r.sourceAccount,
        intermediateAccount: r.intermediateAccount,
        destinationBank: r.destinationBank,
      };
    })
    .sort((a, b) => D(b.netBankToman ?? b.toman).cmp(D(a.netBankToman ?? a.toman)));

  const stablecoinPaths = allAssetPaths.slice(0, 4);
  const totalStablecoinTomanOut = stablecoinItems.reduce((s, item) => s.add(item.tomanOut), Decimal.zero());
  const totalBankNetToman = allAssetPaths.reduce((s, p) => s.add(p.netBankToman ?? p.toman), Decimal.zero());
  const totalTransferFeeToman = allAssetPaths.reduce((s, p) => s.add(p.transferFeeToman), Decimal.zero());

  const allCreditItems: CreditAndLoanItem[] = [...creditMap.values()]
    .map((c) => ({
      kind: c.kind,
      providerName: c.providerName,
      logoPath: c.logoPath,
      sourceAccount: c.sourceAccount,
      toman: c.toman.toFixed(0),
      count: c.count,
    }))
    .sort((a, b) => D(b.toman).cmp(D(a.toman)));
  const disbursedItems = allCreditItems.filter((c) => c.kind === "disbursed");
  const bnplItems = allCreditItems.filter((c) => c.kind === "bnpl");
  const repaymentItems = allCreditItems.filter((c) => c.kind === "repayment");
  const totalDisbursed = disbursedItems.reduce((s, c) => s.add(c.toman), Decimal.zero());
  const totalBnpl = bnplItems.reduce((s, c) => s.add(c.toman), Decimal.zero());
  const totalRepayment = repaymentItems.reduce((s, c) => s.add(c.toman), Decimal.zero());

  const net = income.sub(expense);
  return {
    rows,
    income: income.toFixed(0),
    expense: expense.toFixed(0),
    nonCash: nonCash.toFixed(0),
    debtPaid: debtPaid.toFixed(0),
    plannedPurchase: plannedPurchase.toFixed(0),
    plannedPurchaseCount,
    plannedPurchases: rows.filter((r) => r.isPlannedPurchase),
    net: net.toFixed(0),
    savingsRate: income.gt(0) ? Number(net.div(income).toFixed(4)) : null,
    expenseCount,
    incomeCount,
    approxCount,
    missingCount,
    expenseByGroup: shares(expenseParts),
    // Income has few categories — one level is enough.
    incomeByCategory: shares(incomeParts),
    accountFlows: [...acctMap.entries()]
      .map(([name, v]) => ({
        name,
        inflow: v.inflow.toFixed(0),
        outflow: v.outflow.toFixed(0),
        count: v.count,
      }))
      .sort((a, b) => D(b.inflow).add(b.outflow).cmp(D(a.inflow).add(a.outflow))),
    stablecoinLiquidity: {
      totalTomanOut: totalStablecoinTomanOut.toFixed(0),
      totalBankNetToman: totalBankNetToman.toFixed(0),
      totalTransferFeeToman: totalTransferFeeToman.toFixed(0),
      items: stablecoinItems,
      paths: stablecoinPaths,
    },
    creditSummary: {
      hasActivity: disbursedItems.length > 0 || bnplItems.length > 0 || repaymentItems.length > 0,
      totalDisbursed: totalDisbursed.toFixed(0),
      totalBnpl: totalBnpl.toFixed(0),
      totalRepayment: totalRepayment.toFixed(0),
      disbursedItems,
      bnplItems,
      repaymentItems,
    },
    dailyExpense: daily.map((d) => d.toFixed(0)),
    topExpenses: rows
      .filter((r) => r.type === "expense" && !r.nonCash && !r.isPlannedPurchase && r.toman)
      .sort((a, b) => D(b.toman!).cmp(D(a.toman!)))
      .slice(0, TOP_EXPENSES),
  };
}
