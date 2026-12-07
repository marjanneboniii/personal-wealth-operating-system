ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "emergency_cash_floor_toman" numeric(38, 18);
--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "risk_tolerance" text;
--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "liquidation_priority" jsonb;
