/**
 * PWOS — Personal Wealth Operating System
 * Database schema (Phase 2 implementation).
 *
 * Rules enforced here:
 *  - No balance columns in the write model. Balances are derived from postings.
 *  - Reference tables instead of enums for assets, currencies, networks, institutions.
 *  - Immutable ledger: journal_entries are never edited; corrections use reversals.
 *  - Soft delete on reference/config tables only.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 38, scale: 18 });

const base = {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
};

/* ------------------------------------------------------------------ */
/* Reference tables                                                     */
/* ------------------------------------------------------------------ */

export const currencies = pgTable("currencies", {
  ...base,
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  symbol: text("symbol").notNull(),
  decimals: integer("decimals").notNull().default(2),
  isFiat: boolean("is_fiat").notNull().default(true),
});

export const assetClasses = pgTable("asset_classes", {
  ...base,
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#8b8da6"),
  sortOrder: integer("sort_order").notNull().default(0),
  parentId: uuid("parent_id"), // self-FK for hierarchy, no DB FK constraint to avoid circular migration issues in init-schema, logical parent
  level: integer("level").notNull().default(0),
  attributesSchema: text("attributes_schema"), // JSON schema for expected metadata keys
});

export const networks = pgTable("networks", {
  ...base,
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  chainType: text("chain_type"),
  chainId: integer("chain_id").unique(),
  rpcUrl: text("rpc_url"),
  explorerUrl: text("explorer_url"),
  isEVM: boolean("is_evm").notNull().default(true),
  isTestnet: boolean("is_testnet").notNull().default(false),
});

export const institutions = pgTable("institutions", {
  ...base,
  kind: text("kind").notNull(), // bank | exchange | broker | other
  name: text("name").notNull(),
  country: text("country"),
});

export const assets = pgTable(
  "assets",
  {
    ...base,
    symbol: text("symbol").notNull(),
    name: text("name").notNull(),
    classId: uuid("class_id")
      .notNull()
      .references(() => assetClasses.id),
    networkId: uuid("network_id").references(() => networks.id),
    currencyId: uuid("currency_id").references(() => currencies.id),
    decimals: integer("decimals").notNull().default(8),
    priceSource: text("price_source").notNull().default("manual"),
    /**
     * Valuation identity only. These columns never participate in journal,
     * posting, FIFO, cost-basis, or realized-P&L calculations.
     */
    pricingMethod: text("pricing_method").notNull().default("manual"), // coingecko | manual | face_value | unsupported
    coingeckoId: text("coingecko_id").unique(),
    logoUrl: text("logo_url"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [
    uniqueIndex("assets_symbol_active_unique").on(t.symbol).where(sql`${t.deletedAt} IS NULL`),
    index("assets_class_idx").on(t.classId),
    index("assets_coingecko_idx").on(t.coingeckoId),
  ],
);

export const wallets = pgTable(
  "wallets",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").notNull(), // bank | exchange | hot | cold | cash | fund
    institutionId: uuid("institution_id").references(() => institutions.id),
    networkId: uuid("network_id").references(() => networks.id),
    address: text("address"),
    note: text("note"),
  },
  (t) => [index("wallets_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ */
/* Expense categories — Hierarchical (Parent-Child) classification      */
/*                                                                      */
/* Reporting dimension of every expense entry. The accounting truth     */
/* stays in the double-entry ledger (postings to expense accounts);     */
/* categories add the standard, extensible classification used by all   */
/* expense reports.                                                     */
/*                                                                      */
/*  - System catalog rows have user_id NULL (shared reference data,     */
/*    like currencies / asset classes).                                 */
/*  - Users may extend the tree with their own sub-categories           */
/*    (user_id = owner).                                                */
/*  - `nature = 'non_cash'` marks depreciation / reserve categories     */
/*    (e.g. vehicle depreciation): they are expenses in reports but     */
/*    NEVER a cash outflow, so cash-flow analytics exclude them.        */
/* ------------------------------------------------------------------ */

export const expenseCategories = pgTable(
  "expense_categories",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** Stable machine code, unique per tenant scope, e.g. "TRN-FUEL". */
    code: text("code").notNull(),
    /** Persian display name. */
    name: text("name").notNull(),
    /** Optional Latin name for exports / integrations. */
    nameEn: text("name_en"),
    /** Self-FK for the hierarchy (parent → child), logical (no DB FK). */
    parentId: uuid("parent_id"),
    /** 0 = top-level group, 1 = leaf sub-category. */
    level: integer("level").notNull().default(0),
    sortOrder: integer("sort_order").notNull().default(0),
    /** cash | non_cash — non_cash = depreciation / reserve (no cash outflow). */
    nature: text("nature").notNull().default("cash"),
    /** Assignment rule shown to the user (prevents overlapping usage). */
    description: text("description"),
    /** System catalog entries are managed by the standard taxonomy. */
    isSystem: boolean("is_system").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    /** expense | income — the same parent → leaf tree classifies both flows. */
    kind: text("kind").notNull().default("expense"),
  },
  (t) => [
    uniqueIndex("expense_categories_user_code_uq").on(t.userId, t.code),
    /** One live system row per code — the catalogue cannot be seeded twice (0028). */
    uniqueIndex("expense_categories_system_code_uq")
      .on(t.code)
      .where(sql`${t.userId} is null and ${t.deletedAt} is null`),
    index("expense_categories_parent_idx").on(t.parentId),
    index("expense_categories_user_idx").on(t.userId),
  ],
);

/* ------------------------------------------------------------------ */
/* Chart of accounts                                                    */
/* ------------------------------------------------------------------ */

export const accounts = pgTable(
  "accounts",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    bankName: text("bank_name"),
    bankDetailsEncrypted: text("bank_details_encrypted"),
    type: text("type").notNull(), // asset | liability | equity | income | expense
    parentId: uuid("parent_id"),
    // Header/parent CoA rows (1000/2000/3000/4000/5000) are grouping
    // accounts: they MUST remain nullable. Only leaf money/asset accounts
    // carry a denomination (asset_id) or wallet link.
    assetId: uuid("asset_id").references(() => assets.id),
    walletId: uuid("wallet_id").references(() => wallets.id),
    isActive: boolean("is_active").notNull().default(true),
    /**
     * Stablecoin / exchange-Toman the user lives on («از این پول خرج می‌کنم»):
     * counted in the forecast's opening cash. Bank Toman is always counted.
     */
    spendFrom: boolean("spend_from").notNull().default(false),
  },
  (t) => [
    uniqueIndex("accounts_user_code_uq").on(t.userId, t.code),
    index("accounts_user_idx").on(t.userId),
    index("accounts_user_type_idx").on(t.userId, t.type),
    index("accounts_type_idx").on(t.type),
    index("accounts_asset_idx").on(t.assetId),
  ],
);

/* ------------------------------------------------------------------ */
/* Immutable ledger                                                     */
/* ------------------------------------------------------------------ */

export const journalEntries = pgTable(
  "journal_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    entryDate: date("entry_date").notNull(),
    type: text("type").notNull(), // transfer|buy|sell|income|expense|fx|debt|installment|adjustment|opening
    description: text("description").notNull(),
    reference: text("reference"),
    status: text("status").notNull().default("posted"), // posted | void
    reversalOf: uuid("reversal_of"),
    source: text("source").notNull().default("manual"), // manual | plan | import
    idempotencyKey: text("idempotency_key"),
    idempotencyHash: text("idempotency_hash"),
    /**
     * Reporting dimension: the (leaf) expense category of the entry.
     * Set for expense entries; NULL for transfers/buys/sells/etc.
     * Never participates in the double-entry balance — classification only.
     */
    categoryId: uuid("category_id").references(() => expenseCategories.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("journal_entries_user_idemp_uq").on(t.userId, t.idempotencyKey).where(sql`idempotency_key IS NOT NULL`),
    index("entries_date_idx").on(t.entryDate),
    index("entries_type_idx").on(t.type),
    index("entries_user_idx").on(t.userId),
    index("entries_user_date_idx").on(t.userId, t.entryDate),
    index("entries_category_idx").on(t.categoryId),
  ],
);

export const postings = pgTable(
  "postings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => journalEntries.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id),
    quantity: money("quantity").notNull(),
    baseValue: money("base_value").notNull(),
    memo: text("memo"),
  },
  (t) => [
    index("postings_account_idx").on(t.accountId, t.entryId),
    index("postings_asset_idx").on(t.assetId),
  ],
);

/* ------------------------------------------------------------------ */
/* FIFO lots                                                            */
/* ------------------------------------------------------------------ */

export const lots = pgTable(
  "lots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id),
    openEntryId: uuid("open_entry_id")
      .notNull()
      .references(() => journalEntries.id),
    openedAt: date("opened_at").notNull(),
    qtyOpened: money("qty_opened").notNull(),
    qtyRemaining: money("qty_remaining").notNull(),
    unitCostBase: money("unit_cost_base").notNull(),
    purchaseFxRate: money("purchase_fx_rate"),
  },
  (t) => [
    index("lots_lookup_idx").on(t.assetId, t.openedAt),
    index("lots_user_idx").on(t.userId),
    index("lots_user_asset_idx").on(t.userId, t.assetId),
  ],
);

export const lotConsumptions = pgTable("lot_consumptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lotId: uuid("lot_id")
    .notNull()
    .references(() => lots.id),
  entryId: uuid("entry_id")
    .notNull()
    .references(() => journalEntries.id),
  quantity: money("quantity").notNull(),
  costBase: money("cost_base").notNull(),
  proceedsBase: money("proceeds_base").notNull(),
  realizedPnl: money("realized_pnl").notNull(),
});

/* ------------------------------------------------------------------ */
/* Review workflow — "has a human confirmed this record?"              */
/* Separate from the ledger: review state is metadata, never changes  */
/* accounting truth. Manual entries are auto-reviewed on creation;    */
/* imported entries start unreviewed until a human confirms them.     */
/* ------------------------------------------------------------------ */

export const entryReviews = pgTable("entry_reviews", {
  entryId: uuid("entry_id")
    .primaryKey()
    .references(() => journalEntries.id, { onDelete: "cascade" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Free-form hashtags on a journal entry (#سفر, #تعمیر_خانه). A reporting
 * dimension only, like the category: it never touches the balance, and it can
 * be edited after posting because it lives beside the immutable entry, not in
 * it. Tenancy follows the entry (journal_entries.user_id), as entry_reviews does.
 */
export const entryTags = pgTable(
  "entry_tags",
  {
    entryId: uuid("entry_id")
      .notNull()
      .references(() => journalEntries.id, { onDelete: "cascade" }),
    tag: text("tag").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.entryId, t.tag] }), index("entry_tags_tag_idx").on(t.tag)],
);

/* ------------------------------------------------------------------ */
/* Prices & snapshots                                                   */
/* ------------------------------------------------------------------ */

export const prices = pgTable(
  "prices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id),
    asOf: date("as_of").notNull(),
    priceBase: money("price_base").notNull(),
    source: text("source").notNull().default("manual"),
  },
  (t) => [uniqueIndex("prices_asset_date_uq").on(t.assetId, t.asOf)],
);



export const portfolioValuations = pgTable(
  "portfolio_valuations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id").references(() => users.id),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id),
    quantity: money("quantity").notNull(),
    marketPrice: money("market_price").notNull(),
    marketCurrencyId: uuid("market_currency_id").references(() => currencies.id),
    totalValue: money("total_value").notNull(),
    valuationDate: date("valuation_date").notNull(),
  },
  (t) => [
    index("portfolio_valuations_date_idx").on(t.valuationDate),
    uniqueIndex("portfolio_valuations_user_asset_date_uq").on(t.userId, t.assetId, t.valuationDate),
  ],
);

export const portfolioSnapshots = pgTable(
  "portfolio_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id").references(() => users.id),
    snapshotDate: date("snapshot_date").notNull(),
    totalPortfolioValue: money("total_portfolio_value").notNull(),
    baseCurrencyId: uuid("base_currency_id").references(() => currencies.id),
  },
  (t) => [uniqueIndex("portfolio_snapshots_asof_uq").on(t.userId, t.snapshotDate)],
);

