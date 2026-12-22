DROP TABLE enquiry_status_events;
DROP INDEX IF EXISTS enquiries_business_created_idx;
ALTER TABLE enquiries
  DROP COLUMN requested_items, DROP COLUMN input_source, DROP COLUMN quote_amount, DROP COLUMN quote_currency,
  DROP COLUMN lost_reason, DROP COLUMN reviewed_at, DROP COLUMN quoted_at, DROP COLUMN won_at, DROP COLUMN closed_at;
-- quote_reference is kept: the quote-chat migration may own it.
ALTER TABLE enquiries DROP CONSTRAINT enquiries_status_check;
UPDATE enquiries SET status = CASE status
  WHEN 'UNDER_REVIEW'   THEN 'CONTACTED'
  WHEN 'QUOTE_PREPARED' THEN 'CONTACTED'
  WHEN 'QUOTE_SENT'     THEN 'AWAITING_RESPONSE'
  WHEN 'WON'            THEN 'CONVERTED'
  WHEN 'NO_RESPONSE'    THEN 'LOST'
  WHEN 'CANCELLED'      THEN 'LOST'
  ELSE status END;
ALTER TABLE enquiries ADD CONSTRAINT enquiries_status_check
  CHECK (status IN ('NEW','CONTACTED','INTERESTED','AWAITING_RESPONSE','CONVERTED','LOST'));
