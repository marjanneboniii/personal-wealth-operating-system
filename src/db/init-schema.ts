import { sql } from "drizzle-orm";
import { db } from "@/db";
import { isMemoryUrl } from "@/db/config";

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    name text NOT NULL,
    role text NOT NULL DEFAULT 'user',
    pin_hash text
  );`,
  `CREATE TABLE IF NOT EXISTS setup_sessions (user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, draft_encrypted text, progress jsonb NOT NULL DEFAULT '{}'::jsonb, lease_token uuid, lease_until timestamptz, updated_at timestamptz NOT NULL DEFAULT now());`,
  `CREATE TABLE IF NOT EXISTS currencies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    symbol text NOT NULL,
    decimals integer NOT NULL DEFAULT 2,
    is_fiat boolean NOT NULL DEFAULT true
  );`,
  `CREATE TABLE IF NOT EXISTS asset_classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    color text NOT NULL DEFAULT '#8b8da6',
    sort_order integer NOT NULL DEFAULT 0,
    parent_id uuid,
    level integer NOT NULL DEFAULT 0,
    attributes_schema text
  );`,
  `CREATE TABLE IF NOT EXISTS networks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    chain_type text,
    chain_id integer UNIQUE,
    rpc_url text,
    explorer_url text,
    is_evm boolean NOT NULL DEFAULT true,
    is_testnet boolean NOT NULL DEFAULT false
  );`,
  `ALTER TABLE asset_classes ADD COLUMN IF NOT EXISTS parent_id uuid;`,
  `ALTER TABLE asset_classes ADD COLUMN IF NOT EXISTS level integer NOT NULL DEFAULT 0;`,
  `ALTER TABLE asset_classes ADD COLUMN IF NOT EXISTS attributes_schema text;`,
  `ALTER TABLE networks ADD COLUMN IF NOT EXISTS chain_id integer UNIQUE;`,
  `ALTER TABLE networks ADD COLUMN IF NOT EXISTS rpc_url text;`,
  `ALTER TABLE networks ADD COLUMN IF NOT EXISTS explorer_url text;`,
  `ALTER TABLE networks ADD COLUMN IF NOT EXISTS is_evm boolean NOT NULL DEFAULT true;`,
  `ALTER TABLE networks ADD COLUMN IF NOT EXISTS is_testnet boolean NOT NULL DEFAULT false;`,
  `CREATE TABLE IF NOT EXISTS institutions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    kind text NOT NULL,
    name text NOT NULL,
    country text
  );`,
  `CREATE TABLE IF NOT EXISTS assets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    symbol text NOT NULL,
    name text NOT NULL,
    class_id uuid NOT NULL REFERENCES asset_classes(id),
    network_id uuid REFERENCES networks(id),
    currency_id uuid REFERENCES currencies(id),
    decimals integer NOT NULL DEFAULT 8,
    price_source text NOT NULL DEFAULT 'manual',
    pricing_method text NOT NULL DEFAULT 'manual',
    coingecko_id text UNIQUE,
    logo_url text,
    is_active boolean NOT NULL DEFAULT true
  );`,
  `ALTER TABLE assets ADD COLUMN IF NOT EXISTS pricing_method text NOT NULL DEFAULT 'manual';`,
  `ALTER TABLE assets ADD COLUMN IF NOT EXISTS coingecko_id text;`,
  `ALTER TABLE assets ADD COLUMN IF NOT EXISTS logo_url text;`,
  // Active assets keep unique symbols; soft-deleted rows release theirs.
  `ALTER TABLE assets DROP CONSTRAINT IF EXISTS assets_symbol_key;`,
  `ALTER TABLE assets DROP CONSTRAINT IF EXISTS assets_symbol_unique;`,
  `DROP INDEX IF EXISTS assets_symbol_key;`,
  `DROP INDEX IF EXISTS assets_symbol_unique;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS assets_symbol_active_unique ON assets(symbol) WHERE deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS assets_coingecko_uq ON assets(coingecko_id) WHERE coingecko_id IS NOT NULL;`,
  `CREATE INDEX IF NOT EXISTS assets_coingecko_idx ON assets(coingecko_id);`,
  // Existing canonical assets receive identity mappings only. Historical
  // prices, transactions, lots and cost basis are not touched.
  `UPDATE assets SET pricing_method='coingecko', coingecko_id='bitcoin' WHERE symbol='BTC' AND coingecko_id IS NULL;`,
  `UPDATE assets SET pricing_method='coingecko', coingecko_id='ethereum' WHERE symbol='ETH' AND coingecko_id IS NULL;`,
  `UPDATE assets SET pricing_method='coingecko', coingecko_id='tether' WHERE symbol='USDT' AND coingecko_id IS NULL;`,
  `UPDATE assets SET pricing_method='coingecko', coingecko_id='solana' WHERE symbol='SOL' AND coingecko_id IS NULL;`,
  `CREATE TABLE IF NOT EXISTS wallets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    name text NOT NULL,
    kind text NOT NULL,
    institution_id uuid REFERENCES institutions(id),
    network_id uuid REFERENCES networks(id),
    address text,
    note text
  );`,
  `CREATE TABLE IF NOT EXISTS accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    code text NOT NULL,
    name text NOT NULL,
    type text NOT NULL,
    parent_id uuid,
    asset_id uuid REFERENCES assets(id),
    wallet_id uuid REFERENCES wallets(id),
    is_active boolean NOT NULL DEFAULT true
  );`,
  // Parent/header Chart-of-Accounts rows (1000, 2000, 3000, 4000, 5000) carry
  // no instrument or wallet, so asset_id/wallet_id must remain nullable.
  `ALTER TABLE accounts ALTER COLUMN asset_id DROP NOT NULL;`,
  `ALTER TABLE accounts ALTER COLUMN wallet_id DROP NOT NULL;`,
  `CREATE TABLE IF NOT EXISTS journal_entries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    entry_date date NOT NULL,
    type text NOT NULL,
    description text NOT NULL,
    reference text,
    status text NOT NULL DEFAULT 'posted',
    reversal_of uuid,
    source text NOT NULL DEFAULT 'manual'
  );`,
  `CREATE TABLE IF NOT EXISTS postings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    entry_id uuid NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    account_id uuid NOT NULL REFERENCES accounts(id),
    asset_id uuid NOT NULL REFERENCES assets(id),
    quantity numeric(38,18) NOT NULL,
    base_value numeric(38,18) NOT NULL,
    memo text
  );`,
  `CREATE TABLE IF NOT EXISTS lots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    account_id uuid NOT NULL REFERENCES accounts(id),
    asset_id uuid NOT NULL REFERENCES assets(id),
    open_entry_id uuid NOT NULL REFERENCES journal_entries(id),
    opened_at date NOT NULL,
    qty_opened numeric(38,18) NOT NULL,
    qty_remaining numeric(38,18) NOT NULL,
    unit_cost_base numeric(38,18) NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS lot_consumptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    lot_id uuid NOT NULL REFERENCES lots(id),
    entry_id uuid NOT NULL REFERENCES journal_entries(id),
    quantity numeric(38,18) NOT NULL,
    cost_base numeric(38,18) NOT NULL,
    proceeds_base numeric(38,18) NOT NULL,
    realized_pnl numeric(38,18) NOT NULL
  );`,
    `CREATE TABLE IF NOT EXISTS entry_fx_snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_id uuid NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE UNIQUE,
    irt_amount numeric(38,18) NOT NULL,
    usd_amount numeric(38,18) NOT NULL,
    fx_rate numeric(38,18) NOT NULL,
    rate_source text NOT NULL DEFAULT 'settings',
    rate_date date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS entry_fx_snap_entry_idx ON entry_fx_snapshots(entry_id);`,
  /* Coin networks, synced from CoinGecko — mirrors drizzle/0026. */
  `CREATE TABLE IF NOT EXISTS crypto_networks (
    symbol text PRIMARY KEY,
    coingecko_id text,
    networks text NOT NULL,
    synced_at timestamptz NOT NULL DEFAULT now()
  );`,
  /* Buy / sell / swap freeze — mirrors drizzle/0025. */
  `ALTER TABLE entry_fx_snapshots ADD COLUMN IF NOT EXISTS trade_symbol text;`,
  `ALTER TABLE entry_fx_snapshots ADD COLUMN IF NOT EXISTS trade_quantity numeric(38,18);`,
  `ALTER TABLE entry_fx_snapshots ADD COLUMN IF NOT EXISTS settle_symbol text;`,
  `ALTER TABLE entry_fx_snapshots ADD COLUMN IF NOT EXISTS settle_quantity numeric(38,18);`,
  `ALTER TABLE entry_fx_snapshots ADD COLUMN IF NOT EXISTS unit_price_irt numeric(38,18);`,
  `ALTER TABLE entry_fx_snapshots ADD COLUMN IF NOT EXISTS unit_price_usdt numeric(38,18);`,
  `ALTER TABLE entry_fx_snapshots ADD COLUMN IF NOT EXISTS usdt_rate_irt numeric(38,18);`,
  `ALTER TABLE entry_fx_snapshots ADD COLUMN IF NOT EXISTS price_mode text;`,

  `CREATE TABLE IF NOT EXISTS prices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    asset_id uuid NOT NULL REFERENCES assets(id),
    as_of date NOT NULL,
    price_base numeric(38,18) NOT NULL,
    source text NOT NULL DEFAULT 'manual',
    CONSTRAINT prices_asset_date_uq UNIQUE (asset_id, as_of)
  );`,
  `CREATE TABLE IF NOT EXISTS portfolio_valuations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES users(id),
    asset_id uuid NOT NULL REFERENCES assets(id),
    quantity numeric(38,18) NOT NULL,
    market_price numeric(38,18) NOT NULL,
    market_currency_id uuid REFERENCES currencies(id),
    total_value numeric(38,18) NOT NULL,
    valuation_date date NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS portfolio_valuations_user_asset_date_uq ON portfolio_valuations(user_id, asset_id, valuation_date);`,
  `CREATE TABLE IF NOT EXISTS portfolio_snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES users(id),
    snapshot_date date NOT NULL,
    total_portfolio_value numeric(38,18) NOT NULL,
    base_currency_id uuid REFERENCES currencies(id)
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS portfolio_snapshots_asof_uq ON portfolio_snapshots(user_id, snapshot_date);`,
  `CREATE TABLE IF NOT EXISTS asset_performance (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    asset_id uuid NOT NULL REFERENCES assets(id),
    period_start date NOT NULL,
    period_end date NOT NULL,
    starting_value numeric(38,18) NOT NULL,
    ending_value numeric(38,18) NOT NULL,
    absolute_change numeric(38,18) NOT NULL,
    percentage_change numeric(38,18) NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS wealth_performance_snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES users(id),
    period_start date NOT NULL,
    period_end date NOT NULL,
    starting_value numeric(38,18) NOT NULL,
    ending_value numeric(38,18) NOT NULL,
    absolute_change numeric(38,18) NOT NULL,
    percentage_change numeric(38,18) NOT NULL,
    currency_id uuid REFERENCES currencies(id)
  );`,
  `CREATE TABLE IF NOT EXISTS asset_performance_analysis (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES users(id),
    asset_id uuid NOT NULL REFERENCES assets(id),
    period_start date NOT NULL,
    period_end date NOT NULL,
    starting_value numeric(38,18) NOT NULL,
    ending_value numeric(38,18) NOT NULL,
    absolute_change numeric(38,18) NOT NULL,
    percentage_change numeric(38,18) NOT NULL,
    contribution_percentage numeric(38,18) NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS portfolio_risk_metrics (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES users(id),
    snapshot_date date NOT NULL,
    largest_asset_symbol text,
    largest_asset_percentage numeric(38,18) NOT NULL,
    crypto_exposure_percentage numeric(38,18) NOT NULL,
    max_drawdown_percentage numeric(38,18) NOT NULL,
    risk_score text NOT NULL DEFAULT 'moderate'
  );`,
  `CREATE TABLE IF NOT EXISTS benchmark_definitions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    name text NOT NULL,
    symbol text NOT NULL UNIQUE,
    type text NOT NULL DEFAULT 'crypto',
    description text
  );`,
  `CREATE TABLE IF NOT EXISTS benchmark_snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    benchmark_id uuid NOT NULL REFERENCES benchmark_definitions(id) ON DELETE CASCADE,
    snapshot_date date NOT NULL,
    price numeric(38,18) NOT NULL,
    currency_id uuid REFERENCES currencies(id),
    CONSTRAINT benchmark_snapshots_uq UNIQUE (benchmark_id, snapshot_date)
  );`,
  `CREATE TABLE IF NOT EXISTS benchmark_results (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES users(id),
    benchmark_asset_symbol text NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    portfolio_return numeric(38,18) NOT NULL,
    benchmark_return numeric(38,18) NOT NULL,
    difference numeric(38,18) NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS analytics_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES users(id),
    run_type text NOT NULL DEFAULT 'dashboard',
    period_start date NOT NULL,
    period_end date NOT NULL,
    calculation_version text NOT NULL DEFAULT 'v1.0',
    source_snapshot_reference text,
    generated_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE OR REPLACE RULE prevent_update_analytics_runs AS ON UPDATE TO analytics_runs DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_delete_analytics_runs AS ON DELETE TO analytics_runs DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_update_wealth_performance AS ON UPDATE TO wealth_performance_snapshots DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_delete_wealth_performance AS ON DELETE TO wealth_performance_snapshots DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_update_asset_performance AS ON UPDATE TO asset_performance_analysis DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_delete_asset_performance AS ON DELETE TO asset_performance_analysis DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_update_risk_metrics AS ON UPDATE TO portfolio_risk_metrics DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_delete_risk_metrics AS ON DELETE TO portfolio_risk_metrics DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_update_benchmark_results AS ON UPDATE TO benchmark_results DO INSTEAD NOTHING;`,
  `CREATE OR REPLACE RULE prevent_delete_benchmark_results AS ON DELETE TO benchmark_results DO INSTEAD NOTHING;`,
  `CREATE TABLE IF NOT EXISTS snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    as_of date NOT NULL UNIQUE,
    base_currency text NOT NULL DEFAULT 'USD',
    total_assets numeric(38,18) NOT NULL,
    total_liabilities numeric(38,18) NOT NULL,
    net_worth numeric(38,18) NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS snapshot_lines (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    snapshot_id uuid NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
    asset_id uuid NOT NULL REFERENCES assets(id),
    quantity numeric(38,18) NOT NULL,
    price_base numeric(38,18) NOT NULL,
    value_base numeric(38,18) NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS goals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    name text NOT NULL,
    description text,
    target_base numeric(38,18) NOT NULL,
    target_date date,
    priority integer NOT NULL DEFAULT 2,
    status text NOT NULL DEFAULT 'active',
    fund_account_id uuid REFERENCES accounts(id)
  );`,
  `CREATE TABLE IF NOT EXISTS goal_contributions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    goal_id uuid NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    entry_id uuid REFERENCES journal_entries(id),
    amount_base numeric(38,18) NOT NULL,
    occurred_at date NOT NULL,
    note text
  );`,
  `CREATE TABLE IF NOT EXISTS events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    name text NOT NULL,
    category text NOT NULL DEFAULT 'other',
    event_date date NOT NULL,
    budget_base numeric(38,18) NOT NULL,
    status text NOT NULL DEFAULT 'planned',
    note text
  );`,
  `CREATE TABLE IF NOT EXISTS event_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    title text NOT NULL,
    amount_base numeric(38,18) NOT NULL,
    is_paid boolean NOT NULL DEFAULT false
  );`,
  `CREATE TABLE IF NOT EXISTS budgets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    name text NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    account_id uuid REFERENCES accounts(id),
    amount_base numeric(38,18) NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS planned_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    title text NOT NULL,
    planned_date date NOT NULL,
    direction text NOT NULL,
    amount_base numeric(38,18) NOT NULL,
    from_account_id uuid REFERENCES accounts(id),
    to_account_id uuid REFERENCES accounts(id),
    asset_id uuid REFERENCES assets(id),
    recurrence text NOT NULL DEFAULT 'none',
    status text NOT NULL DEFAULT 'pending',
    executed_entry_id uuid REFERENCES journal_entries(id),
    goal_id uuid REFERENCES goals(id),
    event_id uuid REFERENCES events(id),
    note text
  );`,
  `CREATE TABLE IF NOT EXISTS debts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    creditor text NOT NULL,
    title text NOT NULL,
    principal_base numeric(38,18) NOT NULL,
    interest_rate numeric(8,4) NOT NULL DEFAULT 0,
    start_date date NOT NULL,
    account_id uuid REFERENCES accounts(id),
    status text NOT NULL DEFAULT 'active'
  );`,
  `CREATE TABLE IF NOT EXISTS installments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    debt_id uuid NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
    seq integer NOT NULL,
    due_date date NOT NULL,
    amount_base numeric(38,18) NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    paid_entry_id uuid REFERENCES journal_entries(id),
    paid_at date
  );`,
  `CREATE TABLE IF NOT EXISTS settings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    key text NOT NULL UNIQUE,
    value text NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    title text NOT NULL,
    body text,
    level text NOT NULL DEFAULT 'info',
    read_at timestamptz
  );`,
  `CREATE TABLE IF NOT EXISTS notification_reads (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key text NOT NULL CHECK (char_length(key) BETWEEN 1 AND 200),
    read_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, key)
  );`,
  `CREATE TABLE IF NOT EXISTS audit_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id text,
    payload text
  );`,
  `CREATE TABLE IF NOT EXISTS entry_reviews (
    entry_id uuid PRIMARY KEY REFERENCES journal_entries(id) ON DELETE CASCADE,
    reviewed_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS entry_tags (
    entry_id uuid NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    tag text NOT NULL CHECK (char_length(tag) BETWEEN 1 AND 32),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (entry_id, tag)
  );`,
  `CREATE INDEX IF NOT EXISTS entry_tags_tag_idx ON entry_tags(tag);`,
  `CREATE TABLE IF NOT EXISTS user_setup_state (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES users(id),
    completed boolean NOT NULL DEFAULT false,
    current_step integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS backup_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    kind text NOT NULL DEFAULT 'export',
    schema_version text NOT NULL DEFAULT '1.0',
    row_count integer NOT NULL DEFAULT 0,
    note text
  );`,
  /* Scenario Engine — isolated tables *//* Asset Registry Extension — Multi-Chain */

  /* Wallet Identity Layer — Separate from accounting wallets *//* External Asset Discovery — Quarantine *//* Observation Layer — DeBank, Zerion, RPC Read-Only Cache *//* Reconciliation Engine — Reporting Only *//* RWA Domain — Identity, Ownership, Valuation Separation */
  /* Real Estate Master Data — extensible reference tables (not hard-coded) */
  `CREATE TABLE IF NOT EXISTS cities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    name_fa text NOT NULL,
    name_en text NOT NULL,
    code text NOT NULL UNIQUE,
    is_active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0
  );`,
  `CREATE INDEX IF NOT EXISTS cities_active_idx ON cities(is_active);`,

  `CREATE TABLE IF NOT EXISTS neighborhoods (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    city_id uuid NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
    name_fa text NOT NULL,
    name_en text NOT NULL,
    code text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS neighborhoods_city_code_uq ON neighborhoods(city_id, code);`,
  `CREATE INDEX IF NOT EXISTS neighborhoods_city_active_idx ON neighborhoods(city_id, is_active);`,

  `CREATE TABLE IF NOT EXISTS property_types (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    name_fa text NOT NULL,
    name_en text NOT NULL,
    code text NOT NULL UNIQUE,
    is_active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0
  );`,
  `CREATE INDEX IF NOT EXISTS property_types_active_idx ON property_types(is_active);`,

  `CREATE TABLE IF NOT EXISTS real_estate_properties (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE UNIQUE,
    user_id uuid REFERENCES users(id),
    property_type text NOT NULL DEFAULT 'apartment',
    city text NOT NULL DEFAULT 'Ahvaz',
    area text,
    address text,
    size_sqm numeric(10,2),
    floor integer,
    year_built integer,
    deed_number text,
    notes text
  );`,
  `CREATE INDEX IF NOT EXISTS real_estate_properties_user_idx ON real_estate_properties(user_id);`,
  `CREATE INDEX IF NOT EXISTS real_estate_properties_city_area_idx ON real_estate_properties(city, area);`,
  /* Real estate module — additive migration (master data FKs, financials, ledger link) */
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS city_id uuid REFERENCES cities(id);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS neighborhood_id uuid REFERENCES neighborhoods(id);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS property_type_id uuid REFERENCES property_types(id);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS acquisition_date date;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS acquisition_date_persian text;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS valuation_date date;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS valuation_date_persian text;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS system_entry_date date;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS purchase_price_toman numeric(38,18);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS purchase_fx_rate numeric(38,18);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS purchase_fx_rate_source text;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS purchase_fx_rate_date date;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS purchase_value_usd numeric(38,18);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS current_value_toman numeric(38,18);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS valuation_fx_rate numeric(38,18);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS valuation_fx_rate_source text;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS valuation_fx_rate_date date;`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS current_value_usd numeric(38,18);`,
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS ledger_entry_id uuid REFERENCES journal_entries(id);`,
  `CREATE INDEX IF NOT EXISTS real_estate_properties_city_idx ON real_estate_properties(city_id);`,
  `CREATE INDEX IF NOT EXISTS real_estate_properties_neighborhood_idx ON real_estate_properties(neighborhood_id);`,
  `CREATE INDEX IF NOT EXISTS real_estate_properties_type_idx ON real_estate_properties(property_type_id);`,
  `CREATE INDEX IF NOT EXISTS real_estate_properties_ledger_idx ON real_estate_properties(ledger_entry_id);`,

  /* Real estate valuation snapshots — IMMUTABLE append-only history of every
     valuation (Toman value + frozen USD rate + USD value per snapshot date).
     Mirrors vehicle_valuation_snapshots; one snapshot per property per day,
     enforced by a unique index. Existing snapshots are never updated. */
  `CREATE TABLE IF NOT EXISTS real_estate_valuation_snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    property_id uuid NOT NULL REFERENCES real_estate_properties(id) ON DELETE CASCADE,
    asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    user_id uuid REFERENCES users(id),
    snapshot_date date NOT NULL,
    snapshot_date_persian text,
    current_value_toman numeric(38,18) NOT NULL,
    usd_rate numeric(38,18) NOT NULL,
    usd_rate_source text,
    usd_rate_date date,
    current_value_usd numeric(38,18) NOT NULL,
    source text NOT NULL DEFAULT 'manual',
    note text
  );`,
  `CREATE INDEX IF NOT EXISTS real_estate_valuation_property_date_idx ON real_estate_valuation_snapshots(property_id, snapshot_date);`,
  `CREATE INDEX IF NOT EXISTS real_estate_valuation_user_idx ON real_estate_valuation_snapshots(user_id);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS real_estate_valuation_property_date_uq ON real_estate_valuation_snapshots(property_id, snapshot_date);`,

  /* Property Market Intelligence — forward-only market price tracking,
     mirrors drizzle/0030 + 0031. Tenant-scoped; no ledger link. */
  `CREATE TABLE IF NOT EXISTS market_price_snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    city_id uuid NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
    neighborhood_id uuid NOT NULL REFERENCES neighborhoods(id) ON DELETE CASCADE,
    property_type_id uuid NOT NULL REFERENCES property_types(id),
    area_band text NOT NULL DEFAULT 'all',
    observed_on date NOT NULL,
    price_per_sqm_toman numeric(38,18) NOT NULL,
    low_ppsqm_toman numeric(38,18),
    high_ppsqm_toman numeric(38,18),
    sample_count integer,
    usd_rate numeric(38,18) NOT NULL,
    usd_rate_source text,
    usd_rate_date date,
    price_per_sqm_usd numeric(38,18) NOT NULL,
    note text
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS market_price_user_segment_date_uq ON market_price_snapshots(user_id, neighborhood_id, property_type_id, area_band, observed_on);`,
  `CREATE INDEX IF NOT EXISTS market_price_user_idx ON market_price_snapshots(user_id);`,
  `CREATE INDEX IF NOT EXISTS market_price_city_type_idx ON market_price_snapshots(city_id, property_type_id);`,

  /* Vehicle module — Catalog (Brand -> Model), immutable valuation snapshots,
     and the user's own vehicle (kept in the pre-existing vehicle_assets table
     so existing asset ids, portfolio links and routes stay valid). */
  `CREATE TABLE IF NOT EXISTS vehicle_brands (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    name text NOT NULL,
    brand_key text NOT NULL,
    name_en text,
    origin text NOT NULL DEFAULT 'imported',
    allows_custom_model boolean NOT NULL DEFAULT false,
    is_active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vehicle_brands_key_uq ON vehicle_brands(brand_key);`,

  `CREATE TABLE IF NOT EXISTS vehicle_catalog (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    brand_id uuid NOT NULL REFERENCES vehicle_brands(id) ON DELETE CASCADE,
    model_name text NOT NULL,
    model_key text NOT NULL,
    model_year integer,
    manufacturer text,
    category text,
    description text,
    is_active boolean NOT NULL DEFAULT true,
    created_by_user_id uuid REFERENCES users(id)
  );`,
  `CREATE INDEX IF NOT EXISTS vehicle_catalog_brand_idx ON vehicle_catalog(brand_id);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vehicle_catalog_brand_model_uq ON vehicle_catalog(brand_id, model_key);`,

  `CREATE TABLE IF NOT EXISTS vehicle_valuation_snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    vehicle_catalog_id uuid NOT NULL REFERENCES vehicle_catalog(id) ON DELETE CASCADE,
    user_vehicle_id uuid,
    snapshot_date date NOT NULL,
    current_value_toman numeric(38,18) NOT NULL,
    usd_rate numeric(38,18) NOT NULL,
    current_value_usd numeric(38,18) NOT NULL,
    source text NOT NULL DEFAULT 'manual',
    note text,
    created_by_user_id uuid REFERENCES users(id)
  );`,
  `CREATE INDEX IF NOT EXISTS vehicle_valuation_catalog_date_idx ON vehicle_valuation_snapshots(vehicle_catalog_id, snapshot_date);`,
  `CREATE INDEX IF NOT EXISTS vehicle_valuation_user_vehicle_idx ON vehicle_valuation_snapshots(user_vehicle_id);`,
  /* One snapshot per model per day (market level) and per car per day (vehicle level). */
  `CREATE UNIQUE INDEX IF NOT EXISTS vehicle_valuation_catalog_date_uq
     ON vehicle_valuation_snapshots(vehicle_catalog_id, snapshot_date)
     WHERE user_vehicle_id IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vehicle_valuation_vehicle_date_uq
     ON vehicle_valuation_snapshots(user_vehicle_id, snapshot_date)
     WHERE user_vehicle_id IS NOT NULL;`,

  /* Onboarding checklist answers — see schema.ts for why the ANSWER, not the
     screen, is the thing that solves forgotten assets. */
  // والکس catalogue — Persian names + BOTH market quotes (تومان and تتر).
  // Public market data only: no user, holding, transaction or accounting value.
  `CREATE TABLE IF NOT EXISTS wallex_asset_catalog (
    symbol text PRIMARY KEY,
    display_name text NOT NULL,
    latin_name text NOT NULL,
    kind text NOT NULL,
    logo_url text,
    price_tmn numeric(38,18),
    price_usdt numeric(38,18),
    is_active boolean NOT NULL DEFAULT true,
    synced_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS wallex_catalog_kind_idx ON wallex_asset_catalog(kind);`,
  `CREATE INDEX IF NOT EXISTS wallex_catalog_active_idx ON wallex_asset_catalog(is_active);`,
  // 0023 — which exchange a catalogue row came from (wallex | abantether).
  `ALTER TABLE wallex_asset_catalog ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'wallex';`,
  `CREATE INDEX IF NOT EXISTS wallex_catalog_source_idx ON wallex_asset_catalog(source);`,
  `CREATE TABLE IF NOT EXISTS onboarding_intents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category text NOT NULL,
    answer text NOT NULL,
    answered_at timestamptz NOT NULL DEFAULT now(),
    items_at_answer integer NOT NULL DEFAULT 0,
    reminder_dismissed_at timestamptz
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS onboarding_intents_user_category_uq
     ON onboarding_intents(user_id, category);`,

  `CREATE TABLE IF NOT EXISTS vehicle_assets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE UNIQUE,
    user_id uuid REFERENCES users(id),
    brand text NOT NULL,
    model text NOT NULL,
    year integer NOT NULL,
    license_plate text,
    chassis_number text,
    mileage integer,
    notes text
  );`,
  `CREATE INDEX IF NOT EXISTS vehicle_assets_user_idx ON vehicle_assets(user_id);`,
  /* Vehicle investment fields — additive migration on the existing table. */
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS catalog_id uuid REFERENCES vehicle_catalog(id);`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS ownership_date date;`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS purchase_price_toman numeric(38,18);`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS purchase_usd_rate numeric(38,18);`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS purchase_value_usd numeric(38,18);`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS sale_date date;`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS sale_price_toman numeric(38,18);`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS sale_usd_rate numeric(38,18);`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS sale_value_usd numeric(38,18);`,
  `CREATE INDEX IF NOT EXISTS vehicle_assets_catalog_idx ON vehicle_assets(catalog_id);`,
  /* Per-user RWA identifiers («ملک ۱», «خودرو ۱») — mirrors drizzle/0024. */
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS user_seq integer;`,
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS user_seq integer;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS real_estate_properties_user_seq_unique ON real_estate_properties(user_id, user_seq);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vehicle_assets_user_seq_unique ON vehicle_assets(user_id, user_seq);`,

  `CREATE TABLE IF NOT EXISTS rwa_ownership_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    user_id uuid REFERENCES users(id),
    ownership_percentage numeric(5,2) NOT NULL DEFAULT 100,
    ownership_type text NOT NULL DEFAULT 'full',
    acquisition_date date NOT NULL,
    acquisition_price_irr numeric(38,18),
    acquisition_price_usd numeric(38,18),
    acquisition_currency_id uuid REFERENCES currencies(id),
    debt_id uuid REFERENCES debts(id) ON DELETE SET NULL,
    is_active boolean NOT NULL DEFAULT true,
    notes text
  );`,
  `CREATE INDEX IF NOT EXISTS rwa_ownership_asset_idx ON rwa_ownership_records(asset_id);`,
  `CREATE INDEX IF NOT EXISTS rwa_ownership_user_idx ON rwa_ownership_records(user_id);`,

  `CREATE TABLE IF NOT EXISTS rwa_valuation_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    valuation_date date NOT NULL,
    price_irr numeric(38,18),
    price_usd numeric(38,18),
    price_base numeric(38,18),
    currency_id uuid REFERENCES currencies(id),
    valuation_source text NOT NULL DEFAULT 'manual',
    appraiser text,
    note text,
    CONSTRAINT rwa_valuation_user_asset_date_source_uq UNIQUE (user_id, asset_id, valuation_date, valuation_source)
  );`,
  `ALTER TABLE rwa_valuation_events ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE rwa_valuation_events DROP CONSTRAINT IF EXISTS rwa_valuation_events_source_id_fkey;`,
  `ALTER TABLE rwa_valuation_events DROP CONSTRAINT IF EXISTS rwa_valuation_asset_date_source_uq;`,
  `DROP INDEX IF EXISTS rwa_valuation_asset_date_source_uq;`,
  `CREATE INDEX IF NOT EXISTS rwa_valuation_asset_date_idx ON rwa_valuation_events(asset_id, valuation_date);`,
  `CREATE INDEX IF NOT EXISTS rwa_valuation_user_idx ON rwa_valuation_events(user_id);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS rwa_valuation_user_asset_date_source_uq ON rwa_valuation_events(user_id, asset_id, valuation_date, valuation_source);`,
  // Safely assign only unambiguous legacy valuation rows. Ambiguous/ownerless
  // rows remain NULL and are not visible to authenticated tenants.
  `UPDATE rwa_valuation_events v
     SET user_id = o.user_id
    FROM rwa_ownership_records o
   WHERE v.user_id IS NULL
     AND o.asset_id = v.asset_id
     AND o.user_id IS NOT NULL
     AND o.is_active = true
     AND 1 = (SELECT count(DISTINCT o2.user_id) FROM rwa_ownership_records o2 WHERE o2.asset_id = v.asset_id AND o2.user_id IS NOT NULL);`,

  /* CoinGecko identity catalog — current prices are never persisted here. */
  `CREATE TABLE IF NOT EXISTS coingecko_asset_catalog (
    coingecko_id text PRIMARY KEY,
    symbol text NOT NULL,
    name text NOT NULL,
    logo_url text NOT NULL,
    market_cap_rank integer,
    kind text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    synced_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS coingecko_catalog_symbol_idx ON coingecko_asset_catalog(symbol);`,
  `CREATE INDEX IF NOT EXISTS coingecko_catalog_kind_rank_idx ON coingecko_asset_catalog(kind, market_cap_rank);`,

  /*
   * Last-known CoinGecko market price cache (additive price resilience).
   * Market-level public price data only — no user or accounting rows. Used by
   * the valuation/picker layer to show a "stale" last-known price instead of
   * "unavailable" when the live CoinGecko request fails or is rate-limited.
   */
  `CREATE TABLE IF NOT EXISTS coingecko_price_cache (
    coingecko_id text PRIMARY KEY,
    price_usd text NOT NULL,
    observed_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS coingecko_price_cache_updated_idx ON coingecko_price_cache(updated_at);`,
  // 0052 — reference prices (gold, coins, currencies, commodities, TSE) and the
  // shared per-source lease/quota state. Public market data only.
  `CREATE TABLE IF NOT EXISTS market_reference_quotes (
    source text NOT NULL,
    ref text NOT NULL,
    instrument_id text NOT NULL,
    price numeric(38,18) NOT NULL,
    currency text NOT NULL,
    quantity_unit text NOT NULL,
    source_unit_quantity text NOT NULL DEFAULT '1',
    basis text NOT NULL,
    observed_at timestamptz NOT NULL,
    observed_at_inferred boolean NOT NULL DEFAULT false,
    fetched_at timestamptz NOT NULL,
    extra jsonb,
    CONSTRAINT market_reference_quotes_source_ref_pk PRIMARY KEY (source, ref)
  );`,
  `CREATE INDEX IF NOT EXISTS market_reference_quotes_source_idx ON market_reference_quotes(source);`,
  `CREATE TABLE IF NOT EXISTS market_source_status (
    source text PRIMARY KEY,
    lease_until timestamptz,
    last_attempt_at timestamptz,
    last_success_at timestamptz,
    last_error_at timestamptz,
    last_error_code text,
    consecutive_failures integer NOT NULL DEFAULT 0,
    backoff_until timestamptz,
    quota_day text,
    requests_today integer NOT NULL DEFAULT 0,
    quota_exhausted_until timestamptz,
    last_quote_count integer,
    last_rejected_count integer
  );`,

  /* Commodities Domain — Dynamic Price Tracking & Inflation Analytics — Isolated, No FK to Financial Core
     0012 tenancy: user_id NULL = shared/global row (legacy + suggested catalog),
     set = owned by one tenant. Legacy UNIQUE(name) replaced by partial uniques. */
  `CREATE TABLE IF NOT EXISTS commodity_categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `ALTER TABLE commodity_categories ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE commodity_categories DROP CONSTRAINT IF EXISTS commodity_categories_name_unique;`,
  `ALTER TABLE commodity_categories DROP CONSTRAINT IF EXISTS commodity_categories_name_key;`,
  `DROP INDEX IF EXISTS commodity_categories_name_unique;`,
  `CREATE INDEX IF NOT EXISTS commodity_categories_name_idx ON commodity_categories(name);`,
  `CREATE INDEX IF NOT EXISTS commodity_categories_user_idx ON commodity_categories(user_id);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS commodity_categories_shared_name_uq ON commodity_categories(name) WHERE user_id IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS commodity_categories_user_name_uq ON commodity_categories(user_id, name) WHERE user_id IS NOT NULL;`,

  `CREATE TABLE IF NOT EXISTS commodity_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    name text NOT NULL,
    category_id uuid REFERENCES commodity_categories(id) ON DELETE SET NULL,
    default_unit text NOT NULL DEFAULT 'piece',
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `ALTER TABLE commodity_items ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE commodity_items ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;`,
  `ALTER TABLE commodity_items ADD COLUMN IF NOT EXISTS household_weight numeric(38,18);`,
  `ALTER TABLE commodity_items ADD COLUMN IF NOT EXISTS sort_order integer;`,
  `ALTER TABLE commodity_items DROP CONSTRAINT IF EXISTS commodity_items_name_unique;`,
  `ALTER TABLE commodity_items DROP CONSTRAINT IF EXISTS commodity_items_name_key;`,
  `DROP INDEX IF EXISTS commodity_items_name_unique;`,
  `CREATE INDEX IF NOT EXISTS commodity_items_name_idx ON commodity_items(name);`,
  `CREATE INDEX IF NOT EXISTS commodity_items_category_idx ON commodity_items(category_id);`,
  `CREATE INDEX IF NOT EXISTS commodity_items_user_idx ON commodity_items(user_id);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS commodity_items_shared_name_uq ON commodity_items(name) WHERE user_id IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS commodity_items_user_name_uq ON commodity_items(user_id, name) WHERE user_id IS NOT NULL;`,

  `CREATE TABLE IF NOT EXISTS commodity_price_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    commodity_id uuid NOT NULL REFERENCES commodity_items(id) ON DELETE CASCADE,
    unit_price numeric(38,18) NOT NULL,
    unit text NOT NULL DEFAULT 'piece',
    quantity numeric(38,18) NOT NULL DEFAULT 1,
    total_amount numeric(38,18) NOT NULL,
    purchased_at timestamptz NOT NULL DEFAULT now(),
    merchant_name text,
    region text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `ALTER TABLE commodity_price_records ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE commodity_price_records ADD COLUMN IF NOT EXISTS region text;`,
  `CREATE INDEX IF NOT EXISTS commodity_price_commodity_idx ON commodity_price_records(commodity_id);`,
  `CREATE INDEX IF NOT EXISTS commodity_price_purchased_idx ON commodity_price_records(purchased_at);`,
  `CREATE INDEX IF NOT EXISTS commodity_price_merchant_idx ON commodity_price_records(merchant_name);`,
  `CREATE INDEX IF NOT EXISTS commodity_price_user_idx ON commodity_price_records(user_id);`,

  /* FX Engine & Display Layer (Phase 2.6) — valuation reference data only */
  `CREATE TABLE IF NOT EXISTS exchange_rates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    base_currency text NOT NULL,
    quote_currency text NOT NULL,
    rate numeric(38,18) NOT NULL,
    source text NOT NULL DEFAULT 'manual',
    effective_date date NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS exchange_rates_pair_date_unique ON exchange_rates(base_currency, quote_currency, effective_date);`,

  /* External Market Data Provider Layer (Phase 2.7) — reference data only, no ledger FK */

  // ───────────── Auth & Per-User FX (new) ─────────────
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS username text UNIQUE;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS email text UNIQUE;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash text;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id text UNIQUE;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);`,
  `CREATE INDEX IF NOT EXISTS sessions_token_idx ON sessions(token);`,
  `CREATE TABLE IF NOT EXISTS user_fx_settings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    current_rate numeric(38,18) NOT NULL,
    last_updated_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz
  );`,
  `CREATE INDEX IF NOT EXISTS user_fx_settings_user_idx ON user_fx_settings(user_id);`,
  // Per-user UI preferences — Global Pro Mode toggle (Directive §2).
  // One row per user; default is the SIMPLE (non-accounting) view.
  `CREATE TABLE IF NOT EXISTS user_preferences (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    pro_mode boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS user_preferences_user_idx ON user_preferences(user_id);`,

  // ───────────── STAGE 2: Multi-User Financial Data Isolation ─────────────
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE lots ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE wallets ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE goals ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE budgets ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE planned_transactions ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,
  // Phase 3 — Debt/Installment contractual Toman amount (additive; nullable).
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS principal_toman numeric(38,18);`,
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS principal_usd_created numeric(38,18);`,
  `ALTER TABLE installments ADD COLUMN IF NOT EXISTS amount_toman numeric(38,18);`,
  `ALTER TABLE installments ADD COLUMN IF NOT EXISTS amount_usd_created numeric(38,18);`,
  `ALTER TABLE installments ADD COLUMN IF NOT EXISTS paid_toman numeric(38,18);`,
  `ALTER TABLE installments ADD COLUMN IF NOT EXISTS paid_usd numeric(38,18);`,
  `ALTER TABLE installments ADD COLUMN IF NOT EXISTS paid_fx_rate numeric(38,18);`,
  // Phase 6 — creation-time FX snapshot for a PENDING installment (additive;
  // nullable). Historical: it is never rewritten by a later rate.
  `ALTER TABLE installments ADD COLUMN IF NOT EXISTS original_fx_rate numeric(38,18);`,
  `ALTER TABLE installments ADD COLUMN IF NOT EXISTS original_fx_rate_captured_at timestamptz;`,
  // Deterministic, non-destructive backfill: the creation rate is recovered
  // from the two frozen creation-time figures already stored on the row
  // (amount_toman ÷ amount_usd_created). The CURRENT rate is never used, and
  // rows that already carry a value are left untouched.
  `UPDATE installments
     SET original_fx_rate = amount_toman / amount_usd_created,
         original_fx_rate_captured_at = created_at
   WHERE original_fx_rate IS NULL
     AND amount_toman IS NOT NULL
     AND amount_usd_created IS NOT NULL
     AND amount_usd_created > 0;`,
  // ── تعهدات مالی — direction + schedule provenance (additive) ──────────
  // `direction` is what separates «بدهی من» (payable) from «طلب من»
  // (receivable). It defaults to 'payable' because every row that exists
  // predates the receivable model and was, by construction, money owed BY the
  // user — «بدهی‌ها» could record nothing else. The column is the sign of the
  // cash leg at settlement, not a caption; see features/planning/obligations.
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'payable';`,
  // How the due dates were produced ('once' | 'recurring' | 'custom') and, for
  // a recurring schedule, its cadence in months. AUDIT/UX metadata only — the
  // due dates in `installments.due_date` stay the source of truth. They exist
  // because «هر ۳ ماه» cannot be told apart from a custom schedule whose gaps
  // happen to be 3 months once the dates are written.
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS schedule_kind text;`,
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS schedule_interval_months integer;`,
  // Records what the OLD generator actually did (firstDueDate + N months), so
  // existing schedules describe themselves truthfully. No due date is changed.
  `UPDATE debts d
      SET schedule_kind = 'recurring',
          schedule_interval_months = 1
    WHERE d.schedule_kind IS NULL
      AND EXISTS (SELECT 1 FROM installments i WHERE i.debt_id = d.id);`,
  `CREATE INDEX IF NOT EXISTS debts_user_direction_idx ON debts(user_id, direction);`,
  `CREATE INDEX IF NOT EXISTS installments_debt_seq_idx ON installments(debt_id, seq);`,
  `ALTER TABLE snapshots ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;`,

  // Convert leftover global UNIQUE(code) to per-tenant UNIQUE(user_id, code).
  // Production Neon names the drizzle `.unique()` leftover `accounts_code_unique`;
  // raw SQL `code text UNIQUE` names it `accounts_code_key`. Drop both forms
  // (constraint and standalone index) so a second tenant can insert 1000.
  `ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_code_key;`,
  `ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_code_unique;`,
  `DROP INDEX IF EXISTS accounts_code_key;`,
  `DROP INDEX IF EXISTS accounts_code_unique;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS accounts_user_code_uq ON accounts(user_id, code);`,
  `ALTER TABLE snapshots DROP CONSTRAINT IF EXISTS snapshots_as_of_key;`,
  `ALTER TABLE snapshots DROP CONSTRAINT IF EXISTS snapshots_asof_uq;`,
  `DROP INDEX IF EXISTS snapshots_asof_uq;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS snapshots_user_asof_uq ON snapshots(user_id, as_of);`,

  // Create indexes for per-user queries
  `CREATE INDEX IF NOT EXISTS accounts_user_idx ON accounts(user_id);`,
  `CREATE INDEX IF NOT EXISTS accounts_user_type_idx ON accounts(user_id, type);`,
  `CREATE INDEX IF NOT EXISTS entries_user_idx ON journal_entries(user_id);`,
  `CREATE INDEX IF NOT EXISTS entries_user_date_idx ON journal_entries(user_id, entry_date);`,
  `CREATE INDEX IF NOT EXISTS lots_user_idx ON lots(user_id);`,
  `CREATE INDEX IF NOT EXISTS lots_user_asset_idx ON lots(user_id, asset_id);`,
  `CREATE INDEX IF NOT EXISTS wallets_user_idx ON wallets(user_id);`,
  `CREATE INDEX IF NOT EXISTS goals_user_idx ON goals(user_id);`,
  `CREATE INDEX IF NOT EXISTS events_user_idx ON events(user_id);`,
  `CREATE INDEX IF NOT EXISTS budgets_user_idx ON budgets(user_id);`,
  `CREATE INDEX IF NOT EXISTS planned_user_idx ON planned_transactions(user_id);`,
  `CREATE INDEX IF NOT EXISTS debts_user_idx ON debts(user_id);`,
  `CREATE INDEX IF NOT EXISTS snapshots_user_idx ON snapshots(user_id);`,

  // ───────────── STAGE 3: Idempotency & Concurrency Safety ─────────────
  `ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS idempotency_key text;`,
  `ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS idempotency_hash text;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS journal_entries_user_idemp_uq ON journal_entries(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;`,

  // ───────────── STAGE 4: Audit Trail, Validation & Data Integrity ─────────────
  `ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE SET NULL;`,
  `ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS result text NOT NULL DEFAULT 'SUCCESS';`,
  `ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS request_id text;`,
  `ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS before_data text;`,
  `ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS after_data text;`,
  `ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS metadata text;`,
  `CREATE INDEX IF NOT EXISTS audit_log_user_idx ON audit_log(user_id);`,
  `CREATE INDEX IF NOT EXISTS audit_log_action_idx ON audit_log(action);`,
  `CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log(created_at);`,

  // ───────────── STAGE 5: Hierarchical Expense Category System ─────────────
  // Standard, extensible classification of expense entries (Parent-Child).
  // System catalog rows are shared (user_id NULL); users can add their own
  // sub-categories. Journal entries gain an OPTIONAL category_id reporting
  // dimension — the double-entry ledger is untouched by classification.
  `CREATE TABLE IF NOT EXISTS expense_categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    deleted_at timestamptz,
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    code text NOT NULL,
    name text NOT NULL,
    name_en text,
    parent_id uuid,
    level integer NOT NULL DEFAULT 0,
    sort_order integer NOT NULL DEFAULT 0,
    nature text NOT NULL DEFAULT 'cash',
    description text,
    is_system boolean NOT NULL DEFAULT true,
    is_active boolean NOT NULL DEFAULT true
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS expense_categories_user_code_uq ON expense_categories(user_id, code);`,
  `CREATE INDEX IF NOT EXISTS expense_categories_parent_idx ON expense_categories(parent_id);`,
  `CREATE INDEX IF NOT EXISTS expense_categories_user_idx ON expense_categories(user_id);`,
  `ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES expense_categories(id) ON DELETE SET NULL;`,
  /* Income redesign — mirrors drizzle/0027. */
  `ALTER TABLE expense_categories ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'expense';`,
  `CREATE INDEX IF NOT EXISTS expense_categories_kind_idx ON expense_categories(kind);`,
  `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS occupations text;`,
  `ALTER TABLE planned_transactions ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES expense_categories(id) ON DELETE SET NULL;`,
  `ALTER TABLE planned_transactions ADD COLUMN IF NOT EXISTS amount_native numeric(38,18);`,
  `ALTER TABLE planned_transactions ADD COLUMN IF NOT EXISTS day_of_month integer;`,
  `CREATE INDEX IF NOT EXISTS entries_category_idx ON journal_entries(category_id);`,

  // ───────────── FINAL SECURITY REMEDIATION: Portfolio Snapshot Isolation & Role Default ─────────────
  // Migrate portfolio_snapshots from single-date unique to (user_id, snapshot_date)
  `ALTER TABLE portfolio_snapshots DROP CONSTRAINT IF EXISTS portfolio_snapshots_snapshot_date_key;`,
  `ALTER TABLE portfolio_snapshots DROP CONSTRAINT IF EXISTS portfolio_snapshots_asof_uq;`,
  `DROP INDEX IF EXISTS portfolio_snapshots_snapshot_date_key;`,
  `DROP INDEX IF EXISTS portfolio_snapshots_asof_uq_old;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS portfolio_snapshots_asof_uq ON portfolio_snapshots(user_id, snapshot_date);`,
  // Portfolio valuations: ensure per-user isolation
  `CREATE UNIQUE INDEX IF NOT EXISTS portfolio_valuations_user_asset_date_uq ON portfolio_valuations(user_id, asset_id, valuation_date);`,
  // Role default: change DB default from owner to user (existing rows untouched)
  `ALTER TABLE users ALTER COLUMN role SET DEFAULT 'user';`,

  /*
   * Legacy Market Data retirement (non-destructive production migration).
   *
   * Active names disappear from the runtime schema, but any production rows
   * are retained under explicit *_archive names. Row counts are emitted as
   * PostgreSQL NOTICEs before rename. No accounting table is included here.
   */
  `DO $$
   BEGIN
     IF to_regclass('public.valuation_events') IS NOT NULL THEN
       ALTER TABLE valuation_events DROP CONSTRAINT IF EXISTS valuation_events_source_id_fkey;
     END IF;
   END $$;`,
  `DO $$
   DECLARE
     source_name text;
     archive_name text;
     row_count bigint;
     legacy_names text[] := ARRAY[
       'market_prices',
       'market_snapshots',
       'market_price_sources',
       'coingecko_asset_mappings',
       'valuation_sources',
       'valuation_events',
       'external_price_history',
       'asset_provider_mappings',
       'external_providers',
       'wallet_observations',
       'user_display_preferences',
       'asset_networks',
       'asset_token_metadata',
       'import_records',
       'import_jobs'
     ];
   BEGIN
     FOREACH source_name IN ARRAY legacy_names LOOP
       archive_name := 'legacy_' || source_name || '_archive';
       IF to_regclass('public.' || source_name) IS NOT NULL
          AND to_regclass('public.' || archive_name) IS NULL THEN
         EXECUTE format('SELECT count(*) FROM %I', source_name) INTO row_count;
         RAISE NOTICE 'PWOS legacy market retirement: table=%, rows=%, action=archive', source_name, row_count;
         EXECUTE format('ALTER TABLE %I RENAME TO %I', source_name, archive_name);
       END IF;
     END LOOP;
   END $$;`,
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS bank_details_encrypted text;`,
  `ALTER TABLE lots ADD COLUMN IF NOT EXISTS purchase_fx_rate numeric(38,18);`,
];

/**
 * Transient network/connection failures (socket reset mid-query, serverless
 * cold starts, admin shutdowns). Drizzle wraps driver errors, so the real
 * code usually lives on `err.cause`. All schema statements are idempotent
 * (IF NOT EXISTS), so retrying them is safe.
 */
const TRANSIENT_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "08000", // connection_exception
  "08001", // sqlclient_unable_to_establish_sqlconnection
  "08003", // connection_does_not_exist
  "08006", // connection_failure
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now
]);

function isTransientDbError(err: unknown): boolean {
  const seen = new Set<unknown>();
  let cur: unknown = err;
  while (cur && typeof cur === "object" && !seen.has(cur)) {
    seen.add(cur);
    const e = cur as { code?: string; errno?: string; message?: string; cause?: unknown };
    if (e.code && TRANSIENT_CODES.has(String(e.code))) return true;
    if (e.errno && TRANSIENT_CODES.has(String(e.errno))) return true;
    if (e.message && /connection (terminated|reset|refused)|socket hang up|read econnreset/i.test(e.message)) {
      return true;
    }
    cur = e.cause;
  }
  return false;
}

/**
 * Walk the `.cause` chain (Drizzle wraps driver errors in a generic
 * "Failed query: …" error) and return the deepest, most specific error —
 * that is what actually tells you WHY the query failed (connection refused,
 * missing database, auth failure, …).
 */
export function rootCauseOf(err: unknown): { message: string; code?: string } {
  const seen = new Set<unknown>();
  let cur: unknown = err;
  let last: { message?: string; code?: string } = {};
  while (cur && typeof cur === "object" && !seen.has(cur)) {
    seen.add(cur);
    const e = cur as { message?: string; code?: string; errno?: string; cause?: unknown };
    last = { message: e.message ?? last.message, code: e.code ?? e.errno ?? last.code };
    cur = e.cause;
  }
  return { message: last.message ?? String(err), code: last.code };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const MAX_ATTEMPTS = 5;

/** سپرده‌ها — see src/db/schema.ts `deposits`; mirrors drizzle/0043. */
const DEPOSIT_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS deposits (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   kind text NOT NULL CHECK (kind IN ('bank','fund')),
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
   institution text CHECK (char_length(institution) <= 80),
   account_id uuid NOT NULL REFERENCES accounts(id),
   payout_account_id uuid NOT NULL REFERENCES accounts(id),
   principal_toman numeric(38,18) NOT NULL CHECK (principal_toman > 0),
   annual_rate numeric(7,4) NOT NULL CHECK (annual_rate > 0 AND annual_rate <= 100),
   start_date date NOT NULL,
   maturity_date date CHECK (maturity_date IS NULL OR maturity_date > start_date),
   status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
   closed_at timestamptz,
   note text CHECK (char_length(note) <= 500)
  );`,
  `CREATE INDEX IF NOT EXISTS deposits_user_idx ON deposits(user_id, status);`,
  `ALTER TABLE planned_transactions ADD COLUMN IF NOT EXISTS deposit_id uuid REFERENCES deposits(id) ON DELETE SET NULL;`,
  `ALTER TABLE deposits ADD COLUMN IF NOT EXISTS restricts_account_balance boolean NOT NULL DEFAULT false;`,
];

