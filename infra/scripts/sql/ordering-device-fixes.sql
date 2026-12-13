-- Three devices are catalogued as TABLET, which would sell them in strips of 10.
UPDATE products SET dosage_form='DEVICE', max_qty_per_order=10
 WHERE sku IN ('IMP-0772','IMP-2022','IMP-2067') AND dosage_form='TABLET' AND NOT requires_prescription;
UPDATE product_images SET storage_key='/img/forms/device.svg'
 WHERE is_placeholder AND storage_key='/img/forms/tablet.svg'
   AND product_id IN (SELECT id FROM products WHERE sku IN ('IMP-0772','IMP-2022','IMP-2067'));