export const assetPerformance = pgTable("asset_performance", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  assetId: uuid("asset_id")
    .notNull()
    .references(() => assets.id),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  startingValue: money("starting_value").notNull(),
  endingValue: money("ending_value").notNull(),
  absoluteChange: money("absolute_change").notNull(),
  percentageChange: money("percentage_change").notNull(),
});

export const wealthPerformanceSnapshots = pgTable("wealth_performance_snapshots", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  userId: uuid("user_id").references(() => users.id),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  startingValue: money("starting_value").notNull(),
  endingValue: money("ending_value").notNull(),
  absoluteChange: money("absolute_change").notNull(),
  percentageChange: money("percentage_change").notNull(),
  currencyId: uuid("currency_id").references(() => currencies.id),
});

export const assetPerformanceAnalysis = pgTable("asset_performance_analysis", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  userId: uuid("user_id").references(() => users.id),
  assetId: uuid("asset_id")
    .notNull()
    .references(() => assets.id),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  startingValue: money("starting_value").notNull(),
  endingValue: money("ending_value").notNull(),
  absoluteChange: money("absolute_change").notNull(),
  percentageChange: money("percentage_change").notNull(),
  contributionPercentage: money("contribution_percentage").notNull(),
});

export const portfolioRiskMetrics = pgTable("portfolio_risk_metrics", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  userId: uuid("user_id").references(() => users.id),
  snapshotDate: date("snapshot_date").notNull(),
  largestAssetSymbol: text("largest_asset_symbol"),
  largestAssetPercentage: money("largest_asset_percentage").notNull(),
  cryptoExposurePercentage: money("crypto_exposure_percentage").notNull(),
  maxDrawdownPercentage: money("max_drawdown_percentage").notNull(),
  riskScore: text("risk_score").notNull().default("moderate"),
});

export const benchmarkDefinitions = pgTable("benchmark_definitions", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  name: text("name").notNull(),
  symbol: text("symbol").notNull().unique(), // BTC | GOLD | SP500 | USD | NASDAQ | ETH
  type: text("type").notNull().default("crypto"), // crypto | commodity | index | fiat
  description: text("description"),
});

export const benchmarkSnapshots = pgTable(
  "benchmark_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    benchmarkId: uuid("benchmark_id")
      .notNull()
      .references(() => benchmarkDefinitions.id, { onDelete: "cascade" }),
    snapshotDate: date("snapshot_date").notNull(),
    price: money("price").notNull(),
    currencyId: uuid("currency_id").references(() => currencies.id),
  },
  (t) => [uniqueIndex("benchmark_snapshots_uq").on(t.benchmarkId, t.snapshotDate)],
);

export const benchmarkResults = pgTable("benchmark_results", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  userId: uuid("user_id").references(() => users.id),
  benchmarkAssetSymbol: text("benchmark_asset_symbol").notNull(),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  portfolioReturn: money("portfolio_return").notNull(),
  benchmarkReturn: money("benchmark_return").notNull(),
  difference: money("difference").notNull(),
});

export const analyticsRuns = pgTable("analytics_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  userId: uuid("user_id").references(() => users.id),
  runType: text("run_type").notNull().default("dashboard"),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  calculationVersion: text("calculation_version").notNull().default("v1.0"),
  sourceSnapshotReference: text("source_snapshot_reference"),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const snapshots = pgTable(
  "snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    asOf: date("as_of").notNull(),
    baseCurrency: text("base_currency").notNull().default("USD"),
    totalAssets: money("total_assets").notNull(),
    totalLiabilities: money("total_liabilities").notNull(),
    netWorth: money("net_worth").notNull(),
  },
  (t) => [
    uniqueIndex("snapshots_user_asof_uq").on(t.userId, t.asOf),
    index("snapshots_user_idx").on(t.userId),
  ],
);

export const snapshotLines = pgTable("snapshot_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  snapshotId: uuid("snapshot_id")
    .notNull()
    .references(() => snapshots.id, { onDelete: "cascade" }),
  assetId: uuid("asset_id")
    .notNull()
    .references(() => assets.id),
  quantity: money("quantity").notNull(),
  priceBase: money("price_base").notNull(),
  valueBase: money("value_base").notNull(),
});

/* ------------------------------------------------------------------ */
/* Planning domain                                                      */
/* ------------------------------------------------------------------ */

export const goals = pgTable(
  "goals",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    targetBase: money("target_base").notNull(),
    targetDate: date("target_date"),
    priority: integer("priority").notNull().default(2),
    status: text("status").notNull().default("active"), // active | reached | archived
    fundAccountId: uuid("fund_account_id").references(() => accounts.id),
    /** goal | emergency | reserve | family_support — the last three are «صندوق‌ها» (was the funds table). */
    kind: text("kind").notNull().default("goal"),
  },
  (t) => [index("goals_user_idx").on(t.userId)],
);

export const goalContributions = pgTable("goal_contributions", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  goalId: uuid("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  entryId: uuid("entry_id").references(() => journalEntries.id),
  amountBase: money("amount_base").notNull(),
  occurredAt: date("occurred_at").notNull(),
  note: text("note"),
});

export const events = pgTable(
  "events",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category").notNull().default("other"), // trip | ceremony | gift | purchase | other
    eventDate: date("event_date").notNull(),
    budgetBase: money("budget_base").notNull(),
    status: text("status").notNull().default("planned"), // planned | done | cancelled
    note: text("note"),
  },
  (t) => [index("events_user_idx").on(t.userId)],
);

export const eventItems = pgTable("event_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  amountBase: money("amount_base").notNull(),
  isPaid: boolean("is_paid").notNull().default(false),
});

export const budgets = pgTable(
  "budgets",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    accountId: uuid("account_id").references(() => accounts.id),
    /** A budget on a hashtag instead of an account: every expense carrying it, in frozen Toman. */
    tag: text("tag"),
    amountBase: money("amount_base").notNull(),
    /** A tag budget made from a template (wedding | engagement | car | house | trip | renovation | custom) — look only. */
    template: text("template"),
    /** The event this budget tracks: the forecast counts the event's amount minus what this budget has spent. */
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    /** urgent | essential | optional | forgotten */
    priority: text("priority").notNull().default("essential"),
    /** registered | awaiting_funding | funded | paid | cancelled */
    itemStatus: text("item_status").notNull().default("registered"),
  },
  (t) => [index("budgets_user_idx").on(t.userId)],
);

/**
 * ریز اقلام بودجه — the lines of a tag budget (a wedding: ring, dress, hall…).
 * Each line has its own ceiling and its own tag; an expense carrying the line's
 * tag counts toward the line AND its budget, inside the budget's period.
 * Planning only: no account, no posting, nothing here moves a balance.
 */
export const budgetItems = pgTable(
  "budget_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    budgetId: uuid("budget_id")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Contractual Toman ceiling for the line; 0 = not decided yet. */
    amountToman: money("amount_toman").notNull(),
    tag: text("tag").notNull(),
    sort: integer("sort").notNull().default(0),
    /** urgent | essential | optional | forgotten */
    priority: text("priority").notNull().default("essential"),
    /** registered | awaiting_funding | funded | paid | cancelled */
    itemStatus: text("item_status").notNull().default("registered"),
  },
  (t) => [index("budget_items_budget_idx").on(t.budgetId, t.sort)],
);

export const plannedTransactions = pgTable(
  "planned_transactions",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    plannedDate: date("planned_date").notNull(),
    direction: text("direction").notNull(), // inflow | outflow
    amountBase: money("amount_base").notNull(),
    fromAccountId: uuid("from_account_id").references(() => accounts.id),
    toAccountId: uuid("to_account_id").references(() => accounts.id),
    assetId: uuid("asset_id").references(() => assets.id),
    recurrence: text("recurrence").notNull().default("none"), // none | monthly | yearly
    status: text("status").notNull().default("pending"), // pending | executed | cancelled
    executedEntryId: uuid("executed_entry_id").references(() => journalEntries.id),
    goalId: uuid("goal_id").references(() => goals.id),
    eventId: uuid("event_id").references(() => events.id),
    note: text("note"),
    /** Recurring income: its income category, amount in the receiving account's unit, and Jalali day of month. */
    categoryId: uuid("category_id").references(() => expenseCategories.id, { onDelete: "set null" }),
    amountNative: money("amount_native"),
    dayOfMonth: integer("day_of_month"),
    /** Interest of a deposit (سپرده): carried from each month's reminder to the next; stops at maturity. */
    depositId: uuid("deposit_id").references(() => deposits.id, { onDelete: "set null" }),
    /** A premium of an insurance policy (بیمه‌نامه): carried to the next occurrence until the term ends. */
    insurancePolicyId: uuid("insurance_policy_id").references((): AnyPgColumn => insurancePolicies.id, { onDelete: "set null" }),
  },
  (t) => [
    index("planned_date_idx").on(t.plannedDate, t.status),
    index("planned_user_idx").on(t.userId),
  ],
);

/* ------------------------------------------------------------------ */
/* Liabilities                                                          */
/* ------------------------------------------------------------------ */

export const debts = pgTable(
  "debts",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    creditor: text("creditor").notNull(),
    title: text("title").notNull(),
    /**
     * LEGACY (USD) principal — kept for Phase 4 migration compatibility.
     * Not the source of truth for new records.
     */
    principalBase: money("principal_base").notNull(),
    /**
     * Contractual principal in Toman — the AUTHORITATIVE amount for a debt.
     * Written exactly as entered for new records (Phase 3); backfilled for
     * legacy rows in Phase 4. NEVER derived back from a USD value.
     */
    principalToman: money("principal_toman"),
    /**
     * Creation-time USD snapshot (audit / display only). Never a source of
     * truth — never divide/multiply it to reconstruct the Toman amount.
     */
    principalUsdCreated: money("principal_usd_created"),
    interestRate: numeric("interest_rate", { precision: 8, scale: 4 }).notNull().default("0"),
    startDate: date("start_date").notNull(),
    accountId: uuid("account_id").references(() => accounts.id),
    status: text("status").notNull().default("active"), // active | settled | cancelled
    /**
     * DIRECTION OF THE OBLIGATION — payable | receivable.
     *
     *   payable    «بدهی من»   the user owes it     → settle: cash ↓ , liability ↓
     *   receivable «طلب من»    it is owed to them   → settle: cash ↑ , receivable ↓
     *
     * This is the SIGN OF THE CASH LEG at settlement, never a label. Reversing
     * the caption without reversing this would post a receipt that drains the
     * wallet. `features/planning/obligations.settlementSign()` is the single
     * place the mapping lives.
     *
     * Defaults to `payable`: every row written before the receivable model
     * came from «بدهی‌ها», which could only ever record money the user owes.
     */
    direction: text("direction").notNull().default("payable"),
    /**
     * How the repayment schedule's due dates were PRODUCED:
     *   once      a single settlement date
     *   recurring a fixed cadence — see scheduleIntervalMonths
     *   custom    each installment carries its own date, no interval implied
     *
     * Audit / UX metadata. The authoritative dates are `installments.dueDate`;
     * this only records provenance, because a custom schedule whose gaps happen
     * to be uniform is indistinguishable from a cadence once written.
     */
    scheduleKind: text("schedule_kind"),
    /** Cadence in MONTHS for a `recurring` schedule (1, 2, 3, 4, 5, 6 …). */
    scheduleIntervalMonths: integer("schedule_interval_months"),
    /** Optional link to the public bank loan catalog product (drizzle/0068). */
    loanProductId: uuid("loan_product_id"),
    providerCode: text("provider_code"),
    loanMetadataJson: jsonb("loan_metadata_json"),
  },
  (t) => [index("debts_user_idx").on(t.userId), index("debts_user_direction_idx").on(t.userId, t.direction)],
);

