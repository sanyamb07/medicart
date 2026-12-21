-- Several photos per product: what each one shows, and whether we have the
-- right to use it. A photo taken from a maker's own site is genuine, but that
-- alone is not permission, so the default says so.
ALTER TABLE product_images
  ADD COLUMN image_type TEXT NOT NULL DEFAULT 'FRONT'
    CHECK (image_type IN ('FRONT', 'BACK', 'SIDE', 'CONTENTS', 'OTHER')),
  ADD COLUMN license_status TEXT NOT NULL DEFAULT 'UNCONFIRMED'
    CHECK (license_status IN ('UNCONFIRMED', 'PERMISSION_GRANTED', 'LICENSED', 'OWN_PHOTO')),
  ADD COLUMN license_note TEXT,
  -- The publishing batch (at most 50 photos) that put this photo on the site.
  ADD COLUMN publish_batch INTEGER;

-- MCAT categories with their photo priority. Written by catalog-sync -mcat
-- from data/mcat/product_mcats.json; a product can be in several.
CREATE TABLE mcats (
  id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  rank TEXT NOT NULL CHECK (rank IN ('A', 'B', 'C', '-VE'))
);
CREATE TABLE product_mcats (
  mcat_id    UUID NOT NULL REFERENCES mcats(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (mcat_id, product_id)
);
CREATE INDEX product_mcats_product_idx ON product_mcats (product_id);

-- A batch approved on 2026-12-13 left 93 products with an approved photo still
-- marked as showing an illustration. The marker follows the photos.
UPDATE product_enrichment e SET image_status = 'verified', image_research_status = 'APPROVED'
 WHERE image_status <> 'verified'
   AND EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = e.product_id AND NOT i.is_placeholder AND i.verification_status = 'VERIFIED');