/** تطبیق موجودی — see src/db/schema.ts `balanceCheckpoints`; mirrors drizzle/0044. */
const BALANCE_CHECKPOINT_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS balance_checkpoints (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
   as_of date NOT NULL,
   observed_at timestamptz NOT NULL,
   balance numeric(38,18) NOT NULL,
   source text NOT NULL CHECK (source IN ('sms','manual')),
   entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
   resolution_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL
  );`,
  `CREATE INDEX IF NOT EXISTS balance_checkpoints_account_idx ON balance_checkpoints(user_id, account_id, as_of, observed_at);`,
  `CREATE TABLE IF NOT EXISTS trading_account_marks (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
   as_of date NOT NULL,
   account_value numeric(38,18) NOT NULL,
   unrealized_pnl numeric(38,18) NOT NULL,
   source text NOT NULL,
   entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL
  );`,
  `CREATE INDEX IF NOT EXISTS trading_account_marks_account_idx ON trading_account_marks(user_id, account_id, created_at);`,
  `CREATE TABLE IF NOT EXISTS trading_account_links (
   account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   venue text NOT NULL,
   address_enc text NOT NULL,
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz
  );`,
  `ALTER TABLE trading_account_links DROP CONSTRAINT IF EXISTS trading_account_links_venue_check;`,
  `ALTER TABLE trading_account_marks DROP CONSTRAINT IF EXISTS trading_account_marks_source_check;`,
];

/** بیمه‌نامه‌ها — see src/db/schema.ts `insurancePolicies`; mirrors drizzle/0045. */
const INSURANCE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS insurance_policies (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   kind text NOT NULL CHECK (kind IN ('third_party','car_body','fire','life','health','travel','liability','other')),
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
   insurer text CHECK (char_length(insurer) <= 80),
   policy_number text CHECK (char_length(policy_number) <= 60),
   start_date date NOT NULL,
   end_date date CHECK (end_date IS NULL OR end_date > start_date),
   premium_toman numeric(38,18) NOT NULL CHECK (premium_toman > 0),
   premium_frequency text NOT NULL CHECK (premium_frequency IN ('once','monthly','quarterly','annual')),
   pay_account_id uuid NOT NULL REFERENCES accounts(id),
   coverage_toman numeric(38,18) CHECK (coverage_toman IS NULL OR coverage_toman > 0),
   insured_property_id uuid REFERENCES real_estate_properties(id) ON DELETE SET NULL,
   insured_vehicle_id uuid REFERENCES vehicle_assets(id) ON DELETE SET NULL,
   savings_account_id uuid REFERENCES accounts(id),
   status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','renewed','cancelled')),
   renewed_from_id uuid REFERENCES insurance_policies(id) ON DELETE SET NULL,
   closed_at timestamptz,
   note text CHECK (char_length(note) <= 500)
  );`,
  `CREATE INDEX IF NOT EXISTS insurance_policies_user_idx ON insurance_policies(user_id, status);`,
  `ALTER TABLE planned_transactions ADD COLUMN IF NOT EXISTS insurance_policy_id uuid REFERENCES insurance_policies(id) ON DELETE SET NULL;`,
];

