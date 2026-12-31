-- SF-FPE-RQ-001 RQ-06 (candidate): database-level revision guards so ANY code version, including
-- a rollback to ac0ea2e, keeps plan lineage consistent. Additive and re-runnable; no rows rewritten.
-- 1. A superseded (replaced) revision can never be marked complete. The candidate already enforces
--    this in SQL; the constraint makes legacy code fail closed instead of corrupting history.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='saved_plans_superseded_not_completed' AND conrelid='saved_plans'::regclass) THEN
  ALTER TABLE saved_plans ADD CONSTRAINT saved_plans_superseded_not_completed
   CHECK (NOT (superseded_by IS NOT NULL AND completed_at IS NOT NULL));
 END IF;
END $$;
-- 2. Deleting any revision deletes every revision of that logical plan in the same household, so
--    legacy single-row deletes cannot leave a predecessor pointing at a missing successor.
CREATE OR REPLACE FUNCTION spinfamily_delete_plan_lineage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
 DELETE FROM saved_plans
  WHERE household_id = OLD.household_id
    AND COALESCE(plan_lineage_id, client_plan_id) = COALESCE(OLD.plan_lineage_id, OLD.client_plan_id);
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS saved_plans_delete_lineage ON saved_plans;
CREATE TRIGGER saved_plans_delete_lineage AFTER DELETE ON saved_plans
 FOR EACH ROW WHEN (OLD.client_plan_id IS NOT NULL) EXECUTE FUNCTION spinfamily_delete_plan_lineage();
