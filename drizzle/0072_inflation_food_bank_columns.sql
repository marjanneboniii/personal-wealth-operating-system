ALTER TABLE "commodity_items" ADD COLUMN IF NOT EXISTS "is_active" boolean NOT NULL DEFAULT true;
--> statement-breakpoint
ALTER TABLE "commodity_items" ADD COLUMN IF NOT EXISTS "household_weight" numeric(38, 18);
--> statement-breakpoint
ALTER TABLE "commodity_items" ADD COLUMN IF NOT EXISTS "sort_order" integer;
