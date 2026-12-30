// Titles, descriptions and structured data for catalogue pages, written only
// from catalogue fields. A missing field is left out, never guessed.
//
// Prescription medicines are described, not promoted: no price, offer or
// call to buy in their metadata (Drugs and Cosmetics Rules, rule 106;
// Google also bars prescription medicines from product offers).
import type { GroupSummary, MedicineInfo, Product } from "../types";
import { BRAND_NAME } from "./brand";
import { marketerShort } from "./catalog";
import { titleCase } from "./categories";
import { canOrder, QUOTES_ONLY, SHOW_RX_LABEL } from "./features";
import { categoryPath, makerPath, productPath } from "./paths";
import { absoluteUrl } from "./seo";
import { usdUnit } from "./usdPrice";

// Google shows about 60 characters. Up to 70 is allowed so that, when a title
// is cut off on screen, it is the site name that goes, not the composition.
export const TITLE_MAX = 70;
const DESCRIPTION_MAX = 160;

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9.%]/g, "");

/** "Ampicillin +cloxacillin" → "Ampicillin + Cloxacillin". */
const tidy = (s: string) => titleCase(s).replace(/\s*\+\s*/g, " + ").replace(/,(?=\S)/g, ", ").trim();

/**
 * The first candidate that fits with " | OneTrueDose". A candidate marked
 * `bare` may also be used without the site name, so that a product keeps its
 * composition rather than the site name (Google shows the site name anyway).
 */
function fitTitle(candidates: (string | { bare: string })[]): string {
  for (const c of candidates) {
    const text = typeof c === "string" ? c : c.bare;
    if (`${text} | ${BRAND_NAME}`.length <= TITLE_MAX) return `${text} | ${BRAND_NAME}`;
    if (typeof c !== "string" && text.length <= TITLE_MAX) return text;
  }
  const last = candidates[candidates.length - 1];
  return `${typeof last === "string" ? last : last.bare} | ${BRAND_NAME}`;
}

/** Adds sentences in order of importance while they fit. */
function fitDescription(sentences: (string | null | false | undefined)[]): string {
  let out = "";
  for (const s of sentences) if (s && out.length + s.length + 1 <= DESCRIPTION_MAX) out += (out ? " " : "") + s;
  return out;
}

export function listOf(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const isPhoto = (url: string | null) => !!url && !url.startsWith("/img/") && !url.endsWith(".svg");

/** Alt text for a product picture; drawings are described as drawings. */
export function productAlt(p: Product): string {
  const name = titleCase(p.name);
  if (!isPhoto(p.imageUrl)) return `Illustration of a ${p.dosageForm?.toLowerCase() || "medicine"} pack`;
  const generic = p.genericName && !squash(p.name).includes(squash(p.genericName)) ? ` (${tidy(p.genericName)})` : "";
  return `${name}${generic} pack`;
}

/** schema.org DrugStrength from a single catalogue strength such as
 *  "500mg", "10000IU" or "0.1%"; combinations and ranges are left out. */
function drugStrength(strength: string | null | undefined, ingredient: string | null) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(mg|mcg|g|gm|ml|iu|%|mg\/ml|mg\/5ml|w\/w|w\/v)\s*$/i.exec(strength ?? "");
  if (!m) return null;
  const unit = m[2].toLowerCase() === "iu" ? "IU" : m[2].toLowerCase();
  return {
    availableStrength: {
      "@type": "DrugStrength",
      strengthValue: Number(m[1]),
      strengthUnit: unit,
      ...(ingredient ? { activeIngredient: ingredient } : {}),
    },
  };
}

const FORM_WORDS: Record<string, [abbreviations: RegExp, word: string]> = {
  TABLET: [/\b(?:tabs?|tablets?)(?![a-z])\.?/i, "Tablet"],
  CAPSULE: [/\b(?:caps?|capsules?)(?![a-z])\.?/i, "Capsule"],
  INJECTION: [/\b(?:inj|injection)(?![a-z])\.?/i, "Injection"],
  OINTMENT: [/\b(?:oint|ointment)(?![a-z])\.?/i, "Ointment"],
  SYRUP: [/\b(?:syp|syr|syrup)(?![a-z])\.?/i, "Syrup"],
  SUSPENSION: [/\b(?:susp|suspension)(?![a-z])\.?/i, "Suspension"],
};
/**
 * The name with its dosage form written out, as buyers type it:
 * "Fin-Ash 2.5mg Tab." → "Fin-Ash 2.5mg Tablet". A form is never added from
 * the dosage form field: "TABLET" is also the import's default and is wrong
 * for some liquids and injections.
 */
