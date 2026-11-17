-- 000018 Privacy: consent history, data-subject requests, per-market
-- analytics consent, account anonymisation marker.

-- Append-only consent history. The current state per purpose is the latest
-- row; customer_profiles.marketing_opt_in / whatsapp_opt_in are kept in sync
-- as the denormalised current value existing code already reads.
CREATE TABLE consent_events (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose        TEXT NOT NULL CHECK (purpose IN ('MARKETING','WHATSAPP','ANALYTICS')),
  granted        BOOLEAN NOT NULL,
  policy_version TEXT NOT NULL,
  source         TEXT NOT NULL CHECK (source IN ('account','checkout','banner','erasure')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX consent_events_user_idx ON consent_events(user_id, purpose, created_at DESC);

-- Data-subject requests. EXPORT is self-service and completes immediately;
-- DELETE is reviewed by staff because some records must be retained by law.
CREATE TABLE data_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('EXPORT','DELETE')),
  status        TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','COMPLETED','REJECTED')),
  notes         TEXT,
  handled_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at  TIMESTAMPTZ
);
-- At most one open deletion request per person.
CREATE UNIQUE INDEX data_requests_one_open_delete ON data_requests(user_id) WHERE kind = 'DELETE' AND status = 'PENDING';
CREATE INDEX data_requests_status_idx ON data_requests(status, requested_at);

ALTER TABLE users ADD COLUMN anonymised_at TIMESTAMPTZ;

-- Whether anonymous product analytics need opt-in before anything is sent.
-- Fail-safe default TRUE; India keeps today's behaviour (anonymous,
-- PII-free events, opt-out available) pending legal review under the DPDP Act.
ALTER TABLE markets ADD COLUMN analytics_opt_in_required BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE markets SET analytics_opt_in_required = FALSE WHERE code = 'IN';
