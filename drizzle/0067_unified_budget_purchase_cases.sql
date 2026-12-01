-- سیستم یکپارچه پرونده خرید (budget_purchase_cases)، تفکیک منبع تأمین از ابزار پرداخت (budget_funding_sources)
-- و چرخه کامل چک صیادی (cheques.sayad_stage + history_json + replaced_by_cheque_id).
-- Additive only; never modifies existing user balances or prior records.

ALTER TABLE public.cheques ADD COLUMN IF NOT EXISTS issue_date date;
--> statement-breakpoint
ALTER TABLE public.cheques ADD COLUMN IF NOT EXISTS sayad_stage text NOT NULL DEFAULT 'registered_local';
--> statement-breakpoint
ALTER TABLE public.cheques ADD COLUMN IF NOT EXISTS replaced_by_cheque_id uuid REFERENCES public.cheques(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE public.cheques ADD COLUMN IF NOT EXISTS history_json jsonb NOT NULL DEFAULT '[]'::jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.budget_purchase_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz,
 deleted_at timestamptz,
 user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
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
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS budget_purchase_cases_user_budget_idx ON public.budget_purchase_cases(user_id, budget_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.budget_funding_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz,
 deleted_at timestamptz,
 user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 case_id uuid NOT NULL REFERENCES public.budget_purchase_cases(id) ON DELETE CASCADE,
 source_type text NOT NULL CHECK (source_type IN ('bank_cash','cash','existing_loan','new_loan','asset_sale','gold_asset_sale','bnpl_installment','wallet_credit','sayad_cheque','manual_other')),
 payment_method text NOT NULL DEFAULT 'bank_card_transfer' CHECK (payment_method IN ('bank_card_transfer','cash','sayad_cheque','bnpl_snapppay','bnpl_digipay','bnpl_torobpay','bnpl_other','store_installment','wallet_credit','hybrid')),
 label text NOT NULL,
 provider_name text,
 amount_toman numeric(38,18) NOT NULL CHECK (amount_toman > 0),
 cash_paid_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (cash_paid_toman >= 0),
 fee_or_interest_toman numeric(38,18) NOT NULL DEFAULT 0 CHECK (fee_or_interest_toman >= 0),
 status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','requested','disbursed','applied','active_debt','settled','reversed','cancelled')),
 account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
 entry_id uuid REFERENCES public.journal_entries(id) ON DELETE SET NULL,
 disbursement_entry_id uuid REFERENCES public.journal_entries(id) ON DELETE SET NULL,
 debt_id uuid REFERENCES public.debts(id) ON DELETE SET NULL,
 liquidity_flow_id uuid REFERENCES public.liquidity_funding_flows(id) ON DELETE SET NULL,
 snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS budget_funding_sources_case_idx ON public.budget_funding_sources(case_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS budget_funding_sources_user_idx ON public.budget_funding_sources(user_id);
--> statement-breakpoint
ALTER TABLE public.budget_purchase_cases ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.budget_funding_sources ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.budget_purchase_cases FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON public.budget_funding_sources FROM PUBLIC;
--> statement-breakpoint
DO $$ DECLARE role_name text; BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
   EXECUTE format('REVOKE ALL ON public.budget_purchase_cases FROM %I', role_name);
   EXECUTE format('REVOKE ALL ON public.budget_funding_sources FROM %I', role_name);
  END IF;
 END LOOP;
END $$;
