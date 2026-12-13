ALTER TABLE products DROP CONSTRAINT IF EXISTS products_no_online_controlled;
ALTER TABLE products DROP COLUMN IF EXISTS online_rx_approved;
