import { useEffect } from "react";
import PageHeader from "../components/PageHeader";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ClipboardCheck, FileLock2, Flag, MessageCircle, Search, ShieldCheck } from "lucide-react";
import { BRAND_NAME } from "../lib/brand";
import { IMPORT_NOTE, INTERNATIONAL_RULE, QUOTES_ONLY } from "../lib/features";
import { useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";
import type { TrustTopicSlug } from "../lib/trust";
import { OPEN_SUPPORT, useSupportConfig } from "../lib/support";
import { SupportRequestForm } from "../components/support/SupportForms";

const TOPIC_LINKS: [TrustTopicSlug, string][] = [
  ["how-it-works", "How the platform works"],
  ["supplier-verification", "Supplier verification"],
  ["buyer-verification", "Buyer verification"],
  ["product-documentation", "Product authenticity and documentation"],
  ["regulatory-transparency", "Regulatory transparency"],
  ["data-protection", "Privacy and data protection"],
  ["international-enquiries", "International B2B enquiries"],
];

const STEPS = [
  ["Find your medicines", "Type or say their names in OneTrueDose AI, or add them from the catalogue."],
  ["Review your list", "Check each name, strength and quantity. Choose between possible matches, or keep a medicine in your own words if it isn't in the catalogue."],
  ["Send your enquiry", "Check the summary and choose how to send it. Your enquiry is saved with a reference (QR-…) first."],
  ["Supplier review", "The supplier checks the medicines you asked for."],
  ["Quotation", "The supplier replies with the actual price and availability, and may ask for a prescription or licence."],
  ["Your decision", "You decide whether to go ahead. Nothing is charged on this website."],
];

function Section({ id, icon, title, children }: { id: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 rounded-2xl border border-ink-200 bg-white p-5 sm:p-6">
      <h2 id={`${id}-h`} className="flex items-center gap-2 text-lg font-semibold text-ink-900">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700" aria-hidden>
          {icon}
        </span>
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink-700">{children}</div>
    </section>
  );
}

export default function Trust() {
  const config = useSupportConfig();
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const product = params.get("product") ?? undefined;
  useSeo({
    title: "Trust & safety",
    description: `How ${BRAND_NAME} works, what is checked and what isn't, how your information and prescriptions are handled, and how to report a concern.`,
    path: "/trust",
    jsonLd: breadcrumbs([{ name: "Trust & safety" }]),
  });
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const channels = config.data?.channels ?? [];

  return (
    <div className="page max-w-3xl space-y-5 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
        <Link to="/" className="-my-2.5 inline-block py-2.5 hover:text-ink-900">
          Home
        </Link>{" "}
        / <span className="text-ink-700">Trust &amp; safety</span>
      </nav>
      <PageHeader
        eyebrow="How we work"
        title="Trust & safety"
        intro={<p>How {BRAND_NAME} works, what we check and what we don't, how your information is handled, and how to tell us about a problem.</p>}
      >
        <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-2 text-sm">
          {[
            ["#how", "How it works"],
            ["#checks", "What we check"],
            ["#suppliers", "Suppliers"],
            ["#privacy", "Privacy"],
            ["#channels", "Sending an enquiry"],
            ["#report", "Report a concern"],
          ].map(([h, l]) => (
            <a key={h} href={h} className="rounded-full bg-ink-100 px-3 py-1 font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800">
              {l}
            </a>
          ))}
        </nav>
      </PageHeader>

      <section aria-labelledby="topics" className="card p-5">
        <h2 id="topics" className="text-base font-semibold text-ink-900">Trust topics in detail</h2>
        <ul className="mt-1 grid gap-x-4 text-sm sm:grid-cols-2">
          {TOPIC_LINKS.map(([slug, label]) => (
            <li key={slug}>
              <Link to={`/trust/${slug}`} className="inline-block py-2.5 font-medium text-brand-700 underline-offset-2 hover:underline">{label}</Link>
            </li>
          ))}
          <li>
            <Link to="/guides" className="inline-block py-2.5 font-medium text-brand-700 underline-offset-2 hover:underline">Guides for business buyers</Link>
          </li>
          <li>
            <Link to="/business-enquiry" className="inline-block py-2.5 font-medium text-brand-700 underline-offset-2 hover:underline">Send a business enquiry</Link>
          </li>
        </ul>
      </section>

      <Section id="how" icon={<ClipboardCheck size={17} />} title="How it works">
        <ol className="space-y-2.5">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-700 text-sm font-semibold text-white" aria-hidden>
                {i + 1}
              </span>
              <span>
                <strong className="text-ink-900">{t}.</strong> {d}
              </span>
            </li>
          ))}
        </ol>
        <p className="rounded-xl bg-ink-50 p-3 text-sm">
          <strong>An enquiry is not an order.</strong> Enquiry → quotation → your confirmation → payment agreed with the supplier → delivery arranged by the supplier. No payment is taken on this website.
        </p>
      </Section>

      <Section id="checks" icon={<Search size={17} />} title="What we check, and what we don't">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Product pages show the catalogue's information: brand, composition, strength, form and manufacturer where known.</li>
          <li>Product photos, where shown, illustrate the product. They are not photos of the exact pack you will receive.</li>
          <li>When you search, possible matches are shown for you to choose. Nothing is added to your list as a match unless the name and strength you gave match exactly one product. When you pick a product for something you wrote differently, the supplier sees your own words too.</li>
          <li>Batch numbers and expiry dates are not shown on the website. Ask the supplier for them in your enquiry, and check them on the pack when it arrives.</li>
          <li>Price, stock and delivery come from the supplier's quotation, not from this website.</li>
        </ul>
      </Section>

      <Section id="suppliers" icon={<ShieldCheck size={17} />} title="Suppliers">
        <p>We show a verification badge only after a check has actually been done. No supplier verification details are published here yet, so you won't see a badge.</p>
        <p>You can ask the supplier for their licence details in your enquiry, before you decide anything.</p>
      </Section>

      <Section id="privacy" icon={<FileLock2 size={17} />} title="Your privacy">
        <dl className="space-y-2.5">
          <div>
            <dt className="font-semibold text-ink-900">What we collect</dt>
            <dd>Your name, email, phone number and country (and an address if you add one), your medicine list, notes, the words you typed or said in OneTrueDose AI, and any prescription files you attach.</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-900">Why</dt>
            <dd>To prepare your enquiry and contact you with the quotation. It is not used for advertising.</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-900">Who sees it</dt>
            <dd>{BRAND_NAME} staff who sign in to the admin area. Your enquiry message goes to the supplier through the channel you choose, and that app (WhatsApp, email or Messages) handles it under its own terms.</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-900">Prescription files</dt>
            <dd>
              Uploaded only after you tick the consent box (unticking it deletes them), checked for viruses, stored privately and never on a public link. Staff open them through links that expire after a few minutes. Files from enquiries you never send are deleted within a day. We don't claim end-to-end encryption for files stored on our side.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-900">Voice and this chat</dt>
            <dd>Voice input uses your browser's speech service; we don't record audio. The help chat keeps its history in your browser until you close the tab. To count which questions we can't answer yet, we keep the question text without email addresses, phone numbers or references, for 180 days.</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-900">Usage statistics</dt>
            <dd>Unless you turn them off (or, in some countries, only if you turn them on), we record the pages you use and the country you visit from, under a random number instead of your name. We don't keep your IP address or exact location with them.</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-900">Your choices</dt>
            <dd>
              To ask about or delete your information, <button type="button" className="font-medium text-brand-700 underline underline-offset-2" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SUPPORT, { detail: "human" }))}>talk to our team</button> and choose “Privacy concern”. Cookie and analytics choices are on the <Link to="/privacy" className="font-medium text-brand-700 underline underline-offset-2">privacy choices</Link> page.
            </dd>
          </div>
        </dl>
      </Section>

      <Section id="channels" icon={<MessageCircle size={17} />} title="Sending an enquiry">
        {QUOTES_ONLY && (
          <p className="mb-3">
            <strong className="font-semibold text-ink-900">Who can enquire.</strong> {INTERNATIONAL_RULE} {IMPORT_NOTE}
          </p>
        )}
        {config.isLoading ? (
          <p className="text-sm text-ink-500">Loading…</p>
        ) : channels.length === 0 ? (
          <p>No contact channel is set up at the moment.</p>
        ) : (
          <>
            <p>Your enquiry is saved with its reference before any app opens, so nothing is lost if the app doesn't open. Quote the reference in any message about it.</p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {channels.map((c) => (
                <li key={c.key} className="rounded-xl border border-ink-200 p-3.5">
                  <p className="font-semibold text-ink-900">{c.name}</p>
                  <p className="text-sm text-ink-500">{c.address}</p>
                  <p className="mt-1.5 text-sm">{c.explanation}</p>
                  <p className="mt-1 text-sm text-ink-600">{c.next}</p>
                  {c.note && <p className="mt-1 text-xs text-ink-500">{c.note}</p>}
                </li>
              ))}
            </ul>
            <p className="text-sm">
              Already sent one? <Link to="/enquiry-status" className="font-medium text-brand-700 underline underline-offset-2">Check its status</Link>.
            </p>
          </>
        )}
      </Section>

      <Section id="report" icon={<Flag size={17} />} title="Report a concern">
        <p>Tell us about suspicious or damaged packaging, incorrect product information, a suspected counterfeit or an incorrect quotation. Our team reviews every report and may ask for photos of the pack and its batch label.</p>
        {product && <p className="rounded-lg bg-ink-50 px-3 py-2 text-sm">About the product: <strong>{product}</strong></p>}
        <SupportRequestForm kind="report" productSlug={product} />
      </Section>
    </div>
  );
}
