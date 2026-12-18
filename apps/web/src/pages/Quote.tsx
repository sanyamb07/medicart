import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, MessageCircle, Trash2 } from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import { titleCase } from "../lib/categories";
import { unitWord } from "../lib/bulk";
import { MAX_QUOTE_QTY, quoteList, useQuoteList } from "../lib/quote";
import { useSeo } from "../lib/seo";
import { QUOTES_ONLY } from "../lib/features";
import { COUNTRIES } from "../lib/countries";

// Quote list → a few details → straight to WhatsApp. Nothing is sold or
// charged here: the supplier replies with price and stock. The form asks only
// what is needed to reach the buyer; the supplier asks for a prescription or
// drug licence on WhatsApp where a medicine needs one.
export default function Quote() {
  useSeo({ title: "Request a quote", description: QUOTES_ONLY ? "Send your product list and get price and stock from licensed suppliers on WhatsApp." : "Send your product list and get price and stock on WhatsApp.", path: "/quote", noindex: true });
  const lines = useQuoteList();
  const [form, setForm] = useState({ name: "", email: "", mobile: "", countryCode: "IN", address: "", licenceNumber: "", website: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const india = form.countryCode === "IN";
  // Controlled medicines: licensed buyers in India only (the API enforces it).
  const hasControlled = lines.some((l) => l.controlled);
  const blocked = hasControlled && !india;

  const send = useMutation({
    mutationFn: () =>
      api.post<Envelope<{ reference: string; whatsappLink: string }>>("/api/v1/enquiries/quote", {
        ...form,
        licenceNumber: hasControlled ? form.licenceNumber : "",
        items: lines.map((l) => ({ slug: l.slug, qty: l.qty })),
      }),
    onSuccess: (res) => {
      quoteList.clear();
      window.scrollTo({ top: 0 });
      // Straight to WhatsApp; the confirmation below stays as a fallback.
      if (res.data.whatsappLink) window.location.assign(res.data.whatsappLink);
    },
  });
  const fieldErr = (k: string) => (send.error instanceof ApiError ? send.error.fields?.[k] : undefined);

  if (send.isSuccess) return <Sent reference={send.data.data.reference} link={send.data.data.whatsappLink} />;

  if (lines.length === 0) {
    return (
      <div className="page max-w-md py-20 text-center">
        <ClipboardList size={40} className="mx-auto text-ink-400" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Your quote list is empty</h1>
        <p className="mt-2 text-ink-600">Tap “Add to quote” on the products you need, then send the list to get price and stock.</p>
        <Link to="/products" className="btn btn-primary mt-6">
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="page py-8">
      <h1 className="text-3xl font-bold text-ink-900">Request a quote</h1>
      <p className="mt-2 max-w-2xl text-ink-600">
        {QUOTES_ONLY
          ? "Set how much you need and tell us who you are. A licensed supplier replies on WhatsApp with price, stock and delivery time. OneTrueDose does not sell or charge anything."
          : "Set how much you need and tell us who you are. We reply on WhatsApp with price, stock and delivery time. Nothing is charged here."}
      </p>

      <form
        className="mt-6 grid gap-6 lg:grid-cols-[1fr_26rem] lg:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked) send.mutate();
        }}
      >
        <section className="card p-5 sm:p-6" aria-labelledby="quote-items">
          <h2 id="quote-items" className="font-sans text-lg font-semibold text-ink-900">
            {lines.length} {lines.length === 1 ? "product" : "products"}
          </h2>
          <ul className="mt-2 divide-y divide-ink-100">
            {lines.map((l) => {
              const name = titleCase(l.name);
              return (
                <li key={l.slug} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-40">
                    <Link to={`/products/${l.slug}`} className="font-medium text-ink-900 hover:underline">
                      {name}
                    </Link>
                    {l.controlled ? (
                      <p className="text-xs font-medium text-rx-700">Controlled medicine · drug licence needed</p>
                    ) : (
                      l.rx && <p className="text-xs font-medium text-rx-700">Prescription medicine</p>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-sm text-ink-600">
                    <span className="sr-only">Quantity of {name}</span>
                    <QtyInput value={l.qty} onChange={(q) => quoteList.setQty(l.slug, q)} />
                    <span className="w-16">{unitWord(l.dosageForm, l.qty)}</span>
                  </label>
                  <button type="button" onClick={() => quoteList.remove(l.slug)} className="icon-btn text-ink-500 hover:text-red-700" aria-label={`Remove ${name}`}>
                    <Trash2 size={18} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          <Link to="/products" className="btn btn-sm btn-secondary mt-4">
            Add more products
          </Link>
        </section>

        <section className="card space-y-4 p-5 sm:p-6" aria-labelledby="quote-buyer">
          <h2 id="quote-buyer" className="font-sans text-lg font-semibold text-ink-900">
            Buyer details
          </h2>
          <Field label="Name" error={fieldErr("name")}>
            <input required maxLength={120} autoComplete="name" className="input" value={form.name} onChange={set("name")} />
          </Field>
          <Field label="Email" error={fieldErr("email")}>
            <input required type="email" maxLength={254} autoComplete="email" className="input" value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Country" error={fieldErr("countryCode")}>
            <select className="input" autoComplete="country" value={form.countryCode} onChange={set("countryCode")}>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone number" error={fieldErr("mobile")} hint={india ? undefined : "Include your country code, for example +44 7700 900123."}>
            <input
              required
              type="tel"
              inputMode="tel"
              autoComplete={india ? "tel-national" : "tel"}
              maxLength={24}
              placeholder={india ? "10-digit mobile number" : "+ country code and number"}
              className="input tabular"
              value={form.mobile}
              onChange={set("mobile")}
            />
          </Field>
          <Field label="Address (optional)" error={fieldErr("address")}>
            <input maxLength={300} autoComplete="street-address" className="input" value={form.address} onChange={set("address")} />
          </Field>
          {hasControlled && (
            <Field
              label="Drug licence number"
              error={fieldErr("licenceNumber")}
              hint="Needed because your list has a controlled medicine. The supplier checks it before quoting."
            >
              <input required maxLength={80} className="input" value={form.licenceNumber} onChange={set("licenceNumber")} />
            </Field>
          )}
          {blocked && (
            <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Controlled medicines are quoted only to licensed buyers in India. Remove them from your list to send it from another country.
            </p>
          )}
          {/* Honeypot: invisible to people and to assistive technology. */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
          </div>
          {send.isError && !(send.error instanceof ApiError && send.error.fields) && (
            <p role="alert" className="text-sm text-red-700">
              {send.error instanceof ApiError ? send.error.message : "Something went wrong. Please try again."}
            </p>
          )}
          <button type="submit" disabled={send.isPending || blocked} className="btn btn-lg w-full bg-[#1fa855] text-white hover:bg-[#178a45] disabled:opacity-70">
            <MessageCircle size={18} aria-hidden /> {send.isPending ? "Opening WhatsApp…" : "Send on WhatsApp"}
          </button>
          <p className="text-xs leading-relaxed text-ink-500">
            We use these details only to answer this request. See our{" "}
            <Link to="/privacy" className="underline underline-offset-2">
              privacy notice
            </Link>
            .
          </p>
        </section>
      </form>
    </div>
  );
}

// Lets the field be empty while typing; the list only ever holds valid amounts.
function QtyInput({ value, onChange }: { value: number; onChange: (q: number) => void }) {
  const [text, setText] = useState(String(value));
  return (
    <input
      type="number"
      inputMode="numeric"
      required
      min={1}
      max={MAX_QUOTE_QTY}
      className="input h-10 w-24 tabular"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        if (Number(e.target.value) >= 1) onChange(Number(e.target.value));
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

function Sent({ reference, link }: { reference: string; link: string }) {
  return (
    <div className="page max-w-xl py-16 text-center">
      <CheckCircle2 size={48} className="mx-auto text-save-600" aria-hidden />
      <h1 className="mt-4 text-3xl font-bold text-ink-900">Quote request received</h1>
      <p className="mt-2 text-ink-600">
        Reference <span className="font-mono font-semibold text-ink-900">{reference}</span>
      </p>
      {link && (
        <>
          <p className="mt-4 text-ink-600" aria-live="polite">
            Opening WhatsApp with your list. If it did not open, tap the button below.
          </p>
          <a href={link} className="btn btn-lg mt-5 bg-[#1fa855] text-white hover:bg-[#178a45]">
            <MessageCircle size={19} aria-hidden /> Open WhatsApp
          </a>
        </>
      )}
      <p className="mt-6">
        <Link to="/products" className="font-semibold text-brand-700 underline underline-offset-4">
          Continue browsing
        </Link>
      </p>
    </div>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1 block text-sm text-red-700">
          {error}
        </span>
      ) : (
        hint && <span className="mt-1 block text-xs text-ink-500">{hint}</span>
      )}
    </label>
  );
}
