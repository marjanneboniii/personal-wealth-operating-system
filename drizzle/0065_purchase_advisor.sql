-- مشاور خرید کالاهای ثبت‌نشده در بودجه: وضعیت اشتغال/درآمد تاییدشده + جدول خریدهای در انتظار تصمیم.
-- Additive only; never modifies ledger balances.
ALTER TABLE public.user_preferences ADD COLUMN IF NOT EXISTS employment_status text;
--> statement-breakpoint
ALTER TABLE public.user_preferences ADD COLUMN IF NOT EXISTS active_monthly_income_toman numeric(38,18);
--> statement-breakpoint
ALTER TABLE public.user_preferences ADD COLUMN IF NOT EXISTS income_verified_at timestamptz;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.purchase_decisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz,
 deleted_at timestamptz,
 user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
 estimated_toman numeric(38,18) NOT NULL CHECK (estimated_toman >= 0),
 urgency text NOT NULL DEFAULT 'medium' CHECK (urgency IN ('critical','high','medium','low')),
 category_name text,
 reason text,
 status text NOT NULL DEFAULT 'considering' CHECK (status IN ('considering','deferred','budgeted','purchased','dismissed')),
 verdict text CHECK (verdict IS NULL OR verdict IN ('buy_now','buy_cheaper_or_repair','defer','do_not_buy','insufficient_data')),
 confidence text CHECK (confidence IS NULL OR confidence IN ('high','medium','low')),
 planned_date date,
 recommended_source_account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
 recommended_asset_symbol text,
 recommended_sell_qty numeric(38,18),
 linked_budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
 linked_budget_item_id uuid REFERENCES public.budget_items(id) ON DELETE SET NULL,
 linked_planned_tx_id uuid REFERENCES public.planned_transactions(id) ON DELETE SET NULL,
 analysis_json jsonb NOT NULL DEFAULT '{}'::jsonb
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS purchase_decisions_user_status_idx ON public.purchase_decisions(user_id, status);
--> statement-breakpoint
ALTER TABLE public.purchase_decisions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.purchase_decisions FROM PUBLIC;
--> statement-breakpoint
DO $$ DECLARE role_name text; BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
   EXECUTE format('REVOKE ALL ON public.purchase_decisions FROM %I', role_name);
  END IF;
 END LOOP;
END $$;
