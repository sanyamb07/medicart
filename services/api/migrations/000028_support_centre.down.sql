DROP TABLE IF EXISTS match_corrections;
DROP TABLE IF EXISTS match_events;
DROP TABLE IF EXISTS support_events;
DROP INDEX IF EXISTS support_requests_business_idx;
ALTER TABLE support_requests DROP CONSTRAINT IF EXISTS support_requests_category_check;
DELETE FROM support_requests WHERE category NOT IN ('ORDER_ISSUE', 'PAYMENT_ISSUE', 'DELIVERY_ISSUE', 'PRODUCT_QUERY',
  'PRESCRIPTION_QUERY', 'PHARMACIST_CONSULT', 'REFUND_REQUEST', 'OTHER');
ALTER TABLE support_requests ADD CONSTRAINT support_requests_category_check CHECK (category IN (
  'ORDER_ISSUE', 'PAYMENT_ISSUE', 'DELIVERY_ISSUE', 'PRODUCT_QUERY', 'PRESCRIPTION_QUERY', 'PHARMACIST_CONSULT', 'REFUND_REQUEST', 'OTHER'));
ALTER TABLE support_requests DROP COLUMN IF EXISTS staff_notes, DROP COLUMN IF EXISTS conversation_summary,
  DROP COLUMN IF EXISTS product_slug, DROP COLUMN IF EXISTS enquiry_reference, DROP COLUMN IF EXISTS report_type,
  DROP COLUMN IF EXISTS kind, DROP COLUMN IF EXISTS business_id;
DROP INDEX IF EXISTS faqs_business_slug_idx;
ALTER TABLE faqs DROP COLUMN IF EXISTS needs_business_input, DROP COLUMN IF EXISTS related, DROP COLUMN IF EXISTS quick_action,
  DROP COLUMN IF EXISTS keywords, DROP COLUMN IF EXISTS slug, DROP COLUMN IF EXISTS business_id;