export function searchName(p: Pick<Product, "name" | "dosageForm">): string {
  const name = titleCase(p.name);
  const form = FORM_WORDS[p.dosageForm ?? ""];
  return form ? name.replace(form[0], form[1]).trim() : name;
}

/** Selling details may be stated only for products sold here without a prescription. */
const mayOffer = (p: Product) => canOrder(p) && !p.requiresPrescription && p.pricePaise > 0;

export function productSeo(p: Product, info: MedicineInfo | undefined, currency: { code: string; minorUnits: number }) {
  const name = titleCase(p.name);
  const typed = searchName(p);
  const generic = p.genericName ? tidy(p.genericName) : null;
  const withGeneric = (n: string) => (generic && !squash(p.name).includes(squash(p.genericName!)) ? `${n} (${generic})` : n);
  const named = withGeneric(typed);
  const hasUses = !!(p.keyUses || info?.uses || info?.guide);
  const maker = p.maker?.name ?? p.manufacturer ?? marketerShort(p.manufacturerInfo);
  const form = p.dosageForm && p.dosageForm !== "OTHER" ? titleCase(p.dosageForm) : null;
  const offer = mayOffer(p);

  const topics = [generic && "Composition", hasUses && "Uses", offer && "Price in India"].filter(Boolean) as string[];
  const about = topics.length > 1 ? `${topics.slice(0, -1).join(", ")} & ${topics[topics.length - 1]}` : (topics[0] ?? "");
  const title =
    p.seo?.title ??
    fitTitle([...(about ? [`${named} – ${about}`] : []), { bare: named }, { bare: withGeneric(name) }, ...(about ? [`${typed} – ${about}`] : []), typed]);

  const strength = p.strength && !squash(p.name).includes(squash(p.strength)) ? ` ${p.strength.toLowerCase()}` : "";
  const facts = [form && !typed.includes(form) ? form : null, p.packSize && !squash(p.name).includes(squash(p.packSize)) ? p.packSize : null].filter(Boolean).join(", ");
  const details = facts && maker ? `${facts}, marketed by ${maker}.` : facts ? `${facts}.` : maker ? `Marketed by ${maker}.` : null;
  const covered = [generic && "composition", hasUses && "uses", "safety information"].filter(Boolean) as string[];
  const description =
    p.seo?.description ??
    fitDescription([
      generic ? `${typed} contains ${generic}${strength}.` : `${typed}: product information.`,
      details,
      SHOW_RX_LABEL && p.requiresPrescription && "Prescription-only medicine.",
      offer && `Price ${usdUnit(p.pricePaise)}.`,
      covered.length > 1 && `See ${listOf(covered)}.`,
      !p.requiresPrescription && QUOTES_ONLY && "Request a quote from licensed suppliers.",
    ]);

  const url = absoluteUrl(productPath(p.slug));
  const factory = p.manufacturer ?? /manufactured by\s+([^;,]+)/i.exec(p.manufacturerInfo ?? "")?.[1]?.trim();
  // schema.org Drug is a type of Product and is the accurate one for a
  // medicine with a known ingredient; everything else is a plain Product.
  const isDrug = !!generic && p.dosageForm !== "DEVICE" && !offer;
  const product = {
    "@context": "https://schema.org",
    "@type": isDrug ? "Drug" : "Product",
    name,
    url,
    sku: p.sku,
    description,
    ...(p.brandName ? { brand: { "@type": "Brand", name: p.brandName } } : {}),
    ...(factory ? { manufacturer: { "@type": "Organization", name: factory } } : {}),
    ...(isPhoto(p.imageUrl) ? { image: [absoluteUrl(p.imageUrl!)] } : {}),
    ...(isDrug
      ? {
          nonProprietaryName: generic,
          activeIngredient: p.ingredients?.length ? p.ingredients.map((i) => tidy(i.name)).join(", ") : generic,
          ...(form ? { dosageForm: form } : {}),
          ...(drugStrength(p.strength, generic) ?? {}),
          ...(p.requiresPrescription ? { prescriptionStatus: "https://schema.org/PrescriptionOnly" } : {}),
        }
      : {}),
    // Only for products that can really be bought here. In quotes-only mode
    // nothing has a price, so nothing carries an offer.
    ...(offer
      ? {
          offers: {
            "@type": "Offer",
            url,
            priceCurrency: currency.code,
            price: (p.pricePaise / 10 ** currency.minorUnits).toFixed(currency.minorUnits),
            availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          },
        }
      : {}),
  };
  const category = p.categories?.[0];
  return {
    title,
    description,
    path: productPath(p.seo?.canonicalSlug ?? p.slug),
    noindex: p.seo ? !p.seo.indexable : false,
    image: isPhoto(p.imageUrl) ? absoluteUrl(p.imageUrl!) : null,
    jsonLd: [
      product,
      breadcrumbs([category ? { name: category.name, path: categoryPath(category.slug) } : { name: "Products", path: "/products" }, { name }]),
    ],
  };
}

