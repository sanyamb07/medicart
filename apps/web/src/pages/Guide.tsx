import { Link, useLocation } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { ChevronRight } from "lucide-react";
import { BRAND_NAME } from "../lib/brand";
import { absoluteUrl, useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";
import { GUIDE_SLUGS, type GuideSlug } from "../lib/guides";
import GuideBlocks, { type Block } from "../components/GuideBlocks";
import { Photo } from "../components/Photo";
import whoGmp from "../content/guides/check-who-gmp-status-india.json";
import documents from "../content/guides/documents-to-request-indian-pharmaceutical-supplier.json";
import evaluate from "../content/guides/evaluate-indian-pharmaceutical-supplier.json";
import enquiry from "../content/guides/pharmaceutical-purchase-enquiry-template.json";
import coa from "../content/guides/read-certificate-of-analysis-medicines.json";

// Guides for business buyers (/guides, /guides/:slug).
//
// Editorial rules (docs/INTERNATIONAL_KEYWORD_STRATEGY.md):
// - Every guide names its author, its publication and review dates, and who
//   reviewed it. Nobody is named as a reviewer until a real review happened:
//   until then the page says it has not been reviewed by a pharmacist or a
//   lawyer.
// - Every factual statement about a law or a regulator links to that
//   regulator's own page in "References". No statistics, studies, search
//   volumes or medical claims. No dosage, treatment or "which medicine" advice.
// - The wording rules in docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md §7 apply
//   (no shipping, availability, approval or legality promises); the SEO audit's
//   claims check runs on every guide.

type Section = { h: string; p?: string[]; li?: string[] };
type Ref = { label: string; href: string; date?: string };
type Guide = {
  title: string;
  /** Shorter title for search results, when the page title is long. */
  seoTitle?: string;
  description: string;
  summary: string;
  published: string; // ISO date
  updated: string;
  sections?: Section[];
  /** Longer guides: src/content/guides. */
  blocks?: Block[];
  /** ISO date the references were last opened and checked. */
  checked?: string;
  references: Ref[];
  related: { label: string; to: string }[];
};

const AUTHOR = `${BRAND_NAME} editorial team`;
const NOT_REVIEWED = "Not yet reviewed by a pharmacist or a lawyer. General information, not professional or legal advice.";
// Throws on a date that isn't one, so a guide can't be built before its date is set.
const nice = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));

// Set both dates on the day a guide is really published.
const NEW = { published: "2026-12-29", updated: "2026-12-29" };

