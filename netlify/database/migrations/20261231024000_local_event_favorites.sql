-- Additive. Existing clients and rollback builds ignore this table.
CREATE TABLE IF NOT EXISTS local_event_favorites (
  identity_subject TEXT NOT NULL REFERENCES account_profiles(identity_subject) ON DELETE CASCADE,
  event_id TEXT NOT NULL CHECK(event_id ~ '^[a-z0-9-]{1,112}$'),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (identity_subject,event_id)
);
CREATE INDEX IF NOT EXISTS local_event_favorite_expiry ON local_event_favorites(expires_at);
REVOKE ALL ON local_event_favorites FROM PUBLIC;
