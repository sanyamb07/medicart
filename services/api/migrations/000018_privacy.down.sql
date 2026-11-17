ALTER TABLE markets DROP COLUMN IF EXISTS analytics_opt_in_required;
ALTER TABLE users DROP COLUMN IF EXISTS anonymised_at;
DROP TABLE IF EXISTS data_requests;
DROP TABLE IF EXISTS consent_events;
