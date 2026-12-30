# OneTrueDose: measuring the buyer experience

Status: 2026-12-24. Defines what we measure, how, and the baseline on that
date. No improvement may be claimed without a before and an after from these
queries over comparable periods.

## How it is measured (privacy)

- `analytics_events` (`services/api/internal/analytics`): a closed list of
  event names. Each event carries an anonymous per-browser id (`anon_id`,
  random, in localStorage) and only codes and counts: never a name, email,
  phone, address, or anything a buyer typed (searches send their length
  only).
- Consent comes from the market's opt-in rule
  (`markets.analytics_opt_in_required`). The visitor's own choice on the
  privacy choices page always wins. Where opt-in applies, nothing is sent
  without it.
- Enquiries themselves (`enquiries`, `business_enquiries`) are the record of
  outcomes; reports use counts, never contact details.
- No third-party analytics scripts. Cloudflare Web Analytics, if switched on,
  is cookieless page counts only.

## Events added 2026-12-24 (quote list funnel)

| Event | When | Properties |
|---|---|---|
| `quote_added` | A product joins the quote list | `slug`, `via` (catalogue / exact / selected), `lines` before adding |
| `quote_list_viewed` | /quote opens with something on the list (once per visit) | `lines`, `written` |
| `quote_review_opened` | "Check and send" opens | `lines`, `channel` |
| `quote_sent` | The enquiry was saved | `lines`, `written`, `channel`, `country`, `files` |
| `quote_failed` | Sending failed | `status` (0 = no connection) |
| `quote_repeated` | "Enquire again" put an earlier list back | `lines` |
| `maker_saved` | A manufacturer was saved | `maker` (slug) |
| `home_viewed` | Home page opened | none |
| `search_result_selected` | A search suggestion was picked | `kind` (product / generic / maker / category / recent / suggest), `position` |
| `assistant_opened` | The assistant panel opened | `view` (launcher / chat / human / status / report) |
| `assistant_message_sent` | A message was sent to the assistant | `quick` (suggested question), `turn` (never the text) |
| `support_request_sent` | A help request or report reached the team | `kind`, `category` |
| `contact_enquiry_sent` / `contact_enquiry_failed` | The contact form | `product` (true/false) / `status` |
| `price_request_started` / `price_request_sent` / `price_request_failed` | The short price request on a medicine page | `country` and `kind` (email or phone) when sent, `status` when refused; never the contact itself |

## Dashboard proposal

One admin page, weekly by default, from the queries below. No per-person rows.

1. **Funnel** (browsers): home or product view → list add → list view → review → sent.
2. **Search**: searches, share with no results, share where a suggestion was picked, position of the pick.
3. **Returning**: browsers seen on 2+ days; enquiries from "Enquire again"; makers saved.
4. **Help**: assistant opens, messages per open, support requests, contact enquiries.
5. **Outcomes** (from `enquiries`): sent, quoted, won, lost; by country code; median time from received to quoted.
6. **Reliability**: send failures by status (0 = no connection, 4xx, 5xx).

Existing: `search_performed`, `search_no_results`, `product_viewed`,
`manufacturer_viewed`, `country_page_viewed`, `trust_page_viewed`,
`business_enquiry_started`, `business_enquiry_submitted`,
`business_enquiry_failed`.

## Indicators

All are per anonymous browser over a period (`created_at` range); `$1`, `$2`
are the period start and end.

| Indicator | Definition | Query |
|---|---|---|
| Search success | Searches that returned results ÷ searches | `1 - count(*) filter (where event_name='search_no_results') / nullif(count(*) filter (where event_name='search_performed'),0)` |
| Product → list | Browsers with `quote_added` ÷ browsers with `product_viewed` | distinct `anon_id` per event |
| List → review | Browsers with `quote_review_opened` ÷ with `quote_list_viewed` | as above |
| Enquiry completion | Browsers with `quote_sent` ÷ with `quote_review_opened` | as above |
| Form abandonment | 1 − (`quote_sent` ÷ `quote_list_viewed`) browsers | as above |
| Send failures | `quote_failed` ÷ (`quote_sent` + `quote_failed`) | event counts |
| Returning visitors | Browsers seen on ≥ 2 distinct days ÷ all browsers | `count(distinct created_at::date) >= 2` per `anon_id` |
| Repeat enquiries | Browsers with ≥ 2 `quote_sent`, plus `quote_repeated` count | per `anon_id` |
| Business enquiries | `business_enquiry_submitted` ÷ `business_enquiry_started` | event counts |
| Page performance | Lighthouse on five key pages after each release; CrUX field data once Google has enough traffic | `docs/design/onetruedose-brand-identity.md` §7 |

Example, funnel by browsers:

```sql
select event_name, count(distinct anon_id)
from analytics_events
where created_at >= $1 and created_at < $2
  and event_name in ('product_viewed','quote_added','quote_list_viewed','quote_review_opened','quote_sent')
group by 1;
```

Bots: product views include crawlers that run scripts. Read the product-view
rows as an upper bound, and compare periods, not absolute rates.

## Baseline (production, read-only, 2026-12-24)

| Measure | Value |
|---|---|
| `product_viewed` | 2,635 events from 2,147 browsers (since 2026-11-24) |
| `manufacturer_viewed` | 63 from 62 browsers (since 2026-12-23) |
| `country_page_viewed` | 91 from 31 browsers |
| `trust_page_viewed` | 26 from 26 browsers |
| `search_performed` / `search_no_results` | 10 / 7, too few to read |
| Quote-list enquiries saved (`enquiries` with a reference) | 14 in total, from 3 distinct contacts, many of them tests |
| Quote funnel events | none (not measured before this release) |

**Reading:** the site has had very little real enquiry traffic. The new
quote funnel events start from zero on release, so the first meaningful
comparison is two to four weeks after it.

## Not measured, deliberately

- What buyers type (search text, medicine names, notes).
- Anything that links an anonymous browser to an enquiry's contact details.
