-- OneTrueDose support centre: knowledge base, "talk to a human" and
-- authenticity reports, and anonymous usage events for staff insights.
-- Additive: the faqs and support_requests tables from migration 6 are empty
-- in every deployment so far; they gain a storefront and the new fields.

-- Knowledge base (faqs): one set of answers per storefront, editable by staff.
ALTER TABLE faqs ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES businesses(id) ON DELETE CASCADE;
ALTER TABLE faqs ADD COLUMN IF NOT EXISTS slug TEXT CHECK (slug IS NULL OR slug ~ '^[a-z0-9-]{2,60}$');
ALTER TABLE faqs ADD COLUMN IF NOT EXISTS keywords TEXT NOT NULL DEFAULT '' CHECK (length(keywords) <= 1500);
ALTER TABLE faqs ADD COLUMN IF NOT EXISTS quick_action TEXT CHECK (quick_action IS NULL OR length(quick_action) <= 80);
ALTER TABLE faqs ADD COLUMN IF NOT EXISTS related TEXT[] NOT NULL DEFAULT '{}';
-- An answer the business has yet to give (returns, payment methods...): the
-- assistant says it has no confirmed information instead of guessing.
ALTER TABLE faqs ADD COLUMN IF NOT EXISTS needs_business_input BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS faqs_business_slug_idx ON faqs (business_id, slug)
  WHERE business_id IS NOT NULL AND slug IS NOT NULL;

-- Support requests: per storefront; a request for help or a report about a
-- product, packaging or quotation.
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES businesses(id) ON DELETE CASCADE;
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'help' CHECK (kind IN ('help', 'report'));
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS report_type TEXT CHECK (report_type IS NULL OR report_type IN
  ('suspicious_packaging', 'incorrect_information', 'damaged_packaging', 'suspected_counterfeit', 'incorrect_quotation', 'other'));
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS enquiry_reference TEXT CHECK (enquiry_reference IS NULL OR length(enquiry_reference) <= 40);
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS product_slug TEXT CHECK (product_slug IS NULL OR length(product_slug) <= 200);
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS conversation_summary TEXT CHECK (conversation_summary IS NULL OR length(conversation_summary) <= 4000);
ALTER TABLE support_requests ADD COLUMN IF NOT EXISTS staff_notes TEXT CHECK (staff_notes IS NULL OR length(staff_notes) <= 2000);
ALTER TABLE support_requests DROP CONSTRAINT IF EXISTS support_requests_category_check;
ALTER TABLE support_requests ADD CONSTRAINT support_requests_category_check CHECK (category IN (
  'MEDICINE_ENQUIRY', 'QUOTATION', 'PRODUCT_INFORMATION', 'SUPPLIER_CONCERN', 'PAYMENT_QUESTION', 'DELIVERY_QUESTION',
  'PRESCRIPTION_UPLOAD', 'PRIVACY_CONCERN', 'TECHNICAL_ISSUE', 'AUTHENTICITY_REPORT',
  'ORDER_ISSUE', 'PAYMENT_ISSUE', 'DELIVERY_ISSUE', 'PRODUCT_QUERY', 'PRESCRIPTION_QUERY', 'PHARMACIST_CONSULT', 'REFUND_REQUEST', 'OTHER'));
CREATE INDEX IF NOT EXISTS support_requests_business_idx ON support_requests (business_id, created_at DESC);

-- What the support assistant was asked and whether it had an answer. No
-- contact details: emails, phone numbers and references are removed from
-- the stored question. Kept 180 days.
CREATE TABLE IF NOT EXISTS support_events (
  id          BIGSERIAL PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  session_id  TEXT CHECK (session_id IS NULL OR length(session_id) <= 64),
  kind        TEXT NOT NULL CHECK (kind IN ('question', 'answered', 'unanswered', 'quick_action', 'escalated',
                                            'report', 'status_check', 'medicine_redirect', 'clinical')),
  article     TEXT CHECK (article IS NULL OR length(article) <= 60),
  query       TEXT CHECK (query IS NULL OR length(query) <= 300),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_events_business_idx ON support_events (business_id, created_at DESC);

-- How each medicine the buyer wrote or said was matched (/ai/ask), for the
-- accuracy figures. The text is a medicine name as typed. Kept 180 days.
CREATE TABLE IF NOT EXISTS match_events (
  id          BIGSERIAL PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  source      TEXT NOT NULL CHECK (source IN ('text', 'voice', 'photo')),
  query       TEXT NOT NULL CHECK (length(query) <= 200),
  confirm     TEXT NOT NULL CHECK (confirm IN ('exact', 'choose', 'incomplete', 'none')),
  method      TEXT CHECK (method IS NULL OR length(method) <= 40),
  products    INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS match_events_business_idx ON match_events (business_id, created_at DESC);

-- Staff-reviewed matching problems: what was typed, what should have
-- happened. Nothing changes matching automatically; each becomes a test.
CREATE TABLE IF NOT EXISTS match_corrections (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  query       TEXT NOT NULL CHECK (length(query) BETWEEN 1 AND 200),
  expected    TEXT NOT NULL CHECK (length(expected) BETWEEN 1 AND 300),
  note        TEXT CHECK (note IS NULL OR length(note) <= 1000),
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fixed', 'wont_fix')),
  created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS match_corrections_business_idx ON match_corrections (business_id, status, created_at DESC);
