-- WhatsApp conversations that staff want to follow up. Additive: one new table.
--
-- WhatsApp Business app chats cannot reach the website by themselves, so a
-- member of staff records the contact here. The chat itself is never copied,
-- and medicines, prescriptions and health details do not belong here: they
-- stay with the website enquiry named in enquiry_reference.
CREATE TABLE IF NOT EXISTS whatsapp_contacts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id       UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  reference         TEXT NOT NULL UNIQUE CHECK (reference ~ '^WA-[A-Z0-9]{8}$'),
  category          TEXT NOT NULL CHECK (category IN ('business', 'individual')),
  company_name      TEXT NOT NULL DEFAULT '' CHECK (length(company_name) <= 200),
  contact_name      TEXT NOT NULL CHECK (length(contact_name) BETWEEN 1 AND 120),
  contact_phone     TEXT NOT NULL CHECK (contact_phone ~ '^\+?[0-9]{7,15}$'),
  contact_email     TEXT NOT NULL DEFAULT '' CHECK (length(contact_email) <= 254),
  country           TEXT NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  source            TEXT NOT NULL CHECK (source IN
                      ('website', 'instagram', 'youtube', 'linkedin', 'qr_code', 'search', 'referral', 'other', 'unknown')),
  enquiry_reference TEXT NOT NULL DEFAULT '' CHECK (enquiry_reference ~ '^((QR|BE|SR)-[A-Z0-9]{8})?$'),
  status            TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN
                      ('NEW', 'ACKNOWLEDGED', 'UNDER_REVIEW', 'VERIFICATION_PENDING', 'VERIFIED',
                       'QUOTATION_PENDING', 'QUOTATION_SENT', 'FOLLOW_UP', 'COMPLETED', 'CLOSED')),
  assigned_to       UUID REFERENCES users(id) ON DELETE SET NULL,
  next_action       TEXT NOT NULL DEFAULT '' CHECK (length(next_action) <= 300),
  next_action_on    DATE,
  notes             TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  received_at       TIMESTAMPTZ NOT NULL,
  replied_at        TIMESTAMPTZ,
  verified_at       TIMESTAMPTZ,
  quoted_at         TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  -- The person asked not to be messaged again. Kept so the request is honoured.
  opted_out_at      TIMESTAMPTZ,
  created_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_contacts_company CHECK (category <> 'business' OR length(company_name) >= 2),
  -- Company checks and quotations are for businesses, and no quotation comes
  -- before a completed check (the same rule as business_enquiries).
  CONSTRAINT whatsapp_contacts_business_steps CHECK (category = 'business' OR status NOT IN
    ('VERIFICATION_PENDING', 'VERIFIED', 'QUOTATION_PENDING', 'QUOTATION_SENT')),
  CONSTRAINT whatsapp_contacts_quote_after_check CHECK (status NOT IN ('QUOTATION_PENDING', 'QUOTATION_SENT') OR verified_at IS NOT NULL),
  CONSTRAINT whatsapp_contacts_reply_order CHECK (replied_at IS NULL OR replied_at >= received_at)
);
CREATE INDEX IF NOT EXISTS whatsapp_contacts_list_idx ON whatsapp_contacts (business_id, received_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_contacts_phone_idx ON whatsapp_contacts (business_id, contact_phone);
