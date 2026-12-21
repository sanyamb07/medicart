-- SEO support: one definition of which product pages belong in search
-- results, and permanent redirects for product slugs that change.

-- Old slugs keep working: the site build turns these into 301s and the API
-- resolves them to the current product.
CREATE TABLE product_slug_history (
  old_slug   TEXT PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX product_slug_history_product_idx ON product_slug_history (product_id);

CREATE FUNCTION products_record_slug_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- The new slug is live again, so it must not also redirect somewhere.
  DELETE FROM product_slug_history WHERE old_slug = NEW.slug;
  INSERT INTO product_slug_history (old_slug, product_id) VALUES (OLD.slug, NEW.id)
  ON CONFLICT (old_slug) DO UPDATE SET product_id = EXCLUDED.product_id, changed_at = now();
  RETURN NEW;
END $$;

CREATE TRIGGER products_slug_history AFTER UPDATE OF slug ON products
  FOR EACH ROW WHEN (OLD.slug IS DISTINCT FROM NEW.slug) EXECUTE FUNCTION products_record_slug_change();

-- A strength recorded in mg where the medicine is dosed in micrograms
-- ("levothyroxine 100MG"). Only a data check: it holds the page out of search
-- until the strength is corrected; it changes nothing on the product.
CREATE FUNCTION suspect_strength_unit(generic TEXT, strength TEXT) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE((
    SELECT (g ~ 'thyrox|liothyr' AND n >= 1)
        OR (g ~ 'budesonide|fluticas|salmeterol|formoterol' AND n >= 20)
        OR (g !~ '[+&,]|\mand\M|\mwith\M' AND (
              (g ~ 'misoprost' AND n >= 1)
           OR (g ~ 'cobalamin' AND n >= 100)
           OR (g ~ 'levonorg' AND n >= 5)))
      FROM (SELECT lower(generic) AS g,
                   (regexp_match(strength, '^\s*([0-9]+(?:\.[0-9]+)?)\s*mg', 'i'))[1]::numeric AS n) x
  ), FALSE)
$$;

-- seo_products: every product page a storefront serves, and whether search
-- engines should index it. The page's robots tag, its canonical URL and the
-- sitemap all read this view, so they cannot disagree.
--   index       indexable
--   duplicate   same name, composition, strength, form and pack as an earlier
--               SKU: stays reachable, canonical points at that SKU
--   controlled  controlled or abuse-prone medicine: never promoted in search
--   demo        seed and test rows
--   unit_check  strength unit looks wrong (see above)
CREATE VIEW seo_products AS
WITH base AS (
  SELECT sl.business_id, p.id AS product_id, p.sku, p.slug, p.updated_at,
         CASE WHEN p.is_controlled_substance THEN 'controlled'
              WHEN p.sku ~ '^(MC-|T-DEMO-|T-SCR-)' THEN 'demo'
              WHEN suspect_strength_unit(p.generic_name, p.strength) THEN 'unit_check'
              ELSE 'index' END AS status,
         concat_ws('|',
           regexp_replace(lower(p.name), '[^a-z0-9.%]+', '', 'g'),
           regexp_replace(lower(COALESCE(p.generic_name, '')), '[^a-z0-9.%+]+', '', 'g'),
           regexp_replace(lower(COALESCE(p.strength, '')), '[^a-z0-9.%]+', '', 'g'),
           COALESCE(p.dosage_form, ''),
           regexp_replace(lower(COALESCE(p.pack_size, '')), '[^a-z0-9.%]+', '', 'g')) AS dup_key
    FROM storefront_listings sl JOIN products p ON p.id = sl.product_id
), ranked AS (
  SELECT base.*, first_value(slug) OVER (PARTITION BY business_id, status, dup_key ORDER BY sku) AS first_slug
    FROM base
)
SELECT business_id, product_id, slug, updated_at,
       CASE WHEN status = 'index' AND slug <> first_slug THEN 'duplicate' ELSE status END AS index_status,
       CASE WHEN status = 'index' THEN first_slug ELSE slug END AS canonical_slug
  FROM ranked;

-- Marketing company behind each listing, from the same field the product
-- page shows ("Marketed by X; manufactured by Y"). NULL when not confirmed.
CREATE VIEW product_makers AS
SELECT product_id, name,
       trim(BOTH '-' FROM regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')) AS slug
  FROM (
    SELECT p.id AS product_id,
           NULLIF(trim(BOTH ' ,.' FROM regexp_replace(
             (regexp_match(p.manufacturer_info, '^Marketed by\s+([^;]+)', 'i'))[1],
             '\m(Pvt|Private|Ltd|Limited|LLP)\M\.?', '', 'gi')), '') AS name
      FROM products p WHERE p.manufacturer_info IS NOT NULL
  ) m WHERE name IS NOT NULL;