/** میان‌برهای ثبت — see src/db/schema.ts `transactionTemplates`; mirrors drizzle/0046. */
const TEMPLATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS transaction_templates (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 40),
   type text NOT NULL CHECK (type IN ('expense','income','transfer')),
   account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
   counter_account_id uuid REFERENCES accounts(id) ON DELETE CASCADE,
   category_id uuid REFERENCES expense_categories(id) ON DELETE SET NULL,
   amount_toman numeric(38,18) CHECK (amount_toman IS NULL OR amount_toman > 0),
   description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 200),
   tags text CHECK (char_length(tags) <= 200)
  );`,
  `CREATE INDEX IF NOT EXISTS transaction_templates_user_idx ON transaction_templates(user_id, created_at);`,
];

/** خودرو: هزینه‌ها و سررسیدها — see src/db/schema.ts `vehicleDueDates`; mirrors drizzle/0047. */
const VEHICLE_DUE_STATEMENTS = [
  `ALTER TABLE vehicle_assets ADD COLUMN IF NOT EXISTS expense_tag text;`,
  // mirrors drizzle/0048
  `ALTER TABLE real_estate_properties ADD COLUMN IF NOT EXISTS expense_tag text;`,
  // mirrors drizzle/0049
  `ALTER TABLE budgets ADD COLUMN IF NOT EXISTS tag text;`,
  // mirrors drizzle/0050
  `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS tour_seen_at timestamptz;`,
  // mirrors drizzle/0051
  `ALTER TABLE insurance_policies ADD COLUMN IF NOT EXISTS debt_id uuid REFERENCES debts(id) ON DELETE SET NULL;`,
  `ALTER TABLE insurance_policies ALTER COLUMN pay_account_id DROP NOT NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS insurance_policies_debt_active_idx ON insurance_policies(debt_id) WHERE debt_id IS NOT NULL AND status = 'active';`,
  `CREATE TABLE IF NOT EXISTS vehicle_due_dates (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   vehicle_id uuid NOT NULL REFERENCES vehicle_assets(id) ON DELETE CASCADE,
   kind text NOT NULL CHECK (kind IN ('inspection','toll','service','other')),
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
   due_date date NOT NULL,
   repeat_months integer CHECK (repeat_months IS NULL OR repeat_months BETWEEN 1 AND 60),
   status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','cancelled')),
   done_at timestamptz
  );`,
  `CREATE INDEX IF NOT EXISTS vehicle_due_dates_user_idx ON vehicle_due_dates(user_id, status, due_date);`,
];

/** دفتر چک — see src/db/schema.ts `cheques`; mirrors drizzle/0041. */
const CHEQUE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS cheques (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   direction text NOT NULL CHECK (direction IN ('issued','received')),
   counterparty text NOT NULL CHECK (char_length(counterparty) BETWEEN 1 AND 120),
   amount_toman numeric(38,18) NOT NULL CHECK (amount_toman > 0),
   due_date date NOT NULL,
   account_id uuid REFERENCES accounts(id),
   sayad_id text CHECK (sayad_id ~ '^[0-9]{16}$'),
   serial text CHECK (char_length(serial) <= 40),
   bank_name text CHECK (char_length(bank_name) <= 60),
   installment_id uuid REFERENCES installments(id) ON DELETE SET NULL,
   note text CHECK (char_length(note) <= 500),
   status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','cleared','bounced','cancelled')),
   status_changed_at timestamptz,
   cleared_entry_id uuid REFERENCES journal_entries(id)
  );`,
  `CREATE INDEX IF NOT EXISTS cheques_user_due_idx ON cheques(user_id, status, due_date);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS cheques_user_sayad_uq ON cheques(user_id, sayad_id) WHERE sayad_id IS NOT NULL;`,
];

