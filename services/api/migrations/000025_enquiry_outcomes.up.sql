-- 000025 Enquiry outcomes: track each enquiry from request to sale.
--
-- * status follows the quote workflow: NEW -> UNDER_REVIEW -> QUOTE_PREPARED
--   -> QUOTE_SENT -> WON / LOST / NO_RESPONSE / CANCELLED. Old values map
--   onto the nearest new one (production has only NEW).
-- * The quote amount, and when each step happened, are recorded by the admin
--   screen. A sale (WON) is only ever set by a person, never automatically.
-- * requested_items: medicines the buyer asked for by name that are not in
--   the catalogue, kept so no request is lost and unmet demand can be counted.
-- * input_source: how the list was built (search, AI text, voice, photo).
-- * enquiry_status_events: who changed which status when (audit log).

ALTER TABLE enquiries DROP CONSTRAINT IF EXISTS enquiries_status_check;
UPDATE enquiries SET status = CASE status
  WHEN 'CONTACTED'         THEN 'UNDER_REVIEW'
  WHEN 'INTERESTED'        THEN 'UNDER_REVIEW'
  WHEN 'AWAITING_RESPONSE' THEN 'QUOTE_SENT'
  WHEN 'CONVERTED'         THEN 'WON'
  ELSE status END;
ALTER TABLE enquiries ADD CONSTRAINT enquiries_status_check CHECK (status IN
  ('NEW', 'UNDER_REVIEW', 'QUOTE_PREPARED', 'QUOTE_SENT', 'WON', 'LOST', 'NO_RESPONSE', 'CANCELLED'));

-- quote_reference may already exist where the quote-chat migration ran.
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS quote_reference TEXT;
ALTER TABLE enquiries
  ADD COLUMN requested_items TEXT[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(requested_items) <= 30),
  ADD COLUMN input_source TEXT
    CHECK (input_source IS NULL OR input_source IN ('search', 'ai_text', 'ai_voice', 'ai_photo')),
  ADD COLUMN quote_amount NUMERIC(12, 2) CHECK (quote_amount IS NULL OR quote_amount >= 0),
  ADD COLUMN quote_currency CHAR(3) CHECK (quote_currency IS NULL OR quote_currency ~ '^[A-Z]{3}$'),
  ADD COLUMN lost_reason TEXT CHECK (lost_reason IS NULL OR length(lost_reason) <= 300),
  ADD COLUMN reviewed_at TIMESTAMPTZ,
  ADD COLUMN quoted_at   TIMESTAMPTZ,
  ADD COLUMN won_at      TIMESTAMPTZ,
  ADD COLUMN closed_at   TIMESTAMPTZ;

-- Earlier requests carry their reference only in the message text.
UPDATE enquiries SET quote_reference = substring(message FROM 'QR-[A-Z0-9]+')
 WHERE quote_reference IS NULL AND message ~ 'QR-[A-Z0-9]+';
CREATE INDEX IF NOT EXISTS enquiries_quote_reference_idx ON enquiries(quote_reference);
CREATE INDEX enquiries_business_created_idx ON enquiries(business_id, created_at DESC);

CREATE TABLE enquiry_status_events (
  id          BIGSERIAL PRIMARY KEY,
  enquiry_id  UUID NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status   TEXT NOT NULL,
  changed_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX enquiry_status_events_enquiry_idx ON enquiry_status_events(enquiry_id, created_at);
