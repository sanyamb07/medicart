// Unit test for the visit codes: node --experimental-strip-types scripts/visit.test.ts
import { campaignTag, pageKind, sourceKind } from "../src/lib/visitCodes.ts";
const own = "onetruedose.com";
const cases: [string | null, string | null][] = [
  [pageKind("/"), "home"],
  [pageKind("/products/finaas-5mg"), "product"],
  [pageKind("/products/page/2"), "catalogue"],
  [pageKind("/category/skin"), "category"],
  [pageKind("/manufacturer/cipla"), "manufacturer"],
  [pageKind("/uk/"), "country"],
  [pageKind("/pharmaceutical-suppliers-india"), "sourcing"],
  [pageKind("/something-new"), "other"],
  [sourceKind("", own), "direct"],
  [sourceKind("https://www.google.co.uk/", own), "google"],
  [sourceKind("https://gemini.google.com/app", own), "ai_assistant"],
  [sourceKind("https://notgoogle.com/", own), "other_site"],
  [sourceKind("https://www.linkedin.com/feed/", own), "linkedin"],
  [sourceKind("https://onetruedose.com/uk", own), "internal"],
  [sourceKind("not an address", own), "other_site"],
  [campaignTag("?utm_campaign=LinkedIn-Jan_1"), "linkedin-jan_1"],
  [campaignTag("?utm_campaign=a%20name%40mail.com"), null],
  [campaignTag(""), null],
];
const bad = cases.filter(([got, want]) => got !== want);
for (const [got, want] of bad) console.error(`✗ got ${got}, wanted ${want}`);
if (bad.length) process.exit(1);
console.log(`✓ ${cases.length} visit code cases`);