/** سوابق پیش از توازن — see src/db/schema.ts `historyRecords`; mirrors drizzle/0053. */
const HISTORY_RECORD_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS history_records (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   occurred_on date NOT NULL,
   kind text NOT NULL CHECK (kind IN ('expense','income','transfer','buy','sell','borrow','repay','other')),
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
   amount numeric(38,18) NOT NULL CHECK (amount > 0),
   unit text NOT NULL DEFAULT 'IRT' CHECK (unit IN ('IRT','USD','USDT','EUR','GOLD','COIN')),
   counterparty text CHECK (char_length(counterparty) <= 120),
   account_label text CHECK (char_length(account_label) <= 120),
   note text CHECK (char_length(note) <= 500)
  );`,
  `CREATE INDEX IF NOT EXISTS history_records_user_date_idx ON history_records(user_id, occurred_on);`,
];

/** ریز اقلام بودجه — see src/db/schema.ts `budgetItems`; mirrors drizzle/0054. */
const BUDGET_ITEM_STATEMENTS = [
  `ALTER TABLE budgets ADD COLUMN IF NOT EXISTS template text;`,
  `CREATE TABLE IF NOT EXISTS budget_items (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   budget_id uuid NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 60),
   amount_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (amount_toman >= 0),
   tag text NOT NULL CHECK (char_length(tag) BETWEEN 1 AND 32),
   sort integer NOT NULL DEFAULT 0
  );`,
  `CREATE INDEX IF NOT EXISTS budget_items_budget_idx ON budget_items(budget_id, sort);`,
];

/** funds → goals, obligations → planned_transactions — mirrors drizzle/0057. */
const MERGE_PLANNING_STATEMENTS = [
  `ALTER TABLE public.goals ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'goal';`,
  `DO $$ BEGIN
 IF to_regclass('public.funds') IS NOT NULL THEN
  INSERT INTO public.goals (id, created_at, updated_at, deleted_at, user_id, name, description, target_base, fund_account_id, kind)
  SELECT id, created_at, updated_at, deleted_at, user_id, name, note, target_base, account_id,
         CASE WHEN kind IN ('emergency','reserve','family_support') THEN kind ELSE 'reserve' END
  FROM public.funds
  ON CONFLICT (id) DO NOTHING;
  DROP TABLE public.funds;
 END IF;
