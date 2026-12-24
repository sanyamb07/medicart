# OneTrueDose brand identity

Status: implemented 2026-12-24. Applies to the OneTrueDose build only
(`VITE_BRAND_NAME=OneTrueDose` puts `data-brand="otd"` on `<html>`); the
MediCart build keeps its original palette and mark from the same code.

## 1. Three directions, evaluated

Scored 1–5 by judgement against the brief's criteria (not user-tested).

| Criterion | A · Deep emerald | B · Medical teal | C · Botanical |
|---|---|---|---|
| Pharmaceutical credibility | 5: reads as established and clinical | 4: clinical, but the default "health-tech" look | 3: warm, but close to herbal and wellness brands, which is the wrong signal for an Rx-only catalogue |
| International appeal | 5 | 5 | 3 |
| Memorability | 4: emerald with ivory and champagne is rare in pharma B2B | 2: teal and navy is what most health platforms use | 4 |
| Sophistication | 5 | 4 | 4 |
| Accessibility | 5: deep green passes AA against white and ivory at every text size | 5 | 3: olive and bronze text fail AA at mid tones |
| Catalogue readability | 5: neutral ivory lets pack photos lead | 4: cool white makes warm pack photos look yellow | 3: cream and stone muddy pack colours |
| Mobile | 5 | 5 | 4 |
| Long-term scalability | 5: continues the existing emerald, so returning buyers still recognise it | 3: a full change of identity | 3 |
| **Total (of 40)** | **39** | **32** | **27** |

**Chosen: A, Deep emerald.** It is the most credible for an Rx-only B2B
catalogue, keeps what returning buyers already know, and becomes distinctive
through a warm ivory ground and a restrained champagne accent. B looks like
every other health platform. C drifts towards herbal remedies. The three are
not mixed.

## 2. Colour system

Tokens are CSS variables (`src/index.css`) read by Tailwind
(`tailwind.config.js`) as `rgb(var(--c-…) / <alpha>)`, so opacity utilities
still work.

| Role | Token | HEX | Where it is used |
|---|---|---|---|
| Primary | brand-600 | `#145C48` | Primary buttons, links, focus ring, selected states |
| Primary dark / hover | brand-700 | `#0F4C3B` | Button hover, logo tile, "in one list." |
| Primary deep | brand-900 | `#0A3227` | Top notice band, assistant header |
| Deepest surface | brand-950 | `#05201A` | Footer |
| Secondary (soft) | brand-50 / 100 | `#EEF5F1` / `#D7E9E0` | Soft buttons, "in list" state, tiles |
| Accent (champagne) | accent-300 / 400 | `#D9C39A` / `#C6A46C` | The dose in the logo, dose dot, footer hairline: decoration only |
| Accent text | accent-700 | `#7D5F2E` | Step numerals (5.6:1 on ivory) |
| Background | canvas | `#FAF8F3` | Page ground (warm ivory) |
| Secondary background | ink-100 | `#F3F1EC` | Image tiles, chips, quiet panels |
| Card surface | white | `#FFFFFF` | Cards and forms on the ivory ground |
| Elevated surface | white + shadow-pop | `#FFFFFF` | Menus, dialogs, the assistant |
| Primary text | ink-900 | `#1B1C18` | Headings and body (16.1:1 on ivory) |
| Secondary text | ink-600 | `#4B4A45` | Paragraphs (8.4:1) |
| Muted text | ink-400 / 500 | `#6B6A63` / `#5E5D57` | Captions and meta (5.1:1 / 6.2:1) |
| Borders | ink-200 | `#E7E3DB` | Cards, inputs |
| Dividers | ink-200 / white 10% | `#E7E3DB` | Lists; on dark surfaces `white/10` |
| Disabled | ink-200 bg, ink-400 text | | Disabled buttons |
| Focus | brand-500 ring | `#2B745D` | 2 px ring, 2 px offset |
| Success | save-600 / 700 | `#079455` / `#067647` | Unchanged |
| Warning / Rx | rx-600 / 700 | `#B54708` / `#93370D` | "Rx required", cautions: unchanged |
| Error | red-700 on red-50 | `#B42318` on `#FEF3F2` | Form errors (6.1:1) |
| Information | brand-700 on brand-50 | | Notices |

Rules: the primary colour covers about a tenth of a screen (actions, links,
the top band and footer); everything else is ivory, white and charcoal.
Champagne is never used for text below 700 and never for actions.

A dark mode is not built. The dark values in use are the band (brand-900),
the footer (brand-950) and the assistant header (brand-900), with ivory or
brand-100 text (10:1 or better).