export const installments = pgTable(
  "installments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    debtId: uuid("debt_id")
      .notNull()
      .references(() => debts.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    dueDate: date("due_date").notNull(),
    /**
     * LEGACY (USD) installment amount — kept for Phase 4 migration compatibility.
     * Not the source of truth for new records.
     */
    amountBase: money("amount_base").notNull(),
    /**
     * Contractual installment amount in Toman — AUTHORITATIVE for new records.
     * Legacy rows keep this NULL until the Phase 4 backfill.
     */
    amountToman: money("amount_toman"),
    /** Creation-time USD snapshot (audit / display only). */
    amountUsdCreated: money("amount_usd_created"),
    /**
     * Creation-time FX rate (IRT per 1 USD) that produced `amount_usd_created`.
     * Historical snapshot — never overwritten by a later rate. Used to show how
     * much the USD equivalent of a PENDING obligation moved since it was booked.
     */
    originalFxRate: money("original_fx_rate"),
    /** When the creation-time FX snapshot above was captured. */
    originalFxRateCapturedAt: timestamp("original_fx_rate_captured_at", { withTimezone: true }),
    /**
     * Toman actually settled against this installment — a RUNNING TOTAL.
     *
     * Frozen at full settlement since Phase 5; since the partial-payment model
     * it accumulates across several payments while the row stays `partial`.
     * `amount_toman − paid_toman` is therefore the remaining balance, and
     * `features/planning/obligations.remainingToman()` is the one place that
     * subtraction is performed.
     */
    paidToman: money("paid_toman"),
    /** Frozen at settlement (Phase 5): USD equivalent at the payment rate. */
    paidUsd: money("paid_usd"),
    /** Frozen at settlement (Phase 5): FX rate (IRT per 1 USD) at payment. */
    paidFxRate: money("paid_fx_rate"),
    /**
     * pending | partial | paid.
     *
     * `partial` is additive: no row already in the database can be
     * reinterpreted by it, because every existing row is `pending` or `paid`
     * and keeps its exact meaning. Only `paid` counts as settled — see
     * `isInstallmentPaid` / `isInstallmentOutstanding`.
     */
    status: text("status").notNull().default("pending"),
    /** Journal entry of the LAST settlement. Every partial payment posts its
     *  own entry; the ledger, not this column, is the record of them all. */
    paidEntryId: uuid("paid_entry_id").references(() => journalEntries.id),
    paidAt: date("paid_at"),
  },
  (t) => [
    index("installments_due_idx").on(t.dueDate, t.status),
    index("installments_debt_seq_idx").on(t.debtId, t.seq),
  ],
);

/**
 * دفتر چک — cheques the user wrote (issued) or holds (received).
 *
 * A PENDING cheque is a plan, like planned_transactions: it moves the cash
 * forecast and raises reminders but never touches the ledger. It reaches the
 * ledger only when the user records it as cleared through the ordinary
 * transaction form (cleared_entry_id), in the same database transaction.
 * Reversing that entry returns the cheque to pending. A bounced or
 * cancelled cheque never posted anything, so changing its state is safe.
 */
export const cheques = pgTable(
  "cheques",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    direction: text("direction").notNull(), // issued | received
    counterparty: text("counterparty").notNull(),
    /** Face value, Toman — contractual, never re-derived. */
    amountToman: money("amount_toman").notNull(),
    dueDate: date("due_date").notNull(),
    /** Issued: the user's account it is drawn on. Received: where it will be deposited (optional). */
    accountId: uuid("account_id").references(() => accounts.id),
    /** شناسه صیادی — 16 digits, unique per user. */
    sayadId: text("sayad_id"),
    serial: text("serial"),
    /** Received: the drawer's bank. */
    bankName: text("bank_name"),
    /** Issued for a scheduled installment: the forecast counts the installment, not the cheque. */
    installmentId: uuid("installment_id").references(() => installments.id, { onDelete: "set null" }),
    /** Paid toward an event: counted itself, and taken off what is left of the event. */
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    note: text("note"),
    status: text("status").notNull().default("pending"), // pending | cleared | bounced | cancelled
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true }),
    clearedEntryId: uuid("cleared_entry_id").references(() => journalEntries.id),
    /** Issue date of the cheque (تاریخ صدور). */
    issueDate: date("issue_date"),
    /** Detailed Sayad lifecycle stage (registered_local | awaiting_sayad_registration | registered_in_sayad | delivered_to_payee | awaiting_payee_confirmation | confirmed_by_payee | awaiting_due_date | cleared | settled | cancelled | replaced | bounced). */
    sayadStage: text("sayad_stage").notNull().default("registered_local"),
    /** Replacement cheque if this cheque was replaced (preserving full audit trail). */
    replacedByChequeId: uuid("replaced_by_cheque_id").references((): AnyPgColumn => cheques.id, { onDelete: "set null" }),
    /** Append-only audit log of stage/due-date/replacement changes. */
    historyJson: jsonb("history_json").notNull().default([]),
    /** Funding preparation stage for issued cheques (drizzle/0069): unplanned | planned | sold | transferred | funded */
    fundingStatus: text("funding_status").notNull().default("unplanned"),
    /** Structured USDT/USDC funding plan metadata (planned qty, rate, source account, dest bank). */
    fundingPlanJson: jsonb("funding_plan_json"),
    /** Linked posted stablecoin sale journal entry (asset sale via /new). */
    saleEntryId: uuid("sale_entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
    /** Linked posted bank transfer journal entry (exchange/account -> cheque bank via /new). */
    transferEntryId: uuid("transfer_entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
    /** Optional link to the unified liquidity_funding_flows Cash Loop row. */
    liquidityFlowId: uuid("liquidity_flow_id").references((): AnyPgColumn => liquidityFundingFlows.id, { onDelete: "set null" }),
  },
  (t) => [
    index("cheques_user_due_idx").on(t.userId, t.status, t.dueDate),
    uniqueIndex("cheques_user_sayad_uq").on(t.userId, t.sayadId).where(sql`sayad_id IS NOT NULL`),
    index("cheques_sale_entry_idx").on(t.saleEntryId).where(sql`sale_entry_id IS NOT NULL`),
    index("cheques_transfer_entry_idx").on(t.transferEntryId).where(sql`transfer_entry_id IS NOT NULL`),
  ],
);

/**
 * سوابق پیش از توازن — money movements that happened BEFORE the user started
 * the app, recorded for the story only.
 *
 * Deliberately NOT a journal entry: no account, no asset, no posting, no FX
 * snapshot. Nothing here can move a balance, a lot, net worth, a budget, the
 * cash-flow report or a forecast — the opening balances already contain the
 * result of these movements, and posting them again would count them twice.
 * `account_label` is free text for the same reason: the account may no longer
 * exist, and linking it would invite a join into balance maths.
 */
export const historyRecords = pgTable(
  "history_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    occurredOn: date("occurred_on").notNull(),
    kind: text("kind").notNull(), // expense | income | transfer | buy | sell | borrow | repay | other
    title: text("title").notNull(),
    /** In `unit` — Toman for most records; never converted or valued. */
    amount: money("amount").notNull(),
    unit: text("unit").notNull().default("IRT"), // IRT | USD | USDT | EUR | GOLD | COIN
    counterparty: text("counterparty"),
    accountLabel: text("account_label"),
    note: text("note"),
  },
  (t) => [index("history_records_user_date_idx").on(t.userId, t.occurredOn)],
);

/**
 * سپرده‌ها — a bank term deposit or an income fund paying monthly.
 *
 * Metadata over money already in the ledger: the principal sits in
 * `account_id` (recorded by an ordinary transfer), so a deposit posts
 * nothing. Its monthly interest is a recurring income reminder
 * (planned_transactions.deposit_id) that the user records with a tap; the
 * reminders stop after `maturity_date` or when the deposit is closed.
 */
export const deposits = pgTable(
  "deposits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // bank | fund
    title: text("title").notNull(),
    institution: text("institution"),
    /** Where the principal is held. */
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    /** Where the interest is paid — a Toman account. */
    payoutAccountId: uuid("payout_account_id")
      .notNull()
      .references(() => accounts.id),
    principalToman: money("principal_toman").notNull(),
    restrictsAccountBalance: boolean("restricts_account_balance").notNull().default(false),
    /** Annual rate in percent, e.g. 23.5. */
    annualRate: numeric("annual_rate", { precision: 7, scale: 4 }).notNull(),
    startDate: date("start_date").notNull(),
    maturityDate: date("maturity_date"),
    status: text("status").notNull().default("active"), // active | closed
    closedAt: timestamp("closed_at", { withTimezone: true }),
    note: text("note"),
  },
  (t) => [index("deposits_user_idx").on(t.userId, t.status)],
);

/**
 * بیمه‌نامه‌ها — one row per policy TERM (a renewal is a new row pointing back
 * through `renewed_from_id`, so last year's premium and cover stay on record).
 *
 * Metadata, like a deposit: a policy posts nothing. Each premium is a planned
 * outflow (planned_transactions.insurance_policy_id) the user records with a
 * tap — an expense in the policy's insurance category or, for a life policy
 * with a cash value, a TRANSFER into `savings_account_id`, because that part
 * of the premium is savings the user still owns, not spending.
 */
export const insurancePolicies = pgTable(
  "insurance_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // third_party | car_body | fire | life | health | travel | liability | other
    title: text("title").notNull(),
    insurer: text("insurer"),
    policyNumber: text("policy_number"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    /** One premium payment, Toman — contractual. */
    premiumToman: money("premium_toman").notNull(),
    premiumFrequency: text("premium_frequency").notNull(), // once | monthly | quarterly | annual
    /** Where premiums leave from — a Toman bank account. Null when the policy is paid through its debt. */
    payAccountId: uuid("pay_account_id").references(() => accounts.id),
    /** Bought on installments: the debt whose schedule pays for it (بدهی‌ها). No premium reminders then. */
    debtId: uuid("debt_id").references(() => debts.id, { onDelete: "set null" }),
    /** Sum insured (سقف تعهد), Toman. */
    coverageToman: money("coverage_toman"),
    insuredPropertyId: uuid("insured_property_id").references(() => realEstateProperties.id, { onDelete: "set null" }),
    insuredVehicleId: uuid("insured_vehicle_id").references(() => vehicleAssets.id, { onDelete: "set null" }),
    /** Life policy with a cash value (اندوخته): where the saved part of each premium accumulates. */
    savingsAccountId: uuid("savings_account_id").references(() => accounts.id),
    status: text("status").notNull().default("active"), // active | renewed | cancelled
    renewedFromId: uuid("renewed_from_id").references((): AnyPgColumn => insurancePolicies.id, { onDelete: "set null" }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    note: text("note"),
  },
  (t) => [index("insurance_policies_user_idx").on(t.userId, t.status)],
);

/**
 * میان‌برهای ثبت — the saved shape of a transaction recorded often («نان از
 * کارت ملت»). Presentation only: a template never posts. It pre-fills the
 * ordinary form, which the user still reviews and confirms.
 */
export const transactionTemplates = pgTable(
  "transaction_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    type: text("type").notNull(), // expense | income | transfer
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    counterAccountId: uuid("counter_account_id").references(() => accounts.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => expenseCategories.id, { onDelete: "set null" }),
    /** Toman; null = ask every time (a bill that changes month to month). */
    amountToman: money("amount_toman"),
    description: text("description").notNull(),
    tags: text("tags"),
  },
  (t) => [index("transaction_templates_user_idx").on(t.userId, t.createdAt)],
);

/**
 * سررسیدهای خودرو — technical inspection, the annual municipal toll, service.
 * A reminder, never a posting: paying for one is an ordinary expense tagged
 * with the car's `expense_tag`. A repeating one is rolled forward when done.
 */
