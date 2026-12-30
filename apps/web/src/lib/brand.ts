// Site name, set at build time. The production build for onetruedose.com sets
// VITE_BRAND_NAME=OneTrueDose; local development keeps the original name.
// The logo renders the name in two tones, split at VITE_BRAND_SPLIT
// characters (MediCart → "Medi"+"Cart", OneTrueDose → "OneTrue"+"Dose").
export const BRAND_NAME = (import.meta.env.VITE_BRAND_NAME as string | undefined) || "MediCart";
// OneTrueDose has its own look (palette, photos, page headers); MediCart keeps the original one.
export const IS_OTD = BRAND_NAME === "OneTrueDose";
const split = Number(import.meta.env.VITE_BRAND_SPLIT ?? (BRAND_NAME === "MediCart" ? 4 : BRAND_NAME.length));
export const BRAND_PARTS: [string, string] = [BRAND_NAME.slice(0, split), BRAND_NAME.slice(split)];

/** Public contact address (the quote list's "Send by email" uses the same one,
 *  set on the API as QUOTE_EMAIL). Empty: no address is shown. */
export const CONTACT_EMAIL =
  (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) ?? (BRAND_NAME === "OneTrueDose" ? "info@onetruedose.com" : "");