END $$;`,
  `DO $$ BEGIN
 IF to_regclass('public.obligations') IS NOT NULL THEN
  INSERT INTO public.planned_transactions (id, created_at, updated_at, deleted_at, user_id, title, planned_date, direction, amount_base, recurrence, status, note)
  SELECT id, created_at, updated_at, deleted_at, user_id, title, due_date, 'outflow', amount_base,
         CASE WHEN recurrence IN ('monthly','yearly') THEN recurrence ELSE 'none' END,
         CASE WHEN status = 'pending' THEN 'pending' WHEN status = 'cancelled' THEN 'cancelled' ELSE 'executed' END,
         note
  FROM public.obligations
  ON CONFLICT (id) DO NOTHING;
  DROP TABLE public.obligations;
 END IF;
END $$;`,
];

/** Cheque → event, undated inflation — mirrors drizzle/0058. */
const CHEQUE_EVENT_STATEMENTS = [
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES events(id) ON DELETE SET NULL;`,
  `CREATE INDEX IF NOT EXISTS cheques_event_idx ON cheques(event_id) WHERE event_id IS NOT NULL;`,
  `ALTER TABLE undated_obligations ADD COLUMN IF NOT EXISTS start_date date;`,
  `ALTER TABLE undated_obligations ADD COLUMN IF NOT EXISTS inflation_pct numeric(6,2) CHECK (inflation_pct IS NULL OR (inflation_pct >= 0 AND inflation_pct <= 200));`,
];

