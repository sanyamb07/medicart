// The codes used by lib/visit.ts, kept apart so they can be tested on their own
// (scripts/visit.test.ts).
const KINDS: [RegExp, string][] = [
  [/^\/$/, "home"],
  [/^\/products\/(?!page\/)[^/]+$/, "product"],
  [/^\/products/, "catalogue"],
  [/^\/categor(y|ies)/, "category"],
  [/^\/manufacturers?(\/|$)/, "manufacturer"],
  [/^\/ingredients/, "ingredient"],
  [/^\/guides/, "guide"],
  [/^\/trust/, "trust"],
  [/^\/(us|uk|au)$/, "country"],
  [/^\/(pharmaceutical-suppliers-india|source-generic-medicines-india|wholesale-medicine-procurement)$/, "sourcing"],
  [/^\/business-enquiry$/, "business_enquiry"],
  [/^\/(quote|enquiry|enquiry-status)$/, "enquiry"],
];
export const pageKind = (path: string) => KINDS.find(([re]) => re.test(path.replace(/(.)\/$/, "$1")))?.[1] ?? "other";

const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)(duckduckgo\.com|yahoo\.com|yandex\.[a-z]+|baidu\.com|ecosia\.org)$/, "other_search"],
  [/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/, "ai_assistant"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)(facebook\.com|instagram\.com|youtube\.com|x\.com|t\.co|whatsapp\.com)$/, "social"],
];

/** "google", "linkedin", "direct"… from the referring address. */
export function sourceKind(referrer: string, ownHost: string): string {
  if (!referrer) return "direct";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "other_site";
  }
  if (host === ownHost) return "internal";
  // Gemini lives on a google.com address, so assistants are tried first.
  const assistant = SOURCES.find(([, k]) => k === "ai_assistant")!;
  if (assistant[0].test(host)) return "ai_assistant";
  return SOURCES.find(([re]) => re.test(host))?.[1] ?? "other_site";
}

/** A campaign tag we made ourselves: letters, digits, - and _ only. */
export function campaignTag(search: string): string | null {
  const tag = (new URLSearchParams(search).get("utm_campaign") ?? "").toLowerCase();
  return /^[a-z0-9_-]{1,40}$/.test(tag) ? tag : null;
}
