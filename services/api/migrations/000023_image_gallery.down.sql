ALTER TABLE product_images
  DROP COLUMN image_type,
  DROP COLUMN license_status,
  DROP COLUMN publish_batch, DROP COLUMN license_note;

DROP TABLE product_mcats;
DROP TABLE mcats;
