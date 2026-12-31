# OneTrueDose image production plan (OpenAI GPT Image)

Status: **proposal, nothing generated.** Every paid call waits for the owner's
approval of a specific batch and budget.

## 1. What is actually available

**Image models on this account** (checked against `GET /v1/models` with the
owner's key, 31 Dec 2026):

- gpt-image-2.6-sunburst
- gpt-image-2.6-flare
- gpt-image-2.5-sunburst and -flare
- gpt-image-2 (deprecated)

**What OpenAI's documentation says** (developers.openai.com, model pages, image
guide and pricing):

- **Sunburst 2.6** is "for detailed visual work" and editing precision.
- **Flare 2.6** is "for fast iteration".
- **Prices are the same for both:**

| Token type | Price per 1M tokens |
|---|---:|
| Text input | $5 |
| Image input | $8 |
| Image output | $30 |

- **Batch API:** half price, but not interactive.
- **Quality levels:** low, medium, high, xhigh and max. A separate
  "complexity" setting has no extra fee.
- **Sizes:** custom, with both edges multiples of 16, ratio up to 3:1 and the
  longest edge at most 3840.
- **Editing and references:** `/v1/images/edits` takes up to 16 reference
  images. It also supports prompt-based masks, "markup" annotations and
  stored multi-turn edits.

**Our own measured costs** (from `tools/image-gen/log.jsonl`):

| Image | Cost |
|---|---:|
| 1536×864 medium, no reference | $0.029–0.030 |
| 1024×1280 medium, no reference | $0.039 |
| 2560×1440 high, 1 reference (edits) | $0.068 |
| 1024×1280 high, 2 references (edits) | $0.070 |

**Choice: gpt-image-2.6-sunburst for everything.**

- It costs the same as Flare.
- It is built for editing precision.
- It made the 89/100 hero, so new images match it.
- Each scene is generated through `/v1/images/edits` with the approved hero
  image as a reference. That keeps the same pharmacy, light and pharmacist.

Alternatives considered:

- gpt-image-2.5 is cheaper at medium, but older.
- gpt-image-2 is deprecated.
- Non-OpenAI tools would be a new purchase or account, which the brief
  forbids.

## 2. Visual identity: "Morning Dispensary"

Written into every prompt (see `tools/image-gen/prompts/x*.txt`).

- **Light:** early-morning daylight from a tall window on the right; soft
  shadows; never flash, never blue.
- **Materials and colour:** warm-white plaster, pale oak with grain, brushed
  brass, deep-navy tunics. True-to-life colour with no cast; the website
  supplies teal and navy.
- **Camera:** counter or seated eye height, 35–50 mm, f/2.8–4, with the room
  readable behind.
- **People:**
  - The same small cast throughout: the pharmacist from the hero, one
    colleague, one buyer.
  - Mid-task, never looking at the camera, no smiles to camera,
    anatomically correct hands.
- **Composition:**
  - Every image has a defined empty zone for its exact text block.
  - Counter-edge positions are specified, so HTML cards can stand on the oak.
  - Phone versions are composed separately, never cropped.
- **Never in an image:**
  - readable text, logos, seals, certificates;
  - medicine packs, pills, labels;
  - screens with interfaces;
  - hospitals, labs;
  - glowing graphics, globes.
  - Real packs appear only as HTML images from the catalogue.

## 3. Shot list (Direction D; Direction B adds X4)

| ID | Section | Visitor sees / feels | Business message | Text zone | Desktop | Phone | Genuine assets | Reuse |
|---|---|---|---|---|---|---|---|---|
| Hero (done) | Hero | Pharmacist opening a drawer; calm expertise | A real pharmacy craft behind the catalogue | Left 50% wall | 2560×1440 (done) | 1024×1280 (done) | 2 real packs on the counter (HTML) | Social, About |
| X1 | The list | Two pharmacists checking one printed list; care | Your list is read by people who check | Left 55% wall | 1536×864 → 2560×1440 | 1024×1280 | Live quote list beside it (HTML) | How it works, LinkedIn |
| X2 | Discover | An empty oak counter in front of the drawers; a stage | The catalogue, set out properly | Counter top for 4–6 HTML cards | 1536×864 → 2560×1440 | 1024×1280 | 4–6 verified pack photos (HTML) | Product listing headers |
| X3 | Explore | Hands comparing printed documents; diligence | We help you check: WHO-GMP, CoA, suppliers | Left 45% | 1536×1024 → 2400×1600 | Desktop crop (no faces) | Links to the 8 real guides | Guide pages |
| X5 | Closing | A hand writing a short list; one list, made with care | Start your list | Right 40% oak | 1536×1024 → 2400×1600 | Desktop crop | — | Quote page, email headers |
| X4 (optional) | Countries | A buyer on a call, screen unseen; reach without claims | Licensed buyers abroad can enquire | Left 45% | 1536×864 | Desktop crop | US, UK, AU notes (HTML) | Business enquiry page |