/** «از این پول خرج می‌کنم» — mirrors drizzle/0059. */
const SPEND_FROM_STATEMENTS = [`ALTER TABLE accounts ADD COLUMN IF NOT EXISTS spend_from boolean NOT NULL DEFAULT false;`];

/** Planning links — see drizzle/0056. */
const PLANNING_LINK_STATEMENTS = [
  `ALTER TABLE budgets ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES events(id) ON DELETE SET NULL;`,
  `CREATE INDEX IF NOT EXISTS budgets_event_idx ON budgets(event_id) WHERE event_id IS NOT NULL;`,
  `CREATE TABLE IF NOT EXISTS undated_obligations (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   deleted_at timestamptz,
   user_id uuid REFERENCES users(id) ON DELETE CASCADE,
   direction text NOT NULL DEFAULT 'payable' CHECK (direction IN ('payable','receivable')),
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
   unit text NOT NULL CHECK (unit IN ('toman','EMAMI','BAHAR','NIM','ROB')),
   quantity numeric(38,18) NOT NULL CHECK (quantity > 0),
   note text CHECK (char_length(note) <= 300)
  );`,
  `CREATE INDEX IF NOT EXISTS undated_obligations_user_idx ON undated_obligations(user_id);`,
];

/**
 * Best-effort hardening statements. They are applied when the database
 * supports them and silently skipped otherwise — never fatal for boot.
 *
 * Vehicle valuation snapshots are IMMUTABLE by contract (application layer)
 * and, where the engine allows it, by a database trigger as a second line of
 * defence: a stored snapshot can never be rewritten by an FX-rate change.
 */
/*
 * Lookup and foreign-key indexes that the migrations create and this file did
 * not.
 *
 * `schema.ts` is the source of truth; `drizzle/*.sql` is generated from it and
 * is what production runs. This file is a hand-maintained second
 * implementation of the same schema, used to stand a database up quickly for
 * tests — and hand-maintained mirrors drift. A comparison of the two, index by
 * index and column by column, found 57 that production has and tests did not,
 * on exactly the tables the ledger reads hardest: postings(entry_id),
 * postings(account_id, entry_id), journal_entries(entry_date),
 * journal_entries(type), lots(asset_id, opened_at), installments(due_date,
 * status).
 *
 * That gap matters most where it is least visible. The suite contains query
 * -shape tests — N+1 elimination, page-size capping — that were passing
 * against a schema missing the very indexes those queries are written for, so
 * they could not have observed a plan regression in production.
 *
 * Names match the generated migrations exactly, so a database built either way
 * is the same database. tests/schema-drift.test.ts now fails if the two ever
 * separate again.
 */
const PARITY_INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS accounts_asset_idx ON public.accounts USING btree (asset_id);`,
  `CREATE INDEX IF NOT EXISTS accounts_type_idx ON public.accounts USING btree (type);`,
  `CREATE INDEX IF NOT EXISTS accounts_wallet_id_fk_idx ON public.accounts USING btree (wallet_id);`,
  `CREATE INDEX IF NOT EXISTS analytics_runs_user_id_fk_idx ON public.analytics_runs USING btree (user_id);`,
  `CREATE INDEX IF NOT EXISTS asset_performance_analysis_asset_id_fk_idx ON public.asset_performance_analysis USING btree (asset_id);`,
  `CREATE INDEX IF NOT EXISTS asset_performance_analysis_user_id_fk_idx ON public.asset_performance_analysis USING btree (user_id);`,
  `CREATE INDEX IF NOT EXISTS asset_performance_asset_id_fk_idx ON public.asset_performance USING btree (asset_id);`,
  `CREATE INDEX IF NOT EXISTS assets_class_idx ON public.assets USING btree (class_id);`,
  `CREATE INDEX IF NOT EXISTS assets_currency_id_fk_idx ON public.assets USING btree (currency_id);`,
  `CREATE INDEX IF NOT EXISTS assets_network_id_fk_idx ON public.assets USING btree (network_id);`,
  `CREATE INDEX IF NOT EXISTS benchmark_results_user_id_fk_idx ON public.benchmark_results USING btree (user_id);`,
  `CREATE INDEX IF NOT EXISTS benchmark_snapshots_currency_id_fk_idx ON public.benchmark_snapshots USING btree (currency_id);`,
  `CREATE INDEX IF NOT EXISTS budgets_account_id_fk_idx ON public.budgets USING btree (account_id);`,
  `CREATE INDEX IF NOT EXISTS debts_account_id_fk_idx ON public.debts USING btree (account_id);`,
  `CREATE INDEX IF NOT EXISTS entries_date_idx ON public.journal_entries USING btree (entry_date);`,
  `CREATE INDEX IF NOT EXISTS entries_type_idx ON public.journal_entries USING btree (type);`,
  `CREATE INDEX IF NOT EXISTS event_items_event_id_fk_idx ON public.event_items USING btree (event_id);`,
  `CREATE INDEX IF NOT EXISTS goal_contributions_entry_id_fk_idx ON public.goal_contributions USING btree (entry_id);`,
  `CREATE INDEX IF NOT EXISTS goal_contributions_goal_id_fk_idx ON public.goal_contributions USING btree (goal_id);`,
  `CREATE INDEX IF NOT EXISTS goals_fund_account_id_fk_idx ON public.goals USING btree (fund_account_id);`,
  `CREATE INDEX IF NOT EXISTS installments_debt_id_fk_idx ON public.installments USING btree (debt_id);`,
  `CREATE INDEX IF NOT EXISTS installments_due_idx ON public.installments USING btree (due_date, status);`,
  `CREATE INDEX IF NOT EXISTS installments_paid_entry_id_fk_idx ON public.installments USING btree (paid_entry_id);`,
  `CREATE INDEX IF NOT EXISTS lot_consumptions_entry_id_fk_idx ON public.lot_consumptions USING btree (entry_id);`,
  `CREATE INDEX IF NOT EXISTS lot_consumptions_lot_id_fk_idx ON public.lot_consumptions USING btree (lot_id);`,
  `CREATE INDEX IF NOT EXISTS lots_account_id_fk_idx ON public.lots USING btree (account_id);`,
  `CREATE INDEX IF NOT EXISTS lots_lookup_idx ON public.lots USING btree (asset_id, opened_at);`,
  `CREATE INDEX IF NOT EXISTS lots_open_entry_id_fk_idx ON public.lots USING btree (open_entry_id);`,
  `CREATE INDEX IF NOT EXISTS planned_date_idx ON public.planned_transactions USING btree (planned_date, status);`,
  `CREATE INDEX IF NOT EXISTS planned_transactions_asset_id_fk_idx ON public.planned_transactions USING btree (asset_id);`,
  `CREATE INDEX IF NOT EXISTS planned_transactions_event_id_fk_idx ON public.planned_transactions USING btree (event_id);`,
  `CREATE INDEX IF NOT EXISTS planned_transactions_executed_entry_id_fk_idx ON public.planned_transactions USING btree (executed_entry_id);`,
  `CREATE INDEX IF NOT EXISTS planned_transactions_from_account_id_fk_idx ON public.planned_transactions USING btree (from_account_id);`,
  `CREATE INDEX IF NOT EXISTS planned_transactions_goal_id_fk_idx ON public.planned_transactions USING btree (goal_id);`,
  `CREATE INDEX IF NOT EXISTS planned_transactions_to_account_id_fk_idx ON public.planned_transactions USING btree (to_account_id);`,
  `CREATE INDEX IF NOT EXISTS portfolio_risk_metrics_user_id_fk_idx ON public.portfolio_risk_metrics USING btree (user_id);`,
  `CREATE INDEX IF NOT EXISTS portfolio_snapshots_base_currency_id_fk_idx ON public.portfolio_snapshots USING btree (base_currency_id);`,
  `CREATE INDEX IF NOT EXISTS portfolio_valuations_asset_id_fk_idx ON public.portfolio_valuations USING btree (asset_id);`,
  `CREATE INDEX IF NOT EXISTS portfolio_valuations_date_idx ON public.portfolio_valuations USING btree (valuation_date);`,
  `CREATE INDEX IF NOT EXISTS portfolio_valuations_market_currency_id_fk_idx ON public.portfolio_valuations USING btree (market_currency_id);`,
  `CREATE INDEX IF NOT EXISTS postings_account_idx ON public.postings USING btree (account_id, entry_id);`,
  `CREATE INDEX IF NOT EXISTS postings_asset_idx ON public.postings USING btree (asset_id);`,
  `CREATE INDEX IF NOT EXISTS postings_entry_id_fk_idx ON public.postings USING btree (entry_id);`,
  `CREATE INDEX IF NOT EXISTS real_estate_valuation_snapshots_asset_id_fk_idx ON public.real_estate_valuation_snapshots USING btree (asset_id);`,
  `CREATE INDEX IF NOT EXISTS rwa_ownership_records_acquisition_currency_id_fk_idx ON public.rwa_ownership_records USING btree (acquisition_currency_id);`,
  `CREATE INDEX IF NOT EXISTS rwa_ownership_records_debt_id_fk_idx ON public.rwa_ownership_records USING btree (debt_id);`,
  `CREATE INDEX IF NOT EXISTS rwa_valuation_events_currency_id_fk_idx ON public.rwa_valuation_events USING btree (currency_id);`,
  `CREATE INDEX IF NOT EXISTS snapshot_lines_asset_id_fk_idx ON public.snapshot_lines USING btree (asset_id);`,
  `CREATE INDEX IF NOT EXISTS snapshot_lines_snapshot_id_fk_idx ON public.snapshot_lines USING btree (snapshot_id);`,
  `CREATE INDEX IF NOT EXISTS user_setup_state_user_id_fk_idx ON public.user_setup_state USING btree (user_id);`,
  `CREATE INDEX IF NOT EXISTS vehicle_catalog_created_by_user_id_fk_idx ON public.vehicle_catalog USING btree (created_by_user_id);`,
  `CREATE INDEX IF NOT EXISTS vehicle_valuation_snapshots_created_by_user_id_fk_idx ON public.vehicle_valuation_snapshots USING btree (created_by_user_id);`,
  `CREATE INDEX IF NOT EXISTS wallets_institution_id_fk_idx ON public.wallets USING btree (institution_id);`,
  `CREATE INDEX IF NOT EXISTS wallets_network_id_fk_idx ON public.wallets USING btree (network_id);`,
  `CREATE INDEX IF NOT EXISTS wealth_performance_snapshots_currency_id_fk_idx ON public.wealth_performance_snapshots USING btree (currency_id);`,
  `CREATE INDEX IF NOT EXISTS wealth_performance_snapshots_user_id_fk_idx ON public.wealth_performance_snapshots USING btree (user_id);`,
];

const OPTIONAL_STATEMENTS = [
  /* One live system category per code — mirrors drizzle/0028. Optional: an
     embedded database that already holds copies keeps working (the tree
     read de-duplicates). */
  `CREATE UNIQUE INDEX IF NOT EXISTS expense_categories_system_code_uq ON expense_categories(code) WHERE user_id IS NULL AND deleted_at IS NULL;`,
  `CREATE OR REPLACE FUNCTION vehicle_valuation_snapshots_immutable()
     RETURNS trigger AS $$
   BEGIN
     RAISE EXCEPTION 'vehicle_valuation_snapshots is append-only: snapshots are immutable';
   END;
   $$ LANGUAGE plpgsql;`,
  `DROP TRIGGER IF EXISTS vehicle_valuation_snapshots_no_update ON vehicle_valuation_snapshots;`,
  `CREATE TRIGGER vehicle_valuation_snapshots_no_update
     BEFORE UPDATE ON vehicle_valuation_snapshots
     FOR EACH ROW EXECUTE FUNCTION vehicle_valuation_snapshots_immutable();`,
];

const BANK_ACCOUNT_NAME_STATEMENTS = ["ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS bank_name text"];

const BANK_IDENTIFIER_STATEMENTS = ["CREATE TABLE IF NOT EXISTS public.bank_sms_identifiers (\n id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,\n account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,\n bank_name text NOT NULL,\n kind text NOT NULL CHECK (kind IN ('card','account','iban')),\n suffix text NOT NULL CHECK (suffix ~ '^[0-9]{4,8}$'),\n created_at timestamptz NOT NULL DEFAULT now()\n);\n", "\nCREATE UNIQUE INDEX IF NOT EXISTS bank_sms_identifiers_unique_idx ON public.bank_sms_identifiers(user_id,account_id,bank_name,kind,suffix);\n", "\nCREATE INDEX IF NOT EXISTS bank_sms_identifiers_user_idx ON public.bank_sms_identifiers(user_id);\n", "\nALTER TABLE public.bank_sms_identifiers ENABLE ROW LEVEL SECURITY;\n", "\nREVOKE ALL ON public.bank_sms_identifiers FROM PUBLIC;\n", "\nDO $$ DECLARE role_name text; BEGIN\n FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP\n  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN\n   EXECUTE format('REVOKE ALL ON public.bank_sms_identifiers FROM %I', role_name);\n  END IF;\n END LOOP;\nEND $$;\n"];

const BANK_SMS_STATEMENTS = [
  "CREATE TABLE IF NOT EXISTS public.bank_sms_connections (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,\n  name text NOT NULL,\n  token_hash text NOT NULL,\n  created_at timestamptz NOT NULL DEFAULT now(),\n  revoked_at timestamptz,\n  last_received_at timestamptz\n);\n",
  "\nCREATE UNIQUE INDEX IF NOT EXISTS bank_sms_connections_token_idx ON public.bank_sms_connections(token_hash);\n",
  "\nCREATE INDEX IF NOT EXISTS bank_sms_connections_user_idx ON public.bank_sms_connections(user_id);\n",
  "\nCREATE TABLE IF NOT EXISTS public.bank_sms_inbox (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,\n  connection_id uuid NOT NULL REFERENCES public.bank_sms_connections(id),\n  encrypted_payload text,\n  fingerprint text NOT NULL,\n  sent_at timestamptz NOT NULL,\n  received_at timestamptz NOT NULL DEFAULT now(),\n  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','confirmed','rejected')),\n  processing_at timestamptz,\n  entry_id uuid REFERENCES public.journal_entries(id)\n);\n",
  "\nCREATE UNIQUE INDEX IF NOT EXISTS bank_sms_inbox_replay_idx ON public.bank_sms_inbox(user_id,fingerprint);\n",
  "\nCREATE INDEX IF NOT EXISTS bank_sms_inbox_user_status_idx ON public.bank_sms_inbox(user_id,status);\n",
  "\nCREATE INDEX IF NOT EXISTS bank_sms_inbox_connection_idx ON public.bank_sms_inbox(connection_id);\n",
  "\n-- Only trusted application server connections may access credentials or SMS.\nALTER TABLE public.bank_sms_connections ENABLE ROW LEVEL SECURITY;\n",
  "\nALTER TABLE public.bank_sms_inbox ENABLE ROW LEVEL SECURITY;\n",
  "\nREVOKE ALL ON public.bank_sms_connections, public.bank_sms_inbox FROM PUBLIC;\n",
  "\nDO $$ DECLARE role_name text; BEGIN\n  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP\n    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN\n      EXECUTE format('REVOKE ALL ON public.bank_sms_connections, public.bank_sms_inbox FROM %I', role_name);\n    END IF;\n  END LOOP;\nEND $$;\n"
];

/** دستیار هوشمند — see src/db/schema.ts `assistantConversations`…; mirrors drizzle/0061. */
const ASSISTANT_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS assistant_conversations (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   deleted_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   title text NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS assistant_conversations_user_idx ON assistant_conversations(user_id, updated_at);`,
  `CREATE TABLE IF NOT EXISTS assistant_messages (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   conversation_id uuid NOT NULL REFERENCES assistant_conversations(id) ON DELETE CASCADE,
   role text NOT NULL CHECK (role IN ('user','model')),
   content_enc text NOT NULL,
   meta jsonb NOT NULL DEFAULT '{}'::jsonb
  );`,
  `CREATE INDEX IF NOT EXISTS assistant_messages_conversation_idx ON assistant_messages(conversation_id, created_at);`,
  `CREATE TABLE IF NOT EXISTS assistant_memories (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   kind text NOT NULL CHECK (kind IN ('goal','preference','constraint','fact')),
   content_enc text NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS assistant_memories_user_idx ON assistant_memories(user_id, created_at);`,
  `CREATE TABLE IF NOT EXISTS assistant_insights (
   user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
   snapshot_hash text NOT NULL,
   model text NOT NULL,
   content_enc text NOT NULL,
   created_at timestamptz NOT NULL DEFAULT now()
  );`,
];