const GUIDES: Record<GuideSlug, Guide> = {
  "reading-a-medicine-listing": {
    title: "How to read a medicine listing: brand, composition, strength and pack",
    description:
      "What each part of a product listing means (brand, composition, strength, form, pack, manufacturer) and what a listing does not tell you.",
    summary:
      "A listing names one product as it is sold in India. This guide explains each field, how to compare listings, and which details only the supplier can give you.",
    published: "2026-12-23",
    updated: "2026-12-23",
    sections: [
      {
        h: "Brand name and composition",
        p: [
          "The brand name is the name the manufacturer sells the product under. The composition lists the active ingredients by their generic names. Several brands can share the same composition, because different manufacturers make products with the same ingredients.",
          "When you search, you can type either a brand or a composition. Searching by composition is the quickest way to see every brand in the catalogue that lists the same ingredients.",
        ],
      },
      {
        h: "Strength, form and pack",
        li: [
          "Strength is the amount of each active ingredient per unit, such as per tablet or per 5 ml. Two products with the same composition but different strengths are different products.",
          "Form is how the product is made: tablet, capsule, syrup, injection, cream and so on. The same ingredients in a different form are also a different product.",
          "Pack is how many units come in one sale unit, such as a strip of 10 tablets or a 100 ml bottle. Quote quantities in packs or in units, and say which.",
        ],
      },
      {
        h: "Manufacturer",
        p: [
          "Where the catalogue knows the manufacturer, the listing names it and links to that manufacturer's page with its other products. Many listings don't have a known manufacturer yet; ask the supplier for it in your enquiry.",
        ],
      },
      {
        h: "What a listing doesn't tell you",
        li: [
          "Whether the product is approved, registered or allowed for sale or import in your country. That is for your own regulator.",
          "The batch number, expiry date or the exact pack you would receive. Photos, where shown, illustrate the product.",
          "Price and availability for your order. Those come only in the supplier's quotation, after your business has been checked.",
        ],
      },
      {
        h: "Comparing listings before an enquiry",
        p: [
          "List the composition, strength, form and pack size you need, then check each candidate listing against all four. If one of them differs, it is a different product. In your enquiry, give all four for each product, plus the quantity and the market it is for.",
        ],
      },
    ],
    references: [],
    related: [
      { label: "Browse the product catalogue", to: "/products" },
      { label: "Manufacturers in the catalogue", to: "/manufacturers" },
      { label: "Product authenticity and documentation", to: "/trust/product-documentation" },
    ],
  },
  "sourcing-checklist-for-licensed-buyers": {
    title: "Sourcing medicines from India: a checklist for licensed buyers",
    description:
      "A checklist for licensed wholesalers, importers and pharmacies sourcing medicines made in India: your licence, your regulator, the supplier, the documents.",
    summary:
      "Before you ask for a quotation, check that your licence covers the activity, what your regulator requires for the product, who the supplier is, and which documents you will need.",
    published: "2026-12-23",
    updated: "2026-12-23",
    sections: [
      {
        h: "1. Your own licence",
        p: [
          "Check that your licence covers importing, not only buying or dispensing. In the United Kingdom, for example, importing medicines for sale needs the right manufacturer's or wholesale dealer's licence. In the United States, commercial importers deal with FDA entry requirements for every shipment.",
        ],
      },
      {
        h: "2. What your regulator requires for the product",
        li: [
          "Whether the product needs a marketing authorisation, approval or registration in your country, and whether it has one. A product marketed in India usually doesn't hold one elsewhere.",
          "Whether any exception applies to your situation, such as the UK route for unlicensed medicines (\"specials\"), and what it requires of you.",
          "Labelling and language requirements for your market.",
          "If the answer is unclear, ask your regulator or a regulatory adviser before you go further.",
        ],
      },
      {
        h: "3. The supplier",
        li: [
          "The supplier's company registration and its drug manufacturing or wholesale licences, checked with the authority that issued them.",
          "Whether the supplier is the manufacturer or is entitled to sell the manufacturer's product.",
          "Whether the supplier can lawfully export the product to your market.",
        ],
      },
      {
        h: "4. Documents to ask for",
        li: [
          "A certificate of analysis for the batch.",
          "The manufacturing site's licence and, where it exists, its good manufacturing practice (GMP) certificate, with the issuing authority.",
          "Anything your regulator requires at import.",
          "Check each document with the authority that issued it. A copy is not proof by itself.",
        ],
      },
      {
        h: "5. Your enquiry",
        p: [
          "Give the composition, strength, form, pack size and quantity for each product, and the market it is for. On OneTrueDose, the medicines, your country and your contact details are enough to send a business enquiry. We may then ask for your company registration and licence details, and we check those before any quotation.",
        ],
      },
    ],
    references: [
      { label: "FDA: Importing prescription drugs", href: "https://www.fda.gov/drugs/human-drug-imports/importing-prescription-drugs" },
      { label: "FDA: General requirements for importing human drugs", href: "https://www.fda.gov/drugs/human-drug-imports/general-requirements-importing-human-drugs" },
      { label: "GOV.UK: Import a human medicine", href: "https://www.gov.uk/guidance/import-a-human-medicine" },
      { label: "GOV.UK: Apply for manufacturer or wholesaler of medicines licences", href: "https://www.gov.uk/guidance/apply-for-manufacturer-or-wholesaler-of-medicines-licences" },
      { label: "MHRA: Supply unlicensed medicinal products (specials)", href: "https://www.gov.uk/government/publications/supply-unlicensed-medicinal-products-specials/supply-unlicensed-medicinal-products-specials" },
      { label: "TGA: Import", href: "https://www.tga.gov.au/products/regulations-all-products/import-and-export/import" },
    ],
    related: [
      { label: "Send a business enquiry", to: "/business-enquiry" },
      { label: "How business buyers are verified", to: "/trust/buyer-verification" },
      { label: "Businesses in the US, UK and Australia", to: "/us" },
    ],
  },
  "prescription-medicine-advertising-uk-australia": {
    title: "Prescription medicines and advertising rules in the UK and Australia",
    description:
      "For pharmacies and wholesalers in the UK and Australia: the rules on promoting prescription-only medicines to the public, with links to MHRA and TGA guidance.",
    summary:
      "In both countries, prescription-only medicines may not be advertised to the general public. Promotion to healthcare professionals and businesses follows separate rules. This guide points to the official guidance.",
    published: "2026-12-23",
    updated: "2026-12-23",
    sections: [
      {
        h: "United Kingdom",
        li: [
          "Advertising prescription-only medicines to the public is not allowed. The MHRA's guidance on advertising medicines explains what counts as an advertisement and what may be said to healthcare professionals.",
          "Online sellers of medicines to the public must meet separate requirements, including registration for the distance-selling logo.",
          "If you resell to the public, check your own website, price lists and social media against the MHRA guidance.",
        ],
      },
      {
        h: "Australia",
        li: [
          "Advertising prescription medicines to the public is not allowed. The TGA explains what it treats as advertising, which can include price lists and product listings that the public can see.",
          "Communications aimed only at health professionals and businesses are treated differently. The TGA's guidance explains the line.",
        ],
      },
      {
        h: "What this means for business buyers",
        p: [
          "If you buy for resale, the rules for your own promotion apply to you, wherever the product came from. Check the official guidance, and take advice if you are unsure.",
        ],
      },
    ],
    references: [
      { label: "GOV.UK: Advertise your medicines", href: "https://www.gov.uk/guidance/advertise-your-medicines" },
      { label: "GOV.UK: Register for the distance selling logo", href: "https://www.gov.uk/guidance/register-for-the-distance-selling-logo" },
      { label: "TGA: Restrictions on advertising prescription medicines to the public", href: "https://www.tga.gov.au/resources/guidance/complying-restrictions-advertising-prescription-medicines-public" },
      { label: "TGA: Determining if your content is advertising", href: "https://www.tga.gov.au/resources/guidance/determining-if-your-content-advertising" },
    ],
    related: [
      { label: "Businesses in the United Kingdom", to: "/uk" },
      { label: "Businesses in Australia", to: "/au" },
      { label: "Regulatory transparency", to: "/trust/regulatory-transparency" },
    ],
  },
  "check-who-gmp-status-india": { ...whoGmp, ...NEW },
  "documents-to-request-indian-pharmaceutical-supplier": { ...documents, ...NEW },
  "evaluate-indian-pharmaceutical-supplier": { ...evaluate, ...NEW },
  "pharmaceutical-purchase-enquiry-template": { ...enquiry, ...NEW },
  "read-certificate-of-analysis-medicines": { ...coa, ...NEW },
};

