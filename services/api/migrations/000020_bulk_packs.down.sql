UPDATE products SET max_qty_per_order = 10
 WHERE dosage_form IN ('TABLET', 'CAPSULE') AND max_qty_per_order = 5000;
UPDATE cart_items SET qty = 100 WHERE qty > 100;
ALTER TABLE cart_items DROP CONSTRAINT cart_items_qty_positive;
ALTER TABLE cart_items ADD CONSTRAINT cart_items_qty_positive CHECK (qty > 0 AND qty <= 100);
