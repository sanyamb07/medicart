import { Globe2, MessageSquareText, ShieldCheck } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { Link } from "react-router-dom";
import { BRAND_NAME } from "../lib/brand";
import { CATALOGUE_NOTICE_LONG, QUOTES_ONLY } from "../lib/features";
import { Photo } from "../components/Photo";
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
  const link = "font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800";
  return (
    <div className="page max-w-4xl py-8 sm:py-12">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-500">
        <Link to="/" className="hover:text-ink-900">
          Home
        </Link>{" "}
        / <span className="text-ink-700">About</span>
      </nav>
      <PageHeader eyebrow="Who we are" title={`About ${BRAND_NAME}`} />
      {QUOTES_ONLY && (
        <div className="mt-6 aspect-[2/1] overflow-hidden rounded-3xl bg-ink-100">
          <Photo name="about" alt="A young woman showing an older woman something on her phone on a park bench" sizes="(min-width: 896px) 56rem, 92vw" className="object-[50%_40%]" eager />
        </div>
      )}
      <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-700">
        {BRAND_NAME} (onetruedose.com) is a medicine catalogue and quote service. You can search more than 3,000 medicines and
        health products by brand name or by salt, see their composition, strength and pack, and compare brands that share an
        active ingredient.
      </p>

      <div id="notice" className="mt-8 flex scroll-mt-40 gap-4 rounded-2xl border border-ink-200/80 bg-white p-5 sm:p-6">
        <ShieldCheck size={22} className="mt-0.5 shrink-0 text-brand-700" aria-hidden />
        <p className="text-[15px] leading-relaxed text-ink-700">{CATALOGUE_NOTICE_LONG}</p>
      </div>

      <section aria-labelledby="about-how" className="mt-12">
        <h2 id="about-how" className="section-title">How it works</h2>
        <ol className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            <>
              Find a product in the <Link to="/products" className={link}>catalogue</Link> or browse by{" "}
              <Link to="/categories" className={link}>category</Link>.
            </>,
            <>Add it to your quote list, or tap Enquire on WhatsApp.</>,
            <>A supplier replies with price and stock.</>,
          ].map((step, i) => (
            <li key={i} className="rounded-2xl border border-ink-200/80 bg-white p-5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-50 font-display text-sm font-bold text-brand-800 tabular" aria-hidden>
                {i + 1}
              </span>
              <p className="mt-3 leading-relaxed text-ink-700">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-12 grid grid-cols-1 gap-3 md:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="about-intl" className="rounded-2xl border border-ink-200/80 bg-white p-5 sm:p-6">
          <Globe2 size={22} className="text-brand-700" aria-hidden />
          <h2 id="about-intl" className="mt-3 text-lg font-semibold text-ink-900">Businesses outside India</h2>
          <p className="mt-2 leading-relaxed text-ink-700">
            In the United States, the United Kingdom and Australia {BRAND_NAME} works only with licensed businesses, not individuals. What we
            can and can't do there:{" "}
            <Link to="/us" className={link}>United States</Link>,{" "}
            <Link to="/uk" className={link}>United Kingdom</Link> and{" "}
            <Link to="/au" className={link}>Australia</Link>. Licensed businesses anywhere can send a{" "}
            <Link to="/business-enquiry" className={link}>business enquiry</Link>; we check the company and its licence
            before any quotation (<Link to="/trust/regulatory-transparency" className={link}>regulatory transparency</Link>).
          </p>
        </section>
        <section aria-labelledby="about-contact" className="rounded-2xl border border-ink-200/80 bg-white p-5 sm:p-6">
          <MessageSquareText size={22} className="text-brand-700" aria-hidden />
          <h2 id="about-contact" className="mt-3 text-lg font-semibold text-ink-900">Contact {BRAND_NAME}</h2>
          <p className="mt-2 leading-relaxed text-ink-700">
            Send us a message through the <Link to="/enquiry" className={link}>enquiry form</Link>, or use the
            WhatsApp button on any product page.
          </p>
        </section>
      </div>
    </div>
  );
}
