-- 0070: Agent action proposals & Cash Loop links (target_kind, installment_id, cheque_id, expense_entries_json)
ALTER TABLE "liquidity_funding_flows"
  ADD COLUMN IF NOT EXISTS "target_kind" text NOT NULL DEFAULT 'expense',
  ADD COLUMN IF NOT EXISTS "installment_id" uuid REFERENCES "installments"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "cheque_id" uuid,
  ADD COLUMN IF NOT EXISTS "expense_entries_json" jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "cheques"
  ADD COLUMN IF NOT EXISTS "liquidity_flow_id" uuid REFERENCES "liquidity_funding_flows"("id") ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS "agent_action_proposals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "conversation_id" uuid REFERENCES "assistant_conversations"("id") ON DELETE SET NULL,
  "action_type" text NOT NULL,
  "title" text NOT NULL,
  "summary" text NOT NULL,
  "payload_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "impact_preview_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "idempotency_key" text,
  "executed_entity_type" text,
  "executed_entity_id" text,
  "decided_at" timestamp with time zone,
  "execution_error" text
);

CREATE INDEX IF NOT EXISTS "agent_action_proposals_user_status_idx"
  ON "agent_action_proposals" ("user_id", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "agent_action_proposals_user_idemp_uq"
  ON "agent_action_proposals" ("user_id", "idempotency_key")
  WHERE idempotency_key IS NOT NULL;
