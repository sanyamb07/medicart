import { trackContactLink } from "../lib/visit";
import { useState } from "react";
import { track } from "../lib/analytics";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, MessageSquareText } from "lucide-react";
import { useSendOnce } from "../lib/sendOnce";
import { api, ApiError, type Envelope } from "../lib/api";
import type { Product } from "../types";
import { titleCase } from "../lib/categories";
import { absoluteUrl, useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";
import { BRAND_NAME, CONTACT_EMAIL } from "../lib/brand";
import { CATALOGUE_NOTICE_LONG, QUOTES_ONLY } from "../lib/features";
import ContactPaths from "../components/ContactPaths";
import FormError from "../components/FormError";

// Public enquiry form. In catalogue-only mode this is the one action a
// visitor can take. Submissions land in the admin "Enquiries" screen
// (channel WEB_FORM) via POST /api/v1/enquiries, which is rate limited per IP.

const COUNTRIES = [
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["AU", "Australia"],
  ["", "Somewhere else"],
] as const;

export default function Enquiry() {
  const [params] = useSearchParams();
  const productSlug = params.get("product") ?? "";
  // The plain page is the site's contact page; a form pre-filled for one
  // product (?product=…) is the same page for search engines.
  const description = `Contact ${BRAND_NAME} about a medicine, a quote or this website: send an enquiry${CONTACT_EMAIL ? ` or email ${CONTACT_EMAIL}` : ""}.`;
  useSeo({
    title: `Contact ${BRAND_NAME} – Make an enquiry`,
    description,
    path: "/enquiry",
    noindex: !!productSlug,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "ContactPage",
        name: `Contact ${BRAND_NAME}`,
        url: absoluteUrl("/enquiry"),
        description,
        about: {
          "@type": "Organization",
          "@id": absoluteUrl("/#organization"),
          name: BRAND_NAME,
          url: absoluteUrl("/"),
          ...(CONTACT_EMAIL ? { email: CONTACT_EMAIL } : {}),
        },
      },
      breadcrumbs([{ name: "Contact" }]),
    ],
  });

  const { data: productRes } = useQuery({
    queryKey: ["product", productSlug],
    queryFn: () => api.get<Envelope<{ product: Product }>>(`/api/v1/products/${encodeURIComponent(productSlug)}`),
    enabled: !!productSlug,
    retry: false,
  });
  const product = productRes?.data?.product;

  const [form, setForm] = useState({ name: "", email: "", phone: "", countryCode: "", message: "", website: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const sendOnce = useSendOnce();
  const submit = useMutation({
    mutationFn: () => api.post<Envelope<{ received: boolean }>>("/api/v1/enquiries", { ...form, productSlug: product ? productSlug : "" }),
    onSuccess: () => track("contact_enquiry_sent", { product: !!product }),
    onError: (e) => track("contact_enquiry_failed", { status: e instanceof ApiError ? e.status : 0 }),
  });
  const fieldErr = (k: string) => (submit.error instanceof ApiError ? submit.error.fields?.[k] : undefined);

  if (submit.isSuccess) {
    return (
      <div className="page max-w-xl py-16 text-center">
        <CheckCircle2 size={44} className="mx-auto text-save-600" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Thank you, we have your enquiry</h1>
        <p className="mt-2 text-ink-600">Our team will reply to {form.email}.</p>
        <Link to="/products" className="btn btn-secondary mt-6">
          Back to the catalogue
        </Link>
      </div>
    );
  }

  return (
    <div className="page max-w-2xl py-10">
      <p className="eyebrow">Contact</p>
      <h1 className="mt-2 text-3xl font-bold text-ink-900">Contact {BRAND_NAME}</h1>
      <p className="mt-3 text-ink-700">
        Make an enquiry with the form below
        {CONTACT_EMAIL && (
          <>
            {" "}or email{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => trackContactLink("email")} className="font-semibold text-brand-700 underline underline-offset-2">
              {CONTACT_EMAIL}
            </a>
          </>
        )}
        .
      </p>
      {QUOTES_ONLY && !productSlug && <ContactPaths />}
      <p className="mt-6 text-sm leading-relaxed text-ink-600">{CATALOGUE_NOTICE_LONG}</p>

      <form
        className="card mt-8 space-y-5 p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          sendOnce((done) => submit.mutate(undefined, { onSettled: done }));
        }}
      >
        {product && (
          <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-900">
            <MessageSquareText size={16} className="shrink-0" aria-hidden />
            <span>
              About: <strong>{titleCase(product.name)}</strong>
            </span>
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Your name" error={fieldErr("name")}>
            <input required maxLength={120} autoComplete="name" className="input" value={form.name} onChange={set("name")} />
          </Field>
          <Field label="Email" error={fieldErr("email")}>
            <input required type="email" maxLength={254} autoComplete="email" className="input" value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Phone (optional)" error={fieldErr("phone")}>
            <input type="tel" maxLength={20} autoComplete="tel" className="input" value={form.phone} onChange={set("phone")} />
          </Field>
          <Field label="Country" error={fieldErr("countryCode")}>
            <select className="input" value={form.countryCode} onChange={set("countryCode")}>
              {COUNTRIES.map(([code, name]) => (
                <option key={name} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Your question" error={fieldErr("message")}>
          <textarea required minLength={5} maxLength={2000} rows={5} className="input h-auto py-2.5" value={form.message} onChange={set("message")} />
        </Field>

        {/* Honeypot: invisible to people and to assistive technology. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
          </label>
        </div>

        <p className="text-xs leading-relaxed text-ink-500">
          Please don't include medical history or other sensitive health details. We use your contact details only to reply
          to this enquiry. See our <Link to="/privacy" className="underline underline-offset-2">privacy notice</Link>.
        </p>

        {submit.isError && !(submit.error instanceof ApiError && submit.error.fields) && (
          <FormError error={submit.error} />
        )}

        <button type="submit" disabled={submit.isPending} className="btn btn-primary btn-lg w-full">
          {submit.isPending ? "Sending…" : "Send enquiry"}
        </button>
      </form>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-sm text-red-700">{error}</span>}
    </label>
  );
}
