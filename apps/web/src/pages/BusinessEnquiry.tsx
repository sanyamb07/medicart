import { useState } from "react";
import PageHeader from "../components/PageHeader";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { useSendOnce } from "../lib/sendOnce";
import { api, ApiError, type Envelope } from "../lib/api";
import { track } from "../lib/analytics";
import { absoluteUrl, useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";
import { BRAND_NAME } from "../lib/brand";
import { titleCase } from "../lib/categories";
import { useQuoteList } from "../lib/quote";
import { visitProps } from "../lib/visit";
import { COUNTRIES } from "../lib/countries";
import FormError from "../components/FormError";
import CountrySelect from "../components/CountrySelect";

// Business (B2B) enquiry: a contact, a country and the medicines are enough.
// Staff ask for company and licence details in the reply. Stored via
// POST /api/v1/business-enquiries (rate limited per IP) and checked by staff
// under Admin → Business enquiries before any quotation.

const BUYER_TYPES = [
  ["wholesaler", "Wholesaler"],
  ["distributor", "Distributor"],
  ["importer", "Importer"],
  ["pharmacy", "Pharmacy"],
  ["hospital", "Hospital or clinic"],
  ["procurement", "Procurement or tender agency"],
  ["other", "Other licensed business"],
] as const;

const KNOWN = new Set(COUNTRIES.map((c) => c.code));
const TITLE = "Business enquiry for licensed pharmaceutical buyers";
const DESCRIPTION =
  "Licensed wholesalers, distributors, importers and pharmacies: send the medicines you need and your contact details. We check your business before quoting.";

const EMPTY = {
  companyName: "",
  buyerType: "",
  contactName: "",
  email: "",
  phone: "",
  products: "",
  quantities: "",
  destinationMarket: "",
  message: "",
  website: "",
};

export default function BusinessEnquiry() {
  const [params] = useSearchParams();
  const asked = (params.get("country") ?? "").toUpperCase();
  const preset = KNOWN.has(asked) ? asked : "";
  useSeo({
    title: TITLE,
    description: DESCRIPTION,
    path: "/business-enquiry",
    noindex: params.toString() !== "",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "ContactPage",
        name: TITLE,
        url: absoluteUrl("/business-enquiry"),
        description: DESCRIPTION,
        about: { "@type": "Organization", "@id": absoluteUrl("/#organization"), name: BRAND_NAME, url: absoluteUrl("/") },
      },
      breadcrumbs([{ name: "Trust & safety", path: "/trust" }, { name: "Business enquiry" }]),
    ],
  });

  // A page that leads here can name what the buyer was looking at
  // (components/BusinessCta.tsx). It travels with the click, not in the
  // address, so no extra addresses are made for search engines to crawl.
  const from = useLocation().state as { products?: string } | null;
  const [form, setForm] = useState({
    ...EMPTY,
    destinationMarket: preset,
    products: typeof from?.products === "string" ? from.products.slice(0, 300) : "",
  });
  // The quote list, offered so nobody types it twice. Controlled medicines are
  // quoted to licensed buyers in India only, so they stay out.
  const listed = useQuoteList().filter((l) => !l.controlled);
  const [listUsed, setListUsed] = useState(false);
  const useList = () => {
    begin();
    setListUsed(true);
    setForm((f) => ({
      ...f,
      // A product already in the box (the page it came from) is not repeated.
      products: [...new Set([...f.products.split("\n").map((l) => l.trim()), ...listed.map((l) => titleCase(l.name))])].filter(Boolean).join("\n").slice(0, 2000),
      quantities: [f.quantities.trim(), ...listed.map((l) => `${titleCase(l.name)}: ${l.qty}`)].filter(Boolean).join("; ").slice(0, 1000),
    }));
  };
  // Funnel events carry codes only (country, buyer type, number of fields to
  // correct), never anything the buyer typed.
  const [started, setStarted] = useState(false);
  const begin = () => {
    if (started) return;
    setStarted(true);
    track("business_enquiry_started", { country: preset || null, ...visitProps() });
  };
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    if (k !== "website") begin();
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const sendOnce = useSendOnce();
  const submit = useMutation({
    mutationFn: () => api.post<Envelope<{ reference: string }>>("/api/v1/business-enquiries", form),
    onSuccess: () => track("business_enquiry_submitted", { country: form.destinationMarket, buyerType: form.buyerType || null, ...visitProps() }),
    onError: (e) =>
      track("business_enquiry_failed", { fields: e instanceof ApiError && e.fields ? Object.keys(e.fields).length : 0, status: e instanceof ApiError ? e.status : 0 }),
  });
  const fieldErr = (k: string) => (submit.error instanceof ApiError ? submit.error.fields?.[k] : undefined);

  if (submit.isSuccess) {
    return (
      <div className="page max-w-xl py-16 text-center">
        <CheckCircle2 size={44} className="mx-auto text-save-600" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">We have your business enquiry</h1>
        <p className="mt-2 text-ink-700">
          Your reference is <strong className="font-mono">{submit.data.data.reference}</strong>. Quote it in any message about this enquiry.
        </p>
        <p className="mt-3 text-sm text-ink-600">
          We'll reply to {form.email}, and may ask for your company and licence details. A quotation comes only after we have checked your
          business, and only for products the supplier can lawfully supply to your market.
        </p>
        <Link to="/trust/buyer-verification" className="btn btn-secondary mt-6">
          How we check buyers
        </Link>
      </div>
    );
  }

  return (
    <div className="page max-w-6xl py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-ink-600">
        <Link to="/" className="-my-2.5 inline-block py-2.5 hover:text-brand-700">Home</Link>
        <ChevronRight size={14} aria-hidden />
        <Link to="/trust" className="-my-2.5 inline-block py-2.5 hover:text-brand-700">Trust &amp; safety</Link>
        <ChevronRight size={14} aria-hidden />
        <span className="text-ink-900">Business enquiry</span>
      </nav>
      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-10">
      <div className="min-w-0">
      <PageHeader
        eyebrow="For pharmacies, distributors and importers"
        title={TITLE}
        intro={
          <p>
            For licensed businesses only: wholesalers, distributors, importers, pharmacies, hospitals and procurement agencies. We don't take business
            enquiries from individuals.
          </p>
        }
      />
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-700">
        <li>An enquiry is not an order, and it is not a confirmation that a product can be supplied to your country.</li>
        <li>Your contact details and the medicines are enough to start. We may ask for company and licence details before a quotation.</li>
        <li>
          Whether a product may be imported or sold in your market is for your own regulator. See the notes for the{" "}
          <Link to="/us" className="underline underline-offset-2">US</Link>, <Link to="/uk" className="underline underline-offset-2">UK</Link> and{" "}
          <Link to="/au" className="underline underline-offset-2">Australia</Link>.
        </li>
      </ul>

      <form
        className="card mt-6 space-y-6 p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          sendOnce((done) => submit.mutate(undefined, { onSettled: done }));
        }}
      >
        <fieldset className="space-y-5">
          <legend className="text-lg font-semibold text-ink-900">What you need</legend>
          {listed.length > 0 && !listUsed && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50 px-4 py-3">
              <p className="text-sm text-ink-700">
                Your quote list has {listed.length} {listed.length === 1 ? "product" : "products"}.
              </p>
              <button type="button" onClick={useList} className="btn btn-secondary">Copy it into this form</button>
            </div>
          )}
          <Field label="Medicines you are interested in" hint="Names, strengths and forms. One per line is easiest." error={fieldErr("products")}>
            <textarea required minLength={2} maxLength={2000} rows={4} className="input h-auto py-2.5" value={form.products} onChange={set("products")} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Country" hint="Where the medicines would be supplied" error={fieldErr("destinationMarket")}>
              <CountrySelect value={form.destinationMarket} onChange={set("destinationMarket")} />
            </Field>
            <Field label="Quantity (optional)" hint="e.g. 50,000 tablets a quarter" error={fieldErr("quantities")}>
              <input maxLength={1000} className="input" value={form.quantities} onChange={set("quantities")} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="text-lg font-semibold text-ink-900">Your contact details</legend>
          <Field label="Full name" error={fieldErr("contactName")}>
            <input required maxLength={120} autoComplete="name" className="input" value={form.contactName} onChange={set("contactName")} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Email" error={fieldErr("email")}>
              <input required type="email" maxLength={254} autoComplete="email" className="input" value={form.email} onChange={set("email")} />
            </Field>
            <Field label="Phone, with country code" error={fieldErr("phone")}>
              <input required type="tel" minLength={7} maxLength={24} autoComplete="tel" placeholder="+44 20 7946 0000" className="input" value={form.phone} onChange={set("phone")} />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Company name (optional)" error={fieldErr("companyName")}>
              <input minLength={2} maxLength={200} autoComplete="organization" className="input" value={form.companyName} onChange={set("companyName")} />
            </Field>
            <Field label="Type of business (optional)" error={fieldErr("buyerType")}>
              <select className="input" value={form.buyerType} onChange={set("buyerType")}>
                <option value="">Choose…</option>
                {BUYER_TYPES.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Anything else (optional)" error={fieldErr("message")}>
            <textarea maxLength={2000} rows={3} className="input h-auto py-2.5" value={form.message} onChange={set("message")} />
          </Field>
        </fieldset>

        {/* Honeypot: invisible to people and to assistive technology. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
          </label>
        </div>

        <p className="text-xs leading-relaxed text-ink-500">
          Please don't include patient or health information. We use these details only to check your business and reply to this
          enquiry. See <Link to="/trust/data-protection" className="underline underline-offset-2">how we handle your data</Link>.
        </p>

        {submit.isError && !(submit.error instanceof ApiError && submit.error.fields) && (
          <FormError error={submit.error} />
        )}
        {submit.isError && submit.error instanceof ApiError && submit.error.fields && (
          <p role="alert" className="text-sm text-red-700">Please correct the highlighted details.</p>
        )}

        <button type="submit" disabled={submit.isPending} className="btn btn-primary btn-lg w-full">
          {submit.isPending ? "Sending…" : "Send business enquiry"}
        </button>
      </form>
      </div>
      <NextSteps />
      </div>
    </div>
  );
}

// What happens after the form is sent. Every step repeats what the
// confirmation screen and the Trust page already say: no new promises.
function NextSteps() {
  const steps: [string, string][] = [
    ["You get a reference", "Shown as soon as you send the form (QR-…). Quote it in any message about this enquiry."],
    ["We reply by email", "We may ask for your company and licence details before anything else."],
    ["Your business is checked", "A quotation comes only after that check, and only for products the supplier can lawfully supply to your market."],
    ["The supplier quotes", "Price, stock and delivery come from the supplier's quotation. You decide whether to go ahead."],
  ];
  return (
    <aside aria-labelledby="next-steps" className="mt-8 rounded-3xl border border-ink-200 bg-white p-5 sm:p-6 lg:sticky lg:top-36 lg:mt-0">
      <h2 id="next-steps" className="font-display text-lg font-bold text-ink-900">What happens next</h2>
      <ol className="mt-4 space-y-4">
        {steps.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white tabular">{i + 1}</span>
            <span className="text-sm leading-relaxed text-ink-600">
              <strong className="block font-semibold text-ink-900">{t}</strong>
              {d}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-5 border-t border-ink-100 pt-4 text-xs leading-relaxed text-ink-500">
        An enquiry is not an order. No payment is taken on this website.
      </p>
      <Link to="/trust/buyer-verification" className="mt-3 inline-block py-1.5 text-sm font-semibold text-brand-700 hover:underline">
        How we check buyers
      </Link>
    </aside>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {hint && <span className="-mt-0.5 mb-1.5 block text-xs text-ink-500">{hint}</span>}
      {children}
      {error && <span className="mt-1 block text-sm text-red-700">{error}</span>}
    </label>
  );
}
