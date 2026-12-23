# OneTrueDose SEO backlog

Regenerated every night from the audit, the live checks and Core Web Vitals (23 Dec 2026, 9:16 am IST). Ranked by priority, then impact × confidence ÷ risk. "Human" items need catalogue data or medical/regulatory review and are never filled in automatically. "Code" items reach the site only through a normal, approved deploy.

| # | P | Issue | Count | Impact | Confidence | Risk | Who / how |
|---|---|---|---|---|---|---|---|
| 1 | P2 | Title longer than 70 characters | 142 | low | high | low | Automatic once approved: shorten generated titles over 70 characters (code change → normal deploy) |
| 2 | P3 | Indexable product without manufacturer (catalogue data) | 2,192 | high | high | low | Human: add the manufacturer to each product in Admin → Products (from the pack or the maker's site, never guessed) |
| 3 | P3 | Indexable product without a real photo (catalogue data) | 1,962 | high | high | low | Human: approve real pack photos (photo pipeline; maker sites first) |
| 4 | P3 | Performance: / LCP needs improvement, TBT poor | 1 | medium | medium | low | Investigate with the Lighthouse report (largest element, network); measure again after any change |
| 5 | P3 | Performance: /products LCP poor | 1 | medium | medium | low | Investigate with the Lighthouse report (largest element, network); measure again after any change |
| 6 | P3 | Performance: /products/a-ret-0-5-gel-20gm-1 LCP needs improvement | 1 | medium | medium | low | Investigate with the Lighthouse report (largest element, network); measure again after any change |
| 7 | P3 | Indexable product without strength (catalogue data) | 934 | medium | high | medium | Human: add the strength from the pack; pharmacist check where unsure |
| 8 | P3 | Indexable product without composition (catalogue data) | 26 | medium | high | medium | Human: add the composition (pharmacist check) |

## Examples

- **Title longer than 70 characters**: /products/a-ret-gel-0-025-20gm-2 (72); /products/a-ret-hc-cream-4 (72); /products/acamprost-333mg-11 (72); /products/acampure-333mg-12 (71); /products/alburel-os-20-100ml-58 (71)
- **Indexable product without manufacturer (catalogue data)**: a-ret-0-5-gel-20gm-1; a-ret-gel-0-025-20gm-2; abd-400mg-5; abd-plus-tab-6; abd-suspension-7
- **Indexable product without a real photo (catalogue data)**: a-ret-0-5-gel-20gm-1; a-ret-gel-0-025-20gm-2; abd-400mg-5; abd-plus-tab-6; abd-suspension-7
- **Performance: / LCP needs improvement, TBT poor**: lab only (lighthouse (local)): LCP 3267 ms, CLS 0.000, TBT 845 ms
- **Performance: /products LCP poor**: lab only (lighthouse (local)): LCP 4766 ms, CLS 0.000, TBT 172 ms
- **Performance: /products/a-ret-0-5-gel-20gm-1 LCP needs improvement**: lab only (lighthouse (local)): LCP 3111 ms, CLS 0.000, TBT 10 ms
- **Indexable product without strength (catalogue data)**: a-ret-hc-cream-4; abd-plus-tab-6; abd-suspension-7; acampol-tab-9; acamprol-tab-10
- **Indexable product without composition (catalogue data)**: ashwagandha-500mg-177; castor-oil-457; cd-glucose-monitor-kit-463; cetaphil-moist-cream-80gm-517; d-50mg-680

## Standing items (not measured automatically)

- Search Console: verify the domain property and submit https://onetruedose.com/sitemap.xml (owner).
- Reviewed content section: original, sourced articles with a named, real reviewer before publishing (owner/editorial).
- Manufacturer pages: add a short, sourced description per manufacturer (human).
- Pharmacist check of the 62 products hidden for suspect strengths (human).
