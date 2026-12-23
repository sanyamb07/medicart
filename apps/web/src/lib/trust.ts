/** The trust topics under /trust/… (pages/TrustTopic.tsx). The router, the
 *  prerender list and the API's pages sitemap all use this list. */
export const TRUST_TOPIC_SLUGS = [
  "how-it-works",
  "supplier-verification",
  "buyer-verification",
  "product-documentation",
  "regulatory-transparency",
  "data-protection",
  "international-enquiries",
] as const;
export type TrustTopicSlug = (typeof TRUST_TOPIC_SLUGS)[number];