export function breadcrumbs(trail: { name: string; path?: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...trail].map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      ...(c.path ? { item: absoluteUrl(c.path) } : {}),
    })),
  };
}

/** A listing page: a collection of products on this site. */
export function collectionPage(name: string, path: string, about?: object) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    url: absoluteUrl(path),
    isPartOf: { "@type": "WebSite", name: BRAND_NAME, url: absoluteUrl("/") },
    ...(about ? { about } : {}),
  };
}

// ---------------------------------------------------------------- category and manufacturer pages

export type GroupKind = "category" | "maker";

export function groupSeo(kind: GroupKind, g: GroupSummary, page: number) {
  const pageTag = page > 1 ? ` – Page ${page}` : "";
  const top = g.generics.slice(0, 3).map((x) => tidy(x.name));
  const base = kind === "category" ? categoryPath(g.slug) : makerPath(g.slug);
  const count = `${g.products.toLocaleString("en-IN")} products`;
  return {
    title: fitTitle(
      kind === "category"
        ? [`${g.name}: Brands, Compositions & Forms${pageTag}`, `${g.name}${pageTag}`]
        : [`${g.name} Medicines: Product List${pageTag}`, `${g.name} Medicines${pageTag}`, `${g.name}${pageTag}`],
    ),
    description: fitDescription([
      page > 1 && `Page ${page}.`,
      kind === "category"
        ? `Browse ${count} in ${g.name} by brand, composition, strength and form.`
        : `Browse ${count} marketed by ${g.name}, with composition, strength and form.`,
      top.length > 0 && `Includes ${listOf(top)}.`,
    ]),
    path: page > 1 ? `${base}/page/${page}` : base,
    jsonLd: [
      collectionPage(
        kind === "category" ? `${g.name} – ${count}` : `${g.name} medicines – ${count}`,
        page > 1 ? `${base}/page/${page}` : base,
        // The company the products are marketed by: its name only, nothing
        // we can't see in the catalogue (no address, licence or logo).
        kind === "maker" ? { "@type": "Organization", name: g.name } : undefined,
      ),
      breadcrumbs([
        kind === "category" ? { name: "Categories", path: "/categories" } : { name: "Manufacturers", path: "/manufacturers" },
        { name: g.name },
      ]),
    ],
  };
}

/** Introduction made of figures counted from the listings on this page. */
export function groupIntro(kind: GroupKind, g: GroupSummary): string {
  const n = (x: number) => x.toLocaleString("en-IN");
  const out: string[] = [];
  if (g.description) out.push(g.description);
  const rx =
    !SHOW_RX_LABEL || g.prescription === 0 ? "" : g.prescription === g.products ? ", all prescription-only" : `, ${n(g.prescription)} of them prescription-only`;
  out.push(
    kind === "category"
      ? `${g.name} lists ${n(g.products)} products${rx}.`
      : `${BRAND_NAME} lists ${n(g.products)} products marketed by ${g.name}${rx}.`,
  );
  if (g.forms.length > 1) out.push(`The most common forms are ${listOf(g.forms.slice(0, 3).map((f) => `${f.name.toLowerCase()} (${n(f.count)})`))}.`);
  const generics = g.generics.filter((x) => x.count > 1).slice(0, 4);
  if (generics.length > 1) out.push(`Compositions listed most often: ${listOf(generics.map((x) => `${tidy(x.name)} (${x.count})`))}.`);
  if (kind === "maker") out.push("The marketing company is taken from each listing; the factory named on the pack can be a different company.");
  return out.join(" ");
}
