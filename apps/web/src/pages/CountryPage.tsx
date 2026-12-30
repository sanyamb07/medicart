import { useEffect } from "react";
import PageHeader from "../components/PageHeader";
import { Link, useLocation } from "react-router-dom";
import { track } from "../lib/analytics";
import { BRAND_NAME } from "../lib/brand";
import { useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";

// Pages for businesses in the US, UK and Australia (owner decision, 23 December
// 2026: licensed businesses only there, never consumers). They explain what
// OneTrueDose can and cannot do in each country and link to the regulator.
// They do not lead to the prescription catalogue: in all three countries
// promoting prescription medicines to the public is prohibited
// (docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md). Wording rules: section 7
// there; the SEO audit blocks shipping, approval and licence claims.

const REVIEWED = "23 December 2026";

interface Source {
  label: string;
  href: string;
}

interface Country {
  path: string;
  hreflang: string;
  name: string; // "the United States"
  short: string; // "US"
  title: string;
  description: string;
  rules: { heading: string; body: string }[];
  sources: Source[];
}

const COUNTRIES: Country[] = [
  {
    path: "/us",
    hreflang: "en-US",
    name: "the United States",
    short: "US",
    title: `${BRAND_NAME} for US pharmaceutical businesses`,
    description:
      "Information on medicines marketed in India and their marketing companies, for licensed US pharmacies, wholesalers and importers. No supply to individuals.",
    rules: [
      {
        heading: "Approval comes first",
        body:
          "Prescription medicines sold in the United States need approval by the FDA (an NDA, ANDA or BLA) and US labelling. " +
          "A medicine marketed in India, including an Indian version of a medicine approved in the US, is not approved for the US market by that fact.",
      },
      {
        heading: "Foreign makers register and list",
        body:
          "Foreign establishments that make drugs for import must register with the FDA, name a US agent and list each drug they distribute commercially. " +
          "At the border the FDA checks the declared maker's registration and listing, and may detain shipments that don't match.",
      },
      {
        heading: "Unapproved imports are detained",
        body:
          "FDA import alerts 66-41 and 66-57 let the FDA detain unapproved drugs, including those offered online, without examining them. " +
          "Personal importation is generally not allowed; the FDA's limited enforcement discretion excludes any promotion to US residents.",
      },
    ],
    sources: [
      { label: "FDA: General requirements for importing human drugs", href: "https://www.fda.gov/drugs/human-drug-imports/general-requirements-importing-human-drugs" },
      { label: "FDA: Registration and listing", href: "https://www.fda.gov/industry/fda-basics-industry/registration-and-listing" },
      { label: "FDA: Importing prescription drugs", href: "https://www.fda.gov/drugs/human-drug-imports/importing-prescription-drugs" },
      { label: "FDA: Personal importation", href: "https://www.fda.gov/industry/import-basics/personal-importation" },
    ],
  },
  {
    path: "/uk",
    hreflang: "en-GB",
    name: "the United Kingdom",
    short: "UK",
    title: `${BRAND_NAME} for UK pharmaceutical businesses`,
    description:
      "Information on medicines marketed in India and their marketing companies, for UK wholesalers, specials manufacturers and pharmacies. No supply to individuals.",
    rules: [
      {
        heading: "A UK authorisation, or the specials route",
        body:
          "Medicines supplied in the UK need a UK marketing authorisation. An unlicensed medicine can be supplied only through the specials route, " +
          "to meet a patient's special clinical needs, and the importer notifies the MHRA before each import.",
      },
      {
        heading: "Importing needs the right licence",
        body:
          "Importing medicines from a country on the MHRA's approved country for import list needs a wholesale dealer's licence (WDA(H)). " +
          "From other countries, the MHRA's guidance points to a manufacturer's specials licence. Check which applies before you enquire.",
      },
      {
        heading: "No advertising to the public",
        body:
          "UK law and the CAP Code prohibit advertising prescription-only medicines to the public. Online pharmacies must be registered with the " +
          "General Pharmaceutical Council (GPhC) and show their registration number.",
      },
    ],
    sources: [
      { label: "GOV.UK: Import a human medicine", href: "https://www.gov.uk/guidance/import-a-human-medicine" },
      { label: "GOV.UK: Apply for manufacturer or wholesaler of medicines licences", href: "https://www.gov.uk/guidance/apply-for-manufacturer-or-wholesaler-of-medicines-licences" },
      { label: "MHRA: Supply unlicensed medicinal products (specials)", href: "https://www.gov.uk/government/publications/supply-unlicensed-medicinal-products-specials/supply-unlicensed-medicinal-products-specials" },
      { label: "GOV.UK: Advertise your medicines", href: "https://www.gov.uk/guidance/advertise-your-medicines" },
    ],
  },
  {
    path: "/au",
    hreflang: "en-AU",
    name: "Australia",
    short: "Australian",
    title: `${BRAND_NAME} for Australian pharmaceutical businesses`,
    description:
      "Information on medicines marketed in India and their marketing companies, for Australian sponsors, wholesalers and pharmacies. No supply to individuals.",
    rules: [
      {
        heading: "The ARTG and the sponsor",
        body:
          "A medicine generally has to be included in the Australian Register of Therapeutic Goods (ARTG) before it is imported for commercial supply, " +
          "and only the sponsor named on that entry, or its agent, may import it. Another company's entry for the same product doesn't cover you.",
      },
      {
        heading: "Overseas factories need GMP clearance",
        body:
          "For each overseas manufacturing site, the sponsor must hold TGA GMP certification or clearance covering the dosage forms and steps made there.",
      },
      {
        heading: "No advertising to the public",
        body:
          "Advertising prescription-only medicines to the public is prohibited in Australia. The TGA treats a consumer catalogue for browsing prescription " +
          "medicines as likely advertising. The Personal Importation Scheme is for individuals with a valid prescription; " +
          `${BRAND_NAME} does not take part in it.`,
      },
    ],
    sources: [
      { label: "TGA: Import", href: "https://www.tga.gov.au/products/regulations-all-products/import-and-export/import" },
      { label: "TGA: Overview of supplying therapeutic goods in Australia", href: "https://www.tga.gov.au/products/regulations-all-products/overview-applying-market-authorisation/supply-therapeutic-good/overview-supplying-therapeutic-goods-australia" },
      { label: "TGA: Restrictions on advertising prescription medicines to the public", href: "https://www.tga.gov.au/resources/guidance/complying-restrictions-advertising-prescription-medicines-public" },
    ],
  },
];

const link = "text-brand-700 underline";
// Links standing alone (lists, the country row): a 40px-tall tap target.
const tapLink = `${link} inline-block py-2.5`;

export default function CountryPage() {
  const { pathname } = useLocation();
  const c = COUNTRIES.find((x) => x.path === pathname.replace(/\/$/, "")) ?? COUNTRIES[0];
  const code = c.path === "/uk" ? "GB" : c.path.slice(1).toUpperCase();
  useEffect(() => track("country_page_viewed", { country: code }), [code]);
  useSeo({
    title: c.title,
    description: c.description,
    path: c.path,
    alternates: COUNTRIES.map((x) => ({ hreflang: x.hreflang, path: x.path })),
    jsonLd: breadcrumbs([{ name: `Businesses in ${c.name}` }]),
  });

  return (
    <div className="page max-w-3xl py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-500">
        <Link to="/" className="-my-2.5 inline-block py-2.5 hover:text-ink-900">
          Home
        </Link>{" "}
        / <span className="text-ink-700">Businesses in {c.name}</span>
      </nav>
      <PageHeader
        eyebrow={`Businesses in ${c.name}`}
        title={`${BRAND_NAME} for ${c.short} pharmaceutical businesses`}
        intro={<p className="text-sm">Last reviewed {REVIEWED}. General information, not legal advice.</p>}
      />

      <div className="mt-6 space-y-6 leading-relaxed text-ink-700">
        <section aria-labelledby="who">
          <h2 id="who" className="text-lg font-semibold text-ink-900">
            Who this is for
          </h2>
          <p className="mt-2">
            Pharmacies, wholesalers, importers and procurement teams in {c.name} that hold the licences their own law requires.{" "}
            {BRAND_NAME} does not supply medicines to individuals in {c.name}, and does not take enquiries from them.
          </p>
        </section>

        <section aria-labelledby="help">
          <h2 id="help" className="text-lg font-semibold text-ink-900">
            What we can help with
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Information on medicines marketed in India: composition, strength, dosage form and pack, as listed.</li>
            <li>The marketing company named on each listing. The factory named on the pack can be a different company.</li>
            <li>Passing your business enquiry to suppliers in India, who reply to you directly with their own terms.</li>
          </ul>
        </section>

        <section aria-labelledby="cannot">
          <h2 id="cannot" className="text-lg font-semibold text-ink-900">
            What we can't do
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              {BRAND_NAME} is not a pharmacy in {c.name} and holds no licence there. We don't sell, stock, dispense or deliver medicines.
            </li>
            <li>A medicine being listed here does not mean it is approved, or may be imported or sold, in {c.name}.</li>
            <li>We can't tell you whether a product may be imported, or arrange import. Your regulator, or a regulatory adviser, can.</li>
          </ul>
        </section>

        <section aria-labelledby="rules">
          <h2 id="rules" className="text-lg font-semibold text-ink-900">
            Rules to know in {c.name}
          </h2>
          {c.rules.map((r) => (
            <div key={r.heading} className="mt-3">
              <h3 className="font-semibold text-ink-900">{r.heading}</h3>
              <p className="mt-1">{r.body}</p>
            </div>
          ))}
          <p className="mt-3 text-sm text-ink-500">From the regulators' own guidance:</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {c.sources.map((s) => (
              <li key={s.href}>
                <a href={s.href} className={tapLink} rel="noopener noreferrer" target="_blank">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="enquire">
          <h2 id="enquire" className="text-lg font-semibold text-ink-900">
            Sending a business enquiry
          </h2>
          <p className="mt-2">
            You can <Link to="/products" className={link}>browse the product catalogue</Link> to see compositions, strengths, packs and
            manufacturers. A listing is not a statement that a product is approved in, or can be supplied to, {c.name}.
          </p>
          <p className="mt-2">
            Use the <Link to={`/business-enquiry?country=${code}`} className={link}>business enquiry form</Link>.
            Tell us the medicines you're looking into and how to reach you. We{" "}
            <Link to="/trust/buyer-verification" className={link}>check your company and licence</Link> before any quotation, and suppliers
            may ask for further proof. How we handle your details is set out in{" "}
            <Link to="/trust/data-protection" className={link}>privacy and data protection</Link>. Before you enquire, the{" "}
            <Link to="/guides/sourcing-checklist-for-licensed-buyers" className={link}>sourcing checklist for licensed buyers</Link> may help.
          </p>
        </section>

        <nav aria-label="Other countries" className="border-t border-ink-200 pt-4 text-sm">
          Other countries:{" "}
          {COUNTRIES.filter((x) => x.path !== c.path).map((x, i) => (
            <span key={x.path}>
              {i > 0 && " · "}
              <Link to={x.path} className={tapLink}>
                {x.name.replace(/^the /, "").replace(/^./, (m) => m.toUpperCase())}
              </Link>
            </span>
          ))}
          {" · "}
          <Link to="/about" className={tapLink}>
            About {BRAND_NAME}
          </Link>
        </nav>
      </div>
    </div>
  );
}
