/**
 * Self-healing additive schema guard for Subscriptions & Payment Intermediaries.
 *
 * Follows the exact same contract as `src/features/inflation/ensureSchema.ts`:
 *   • ADDITIVE ONLY (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`).
 *   • Never modifies or drops any accounting core table.
 *   • Idempotent and memoised per process.
 */

import { sql } from "drizzle-orm";
import { db } from "@/db";

const HEAL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS subscription_intermediaries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    slug text,
    name_fa text NOT NULL,
    logo_url text,
    is_active boolean NOT NULL DEFAULT true
  )`,
  `CREATE INDEX IF NOT EXISTS subscription_intermediaries_user_idx ON subscription_intermediaries(user_id)`,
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
  )`,
  `CREATE INDEX IF NOT EXISTS subscriptions_user_active_idx ON subscriptions(user_id, is_active)`,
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
  )`,
  `CREATE INDEX IF NOT EXISTS subscription_payments_user_date_idx ON subscription_payments(user_id, payment_date)`,
  `CREATE INDEX IF NOT EXISTS subscription_payments_sub_idx ON subscription_payments(subscription_id)`,
];

let healPromise: Promise<void> | null = null;

async function heal(): Promise<void> {
  for (const stmt of HEAL_STATEMENTS) {
    try {
      await db.execute(sql.raw(stmt));
    } catch {
      // Already migrated or restricted role — caller degrades gracefully.
    }
  }
}

export function ensureSubscriptionsSchema(): Promise<void> {
  healPromise ??= heal().catch(() => {
    healPromise = null;
  });
  return healPromise;
}