export const vehicleDueDates = pgTable(
  "vehicle_due_dates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicleAssets.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // inspection | toll | service | other
    title: text("title").notNull(),
    dueDate: date("due_date").notNull(),
    repeatMonths: integer("repeat_months"),
    status: text("status").notNull().default("pending"), // pending | done | cancelled
    doneAt: timestamp("done_at", { withTimezone: true }),
  },
  (t) => [index("vehicle_due_dates_user_idx").on(t.userId, t.status, t.dueDate)],
);

/**
 * تطبیق موجودی — a balance the bank reported for one of the user's accounts.
 *
 * Captured when a bank SMS carrying «مانده» is confirmed (the message text is
 * deleted right after, so this is the only place the number survives), or
 * typed in by hand. Nothing is overwritten: whether the account agrees with
 * the bank is DERIVED by comparing `balance` (native units of the account)
 * with SUM(postings) up to `as_of`. A correction is an ordinary balanced
 * `adjustment` entry, linked back through `resolution_entry_id`.
 */
export const balanceCheckpoints = pgTable(
  "balance_checkpoints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    asOf: date("as_of").notNull(),
    /** Orders several reports of the same day; the latest one is the account's state. */
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    balance: money("balance").notNull(),
    source: text("source").notNull(), // sms | manual
    /** The confirmed SMS entry whose message carried this balance. */
    entryId: uuid("entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
    /** The adjustment entry that closed the difference, if the user chose one. */
    resolutionEntryId: uuid("resolution_entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
  },
  (t) => [index("balance_checkpoints_account_idx").on(t.userId, t.accountId, t.asOf, t.observedAt)],
);

/**
 * حساب معاملاتی — what a perp venue (هایپرلیکوئید، لایتر…) shows for one of
 * the user's margin accounts, as of a day. Two numbers, exactly as the venue
 * prints them: the account value and the profit/loss of positions still OPEN.
 * Their difference is the realized balance; when it moved, one balanced
 * adjustment entry against 4100 «سود و زیان سرمایه‌گذاری» brought the ledger
 * to it (`entry_id`). The open part never becomes an entry: it is a mark, like
 * a price, read as the latest row of the account.
 */
export const tradingAccountMarks = pgTable(
  "trading_account_marks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    asOf: date("as_of").notNull(),
    accountValue: money("account_value").notNull(),
    unrealizedPnl: money("unrealized_pnl").notNull(),
    source: text("source").notNull(), // manual | hyperliquid | lighter | lighter_rh
    entryId: uuid("entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
  },
  (t) => [index("trading_account_marks_account_idx").on(t.userId, t.accountId, t.createdAt)],
);

/**
 * The public wallet address a venue's read-only API is asked about, for an
 * automatic update. Encrypted at rest (it ties an on-chain identity to the
 * user); no key, signature or permission is ever stored or needed.
 */
export const tradingAccountLinks = pgTable("trading_account_links", {
  accountId: uuid("account_id")
    .primaryKey()
    .references(() => accounts.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  venue: text("venue").notNull(), // hyperliquid | lighter | lighter_rh
  addressEnc: text("address_enc").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
});

/**
 * بدهی یا طلب بدون سررسید — owed on demand, with no date (e.g. coins promised
 * in a marriage contract). Never in the cash forecast and never in the
 * headline net worth: shown on its own line, valued at today's coin price.
 */
export const undatedObligations = pgTable(
  "undated_obligations",
  {
    ...base,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    direction: text("direction").notNull().default("payable"), // payable | receivable
    title: text("title").notNull(),
    /** toman | EMAMI | BAHAR | NIM | ROB */
    unit: text("unit").notNull(),
    quantity: money("quantity").notNull(),
    note: text("note"),
    /** Toman only: from when, and the yearly inflation the user assumes — an estimate, shown as one. */
    startDate: date("start_date"),
    inflationPct: numeric("inflation_pct", { precision: 6, scale: 2 }),
  },
  (t) => [index("undated_obligations_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ */
/* Asset Registry Extension — Hierarchy + Multi-Chain                    */
/* ------------------------------------------------------------------ */
// parentId self reference logical, no DB FK to avoid circular init issues, but level tracks depth
// Existing assetClasses now has parentId, level, attributesSchema added above





/* ------------------------------------------------------------------ */
/* Real Estate Master Data — Cities, Neighborhoods, Property Types      */
/* Extensible reference tables (NOT hard-coded): admins can add cities, */
/* neighborhoods per city, and property types at runtime. Users can    */
/* only pick ACTIVE entries.                                            */
/* ------------------------------------------------------------------ */

export const cities = pgTable(
  "cities",
  {
    ...base,
    nameFa: text("name_fa").notNull(),
    nameEn: text("name_en").notNull(),
    /** 3-letter latin code used inside generated symbols, e.g. AHZ */
    code: text("code").notNull().unique(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("cities_active_idx").on(t.isActive)],
);

export const neighborhoods = pgTable(
  "neighborhoods",
  {
    ...base,
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "cascade" }),
    nameFa: text("name_fa").notNull(),
    nameEn: text("name_en").notNull(),
    /** latin code unique per city, used inside generated symbols, e.g. KPE */
    code: text("code").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    uniqueIndex("neighborhoods_city_code_uq").on(t.cityId, t.code),
    index("neighborhoods_city_active_idx").on(t.cityId, t.isActive),
  ],
);

export const propertyTypes = pgTable(
  "property_types",
  {
    ...base,
    nameFa: text("name_fa").notNull(),
    nameEn: text("name_en").notNull(),
    /** latin code used inside generated symbols, e.g. APT */
    code: text("code").notNull().unique(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("property_types_active_idx").on(t.isActive)],
);

/* RWA Domain — Identity, Ownership, Valuation Separation              */
/* ------------------------------------------------------------------ */
// NOTE: The legacy identity columns (property_type/city/area) remain for
// backward compatibility with rows created by the old free-text form.
// New rows use the master-data FKs (city_id/neighborhood_id/property_type_id).

export const realEstateProperties = pgTable(
  "real_estate_properties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" })
      .unique(),
    userId: uuid("user_id").references(() => users.id),
    /* ── legacy identity (free-text, kept for old rows) ── */
    propertyType: text("property_type").notNull().default("apartment"),
    city: text("city").notNull().default("Ahvaz"),
    area: text("area"),
    /* ── master-data identity (new rows) ── */
    cityId: uuid("city_id").references(() => cities.id),
    neighborhoodId: uuid("neighborhood_id").references(() => neighborhoods.id),
    propertyTypeId: uuid("property_type_id").references(() => propertyTypes.id),
    address: text("address"),
    sizeSqm: numeric("size_sqm", { precision: 10, scale: 2 }),
    floor: integer("floor"),
    yearBuilt: integer("year_built"),
    deedNumber: text("deed_number"),
    notes: text("notes"),
    /* ── timing: acquisition vs system entry ── */
    /** REAL ownership date — Gregorian/ISO, the accounting date of the entry */
    acquisitionDate: date("acquisition_date"),
    /** display/audit copy of the Persian date the user typed, e.g. 1404/05/20 */
    acquisitionDatePersian: text("acquisition_date_persian"),
    /** valuation date — Gregorian/ISO */
    valuationDate: date("valuation_date"),
    valuationDatePersian: text("valuation_date_persian"),
    /** when this record was entered into the system (≠ acquisition date) */
    systemEntryDate: date("system_entry_date"),
    /** true when the acquisition predates the system entry (prior-period acquisition) */
    isHistorical: boolean("is_historical").notNull().default(false),
    /* ── purchase (historical, immutable) ── */
    purchasePriceToman: money("purchase_price_toman"),
    /** USD rate of the ACQUISITION date, frozen at insert */
    purchaseFxRate: money("purchase_fx_rate"),
    purchaseFxRateSource: text("purchase_fx_rate_source"),
    purchaseFxRateDate: date("purchase_fx_rate_date"),
    purchaseValueUsd: money("purchase_value_usd"),
    /* ── current valuation (updated only by a NEW valuation) ── */
    currentValueToman: money("current_value_toman"),
    /** USD rate of the VALUATION date, frozen at insert */
    valuationFxRate: money("valuation_fx_rate"),
    valuationFxRateSource: text("valuation_fx_rate_source"),
    valuationFxRateDate: date("valuation_fx_rate_date"),
    currentValueUsd: money("current_value_usd"),
    /* ── ledger link (asset ↔ journal entry navigation) ── */
    ledgerEntryId: uuid("ledger_entry_id").references(() => journalEntries.id),
    /** Per-user property counter shown as «ملک ۱», independent of vehicles and other users. */
    userSeq: integer("user_seq"),
    /** The hashtag this property's rent and running costs are recorded under — set once, then stable. */
    expenseTag: text("expense_tag"),
  },
  (t) => [
    index("real_estate_properties_user_idx").on(t.userId),
    uniqueIndex("real_estate_properties_user_seq_unique").on(t.userId, t.userSeq),
    index("real_estate_properties_city_area_idx").on(t.city, t.area),
    index("real_estate_properties_city_idx").on(t.cityId),
    index("real_estate_properties_neighborhood_idx").on(t.neighborhoodId),
    index("real_estate_properties_type_idx").on(t.propertyTypeId),
    index("real_estate_properties_ledger_idx").on(t.ledgerEntryId),
  ],
);

/**
 * Real Estate Valuation Snapshots — IMMUTABLE historical valuation records.
 *
 * RULES (never violate — mirrors `vehicle_valuation_snapshots`):
 *  - A snapshot stores the Toman value AND the USD rate used at that moment.
 *    value_usd = value_toman / usd_rate  (computed once, at insert time).
 *  - An FX-rate change NEVER rewrites a stored snapshot and NEVER changes the
 *    current value. Only a NEW snapshot changes the current value.
 *  - Snapshots are INSERT-only. Never UPDATE. A second valuation for the same
 *    date is refused (unique index property_id + snapshot_date).
 *
 * Without this table every revaluation would overwrite the single
 * `real_estate_properties` row and the previous Toman value + FX rate would be
 * lost forever — period analyses (1m/3m/6m/1y USD growth) were impossible.
 */
export const realEstateValuationSnapshots = pgTable(
  "real_estate_valuation_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => realEstateProperties.id, { onDelete: "cascade" }),
    /** denormalised asset link so the prices/portfolio layer can join directly */
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    /** tenant owner copied from the property row for DB-level isolation */
    userId: uuid("user_id").references(() => users.id),
    snapshotDate: date("snapshot_date").notNull(),
    /** display/audit copy of the Persian date the user typed, e.g. 1405/06/01 */
    snapshotDatePersian: text("snapshot_date_persian"),
    currentValueToman: money("current_value_toman").notNull(),
    /** USD rate of the SNAPSHOT DATE, frozen at insert (IRT per 1 USD) */
    usdRate: money("usd_rate").notNull(),
    usdRateSource: text("usd_rate_source"),
    usdRateDate: date("usd_rate_date"),
    currentValueUsd: money("current_value_usd").notNull(),
    source: text("source").notNull().default("manual"), // manual | appraisal
    note: text("note"),
  },
  (t) => [
    index("real_estate_valuation_property_date_idx").on(t.propertyId, t.snapshotDate),
    index("real_estate_valuation_user_idx").on(t.userId),
    uniqueIndex("real_estate_valuation_property_date_uq").on(t.propertyId, t.snapshotDate),
  ],
);

/* ------------------------------------------------------------------ */
/* Property Market Intelligence — FORWARD-ONLY market price tracking    */
/* Each user tracks the reference price per m² of the markets of their  */
/* own properties, from the day tracking starts onward. Tenant data,    */
/* never accounting — nothing here is joined into the ledger, FIFO,     */
/* prices or net worth. An estimate reaches a property only through a   */
/* valuation the user records (recordRealEstateValuation).              */
/* ------------------------------------------------------------------ */

/**
 * One market price observation per user + neighborhood + property type +
 * size band + date. INSERT-only (a wrong entry is deleted, never edited).
 * The USD rate of the observation date is frozen on the row, so the dollar
 * growth of any horizon is never re-derived with a later rate.
 */
export const marketPriceSnapshots = pgTable(
  "market_price_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** owner — every read and write is scoped to this tenant */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "cascade" }),
    neighborhoodId: uuid("neighborhood_id")
      .notNull()
      .references(() => neighborhoods.id, { onDelete: "cascade" }),
    propertyTypeId: uuid("property_type_id")
      .notNull()
      .references(() => propertyTypes.id),
    /** all | a0-80 | a80-150 | a150-up */
    areaBand: text("area_band").notNull().default("all"),
    /** the day the price was observed — never in the future, never back-filled */
    observedOn: date("observed_on").notNull(),
    pricePerSqmToman: money("price_per_sqm_toman").notNull(),
    lowPpsqmToman: money("low_ppsqm_toman"),
    highPpsqmToman: money("high_ppsqm_toman"),
    /** how many listings the admin looked at (evidence size) */
    sampleCount: integer("sample_count"),
    /** USD rate of the OBSERVATION date, frozen at insert (IRT per 1 USD) */
    usdRate: money("usd_rate").notNull(),
    usdRateSource: text("usd_rate_source"),
    usdRateDate: date("usd_rate_date"),
    pricePerSqmUsd: money("price_per_sqm_usd").notNull(),
    note: text("note"),
  },
  (t) => [
    uniqueIndex("market_price_user_segment_date_uq").on(t.userId, t.neighborhoodId, t.propertyTypeId, t.areaBand, t.observedOn),
    index("market_price_user_idx").on(t.userId),
    index("market_price_city_type_idx").on(t.cityId, t.propertyTypeId),
  ],
);