/** مشاور خرید — see src/db/schema.ts `purchaseDecisions`; mirrors drizzle/0065. */
const PURCHASE_ADVISOR_STATEMENTS = [
  `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS employment_status text;`,
  `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS active_monthly_income_toman numeric(38,18);`,
  `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS income_verified_at timestamptz;`,
  `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS emergency_cash_floor_toman numeric(38,18);`,
  `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS risk_tolerance text;`,
  `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS liquidation_priority jsonb;`,
  `CREATE TABLE IF NOT EXISTS purchase_decisions (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   deleted_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
   estimated_toman numeric(38,18) NOT NULL CHECK (estimated_toman >= 0),
   urgency text NOT NULL DEFAULT 'medium' CHECK (urgency IN ('critical','high','medium','low')),
   category_name text,
   reason text,
   status text NOT NULL DEFAULT 'considering' CHECK (status IN ('considering','deferred','budgeted','purchased','dismissed')),
   verdict text CHECK (verdict IS NULL OR verdict IN ('buy_now','buy_cheaper_or_repair','defer','do_not_buy','insufficient_data')),
   confidence text CHECK (confidence IS NULL OR confidence IN ('high','medium','low')),
   planned_date date,
   recommended_source_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
   recommended_asset_symbol text,
   recommended_sell_qty numeric(38,18),
   linked_budget_id uuid REFERENCES budgets(id) ON DELETE SET NULL,
   linked_budget_item_id uuid,
   linked_planned_tx_id uuid REFERENCES planned_transactions(id) ON DELETE SET NULL,
   analysis_json jsonb NOT NULL DEFAULT '{}'::jsonb
  );`,
  `CREATE INDEX IF NOT EXISTS purchase_decisions_user_status_idx ON purchase_decisions(user_id, status);`,
];

/** چرخه تأمین نقدینگی بودجه و اولویت/وضعیت اقلام — mirrors drizzle/0066. */
const LIQUIDITY_FLOW_STATEMENTS = [
  `ALTER TABLE budgets ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'essential';`,
  `ALTER TABLE budgets ADD COLUMN IF NOT EXISTS item_status text NOT NULL DEFAULT 'registered';`,
  `ALTER TABLE budget_items ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'essential';`,
  `ALTER TABLE budget_items ADD COLUMN IF NOT EXISTS item_status text NOT NULL DEFAULT 'registered';`,
  `CREATE TABLE IF NOT EXISTS liquidity_funding_flows (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   deleted_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   budget_id uuid REFERENCES budgets(id) ON DELETE SET NULL,
   budget_item_id uuid,
   budget_tag text,
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
   status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','converted','transferred','paid','cancelled')),
   target_toman numeric(38,18) NOT NULL CHECK (target_toman > 0),
   bank_shortfall_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (bank_shortfall_toman >= 0),
   source_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
   exchange_toman_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
   dest_bank_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
   asset_symbol text,
   planned_sell_qty numeric(38,18),
   actual_sell_qty numeric(38,18),
   exchange_rate_toman numeric(38,18),
   trade_fee_toman numeric(38,18) NOT NULL DEFAULT 0,
   net_toman_from_fx numeric(38,18),
   actual_transfer_toman numeric(38,18),
   transfer_fee_toman numeric(38,18) NOT NULL DEFAULT 0,
   actual_expense_toman numeric(38,18),
   fx_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
   transfer_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
   expense_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
   fx_entries_json jsonb NOT NULL DEFAULT '[]'::jsonb,
   notes text
  );`,
  `CREATE INDEX IF NOT EXISTS liquidity_funding_flows_user_status_idx ON liquidity_funding_flows(user_id, status);`,
];

/** پرونده خرید یکپارچه، تفکیک منبع تأمین از ابزار پرداخت و چرخه کامل چک صیادی — mirrors drizzle/0067. */
const PURCHASE_CASE_STATEMENTS = [
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS issue_date date;`,
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS sayad_stage text NOT NULL DEFAULT 'registered_local';`,
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS replaced_by_cheque_id uuid REFERENCES cheques(id) ON DELETE SET NULL;`,
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS history_json jsonb NOT NULL DEFAULT '[]'::jsonb;`,
  `CREATE TABLE IF NOT EXISTS budget_purchase_cases (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   deleted_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   budget_id uuid REFERENCES budgets(id) ON DELETE SET NULL,
   budget_item_id uuid,
   budget_tag text,
   title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
   merchant_name text,
   estimated_toman numeric(38,18) NOT NULL CHECK (estimated_toman > 0),
   actual_purchase_toman numeric(38,18),
   purchase_date date,
   budget_plan_status text NOT NULL DEFAULT 'planned' CHECK (budget_plan_status IN ('planned','in_progress','completed','cancelled')),
   funding_status text NOT NULL DEFAULT 'unspecified' CHECK (funding_status IN ('unspecified','awaiting_funding','partially_funded','fully_funded')),
   purchase_status text NOT NULL DEFAULT 'not_purchased' CHECK (purchase_status IN ('not_purchased','purchased','partially_paid','fully_paid','active_debt','returned')),
   notes text,
   snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb
  );`,
  `CREATE INDEX IF NOT EXISTS budget_purchase_cases_user_budget_idx ON budget_purchase_cases(user_id, budget_id);`,
  `CREATE TABLE IF NOT EXISTS budget_funding_sources (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   deleted_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   case_id uuid NOT NULL REFERENCES budget_purchase_cases(id) ON DELETE CASCADE,
   source_type text NOT NULL CHECK (source_type IN ('bank_cash','cash','existing_loan','new_loan','asset_sale','gold_asset_sale','bnpl_installment','wallet_credit','sayad_cheque','manual_other')),
   payment_method text NOT NULL DEFAULT 'bank_card_transfer' CHECK (payment_method IN ('bank_card_transfer','cash','sayad_cheque','bnpl_snapppay','bnpl_digipay','bnpl_torobpay','bnpl_other','store_installment','wallet_credit','hybrid')),
   label text NOT NULL,
   provider_name text,
   amount_toman numeric(38,18) NOT NULL CHECK (amount_toman > 0),
   cash_paid_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (cash_paid_toman >= 0),
   fee_or_interest_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (fee_or_interest_toman >= 0),
   status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','requested','disbursed','applied','active_debt','settled','reversed','cancelled')),
   account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
   entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
   disbursement_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
   debt_id uuid REFERENCES debts(id) ON DELETE SET NULL,
   liquidity_flow_id uuid REFERENCES liquidity_funding_flows(id) ON DELETE SET NULL,
   snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb
  );`,
  `CREATE INDEX IF NOT EXISTS budget_funding_sources_case_idx ON budget_funding_sources(case_id);`,
  `CREATE INDEX IF NOT EXISTS budget_funding_sources_user_idx ON budget_funding_sources(user_id);`,
];

