-- Enquiry funnel, last 30 days. Read-only; run with psql against the live
-- database (docs/GLOBAL_MARKETING_ANALYTICS.md). Browser events cover only
-- visitors whose market or choice allows them, so they undercount; stored
-- enquiries are complete. No personal details are selected.
\pset pager off
BEGIN TRANSACTION READ ONLY;

\echo '1. Visitors reaching each step (a visitor counts once a step)'
WITH e AS (
  SELECT event_name, anon_id FROM analytics_events
  WHERE created_at > now() - interval '30 days' AND anon_id IS NOT NULL
), v AS (SELECT anon_id, count(*) AS events FROM e GROUP BY 1)
SELECT s.step, s.label,
       count(DISTINCT e.anon_id) AS visitors,
       count(DISTINCT e.anon_id) FILTER (WHERE v.events > 1) AS visitors_with_more_than_one_action
FROM (VALUES (1, 'Any page', NULL), (2, 'Viewed a product', 'product_viewed'), (3, 'Added to the quote list', 'quote_added'),
             (4, 'Opened the quote list', 'quote_list_viewed'), (5, 'Reviewed the list', 'quote_review_opened'), (6, 'Sent the list', 'quote_sent'),
             (7, 'Started the business form', 'business_enquiry_started'), (8, 'Business form refused', 'business_enquiry_failed'),
             (9, 'Sent the business form', 'business_enquiry_submitted'), (10, 'Sent a WhatsApp enquiry', 'whatsapp_enquiry'),
             (11, 'Tapped an email or WhatsApp link', 'contact_link_opened'),
             (12, 'Started a price request', 'price_request_started'), (13, 'Sent a price request', 'price_request_sent')) s(step, label, name)
LEFT JOIN e ON s.name IS NULL OR e.event_name = s.name
LEFT JOIN v USING (anon_id)
GROUP BY 1, 2 ORDER BY 1;

\echo '2. Where visits began (from the release that adds visit_started)'
SELECT properties->>'source' AS source, properties->>'landing' AS landing, properties->>'campaign' AS campaign, count(DISTINCT anon_id) AS visitors
FROM analytics_events WHERE event_name = 'visit_started' AND created_at > now() - interval '30 days'
GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 25;

\echo '3. Forms and lists sent, by source and first page'
SELECT event_name, properties->>'source' AS source, properties->>'landing' AS landing, properties->>'country' AS country, count(*)
FROM analytics_events WHERE event_name IN ('business_enquiry_submitted', 'quote_sent', 'price_request_sent') AND created_at > now() - interval '30 days'
GROUP BY 1, 2, 3, 4 ORDER BY 5 DESC;

\echo '4. Enquiries stored (every buyer, each counted once)'
SELECT to_char(created_at, 'IYYY-"W"IW') AS week, channel, country_code, count(*) AS enquiries,
       count(*) FILTER (WHERE reviewed_at IS NOT NULL) AS reviewed, count(*) FILTER (WHERE quoted_at IS NOT NULL) AS quoted,
       count(*) FILTER (WHERE won_at IS NOT NULL) AS won
FROM enquiries WHERE created_at > now() - interval '90 days' GROUP BY 1, 2, 3 ORDER BY 1 DESC, 4 DESC;

\echo '5. Business enquiries (the north star is the "qualified" column)'
SELECT to_char(created_at, 'YYYY-MM') AS month, destination_market, buyer_type, count(*) AS received,
       count(*) FILTER (WHERE verified_at IS NOT NULL) AS qualified
FROM business_enquiries GROUP BY 1, 2, 3 ORDER BY 1 DESC, 4 DESC;

\echo '6. Visitors by country (recorded from 30 December 2026; one-action visitors are often robots)'
WITH v AS (
  SELECT anon_id, max(properties->>'visitorCountry') AS country, count(*) AS events,
         bool_or(event_name = 'product_viewed') AS product, bool_or(event_name IN ('quote_sent', 'price_request_sent', 'business_enquiry_submitted', 'whatsapp_enquiry')) AS enquired
  FROM analytics_events WHERE created_at > now() - interval '30 days' AND properties ? 'visitorCountry' GROUP BY 1
)
SELECT country, count(*) AS visitors, count(*) FILTER (WHERE events > 1) AS more_than_one_action,
       count(*) FILTER (WHERE product) AS viewed_a_product, count(*) FILTER (WHERE enquired) AS enquired
FROM v GROUP BY 1 ORDER BY 2 DESC;

\echo '7. Products viewed from outside India'
SELECT e.properties->>'visitorCountry' AS country, coalesce(p.name, e.properties->>'productId') AS product, count(DISTINCT e.anon_id) AS visitors
FROM analytics_events e LEFT JOIN products p ON p.id::text = e.properties->>'productId'
WHERE e.event_name = 'product_viewed' AND e.created_at > now() - interval '30 days' AND e.properties->>'visitorCountry' <> 'IN'
GROUP BY 1, 2 ORDER BY 3 DESC, 1, 2 LIMIT 50;
ROLLBACK;