/* ------------------------------------------------------------------ */
/* Vehicle Catalog — Brand -> Model (standard, selectable, extensible)  */
/* Users NEVER type a brand/model freely for catalog brands; admins can */
/* extend the catalog at runtime (dynamic, no schema change needed).    */
/* ------------------------------------------------------------------ */

export const vehicleBrands = pgTable(
  "vehicle_brands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    /** Canonical display name (Persian or Latin), e.g. "ایران‌خودرو" / "BMW" */
    name: text("name").notNull(),
    /** Normalised lookup key (lower-cased, trimmed) — duplicate protection */
    brandKey: text("brand_key").notNull(),
    /** Optional Latin alias for search, e.g. "Iran Khodro" */
    nameEn: text("name_en"),
    /** domestic (مونتاژی/تولید داخل) | imported (وارداتی) */
    origin: text("origin").notNull().default("imported"),
    /** Free model entry allowed (brands with a very large model space) */
    allowsCustomModel: boolean("allows_custom_model").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("vehicle_brands_key_uq").on(t.brandKey)],
);

export const vehicleCatalog = pgTable(
  "vehicle_catalog",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => vehicleBrands.id, { onDelete: "cascade" }),
    /** Model name as shown to the user, e.g. "تارا اتوماتیک V4" / "iX3" */
    modelName: text("model_name").notNull(),
    /** Normalised lookup key within the brand — duplicate protection */
    modelKey: text("model_key").notNull(),
    /** Optional catalog model year (general catalog info, NOT the user's car) */
    modelYear: integer("model_year"),
    /** Assembler / importer company when different from the brand */
    manufacturer: text("manufacturer"),
    /** sedan | suv | crossover | pickup | van | ev | hybrid | other */
    category: text("category"),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    createdByUserId: uuid("created_by_user_id").references(() => users.id),
  },
  (t) => [
    index("vehicle_catalog_brand_idx").on(t.brandId),
    uniqueIndex("vehicle_catalog_brand_model_uq").on(t.brandId, t.modelKey),
  ],
);

/**
 * Vehicle Valuation Snapshots — IMMUTABLE historical valuation records.
 *
 * RULES (never violate):
 *  - A snapshot stores the Toman value AND the USD rate used at that moment.
 *  - value_usd = value_toman / usd_rate  (computed once, at insert time).
 *  - An FX-rate change NEVER rewrites a stored snapshot and NEVER changes the
 *    current value. Only a NEW snapshot changes the current value.
 *  - Snapshots are INSERT-only. Never UPDATE.
 *
 * Scope: catalog-level (market valuation of the model, user_vehicle_id NULL)
 * or vehicle-level (a specific car of a specific user).
 */
export const vehicleValuationSnapshots = pgTable(
  "vehicle_valuation_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    vehicleCatalogId: uuid("vehicle_catalog_id")
      .notNull()
      .references(() => vehicleCatalog.id, { onDelete: "cascade" }),
    /** NULL => catalog/market level snapshot; set => this user's specific car */
    userVehicleId: uuid("user_vehicle_id"),
    snapshotDate: date("snapshot_date").notNull(),
    currentValueToman: money("current_value_toman").notNull(),
    usdRate: money("usd_rate").notNull(),
    currentValueUsd: money("current_value_usd").notNull(),
    source: text("source").notNull().default("manual"), // manual | market_estimate | appraisal | dataset
    note: text("note"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id),
  },
  (t) => [
    index("vehicle_valuation_catalog_date_idx").on(t.vehicleCatalogId, t.snapshotDate),
    index("vehicle_valuation_user_vehicle_idx").on(t.userVehicleId),
    /*
     * One snapshot per model per day, and per car per day.
     *
     * valuation.ts already refuses a same-day write, but it does so by
     * selecting first and inserting second, which two concurrent requests both
     * pass. Snapshots are append-only, so a duplicate is never corrected — it
     * just sits there and a later read chooses between the two arbitrarily.
     *
     * TWO partial indexes, not one: a row is either a market-level snapshot of
     * a model (user_vehicle_id IS NULL) or one user's specific car. A single
     * index across both columns would not constrain the market-level rows at
     * all, because NULL is never equal to NULL in a unique index.
     */
    uniqueIndex("vehicle_valuation_catalog_date_uq")
      .on(t.vehicleCatalogId, t.snapshotDate)
      .where(sql`${t.userVehicleId} is null`),
    uniqueIndex("vehicle_valuation_vehicle_date_uq")
      .on(t.userVehicleId, t.snapshotDate)
      .where(sql`${t.userVehicleId} is not null`),
  ],
);

/**
 * User Vehicle Asset (`vehicle_assets` — kept for backward compatibility).
 *
 * Conceptually this IS the `user_vehicles` entity of the vehicle module:
 *   User → Vehicle Asset (exactly ONE owner, no shares, no percentages).
 *
 * Ownership percentage / ownership type / mortgage / inheritance / co-owners
 * intentionally DO NOT exist here — they remain available for real-estate
 * assets through `rwa_ownership_records` only.
 */
export const vehicleAssets = pgTable(
  "vehicle_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" })
      .unique(),
    userId: uuid("user_id").references(() => users.id),
    /** Selected from the catalog — free text is not accepted by the vehicle form */
    catalogId: uuid("catalog_id").references(() => vehicleCatalog.id),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    /** Actual manufacturing year of THIS car (Jalali or Gregorian) — required */
    year: integer("year").notNull(),
    /** Date the user actually became the owner — required, basis of all analysis */
    ownershipDate: date("ownership_date"),
    /** Real amount paid by the user, in Toman — required, manual input */
    purchasePriceToman: money("purchase_price_toman"),
    /** USD rate at the OWNERSHIP DATE — historical, never recomputed */
    purchaseUsdRate: money("purchase_usd_rate"),
    /** purchase_price_toman / purchase_usd_rate — historical, never recomputed */
    purchaseValueUsd: money("purchase_value_usd"),
    licensePlate: text("license_plate"),
    chassisNumber: text("chassis_number"),
    mileage: integer("mileage"),
    status: text("status").notNull().default("active"), // active | sold
    saleDate: date("sale_date"),
    salePriceToman: money("sale_price_toman"),
    saleUsdRate: money("sale_usd_rate"),
    saleValueUsd: money("sale_value_usd"),
    notes: text("notes"),
    /** Per-user vehicle counter shown as «خودرو ۱», independent of properties and other users. */
    userSeq: integer("user_seq"),
    /** The hashtag this car's running costs are recorded under — set once, then stable. */
    expenseTag: text("expense_tag"),
  },
  (t) => [
    index("vehicle_assets_user_idx").on(t.userId),
    uniqueIndex("vehicle_assets_user_seq_unique").on(t.userId, t.userSeq),
    index("vehicle_assets_catalog_idx").on(t.catalogId),
  ],
);

export const rwaOwnershipRecords = pgTable(
  "rwa_ownership_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id),
    ownershipPercentage: numeric("ownership_percentage", { precision: 5, scale: 2 }).notNull().default("100"),
    ownershipType: text("ownership_type").notNull().default("full"), // full | partial | partnership | inherited | mortgaged
    acquisitionDate: date("acquisition_date").notNull(),
    acquisitionPriceIRR: money("acquisition_price_irr"),
    acquisitionPriceUSD: money("acquisition_price_usd"),
    acquisitionCurrencyId: uuid("acquisition_currency_id").references(() => currencies.id),
    debtId: uuid("debt_id").references(() => debts.id, { onDelete: "set null" }), // mortgage attached
    isActive: boolean("is_active").notNull().default(true),
    notes: text("notes"),
  },
  (t) => [
    index("rwa_ownership_asset_idx").on(t.assetId),
    index("rwa_ownership_user_idx").on(t.userId),
  ],
);

export const rwaValuationEvents = pgTable(
  "rwa_valuation_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    /** Tenant owner copied from the verified ownership record for DB-level isolation. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    valuationDate: date("valuation_date").notNull(),
    priceIRR: money("price_irr"),
    priceUSD: money("price_usd"),
    priceBase: money("price_base"),
    currencyId: uuid("currency_id").references(() => currencies.id),
    valuationSource: text("valuation_source").notNull().default("manual"), // manual | appraisal | market_estimate | book_value
    appraiser: text("appraiser"),
    note: text("note"),
  },
  (t) => [
    index("rwa_valuation_asset_date_idx").on(t.assetId, t.valuationDate),
    index("rwa_valuation_user_idx").on(t.userId),
    uniqueIndex("rwa_valuation_user_asset_date_source_uq").on(t.userId, t.assetId, t.valuationDate, t.valuationSource),
  ],
);

/* ------------------------------------------------------------------ */
/* CoinGecko asset identity catalog — no prices and no user data.       */
/* ------------------------------------------------------------------ */

/**
 * والکس asset catalogue — Persian-named, with BOTH market quotes.
 *
 * WHY A SECOND CATALOGUE NEXT TO CoinGecko's
 * They answer different questions for different users. CoinGecko supplies a
 * global USD identity for 23 curated coins; Wallex supplies what an Iranian
 * user actually trades — a few hundred assets, named in Persian by the source
 * itself, quoted in BOTH تومان and تتر, with icons served from an Iranian host
 * that resolves where CoinGecko's CDN often does not.
 *
 * TWO PRICES, NEITHER DERIVED FROM THE OTHER. `priceTmn` is Toman per unit and
 * `priceUsdt` is Tether per unit, each read from the market that quotes it. A
 * Toman market carries its own premium, so computing one from the other
 * through a USD/IRT rate would produce a number that matches neither screen
 * the user is comparing against. Either may be NULL — a thin asset trades in
 * only one of the two.
 *
 * MARKET DATA ONLY. Rows are public exchange data keyed by symbol: no user, no
 * holding, no transaction, no accounting value. Nothing here is an authority
 * for the ledger — a purchase still records its own price and cost basis.
 */
export const wallexAssetCatalog = pgTable(
  "wallex_asset_catalog",
  {
    /** Instrument symbol, e.g. "BTC" — the Wallex base asset. */
    symbol: text("symbol").primaryKey(),
    /** Persian name published by the source, e.g. «بیت‌کوین». */
    displayName: text("display_name").notNull(),
    /** Latin name, for search only. */
    latinName: text("latin_name").notNull(),
    /** crypto | stablecoin | gold — «gold» is a tokenised metal (XAUT, PAXG). */
    kind: text("kind").notNull(),
    logoUrl: text("logo_url"),
    /** Toman per unit, from the TMN market. Never derived from priceUsdt. */
    priceTmn: money("price_tmn"),
    /** Tether per unit, from the USDT market. Never derived from priceTmn. */
    priceUsdt: money("price_usdt"),
    isActive: boolean("is_active").notNull().default(true),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
    /** Exchange the row came from: "wallex" | "abantether". */
    source: text("source").notNull().default("wallex"),
  },
  (t) => [
    index("wallex_catalog_kind_idx").on(t.kind),
    index("wallex_catalog_active_idx").on(t.isActive),
    index("wallex_catalog_source_idx").on(t.source),
  ],
);

