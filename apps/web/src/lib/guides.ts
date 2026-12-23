/** The guides under /guides/… (pages/Guide.tsx). The router, the prerender
 *  list and the API's pages sitemap use the same slugs. */
export const GUIDE_SLUGS = [
  "reading-a-medicine-listing",
  "sourcing-checklist-for-licensed-buyers",
  "prescription-medicine-advertising-uk-australia",
] as const;
export type GuideSlug = (typeof GUIDE_SLUGS)[number];
