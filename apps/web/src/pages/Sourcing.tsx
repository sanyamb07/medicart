import { ChevronRight } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { Link, useLocation } from "react-router-dom";
import BusinessCta from "../components/BusinessCta";
import GuideBlocks, { type Block } from "../components/GuideBlocks";
import pages from "../content/sourcing.json";
import { INGREDIENTS, ingredientPath } from "../lib/ingredients";
import { absoluteUrl, useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";

// Pages for licensed buyers who search for suppliers, generics or wholesale
// supply from India. One page for each purpose, no copies for countries or
// products. The text is in content/sourcing.json. Wording rules:
// docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md, section 7.

interface SourcingPage {
  path: string;
  title: string;
  h1: string;
  description: string;
  intro: string;
  blocks: Block[];
  list?: string;
  after?: Block[];
  cta: { heading: string; text: string };
}
const PAGES = pages as SourcingPage[];

export default function Sourcing() {
  const { pathname } = useLocation();
  const page = PAGES.find((p) => p.path === pathname.replace(/\/$/, "")) ?? PAGES[0];
  useSeo({
    title: page.title,
    description: page.description,
    path: page.path,
    jsonLd: [
      { "@context": "https://schema.org", "@type": "WebPage", name: page.h1, description: page.description, url: absoluteUrl(page.path) },
      breadcrumbs([{ name: page.h1 }]),
    ],
  });
  return (
    <div className="page max-w-3xl py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-ink-600">
        <Link to="/" className="-my-2.5 inline-block py-2.5 hover:text-brand-700">Home</Link>
        <ChevronRight size={14} aria-hidden />
        <span className="text-ink-900">{page.h1}</span>
      </nav>
      <PageHeader className="mt-3" eyebrow="For business buyers" title={page.h1} intro={<p>{page.intro}</p>}>
        <Link to="/business-enquiry" className="btn btn-primary mt-5">Send a business enquiry</Link>
      </PageHeader>

      <GuideBlocks blocks={page.blocks} />

      {page.list === "ingredients" && (
        <>
          <h2 className="mt-9 text-xl font-semibold text-ink-900">Browse by active ingredient</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {[...INGREDIENTS].sort((a, b) => a.name.localeCompare(b.name)).map((i) => (
              <li key={i.slug}>
                <Link to={ingredientPath(i.slug)} className="chip">{i.name}</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {page.after && <GuideBlocks blocks={page.after} />}

      <BusinessCta heading={page.cta.heading}>{page.cta.text}</BusinessCta>

      <section className="mt-10 border-t border-ink-200 pt-6">
        <h2 className="text-lg font-semibold text-ink-900">Related pages</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {[
            ...PAGES.filter((p) => p !== page).map((p) => [p.path, p.h1]),
            ["/manufacturers", "Companies in our catalogue"],
            ["/guides", "Buyer guides"],
          ].map(([to, label]) => (
            <li key={to}>
              <Link to={to} className="inline-block py-1.5 font-semibold text-brand-700 hover:underline">{label}</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