### Contrast (WCAG 2.1, measured)

| Pair | Ratio |
|---|---|
| ink-900 on canvas | 16.14 |
| ink-600 on canvas | 8.37 |
| ink-400 on canvas | 5.12 |
| ink-400 on ink-100 (tiles) | 4.81 |
| white on brand-600 (buttons) | 7.91 |
| brand-600 on canvas (links) | 7.45 |
| brand-700 on brand-50 (soft buttons) | 8.96 |
| accent-700 on canvas (step numerals) | 5.58 |
| brand-100 on brand-900 (band) | 11.09 |
| accent-200 on brand-900 (band link) | 9.79 |
| ink-300 on brand-950 (footer text) | 10.38 |
| rx-700 on rx-50 (Rx tag) | 7.21 |
| red-700 on red-50 (errors) | 6.05 |

## 3. Signature

- **The dose mark**: one champagne dose held in an open ivory ring on a deep
  emerald tile (`LogoMark`, `public/favicon-otd.svg`). It replaces the
  rounded cross, which the brief ruled out as generic.
- **The dose dot**: the same ring and dose, at 10 px, before every section
  label (`.eyebrow` on OneTrueDose).
- **Emerald bookends**: every page opens with the deep emerald notice band
  and closes with the emerald footer, separated from the page by a champagne
  hairline.
- **Ivory ground, white cards**: pack photos sit on a warm tile (ink-100,
  multiplied), so photos from different sources look like one set.
- **The ring in the hero**: the logo's open ring drawn once, at 7% opacity,
  behind the home page hero. No grid, no gradient field.

## 4. Typography

Kept, after evaluation: **Plus Jakarta Sans** (600–800) for headings and
**Inter** (400–700) for interface, body, product names and data.

- Jakarta's geometric, slightly wide forms give headings a confident,
  modern voice. Inter is one of the most legible faces for dense catalogue
  data (tabular numerals, `cv11` single-storey a).
- Both are self-hosted, with fallbacks tuned to their measured widths.
  Lighthouse shows CLS 0.001. A new face would cost a font download on every
  first visit and new fallback tuning, for less recognition than the colour
  system gives.
- A serif display face (Fraunces, Newsreader) was considered for the
  "established" register. It was rejected: it reads as editorial rather than
  clinical, and it weakens product names when the two are mixed on one card.

Scale (unchanged): H1 2rem → 2.75rem → 3.4rem, tracking −0.025em. Section
titles 1.25rem → 1.5rem. Body 15–16 px. Meta 12–13 px. The floor is 12 px for
anything a buyer must read.

## 5. Interaction language

- Buttons: 150 ms colour change, `scale(0.98)` on press.
- Cards: border and shadow on hover. When a product is already on the quote
  list, its card keeps an emerald border, so picks are visible in a long
  catalogue.
- Toasts: one at a time per message. Removing a product from the quote list
  offers **Undo** for 6 s, putting it back in the same place with the same
  quantity.
- Form errors: one shared box (`FormError`) with an icon and plain words,
  brought into view. A network failure says that nothing was sent and that
  the details are still on the page.
- `prefers-reduced-motion` turns every transition and animation down to 1 ms.

## 6. Returning buyers

Only features that work are shown:

- **Your quote list**: on home, a link to the list when it has items
  (saved on the device).
- **Recently viewed**: on home, right under the hero for returning visitors.
- **Saved products** (wishlist), and **enquiry status** by reference, both
  existing.
- Not built: server-side saved lists or accounts for buyers (see
  `onetruedose-scorecard.md`, proposals).

## 7. Measured after release (Lighthouse, live site, 2026-12-24)

Lighthouse runs on throttled settings, so single runs vary by a few points.

| Page | Mobile perf | Desktop perf | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| Home | 88 | 90–94 | 100 (desktop 99 → 100 after fix) | 100 | 100 |
| Products | 88 | 93–96 | 100 (desktop 96 → 100 after fix) | 100 | 100 |
| Product page | 78 | 86 | 100 | 100 | 100 |
| Quote list | 85 | 60 | 100 | 100 | 66 (noindex by design) |
| Manufacturers | 93 | 95 | 100 | 100 | 100 |

CLS is 0.001–0.013 everywhere. Known gaps:

- **Quote list on a direct visit:** its page is built in the browser, so
  Lighthouse measures the wait for the script. Buyers usually reach it from
  inside the site, where it opens without a page load.
- **Product page, mobile LCP:** 4.2 s on simulated slow 4G, even though the
  photo is already preloaded. The photo shares the connection with the
  stylesheet and fonts.
