"use client";
import {getUsdRateForDateAction} from "@/app/actions/registry";

/**
 * ثبت تراکنش — rebuilt around the three questions a person actually answers:
 *
 *   ۱. چه اتفاقی افتاد؟   the type, then WHAT: a category, an income source,
 *                          two accounts, an asset, or a debt
 *   ۲. چقدر؟              the amount (and, for an asset, the quantity)
 *   ۳. از کجا و کی؟       the money account, the date, a note
 *
 * WHAT THE OLD FORM GOT WRONG, AND WHAT REPLACED IT
 *   • Account CODES («WLX-BTC — …», «1010 — …») were shown to users. Accounts
 *     are now shown by name and unit only; codes stay in the ledger.
 *   • The amount came first, before the user had said what the money was for.
 *   • Buying an asset meant a search list AND a separate account select that
 *     listed the same thing twice. The user's own assets are now one tap away,
 *     the market list is behind «دارایی دیگر», and the pick shows its price.
 *   • A transfer could name the same account as source and destination.
 *   • A USDT commission was previewed as Toman.
 *   • «شرح» was mandatory; it is now filled in from what was chosen, and only
 *     overridden when the user types one.
 *   • The disabled button said «complete the form» without saying WHAT was
 *     missing. It now lists the missing items.
 *   • Every number field accepts Persian or Latin digits and shows ۱٬۰۰۰٬۰۰۰.
 *
 * THE SERVER CONTRACT IS UNCHANGED. The same fields reach
 * `createTransactionAction` with the same meanings (primaryAccountId /
 * counterAccountId per type, irtAmount, quantity, fee + feeMode, categoryId,
 * debtId / installmentId); only how they are collected changed. No accounting
 * rule moved into the UI, and nothing is written before «تأیید و ثبت».
 */
import { displayAccountName } from "@/lib/assetDisplay";
import { useActionState, useEffect, useRef, useState } from "react";
import { parseTags } from "@/features/tags/normalize";
import { createTransactionAction, createTransferDestinationAction, deleteCategoryAction, type ActionResult } from "@/app/actions";
import { KNOWN_WALLETS } from "@/features/setup/holdingWallets";
import { currencyLabel, faCount, formatMoney, formatMoneyWithSign, formatQty, formatQtyWithSign, getDualDate, persianAssetName } from "@/lib/format";
import { useLatestRate } from "@/components/ui/SmartPreview";
import AmountInput from "@/components/ui/AmountInput";
import Icon from "@/components/ui/Icon";
import { loadMarketCatalog } from "@/components/assets/marketCatalogClient";
import DebtRepaymentFields, { type DebtOption } from "./DebtRepaymentFields";
import ExpenseFields from "./ExpenseFields";
import TradeFields from "./TradeFields";
import TransferFields from "./TransferFields";
import NewCategorySheet, { NewCategoryTile } from "./NewCategorySheet";
import { AccountTiles, AmountHero, DateChips, DayGrid, FALLBACK_LOOK, FeeToggle, INCOME_GROUP_LOOK, resolveExpenseGroupLook, TagChips, Tile, TX_KINDS, TxCard } from "./txKit";
import { D } from "@/domain/decimal";
import { isLiquidAccount, isTomanBankAccount } from "@/features/accounts/classification";
import { isReceivable } from "@/features/planning/obligations";
import type { MarketRow } from "@/features/pricing/marketSearch";
import { normalizeNumericInput } from "@/lib/numericInput";
import { FormStatus } from "@/components/ui/FormStatus";
import {
  isStablecoin,
  isTomanOnlyInstrument,
  isExchangeListedInstrument,
  priceUnitFor,
  quoteTrade,
  registrySaleError,
  tradePairError,
  type PriceUnit,
} from "@/features/trade/rules";
import { sameWallet, transferDestinationError, venueTradeError } from "@/features/trade/venues";
import { isBareUnhostedStablecoin, isBareUsdg } from "@/lib/stablecoins";
import { networksForHolding } from "@/features/trade/networks";
import { jalaliDayOf } from "@/features/income/recurring";
import { IncomeLogo, resolveIncomeVisual } from "./IncomeLogo";
import { resolveExpenseVisual } from "./ExpenseLogo";
import { TxReviewEntityLogo, TxReviewTypeLogo } from "./TransactionReviewLogos";
import {
  isSubscriptionCategoryCode,
  isSunrateAccount,
  PRESET_SUBSCRIPTION_SERVICES,
  SUBSCRIPTION_PAYMENT_KIND_LABELS,
  type SubscriptionCycle,
  type SubscriptionPaymentKind,
} from "@/features/subscriptions/catalog";
import type { IntermediaryRow } from "@/features/subscriptions/service";

/** A property or vehicle the user owns, sellable from «فروش دارایی». */
export type RegistrySaleOption = {
  kind: "property" | "vehicle";
  id: string;
  /** «ملک ۱» / «خودرو ۲» */
  label: string;
  detail: string;
  valueToman: string | null;
};

export type AccountOption = {
  id: string;
  code: string;
  name: string;
  bankName?: string | null;
  type: string;
  symbol: string | null;
  decimals: number;
  logoUrl?: string | null;
  coingeckoId?: string | null;
  /**
   * Optional classification hints (`asset_classes.code`, its name and
   * `wallets.kind`). When present, the Money/Assets separation defined in
   * `@/features/accounts/classification` decides where the account may be
   * used; when absent the account is treated by its symbol only.
   */
  classCode?: string | null;
  className?: string | null;
  walletKind?: string | null;
  /** `wallets.name` — the place the account is held in (بیت‌پین، ربی والت…). */
  walletName?: string | null;
};

/** Hierarchical expense categories (parent → leaf children). */
export type CategoryChildOption = {
  id: string;
  code: string;
  name: string;
  nature: string; // cash | non_cash
  description: string | null;
};
export type CategoryGroupOption = {
  id: string;
  code: string;
  name: string;
  /** Assignment rule of the group, shown under the picker. */
  description?: string | null;
  children: CategoryChildOption[];
};

/** Income groups by code: an icon and a colour; user-made groups fall back. */
const incomeLook = (code: string) => INCOME_GROUP_LOOK[code] ?? FALLBACK_LOOK;

/** The six types, each with its own colour (see txKit). */
const TYPES = TX_KINDS;

type TxType = (typeof TYPES)[number]["key"];

/** Units a money account holds that are never «an asset you trade». */
const FIAT_SYMBOLS = new Set(["IRT", "IRR", "USD"]);

/** An account by NAME and unit — never by its ledger code. */
function accountLabel(a: AccountOption | undefined | null): string {
  if (!a) return "—";
  const unit = a.symbol ? currencyLabel(a.symbol) : "";
  const name = displayAccountName(a.name);
  const named = unit && (name.includes(unit) || (a.symbol && name.includes(a.symbol)));
  return unit && !named ? `${name} · ${unit}` : name;
}

/**
 * The chosen id when it is still valid for this list; otherwise the only
 * option when there is exactly one (a user with one bank account should never
 * have to pick it); otherwise nothing.
 */
function resolve(id: string, options: AccountOption[], autoSingle = true): string {
  if (id && options.some((o) => o.id === id)) return id;
  return autoSingle && options.length === 1 ? options[0].id : "";
}

/** A unit price or total in the price unit: Toman whole, Tether to 6 places. */
function formatInUnit(value: string | null | undefined, unit: PriceUnit): string {
  if (!value) return "—";
  return unit === "IRT" ? formatMoney(D(value).toFixed(0), "IRT") : `${formatQty(value, 6)} تتر`;
}

type Props = {
  accounts: AccountOption[];
  /** Posted quantity per account id, in the account's own unit. */
  balances?: Record<string, string>;
  registryAssets?: RegistrySaleOption[];
  /** symbol → network families, synced from CoinGecko platform data */
  assetNetworks?: Record<string, string[]>;
  /** Income sources — the income category tree (never ledger accounts). */
  incomeCategories?: CategoryGroupOption[];
  /** Income category codes to offer first, from the user's occupations. */
  incomeSuggestions?: string[];
  /** Opened from a recurring-income reminder: its values, to edit before recording. */
  initialIncome?: { planId: string; categoryId: string; parentId: string; accountId: string; amount: string } | null;
  categories?: CategoryGroupOption[];
  /** Expense categories the user reaches for most, most used first. */
  expenseRecentCategoryIds?: string[];
  /** Payment intermediaries for bank-paid subscriptions. */
  intermediaries?: IntermediaryRow[];
  /** The user's hashtags, most used first. */
  tagSuggestions?: string[];
  /** Recording this pending cheque as cleared (دفتر چک). */
  cheque?: { id: string; direction: "issued" | "received"; counterparty: string; amountToman: string; accountId: string | null } | null;
  /** The account that paid the user's latest expense — pre-selected. */
  lastExpenseAccountId?: string | null;
  debts?: DebtOption[];
  defaultType?: TxType;
  today: string;
  initialRate?: string | null;
  initialRateDate?: string;
  initialRateSource?: string;
  initialIrtAmount?: string;
  initialQuantity?: string;
  initialTitle?: string;
  initialDescription?: string;
  initialEntryDate?: string;
  /** Pre-selected money account (a missed transaction found by «تطبیق با بانک»). */
  initialAccountId?: string;
  /** The user's cars and properties, and the tag each one's costs (and a property's rent) are recorded under. */
  assetTags?: { label: string; tag: string; kind: "vehicle" | "property" }[];
  /**
   * Values to start from — an insurance premium reminder (its occurrence to
   * close, its insurance category or the policy's savings account), a repeated
   * transaction or a saved shortcut. Everything stays editable before recording.
   */
  prefill?: {
    planId?: string | null;
    categoryId: string | null;
    parentId: string | null;
    toAccountId: string | null;
    tags?: string;
  } | null;
  initialDebtId?: string;
  initialInstallmentId?: string;
};

