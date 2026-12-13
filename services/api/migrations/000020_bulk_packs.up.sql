-- 000020 Bulk packs: tablets and capsules are sold in multiples of 10 pills
-- (strips of 10, boxes of 100). Quantities stay in pills, so pricing,
-- stock and order records are unchanged; only the limits are raised.
ALTER TABLE cart_items DROP CONSTRAINT cart_items_qty_positive;
ALTER TABLE cart_items ADD CONSTRAINT cart_items_qty_positive CHECK (qty > 0 AND qty <= 10000);

-- Per-order cap for pill products: 50 boxes of 100. Only rows still on the
-- old default (10) are raised; a cap staff set deliberately is kept.
UPDATE products SET max_qty_per_order = 5000
 WHERE dosage_form IN ('TABLET', 'CAPSULE') AND max_qty_per_order <= 10;