/**
 * MARKET DATA ONLY. The network families each coin lives on («evm», «bitcoin»,
 * «solana»…), derived from CoinGecko platform data by `features/trade/networkSync`.
 * Rows with `synced_at` = epoch are the offline seed, replaced by the first sync.
 */
export const cryptoNetworks = pgTable("crypto_networks", {
  symbol: text("symbol").primaryKey(),
  coingeckoId: text("coingecko_id"),
  /** comma-separated, sorted families */
  networks: text("networks").notNull(),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
});

export const coingeckoAssetCatalog = pgTable(
  "coingecko_asset_catalog",
  {
    coingeckoId: text("coingecko_id").primaryKey(),
    symbol: text("symbol").notNull(),
    name: text("name").notNull(),
    logoUrl: text("logo_url").notNull(),
    marketCapRank: integer("market_cap_rank"),
    kind: text("kind").notNull(), // crypto
    isActive: boolean("is_active").notNull().default(true),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("coingecko_catalog_symbol_idx").on(t.symbol),
    index("coingecko_catalog_kind_rank_idx").on(t.kind, t.marketCapRank),
  ],
);

/**
 * Last-known CoinGecko market price per supported coin.
 *
 * This is an additive price resilience cache, distinct from the identity
 * catalog: it stores ONLY market-level public price data (USD quote +
 * observed-at timestamp), keyed by CoinGecko id, never user or accounting
 * data. When a live CoinGecko request fails or is rate-limited, the valuation
 * layer falls back to the most recently persisted quote and reports the
 * freshness as "stale" instead of "unavailable". The migration is additive
 * (CREATE TABLE IF NOT EXISTS); if it has not been applied yet, the pricing
 * path simply degrades to the current no-fallback behaviour.
 */
export const coingeckoPriceCache = pgTable(
  "coingecko_price_cache",
  {
    coingeckoId: text("coingecko_id").primaryKey(),
    priceUsd: text("price_usd").notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("coingecko_price_cache_updated_idx").on(t.updatedAt),
  ],
);

/**
 * PUBLIC MARKET DATA ONLY — the last VALID reference price per source and
 * instrument (gold, coins, currencies, commodities, the Tehran exchange). See
 * features/pricing/referenceQuotes.ts.
 *
 * `price` is already per ONE `quantity_unit` in `currency`; the source's raw
 * unit (e.g. 100 yen) is recorded in `source_unit_quantity`. `observed_at` is
 * the SOURCE's time and only ever moves forward — an older figure fetched
 * again cannot overwrite a newer one, and fetching it again does not make it
 * fresh (`fetched_at` records the fetch separately).
 *
 * No user, no holding, no ledger row. Nothing reads this as an accounting
 * authority.
 */
export const marketReferenceQuotes = pgTable(
  "market_reference_quotes",
  {
    source: text("source").notNull(),
    /** `<feed>:<id>` for BrsAPI, the metal symbol for Gold API. */
    ref: text("ref").notNull(),
    instrumentId: text("instrument_id").notNull(),
    price: money("price").notNull(),
    /** IRT | IRR | USD — explicit, never inferred from magnitude. */
    currency: text("currency").notNull(),
    quantityUnit: text("quantity_unit").notNull(),
    sourceUnitQuantity: text("source_unit_quantity").notNull().default("1"),
    basis: text("basis").notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    observedAtInferred: boolean("observed_at_inferred").notNull().default(false),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    /** Further figures of the same instrument (closing price, ISIN class…), strings only. */
    extra: jsonb("extra"),
  },
  (t) => [
    primaryKey({ columns: [t.source, t.ref] }),
    index("market_reference_quotes_source_idx").on(t.source),
  ],
);

/**
 * One row per reference source: the SHARED lease and quota state that keeps
 * every Vercel instance together under one request budget. A per-process
 * memory cache cannot do that — each cold instance would start from zero.
 */
export const marketSourceStatus = pgTable("market_source_status", {
  source: text("source").primaryKey(),
  /** Held by the one instance currently fetching; others skip until it passes. */
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  lastErrorAt: timestamp("last_error_at", { withTimezone: true }),
  /** A PriceFailureCode — never an upstream message, which could echo a key. */
  lastErrorCode: text("last_error_code"),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  backoffUntil: timestamp("backoff_until", { withTimezone: true }),
  /** Tehran calendar day (YYYY-MM-DD) that `requests_today` counts. */
  quotaDay: text("quota_day"),
  requestsToday: integer("requests_today").notNull().default(0),
  quotaExhaustedUntil: timestamp("quota_exhausted_until", { withTimezone: true }),
  lastQuoteCount: integer("last_quote_count"),
  lastRejectedCount: integer("last_rejected_count"),
});

/* ------------------------------------------------------------------ */
/* Commodities Domain — Dynamic Price Tracking & Inflation Analytics    */
/* ------------------------------------------------------------------ */
// No FK to Financial Core — isolated tables

/* ------------------------------------------------------------------ */
/* Commodities Domain — Dynamic Price Tracking & Inflation Analytics    */
/* ------------------------------------------------------------------ */
// No FK to Financial Core — isolated tables.
// TENANCY (0012): `user_id` NULL = shared/global row (legacy data + the
// suggested catalog) readable by every tenant; set = owned by one tenant.
// Reads always scope to (owner OR shared); writes stamp the author when
// authenticated. Legacy single-tenant installs keep working unchanged.

export const commodityCategories = pgTable(
  "commodity_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("commodity_categories_name_idx").on(t.name),
    index("commodity_categories_user_idx").on(t.userId),
    // Shared rows dedupe by name (legacy behaviour preserved); per-tenant
    // rows dedupe by (owner, name) so two users may own the same label.
    uniqueIndex("commodity_categories_shared_name_uq").on(t.name).where(sql`user_id IS NULL`),
    uniqueIndex("commodity_categories_user_name_uq").on(t.userId, t.name).where(sql`user_id IS NOT NULL`),
  ],
);

export const commodityItems = pgTable(
  "commodity_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    categoryId: uuid("category_id").references(() => commodityCategories.id, { onDelete: "set null" }),
    defaultUnit: text("default_unit").notNull().default("piece"),
    /** Whether the item is currently included in the user's personal inflation basket. Disabling never deletes history. */
    isActive: boolean("is_active").notNull().default(true),
    /** Optional household consumption quantity / expenditure weight (NULL = unknown; never silently defaulted to equal weight). */
    householdWeight: money("household_weight"),
    /** Optional fixed display order matching the standard catalog order. */
    sortOrder: integer("sort_order"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("commodity_items_name_idx").on(t.name),
    index("commodity_items_category_idx").on(t.categoryId),
    index("commodity_items_user_idx").on(t.userId),
    uniqueIndex("commodity_items_shared_name_uq").on(t.name).where(sql`user_id IS NULL`),
    uniqueIndex("commodity_items_user_name_uq").on(t.userId, t.name).where(sql`user_id IS NOT NULL`),
  ],
);

export const commodityPriceRecords = pgTable(
  "commodity_price_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    commodityId: uuid("commodity_id")
      .notNull()
      .references(() => commodityItems.id, { onDelete: "cascade" }),
    unitPrice: money("unit_price").notNull(),
    unit: text("unit").notNull().default("piece"),
    quantity: money("quantity").notNull().default("1"),
    totalAmount: money("total_amount").notNull(),
    purchasedAt: timestamp("purchased_at", { withTimezone: true }).notNull().defaultNow(),
    merchantName: text("merchant_name"),
    /**
     * Optional free-text «منطقه یا شهر» of the price observation
     * (added in 0012 for the personal-inflation tracker).
     */
    region: text("region"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("commodity_price_commodity_idx").on(t.commodityId),
    index("commodity_price_purchased_idx").on(t.purchasedAt),
    index("commodity_price_merchant_idx").on(t.merchantName),
    index("commodity_price_user_idx").on(t.userId),
  ],
);


/* ------------------------------------------------------------------ */
/* Presentation Layer — Historical FX Snapshot (Freeze on Commit)      */
/* Purely for display & audit, never used for accounting logic.        */
/* Written atomically with ledger entry, immutable after creation.     */
/* ------------------------------------------------------------------ */

export const entryFxSnapshots = pgTable(
  "entry_fx_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => journalEntries.id, { onDelete: "cascade" })
      .unique(),
    // User input in IRT (reference amount)
    irtAmount: money("irt_amount").notNull(),
    // Computed USD at commit time using latest rate
    usdAmount: money("usd_amount").notNull(),
    // Rate snapshot: IRT per 1 USD
    fxRate: money("fx_rate").notNull(),
    rateSource: text("rate_source").notNull().default("settings"),
    rateDate: date("rate_date").notNull(),
    /* ── Buy / sell / swap freeze (display + audit only; null for other entries) ── */
    tradeSymbol: text("trade_symbol"),
    tradeQuantity: money("trade_quantity"),
    /** what left (buy) or reached (sell) the settlement account, in its own unit */
    settleSymbol: text("settle_symbol"),
    settleQuantity: money("settle_quantity"),
    unitPriceIrt: money("unit_price_irt"),
    unitPriceUsdt: money("unit_price_usdt"),
    /** Toman per 1 USDT at commit time */
    usdtRateIrt: money("usdt_rate_irt"),
    /** market | limit */
    priceMode: text("price_mode"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("entry_fx_snap_entry_idx").on(t.entryId)],
);

/* ------------------------------------------------------------------ */
/* Platform                                                             */
/* ------------------------------------------------------------------ */

export const users = pgTable("users", {
  ...base,
  name: text("name").notNull(),
  role: text("role").notNull().default("user"),
  pinHash: text("pin_hash"),
  username: text("username").unique(),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  googleId: text("google_id").unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
});

export const settings = pgTable("settings", {
  ...base,
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
});

/**
 * Which reminders a user has seen. Reminders themselves are DERIVED on read
 * (features/notifications) and never stored — only this seen-marker is. A
 * key embeds the due date, so a rescheduled item is new again.
 */
export const notificationReads = pgTable(
  "notification_reads",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  title: text("title").notNull(),
  body: text("body"),
  level: text("level").notNull().default("info"),
  readAt: timestamp("read_at", { withTimezone: true }),
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    result: text("result").notNull().default("SUCCESS"),
    requestId: text("request_id"),
    beforeData: text("before_data"),
    afterData: text("after_data"),
    payload: text("payload"),
    metadata: text("metadata"),
  },
  (t) => [
    index("audit_log_user_idx").on(t.userId),
    index("audit_log_action_idx").on(t.action),
    index("audit_log_created_idx").on(t.createdAt),
  ],
);

export const userSetupState = pgTable("user_setup_state", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id),
  completed: boolean("completed").notNull().default(false),
  currentStep: integer("current_step").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});





/**
 * The onboarding checklist's answers — one row per user per asset category.
 *
 * This table, not the wizard screen, is what actually solves the problem the
 * brief describes. A user who simply scrolls past a long form never records
 * anything, so the app can never tell «has no property» apart from «forgot to
 * enter the property». Forcing an explicit «نه، ملک ندارم» is what makes the
 * later question «مطمئنید چیزی جا نمانده؟» meaningful, and what turns the
 * day-N reminder from a generic nag into a targeted one: a user who answered
 * «بله» to رمزارز and then registered nothing is the only one worth prompting.
 *
 * `answer` is the user's claim; `itemsAtAnswer` is how many assets of that
 * category actually existed when they answered. The gap between the two is the
 * signal.
 */
