/** The guides under /guides/… (pages/Guide.tsx). The router and the prerender
 *  list use the same slugs. */
export const GUIDE_SLUGS = [
  "reading-a-medicine-listing",
  "sourcing-checklist-for-licensed-buyers",
  "prescription-medicine-advertising-uk-australia",
  "check-who-gmp-status-india",
  "documents-to-request-indian-pharmaceutical-supplier",
  "evaluate-indian-pharmaceutical-supplier",
  "pharmaceutical-purchase-enquiry-template",
  "read-certificate-of-analysis-medicines",
] as const;
export type GuideSlug = (typeof GUIDE_SLUGS)[number];
