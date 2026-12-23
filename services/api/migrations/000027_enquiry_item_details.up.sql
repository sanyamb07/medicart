-- Per-item record of how each medicine in a quote request was chosen: what
-- the buyer wrote, how it was matched (exact / chosen by the buyer / product
-- page / kept as written) and any corrections. Additive only.
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS item_details JSONB
  CHECK (item_details IS NULL OR (jsonb_typeof(item_details) = 'array' AND jsonb_array_length(item_details) <= 80));
