import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import { track } from "../lib/analytics";
import { internationalNumber, useDetectedCountry } from "../lib/phone";
import { useSendOnce } from "../lib/sendOnce";
import { visitProps } from "../lib/visit";
import type { Product } from "../types";
import CountrySelect from "./CountrySelect";
import FormError from "./FormError";

/** The shortest way to ask about one medicine: an email address or phone
 *  number, a country and permission to reply. Staff see it in Enquiries. */
export default function PriceRequest({ product }: { product: Product }) {
  const detected = useDetectedCountry();
  const [contact, setContact] = useState("");
  const [picked, setPicked] = useState<string>();
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const country = picked ?? detected;
  const isEmail = contact.includes("@");

  const started = useRef(false);
  const start = () => {
    if (started.current) return;
    started.current = true;
    track("price_request_started", visitProps());
  };

  const sendOnce = useSendOnce();
  const submit = useMutation({
    mutationFn: () =>
      api.post<Envelope<{ reference: string }>>("/api/v1/enquiries/price-request", {
        slug: product.slug,
        // Something that is no phone number goes as typed, so the reply can say what is wrong.
        contact: isEmail || !/\d/.test(contact) ? contact.trim() : internationalNumber(country, contact),
        countryCode: country,
        consent,
        website,
      }),
    onSuccess: () => track("price_request_sent", { country, kind: isEmail ? "email" : "phone", ...visitProps() }),
    onError: (e) => track("price_request_failed", { status: e instanceof ApiError ? e.status : 0 }),
  });
  const fields = submit.error instanceof ApiError ? submit.error.fields : undefined;

  if (submit.isSuccess) {
    return (
      <div role="status" className="mt-4 flex gap-3 rounded-xl border border-ink-200 bg-brand-50 p-4 text-sm text-ink-700">
        <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-save-600" aria-hidden />
        <p>
          <strong className="block font-semibold text-ink-900">Thank you, we have your request</strong>
          We will reply to {contact.trim()}. Your reference is <strong className="font-semibold">{submit.data.data.reference}</strong>.
        </p>
      </div>
    );
  }

  return (
    <form
      aria-label="Get price and availability"
      className="relative mt-4 space-y-3 rounded-xl border border-ink-200 p-4"
      onFocus={start}
      onSubmit={(e) => {
        e.preventDefault();
        sendOnce((done) => submit.mutate(undefined, { onSettled: done }));
      }}
    >
      <div>
        <h2 className="font-semibold text-ink-900">Get price and availability</h2>
        <p className="mt-0.5 text-sm text-ink-600">Leave one contact and we will reply. No account needed.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Email or phone number</span>
          <input required maxLength={254} autoComplete="email" className="input" value={contact} onChange={(e) => setContact(e.target.value)} aria-invalid={!!fields?.contact} />
          {fields?.contact && <span role="alert" className="mt-1 block text-sm text-red-700">{fields.contact}</span>}
        </label>
        <label className="block">
          <span className="label">Your country</span>
          <CountrySelect value={country} onChange={(e) => setPicked(e.target.value)} />
          {fields?.countryCode && <span role="alert" className="mt-1 block text-sm text-red-700">{fields.countryCode}</span>}
        </label>
      </div>
      {country !== "" && country !== "IN" && (
        <p className="text-sm text-ink-700">Outside India we supply licensed businesses only, so we will ask about your licence.</p>
      )}
      <label className="flex items-start gap-2.5 text-sm text-ink-700">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-700" />
        <span>
          You may contact me by email or phone about this request.
          {fields?.consent && <span role="alert" className="mt-1 block text-red-700">{fields.consent}</span>}
        </span>
      </label>
      {/* Honeypot: invisible to people and to assistive technology. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>
      {submit.isError && !fields && <FormError error={submit.error} />}
      <button type="submit" disabled={submit.isPending} className="btn btn-secondary w-full">
        {submit.isPending ? "Sending…" : "Get price"}
      </button>
      <p className="text-xs text-ink-500">
        Used only to answer this request. Please don't include health details. See our{" "}
        <Link to="/privacy" className="underline underline-offset-2">privacy notice</Link>.
      </p>
    </form>
  );
}
