DROP VIEW IF EXISTS product_makers;
DROP VIEW IF EXISTS seo_products;
DROP FUNCTION IF EXISTS suspect_strength_unit(TEXT, TEXT);
DROP TRIGGER IF EXISTS products_slug_history ON products;
DROP FUNCTION IF EXISTS products_record_slug_change();
DROP TABLE IF EXISTS product_slug_history;
