-- A business enquiry needs only a contact, a country and the medicines. The
-- company's own details are optional: staff ask for them before a quotation.
-- "quoted" still needs a completed check (business_enquiries_quote_after_verify).
ALTER TABLE business_enquiries
  ALTER COLUMN company_name         DROP NOT NULL,
  ALTER COLUMN registration_country DROP NOT NULL,
  ALTER COLUMN registration_number  DROP NOT NULL,
  ALTER COLUMN licence_details      DROP NOT NULL,
  ALTER COLUMN buyer_type           DROP NOT NULL,
  ALTER COLUMN quantities           DROP NOT NULL;
