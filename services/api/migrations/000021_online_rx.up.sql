-- Prescription medicines that a pharmacist has cleared for online sale.
-- Off for every product until someone decides otherwise, and never possible
-- for a controlled substance.
ALTER TABLE products ADD COLUMN online_rx_approved BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE products ADD CONSTRAINT products_no_online_controlled
  CHECK (NOT (online_rx_approved AND is_controlled_substance));