export const onboardingIntents = pgTable(
  "onboarding_intents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** real_estate | vehicle | crypto | fund | online_gold | stock */
    category: text("category").notNull(),
    /** yes | no — «نمی‌دانم» is deliberately not offered; it records nothing. */
    answer: text("answer").notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }).notNull().defaultNow(),
    /** Registered assets in this category at the moment of the answer. */
    itemsAtAnswer: integer("items_at_answer").notNull().default(0),
    /** Set when the user dismisses the follow-up reminder for this category. */
    reminderDismissedAt: timestamp("reminder_dismissed_at", { withTimezone: true }),
  },
  (table) => ({
    userCategoryUq: uniqueIndex("onboarding_intents_user_category_uq").on(
      table.userId,
      table.category,
    ),
  }),
);

export const backupRuns = pgTable("backup_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  kind: text("kind").notNull().default("export"),
  schemaVersion: text("schema_version").notNull().default("1.0"),
  rowCount: integer("row_count").notNull().default(0),
  note: text("note"),
});

/* ------------------------------------------------------------------ */
/* FX Engine & Display Layer (Phase 2.6)                               */
/* Valuation reference data ONLY — never touches ledger tables.        */
/* ------------------------------------------------------------------ */

export const exchangeRates = pgTable(
  "exchange_rates",
  {
    ...base,
    baseCurrency: text("base_currency").notNull(),
    quoteCurrency: text("quote_currency").notNull(),
    rate: money("rate").notNull(),
    source: text("source").notNull().default("manual"),
    effectiveDate: date("effective_date").notNull(),
  },
  (t) => [
    uniqueIndex("exchange_rates_pair_date_unique").on(
      t.baseCurrency,
      t.quoteCurrency,
      t.effectiveDate,
    ),
  ],
);



/* ------------------------------------------------------------------ */
/* External Market Data Provider Layer (Phase 2.7)                     */
/* Reference/market-observation data ONLY.                             */
/* CRITICAL: No FK to journal_entries, postings, accounts, lots,       */
/* lot_consumptions — only to reference tables (assets, wallets, users)*/
/* ------------------------------------------------------------------ */








/* ------------------------------------------------------------------ */
/* Authentication & Per-User FX (New: username/password + Google)      */
/* ------------------------------------------------------------------ */

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_token_idx").on(t.token)],
);

export const userFxSettings = pgTable(
  "user_fx_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" })
      .unique(),
    // No default: a row exists only when a real rate was fetched or chosen.
    currentRate: money("current_rate").notNull(),
    lastUpdatedAt: timestamp("last_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (t) => [index("user_fx_settings_user_idx").on(t.userId)],
);

/*
 * Per-user UI preferences (Global System Directive §2 — Global Pro Mode).
 *
 * TENANCY: one row per user (unique user_id). The flag is read on the server
 * per request and ONLY ever applies to the authenticated user's own render
 * tree — it can never leak into another tenant's view. Default = SIMPLE view;
 * accounting vocabulary (کد معین / بدهکار / بستانکار / جزئیات دفتر کل) is
 * revealed across the whole app only when `pro_mode` is switched on.
 */
export const userPreferences = pgTable(
  "user_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" })
      .unique(),
    proMode: boolean("pro_mode").notNull().default(false),
    /** Comma-separated occupation codes (features/income/occupations) — orders income suggestions. */
    occupations: text("occupations"),
    /** When the one-time guided tour was finished or skipped — per account, so a PWA does not replay it. */
    tourSeenAt: timestamp("tour_seen_at", { withTimezone: true }),
    /** Current employment status for assistant purchase & cashflow analysis (unemployed | temporary_contract | stable | self_employed | unknown). */
    employmentStatus: text("employment_status"),
    /** Verified active monthly income in Toman (0 when unemployed). */
    activeMonthlyIncomeToman: money("active_monthly_income_toman"),
    /** When the user last confirmed their employment/income state. */
    incomeVerifiedAt: timestamp("income_verified_at", { withTimezone: true }),
    /** Structured financial profile for the AI advisor: minimum bank cash floor in Toman. */
    emergencyCashFloorToman: money("emergency_cash_floor_toman"),
    /** Structured risk tolerance: conservative | moderate | aggressive | unknown. */
    riskTolerance: text("risk_tolerance"),
    /** Ordered asset liquidation priority (e.g. ["bank_cash", "exchange_toman", "stablecoin", "gold", "crypto", "deposit", "property_vehicle"]). */
    liquidationPriority: jsonb("liquidation_priority").$type<string[]>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("user_preferences_user_idx").on(t.userId)],
);

/** iPhone Shortcuts credentials are write-only and never exposed through the Data API. */
export const bankSmsConnections = pgTable("bank_sms_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  lastReceivedAt: timestamp("last_received_at", { withTimezone: true }),
}, (t) => [uniqueIndex("bank_sms_connections_token_idx").on(t.tokenHash), index("bank_sms_connections_user_idx").on(t.userId)]);

export const bankSmsInbox = pgTable("bank_sms_inbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  connectionId: uuid("connection_id").notNull().references(() => bankSmsConnections.id),
  encryptedPayload: text("encrypted_payload"),
  fingerprint: text("fingerprint").notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull().default("pending"),
  processingAt: timestamp("processing_at", { withTimezone: true }),
  entryId: uuid("entry_id").references(() => journalEntries.id),
}, (t) => [uniqueIndex("bank_sms_inbox_replay_idx").on(t.userId, t.fingerprint), index("bank_sms_inbox_user_status_idx").on(t.userId, t.status), index("bank_sms_inbox_connection_idx").on(t.connectionId)]);

/** Private bank/card suffix mappings; no complete card numbers or browser Data API access. */
export const bankSmsIdentifiers = pgTable("bank_sms_identifiers", {
 id: uuid("id").primaryKey().defaultRandom(),
 userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
 accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
 bankName: text("bank_name").notNull(),
 kind: text("kind").notNull(),
 suffix: text("suffix").notNull(),
 createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("bank_sms_identifiers_unique_idx").on(t.userId, t.accountId, t.bankName, t.kind, t.suffix), index("bank_sms_identifiers_user_idx").on(t.userId)]);

/** Server-only encrypted setup draft and durable per-item commit receipts. */
export const setupSessions = pgTable("setup_sessions", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  draftEncrypted: text("draft_encrypted"),
  progress: jsonb("progress").notNull().default({}),
  leaseToken: uuid("lease_token"),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* دستیار هوشمند — the Gemini-backed assistant (drizzle/0061)          */
/* Text columns hold AES-GCM envelopes (src/lib/fieldEncryption.ts).   */
/* None of these rows feed accounting: the ledger stays the only truth */
/* and the assistant re-reads it on every turn.                        */
/* ------------------------------------------------------------------ */

export const assistantConversations = pgTable(
  "assistant_conversations",
  {
    ...base,
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
  },
  (t) => [index("assistant_conversations_user_idx").on(t.userId, t.updatedAt)],
);

export const assistantMessages = pgTable(
  "assistant_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | model
    contentEnc: text("content_enc").notNull(),
    /** proposals, follow-up suggestions, model name, token usage */
    meta: jsonb("meta").notNull().default({}),
  },
  (t) => [index("assistant_messages_conversation_idx").on(t.conversationId, t.createdAt)],
);

export const assistantMemories = pgTable(
  "assistant_memories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // goal | preference | constraint | fact
    contentEnc: text("content_enc").notNull(),
  },
  (t) => [index("assistant_memories_user_idx").on(t.userId, t.createdAt)],
);