export default function TransactionForm({
  accounts,
  balances = {},
  registryAssets = [],
  assetNetworks = {},
  incomeCategories = [],
  incomeSuggestions = [],
  initialIncome = null,
  categories = [],
  expenseRecentCategoryIds = [],
  intermediaries = [],
  tagSuggestions = [],
  cheque = null,
  lastExpenseAccountId = null,
  debts = [],
  defaultType = "expense",
  today,
  initialRate,
  initialRateDate,
  initialRateSource,
  initialIrtAmount,
  initialQuantity,
  initialTitle,
  initialDescription,
  initialEntryDate,
  initialAccountId,
  prefill = null,
  assetTags = [],
  initialDebtId,
  initialInstallmentId,
}: Props) {
  const [type, setType] = useState<TxType>(defaultType);
  const [irtAmount, setIrtAmount] = useState(() => normalizeNumericInput(initialIrtAmount ?? ""));
  const [quantity, setQuantity] = useState(() => normalizeNumericInput(initialQuantity ?? "", { decimal: true }));
  // Buy / sell: the market price, or a limit price the user types (in Toman or Tether).
  const [priceMode, setPriceMode] = useState<"market" | "limit">("market");
  const [limitPrice, setLimitPrice] = useState("");
  const [limitPriceUnitOverride, setLimitPriceUnitOverride] = useState<PriceUnit | null>(null);
  // Sell: a property or vehicle («property:<id>»), sold for a Toman price.
  const [registryKey, setRegistryKey] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [fee, setFee] = useState("");
  const [entryDate, setEntryDate] = useState(initialEntryDate ?? today);
  const [description, setDescription] = useState(initialDescription ?? initialTitle ?? "");
  // Kept after a save: a trip is usually several expenses in a row.
  const [tagsText, setTagsText] = useState(prefill?.tags ?? "");
  // The cheque link is spent by the first successful save.
  const [chequeOpen, setChequeOpen] = useState(!!cheque);

  // One selection per ROLE, not per ledger column: a bank account chosen to
  // pay an expense is still selected when the user switches to «خرید دارایی».
  const [moneyAccountId, setMoneyAccountId] = useState(initialIncome?.accountId ?? cheque?.accountId ?? initialAccountId ?? "");
  const [assetAccountId, setAssetAccountId] = useState("");
  // «حذف حساب» → «به حساب دیگری بردم» opens a transfer FROM the account being emptied.
  const [fromAccountId, setFromAccountId] = useState(prefill?.toAccountId || defaultType === "transfer" ? (initialAccountId ?? "") : "");
  const [toAccountId, setToAccountId] = useState(prefill?.toAccountId ?? "");
  // Income: a SOURCE from the income category tree (never a ledger account), an
  // amount in the receiving account's own unit, and an optional monthly repeat.
  // Grows when the user adds a source in «منبع جدید».
  const [incomeGroups, setIncomeGroups] = useState<CategoryGroupOption[]>(incomeCategories);
  const [addingIncome, setAddingIncome] = useState(false);
  const [incomeParentId, setIncomeParentId] = useState(initialIncome?.parentId ?? (defaultType === "income" ? (prefill?.parentId ?? "") : ""));
  const [incomeCategoryId, setIncomeCategoryId] = useState(initialIncome?.categoryId ?? (defaultType === "income" ? (prefill?.categoryId ?? "") : ""));
  const [incomeAmount, setIncomeAmount] = useState(
    initialIncome?.amount ?? cheque?.amountToman ?? (defaultType === "income" && prefill ? (initialIrtAmount ?? "") : ""),
  );
  const [recurring, setRecurring] = useState(false);
  const [recurringDay, setRecurringDay] = useState(() => jalaliDayOf(initialEntryDate ?? today));
  const planId = initialIncome?.planId ?? "";

  // Grows when the user adds a category in «دسته جدید».
  const [categoryGroups, setCategoryGroups] = useState<CategoryGroupOption[]>(categories);
  const [categoryParentId, setCategoryParentId] = useState(defaultType === "expense" ? (prefill?.parentId ?? "") : "");
  const [categoryId, setCategoryId] = useState(defaultType === "expense" ? (prefill?.categoryId ?? "") : "");

  // Subscription & payment intermediary metadata (only active for subscription expenses).
  const [subServiceSlug, setSubServiceSlug] = useState("");
  const [subCustomServiceName, setSubCustomServiceName] = useState("");
  const [subPaymentKind, setSubPaymentKind] = useState<SubscriptionPaymentKind>("new");
  const [subIntermediaryId, setSubIntermediaryId] = useState("");
  const [subCustomIntermediaryName, setSubCustomIntermediaryName] = useState("");
  const [subSync, setSubSync] = useState(false);
  const [subCycle, setSubCycle] = useState<SubscriptionCycle>("monthly");

  const [selectedDebt, setSelectedDebt] = useState<DebtOption | null>(null);
  const [selectedInst, setSelectedInst] = useState<DebtOption["installments"][number] | null>(null);

  const [accountOptions, setAccountOptions] = useState(accounts);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<"market" | "instrument" | "gold">("market");
  const [market, setMarket] = useState<Map<string, MarketRow>>(() => new Map());
  const [confirming, setConfirming] = useState(false);

  const { rate, date: rateDate, source: rateSource } = useLatestRate(initialRate ?? null);
  const effectiveRate = initialRate ?? rate;
  const effectiveRateDate = initialRateDate ?? rateDate;
  const effectiveRateSource = initialRateSource ?? rateSource;

  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(createTransactionAction, null);

  // A successful save clears the amounts for the next entry. Done while
  // rendering (React's pattern for reacting to a changed value), not in an
  // effect, so the cleared form never flashes the old numbers.
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    setConfirming(false);
    if (state?.ok) {
      setChequeOpen(false);
      setIrtAmount("");
      setQuantity("");
      setLimitPrice("");
      setLimitPriceUnitOverride(null);
      setRegistryKey("");
      setSalePrice("");
      setIncomeAmount("");
      setRecurring(false);
      setFee("");
      setDescription("");
      setSelectedDebt(null);
      setSelectedInst(null);
      setSubServiceSlug("");
      setSubCustomServiceName("");
      setSubIntermediaryId("");
      setSubCustomIntermediaryName("");
      setSubSync(false);
    }
  }

  const isTrade = type === "buy" || type === "sell";

  /* ── Option lists ─────────────────────────────────────────────────── */
  const assetAccounts = accountOptions.filter(
    (a) =>
      a.type === "asset" &&
      !isBareUsdg(a) &&
      !(isBareUnhostedStablecoin(a) && (!balances[a.id] || D(balances[a.id]).isZero())),
  );
  // Daily money — bank, cash box, stablecoin wallets (audit F-11).
  // Sunrate virtual card is excluded here (app-level rule): it is strictly
  // reserved for digital subscriptions/services and balance transfers into it.
  const moneyOptions = assetAccounts.filter((a) => isLiquidAccount(a) && !isSunrateAccount(a));
  // A debt is paid from a Toman bank account — never a cash box, fund or Tether.
  const debtOptions = assetAccounts.filter((a) => isTomanBankAccount(a));
  // What can be bought or sold: any position that is not plain fiat.
  const tradeOptions = assetAccounts.filter((a) => !FIAT_SYMBOLS.has((a.symbol ?? "").toUpperCase()));
  const incomeParent = incomeGroups.find((g) => g.id === incomeParentId) ?? null;
  const incomeCategory = incomeParent?.children.find((c) => c.id === incomeCategoryId) ?? null;
  const suggestedIncome = incomeSuggestions.flatMap((code) =>
    incomeGroups.flatMap((g) => g.children.filter((c) => c.code === code).map((c) => ({ ...c, parentId: g.id }))),
  );
  const byId = (id: string) => accountOptions.find((a) => a.id === id);
  const balanceOf = (id: string | undefined) => {
    const raw = id ? balances[id] : undefined;
    return raw ? D(raw) : null;
  };
  // Only what is actually held can be sold.
  const chipOptions = type === "sell" ? tradeOptions.filter((a) => balanceOf(a.id)?.gt(0)) : tradeOptions;
  const registryItem =
    type === "sell" ? (registryAssets.find((r) => `${r.kind}:${r.id}` === registryKey) ?? null) : null;
  const isRegistrySale = !!registryItem;

  const fromId = resolve(fromAccountId, assetAccounts, false);
  // A transfer can never land in the account it left.
  const toOptions = assetAccounts.filter((a) => a.id !== fromId);
  // …and only where this money may go: Toman between banks, exchange Toman and
  // brokerage Toman; a coin or a tokenised asset to the same asset at an
  // exchange or a wallet on a network it supports.
  const transferFrom = byId(fromId);
  const transferSymbol = (transferFrom?.symbol ?? "").toUpperCase();
  const transferTargets = transferFrom
    ? toOptions.filter(
        (a) =>
          !transferDestinationError(
            transferFrom,
            a,
            networksForHolding(transferSymbol, transferFrom.classCode, assetNetworks[transferSymbol]),
          ),
      )
    : [];
  // «+ افزودن»: catalogue places that may receive this money and hold no account for it yet.
  const transferNewPlaces = transferFrom
    ? KNOWN_WALLETS.filter(
        (w) =>
          !sameWallet(transferFrom, { walletName: w.name }) &&
          !transferTargets.some((t) => sameWallet(t, { walletName: w.name })) &&
          !transferDestinationError(
            transferFrom,
            { symbol: transferFrom.symbol, walletKind: w.kind, walletName: w.name },
            networksForHolding(transferSymbol, transferFrom.classCode, assetNetworks[transferSymbol]),
          ),
      )
    : [];
  const addTransferDestination = async (placeName: string): Promise<string | null> => {
    const result = await createTransferDestinationAction({ sourceAccountId: fromId, placeName });
    if (!result.ok || !result.account) return result.message;
    const created = result.account;
    setAccountOptions((current) => (current.some((a) => a.id === created.id) ? current : [...current, created]));
    setToAccountId(created.id);
    return null;
  };
  const transferIsToman = transferSymbol === "" || transferSymbol === "IRT" || transferSymbol === "IRR";
  const transferQtyDecimals = Math.min(Math.max(transferFrom?.decimals ?? 8, 0), 8);
  // The unit in Persian: «تتر», or the asset's own name («آمازون ایکس») — never a Latin ticker.
  const transferUnitLabel = !transferFrom
    ? ""
    : currencyLabel(transferSymbol) !== transferSymbol
      ? currencyLabel(transferSymbol)
      : transferFrom.name.split(" - ")[0];
  const toId = resolve(toAccountId, transferTargets, false);
  const assetId = isRegistrySale ? "" : resolve(assetAccountId, type === "sell" ? chipOptions : tradeOptions, false);
  const assetAccount = byId(assetId);
  const assetInstrument = {
    symbol: assetAccount?.symbol,
    classCode: assetAccount?.classCode,
    className: assetAccount?.className,
  };
  const needsHistoricalPurchase=type === "buy" && entryDate < today && !!assetAccount && !isExchangeListedInstrument(assetInstrument);
  const [datedRate,setDatedRate]=useState<{date:string;rate:string}|null>(null);
  useEffect(()=>{let alive=true;if(needsHistoricalPurchase) void getUsdRateForDateAction(entryDate).then(r=>{if(alive)setDatedRate(r.ok?{date:entryDate,rate:r.rate}:null);}).catch(()=>{if(alive)setDatedRate(null);});return()=>{alive=false;};},[needsHistoricalPurchase,entryDate]);
  // The money a trade may settle in — the same rule the server enforces:
  // Toman at an Iranian exchange or a stablecoin for crypto and tokenised
  // assets, Toman at a brokerage for Iranian-market assets, and a Toman bank
  // account for properties and vehicles. Accounts that do not qualify are not listed.
  const assetPlace = { walletName: assetAccount?.walletName, walletKind: assetAccount?.walletKind };
  // WHERE it trades: money pays only where it is held, in what that place
  // trades (see features/trade/venues) — a buy is held at the paying place.
  const venueAllows = (a: AccountOption) => {
    if (!isTrade || isTomanOnlyInstrument(assetInstrument)) return true;
    const side = type === "sell" ? "sell" : "buy";
    const target = side === "sell" ? assetPlace : { walletName: a.walletName, walletKind: a.walletKind };
    return !venueTradeError(
      side,
      { ...assetInstrument, place: assetPlace, networks: assetNetworks[(assetAccount?.symbol ?? "").toUpperCase()] },
      { symbol: a.symbol, walletKind: a.walletKind, walletName: a.walletName, name: a.name },
      target,
    );
  };
  const settleOptions = isRegistrySale
    ? moneyOptions.filter((a) => !registrySaleError(a))
    : isTrade && assetAccount
      ? moneyOptions.filter(
          (a) =>
            !tradePairError(type, assetInstrument, a) &&
            // A stablecoin counts only where it is held («یو اس دی جی - ربی والت»), never bare.
            (!isStablecoin(a.symbol) || !!a.walletName?.trim()) &&
            venueAllows(a),
        )
      : moneyOptions;
  const settleHint = isRegistrySale
    ? "حساب بانکی تومانی ثبت نشده است."
    : (assetAccount?.symbol ?? "").toUpperCase() === "GOLD18" || (assetAccount?.symbol ?? "").toUpperCase() === "GOLD24"
      ? "حساب بانکی تومانی ثبت نشده است."
      : isTomanOnlyInstrument(assetInstrument)
        ? "موجودی تومانی در کارگزاری ندارید؛ مثلاً «تومان - کارگزاری مفید» را در حساب‌ها اضافه کنید."
        : "موجودی تومان در صرافی داخلی یا تتر در همان صرافی یا کیف پول ندارید؛ مثلاً «تومان - نوبیتکس» یا «تتر - بیت‌پین».";
  /* ── Expense category ─────────────────────────────────────────────── */
  const selectedParent = categoryGroups.find((g) => g.id === categoryParentId) ?? null;
  const selectedCategory = selectedParent?.children.find((c) => c.id === categoryId) ?? null;
  const isNonCash = type === "expense" && selectedCategory?.nature === "non_cash";
  const isSubscriptionExpense =
    type === "expense" && !!selectedCategory && isSubscriptionCategoryCode(selectedCategory.code, selectedParent?.code);

  // Everyday spending leaves a Toman bank account or the cash box — never a
  // stablecoin wallet, a fund or an exchange. Sunrate virtual card is added
  // ONLY when a digital subscription/service category is selected (app-level rule).
  const sunrateAccounts = isSubscriptionExpense ? assetAccounts.filter((a) => isSunrateAccount(a)) : [];
  const expenseOptions = [
    ...moneyOptions
      .filter((a) => {
        const unit = (a.symbol ?? "").toUpperCase();
        const kind = (a.walletKind ?? "").toLowerCase();
        return (unit === "IRT" || unit === "IRR") && (!kind || kind === "bank" || kind === "cash");
      })
      .sort((a, b) => Number(a.walletKind === "cash") - Number(b.walletKind === "cash")),
    ...sunrateAccounts,
  ];
  // The expense account is chosen for the user: their pick, else the one that
  // paid the last expense, else the first bank account.
  const moneyId =
    type === "expense"
      ? resolve(moneyAccountId, expenseOptions, false) ||
        resolve(lastExpenseAccountId ?? "", expenseOptions, false) ||
        (expenseOptions[0]?.id ?? "")
      : resolve(moneyAccountId, isTrade ? settleOptions : type === "debt_repayment" ? debtOptions : moneyOptions);

  const moneyAccount = byId(moneyId);
  const fromAccount = byId(fromId);
  const toAccount = byId(toId);
  const isSunrateExpenseUsd =
    type === "expense" && isSunrateAccount(moneyAccount) && (moneyAccount?.symbol ?? "").toUpperCase() === "USD";

  /**
   * Counter for a repayment of a PLANNING-ONLY debt (no ledger liability
   * account): 5960 «پرداخت اقساط», never 5900 «هزینه متفرقه» (audit F-3). A
   * debt WITH a liability account needs no counter — the server reduces it.
   */
  const installmentBucket =
    accountOptions.find((a) => a.type === "expense" && a.code === "5960") ??
    accountOptions.find((a) => a.type === "expense");

  // Which real assets a one-tap tag is offered for: a car under «خودرو و
  // حمل‌ونقل», a property under housing costs or as the source of rent.
  const chipKind: "vehicle" | "property" | null =
    type === "expense" && selectedParent?.code === "TRN"
      ? "vehicle"
      : (type === "expense" && selectedParent?.code === "HSG") || (type === "income" && incomeParent?.code === "INC-INV")
        ? "property"
        : null;
  const chipAssets = chipKind ? assetTags.filter((a) => a.kind === chipKind) : [];

  /* ── What the server receives, per type ───────────────────────────── */
  let primaryAccountId = "";
  let counterAccountId = "";
  switch (type) {
    case "expense":
      primaryAccountId = isNonCash ? "" : moneyId;
      break;
    case "income":
      // The income account is resolved on the server from the chosen source.
      primaryAccountId = moneyId;
      break;
    case "transfer":
      primaryAccountId = fromId;
      counterAccountId = toId;
      break;
    case "buy":
    case "sell":
      primaryAccountId = assetId;
      counterAccountId = moneyId;
      break;
    case "debt_repayment":
      primaryAccountId = moneyId;
      counterAccountId = selectedDebt?.accountId ? "" : installmentBucket?.id ?? "";
      break;
  }

  /* ── Market price for the chosen asset ────────────────────────────── */
  useEffect(() => {
    // Trades need prices; an income into a Tether wallet, or a coin moved, needs the market rate.
    if (!(isTrade || type === "income" || type === "transfer") || market.size > 0) return;
    let alive = true;
    loadMarketCatalog().then((result) => {
      if (alive && result.ok) setMarket(new Map(result.rows.map((row) => [row.symbol, row])));
    });
    return () => {
      alive = false;
    };
  }, [isTrade, type, market.size]);

  const marketRow = assetAccount?.symbol ? market.get(assetAccount.symbol.toUpperCase()) : undefined;
  const rawAssetName = marketRow?.displayName ?? assetAccount?.name ?? "";
  const assetName = rawAssetName ? persianAssetName(assetAccount?.symbol, rawAssetName) : "";
  const assetSymbol = (assetAccount?.symbol ?? "").toUpperCase();
  const amountValue = irtAmount ? D(irtAmount) : null;
  const quantityValue = quantity ? D(quantity) : null;
  const hasQuantity = !!quantityValue && quantityValue.gt(0);
  const qtyDecimals = Math.min(Math.max(assetAccount?.decimals ?? 8, 0), 8);
  const heldQty = balanceOf(assetId);

  /* ── Trade price: Toman-only for funds/stocks/domestic gold; otherwise settlement unit ── */
  const priceUnit = isTomanOnlyInstrument(assetInstrument) ? "IRT" : priceUnitFor(moneyAccount?.symbol);
  const canChooseLimitUnit = isTrade && !isRegistrySale && !!assetAccount && !isTomanOnlyInstrument(assetInstrument);
  const limitPriceUnit: PriceUnit = canChooseLimitUnit ? (limitPriceUnitOverride ?? priceUnit) : priceUnit;
  const usdtToman = needsHistoricalPurchase ? (datedRate?.date === entryDate ? datedRate.rate : null) : market.get("USDT")?.priceTmn ?? effectiveRate ?? null;
  // A coin is moved by its quantity; its Toman value comes from the market price.
  const transferUnitToman = transferIsToman
    ? null
    : (market.get(transferSymbol)?.priceTmn ?? (isStablecoin(transferSymbol) ? usdtToman : null));
  const transferQuantityToman =
    type === "transfer" && !transferIsToman && hasQuantity && transferUnitToman ? D(quantity).mul(transferUnitToman).toFixed(0) : "";
  const marketPriceFor = (unit: PriceUnit): string | null => {
    if (!assetAccount) return null;
    if (unit === "USDT") return isStablecoin(assetSymbol) ? "1" : (marketRow?.priceUsdt ?? null);
    return marketRow?.priceTmn ?? (isStablecoin(assetSymbol) && usdtToman ? usdtToman : null);
  };
  const marketUnitPrice = marketPriceFor(priceUnit);
  const limitMarketHint = marketPriceFor(limitPriceUnit);
  const usingMarket = !needsHistoricalPurchase && priceMode === "market" && !!marketUnitPrice;
  const inputPriceUnit: PriceUnit = usingMarket ? priceUnit : limitPriceUnit;
  const unitPrice = usingMarket ? (marketUnitPrice ?? "") : limitPrice;
  const rawQuote = isTrade && hasQuantity && unitPrice ? quoteTrade({ quantity, unitPrice, priceUnit: inputPriceUnit, usdtToman }) : null;
  // `quote.total` MUST stay in the settlement account's unit (`priceUnit`),
  // even when the user typed the custom price in the other unit (e.g. Toman for a USDT/USDC sale).
  const settleTotal = rawQuote
    ? priceUnit === "IRT"
      ? rawQuote.totalToman
      : rawQuote.totalUsdt
    : null;
  const quote = rawQuote && settleTotal ? { ...rawQuote, total: settleTotal } : null;
  const settleUnitPrice = quote
    ? priceUnit === "IRT"
      ? quote.unitToman
      : (quote.unitUsdt ?? "")
    : "";
  const limitEquivalent = (() => {
    if (usingMarket || !limitPrice || !usdtToman) return null;
    try {
      const val = D(limitPrice);
      const rateVal = D(usdtToman);
      if (val.lte(0) || rateVal.lte(0)) return null;
      return limitPriceUnit === "IRT"
        ? formatInUnit(val.div(rateVal).toString(), "USDT")
        : formatInUnit(val.mul(rateVal).toString(), "IRT");
    } catch {
      return null;
    }
  })();
  const overHeld = type === "sell" && hasQuantity && !!heldQty && quantityValue!.gt(heldQty);
  // A trade's Toman amount is DERIVED from quantity × price; it is never typed.
  const salePriceValue = salePrice ? D(salePrice) : null;
  // Income is typed in the receiving account's unit; its Toman value is derived for the preview.
  const incomeSymbol = (type === "income" ? (moneyAccount?.symbol ?? "IRT") : "IRT").toUpperCase();
  const incomeIsToman = incomeSymbol === "IRT" || incomeSymbol === "IRR";
  const incomeValue = incomeAmount ? D(incomeAmount) : null;
  const incomeToman =
    !incomeValue || incomeValue.lte(0)
      ? ""
      : incomeIsToman
        ? (incomeSymbol === "IRR" ? incomeValue.div(10) : incomeValue).toFixed(0)
        : incomeSymbol === "USDT" && usdtToman
          ? incomeValue.mul(usdtToman).toFixed(0)
          : effectiveRate
            ? incomeValue.mul(effectiveRate).toFixed(0)
            : "";
  const expenseUsdToman =
    isSunrateExpenseUsd && amountValue && amountValue.gt(0) && effectiveRate
      ? amountValue.mul(effectiveRate).toFixed(0)
      : "";
  const postedIrt = isRegistrySale
    ? salePrice
    : isTrade
      ? quote
        ? D(quote.totalToman).toFixed(0)
        : ""
      : type === "income"
        ? incomeToman
        : type === "transfer" && transferQuantityToman
          ? transferQuantityToman
          : isSunrateExpenseUsd
            ? expenseUsdToman
            : irtAmount;
  const hasAmount = isRegistrySale
    ? !!salePriceValue && salePriceValue.gt(0)
    : isTrade
      ? !!quote
      : type === "income"
        ? !!incomeToman
        : type === "transfer" && transferQuantityToman
          ? true
          : isSunrateExpenseUsd
            ? !!expenseUsdToman
            : !!amountValue && amountValue.gt(0);
  const qtyUnitLabel = currencyLabel(assetSymbol) !== assetSymbol ? currencyLabel(assetSymbol) : assetName;
  const signedQtyLabel = (sign: "+" | "−") =>
    hasQuantity ? formatQtyWithSign(sign, quantity, qtyUnitLabel, qtyDecimals) : "—";

  /* ── Fee: in the unit of the account that pays it ─────────────────── */
  const feePayAccount = type === "transfer" ? fromAccount : moneyAccount;
  const feeSymbol = (feePayAccount?.symbol ?? "IRT").toUpperCase();
  const feeInToman = !feePayAccount || feeSymbol === "IRT" || feeSymbol === "IRR";
  const feeValue = fee && D(fee).gt(0) ? D(fee) : null;

  /* ── What actually moves in the settlement account ────────────────── */
  // The trade fee is typed in the settlement account's unit (Toman, or Tether for
  // a stablecoin wallet) — the same unit as `quote.total` — and the ledger books
  // it exactly this way: a sale deposits proceeds − fee, a buy withdraws value + fee.
  const settleNet = quote
    ? feeValue
      ? type === "sell"
        ? D(quote.total).sub(feeValue)
        : D(quote.total).add(feeValue)
      : D(quote.total)
    : null;
  const settleTotalLabel = settleNet
    ? priceUnit === "IRT"
      ? formatMoney(settleNet.toFixed(0), "IRT")
      : `${formatQty(settleNet.toString(), 6)} ${currencyLabel(moneyAccount?.symbol)}`
    : "—";
  const signedSettleLabel = (sign: "+" | "−") =>
    settleNet
      ? priceUnit === "IRT"
        ? formatMoneyWithSign(sign, settleNet.toFixed(0), "IRT")
        : formatQtyWithSign(sign, settleNet.toString(), currencyLabel(moneyAccount?.symbol), 6)
      : "—";
  const registryNet = isRegistrySale && salePrice && D(salePrice).gt(0)
    ? feeValue
      ? D(salePrice).sub(feeValue)
      : D(salePrice)
    : null;
  const feeExceedsProceeds =
    (type === "sell" && !!settleNet && settleNet.lte(0)) || (!!registryNet && registryNet.lte(0));
  const transferTypedDec =
    type === "transfer"
      ? transferIsToman
        ? amountValue
        : quantityValue
      : null;
  const transferFeeExceedsAmount =
    type === "transfer" && !!feeValue && !!transferTypedDec && transferTypedDec.gt(0) && feeValue.gte(transferTypedDec);

  const transferTargetHint = transferIsToman
    ? "حساب بانکی، تومانِ صرافی داخلی یا تومانِ کارگزاری دیگری ندارید."
    : `«${transferUnitLabel}» در صرافی یا کیف پول دیگری ندارید.`;

  const previewRate=needsHistoricalPurchase ? (datedRate?.date === entryDate ? datedRate.rate : null) : effectiveRate;
  const previewUsd = hasAmount && previewRate ? D(postedIrt).div(previewRate).toFixed(2) : "";

  /* ── Description, filled in from what was chosen ──────────────────── */
  const autoDescription = (() => {
    switch (type) {
      case "expense":
        return selectedCategory ? `هزینه — ${selectedCategory.name}` : "هزینه";
      case "income":
        return incomeCategory ? `درآمد — ${incomeCategory.name}` : "درآمد";
      case "transfer":
        return fromAccount && toAccount ? `انتقال از ${fromAccount.name} به ${toAccount.name}` : "انتقال بین حساب‌ها";
      case "buy":
        return assetName ? `خرید ${hasQuantity ? `${formatQty(quantity, qtyDecimals)} ` : ""}${assetName}` : "خرید دارایی";
      case "sell":
        if (registryItem) return `فروش ${registryItem.label} — ${registryItem.detail}`;
        return assetName ? `فروش ${hasQuantity ? `${formatQty(quantity, qtyDecimals)} ` : ""}${assetName}` : "فروش دارایی";
      case "debt_repayment":
        if (selectedDebt && selectedInst) return `پرداخت قسط ${faCount(selectedInst.seq)} — ${selectedDebt.title}`;
        return selectedDebt ? `بازپرداخت بدهی — ${selectedDebt.title}` : "بازپرداخت بدهی";
    }
  })();
  const finalDescription = description.trim() || autoDescription;

  /* ── What is still missing — said by name ─────────────────────────── */
  const missing: string[] = [];
  if (type === "debt_repayment" && !selectedDebt) missing.push("بدهی یا قسط");
  if (isTrade && !assetId && !isRegistrySale) missing.push("دارایی");
  if (type === "expense" && !categoryId) missing.push("دسته هزینه");
  if (type === "income" && !incomeCategoryId) missing.push("منبع درآمد");
  if (type === "transfer" && !fromId) missing.push("حساب مبدأ");
  if (type === "transfer" && !toId) missing.push("حساب مقصد");
  if (type === "transfer" && fromId && !transferIsToman && !hasQuantity) missing.push("مقدار");
  if (type !== "transfer" && !isNonCash && !moneyId) {
    missing.push(isRegistrySale ? "حساب بانکی واریز" : type === "income" || type === "sell" ? "حساب واریز" : "حساب پرداخت");
  }
  if (isRegistrySale) {
    if (!hasAmount) missing.push("مبلغ فروش");
  } else if (isTrade) {
    if (!hasQuantity) missing.push("مقدار");
    else if (!unitPrice) missing.push("قیمت هر واحد");
    else if (!quote) missing.push("نرخ تتر");
    if (overHeld) missing.push("مقدار کمتر یا برابر موجودی");
  } else if (!hasAmount) missing.push("مبلغ");
  if (feeExceedsProceeds) missing.push("کارمزد کمتر از مبلغ فروش");
  if (transferFeeExceedsAmount) missing.push("کارمزد کمتر از مبلغ انتقال");
  if (!entryDate) missing.push("تاریخ");
  const ready = missing.length === 0 && (!needsHistoricalPurchase || (datedRate?.date === entryDate && !!datedRate.rate));

  /* ── Handlers ─────────────────────────────────────────────────────── */
  const pickType = (key: TxType) => {
    setType(key);
    setConfirming(false);
    setPickerOpen(false);
  };

  const handleSelectDebt = (d: DebtOption) => {
    setSelectedDebt(d);
    setSelectedInst(null);
    const pendingInst = d.installments.find((i) => i.status === "pending");
    // The contractual Toman amount is authoritative — never re-derived from a
    // stored USD value, so an FX change cannot alter the Toman amount.
    const amtToman = pendingInst ? pendingInst.amountToman : d.outstandingToman;
    const amtUsd = pendingInst ? pendingInst.amountBase : d.outstandingBase;
    setIrtAmount(
      amtToman ? D(amtToman).toFixed(0) : effectiveRate ? D(amtUsd).mul(effectiveRate).toFixed(0) : normalizeNumericInput(amtUsd),
    );
    setEntryDate(today);
    setType("debt_repayment");
  };

  const handleSelectInstallment = (d: DebtOption, inst: DebtOption["installments"][number]) => {
    setSelectedDebt(d);
    setSelectedInst(inst);
    setIrtAmount(
      inst.amountToman
        ? D(inst.amountToman).toFixed(0)
        : effectiveRate
          ? D(inst.amountBase).mul(effectiveRate).toFixed(0)
          : normalizeNumericInput(inst.amountBase),
    );
    setEntryDate(inst.dueDate);
    setType("debt_repayment");
  };

  // Auto-populate from ?debtId / ?installmentId — deferred so no setState runs
  // during render (mobile hydration fix).
  const autoPopulatedRef = useRef(false);
  useEffect(() => {
    if (autoPopulatedRef.current || !debts.length) return;
    if (initialInstallmentId) {
      for (const d of debts) {
        const inst = d.installments.find((i) => i.id === initialInstallmentId);
        if (inst) {
          autoPopulatedRef.current = true;
          window.setTimeout(() => handleSelectInstallment(d, inst), 0);
          return;
        }
      }
    }
    if (initialDebtId) {
      const d = debts.find((x) => x.id === initialDebtId);
      if (d) {
        autoPopulatedRef.current = true;
        window.setTimeout(() => handleSelectDebt(d), 0);
      }
    }
    if (initialDebtId || initialInstallmentId) autoPopulatedRef.current = true;
    // The handlers are stable for this one-time auto-population path.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debts, initialDebtId, initialInstallmentId]);

  const noMoneyAccounts = (
    <p className="txr-empty">
      هنوز حساب نقد یا بانکی ندارید.{" "}
      <a href="/accounts" className="txr-link">
        افزودن حساب
      </a>
    </p>
  );

  /* ── Summary rows shown before the final confirm ──────────────────── */
  const summary: Array<[string, React.ReactNode]> = [["نوع", TYPES.find((t) => t.key === type)?.label]];
  if (!isTrade) {
    summary.push([
      "مبلغ",
      <>
        <b className="num">
          {!hasAmount
            ? "—"
            : type === "income" && !incomeIsToman
              ? `${formatQty(incomeAmount, 6)} ${currencyLabel(incomeSymbol)}`
              : formatMoney(postedIrt, "IRT")}
        </b>
        {previewUsd ? <span className="muted num"> ≈ {formatMoney(previewUsd, "USD")}</span> : null}
      </>,
    ]);
  }
  if (type === "expense") {
    summary.push(["دسته", selectedParent && selectedCategory ? `${selectedParent.name} › ${selectedCategory.name}` : "—"]);
    if (isSubscriptionExpense && (subServiceSlug || subCustomServiceName.trim())) {
      const svcPreset = PRESET_SUBSCRIPTION_SERVICES.find((s) => s.slug === subServiceSlug);
      const svcLabel = subServiceSlug === "custom" ? subCustomServiceName.trim() : (svcPreset?.nameFa ?? "");
      if (svcLabel) summary.push(["سرویس اشتراکی", svcLabel]);
      summary.push(["نوع اشتراک", SUBSCRIPTION_PAYMENT_KIND_LABELS[subPaymentKind]]);
      if (!isSunrateExpenseUsd) {
        const pickedIntermediary = intermediaries.find((i) => i.id === subIntermediaryId);
        const interLabel = subIntermediaryId === "custom" ? subCustomIntermediaryName.trim() : (pickedIntermediary?.nameFa ?? "");
        if (interLabel) summary.push(["واسطه پرداخت", interLabel]);
      }
    }
  }
  if (type === "income") {
    summary.push(["منبع درآمد", incomeParent && incomeCategory ? `${incomeParent.name} › ${incomeCategory.name}` : "—"]);
    if (planId) summary.push(["یادآوری ماهانه", "این ماه ثبت می‌شود و ماه بعد دوباره یادآوری می‌شود"]);
    else if (recurring) summary.push(["تکرار", `هر ماه، روز ${faCount(recurringDay)}`]);
  }
  if (registryItem) {
    summary.push(
      ["دارایی", `${registryItem.label} — ${registryItem.detail}`],
      ["کم می‌شود از دارایی‌ها", <b key="ro" className="num" style={{ color: "var(--negative)" }}>{"\u2066−\u2069 "}{registryItem.label}</b>],
      [
        `واریز می‌شود به ${accountLabel(moneyAccount)}`,
        <b key="ri" className="num" style={{ color: "var(--positive)" }}>
          {registryNet ? formatMoneyWithSign("+", registryNet.toFixed(0), "IRT") : "—"}
        </b>,
      ],
    );
  } else if (isTrade) {
    summary.push([
      "دارایی",
      <span key="a">
        {assetName || "—"}
      </span>,
    ]);
    const outRow: [string, React.ReactNode] =
      type === "buy"
        ? [`کم می‌شود از ${accountLabel(moneyAccount)}`, <b key="o" className="num" style={{ color: "var(--negative)" }}>{signedSettleLabel("−")}</b>]
        : [`کم می‌شود از ${assetName || "دارایی"}`, <b key="o" className="num" style={{ color: "var(--negative)" }}>{signedQtyLabel("−")}</b>];
    const inRow: [string, React.ReactNode] =
      type === "buy"
        ? [`اضافه می‌شود به ${assetName || "دارایی"}`, <b key="i" className="num" style={{ color: "var(--positive)" }}>{signedQtyLabel("+")}</b>]
        : [`واریز می‌شود به ${accountLabel(moneyAccount)}`, <b key="i" className="num" style={{ color: "var(--positive)" }}>{signedSettleLabel("+")}</b>];
    summary.push(outRow, inRow);
    if (quote) {
      summary.push(
        [
          "قیمت هر واحد",
          <span key="u" className="num">
            {formatInUnit(quote.unitToman, "IRT")}
            {quote.unitUsdt ? ` · ${formatInUnit(quote.unitUsdt, "USDT")}` : ""}
          </span>,
        ],
        [
          "ارزش کل",
          <span key="t" className="num">
            {formatInUnit(quote.totalToman, "IRT")}
            {quote.totalUsdt ? ` · ${formatInUnit(quote.totalUsdt, "USDT")}` : ""}
          </span>,
        ],
        ["نوع قیمت", usingMarket ? "قیمت بازار" : "قیمت لیمیت (دلخواه)"],
      );
    }
  }
  const fmtSignedTransfer = (sign: "+" | "−", v: ReturnType<typeof D>) =>
    transferIsToman
      ? formatMoneyWithSign(sign, v.toFixed(0), "IRT")
      : formatQtyWithSign(sign, v.toString(), transferUnitLabel, transferQtyDecimals);
  const transferOutVal =
    type === "transfer" && transferTypedDec && transferTypedDec.gt(0)
      ? transferTypedDec
      : null;
  const transferInVal =
    type === "transfer" && transferTypedDec && transferTypedDec.gt(0)
      ? feeValue
        ? transferTypedDec.sub(feeValue)
        : transferTypedDec
      : null;
  if (type === "transfer") {
    summary.push(["از", accountLabel(fromAccount)], ["به", accountLabel(toAccount)]);
    if (!transferIsToman && hasQuantity) {
      summary.push(["مقدار", <span key="tq" className="num">{`${formatQty(quantity, transferQtyDecimals)} ${transferUnitLabel}`}</span>]);
    }
    if (feeValue && transferOutVal && transferInVal && transferInVal.gt(0)) {
      summary.push(
        [`خروج از ${accountLabel(fromAccount)}`, <b key="to" className="num" style={{ color: "var(--negative)" }}>{fmtSignedTransfer("−", transferOutVal)}</b>],
        [`واریز به ${accountLabel(toAccount)}`, <b key="ti" className="num" style={{ color: "var(--positive)" }}>{fmtSignedTransfer("+", transferInVal)}</b>],
      );
    }
  } else if (!isNonCash && !isTrade) {
    summary.push([type === "income" ? "واریز به" : "پرداخت از", accountLabel(moneyAccount)]);
  }
  if (type === "debt_repayment" && selectedDebt) {
    summary.push(["بدهی", selectedInst ? `${selectedDebt.title} — قسط ${faCount(selectedInst.seq)}` : selectedDebt.title]);
  }
  if (type !== "expense" && fee && D(fee).gt(0)) {
    summary.push(["کارمزد", <span key="f" className="num">{formatMoney(fee, feeInToman ? "IRT" : feeSymbol)}</span>]);
  }
  summary.push(["تاریخ", entryDate ? getDualDate(entryDate).jalali : "—"], ["شرح", finalDescription]);
  const parsedTags = parseTags(tagsText);
  if (parsedTags.length) summary.push(["برچسب", parsedTags.map((t) => `#${t}`).join(" ")]);

  /* ── The headline of the review card: what moves, in its own unit ── */
  const kind = TYPES.find((t) => t.key === type)!;
  const headline = !hasAmount
    ? "—"
    : isTrade && !isRegistrySale
      ? settleTotalLabel
      : type === "income" && !incomeIsToman
        ? `${formatQty(incomeAmount, 6)} ${currencyLabel(incomeSymbol)}`
        : isRegistrySale && registryNet
          ? formatMoney(registryNet.toFixed(0), "IRT")
          : formatMoney(postedIrt, "IRT");
  // Money in reads green, money out red, a transfer neutral — a colour, not a sign that RTL detaches.
  const headlineTone = type === "income" || type === "sell" ? "in" : type === "transfer" ? undefined : "out";

  return (
    <form action={formAction} className="txr" data-kind={type} style={{ touchAction: "manipulation" }}>
      {/* ── What reaches the server — one place, every field. ── */}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="irtAmount" value={postedIrt} />
      <input type="hidden" name="settleQuantity" value={isRegistrySale ? salePrice : isTrade && quote ? quote.total : ""} />
      <input type="hidden" name="unitPrice" value={isTrade && !isRegistrySale ? (usingMarket ? unitPrice : settleUnitPrice) : ""} />
      {isTrade && !isRegistrySale && <input type="hidden" name="priceMode" value={usingMarket ? "market" : "limit"} />}
      <input type="hidden" name="registryKind" value={registryItem?.kind ?? ""} />
      <input type="hidden" name="registryId" value={registryItem?.id ?? ""} />
      <input type="hidden" name="placeName" value="" />
      <input type="hidden" name="amount" value={previewUsd} />
      <input type="hidden" name="categoryId" value={type === "expense" ? categoryId : type === "income" ? incomeCategoryId : ""} />
      <input type="hidden" name="nativeAmount" value={type === "income" ? incomeAmount : ""} />
      <input type="hidden" name="recurring" value={type === "income" && recurring && !planId ? "monthly" : ""} />
      <input type="hidden" name="recurringDay" value={type === "income" && recurring ? String(recurringDay) : ""} />
      <input type="hidden" name="planId" value={type === "income" ? planId : (type === "expense" || type === "transfer") && prefill?.planId ? prefill.planId : ""} />
      <input type="hidden" name="primaryAccountId" value={primaryAccountId} />
      <input type="hidden" name="counterAccountId" value={counterAccountId} />
      <input type="hidden" name="quantity" value={(isTrade && !isRegistrySale) || (type === "transfer" && !transferIsToman) ? quantity : ""} />
      <input type="hidden" name="fee" value={type === "expense" ? "" : fee} />
      <input type="hidden" name="feeMode" value={feeInToman ? "irt" : "native"} />
      <input type="hidden" name="feeDeducted" value={type === "transfer" ? "1" : "0"} />
      <input type="hidden" name="description" value={finalDescription} />
      <input type="hidden" name="tags" value={tagsText} />
      <input type="hidden" name="chequeId" value={cheque && chequeOpen ? cheque.id : ""} />
      <input type="hidden" name="expenseUnit" value={isSunrateExpenseUsd ? "USD" : "IRT"} />
      <input type="hidden" name="expenseNativeAmount" value={isSunrateExpenseUsd ? irtAmount : ""} />
      <input type="hidden" name="subServiceSlug" value={isSubscriptionExpense && subServiceSlug !== "custom" ? subServiceSlug : ""} />
      <input type="hidden" name="subCustomServiceName" value={isSubscriptionExpense && subServiceSlug === "custom" ? subCustomServiceName : ""} />
      <input type="hidden" name="subPaymentKind" value={isSubscriptionExpense ? subPaymentKind : ""} />
      <input type="hidden" name="subIntermediaryId" value={isSubscriptionExpense && !isSunrateExpenseUsd && subIntermediaryId !== "custom" ? subIntermediaryId : ""} />
      <input type="hidden" name="subCustomIntermediaryName" value={isSubscriptionExpense && !isSunrateExpenseUsd && subIntermediaryId === "custom" ? subCustomIntermediaryName : ""} />
      <input type="hidden" name="subSync" value={isSubscriptionExpense && subSync ? "1" : "0"} />
      <input type="hidden" name="subCycle" value={isSubscriptionExpense ? subCycle : ""} />

      {cheque && chequeOpen && (
        <div className="card flex items-start gap-2 p-3 text-[length:var(--fs-sm)]" style={{ borderColor: "var(--action)" }} role="note">
          <Icon name="note" size={16} />
          <span>
            ثبت پاس شدن چک {cheque.direction === "issued" ? "صادره در وجه" : "دریافتی از"} «{cheque.counterparty}» به مبلغ{" "}
            <b className="num">{formatMoney(cheque.amountToman, "IRT")}</b>. با ثبت این تراکنش، چک در دفتر چک «پاس شد» می‌شود.
          </span>
        </div>
      )}
      <input type="hidden" name="fxRate" value={effectiveRate ?? ""} />
      <input type="hidden" name="fxRateDate" value={effectiveRateDate ?? ""} />
      <input type="hidden" name="debtId" value={type === "debt_repayment" ? selectedDebt?.id ?? "" : ""} />
      <input type="hidden" name="installmentId" value={type === "debt_repayment" ? selectedInst?.id ?? "" : ""} />

      {/* ── Type: six coloured tiles; the chosen colour runs through the form ── */}
      <div className="txr-types" role="radiogroup" aria-label="نوع تراکنش">
        {TYPES.map((t) => {
          const on = type === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pickType(t.key)}
              className="txr-type"
              data-kind={t.key}
              data-on={on || undefined}
            >
              <span className="txr-type-icon" aria-hidden="true">
                <Icon name={t.icon} size={18} />
              </span>
              <span className="txr-type-label">{t.label}</span>
              <span className="txr-type-hint">{t.hint}</span>
            </button>
          );
        })}
      </div>

      {type === "expense" ? (
        <ExpenseFields
          groups={categoryGroups}
          parentId={categoryParentId}
          categoryId={categoryId}
          onPick={(parentId, leafId) => {
            setCategoryParentId(parentId);
            setCategoryId(leafId);
          }}
          onCreate={(parentId, leaf) =>
            setCategoryGroups((current) => current.map((g) => (g.id === parentId ? { ...g, children: [...g.children, leaf] } : g)))
          }
          onDeleteCategory={async (parentId, leafId) => {
            const res = await deleteCategoryAction(leafId);
            if (!res.ok) return res.message || "حذف زیرمجموعه انجام نشد";
            setCategoryGroups((current) =>
              current.map((g) =>
                g.id === parentId ? { ...g, children: g.children.filter((c) => c.id !== leafId) } : g,
              ),
            );
            if (categoryId === leafId) setCategoryId("");
            return null;
          }}
          onCreateGroup={(group) =>
            setCategoryGroups((current) =>
              current.some((g) => g.id === group.id) ? current : [...current, group],
            )
          }
          recentCategoryIds={expenseRecentCategoryIds}
          amount={irtAmount}
          setAmount={setIrtAmount}
          previewUsd={isSunrateExpenseUsd ? irtAmount : previewUsd}
          amountUnit={isSunrateExpenseUsd ? "USD" : "IRT"}
          previewToman={isSunrateExpenseUsd ? expenseUsdToman : ""}
          accounts={expenseOptions}
          balances={balances}
          accountId={moneyId}
          setAccountId={setMoneyAccountId}
          entryDate={entryDate}
          setEntryDate={setEntryDate}
          today={today}
          description={description}
          setDescription={setDescription}
          autoDescription={autoDescription}
          intermediaries={intermediaries}
          subServiceSlug={subServiceSlug}
          setSubServiceSlug={setSubServiceSlug}
          subCustomServiceName={subCustomServiceName}
          setSubCustomServiceName={setSubCustomServiceName}
          subPaymentKind={subPaymentKind}
          setSubPaymentKind={setSubPaymentKind}
          subIntermediaryId={subIntermediaryId}
          setSubIntermediaryId={setSubIntermediaryId}
          subCustomIntermediaryName={subCustomIntermediaryName}
          setSubCustomIntermediaryName={setSubCustomIntermediaryName}
          subSync={subSync}
          setSubSync={setSubSync}
          subCycle={subCycle}
          setSubCycle={setSubCycle}
        />
      ) : type === "debt_repayment" ? (
        <DebtRepaymentFields
          debts={debts}
          selectedDebt={selectedDebt}
          selectedInst={selectedInst}
          onSelectDebt={handleSelectDebt}
          onSelectInstallment={handleSelectInstallment}
          onClear={() => {
            setSelectedDebt(null);
            setSelectedInst(null);
          }}
          amount={irtAmount}
          setAmount={setIrtAmount}
          previewUsd={previewUsd}
          accounts={debtOptions}
          balances={balances}
          accountId={moneyId}
          setAccountId={setMoneyAccountId}
          fee={fee}
          setFee={setFee}
          feeInToman={feeInToman}
          feeSymbol={feeSymbol}
          entryDate={entryDate}
          setEntryDate={setEntryDate}
          today={today}
        />
      ) : type === "transfer" ? (
        <TransferFields
          sources={assetAccounts}
          targets={transferTargets}
          balances={balances}
          fromId={fromId}
          setFromId={(id) => {
            setFromAccountId(id);
            setToAccountId("");
            setIrtAmount("");
            setQuantity("");
            setFee("");
          }}
          toId={toId}
          setToId={setToAccountId}
          targetHint={transferTargetHint}
          newPlaces={transferNewPlaces}
          onAddDestination={addTransferDestination}
          isToman={transferIsToman}
          amount={irtAmount}
          setAmount={setIrtAmount}
          previewUsd={previewUsd}
          quantity={quantity}
          setQuantity={setQuantity}
          qtyDecimals={transferQtyDecimals}
          heldQty={
            fromId && balances[fromId] ? (transferSymbol === "IRR" ? D(balances[fromId]).div(10).toString() : balances[fromId]) : null
          }
          quantityToman={transferQuantityToman}
          fee={fee}
          setFee={setFee}
          feeInToman={feeInToman}
          feeSymbol={feeSymbol}
          entryDate={entryDate}
          setEntryDate={setEntryDate}
          today={today}
        />
      ) : isTrade ? (
        <>
        {needsHistoricalPurchase && <p className="txr-note" role="status">برای خرید گذشته، قیمت واقعی خرید را وارد کنید؛ معادل دلاری با نرخ تاریخ خرید محاسبه می‌شود. {datedRate?.date === entryDate ? `نرخ: ${formatMoney(datedRate.rate,"IRT")}` : "در حال دریافت نرخ تاریخی؛ تا دریافت نرخ معتبر، ثبت انجام نمی‌شود."}</p>}
        <TradeFields
          type={type}
          asset={assetAccount ?? null}
          assetName={assetName}
          assetLogoUrl={marketRow?.logoUrl ?? assetAccount?.logoUrl ?? null}
          heldQty={heldQty ? heldQty.toString() : null}
          qtyDecimals={qtyDecimals}
          marketRow={marketRow}
          ownedAssets={chipOptions}
          market={market}
          balances={balances}
          onPickAsset={(id) => {
            setAssetAccountId(id);
            setRegistryKey("");
            setPickerOpen(false);
            setLimitPriceUnitOverride(null);
          }}
          registryAssets={registryAssets}
          registryItem={registryItem}
          onPickRegistry={(key) => {
            setRegistryKey(key);
            setAssetAccountId("");
            setLimitPriceUnitOverride(null);
          }}
          onClearAsset={() => {
            setRegistryKey("");
            setAssetAccountId("");
            setQuantity("");
            setSalePrice("");
            setLimitPriceUnitOverride(null);
          }}
          pickerOpen={pickerOpen}
          setPickerOpen={setPickerOpen}
          pickerTab={pickerTab}
          setPickerTab={setPickerTab}
          onRegistered={({ account, row }) => {
            if (!account) return;
            setAccountOptions((current) => (current.some((a) => a.id === account.id) ? current : [...current, account]));
            setAssetAccountId(account.id);
            setMarket((current) => (current.has(row.symbol) ? current : new Map(current).set(row.symbol, row)));
            setPickerOpen(false);
          }}
          onInstrumentRegistered={({ symbol, name, kind, fundKind, account }) => {
            setAccountOptions((current) => (current.some((a) => a.id === account.id) ? current : [...current, account]));
            setAssetAccountId(account.id);
            const row: MarketRow = {
              symbol,
              displayName: name,
              latinName: symbol,
              kind: kind === "stock" ? "ir_stock" : "ir_fund",
              kindLabel:
                kind === "stock"
                  ? "سهام بورسی"
                  : fundKind === "retirement"
                    ? "بازنشستگی تکمیلی"
                    : "صندوق بورسی",
              logoUrl: kind === "stock" ? "mark:stock" : `mark:fund-${fundKind ?? "etf"}`,
              priceTmn: null,
              priceUsdt: null,
            };
            setMarket((current) => {
              const next = new Map(current);
              next.set(symbol.toUpperCase(), row);
              return next;
            });
            setPickerOpen(false);
          }}
          onGoldRegistered={({ account }) => {
            setAccountOptions((current) => (current.some((a) => a.id === account.id) ? current : [...current, account]));
            setAssetAccountId(account.id);
            setPickerOpen(false);
          }}
          settleOptions={settleOptions}
          moneyId={moneyId}
          onMoneyChange={(id) => {
            setMoneyAccountId(id);
            // A limit price is typed in the settlement unit; a new unit needs a new price.
            setLimitPrice("");
            setLimitPriceUnitOverride(null);
          }}
          settleHint={settleHint}
          quantity={quantity}
          setQuantity={setQuantity}
          overHeld={overHeld}
          usingMarket={usingMarket}
          setPriceMode={setPriceMode}
          marketUnitPrice={marketUnitPrice}
          priceUnit={priceUnit}
          canChooseLimitUnit={canChooseLimitUnit}
          limitPriceUnit={limitPriceUnit}
          setLimitPriceUnit={(u) => {
            setLimitPriceUnitOverride(u);
            setLimitPrice("");
          }}
          limitMarketHint={limitMarketHint}
          limitEquivalent={limitEquivalent}
          limitPrice={limitPrice}
          setLimitPrice={setLimitPrice}
          quote={quote}
          settleTotalLabel={settleTotalLabel}
          feeApplied={!!feeValue && !!settleNet}
          feeExceedsProceeds={feeExceedsProceeds}
          salePrice={salePrice}
          setSalePrice={setSalePrice}
          fee={fee}
          setFee={setFee}
          feeInToman={feeInToman}
          feeSymbol={feeSymbol}
          entryDate={entryDate}
          setEntryDate={setEntryDate}
          today={today}
        />
        </>
      ) : (
      /* ── Income: source tiles → amount → account → when ── */
      <div className="txr-stack">
        {/* The amount first, as in every other type. */}
        <section className="txr-card">
          <AmountHero
            label={incomeCategory?.code?.startsWith("INC-SAL") ? "خالص دریافتی" : "مبلغ دریافتی"}
            unit={incomeIsToman ? "تومان" : currencyLabel(incomeSymbol)}
            foot={
              hasAmount && !incomeIsToman ? (
                <p className="txr-sub">
                  ≈ <span className="num">{formatMoney(postedIrt, "IRT")}</span>
                </p>
              ) : null
            }
          >
            <AmountInput
              inputMode={incomeIsToman ? "numeric" : "decimal"}
              maxDecimals={incomeIsToman ? 0 : 6}
              value={incomeAmount}
              onValueChange={setIncomeAmount}
              placeholder="۰"
              className="txr-amount num"
              unit={incomeIsToman ? "toman" : incomeSymbol}
              aria-label="مبلغ دریافتی"
            />
          </AmountHero>
        </section>

        <TxCard
          icon="download"
          title="این درآمد از کجا آمد؟"
          aside={
            incomeCategory && (
              <button
                type="button"
                className="txr-link"
                onClick={() => {
                  setIncomeCategoryId("");
                }}
              >
                تغییر
              </button>
            )
          }
        >
          {incomeParent && incomeCategory ? (
            <div
              className="txr-picked"
              style={{ "--tile": resolveIncomeVisual(incomeCategory.code, incomeCategory.name, incomeParent.code).color } as React.CSSProperties}
            >
              <IncomeLogo categoryCode={incomeCategory.code} categoryName={incomeCategory.name} groupCode={incomeParent.code} size={42} />
              <span className="txr-picked-text">
                <b>{incomeCategory.name}</b>
                <span className="txr-sub">{incomeCategory.description ?? incomeParent.name}</span>
              </span>
              <span className="txr-tick txr-tick-static" aria-hidden="true">
                <Icon name="check" size={10} strokeWidth={3} />
              </span>
            </div>
          ) : (
            <>
              {suggestedIncome.length > 0 && (
                <>
                  <p className="txr-sub">پرکاربرد برای شما</p>
                  <div className="txr-tiles" role="radiogroup" aria-label="منبع‌های پرکاربرد">
                    {suggestedIncome.map((c) => {
                      const g = incomeGroups.find((x) => x.id === c.parentId);
                      const vis = resolveIncomeVisual(c.code, c.name, g?.code);
                      return (
                        <Tile
                          key={c.id}
                          on={incomeCategoryId === c.id}
                          onClick={() => {
                            setIncomeParentId(c.parentId);
                            setIncomeCategoryId(c.id);
                          }}
                          label={c.name}
                          mark={<IncomeLogo categoryCode={c.code} categoryName={c.name} groupCode={g?.code} size={42} />}
                          color={vis.color}
                        />
                      );
                    })}
                  </div>
                </>
              )}

              {incomeParent ? (
                /* The exact source inside the chosen kind. */
                <>
                  <div className="txr-crumb">
                    <button type="button" className="txr-link" onClick={() => setIncomeParentId("")}>
                      <Icon name="arrow-start" size={16} />
                      همه انواع
                    </button>
                    <b className="min-w-0 truncate">{incomeParent.name}</b>
                  </div>
                  {incomeParent.description && <p className="txr-sub">{incomeParent.description}</p>}
                  <div className="txr-tiles" role="radiogroup" aria-label="منبع درآمد">
                    {incomeParent.children.map((c) => {
                      const vis = resolveIncomeVisual(c.code, c.name, incomeParent.code);
                      return (
                        <Tile
                          key={c.id}
                          on={incomeCategoryId === c.id}
                          onClick={() => setIncomeCategoryId(c.id)}
                          label={c.name}
                          mark={<IncomeLogo categoryCode={c.code} categoryName={c.name} groupCode={incomeParent.code} size={42} />}
                          color={vis.color}
                        />
                      );
                    })}
                    <NewCategoryTile onClick={() => setAddingIncome(true)} />
                  </div>
                  <NewCategorySheet
                    open={addingIncome}
                    onClose={() => setAddingIncome(false)}
                    group={incomeParent}
                    look={incomeLook(incomeParent.code)}
                    noun="منبع"
                    onCreated={(leaf) => {
                      setIncomeGroups((current) =>
                        current.map((g) => (g.id === incomeParent.id ? { ...g, children: [...g.children, leaf] } : g)),
                      );
                      setIncomeCategoryId(leaf.id);
                    }}
                    onPickExisting={setIncomeCategoryId}
                  />
                </>
              ) : (
                <>
                  {suggestedIncome.length > 0 && <p className="txr-sub">همه انواع درآمد</p>}
                  <div className="txr-tiles" role="list" aria-label="نوع درآمد">
                    {incomeGroups.map((g) => {
                      const vis = resolveIncomeVisual(g.code, g.name, g.code);
                      return (
                        <Tile
                          key={g.id}
                          role="button"
                          onClick={() => {
                            setIncomeParentId(g.id);
                            setIncomeCategoryId("");
                          }}
                          label={g.name}
                          meta={g.children.slice(0, 2).map((c) => c.name).join("، ")}
                          mark={<IncomeLogo categoryCode={g.code} categoryName={g.name} groupCode={g.code} size={42} />}
                          color={vis.color}
                        />
                      );
                    })}
                  </div>
                </>
              )}

              <details className="txr-more">
                <summary>چه چیزی درآمد حساب نمی‌شود؟</summary>
                <ul>
                  <li>جابه‌جایی پول بین حساب‌های خودتان — از «انتقال» استفاده کنید.</li>
                  <li>وامی که گرفته‌اید یا طلبی که پس گرفته‌اید.</li>
                  <li>سود فروش سهام، طلا، رمزارز، ملک یا خودرو — هنگام «فروش دارایی» خودکار محاسبه می‌شود.</li>
                  <li>پول برگشتی یک خرید — هزینه را کم می‌کند.</li>
                </ul>
              </details>
            </>
          )}
        </TxCard>

        <TxCard icon="wallet" title="واریز به">
          {moneyOptions.length === 0 ? (
            noMoneyAccounts
          ) : (
            <AccountTiles value={moneyId} options={moneyOptions} balances={balances} onChange={setMoneyAccountId} placeholder="انتخاب حساب واریز" sheetTitle="واریز به کدام حساب؟" />
          )}
        </TxCard>

        <TxCard icon="calendar" title="کی؟">
          <DateChips value={entryDate} onChange={setEntryDate} today={today} label="تاریخ دریافت" />
          <input type="hidden" name="entryDate" value={entryDate} />
          {planId ? (
            <p className="txr-note" role="note">
              ثبت یادآوری ماهانه — مبلغ را اگر تغییر کرده اصلاح کنید؛ ماه بعد با همین مبلغ یادآوری می‌شود.
            </p>
          ) : (
            <>
              <button type="button" className="txr-switch" role="switch" aria-checked={recurring} onClick={() => setRecurring(!recurring)}>
                <span className="txr-switch-track" aria-hidden="true" />
                هر ماه تکرار می‌شود
              </button>
              {recurring && (
                <>
                  <p className="txr-sub">روز واریز در ماه</p>
                  <DayGrid value={recurringDay} onChange={setRecurringDay} />
                  <p className="txr-sub">
                    هر ماه در همین روز در «نمای کلی» یادآوری می‌شود تا با یک لمس ثبت کنید. هیچ مبلغی بدون تأیید شما ثبت نمی‌شود.
                  </p>
                </>
              )}
            </>
          )}
          <FeeToggle fee={fee} setFee={setFee} feeInToman={feeInToman} feeSymbol={feeSymbol} />
        </TxCard>
      </div>
      )}

      {/* A car or property expense — or a property's rent: one tap files it under that asset. */}
      {!confirming && chipAssets.length > 0 && (
        <TxCard icon={chipAssets[0].kind === "vehicle" ? "car" : "home"} title={chipAssets[0].kind === "vehicle" ? "برای کدام خودرو؟" : "برای کدام ملک؟"}>
          <div className="txr-tags" role="group" aria-label={chipAssets[0].kind === "vehicle" ? "برای کدام خودرو؟" : "برای کدام ملک؟"}>
            {chipAssets.map((v) => {
              const token = `#${v.tag}`;
              const on = tagsText.split(/\s+/).includes(token);
              return (
                <button
                  key={v.tag}
                  type="button"
                  className="txr-tag"
                  aria-pressed={on}
                  data-on={on || undefined}
                  onClick={() =>
                    setTagsText(on ? tagsText.split(/\s+/).filter((t) => t && t !== token).join(" ") : `${tagsText} ${token}`.trim())
                  }
                >
                  <Icon name={v.kind === "vehicle" ? "car" : "home"} size={13} />
                  {v.label}
                </button>
              );
            })}
          </div>
        </TxCard>
      )}

      {/* The user's own hashtags — a tap adds or removes one. */}
      {!confirming && tagSuggestions.length + parseTags(tagsText).length > 0 && (
        <TxCard icon="note" title="برچسب" aside="اختیاری">
          <TagChips suggestions={tagSuggestions} value={tagsText} onChange={setTagsText} />
        </TxCard>
      )}

      {/* ── Review, then confirm. Nothing is written before «تأیید و ثبت». ── */}
      {confirming && ready ? (
        (() => {
          const debtIsRec = type === "debt_repayment" && !!selectedDebt && isReceivable(selectedDebt.direction);
          const flowNodes: { src: React.ComponentProps<typeof TxReviewEntityLogo> & { title: string; sub: string }; dst: React.ComponentProps<typeof TxReviewEntityLogo> & { title: string; sub: string } } = (() => {
            switch (type) {
              case "expense": {
                const look = selectedParent ? resolveExpenseGroupLook(selectedParent.code) : FALLBACK_LOOK;
                const vis = resolveExpenseVisual(selectedCategory?.code, selectedCategory?.name, selectedParent?.code, look.color);
                return {
                  src: isNonCash
                    ? { kind: "category", categoryCode: "MSC-MISC", categoryParentCode: "MSC", icon: "note", color: "var(--tx)", title: "ثبت غیرنقدی", sub: "بدون کسر از حساب" }
                    : { kind: "account", account: moneyAccount, title: accountLabel(moneyAccount), sub: "پرداخت از" },
                  dst: { kind: "category", categoryCode: selectedCategory?.code, categoryParentCode: selectedParent?.code, categoryName: selectedCategory?.name, icon: look.icon, color: vis.color, title: selectedCategory?.name ?? "هزینه", sub: selectedParent?.name ?? "دسته هزینه" },
                };
              }
              case "income":
                return {
                  src: {
                    kind: "income",
                    incomeGroupCode: incomeParent?.code,
                    incomeCategoryCode: incomeCategory?.code,
                    incomeCategoryName: incomeCategory?.name,
                    title: incomeCategory?.name ?? "درآمد",
                    sub: incomeParent?.name ?? "منبع درآمد",
                  },
                  dst: { kind: "account", account: moneyAccount, title: accountLabel(moneyAccount), sub: "واریز به" },
                };
              case "transfer":
                return {
                  src: { kind: "account", account: fromAccount, title: accountLabel(fromAccount), sub: "حساب مبدأ" },
                  dst: { kind: "account", account: toAccount, title: accountLabel(toAccount), sub: "حساب مقصد" },
                };
              case "buy":
                return {
                  src: { kind: "account", account: moneyAccount, title: accountLabel(moneyAccount), sub: "پرداخت از" },
                  dst: {
                    kind: "asset",
                    assetSymbol: assetAccount?.symbol,
                    assetName: assetName || "دارایی",
                    assetLogoUrl: marketRow?.logoUrl ?? assetAccount?.logoUrl,
                    assetCoingeckoId: assetAccount?.coingeckoId,
                    assetClassName: assetAccount?.className,
                    title: assetName || "دارایی",
                    sub: "خرید دارایی",
                  },
                };
              case "sell":
                return {
                  src: registryItem
                    ? { kind: registryItem.kind, title: registryItem.label, sub: registryItem.detail }
                    : {
                        kind: "asset",
                        assetSymbol: assetAccount?.symbol,
                        assetName: assetName || "دارایی",
                        assetLogoUrl: marketRow?.logoUrl ?? assetAccount?.logoUrl,
                        assetCoingeckoId: assetAccount?.coingeckoId,
                        assetClassName: assetAccount?.className,
                        title: assetName || "دارایی",
                        sub: "فروش دارایی",
                      },
                  dst: { kind: "account", account: moneyAccount, title: accountLabel(moneyAccount), sub: "واریز به" },
                };
              case "debt_repayment": {
                const debtNode: React.ComponentProps<typeof TxReviewEntityLogo> & { title: string; sub: string } = {
                  kind: "debt",
                  debtTitle: selectedDebt?.title ?? "بدهی",
                  debtCreditor: selectedDebt?.creditor,
                  debtDirection: selectedDebt?.direction,
                  debtInstSeq: selectedInst?.seq,
                  title: selectedDebt?.title ?? "بدهی",
                  sub: selectedInst ? `قسط ${faCount(selectedInst.seq)}` : debtIsRec ? "وصول طلب" : "بازپرداخت بدهی",
                };
                const acctNode: React.ComponentProps<typeof TxReviewEntityLogo> & { title: string; sub: string } = {
                  kind: "account",
                  account: moneyAccount,
                  title: accountLabel(moneyAccount),
                  sub: debtIsRec ? "واریز به" : "پرداخت از",
                };
                return debtIsRec ? { src: debtNode, dst: acctNode } : { src: acctNode, dst: debtNode };
              }
            }
          })();
          const { src, dst } = flowNodes;
          return (
            <section className="txr-receipt txr-rv" aria-live="polite">
              <h2 className="txr-receipt-title">بررسی قبل از ثبت</h2>
              <div className="txr-rv-hero">
                <TxReviewTypeLogo type={type} size={52} />
                <span className="txr-rv-kind-pill">{kind.label}</span>
                <b className="num txr-receipt-amount" data-tone={headlineTone}>
                  {headline}
                </b>
                {previewUsd && !isTrade ? <span className="txr-sub num">≈ {formatMoney(previewUsd, "USD")}</span> : null}
              </div>

              <div className="txr-rv-flow" aria-label="مسیر تراکنش">
                <div className="txr-rv-node">
                  <TxReviewEntityLogo {...src} size={38} />
                  <span className="txr-rv-node-copy">
                    <small>{src.sub}</small>
                    <b>{src.title}</b>
                  </span>
                </div>
                <span className="txr-rv-bridge" aria-hidden="true">
                  <Icon name="arrow-start" size={16} />
                </span>
                <div className="txr-rv-node">
                  <TxReviewEntityLogo {...dst} size={38} />
                  <span className="txr-rv-node-copy">
                    <small>{dst.sub}</small>
                    <b>{dst.title}</b>
                  </span>
                </div>
              </div>

              {type === "transfer" && transferOutVal && transferInVal && transferInVal.gt(0) && (
                <div className="txr-rv-impacts">
                  <div className="txr-rv-impact is-out">
                    <span>خروج از {accountLabel(fromAccount)}</span>
                    <b className="num">{fmtSignedTransfer("−", transferOutVal)}</b>
                  </div>
                  <div className="txr-rv-impact is-in">
                    <span>واریز به {accountLabel(toAccount)}</span>
                    <b className="num">{fmtSignedTransfer("+", transferInVal)}</b>
                  </div>
                </div>
              )}

              {isTrade && !registryItem && (
                <div className="txr-rv-impacts">
                  <div className="txr-rv-impact is-out">
                    <span>{type === "buy" ? `کسر از ${accountLabel(moneyAccount)}` : `کسر از ${assetName || "دارایی"}`}</span>
                    <b className="num">{type === "buy" ? signedSettleLabel("−") : signedQtyLabel("−")}</b>
                  </div>
                  <div className="txr-rv-impact is-in">
                    <span>{type === "buy" ? `افزوده به ${assetName || "دارایی"}` : `واریز به ${accountLabel(moneyAccount)}`}</span>
                    <b className="num">{type === "buy" ? signedQtyLabel("+") : signedSettleLabel("+")}</b>
                  </div>
                </div>
              )}

              {registryItem && (
                <div className="txr-rv-impacts">
                  <div className="txr-rv-impact is-out">
                    <span>کسر از دارایی‌ها</span>
                    <b className="num">{"\u2066−\u2069 "}{registryItem.label}</b>
                  </div>
                  <div className="txr-rv-impact is-in">
                    <span>واریز به {accountLabel(moneyAccount)}</span>
                    <b className="num">{registryNet ? formatMoneyWithSign("+", registryNet.toFixed(0), "IRT") : "—"}</b>
                  </div>
                </div>
              )}

              {isTrade && (
                <p className="txr-sub">
                  پس از تأیید، موجودی‌ها مطابق ردیف‌های زیر تغییر می‌کنند و مقدار، قیمت تومانی و تتری در تاریخچه فریز می‌شود.
                </p>
              )}
              <dl className="txr-receipt-rows">
                {summary.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="txr-receipt-actions">
                <button type="button" onClick={() => setConfirming(false)} className="btn btn-ghost">
                  ویرایش
                </button>
                <button type="submit" disabled={pending} className="txr-cta">
                  {pending ? "در حال ثبت…" : "تأیید و ثبت"}
                </button>
              </div>
            </section>
          );
        })()
      ) : (
        <div className="tx-submit-bar txr-submit">
          <button type="button" disabled={!ready} onClick={() => setConfirming(true)} className="txr-cta">
            {hasAmount && headline !== "—" ? (
              <>
                ثبت {kind.label} <span className="num">{headline}</span>
              </>
            ) : (
              "بررسی و ثبت"
            )}
          </button>
          {!ready && (
            <p className="txr-sub txr-center" role="status">
              باقی مانده: {missing.join("، ")}
            </p>
          )}
        </div>
      )}

      <FormStatus state={state} />
      {state?.ok && state.entryId && (
        <a href={`/transactions/receipt?id=${state.entryId}`} className="btn btn-soft receipt-after-save">
          <Icon name="receipt" size={16} />
          مشاهدهٔ رسید
        </a>
      )}
    </form>
  );
}
