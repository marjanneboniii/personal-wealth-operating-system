-- Migration 0068: Smart Bank Loan Catalog, Revision History & User Debt Linkage
-- Safe, additive, idempotent migration compatible with existing user data.
-- Public catalog tables (loan_providers, loan_products, loan_product_revisions)
-- contain ZERO user PII and are strictly isolated from tenant-scoped debts.

CREATE TABLE IF NOT EXISTS loan_providers (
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
);

CREATE INDEX IF NOT EXISTS loan_providers_type_active_idx
  ON loan_providers (provider_type, is_active, sort_order);

CREATE TABLE IF NOT EXISTS loan_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz,
  deleted_at timestamptz,
  code text NOT NULL UNIQUE,
  provider_id uuid NOT NULL REFERENCES loan_providers(id) ON DELETE CASCADE,
  name_fa text NOT NULL,
  short_description text NOT NULL,
  categories_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('active_verified', 'pending_verification', 'suspended', 'expired', 'unknown')),
  is_temporary_or_limited boolean NOT NULL DEFAULT false,
  capacity_note text,
  offered_from date,
  expires_at date,
  last_verified_at date,
  official_source_url text,
  source_note text,
  -- Financial specs (NULL = unknown; never substituted with 0)
  min_amount_toman numeric(38,18),
  max_amount_toman numeric(38,18),
  annual_interest_rate_pct numeric(8,4),
  interest_type text NOT NULL DEFAULT 'unknown'
    CHECK (interest_type IN ('fixed', 'qarz_fee', 'tiered', 'variable', 'unknown')),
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
  -- Eligibility & guarantee specs (NULL = unknown)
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
);

CREATE INDEX IF NOT EXISTS loan_products_provider_status_idx
  ON loan_products (provider_id, status);
CREATE INDEX IF NOT EXISTS loan_products_status_idx
  ON loan_products (status);

CREATE TABLE IF NOT EXISTS loan_product_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  product_id uuid NOT NULL REFERENCES loan_products(id) ON DELETE CASCADE,
  change_summary text NOT NULL,
  previous_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  new_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  verified_source_url text
);

CREATE INDEX IF NOT EXISTS loan_product_revisions_product_idx
  ON loan_product_revisions (product_id, created_at DESC);

-- Additive optional linkage on user-owned debts table
ALTER TABLE debts ADD COLUMN IF NOT EXISTS loan_product_id uuid REFERENCES loan_products(id) ON DELETE SET NULL;
ALTER TABLE debts ADD COLUMN IF NOT EXISTS provider_code text;
ALTER TABLE debts ADD COLUMN IF NOT EXISTS loan_metadata_json jsonb;
CREATE INDEX IF NOT EXISTS debts_loan_product_idx ON debts (loan_product_id);