const INDEX_TITLE = "Guides for pharmaceutical business buyers";
const INDEX_DESCRIPTION =
  "Practical guides for licensed buyers: reading medicine listings, sourcing checklists and the rules that apply in the UK, Australia and the US.";

function Crumbs({ here }: { here?: string }) {
  const cls = "-my-2.5 inline-block py-2.5 hover:text-brand-700";
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-ink-600">
      <Link to="/" className={cls}>Home</Link>
      <ChevronRight size={14} aria-hidden />
      {here ? (
        <>
          <Link to="/guides" className={cls}>Guides</Link>
          <ChevronRight size={14} aria-hidden />
          <span className="text-ink-900">{here}</span>
        </>
      ) : (
        <span className="text-ink-900">Guides</span>
      )}
    </nav>
  );
}

export default function Guide() {
  const slug = useLocation().pathname.replace(/^\/guides\/?/, "").replace(/\/$/, "") as GuideSlug | "";
  return slug && GUIDE_SLUGS.includes(slug) ? <Article slug={slug} /> : <Index />;
}

function Index() {
  useSeo({
    title: INDEX_TITLE,
    description: INDEX_DESCRIPTION,
    path: "/guides",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: INDEX_TITLE,
        url: absoluteUrl("/guides"),
        description: INDEX_DESCRIPTION,
        hasPart: GUIDE_SLUGS.map((s) => ({ "@type": "Article", headline: GUIDES[s].title, url: absoluteUrl(`/guides/${s}`) })),
      },
      breadcrumbs([{ name: "Guides" }]),
    ],
  });
  return (
    <div className="page max-w-3xl py-8 sm:py-10">
      <Crumbs />
      <PageHeader className="mt-3" eyebrow="Buyer guides" title={INDEX_TITLE} intro={<p>{INDEX_DESCRIPTION}</p>} />
      <div className="mt-5 aspect-[3/1] overflow-hidden rounded-2xl bg-ink-100 sm:mt-6 sm:aspect-[5/2] sm:rounded-3xl">
        <Photo name="guides" alt="A woman reading the label on a medicine bottle" sizes="(min-width: 768px) 48rem, 92vw" className="object-[50%_45%]" eager />
      </div>
      <ul className="mt-6 space-y-4">
        {GUIDE_SLUGS.map((s) => (
          <li key={s} className="card p-5">
            <h2 className="text-lg font-semibold text-ink-900">
              <Link to={`/guides/${s}`} className="hover:text-brand-700 hover:underline">{GUIDES[s].title}</Link>
            </h2>
            <p className="mt-1 text-sm text-ink-700">{GUIDES[s].summary}</p>
            <p className="mt-2 text-xs text-ink-500">Updated {nice(GUIDES[s].updated)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Article({ slug }: { slug: GuideSlug }) {
  const g = GUIDES[slug];
  const path = `/guides/${slug}`;
  useSeo({
    title: g.seoTitle ?? g.title,
    description: g.description,
    path,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: g.title,
        description: g.description,
        url: absoluteUrl(path),
        mainEntityOfPage: absoluteUrl(path),
        datePublished: g.published,
        dateModified: g.updated,
        author: { "@type": "Organization", name: AUTHOR, url: absoluteUrl("/about") },
        publisher: { "@type": "Organization", "@id": absoluteUrl("/#organization"), name: BRAND_NAME, url: absoluteUrl("/") },
        ...(g.references.length ? { citation: g.references.map((r) => r.href) } : {}),
      },
      breadcrumbs([{ name: "Guides", path: "/guides" }, { name: g.title }]),
    ],
  });
  return (
    <article className="page max-w-3xl py-8 sm:py-10">
      <Crumbs here={g.title} />
      <h1 className="mt-3 text-2xl font-bold text-ink-900 sm:text-3xl">{g.title}</h1>
      <p className="mt-3 text-lg text-ink-700">{g.summary}</p>
      <dl className="mt-4 grid gap-x-6 gap-y-1 rounded-xl border border-ink-100 px-4 py-3 text-sm sm:grid-cols-2">
        <div><dt className="inline text-ink-500">Written by: </dt><dd className="inline text-ink-900">{AUTHOR}</dd></div>
        <div><dt className="inline text-ink-500">Published: </dt><dd className="inline text-ink-900">{nice(g.published)}</dd></div>
        <div><dt className="inline text-ink-500">Last updated: </dt><dd className="inline text-ink-900">{nice(g.updated)}</dd></div>
        <div className="sm:col-span-2"><dt className="inline text-ink-500">Review: </dt><dd className="inline text-amber-800">{NOT_REVIEWED}</dd></div>
      </dl>

      {g.blocks && <GuideBlocks blocks={g.blocks} />}
      {g.sections?.map((s) => (
        <section key={s.h} className="mt-7">
          <h2 className="text-lg font-semibold text-ink-900">{s.h}</h2>
          {s.p?.map((p) => <p key={p} className="mt-3 leading-relaxed text-ink-700">{p}</p>)}
          {s.li && (
            <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-ink-700">
              {s.li.map((l) => <li key={l}>{l}</li>)}
            </ul>
          )}
        </section>
      ))}

      {g.references.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-ink-900">References</h2>
          {g.checked && <p className="mt-2 text-sm text-ink-600">Opened and checked on {nice(g.checked)}. Rules change, so check the source before you rely on it.</p>}
          <ul className="mt-2 list-disc pl-5 text-sm">
            {g.references.map((r) => (
              <li key={r.href}>
                <a href={r.href} className="inline-block py-2.5 text-brand-700 underline" rel="noopener noreferrer" target="_blank">{r.label}</a>
                {r.date && <span className="block text-ink-500">{r.date}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 border-t border-ink-100 pt-6">
        <h2 className="text-sm font-semibold text-ink-900">Related</h2>
        <ul className="mt-1 grid gap-x-4 text-sm sm:grid-cols-2">
          {g.related.map((r) => (
            <li key={r.to}><Link to={r.to} className="inline-block py-2.5 text-brand-700 underline-offset-2 hover:underline">{r.label}</Link></li>
          ))}
          {GUIDE_SLUGS.filter((s) => s !== slug).map((s) => (
            <li key={s}><Link to={`/guides/${s}`} className="inline-block py-2.5 text-brand-700 underline-offset-2 hover:underline">{GUIDES[s].title}</Link></li>
          ))}
        </ul>
      </section>
    </article>
  );
}
