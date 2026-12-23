import { Link } from "react-router-dom";
import { BRAND_NAME } from "../lib/brand";
import { CATALOGUE_NOTICE_LONG } from "../lib/features";
import { absoluteUrl, useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";

// The brand page: what OneTrueDose is, in one place, for people and for
// search engines looking for the name. Every statement here comes from the
// site's own notices (lib/features.ts); add nothing that cannot be shown to
// be true (no licences, addresses, ratings or approvals).
export default function About() {
  const description = `About ${BRAND_NAME} (${BRAND_NAME.toLowerCase()}.com): search more than 3,000 medicines and health products by brand or salt and get quotes from licensed suppliers.`;
  useSeo({
    title: `About ${BRAND_NAME}`,
    description,
    path: "/about",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "AboutPage",
        name: `About ${BRAND_NAME}`,
        url: absoluteUrl("/about"),
        description,
        about: { "@type": "Organization", name: BRAND_NAME, url: absoluteUrl("/") },
      },
      breadcrumbs([{ name: `About ${BRAND_NAME}` }]),
    ],
  });
  return (
    <div className="page max-w-3xl py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-500">
        <Link to="/" className="hover:text-ink-900">
          Home
        </Link>{" "}
        / <span className="text-ink-700">About</span>
      </nav>
      <h1 className="mb-4 text-2xl font-bold text-ink-900">About {BRAND_NAME}</h1>
      <div className="space-y-4 leading-relaxed text-ink-700">
        <p>
          {BRAND_NAME} (onetruedose.com) is a medicine catalogue and quote service. You can search more than 3,000 medicines and
          health products by brand name or by salt, see their composition, strength and pack, and compare brands that share an
          active ingredient.
        </p>
        <p>{CATALOGUE_NOTICE_LONG}</p>
        <h2 className="pt-2 text-lg font-semibold text-ink-900">How it works</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Find a product in the <Link to="/products" className="text-brand-700 underline">catalogue</Link> or browse by{" "}
            <Link to="/categories" className="text-brand-700 underline">category</Link>.
          </li>
          <li>Add it to your quote list, or tap Enquire on WhatsApp.</li>
          <li>A supplier replies with price and stock.</li>
        </ol>
        <h2 className="pt-2 text-lg font-semibold text-ink-900">Businesses outside India</h2>
        <p>
          In the United States, the United Kingdom and Australia {BRAND_NAME} works only with licensed businesses, not individuals. What we
          can and can't do there:{" "}
          <Link to="/us" className="text-brand-700 underline">United States</Link>,{" "}
          <Link to="/uk" className="text-brand-700 underline">United Kingdom</Link> and{" "}
          <Link to="/au" className="text-brand-700 underline">Australia</Link>. Licensed businesses anywhere can send a{" "}
          <Link to="/business-enquiry" className="text-brand-700 underline">business enquiry</Link>; we check the company and its licence
          before any quotation (<Link to="/trust/regulatory-transparency" className="text-brand-700 underline">regulatory transparency</Link>).
        </p>
        <h2 className="pt-2 text-lg font-semibold text-ink-900">Contact {BRAND_NAME}</h2>
        <p>
          Send us a message through the <Link to="/enquiry" className="text-brand-700 underline">enquiry form</Link>, or use the
          WhatsApp button on any product page.
        </p>
      </div>
    </div>
  );
}
