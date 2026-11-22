-- Reverses 000019. Web-form enquiries would violate the restored CHECK, so
-- they are re-labelled OTHER (their contact details are kept) before it is
-- put back; their message and country columns are dropped.
UPDATE enquiries SET channel = 'OTHER' WHERE channel = 'WEB_FORM';
ALTER TABLE enquiries DROP CONSTRAINT enquiries_channel_check;
ALTER TABLE enquiries ADD CONSTRAINT enquiries_channel_check CHECK (channel IN ('AI_CHAT', 'OTHER'));
ALTER TABLE enquiries DROP COLUMN country_code;
ALTER TABLE enquiries DROP COLUMN message;
