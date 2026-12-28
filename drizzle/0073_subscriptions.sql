-- Digital Subscriptions & Payment Intermediaries (additive, tenant-scoped).
-- Mirrors src/db/schema.ts verbatim. Creating/editing/toggling a subscription
-- never posts to the ledger; real expenses live in journal_entries and link
-- 1-to-1 via subscription_payments.entry_id.

CREATE TABLE IF NOT EXISTS subscription_intermediaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  slug text,
  name_fa text NOT NULL,
  logo_url text,
  is_active boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS subscription_intermediaries_user_idx
  ON subscription_intermediaries(user_id);

CREATE TABLE IF NOT EXISTS subscriptions (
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
);
CREATE INDEX IF NOT EXISTS subscriptions_user_active_idx
  ON subscriptions(user_id, is_active);

CREATE TABLE IF NOT EXISTS subscription_payments (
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
);
CREATE INDEX IF NOT EXISTS subscription_payments_user_date_idx
  ON subscription_payments(user_id, payment_date);
CREATE INDEX IF NOT EXISTS subscription_payments_sub_idx
  ON subscription_payments(subscription_id);
