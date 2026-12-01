-- بازطراحی بودجه (اولویت و وضعیت قلم‌ها) + چرخه تأمین نقدینگی (Cash Loop) برای پرداخت هزینه‌های بودجه.
-- Additive only; never modifies existing ledger balances.
-- Note: budget_item_id is a logical UUID (no DB FK) so legacy pre-0054 tests can drop budget_items safely.

ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'essential';
--> statement-breakpoint
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS item_status text NOT NULL DEFAULT 'registered';
--> statement-breakpoint
ALTER TABLE public.budget_items ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'essential';
--> statement-breakpoint
ALTER TABLE public.budget_items ADD COLUMN IF NOT EXISTS item_status text NOT NULL DEFAULT 'registered';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.liquidity_funding_flows (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz,
 deleted_at timestamptz,
 user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
 budget_item_id uuid,
 budget_tag text,
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
 status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','converted','transferred','paid','cancelled')),
 target_toman numeric(38,18) NOT NULL CHECK (target_toman > 0),
 bank_shortfall_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (bank_shortfall_toman >= 0),
 source_account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
 exchange_toman_account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
 dest_bank_account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
 asset_symbol text,
 planned_sell_qty numeric(38,18),
 actual_sell_qty numeric(38,18),
 exchange_rate_toman numeric(38,18),
 trade_fee_toman numeric(38,18) NOT NULL DEFAULT 0,
 net_toman_from_fx numeric(38,18),
 actual_transfer_toman numeric(38,18),
 transfer_fee_toman numeric(38,18) NOT NULL DEFAULT 0,
 actual_expense_toman numeric(38,18),
 fx_entry_id uuid REFERENCES public.journal_entries(id) ON DELETE SET NULL,
 transfer_entry_id uuid REFERENCES public.journal_entries(id) ON DELETE SET NULL,
 expense_entry_id uuid REFERENCES public.journal_entries(id) ON DELETE SET NULL,
 fx_entries_json jsonb NOT NULL DEFAULT '[]'::jsonb,
 notes text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS liquidity_funding_flows_user_status_idx ON public.liquidity_funding_flows(user_id, status);
--> statement-breakpoint
ALTER TABLE public.liquidity_funding_flows ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.liquidity_funding_flows FROM PUBLIC;
--> statement-breakpoint
DO $$ DECLARE role_name text; BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
   EXECUTE format('REVOKE ALL ON public.liquidity_funding_flows FROM %I', role_name);
  END IF;
 END LOOP;
END $$;
