# Global marketing analytics

## Principles
- **First-party and consent-gated.** Events go to our own `analytics_events` table (`POST /api/v1/analytics/events`), and only when the visitor's market doesn't require opt-in or the visitor has opted in (`lib/analytics.ts`).
- **No health information leaves the site.**
  - Events carry codes and counts only: a country code, a buyer type, a slug, a length.
  - We never send what someone typed: no search words, medicine names, names, emails or notes.
  - GA4, when the build sets `VITE_GA4_ID`, receives only public catalogue page paths. `/business-enquiry`, `/quote`, `/trust/*`, `/guides/*` and the country pages are not sent to Google.
- **Visitor country.** The API adds `visitorCountry` (two letters, from Cloudflare's `CF-IPCountry`) to every stored event. It never stores the IP address or a city, and the browser can't set it. Recorded from the release of 30 December 2026; earlier events have none. It is not the same as `country`, the market a page or form was about.
- **Closed vocabulary.** The API rejects any event name not on the list (`internal/analytics/analytics.go`). The list below is the complete list.

## Events
| Event | Sent when | Properties |
|---|---|---|
| `search_performed` | A search is submitted | `query_len` |
| `search_no_results` | A search returns nothing | `query_len` |
| `product_viewed` | A product page opens | `productId`, `pricePaise` |
| `manufacturer_viewed` | A manufacturer page opens (first page) | `maker` (slug) |
| `country_page_viewed` | `/us`, `/uk` or `/au` opens | `country` (US, GB, AU) |
| `trust_page_viewed` | A `/trust/*` topic opens | `topic` (slug) |
| `business_enquiry_started` | First field typed on `/business-enquiry` | `country` (preselected code or null) |
| `business_enquiry_submitted` | The API stored the enquiry | `country` (destination), `buyerType` |
| `business_enquiry_failed` | The API refused it | `fields` (count of fields to fix), `status` |
| `visit_started` | Once a visit | `landing` (kind of page), `source` (kind of place it came from), `campaign` (our own tag) |
| `contact_link_opened` | A tap on a plain email link | `kind`, `page`, and the visit codes |
| `whatsapp_enquiry` | A product enquiry is handed to WhatsApp | `productId`, `rx` |
| `add_to_cart`, `cart_viewed`, `checkout_started`, `payment_*`, `order_completed`, `whatsapp_handoff_opened` | Shop flows (Medikart storefront) | ids, amounts, counts |

`whatsapp_enquiry` was sent by the site but missing from the allowed list, so it had been dropped until 23 December 2026.

## Qualified leads and country reports
- **Qualified lead:** a business enquiry that staff have marked **verified** after checking the company's registration and licence. This is measured from `business_enquiries.verified_at`, not from browser events, so it covers every buyer, with or without consent.
- **Staff report:** Admin → Business enquiries → summary (`GET /api/v1/admin/business-enquiries/summary?days=7|30|90`). It shows:
  - Country page views, forms started and forms sent (consenting visitors only).
  - Enquiries stored and qualified.
  - A table by destination market.
- **Ad-hoc SQL** (read-only), e.g. the funnel by country over 30 days:
  ```sql
  SELECT properties->>'country' AS country, event_name, count(*)
  FROM analytics_events
  WHERE created_at > now() - interval '30 days'
    AND event_name IN ('country_page_viewed', 'business_enquiry_started', 'business_enquiry_submitted')
  GROUP BY 1, 2 ORDER BY 1, 2;
  ```

- **Funnel report** (read-only): `infra/analytics/funnel.sql`. `business_enquiry_started`, `business_enquiry_submitted` and `quote_sent` also carry the visit codes, so a sent form can be traced to the kind of page and place it came from.
- **Automated browsers** that identify themselves (`navigator.webdriver`) are not counted. Counts before 29 December 2026 include them.

## Conversion checks
- **Five-second message test (home page):** owned by the other session, which rewrites the home hero. Method: show the page for five seconds to 5 people who match the audience, then ask "What is this site for, and who is it for?" Record the answers verbatim in this file. Nothing recorded yet.
- **Form drop-off:** `business_enquiry_started` minus `business_enquiry_submitted`, read alongside `business_enquiry_failed.fields`.

## Not done (needs the owner)
- Search Console credentials for the private search report (`docs/CONTINUOUS_SEO_SYSTEM.md`).
- Any advertising pixel or conversion tag. None is installed, and none may be until `docs/SOCIAL_MEDIA_STRATEGY.md` §1 says the channel is allowed.
