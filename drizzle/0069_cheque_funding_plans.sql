-- Additive migration 0069: Cheque stablecoin funding plans & ledger traceability
-- Connects issued Sayad cheques with planned USDT/USDC sales and bank transfers
-- without mutating the double-entry ledger (sales & transfers still post via /new).

ALTER TABLE cheques
  ADD COLUMN IF NOT EXISTS funding_status text NOT NULL DEFAULT 'unplanned'
    CHECK (funding_status IN ('unplanned', 'planned', 'sold', 'transferred', 'funded'));

ALTER TABLE cheques
  ADD COLUMN IF NOT EXISTS funding_plan_json jsonb;

ALTER TABLE cheques
  ADD COLUMN IF NOT EXISTS sale_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL;

ALTER TABLE cheques
  ADD COLUMN IF NOT EXISTS transfer_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS cheques_sale_entry_idx ON cheques (sale_entry_id) WHERE sale_entry_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS cheques_transfer_entry_idx ON cheques (transfer_entry_id) WHERE transfer_entry_id IS NOT NULL;
