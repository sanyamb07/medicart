// Customer-facing strings, keyed by message id. `en` is the base catalogue
// and the fallback for every locale. A locale-specific catalogue (e.g.
// "en-US", "ar") only lists the keys it overrides; lookup order is
// exact locale → language → en.
//
// Arabic is not shipped yet: healthcare copy must be translated and reviewed
// by a qualified native speaker before any Arabic-speaking market opens.
// The RTL layout switch is already wired (see useMarket).

export const en = {
  "a11y.skipToContent": "Skip to content",
  "nav.home": "Home",
  "nav.categories": "Categories",
  "nav.uploadRx": "Upload Rx",
  "nav.orders": "Orders",
  "nav.trackOrder": "Track an order",
  "nav.signIn": "Sign in",
  "nav.account": "Account",
  "nav.cart": "Cart",
  "nav.wishlist": "Wishlist",
  "nav.primary": "Primary",
  "nav.accountAndCart": "Account and cart",

  "country.label": "Country",
  "country.change": "Change country",
  "country.dialogTitle": "Choose your country",
  "country.prices": "Prices in {currency}",
  "country.current": "Current",
  "country.onlyLegal":
    "We only open a country once we are legally able to sell and deliver medicines there. More countries will be added as that happens.",
  "country.close": "Close",

  "suggest.notAvailable":
    "It looks like you're in {country}. We don't sell or deliver there yet — you're viewing our {market} store, with prices in {currency}.",
  "suggest.unknownCountry":
    "We don't sell or deliver to your country yet — you're viewing our {market} store, with prices in {currency}.",
  "suggest.switchTo": "Shopping from {country}? Switch to the {country} store.",
  "suggest.switch": "Switch",
  "suggest.dismiss": "Dismiss",

  "footer.shop": "Shop",
  "footer.allProducts": "All products",
  "footer.yourOrders": "Your orders",
  "footer.accountOrders": "Account & orders",
  "footer.uploadPrescription": "Upload prescription",
  "footer.help": "Help",
  "footer.delivery": "Delivery",
  "footer.returns": "Returns & cancellations",
  "footer.prescriptions": "Prescriptions",
  "footer.payments": "Payments",
  "footer.storefronts": "Pharmacy storefronts",
  "footer.staffLogin": "Pharmacy staff login",
  "footer.privacy": "Privacy",
  "footer.about":
    "Search medicines by brand or salt, see the price against MRP before you order, and have prescriptions checked by a pharmacist before anything ships.",
  "footer.demo":
    "MediCart is a demonstration platform, not a licensed pharmacy. Products, prices and stock are sample data and no real orders are fulfilled.",
  "footer.copyright": "© {year} MediCart (demo)",
  "footer.medicalDisclaimer":
    "Always follow your doctor's advice. Information on this site is not a substitute for medical advice.",
} as const;

export type MessageKey = keyof typeof en;
type Catalogue = Partial<Record<MessageKey, string>>;

// Market-specific wording. Only overrides go here.
const catalogues: Record<string, Catalogue> = {
  en,
  "en-US": { "nav.uploadRx": "Upload prescription" },
};

export function translate(locale: string, key: MessageKey, vars?: Record<string, string | number>): string {
  const lang = locale.split("-")[0];
  let s: string = catalogues[locale]?.[key] ?? catalogues[lang]?.[key] ?? en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  }
  return s;
}

const RTL_LANGS = new Set(["ar", "he", "fa", "ur"]);
export function directionFor(locale: string): "rtl" | "ltr" {
  return RTL_LANGS.has(locale.split("-")[0]) ? "rtl" : "ltr";
}
