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
// Which home page a build serves: "classic" (default) or "counter" (Direction D,
// the emerald-counter home). One build setting; nothing read from the URL.
export const HOME_VARIANT: "classic" | "counter" = import.meta.env.VITE_HOME_VARIANT === "counter" ? "counter" : "classic";

// LIMITED_ORDERING: the catalogue stays information-only, except for an
// approved list of products the API marks `orderable` (ORDERING_ALLOWED_SKUS).
// Those get prices, a cart, guest checkout and the WhatsApp handoff; payment
// is agreed on WhatsApp. Everything else keeps the enquiry form.
export const LIMITED_ORDERING = CATALOGUE_ONLY && import.meta.env.VITE_LIMITED_ORDERING === "true";
// MARKETPLACE: OneTrueDose connects buyers with licensed suppliers. Every
// product is quoted (quote list → WhatsApp); nothing is sold, priced or
// delivered by the site. Implied by LIMITED_ORDERING, which adds a cart on top.
export const MARKETPLACE = CATALOGUE_ONLY && (LIMITED_ORDERING || import.meta.env.VITE_MARKETPLACE === "true");
/** Marketplace with no online ordering at all: quotes only. */
export const QUOTES_ONLY = MARKETPLACE && !LIMITED_ORDERING;
// RX_ORDERING: prescription medicines cleared by the pharmacist can be ordered
// too. Every such order needs an uploaded prescription, and the API lets
// nothing reach payment before a pharmacist approves it.
export const RX_ORDERING = LIMITED_ORDERING && import.meta.env.VITE_RX_ORDERING === "true";
/** Shown in the footer when prescription medicines are sold. */
export const PHARMACY_LICENCE = (import.meta.env.VITE_PHARMACY_LICENCE as string | undefined) ?? "";
export const PHARMACIST = (import.meta.env.VITE_PHARMACIST as string | undefined) ?? "";
/** Cart, checkout and order tracking exist on this storefront. */
export const CAN_ORDER = !CATALOGUE_ONLY || LIMITED_ORDERING;
/** This product can be bought here (the API enforces the same list). */
export const canOrder = (p: { orderable?: boolean }) => !CATALOGUE_ONLY || (LIMITED_ORDERING && p.orderable === true);

/** What OneTrueDose deals in (owner's wording, 2026-12-22). Shown in the
 *  site banner, the footer and the enquiry page of the quotes-only site. */
export const DEALS_STATEMENT = "OneTrueDose deals only in prescription (Rx) medicines. We do not deal in NRx or narcotic products.";
/** Who OneTrueDose is for (owner's decisions, 23 December 2026): the primary
 *  market is international licensed businesses; US, UK and AU are B2B only;
 *  India stays welcome as a secondary market. One wording for the site, the
 *  quote form and the assistant (services/api/internal/support/kb.go,
 *  InternationalAnswer). Section 7 of docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md
 *  applies: no shipping, approval or legality claims. */
export const INTERNATIONAL_RULE =
  "Outside India, OneTrueDose accepts enquiries only from licensed businesses (pharmacies, distributors, importers and healthcare " +
  "businesses), subject to local regulations and to what each supplier can lawfully supply. Buyers in India are welcome too.";
/** Import reality, stated plainly next to any international offer. */
export const IMPORT_NOTE =
  "Medicines listed here are marketed in India. Being listed does not mean a medicine is approved or can be supplied in your country. " +
  "In the United States, for example, prescription medicines generally need FDA approval and US labelling for commercial import, " +
  "which medicines marketed in India usually do not have. Check with your regulator or a licensed pharmacist.";
/** Countries with their own business page (what we can and can't do
 *  there, then the enquiry); the quote form also takes ?country=<code>. */
export const ENQUIRY_MARKETS = [
  { code: "US", name: "United States", path: "/us" },
  { code: "GB", name: "United Kingdom", path: "/uk" },
  { code: "AU", name: "Australia", path: "/au" },
] as const;
/** Banner link text on the quotes-only site (owner's wording). */
export const ENQUIRY_PITCH = "Send an enquiry to the seller 1-on-1 · 100% contact privacy";

// One wording for the catalogue-only notice, used by the site banner, the
// footer and the enquiry page. Changing it here changes it everywhere.
export const CATALOGUE_NOTICE_SHORT = RX_ORDERING
  ? "Prescription medicines need a valid prescription, checked by our pharmacist before you pay."
  : QUOTES_ONLY
  ? DEALS_STATEMENT
  : MARKETPLACE
  ? "Build a list and get quotes from licensed suppliers on WhatsApp. Prescription medicines are quoted to licensed businesses only."
  : "Information only. OneTrueDose does not currently sell, dispense or ship medicines.";
export const CATALOGUE_NOTICE_LONG =
  (RX_ORDERING
    ? "Products with an Add to cart button can be ordered here for delivery in India. Prescription medicines are supplied only " +
      "after our pharmacist approves a valid prescription. Products "
    : QUOTES_ONLY
    ? DEALS_STATEMENT + " OneTrueDose connects buyers with licensed suppliers. We do not sell, stock, dispense or deliver medicines and take no " +
      "payments: you request a quote here, and the supplier sets the price, invoices and delivers. For prescription medicines the " +
      "supplier may ask for a valid prescription or drug licence before quoting. " + INTERNATIONAL_RULE + " Medicines "
    : LIMITED_ORDERING
    ? "OneTrueDose connects buyers with suppliers. Products with an Add to cart button can be ordered here for delivery in India. " +
      "For everything else you can request a quote: no sale is made on this website, and prescription medicines are quoted only to " +
      "pharmacies, distributors and hospitals with a drug licence. We do not sell prescription medicines to patients. Medicines "
    : "OneTrueDose is a product information catalogue. We do not currently sell, dispense, prescribe or ship " +
      "medicines, and we take no payments. Products ") +
  "listed are not represented as approved or available in your " +
  "country (including the United States, United Kingdom and Australia). Nothing on this site is medical advice: " +
  "always consult a licensed healthcare professional and use a pharmacy licensed where you live.";

/** Product-level prescription labels ("Rx", "Prescription required", the
 *  Rx filter). Hidden on the quotes-only site by the owner's decision
 *  (2026-12-22): the flag stays in the data, the API still applies the
 *  controlled-medicine rule, and suppliers see it in admin and ask for a
 *  prescription when they quote. Shops that take orders keep the labels. */
export const SHOW_RX_LABEL = !QUOTES_ONLY;
/** The short tag every prescription medicine keeps, in every mode (owner's
 *  choice, 2026-12-22): product pages, cards, search, compare, quote list. */
export const RX_TAG = "Rx required";
