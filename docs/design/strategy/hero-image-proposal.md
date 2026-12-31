# OneTrueDose hero image: proposal for approval

Date: 31 December 2026. **No image has been generated, and no money has
been spent.** The OpenAI key isn't configured yet
(`~/.config/onetruedose/openai-key` doesn't exist).

## 1. Where the image will sit

Hero layouts were measured in the live page and the local previews (header
114 px tall at 1440 px).

| | Desktop (1024 px and up) | Phone (360–430 px) |
|---|---|---|
| Placement | Full-width behind the hero, or the right half of a split hero | Its own crop: a band above or below the headline, never behind the search |
| Text | Headline, intro, search (max 42 rem) and two buttons on the **left 50–55%** | Headline and buttons first. The header search is already at the top. |
| Image needs | A calm left side with no faces or detail. Subject in the right 40–45%. | Subject centred, readable at 360 px, no thin details |
| Generate at | 1536×864 to explore, 2560×1440 for the final (16:9) | 1024×1280 (4:5), generated separately, not cropped from desktop |
| Colour | Warm white, ivory and natural skin tones, with one deep teal object (#0B7A75 family). No overlay. | Same |

The search box and buttons are never placed over a face. Contrast is checked
on the final crop.

## 2. Tool comparison

These sources were checked on 31 December 2026. Where only third parties
publish a figure, it is marked "3rd party".

| | OpenAI gpt-image-2.6-sunburst | Google Nano Banana Pro (gemini-3-pro-image) | Adobe Firefly Image 5 | Recraft V4.1 Pro |
|---|---|---|---|---|
| Photorealism (blind votes) | GPT Image 2.5 Sunburst leads two December 2026 arenas (3rd party); 2.6 is newer | Not in the top three of those arenas | No public arena data found | Recraft says "photorealism that looks real" (vendor) |
| People and hands | No hands benchmark exists anywhere; must be tested | Same | Same | Same |
| Text-only generation | Yes. The generations endpoint takes no input image. | Yes | Yes | Yes |
| Max resolution | Up to 3840 px edge; above 2560×1440 is "experimental" (OpenAI) | 4K (3rd party) | 2K (3rd party) | ~2K (3rd party) |
| API | Yes, already built into `tools/image-gen` | Yes (Gemini API) | Firefly Services (enterprise) | Yes |
| Price | $30 per 1M image output tokens (OpenAI); per-image figure not published | $0.134 per 1–2K image, $0.24 per 4K (3rd party) | ~$0.05 per image on credit plans (3rd party) | ~$0.21 per image (3rd party) |
| Commercial terms | OpenAI's terms give the output to the user; images carry C2PA provenance metadata | Google adds an invisible SynthID watermark | Trained on licensed content; marketed as commercially safe | Commercial use on paid plans |
| Account needed | OpenAI API billing (separate from ChatGPT); organisation verification may be needed | Google AI Studio billing | Adobe enterprise / Firefly plan | Recraft API units |

**Recommendation: OpenAI gpt-image-2.6-sunburst.**

1. It belongs to the family at the top of the photorealism votes.
2. It supports the exact 16:9 and 4:5 sizes we need.
3. It generates from text only, with no input image.
4. Its workflow is already built and logs every cost.
5. You've already chosen it.

Nano Banana Pro is the best second opinion if Sunburst fails on faces or
hands. It would be one comparison image, only with your approval.

## 3. Six concepts

Full prompts are in `tools/image-gen/prompts/h1…h6`. Every prompt gets the
same "avoid" list (`_avoid.txt`):

- no text, logos or packaging;
- no white coats, no camera-facing smiles;
- no glowing graphics;
- no colour cast.

Real medicine packs never appear in a generated image. If packs are shown,
they are genuine catalogue photos placed by the page.

| # | Concept | What it shows | Purpose | Risk |
|---|---|---|---|---|
| 1 | The List, Together | A daughter and her father write a short list at a kitchen table, in morning light | Care and the "one list" idea, for individuals | Two faces and four hands are hard to get right |
| 2 | Across the Table | Two hands, two skin tones, passing one folded list across a walnut table; no faces | International buyer and supplier, as an equal exchange (the "global" idea without globes) | Hands must be perfect |
| 3 | The Quiet Hour | An independent pharmacy owner at her own counter after closing, reviewing a list; shelves fully blurred | The B2B buyer we serve, premium and cinematic | Must not suggest OneTrueDose runs a pharmacy: the alt text says it's the buyer |
| 4 | Procurement Morning | A procurement manager reading a printed list at a bright office table | Distributors and procurement teams | Can look corporate or stock |
| 5 | Evening at Home | A woman on a sofa at golden hour, noting something in a notebook | Modern, relatable, for individuals in India | Weakest pharmaceutical link |
| 6 | One List, Still Life (my own idea) | Top-down limestone desk: a cream paper list in unreadable handwriting, a fountain pen, a teal cup, glasses, a resting hand | A signature brand image: "Medicine quotes, in one list" made visible. Calm left side for search. | Less human (one hand), and the illegible handwriting must stay unreadable |

**My pick to test first: 6 and 2.** They are the most distinctive, the least
"stock", and they avoid generated faces, the most common failure. Then 3,
the strongest human image for the B2B buyer.

## 4. Budget

OpenAI bills tokens, not images. A per-image figure isn't published for
2.6.

The older gpt-image-1 used about 1,600 output tokens for a medium
1536×1024 image and about 6,200 for high. At Sunburst's $30 per 1M tokens,
that would be roughly **$0.05 (medium) and $0.19 (high)** per image. This is
an estimate. The first image will show the real cost in
`tools/image-gen/log.jsonl`.

| Stage | Images | Settings | Estimate |
|---|---:|---|---:|
| 0. Test (prove it works, measure the cost) | 1 | concept 6, 1536×864, medium | ~$0.05 |
| 1. Six concepts | 6 | 1536×864, high | ~$1.15 |
| 2. Refine the winner | 3 | 2560×1440, high | ~$1.50 (more pixels) |
| 3. Phone crop of the winner | 2 | 1024×1280, high | ~$0.40 |
| **Total** | **12** | | **≈ $3** |

Every stage waits for approval. One image is made per run unless a batch is
approved.

## 5. How each image is judged (weights from the brief)

| Criterion | Weight |
|---|---:|
| Premium visual quality | 20 |
| Human connection | 15 |
| Brand fit | 15 |
| Composition for the actual homepage | 15 |
| International appeal | 10 |
| Authenticity and realism | 10 |
| Memorability | 5 |
| Mobile adaptability | 5 |
| Technical quality | 5 |

An image is rejected outright for:

- distorted hands;
- plastic skin;
- readable text;
- any packaging;
- a cluttered left side.
