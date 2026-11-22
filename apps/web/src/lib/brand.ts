// Site name, set at build time. The production build for onetruedose.com sets
// VITE_BRAND_NAME=OneTrueDose; local development keeps the original name.
// The logo renders the name in two tones, split at VITE_BRAND_SPLIT
// characters (MediCart → "Medi"+"Cart", OneTrueDose → "OneTrue"+"Dose").
export const BRAND_NAME = (import.meta.env.VITE_BRAND_NAME as string | undefined) || "MediCart";
const split = Number(import.meta.env.VITE_BRAND_SPLIT ?? (BRAND_NAME === "MediCart" ? 4 : BRAND_NAME.length));
export const BRAND_PARTS: [string, string] = [BRAND_NAME.slice(0, split), BRAND_NAME.slice(split)];
