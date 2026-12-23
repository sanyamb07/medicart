-- Business (B2B) enquiries from licensed companies: pharmacies, wholesalers,
-- distributors, importers. Additive: a new table only.
--
-- A company is checked before any quotation: status goes new → verifying →
-- verified (or rejected) → quoted → closed. "quoted" is accepted only after
-- "verified" (enforced in internal/bizenquiry and here).
CREATE TABLE IF NOT EXISTS business_enquiries (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id          UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  reference            TEXT NOT NULL UNIQUE CHECK (reference ~ '^BE-[A-Z0-9]{8}$'),

  company_name         TEXT NOT NULL CHECK (length(company_name) BETWEEN 2 AND 200),
  registration_country TEXT NOT NULL CHECK (registration_country ~ '^[A-Z]{2}$'),
  registration_number  TEXT NOT NULL CHECK (length(registration_number) BETWEEN 2 AND 80),
  licence_details      TEXT NOT NULL CHECK (length(licence_details) BETWEEN 2 AND 500),
  buyer_type           TEXT NOT NULL CHECK (buyer_type IN
                         ('wholesaler', 'distributor', 'importer', 'pharmacy', 'hospital', 'procurement', 'other')),
  contact_name         TEXT NOT NULL CHECK (length(contact_name) BETWEEN 1 AND 120),
  contact_email        CITEXT NOT NULL CHECK (length(contact_email) BETWEEN 3 AND 254),
  contact_phone        TEXT NOT NULL CHECK (contact_phone ~ '^\+?[0-9]{7,15}$'),
  products             TEXT NOT NULL CHECK (length(products) BETWEEN 2 AND 2000),
  quantities           TEXT NOT NULL CHECK (length(quantities) BETWEEN 1 AND 1000),
  destination_market   TEXT NOT NULL CHECK (destination_market ~ '^[A-Z]{2}$'),
  message              TEXT CHECK (message IS NULL OR length(message) <= 2000),

  status               TEXT NOT NULL DEFAULT 'new'
                         CHECK (status IN ('new', 'verifying', 'verified', 'rejected', 'quoted', 'closed')),
  verified_at          TIMESTAMPTZ,
  staff_notes          TEXT CHECK (staff_notes IS NULL OR length(staff_notes) <= 2000),
  handled_by           UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- No quotation without a completed check.
  CONSTRAINT business_enquiries_quote_after_verify CHECK (status <> 'quoted' OR verified_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS business_enquiries_business_idx ON business_enquiries (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS business_enquiries_status_idx ON business_enquiries (business_id, status);
