-- Turns a COPY of a development database into a catalogue-only production
-- seed: keeps the product catalogue, images metadata, listings, markets and
-- reference data; removes every customer, order, test account, session,
-- enquiry, analytics event and test business.
--
-- Run ONLY against a scratch copy (prepare-production-data.sh does this). It
-- is one transaction: any error rolls everything back.
--
-- TRUNCATE is used without CASCADE on purpose: if any table not listed here
-- references one of these, PostgreSQL refuses instead of silently emptying
-- it. `users` is DELETEd (not truncated) because catalogue tables reference it
-- with ON DELETE SET NULL (verified_by / reviewed_by), and those rows must
-- survive.

BEGIN;

TRUNCATE
  orders, order_items, order_item_allocations, order_status_history, stock_reservations, shipments,
  payment_attempts, payment_events, refunds,
  carts, cart_items,
  prescriptions, prescription_reviews,
  notifications, support_requests, chat_sessions, chat_messages, enquiries,
  consent_events, data_requests, analytics_events, audit_logs, idempotency_keys,
  otp_challenges, mfa_challenges, sessions, staff_mfa,
  affiliates, affiliate_referrals,
  business_customers, addresses, customer_profiles,
  business_staff, platform_admins, user_roles,
  inventory_movements;

DELETE FROM users;

-- Only the default storefront (tenancy.DefaultBusinessID) is kept; demo and
-- test businesses go, with their listings and stock (ON DELETE CASCADE).
DELETE FROM businesses WHERE slug <> 'medicart-demo';
UPDATE businesses SET name = 'OneTrueDose', tagline = 'Medicine information catalogue', support_whatsapp = NULL
 WHERE slug = 'medicart-demo';

-- Undo any local-development regulatory override: the India market goes back
-- to its recorded state (live as the catalogue source, Rx sales OFF, no
-- legal sign-off). Ordering is off in production regardless
-- (FEATURE_ORDERING_ENABLED=false).
UPDATE markets
   SET rx_sales_enabled = FALSE,
       legal_basis = 'GRANDFATHERED',
       legal_signoff_by = NULL,
       legal_signoff_at = NULL,
       legal_notes = 'Existing market before migration 000014. Indian e-pharmacy regulatory checklist not yet signed off; Rx sales stay disabled.'
 WHERE code = 'IN';

-- No other market may be open or selling.
UPDATE markets SET rx_sales_enabled = FALSE WHERE code <> 'IN';

-- The image pipeline stores absolute public URLs. Rebase anything that
-- points at a development server onto the production files URL (psql
-- variable files_base, e.g. https://api.onetruedose.com/files).
UPDATE product_images
   SET storage_key = :'files_base' || substring(storage_key from '^https?://[^/]+/files(/.*)$')
 WHERE storage_key ~ '^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?/files/';
UPDATE product_images
   SET original_storage_key = :'files_base' || substring(original_storage_key from '^https?://[^/]+/files(/.*)$')
 WHERE original_storage_key ~ '^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?/files/';

COMMIT;
