# OneTrueDose hero, round 3: eight concepts, two finalists, one recommendation

31 December 2026. Local only, not published. **The default hero is
unchanged.** No earlier prototype, photograph or concept was deleted.

Preview each concept on the dev server: `http://localhost:5175/?hero=concept-1`
through `?hero=concept-8`. Round 2 is still at `?hero=n1`…`n6`, and round 1
at `?hero=1`…`10` and `a`.

Code:

- `apps/web/src/components/heroes/HeroConcepts.tsx`
- `NewHeroes.tsx` holds round 2 and the shared parts.
- The switch is in `OtdHero()` in `Home.tsx`. It works in development only, so
  production builds leave it out.

Screenshots (`docs/design/assets/`):

- All eight: `hero-r3-eight-desktop-1440.jpg`, `hero-r3-eight-tablet-1024.jpg`
  and `hero-r3-eight-phone-390.jpg`.
- The two finalists side by side: `hero-r3-final-1440.jpg`,
  `hero-r3-final-1280.jpg`, `hero-r3-final-1024.jpg` and
  `hero-r3-final-phones.jpg` (430, 390 and 360).

Research: `onetruedose-hero-research.md`.

## The eight concepts

| # | Direction | Composition | Imagery | Type |
|---|---|---|---|---|
| 1 | Premium editorial | Magazine opening: serif headline across the page, captioned photo beside the copy, hairline rules | Photo: woman reading a bottle label (Pexels 8670519) | Instrument Serif with italics, 100 px |
| 2 | Cinematic (refined N1) | One photo edge to edge, words on its dark side | Photo: woman with box and laptop (Pexels 7190930) | Jakarta semibold, 76 px, white |
| 3 | Catalogue composition (refined N2) | Centred headline and search, framed by columns of real packs slowly drifting up and down; one quiet row on phones | 23 genuine manufacturer packs from the catalogue | Jakarta extra-bold, 80 px |
| 4 | Minimal luxury | Quiet split: small precise type, a text index of actions, one real pack large on a plinth of light | One genuine pack (Citicoheal 500 mg) | Jakarta medium, 60 px |
| 5 | Bold typography | The headline is the design, set at 136–152 px, with two real packs set into the line like words | Two genuine packs | Jakarta extra-bold, very tight |
| 6 | Human-centred | Headline and actions, then three portraits of who it is for | Three Pexels portraits (8313258, 4307664, 7551643) | Jakarta bold, 76 px |
| 7 | Interactive discovery | Copy left; on the right a working panel: pick a composition and see the real brands that contain it, live from the catalogue | Live catalogue packs | Jakarta bold, 72 px |
| 8 | Original: the pack field | The catalogue laid out as a tilted field seen from above, drifting slowly on deep teal | Genuine packs in a code-built 3D layout (original artwork) | Jakarta bold, 80 px |

## Measured at six widths

Every concept was measured at 1440, 1280, 1024, 430, 390 and 360 px. None
scrolls sideways at any width.

The figures are the bottom edge of each button, measured from the top of the
page:

- "Browse" is "Browse the catalogue".
- "Business" is "Start a business enquiry".
- A phone shows about 774 px above the bottom bar.

| # | 1440: Browse / Business | 390: Browse / Business | 360: Browse / Business | Both buttons on the first phone screen? |
|---|---|---|---|---|
| 1 | 795 / 855 | 673 / 733 | 734 / 794 | Yes at 390; Business is just below at 360 |
| 2 | 735 / 735 | 673 / 733 | 675 / 735 | Yes |
| 3 | 727 / 727 | 566 / 626 | 597 / 657 | **Yes, with the most room** |
| 4 | 708 / 760 | 616 / 668 | 632 / 684 | Yes |
| 5 | 879 / 879 | 744 / 804 | 781 / 841 | No |
| 6 | 442 / 442 | 551 / 611 | 567 / 627 | Yes |
| 7 | 653 / 653 | 551 / 611 | 567 / 627 | Yes |
| 8 | 825 / 825 | 802 / 862 | 860 / 920 | No |

## Scoring

Scale: 1 (weak) to 5 (strong), from the screenshots and the measurements.

