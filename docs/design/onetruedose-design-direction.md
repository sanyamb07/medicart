# OneTrueDose design direction

Written 2026-12-24 for the "world-class global healthcare platform" brief. This
records why the site looks the way it does, so later changes stay in one
language. Code is the source of truth for values: `apps/web/tailwind.config.js`
(tokens) and `apps/web/src/index.css` (component classes).

## How the reference platforms were evaluated

This evaluation draws on the published, well-known patterns of each product.
These sites were not crawled or screenshotted for this document, so treat
specific claims as design reasoning, not measurements.

| Group | What works there | Use on OneTrueDose | Avoid |
|---|---|---|---|
| Consumer pharmacy (Amazon Pharmacy, CVS, Walgreens, Boots, 1mg, PharmEasy, GoodRx) | Search first; composition beside the brand (1mg); clear Rx labelling; price comparison across brands (GoodRx) | Search as the main entry; composition on every card; "other brands with the same salt"; Rx tag | Prices, discounts, delivery promises, coupon urgency, "buy now". OneTrueDose quotes: it does not sell. |
| B2B distribution (McKesson, Cardinal Health) | Account-led ordering; dense, scannable lists; quantities in packs; plain language about licensing | One enquiry list with quantities; licensing stated plainly once; dense product lists for professionals | Gated catalogues. The owner keeps the catalogue public. |
| Commerce (Amazon, Apple, Nike, IKEA, Shopify) | Persistent list/cart access; obvious state after "add"; large, consistent product photography; strong empty states | Quote list always one tap away, with a count; "In list · View" state on the button; consistent square pack-photo frames | Upsell rails, ratings (we have none), urgency |
| Product software (Stripe, Linear, Notion, Wise, Airbnb, Vercel, Arc) | Restrained colour; one accent; strong type hierarchy; generous spacing; trust through explanation (Wise's fee transparency) | One emerald accent on a warm-neutral canvas; a Trust page that explains what is and isn't checked | Decorative gradients, glassmorphism, motion for its own sake |
| Brand (Aesop, Apple) | Calm, editorial typography; confident whitespace | Display face for headings only; short, plain copy | Lifestyle imagery. We show real pack photos or nothing. |

## Decisions

**Colour.** One accent: deep healthcare emerald (`brand`, 600 `#176b55` for
actions, 700 for hover and text links). Neutrals (`ink`) carry a faint green
cast so surfaces sit with the brand. Amber (`rx`) is reserved for prescription
and caution, and green (`save`) for positive state. Both always come with text
or an icon, never colour alone. Text tokens from `ink-400` up pass WCAG AA on
white and on the canvas.

**Type.** Inter for reading and numbers (tabular figures via `.tabular`).
Plus Jakarta Sans for display headings only. 12px is the floor for anything a
buyer needs to read.

**Shape and depth.** Radii run from 8 to 16 to 24px (control, card, panel).
Three shadows: `card` at rest, `cardHover` on hover, `pop` for menus and dialogs.
Borders do most of the separation. Shadows are kept light.

**Imagery.** Real manufacturer pack photos in a square, light frame. A product
without a confirmed photo shows a labelled drawing, never a stand-in.
Manufacturers get a neutral two-letter monogram, because we hold none of their
logos.

**Motion.** 150 to 200ms colour, shadow and transform changes only. Everything
is disabled under `prefers-reduced-motion`.

**Copy.** Plain and factual. No ratings, testimonials, customer counts,
certifications or approval claims. Regulatory notes are short where buyers act
and long only on the Trust page and in the footer notice.

## Layout rules

- Page container `.page`, max 80rem. Content stays centred on wide monitors.
- Phones: a bottom tab bar, a sticky header in portrait, and a header that
  scrolls away when a phone is held sideways. Bars pinned to the bottom add the
  safe area to their own padding.
- Tap targets are at least 40px. Small text links use `.tap` for an invisible
  larger hit area.
- Grids always declare `grid-cols-1` at the smallest size, so long names wrap
  instead of widening the page.
