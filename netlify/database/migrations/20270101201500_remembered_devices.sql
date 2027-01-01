-- Only the browser has the random device key. Never store a usable bearer credential here.
CREATE TABLE IF NOT EXISTS remembered_devices (
  key_hash bytea PRIMARY KEY CHECK (octet_length(key_hash) = 32),
  identity_subject text NOT NULL REFERENCES account_profiles(identity_subject) ON DELETE CASCADE,
  encrypted_session bytea NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '720 hours',
  CHECK (expires_at > issued_at AND expires_at <= issued_at + interval '720 hours')
);
CREATE INDEX IF NOT EXISTS remembered_devices_expiry ON remembered_devices(expires_at);
CREATE INDEX IF NOT EXISTS remembered_devices_owner ON remembered_devices(identity_subject);
