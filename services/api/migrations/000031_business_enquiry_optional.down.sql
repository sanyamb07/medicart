-- The columns were required before: name what was not given.
UPDATE business_enquiries SET
  company_name         = coalesce(company_name, 'Not given'),
  registration_country = coalesce(registration_country, destination_market),
  registration_number  = coalesce(registration_number, 'Not given'),
  licence_details      = coalesce(licence_details, 'Not given'),
  buyer_type           = coalesce(buyer_type, 'other'),
  quantities           = coalesce(quantities, 'Not given');
ALTER TABLE business_enquiries
  ALTER COLUMN company_name         SET NOT NULL,
  ALTER COLUMN registration_country SET NOT NULL,
  ALTER COLUMN registration_number  SET NOT NULL,
  ALTER COLUMN licence_details      SET NOT NULL,
  ALTER COLUMN buyer_type           SET NOT NULL,
  ALTER COLUMN quantities           SET NOT NULL;
