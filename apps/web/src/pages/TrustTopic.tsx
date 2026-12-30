import { useEffect } from "react";
import { Link } from "react-router-dom";
import { track } from "../lib/analytics";
import { ChevronRight } from "lucide-react";
import { BRAND_NAME, CONTACT_EMAIL } from "../lib/brand";
import { absoluteUrl, useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";
import type { TrustTopicSlug } from "../lib/trust";

// Trust topics under /trust/…. Every statement describes what the site and
// the enquiry workflow actually do. Nothing here may claim a licence,
// registration, approval, certification or audit that has not been verified;
// company credentials the owner has not yet supplied are shown as "Pending
// verification". Keep the wording within docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md §7.

const PENDING = "Pending verification";
const REVIEWED = "23 December 2026";

type Block = { h: string; p?: string[]; li?: string[]; facts?: [string, string][] };
type Topic = { title: string; nav: string; description: string; intro: string; blocks: Block[] };

const TRUST_TOPICS: Record<TrustTopicSlug, Topic> = {
  "how-it-works": {
    nav: "How the platform works",
    title: `How ${BRAND_NAME} works`,
    description: `How ${BRAND_NAME} works: browse the catalogue, send an enquiry, the buyer is checked, the supplier quotes. No payment is taken on this website.`,
    intro: `${BRAND_NAME} is a product catalogue and enquiry service. It is not a shop, and nothing is sold or charged on this website.`,
    blocks: [
      {
        h: "Product discovery",
        p: [
          "Anyone can browse and search the catalogue. Product pages show the information in the catalogue: brand, composition, strength, form, pack and manufacturer where known.",
          "A product being listed is not a statement that it is approved, registered or available in any particular country, or that it can be supplied to you.",
        ],
      },
      {
        h: "From enquiry to supply",
        li: [
          "Enquiry: you send a list of products (buyers in India) or a business enquiry (licensed businesses anywhere).",
          "Checks: for business enquiries, our team checks the company's registration and licence before anything else.",
          "Supplier review: the supplier checks whether it can lawfully supply the products to your market.",
          "Quotation: only after those checks, the supplier replies with price and availability, and may ask for further documents.",
          "Your decision: you decide whether to go ahead. Payment and delivery are agreed directly with the supplier, under the rules of both countries.",
        ],
      },
      {
        h: "What we don't do",
        li: [
          "We don't sell to individuals outside India.",
          "We don't promise delivery, shipping or availability to any country before those checks.",
          "We don't give medical advice, and we don't advise on import or regulatory law.",
        ],
      },
    ],
  },
  "supplier-verification": {
    nav: "Supplier verification",
    title: "How suppliers are verified",
    description: `What ${BRAND_NAME} checks about suppliers, what is still pending, and what you should ask a supplier for before you buy.`,
    intro: "We show a verification badge only after a check has actually been done.",
    blocks: [
      {
        h: "Where things stand",
        p: [
          "No supplier verification details are published yet, so no product or supplier on this website carries a verification badge.",
          "Before any quotation, ask the supplier for its licence details, and check them with the authority that issued them.",
        ],
      },
      {
        h: "What a supplier check covers",
        li: [
          "Company registration, checked against the official company register.",
          "Drug manufacturing or wholesale licences, checked with the issuing authority.",
          "For each product: the manufacturer, and whether the supplier is entitled to supply it.",
        ],
        p: ["When a check is complete, the date and the register it was checked against will be shown. Until then, treat every supplier as unverified."],
      },
    ],
  },
  "buyer-verification": {
    nav: "Buyer verification",
    title: "How business buyers are verified",
    description: `Before any quotation, ${BRAND_NAME} checks a business buyer's company registration and pharmaceutical licence. What we ask for and why.`,
    intro: "Outside India, we deal only with licensed businesses. Every business enquiry is checked before a quotation.",
    blocks: [
      {
        h: "What you send with an enquiry",
        li: [
          "The medicines you are interested in and the country they are for.",
          "Your name, email and phone number.",
          "If you like: your company name, type of business and quantities.",
        ],
      },
      {
        h: "What we ask for before a quotation",
        li: [
          "The company's legal name, country of registration and registration number.",
          "Pharmaceutical licence details: type, number and issuing authority.",
          "The type of business (wholesaler, distributor, importer, pharmacy, hospital, procurement agency).",
        ],
      },
      {
        h: "How the check works",
        li: [
          "Each enquiry gets a reference (BE-…) and starts as new.",
          "Our team checks the registration and licence with the public registers of the country concerned, and may ask for copies of documents.",
          "The enquiry is marked verified or rejected. A quotation is possible only after it is verified: our system does not allow a quote before that step.",
          "Verification confirms who you are. It does not mean a product may be imported into or sold in your market. That depends on your regulator.",
        ],
      },
    ],
  },
  "product-documentation": {
    nav: "Product authenticity and documentation",
    title: "Product authenticity and documentation",
    description: `What product information ${BRAND_NAME} shows, what it doesn't, and which documents a business buyer should ask a supplier for.`,
    intro: "Product pages show catalogue information. Documents for a specific batch come from the supplier with the quotation.",
    blocks: [
      {
        h: "What product pages show",
        li: [
          "Brand, composition, strength, dosage form, pack and manufacturer, where known.",
          "Photos, where shown, illustrate the product. They are not photos of the exact pack you would receive.",
          "Batch numbers and expiry dates are not shown on the website.",
        ],
      },
      {
        h: "Documents to ask the supplier for",
        li: [
          "Certificate of analysis for the batch.",
          "The manufacturer's licence and, where applicable, GMP certificate, issued by the relevant authority.",
          "Proof of the supplier's licence to sell or export the product.",
          "Any documents your own regulator requires for import.",
        ],
        p: ["We don't hold or issue these documents, and we don't vouch for them. Check them with the authority that issued them."],
      },
      {
        h: "Report a concern",
        p: ["If you see suspicious or damaged packaging, incorrect product information or a suspected counterfeit, report it from the Trust & safety page. We review every report."],
      },
    ],
  },
  "regulatory-transparency": {
    nav: "Regulatory transparency",
    title: "Regulatory transparency",
    description: `${BRAND_NAME}'s regulatory position: what has and hasn't been verified, the company details still pending, and what listing a product does and doesn't mean.`,
    intro: "This page sets out what has and hasn't been verified about our own business, so you don't have to guess.",
    blocks: [
      {
        h: "Company details",
        facts: [
          ["Trading name", BRAND_NAME],
          ["Contact", CONTACT_EMAIL || PENDING],
          ["Company legal name", PENDING],
          ["Company registration number", PENDING],
          ["Registered address", PENDING],
          ["Drug or wholesale licences", PENDING],
        ],
        p: ["Details marked pending will be published once they have been verified. We publish no licence, registration or approval until then."],
      },
      {
        h: "What a listing means",
        li: [
          "A listing means the product is in our catalogue. It does not mean the product is approved, registered or importable in your country.",
          "We don't claim that any product is approved by the FDA, MHRA, TGA or any other regulator outside India.",
          "Prescription medicines need a prescription where the law requires one. Supply outside India is only to licensed businesses, and only where it is lawful.",
        ],
      },
      {
        h: "Country information",
        p: ["Our country pages summarise the main rules for business buyers, with links to the regulators' own guidance. They are general information, not legal advice."],
      },
    ],
  },
  "data-protection": {
    nav: "Privacy and data protection",
    title: "Privacy and data protection for business enquiries",
    description: `How ${BRAND_NAME} handles the company and contact details in a business enquiry: what we collect, why, who sees it and your choices.`,
    intro: "This covers business enquiries. For product-list enquiries and the help chat, see the privacy section of Trust & safety.",
    blocks: [
      {
        h: "What we collect, and why",
        li: [
          "Your name, email and phone number, to reply to you.",
          "Company and licence details, if you give them or we ask for them before a quotation, to check that you are a licensed business.",
          "The products, quantities and market you ask about, to prepare a quotation after the check.",
          "We don't ask for patient or health information. Please don't include any.",
        ],
      },
      {
        h: "Who sees it",
        li: [
          `${BRAND_NAME} staff who sign in to the admin area.`,
          "Staff get an email alert with the reference and company name only. The rest stays in the admin area.",
          "The supplier receives what it needs to prepare a quotation, after the check.",
          "We don't use it for advertising, and we don't send it to advertising platforms.",
        ],
      },
      {
        h: "Your choices",
        p: [
          `To see, correct or delete your information, ${CONTACT_EMAIL ? `email ${CONTACT_EMAIL}` : "contact us"} with your enquiry reference. Cookie and analytics choices are on the privacy choices page.`,
        ],
      },
    ],
  },
  "international-enquiries": {
    nav: "International B2B enquiries",
    title: "International business enquiries",
    description: `Licensed pharmaceutical businesses outside India: how to send ${BRAND_NAME} a business enquiry, what we check, and what we can't promise.`,
    intro: "Licensed pharmaceutical businesses anywhere can browse the catalogue and send a business enquiry.",
    blocks: [
      {
        h: "Who can enquire",
        p: ["Wholesalers, distributors, importers, pharmacies, hospitals and procurement agencies holding the licences their country requires. We don't take enquiries from individuals outside India."],
      },
      {
        h: "What we can't promise",
        li: [
          "We can't promise that a product can be supplied, shipped or imported to your country. That depends on your regulator and on what the supplier can lawfully supply.",
          "Medicines marketed in India usually don't have marketing approval in other countries. Your regulator may require its own approval, registration or labelling.",
          "We don't arrange import permits and we don't give regulatory advice.",
        ],
      },
      {
        h: "Next step",
        p: ["Send a business enquiry with the medicines you need and your contact details. We check your company and licence before any quotation, then the supplier reviews what can lawfully be supplied."],
      },
    ],
  },
};

export default function TrustTopic({ slug }: { slug: TrustTopicSlug }) {
  const t = TRUST_TOPICS[slug];
  const path = `/trust/${slug}`;
  useEffect(() => track("trust_page_viewed", { topic: slug }), [slug]);
  useSeo({
    title: t.title,
    description: t.description,
    path,
    jsonLd: [
      { "@context": "https://schema.org", "@type": "WebPage", name: t.title, url: absoluteUrl(path), description: t.description },
      breadcrumbs([{ name: "Trust & safety", path: "/trust" }, { name: t.nav }]),
    ],
  });
  return (
    <div className="page max-w-3xl py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-ink-600">
        <Link to="/" className="-my-2.5 inline-block py-2.5 hover:text-brand-700">Home</Link>
        <ChevronRight size={14} aria-hidden />
        <Link to="/trust" className="-my-2.5 inline-block py-2.5 hover:text-brand-700">Trust &amp; safety</Link>
        <ChevronRight size={14} aria-hidden />
        <span className="text-ink-900">{t.nav}</span>
      </nav>
      <h1 className="mt-3 text-2xl font-bold text-ink-900 sm:text-3xl">{t.title}</h1>
      <p className="mt-3 text-ink-700">{t.intro}</p>
      <p className="mt-2 text-xs text-ink-500">Last reviewed {REVIEWED}. General information, not legal advice.</p>

      {t.blocks.map((b) => (
        <section key={b.h} className="mt-7">
          <h2 className="text-lg font-semibold text-ink-900">{b.h}</h2>
          {b.facts && (
            <dl className="mt-3 divide-y divide-ink-100 rounded-xl border border-ink-100">
              {b.facts.map(([k, v]) => (
                <div key={k} className="flex flex-wrap justify-between gap-2 px-4 py-2.5 text-sm">
                  <dt className="text-ink-600">{k}</dt>
                  <dd className={v === PENDING ? "font-medium text-amber-700" : "font-medium text-ink-900"}>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {b.p?.map((p) => (
            <p key={p} className="mt-3 leading-relaxed text-ink-700">{p}</p>
          ))}
          {b.li && (
            <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-ink-700">
              {b.li.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/business-enquiry" className="btn btn-primary">Send a business enquiry</Link>
        <Link to="/trust" className="btn btn-secondary">All trust topics</Link>
      </div>

      <section className="mt-10 border-t border-ink-100 pt-6">
        <h2 className="text-sm font-semibold text-ink-900">More about trust</h2>
        <ul className="mt-1 grid gap-x-4 text-sm sm:grid-cols-2">
          {Object.entries(TRUST_TOPICS)
            .filter(([s]) => s !== slug)
            .map(([s, o]) => (
              <li key={s}>
                <Link to={`/trust/${s}`} className="inline-block py-2.5 text-brand-700 underline-offset-2 hover:underline">{o.nav}</Link>
              </li>
            ))}
          <li><Link to="/about" className="inline-block py-2.5 text-brand-700 underline-offset-2 hover:underline">About {BRAND_NAME}</Link></li>
          <li><Link to="/us" className="inline-block py-2.5 text-brand-700 underline-offset-2 hover:underline">Businesses in the US</Link></li>
          <li><Link to="/uk" className="inline-block py-2.5 text-brand-700 underline-offset-2 hover:underline">Businesses in the UK</Link></li>
          <li><Link to="/au" className="inline-block py-2.5 text-brand-700 underline-offset-2 hover:underline">Businesses in Australia</Link></li>
        </ul>
      </section>
    </div>
  );
}
