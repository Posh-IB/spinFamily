-- SF-FPE-001 (candidate): additive plan revision lineage for Plan B / reschedule.
-- A NULL value means the plan is current. Existing rows are unaffected. Reversible by
-- dropping the column; no existing data is rewritten.
ALTER TABLE saved_plans ADD COLUMN IF NOT EXISTS superseded_by UUID;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='saved_plans_superseded_not_self') THEN
  ALTER TABLE saved_plans ADD CONSTRAINT saved_plans_superseded_not_self
   CHECK (superseded_by IS NULL OR superseded_by <> client_plan_id);
 END IF;
END $$;
