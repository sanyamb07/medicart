# Hero image Stage 1: four comparison images (31 December 2026)

Model: OpenAI gpt-image-2.6-sunburst, POST /v1/images/generations, 1536x864, medium, text only.
No existing image was used as a reference. Every prompt and cost is in tools/image-gen/log.jsonl.

## Spend
| Image | Actual cost |
|---|---:|
| s1-a Trusted Partner | $0.0295 |
| s1-b Global Buyer | $0.0293 |
| s1-c Human Connection | $0.0293 |
| s1-d Opening Hour | $0.0292 |
| **Stage 1 total** | **$0.1173** of the $1.00 ceiling |

Note: the four images were generated from the plan's prompts before the owner's added conditions arrived.
They were then judged against those conditions.

## Placed in the blue homepage (?home=d&hero=s1a..s1d)
- Checked in the owner's Chrome at 1464 px wide, and headless at 1920, 390 and 360.
- Every candidate: no overflow and no console errors; the headline, search and both buttons are readable.
- Phone views are crops of the desktop image. A final phone image would need its own generation.
- Screenshots are in docs/design/assets/generated/hero/stage1-previews/.

## Scores (premium 15, human 15, buyer 15, pharma 15, composition 15, brand 10, international 5, mobile 5, realism 5)
| | Prem | Human | Buyer | Pharma | Comp | Brand | Intl | Mob | Real | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| D Opening Hour | 13 | 10 | 11 | 9 | 13 | 9 | 4 | 3 | 4 | **76** |
| A Trusted Partner | 12 | 13 | 10 | 8 | 10 | 7 | 4 | 3 | 4 | **71** |
| C Human Connection | 12 | 14 | 6 | 9 | 11 | 6 | 4 | 3 | 4 | **69** |
| B Global Buyer | 11 | 11 | 9 | 2 | 11 | 6 | 5 | 3 | 4 | **62 (rejected)** |

## Verdict: no winner yet, so no high-resolution image was made
- **B** is a generic corporate office. It fails "must communicate pharmacy or medicines".
- **C** shows a retail hand-over of a bag of medicines. That suggests OneTrueDose dispenses to the public, which it does not.
- **A** is natural and warm, but the pharmacy is only blurred shelves. At 1920 the crop also loses the printed list, leaving two faces with no pharmacy story.
- **D** is the strongest: a pharmacy, a list, a navy palette and a calm left side. But its pharmacy cue is still blurred shelves, and it is a little cinematic and solitary.
- Shared failure: with fake packaging forbidden (correctly), every image falls back on blurred shelves. Nothing in them says "medicine discovery" or "one list".

## Proposed fix (not yet run)
- Make the pharmacy cue unmistakable without any packaging: a dispensary wall of plain wooden or white drawers, a counter scale, and the pharmacist at work. Keep these sharp, not blurred.
- Leave a deliberate calm area that the page fills with real catalogue pack photos and the live quote list (HTML, not AI).
  That puts genuine products and the actual list experience in the hero.
- Two medium images (a refined D, and A re-composed so the list stays in frame), about $0.06.
  If one scores 85 or more in the page, it becomes the winner. Then one 2560x1440 desktop and one 1024x1280 phone image at high quality (about $0.5–0.7). The total stays under $1.00.
