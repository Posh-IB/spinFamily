-- SF-FPE-002 GDR-005 (candidate): logical plan identity separate from revision identity.
-- plan_lineage_id groups every revision of one logical plan; NULL means "the row is its own
-- lineage" (all pre-existing rows), so no existing data is rewritten. revision_number is 1-based.
ALTER TABLE saved_plans ADD COLUMN IF NOT EXISTS plan_lineage_id UUID;
ALTER TABLE saved_plans ADD COLUMN IF NOT EXISTS revision_number SMALLINT;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='saved_plans_revision_positive') THEN
  ALTER TABLE saved_plans ADD CONSTRAINT saved_plans_revision_positive CHECK (revision_number IS NULL OR revision_number BETWEEN 1 AND 500);
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS saved_plans_household_lineage_idx
 ON saved_plans(household_id, (COALESCE(plan_lineage_id, client_plan_id)));
