-- 000019 Public enquiry form (catalogue-only mode).
--
-- While online ordering is off, a visitor's only way to act on a product is
-- to ask about it. Enquiries from the website form land in the same table and
-- admin screen as the AI-chat leads, with their own channel value.
--
-- Purely additive: two nullable columns and a wider CHECK. No existing row is
-- changed, and every existing value stays valid under the new constraint.

ALTER TABLE enquiries ADD COLUMN message      TEXT CHECK (message IS NULL OR length(message) <= 2000);
ALTER TABLE enquiries ADD COLUMN country_code CHAR(2) CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$');

ALTER TABLE enquiries DROP CONSTRAINT enquiries_channel_check;
ALTER TABLE enquiries ADD CONSTRAINT enquiries_channel_check
  CHECK (channel IN ('AI_CHAT', 'OTHER', 'WEB_FORM'));
