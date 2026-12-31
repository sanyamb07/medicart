# OneTrueDose current homepage audit

Audited 31 December 2026. This is the live design (commit 907636e), which is
what this branch shows when no preview is chosen. It was inspected in headless
Chromium at 1440 and 390 px (full page) and checked for overflow at 1920,
1280, 1024, 768, 430 and 360 px.

Features exercised at both sizes:

- **Search:** "amlo" gives 7 suggestions; Enter opens `/products?q=amlo`.
- **Add to quote:** the list goes to 1 item, cleared afterwards.
- **Category link:** opens the Antibiotics page.
- **Assistant:** opens.
- **Business enquiry form:** loads with 8 fields; nothing was submitted.
- **Quote list page:** opens.
- **Console:** no errors.

Lighthouse ran on a non-prerendered production build. The figures compare
designs with each other, not with the live site.

| | Performance | Accessibility | Best practices | SEO | CLS |
|---|---:|---:|---:|---:|---:|
| Mobile | 70 | 100 | 100 | 100 | 0.164 |
| Desktop | 81 | 100 | 100 | 100 | 0.312 |

Screenshots: `assets/homepage-concepts/current-1440-full.jpg` and
`current-390-full.jpg`.

## Scorecard (the benchmark's 20 criteria)

| Criterion | Global benchmark observations | OneTrueDose | Gap | Priority |
|---|---|---:|---|---|
| Overall visual quality | Amazon, Capsule, Cencora 8: calm, few elements | 7 | Many rounded cards of equal weight; a large empty band while the pack shelf loads | Medium |
| Premium brand perception | Restrained palettes read as premium | 7 | Teal is consistent; the hero photo with a floating quote card feels like a template | Medium |
| International credibility | Cencora 9, Amazon 8 | 6 | Reads as a design studio more than a commerce platform; no catalogue facts on screen | **High** |
| First-screen effectiveness | Cost Plus, Amazon 8: search plus one action | 7 | Search and both buttons are there, but no products or groups on the first screen | **High** |
| Hero design | Amazon, Capsule, Cost Plus 8 | 7 | Good copy; the photo of a person with a phone says little about medicines | Medium |
| Typography | 8 at the leaders | 7 | Jakarta headings set tight at small sizes | Low |
| Colour system | 8 at the leaders | 7 | Consistent teal with an amber accent | Low |
| Photography and imagery | Amazon, Cencora 8 | 6 | Stock-style people photos; genuine packs only further down | Medium |
| Navigation | Walgreens, Chemist WH, Apollo 8 | 7 | Header is good; the category row scrolls sideways at 1440 | Low |
| Product discovery | Chemist WH, Apollo 9 | 6 | Groups are plain text tiles; the pack shelf loads late and leaves a blank band | **High** |
| Search experience | Cost Plus 9 | 8 | Strong: brand, salt, maker, voice, popular chips | Keep |
| Category architecture | Apollo, Chemist WH 9 | 6 | Seven groups as plain tiles, no icons | Medium |
| Product presentation | Apollo 8 | 6 | Pack images are good but appear late | Medium |
| Buyer journey clarity | Amazon, Cost Plus 9 | 7 | The two-path cards are clear; the steps are spread over several sections | Medium |
| Trust and transparency | Cost Plus 9 | 7 | Honest notices and a FAQ; no single clear trust strip | Medium |
| B2B procurement | Cencora 7 (no catalogue) | 7 | Already ahead of every consumer pharmacy | Keep |
| Individual customer | Amazon 9 | 6 | Eligibility explained, but tucked inside one card | Medium |
| Mobile responsiveness | Amazon, Capsule 8 | 7 | No overflow; a long page (10,359 px at 390) | Medium |
| Accessibility | Not measured on competitors | 8 | Lighthouse 100; axe clean on the hero | Keep |
| Conversion experience | Amazon 9 | 6 | The calls to action compete with many equal-weight cards | **High** |
| **Total** | Leader: Amazon Pharmacy, 139 of 190 without accessibility | **132 of 200** (124 of 190 without accessibility) | | |

## Where it stands

- **Already strong:**
  - search;
  - honest wording;
  - the B2B journey, which no consumer pharmacy has;
  - accessibility;
  - the assistant, WhatsApp and email routes;
  - features for returning buyers ("Recently viewed", resuming the quote list);
  - the FAQ.
- **Average:** typography, colour, navigation and the individual journey.
- **Falls behind:**
  - showing products and groups on the first screen;
  - how categories are presented;
  - layout stability (the late pack shelf);
  - feeling like a commerce platform.
- **Can outperform competitors:**
  - genuine manufacturer packs;
  - B2B and international buyers served from one catalogue;
  - no pop-ups over the first screen.
- **Cosmetic only:** heading spacing and card rounding.
- **Affects buyer confidence:** imagery that doesn't show medicines, and no catalogue facts.
- **Affects conversion:** products appear late, and many equal-weight sections compete with the two main actions.
