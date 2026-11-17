-- 000017 Staff multi-factor authentication (TOTP).

-- One row per staff user who has started MFA setup. enabled_at is NULL until
-- the first code is verified. The secret is AES-256-GCM encrypted with a key
-- held only in the API's environment (MFA_ENCRYPTION_KEY).
CREATE TABLE staff_mfa (
  user_id              UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret_enc           BYTEA NOT NULL,
  enabled_at           TIMESTAMPTZ,
  -- Highest TOTP time-step accepted so far: a code cannot be replayed.
  last_used_step       BIGINT NOT NULL DEFAULT 0,
  -- SHA-256 hashes of unused one-time recovery codes.
  recovery_code_hashes TEXT[] NOT NULL DEFAULT '{}',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER staff_mfa_updated_at BEFORE UPDATE ON staff_mfa
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Short-lived, single-use tokens between "password correct" and "second
-- factor verified" (VERIFY) or "must set up MFA first" (ENROLL). No session
-- exists until the second step succeeds.
CREATE TABLE mfa_challenges (
  token_hash  TEXT PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose     TEXT NOT NULL CHECK (purpose IN ('VERIFY','ENROLL')),
  attempts    SMALLINT NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX mfa_challenges_user_idx ON mfa_challenges(user_id, created_at DESC);