| Criterion | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| First impression | 4 | 5 | 4 | 4 | 4 | 3 | 3 | 4 |
| Brand differentiation | 4 | 3 | 5 | 4 | 5 | 2 | 4 | 5 |
| Pharmaceutical credibility | 3 | 3 | 5 | 4 | 3 | 3 | 4 | 4 |
| Visual attractiveness | 4 | 5 | 4 | 4 | 4 | 4 | 3 | 4 |
| Product discoverability | 3 | 3 | 5 | 3 | 3 | 3 | 5 | 3 |
| Buyer conversion potential | 3 | 4 | 5 | 3 | 3 | 4 | 4 | 3 |
| Typography | 5 | 4 | 4 | 4 | 5 | 4 | 3 | 4 |
| Image quality | 4 | 5 | 4 | 4 | 3 | 4 | 3 | 3 |
| Mobile experience | 3 | 4 | 4 | 4 | 2 | 4 | 4 | 2 |
| Accessibility | 4 | 5 | 5 | 4 | 4 | 5 | 4 | 4 |
| Performance | 4 | 5 | 3 | 5 | 5 | 4 | 4 | 3 |
| **Total (of 55)** | **41** | **46** | **48** | **43** | **41** | **40** | **41** | **39** |

## The two finalists, refined

### Concept 3: catalogue wall (refined N2)

- **Composition:** on large screens, the centred words are framed by two
  columns of packs on each side (one on each side at 1024). The columns drift
  in opposite directions, taking 70–86 seconds per loop. They fade out at the
  top and bottom, and the page tint deepens from white to mint at the edges.
  On phones, the words come first and a single slow row of packs follows.
- **Packs:** 23 genuine manufacturer photographs from the catalogue.
  - They were chosen for clear, sharp, front-facing packs on white, with
    cool and warm packs alternating so no colour clusters.
  - Only everyday medicine groups were used. Narcotics, steroids, sedatives,
    erectile-dysfunction medicines, cancer and hormone medicines, gabapentin
    and pregabalin were all left out.
  - Every pack sits in the same 5:4 tile with the same padding. The image is
    scaled to fit, never cropped or stretched.
- **Hierarchy:**
  - The headline is 80 px on desktop and 40–44 px on phones, always two lines.
  - The search box sits directly under the intro on desktop. On phones the
    header search stays at the top of the screen, so there is only ever one
    search box visible.
  - The primary button is "Browse the catalogue" and the secondary is "Start
    a business enquiry". On phones they stack full width.
- **Motion and access:**
  - The packs stop moving on hover or keyboard focus, and with a visible
    pause button (WCAG 2.2.2).
  - They stand still for anyone who asks for reduced motion.
  - The moving packs are hidden from screen readers and skipped by the Tab
    key. The same products are reached through "Browse the catalogue" and the
    search box.
  - axe found 0 issues at 1440 and 390, with and without reduced motion. The
    hero has 10 keyboard stops on desktop and 7 on a phone, all with a visible
    focus ring.
- **Weight:** the first load fetches 408 KB of images on desktop (32 files)
  and 256 KB on a phone (dev server).

### Concept 2: cinematic (refined N1)

- "Browse the catalogue" became the primary action.
- Both buttons now fit on the first phone screen at every width.
- The phone crop is shorter. The large search box shows on desktop only, as
  before.
- axe found 0 issues. The hero has 9 keyboard stops on desktop.
- Weight: 216 KB of images on desktop and 212 KB on a phone, about the same as
  today's hero (235 / 215 KB).
- If chosen, the "For individuals" card lower on the page needs a new photo,
  because it shows the same woman in the same kitchen. A replacement crop
  (Pexels 8670519) is ready.

### Head to head

| | Catalogue wall (3) | Cinematic (2) |
|---|---|---|
| Pharmaceutical credibility | Real manufacturer packs with names: visibly a medicine catalogue | A lifestyle photo; reads as health or wellbeing in general |
| Brand differentiation | No pharmacy site among those researched frames its hero with its own catalogue | Similar in spirit to Cencora's portrait hero |
| Trust | Shows genuine products and nothing it cannot back up | Warm and calm, but says less about what is sold |
| Buyer intent | The search box and catalogue packs on screen invite a buyer to look up a medicine; most room for both buttons on phones | Strong emotion; the actions are clear but the product is not seen |
| Cost | About 170 KB more images on desktop; gentle motion (pausable, off for reduced motion) | Lightest; no motion |