/** کاتالوگ هوشمند وام‌های بانکی، تاریخچه تغییرات طرح‌ها و اتصال اختیاری به بدهی‌های کاربر — mirrors drizzle/0068. */
const LOAN_CATALOG_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS loan_providers (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   deleted_at timestamptz,
   code text NOT NULL UNIQUE,
   name_fa text NOT NULL,
   short_name_fa text NOT NULL,
   provider_type text NOT NULL CHECK (provider_type IN ('bank', 'credit_institution', 'neobank_credit', 'non_bank_other')),
   logo_path text NOT NULL,
   brand_color text NOT NULL,
   accent_bg text NOT NULL,
   official_website text,
   is_active boolean NOT NULL DEFAULT true,
   sort_order integer NOT NULL DEFAULT 0
  );`,
  `CREATE INDEX IF NOT EXISTS loan_providers_type_active_idx ON loan_providers (provider_type, is_active, sort_order);`,
  `CREATE TABLE IF NOT EXISTS loan_products (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   deleted_at timestamptz,
   code text NOT NULL UNIQUE,
   provider_id uuid NOT NULL REFERENCES loan_providers(id) ON DELETE CASCADE,
   name_fa text NOT NULL,
   short_description text NOT NULL,
   categories_json jsonb NOT NULL DEFAULT '[]'::jsonb,
   status text NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('active_verified', 'pending_verification', 'suspended', 'expired', 'unknown')),
   is_temporary_or_limited boolean NOT NULL DEFAULT false,
   capacity_note text,
   offered_from date,
   expires_at date,
   last_verified_at date,
   official_source_url text,
   source_note text,
   min_amount_toman numeric(38,18),
   max_amount_toman numeric(38,18),
   annual_interest_rate_pct numeric(8,4),
   interest_type text NOT NULL DEFAULT 'unknown' CHECK (interest_type IN ('fixed', 'qarz_fee', 'tiered', 'variable', 'unknown')),
   min_term_months integer,
   max_term_months integer,
   default_term_months integer,
   sample_amount_toman numeric(38,18),
   sample_installment_toman numeric(38,18),
   sample_total_interest_toman numeric(38,18),
   sample_total_repayment_toman numeric(38,18),
   upfront_fee_toman numeric(38,18),
   upfront_fee_pct numeric(8,4),
   mandatory_insurance_toman numeric(38,18),
   other_mandatory_costs_toman numeric(38,18),
   other_costs_note text,
   early_settlement_allowed boolean,
   late_penalty_pct numeric(8,4),
   guarantee_types_json jsonb NOT NULL DEFAULT '[]'::jsonb,
   guarantor_count integer,
   requires_credit_check boolean,
   requires_cheque boolean,
   requires_property_deed boolean,
   requires_deposit boolean,
   requires_deposit_block boolean,
   required_deposit_pct numeric(8,4),
   min_deposit_toman numeric(38,18),
   deposit_sleep_months integer,
   deposit_block_months integer,
   deposit_interest_rate_pct numeric(8,4),
   employment_conditions text,
   customer_conditions text,
   restrictions text
  );`,
  `CREATE INDEX IF NOT EXISTS loan_products_provider_status_idx ON loan_products (provider_id, status);`,
  `CREATE INDEX IF NOT EXISTS loan_products_status_idx ON loan_products (status);`,
  `CREATE TABLE IF NOT EXISTS loan_product_revisions (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   product_id uuid NOT NULL REFERENCES loan_products(id) ON DELETE CASCADE,
   change_summary text NOT NULL,
   previous_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
   new_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
   verified_source_url text
  );`,
  `CREATE INDEX IF NOT EXISTS loan_product_revisions_product_idx ON loan_product_revisions (product_id, created_at DESC);`,
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS loan_product_id uuid REFERENCES loan_products(id) ON DELETE SET NULL;`,
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS provider_code text;`,
  `ALTER TABLE debts ADD COLUMN IF NOT EXISTS loan_metadata_json jsonb;`,
  `CREATE INDEX IF NOT EXISTS debts_loan_product_idx ON debts (loan_product_id);`,
];

/** برنامه تأمین وجه چک از طریق فروش استیبل‌کوین و اتصال به اسناد فروش/انتقال بانکی — mirrors drizzle/0069. */
const CHEQUE_FUNDING_PLAN_STATEMENTS = [
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS funding_status text NOT NULL DEFAULT 'unplanned' CHECK (funding_status IN ('unplanned', 'planned', 'sold', 'transferred', 'funded'));`,
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS funding_plan_json jsonb;`,
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS sale_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL;`,
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS transfer_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL;`,
  `CREATE INDEX IF NOT EXISTS cheques_sale_entry_idx ON cheques (sale_entry_id) WHERE sale_entry_id IS NOT NULL;`,
  `CREATE INDEX IF NOT EXISTS cheques_transfer_entry_idx ON cheques (transfer_entry_id) WHERE transfer_entry_id IS NOT NULL;`,
];

/** پیشنهادهای اقدام ایجنت و اتصال چرخه نقدینگی به قسط و چک — mirrors drizzle/0070. */
const AGENT_PROPOSAL_STATEMENTS = [
  `ALTER TABLE liquidity_funding_flows ADD COLUMN IF NOT EXISTS target_kind text NOT NULL DEFAULT 'expense';`,
  `ALTER TABLE liquidity_funding_flows ADD COLUMN IF NOT EXISTS installment_id uuid REFERENCES installments(id) ON DELETE SET NULL;`,
  `ALTER TABLE liquidity_funding_flows ADD COLUMN IF NOT EXISTS cheque_id uuid;`,
  `ALTER TABLE liquidity_funding_flows ADD COLUMN IF NOT EXISTS expense_entries_json jsonb NOT NULL DEFAULT '[]'::jsonb;`,
  `ALTER TABLE cheques ADD COLUMN IF NOT EXISTS liquidity_flow_id uuid REFERENCES liquidity_funding_flows(id) ON DELETE SET NULL;`,
  `CREATE TABLE IF NOT EXISTS agent_action_proposals (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz NOT NULL DEFAULT now(),
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   conversation_id uuid REFERENCES assistant_conversations(id) ON DELETE SET NULL,
   action_type text NOT NULL,
   title text NOT NULL,
   summary text NOT NULL,
   payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
   impact_preview_json jsonb NOT NULL DEFAULT '{}'::jsonb,
   status text NOT NULL DEFAULT 'pending',
   idempotency_key text,
   executed_entity_type text,
   executed_entity_id text,
   decided_at timestamptz,
   execution_error text
  );`,
  `CREATE INDEX IF NOT EXISTS agent_action_proposals_user_status_idx ON agent_action_proposals(user_id, status);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS agent_action_proposals_user_idemp_uq ON agent_action_proposals(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;`,
];

/** اشتراک‌های دیجیتال و واسطه‌های پرداخت — mirrors drizzle/0073_subscriptions.sql. */
const SUBSCRIPTION_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS subscription_intermediaries (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   user_id uuid REFERENCES users(id) ON DELETE CASCADE,
   slug text,
   name_fa text NOT NULL,
   logo_url text,
   is_active boolean NOT NULL DEFAULT true
  );`,
  `CREATE INDEX IF NOT EXISTS subscription_intermediaries_user_idx ON subscription_intermediaries(user_id);`,
  `CREATE TABLE IF NOT EXISTS subscriptions (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   updated_at timestamptz,
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   service_slug text,
   service_name text NOT NULL,
   logo_url text,
   amount numeric(38,18) NOT NULL,
   currency text NOT NULL DEFAULT 'USD',
   cycle text NOT NULL DEFAULT 'monthly',
   start_date date,
   end_date date,
   next_renewal_date date,
   payment_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
   intermediary_id uuid REFERENCES subscription_intermediaries(id) ON DELETE SET NULL,
   is_active boolean NOT NULL DEFAULT true,
   note text
  );`,
  `CREATE INDEX IF NOT EXISTS subscriptions_user_active_idx ON subscriptions(user_id, is_active);`,
  `CREATE TABLE IF NOT EXISTS subscription_payments (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   created_at timestamptz NOT NULL DEFAULT now(),
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   entry_id uuid NOT NULL UNIQUE REFERENCES journal_entries(id) ON DELETE CASCADE,
   subscription_id uuid REFERENCES subscriptions(id) ON DELETE SET NULL,
   service_slug text,
   service_name text NOT NULL,
   payment_kind text NOT NULL DEFAULT 'new',
   intermediary_id uuid REFERENCES subscription_intermediaries(id) ON DELETE SET NULL,
   intermediary_name text,
   payment_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
   is_sunrate boolean NOT NULL DEFAULT false,
   native_amount numeric(38,18),
   native_currency text,
   toman_amount numeric(38,18) NOT NULL,
   payment_date date NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS subscription_payments_user_date_idx ON subscription_payments(user_id, payment_date);`,
  `CREATE INDEX IF NOT EXISTS subscription_payments_sub_idx ON subscription_payments(subscription_id);`,
];

export async function createSchemaIfNotExists() {
  for (const stmt of [
    ...STATEMENTS,
    ...BANK_SMS_STATEMENTS,
    ...BANK_IDENTIFIER_STATEMENTS,
    ...BANK_ACCOUNT_NAME_STATEMENTS,
    ...CHEQUE_STATEMENTS,
    ...HISTORY_RECORD_STATEMENTS,
    ...BUDGET_ITEM_STATEMENTS,
    ...PLANNING_LINK_STATEMENTS,
    ...MERGE_PLANNING_STATEMENTS,
    ...CHEQUE_EVENT_STATEMENTS,
    ...SPEND_FROM_STATEMENTS,
    ...DEPOSIT_STATEMENTS,
    ...BALANCE_CHECKPOINT_STATEMENTS,
    ...INSURANCE_STATEMENTS,
    ...TEMPLATE_STATEMENTS,
    ...VEHICLE_DUE_STATEMENTS,
    ...ASSISTANT_STATEMENTS,
    ...PURCHASE_ADVISOR_STATEMENTS,
    ...LIQUIDITY_FLOW_STATEMENTS,
    ...PURCHASE_CASE_STATEMENTS,
    ...LOAN_CATALOG_STATEMENTS,
    ...CHEQUE_FUNDING_PLAN_STATEMENTS,
    ...AGENT_PROPOSAL_STATEMENTS,
    ...SUBSCRIPTION_STATEMENTS,
    // Required, not optional: these close a measured 57-index gap against the
    // migrations, and tests/schema-drift.test.ts fails if any is missing.
    ...PARITY_INDEX_STATEMENTS,
  ]) {
    for (let attempt = 1; ; attempt++) {
      try {
        await db.execute(sql.raw(stmt));
        break;
      } catch (err) {
        if (attempt >= MAX_ATTEMPTS || !isTransientDbError(err)) throw err;
        console.warn(
          `[db] transient connection error during schema init (attempt ${attempt}/${MAX_ATTEMPTS}); retrying…`,
        );
        await sleep(400 * attempt);
      }
    }
  }
  for (const stmt of OPTIONAL_STATEMENTS) {
    try {
      await db.execute(sql.raw(stmt));
    } catch {
      // Hardening only — the application layer already guarantees immutability.
    }
  }
}

/**
 * Process-wide memoised schema bootstrap for the EMBEDDED database only.
 *
 * A real PostgreSQL database is migrated explicitly with `npm run db:migrate`
 * (see `drizzle/`) — the request lifecycle must never execute DDL or
 * migrations. Therefore `ensureSchemaOnce()` only ever bootstraps the in-
 * memory `memory://` database used by local development and tests, and is a
 * no-op for any real PostgreSQL URL.
 *
 * `createSchemaIfNotExists()` remains exported for the development/test
 * bootstrap path and is what the test suite invokes directly.
 */
let schemaOncePromise: Promise<void> | null = null;

export function ensureSchemaOnce(): Promise<void> {
  if (!isMemoryUrl(process.env.DATABASE_URL)) {
    return Promise.resolve();
  }
  schemaOncePromise ??= createSchemaIfNotExists().catch((err) => {
    schemaOncePromise = null;
    throw err;
  });
  return schemaOncePromise;
}