/** One cached dashboard analysis per user, valid while the data hash matches. */
export const assistantInsights = pgTable("assistant_insights", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  snapshotHash: text("snapshot_hash").notNull(),
  model: text("model").notNull(),
  contentEnc: text("content_enc").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * مشاور خرید — saved unbudgeted/deferred purchase reviews (drizzle/0065).
 * Planning-only: never posts to the ledger. Links optionally to budgets,
 * budget_items and planned_transactions once the user approves.
 */
export const purchaseDecisions = pgTable(
  "purchase_decisions",
  {
    ...base,
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    estimatedToman: money("estimated_toman").notNull(),
    urgency: text("urgency").notNull().default("medium"), // critical | high | medium | low
    categoryName: text("category_name"),
    reason: text("reason"),
    status: text("status").notNull().default("considering"), // considering | deferred | budgeted | purchased | dismissed
    verdict: text("verdict"), // buy_now | buy_cheaper_or_repair | defer | do_not_buy | insufficient_data
    confidence: text("confidence"), // high | medium | low
    plannedDate: date("planned_date"),
    recommendedSourceAccountId: uuid("recommended_source_account_id").references(() => accounts.id, { onDelete: "set null" }),
    recommendedAssetSymbol: text("recommended_asset_symbol"),
    recommendedSellQty: money("recommended_sell_qty"),
    linkedBudgetId: uuid("linked_budget_id").references(() => budgets.id, { onDelete: "set null" }),
    /** Logical link to budget_items.id (no DB FK so legacy pre-0054 tests can drop budget_items). */
    linkedBudgetItemId: uuid("linked_budget_item_id"),
    linkedPlannedTxId: uuid("linked_planned_tx_id").references(() => plannedTransactions.id, { onDelete: "set null" }),
    analysisJson: jsonb("analysis_json").notNull().default({}),
  },
  (t) => [index("purchase_decisions_user_status_idx").on(t.userId, t.status)],
);

/**
 * چرخه تأمین نقدینگی بودجه (Cash Loop — drizzle/0066).
 * Tracks the multi-step guided funding of a budget expense (stablecoin sale ->
 * exchange-to-bank transfer -> final budget expense). All accounting truth lives
 * in journal_entries via recordFx / recordTransfer / recordExpense.
 */
export const liquidityFundingFlows = pgTable(
  "liquidity_funding_flows",
  {
    ...base,
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    budgetId: uuid("budget_id").references(() => budgets.id, { onDelete: "set null" }),
    /** Logical link to budget_items.id (no DB FK so legacy pre-0054 tests can drop budget_items). */
    budgetItemId: uuid("budget_item_id"),
    budgetTag: text("budget_tag"),
    title: text("title").notNull(),
    /** Target output of step 3: expense | installment | cheque */
    targetKind: text("target_kind").notNull().default("expense"),
    installmentId: uuid("installment_id").references(() => installments.id, { onDelete: "set null" }),
    /** Logical link to cheques.id (no DB FK so cheques ↔ liquidity_funding_flows stays acyclic for backup/restore). */
    chequeId: uuid("cheque_id"),
    /** planned | converted | transferred | paid | cancelled */
    status: text("status").notNull().default("planned"),
    targetToman: money("target_toman").notNull(),
    bankShortfallToman: money("bank_shortfall_toman").notNull().default("0"),
    sourceAccountId: uuid("source_account_id").references(() => accounts.id, { onDelete: "set null" }),
    exchangeTomanAccountId: uuid("exchange_toman_account_id").references(() => accounts.id, { onDelete: "set null" }),
    destBankAccountId: uuid("dest_bank_account_id").references(() => accounts.id, { onDelete: "set null" }),
    assetSymbol: text("asset_symbol"),
    plannedSellQty: money("planned_sell_qty"),
    actualSellQty: money("actual_sell_qty"),
    exchangeRateToman: money("exchange_rate_toman"),
    tradeFeeToman: money("trade_fee_toman").notNull().default("0"),
    netTomanFromFx: money("net_toman_from_fx"),
    actualTransferToman: money("actual_transfer_toman"),
    transferFeeToman: money("transfer_fee_toman").notNull().default("0"),
    actualExpenseToman: money("actual_expense_toman"),
    fxEntryId: uuid("fx_entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
    transferEntryId: uuid("transfer_entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
    expenseEntryId: uuid("expense_entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
    fxEntriesJson: jsonb("fx_entries_json").notNull().default([]),
    expenseEntriesJson: jsonb("expense_entries_json").notNull().default([]),
    notes: text("notes"),
  },
  (t) => [index("liquidity_funding_flows_user_status_idx").on(t.userId, t.status)],
);

/**
 * پرونده خرید یکپارچه (drizzle/0067) — central link connecting a Budget (or
 * Budget Item) with multiple Funding Sources, Ledger Entries, Loans/Debts,
 * BNPL Installments, and Sayad Cheques with 3 independent lifecycle statuses.
 */
export const budgetPurchaseCases = pgTable(
  "budget_purchase_cases",
  {
    ...base,
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    budgetId: uuid("budget_id").references(() => budgets.id, { onDelete: "set null" }),
    /** Logical link to budget_items.id (no DB FK so legacy pre-0054 tests stay safe). */
    budgetItemId: uuid("budget_item_id"),
    budgetTag: text("budget_tag"),
    title: text("title").notNull(),
    merchantName: text("merchant_name"),
    estimatedToman: money("estimated_toman").notNull(),
    actualPurchaseToman: money("actual_purchase_toman"),
    purchaseDate: date("purchase_date"),
    /** planned | in_progress | completed | cancelled */
    budgetPlanStatus: text("budget_plan_status").notNull().default("planned"),
    /** unspecified | awaiting_funding | partially_funded | fully_funded */
    fundingStatus: text("funding_status").notNull().default("unspecified"),
    /** not_purchased | purchased | partially_paid | fully_paid | active_debt | returned */
    purchaseStatus: text("purchase_status").notNull().default("not_purchased"),
    notes: text("notes"),
    snapshotJson: jsonb("snapshot_json").notNull().default({}),
  },
  (t) => [index("budget_purchase_cases_user_budget_idx").on(t.userId, t.budgetId)],
);

/**
 * منابع تأمین مالی یک پرونده خرید (drizzle/0067).
 * Supports multi-source combinations: bank cash, existing loan, new loan,
 * asset sale (liquidity flow), BNPL / store installments, Sayad cheques, and manual.
 */
export const budgetFundingSources = pgTable(
  "budget_funding_sources",
  {
    ...base,
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    caseId: uuid("case_id")
      .notNull()
      .references(() => budgetPurchaseCases.id, { onDelete: "cascade" }),
    /** Funding source: bank_cash | cash | existing_loan | new_loan | asset_sale | gold_asset_sale | bnpl_installment | wallet_credit | sayad_cheque | manual_other */
    sourceType: text("source_type").notNull(),
    /** Payment instrument: bank_card_transfer | cash | sayad_cheque | bnpl_snapppay | bnpl_digipay | bnpl_torobpay | bnpl_other | store_installment | wallet_credit | hybrid */
    paymentMethod: text("payment_method").notNull().default("bank_card_transfer"),
    label: text("label").notNull(),
    providerName: text("provider_name"),
    amountToman: money("amount_toman").notNull(),
    cashPaidToman: money("cash_paid_toman").notNull().default("0"),
    feeOrInterestToman: money("fee_or_interest_toman").notNull().default("0"),
    /** planned | requested | disbursed | applied | active_debt | settled | reversed | cancelled */
    status: text("status").notNull().default("planned"),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    entryId: uuid("entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
    disbursementEntryId: uuid("disbursement_entry_id").references(() => journalEntries.id, { onDelete: "set null" }),
    debtId: uuid("debt_id").references(() => debts.id, { onDelete: "set null" }),
    liquidityFlowId: uuid("liquidity_flow_id").references(() => liquidityFundingFlows.id, { onDelete: "set null" }),
    snapshotJson: jsonb("snapshot_json").notNull().default({}),
  },
  (t) => [
    index("budget_funding_sources_case_idx").on(t.caseId),
    index("budget_funding_sources_user_idx").on(t.userId),
  ],
);

/* ------------------------------------------------------------------ */
/* Smart Bank Loan Catalog (drizzle/0068) — Public reference tables   */
/* Strictly separated from tenant-owned `debts` (zero user PII).      */
/* ------------------------------------------------------------------ */

export const loanProviders = pgTable(
  "loan_providers",
  {
    ...base,
    code: text("code").notNull().unique(),
    nameFa: text("name_fa").notNull(),
    shortNameFa: text("short_name_fa").notNull(),
    providerType: text("provider_type").notNull(),
    logoPath: text("logo_path").notNull(),
    brandColor: text("brand_color").notNull(),
    accentBg: text("accent_bg").notNull(),
    officialWebsite: text("official_website"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("loan_providers_type_active_idx").on(t.providerType, t.isActive, t.sortOrder)],
);

export const loanProducts = pgTable(
  "loan_products",
  {
    ...base,
    code: text("code").notNull().unique(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => loanProviders.id, { onDelete: "cascade" }),
    nameFa: text("name_fa").notNull(),
    shortDescription: text("short_description").notNull(),
    categoriesJson: jsonb("categories_json").notNull().default([]),
    status: text("status").notNull().default("pending_verification"),
    isTemporaryOrLimited: boolean("is_temporary_or_limited").notNull().default(false),
    capacityNote: text("capacity_note"),
    offeredFrom: date("offered_from"),
    expiresAt: date("expires_at"),
    lastVerifiedAt: date("last_verified_at"),
    officialSourceUrl: text("official_source_url"),
    sourceNote: text("source_note"),
    minAmountToman: money("min_amount_toman"),
    maxAmountToman: money("max_amount_toman"),
    annualInterestRatePct: numeric("annual_interest_rate_pct", { precision: 8, scale: 4 }),
    interestType: text("interest_type").notNull().default("unknown"),
    minTermMonths: integer("min_term_months"),
    maxTermMonths: integer("max_term_months"),
    defaultTermMonths: integer("default_term_months"),
    sampleAmountToman: money("sample_amount_toman"),
    sampleInstallmentToman: money("sample_installment_toman"),
    sampleTotalInterestToman: money("sample_total_interest_toman"),
    sampleTotalRepaymentToman: money("sample_total_repayment_toman"),
    upfrontFeeToman: money("upfront_fee_toman"),
    upfrontFeePct: numeric("upfront_fee_pct", { precision: 8, scale: 4 }),
    mandatoryInsuranceToman: money("mandatory_insurance_toman"),
    otherMandatoryCostsToman: money("other_mandatory_costs_toman"),
    otherCostsNote: text("other_costs_note"),
    earlySettlementAllowed: boolean("early_settlement_allowed"),
    latePenaltyPct: numeric("late_penalty_pct", { precision: 8, scale: 4 }),
    guaranteeTypesJson: jsonb("guarantee_types_json").notNull().default([]),
    guarantorCount: integer("guarantor_count"),
    requiresCreditCheck: boolean("requires_credit_check"),
    requiresCheque: boolean("requires_cheque"),
    requiresPropertyDeed: boolean("requires_property_deed"),
    requiresDeposit: boolean("requires_deposit"),
    requiresDepositBlock: boolean("requires_deposit_block"),
    requiredDepositPct: numeric("required_deposit_pct", { precision: 8, scale: 4 }),
    minDepositToman: money("min_deposit_toman"),
    depositSleepMonths: integer("deposit_sleep_months"),
    depositBlockMonths: integer("deposit_block_months"),
    depositInterestRatePct: numeric("deposit_interest_rate_pct", { precision: 8, scale: 4 }),
    employmentConditions: text("employment_conditions"),
    customerConditions: text("customer_conditions"),
    restrictions: text("restrictions"),
  },
  (t) => [
    index("loan_products_provider_status_idx").on(t.providerId, t.status),
    index("loan_products_status_idx").on(t.status),
  ],
);

export const loanProductRevisions = pgTable(
  "loan_product_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    productId: uuid("product_id")
      .notNull()
      .references(() => loanProducts.id, { onDelete: "cascade" }),
    changeSummary: text("change_summary").notNull(),
    previousSnapshotJson: jsonb("previous_snapshot_json").notNull().default({}),
    newSnapshotJson: jsonb("new_snapshot_json").notNull().default({}),
    verifiedSourceUrl: text("verified_source_url"),
  },
  (t) => [index("loan_product_revisions_product_idx").on(t.productId, t.createdAt)],
);

/**
 * پیشنهادهای عملیاتی ایجنت هوش مصنوعی (AgentActionProposal).
 * تمام عملیات‌های مالی حساس (ایجاد جریان نقدینگی، تبدیل، انتقال، پرداخت قسط،
 * ثبت هزینه یا تایید پیامک بانکی) ابتدا به شکل pending ثبت می‌شوند و تنها پس از
 * تایید صریح کاربر در UI اجرا می‌گردند.
 */
export const agentActionProposals = pgTable(
  "agent_action_proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").references(() => assistantConversations.id, { onDelete: "set null" }),
    actionType: text("action_type").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    payloadJson: jsonb("payload_json").notNull().default({}),
    impactPreviewJson: jsonb("impact_preview_json").notNull().default({}),
    status: text("status").notNull().default("pending"), // pending | approved | rejected | executed | failed
    idempotencyKey: text("idempotency_key"),
    executedEntityType: text("executed_entity_type"),
    executedEntityId: text("executed_entity_id"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    executionError: text("execution_error"),
  },
  (t) => [
    index("agent_action_proposals_user_status_idx").on(t.userId, t.status),
    uniqueIndex("agent_action_proposals_user_idemp_uq")
      .on(t.userId, t.idempotencyKey)
      .where(sql`idempotency_key IS NOT NULL`),
  ],
);

/* ------------------------------------------------------------------ */
/* Subscriptions & Payment Intermediaries (metadata only)             */
/* Strictly separated from ledger postings: creating/editing/toggling */
/* a subscription NEVER posts a financial transaction. Real expenses  */
/* live exclusively in `journal_entries` and are linked 1-to-1 via    */
/* `subscription_payments.entry_id`.                                  */
/* ------------------------------------------------------------------ */

export const subscriptionIntermediaries = pgTable(
  "subscription_intermediaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    slug: text("slug"),
    nameFa: text("name_fa").notNull(),
    logoUrl: text("logo_url"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("subscription_intermediaries_user_idx").on(t.userId)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    serviceSlug: text("service_slug"),
    serviceName: text("service_name").notNull(),
    logoUrl: text("logo_url"),
    amount: money("amount").notNull(),
    currency: text("currency").notNull().default("USD"), // USD | IRT
    cycle: text("cycle").notNull().default("monthly"), // monthly | quarterly | annual
    startDate: date("start_date"),
    endDate: date("end_date"),
    nextRenewalDate: date("next_renewal_date"),
    paymentAccountId: uuid("payment_account_id").references(() => accounts.id, { onDelete: "set null" }),
    intermediaryId: uuid("intermediary_id").references(() => subscriptionIntermediaries.id, { onDelete: "set null" }),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
  },
  (t) => [index("subscriptions_user_active_idx").on(t.userId, t.isActive)],
);

export const subscriptionPayments = pgTable(
  "subscription_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entryId: uuid("entry_id")
      .notNull()
      .unique()
      .references(() => journalEntries.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, { onDelete: "set null" }),
    serviceSlug: text("service_slug"),
    serviceName: text("service_name").notNull(),
    paymentKind: text("payment_kind").notNull().default("new"), // new | renewal
    intermediaryId: uuid("intermediary_id").references(() => subscriptionIntermediaries.id, { onDelete: "set null" }),
    intermediaryName: text("intermediary_name"),
    paymentAccountId: uuid("payment_account_id").references(() => accounts.id, { onDelete: "set null" }),
    isSunrate: boolean("is_sunrate").notNull().default(false),
    nativeAmount: money("native_amount"),
    nativeCurrency: text("native_currency"),
    tomanAmount: money("toman_amount").notNull(),
    paymentDate: date("payment_date").notNull(),
  },
  (t) => [
    index("subscription_payments_user_date_idx").on(t.userId, t.paymentDate),
    index("subscription_payments_sub_idx").on(t.subscriptionId),
  ],
);
