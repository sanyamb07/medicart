ALTER TABLE enquiries DROP COLUMN IF EXISTS original_input;
DROP INDEX IF EXISTS enquiries_idempotency_idx;
ALTER TABLE enquiries DROP COLUMN IF EXISTS idempotency_key;
DROP TABLE IF EXISTS enquiry_attachments;
