// Build-time feature switches (Vite inlines import.meta.env at build time).
//
// CATALOGUE_ONLY: the site is an information catalogue. No prices, no cart,
// no checkout, no customer sign-in, no prescription upload; every product
// offers an enquiry instead. The API enforces the same thing independently
// (FEATURE_ORDERING_ENABLED=false → httpx.CatalogueOnly), so this flag only
// decides what the UI shows — it is never the safeguard on its own.
//
// It stays on until each market's regulatory and licensing requirements have
// been verified. Deploying the site is not regulatory approval.
export const CATALOGUE_ONLY = import.meta.env.VITE_CATALOGUE_ONLY === "true";

// One wording for the catalogue-only notice, used by the site banner, the
// footer and the enquiry page. Changing it here changes it everywhere.
export const CATALOGUE_NOTICE_SHORT =
  "Information only. OneTrueDose does not currently sell, dispense or ship medicines.";
export const CATALOGUE_NOTICE_LONG =
  "OneTrueDose is a product information catalogue. We do not currently sell, dispense, prescribe or ship " +
  "medicines, and we take no payments. Products listed are not represented as approved or available in your " +
  "country (including the United States, United Kingdom and Australia). Nothing on this site is medical advice: " +
  "always consult a licensed healthcare professional and use a pharmacy licensed where you live.";