Prompts are in `tools/image-gen/prompts/`:

- `x1-people-two-pharmacists.txt`
- `x1m-people-two-pharmacists-phone.txt`
- `x2-discovery-counter-stage.txt`
- `x3-knowledge-documents.txt`
- `x4-global-sourcing.txt`
- `x5-the-list-macro.txt`

Each one adds the "Avoid" list from `prompts/_avoid.txt` when generated.

## 4. Production process

1. **Exploration (batch E1):**
   - One medium image per shot, generated through edits with the hero image
     as reference.
   - Each image is placed into the Stage 2 prototype and judged in the real
     page at 1440, 1920, 390 and 360.
2. **Refinement:**
   - If a shot is close but flawed (a hand, the counter-edge height, too much
     detail behind the text), use a targeted edit of that image instead of
     regenerating it.
   - At most one refinement per shot, each priced and approved first.
3. **Finals (batch F1):**
   - Only shots that score at least 85 in the page get a high-quality final:
     2560×1440 or 2400×1600, plus a phone version where needed.
   - Finals use the approved exploration image as reference.
4. **Rejects:** they stay on disk, marked "rejected" in
   `tools/image-gen/library.json`. Nothing is overwritten.

**Scoring rubric** (the same one used for the hero):

| Criterion | Points |
|---|---:|
| Pharmacy authenticity | 20 |
| Human naturalness | 15 |
| Fit with the page layout | 20 |
| Text readability | 15 |
| Three-second clarity | 15 |
| Phone composition | 10 |
| Colour and brand | 5 |
| **Total** | **100** |

## 5. Proposed budget (for approval in steps)

### Batch E1: exploration (ask now)

| Shot | Size | Quality | References | Estimated cost |
|---|---|---|---|---:|
| X1 two pharmacists | 1536×864 | medium | hero image | $0.04 |
| X1m two pharmacists, phone | 1024×1280 | medium | hero + phone image | $0.05 |
| X2 counter stage | 1536×864 | medium | hero image | $0.04 |
| X3 documents | 1536×1024 | medium | hero image | $0.04 |
| X5 list close-up | 1536×1024 | medium | hero image | $0.04 |
| **Total, 5 images** | | | | **about $0.21; cap $0.25** |

- X4 can be added for about $0.04 if Direction B is chosen, or if the owner
  wants to test the global story.
- **Estimates:** each is the measured cost of a medium image at that size
  plus about $0.01 for the reference image input. Actual costs are logged
  per image.

### Batch F1: finals (ask later, only for shots that pass)

| | Cost |
|---|---:|
| Desktop final, high, with reference (each) | about $0.07 |
| Phone final, high (each) | about $0.07 |
| **Likely total** (4 desktop + 2 phone) | **about $0.42; cap $0.50** |

### Spend so far

- 10 images, $0.3834 (the hero project, all logged in
  `tools/image-gen/library.json`).
- If E1 and F1 are both approved and spent in full, the programme total would
  be about $1.13.

## 6. Marketing and social

No separate generation yet. Approved finals will be cropped for social, which
costs nothing:

- LinkedIn: 1200×627
- Instagram: 1080×1350
- banners

Campaign-specific images are proposed only after the homepage set is
approved. They follow the same house style and the video-module rules: no
medicine names, no packs in generated images.

## 7. Asset library

- **Manifest:** `tools/image-gen/library.json`. One entry per image with:
  - ID, name and intended use;
  - model, endpoint, size, quality and cost;
  - references used;
  - approval status, file and prompt.
- **Folders:** `docs/design/assets/generated/library/` with `homepage`,
  `human-stories`, `pharma-business`, `education`, `social`, `approved` and
  `rejected`.
- **Earlier images:** they stay where they are under
  `docs/design/assets/generated/hero/` and are recorded in the manifest.
  Nothing is moved or overwritten.
