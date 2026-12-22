-- Prescriptions (or other files) a buyer attaches to a quote enquiry.
-- Uploaded before the enquiry exists, so a row starts unlinked and holds only
-- the SHA-256 of a one-time token the browser keeps; sending the enquiry links
-- it. Files are private: staff open them through short-lived signed URLs.
-- Unlinked rows are purged after a day by the API.
CREATE TABLE IF NOT EXISTS enquiry_attachments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  enquiry_id    UUID REFERENCES enquiries(id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL UNIQUE,
  storage_key   TEXT NOT NULL,
  original_name TEXT CHECK (original_name IS NULL OR char_length(original_name) <= 200),
  content_type  TEXT NOT NULL,
  size_bytes    BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256        TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  linked_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS enquiry_attachments_enquiry_idx ON enquiry_attachments (enquiry_id) WHERE enquiry_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS enquiry_attachments_unlinked_idx ON enquiry_attachments (created_at) WHERE enquiry_id IS NULL;

-- A browser retrying a send (double tap, flaky network) reuses its key and
-- gets the same enquiry back instead of a duplicate.
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS enquiries_idempotency_idx ON enquiries (business_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
-- What the buyer typed or said before it was turned into a list.
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS original_input TEXT CHECK (original_input IS NULL OR char_length(original_input) <= 2000);