## Recommendation

I recommend **concept 3, the catalogue wall**. It serves the business and its
buyers best:

- It is the only concept where a first-time visitor sees, within a second,
  that OneTrueDose is a catalogue of real medicines from named manufacturers.
- It puts search and both actions on the first screen at every width.
- It stays honest: no stock pharmacist, no premises, no badges.

Cinematic is the more striking picture, but it could belong to any health
brand.

**The owner decides.** The default stays as it is until approval. After
approval:

- Make the winner the default.
- Remove the unchosen concepts, their photos, the preview switch,
  `palette-preview.css`, and the serif font unless it is used.
- Move the keyframes into `index.css`.
- Run the full test, accessibility and Lighthouse pass on a production build.

## Assets

### Photographs

All from Pexels, under the Pexels Licence (free commercial use, no credit
required). None shows premises, logos, certificates or readable branded
packaging.

| File prefix | Pexels | Photographer |
|---|---|---|
| c1 | 8670519 | Mikhail Nilov |
| c6a | 8313258 | RDNE Stock project (Pexels calls it "smiling doctor holding needle"; the needle is mostly cropped out, so replace it if concept 6 is ever chosen) |
| c6b | 4307664 | Ketut Subiyanto |
| c6c | 7551643 | Kampus Production |
| n1 | 7190930 | Pavel Danilyuk |

Pexels 14797864 (a pharmacist) was **rejected**: the badge on the coat shows a
real Canadian pharmacy chain.

### Pack images

The catalogue's own manufacturer photographs, served exactly as the rest of
the site serves them. Nothing was edited, generated or recomposed into new
packaging.

### Artwork

Concept 8's tilted field is original layout made in code (CSS 3D) from those
same genuine packs. No AI image was generated, because no generation tool is
available.

## Tools: what was available, what was missing

| Tool | Status here | What it would add | Cost | How to connect |
|---|---|---|---|---|
| Playwright (headless Chromium) | **Used** (the library from the project) | Screenshots, widths, axe, keyboard and motion checks | Free | Already installed |
| ImageMagick | **Used** | Crops, WebP encoding, contact sheets | Free | Installed |
| Pexels | **Used** | Free licensed photography | Free | Website |
| Claude in Chrome | Not used (you declined it earlier) | Browsing in your real browser, sites that block headless visits (CVS, Boots) | Free extension | `/chrome` in Claude Code |
| Playwright MCP | Not connected (the library did the same job) | Interactive browsing by tool | Free | `claude mcp add playwright -- npx @playwright/mcp@latest` |
| Figma MCP | Not connected | Designs in Figma that you can edit and share | Needs a paid Figma Dev Mode seat, as far as I know; please confirm on Figma's site | Figma desktop app, then add the MCP server in Claude Code |
| Canva | Not connected | Quick marketing visuals | Free and paid plans; connector availability depends on your plan | Claude.ai connectors |
| Adobe (Stock, Firefly) | Not available. Adobe Stock's rules block AI agents | Premium stock and AI imagery with commercial rights | Paid | Your own Adobe account |
| Image generation | **None available** in this session | Bespoke artwork, 3D renders | Usually paid (Firefly, Midjourney, OpenAI, Google) | An image API key in your own environment; never pasted into chat |
| Frontend design plugin | Not installed | Design guidance inside Claude Code | Free | `/plugin` in Claude Code |

Nothing was bought or subscribed to, and no credential was used or shown.

## Checks run

- TypeScript and ESLint on the changed files.
- axe-core on both finalists at 1440 and 390, with and without reduced motion:
  0 issues.
- Keyboard walk with visible focus on both finalists.
- No sideways scrolling for any of the eight at six widths.

The full end-to-end test suite and Lighthouse are run on the production build
after the owner approves a winner.
