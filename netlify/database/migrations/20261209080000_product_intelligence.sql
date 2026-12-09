-- SF-FPE-001 candidate: consent-based first-party product events (recovered from PR #22,
-- re-dated after 20261025021000 so ordered migration runners never see it out of order).
-- Deliberately no email, names, activity text, plan content, IP address or payment payload.
-- Off by default; rows cascade with the household (account deletion) and expire after 30 days.
ALTER TABLE households ADD COLUMN IF NOT EXISTS analytics_opt_in BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS product_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  event_id UUID NOT NULL,
  event_name TEXT NOT NULL CHECK (event_name IN (
    'session_started','screen_viewed','screen_exited','wheel_spun','plan_viewed',
    'plan_accepted','plan_completed','custom_activity_created','upgrade_clicked',
    'checkout_started','checkout_canceled','activity_replaced','plan_replanned',
    'plan_rescheduled','plan_share_requested')),
  screen TEXT NOT NULL CHECK (screen IN ('home','activities','family','guide','more','checkout')),
  active_ms INTEGER CHECK (active_ms BETWEEN 0 AND 300000),
  spins_before_plan SMALLINT CHECK (spins_before_plan BETWEEN 0 AND 255),
  flow TEXT CHECK (flow IN ('quick','guided','again')),
  share_kind TEXT CHECK (share_kind IN ('copy','calendar')),
  event_schema_version SMALLINT NOT NULL DEFAULT 2,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (household_id, session_id, event_id)
);
CREATE INDEX IF NOT EXISTS product_events_household_received_idx
 ON product_events(household_id,received_at DESC);
CREATE INDEX IF NOT EXISTS product_events_retention_idx
 ON product_events(received_at);
