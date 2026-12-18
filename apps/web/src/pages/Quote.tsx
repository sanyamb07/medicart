import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ClipboardList, MessageCircle, Trash2 } from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import { titleCase } from "../lib/categories";
import { unitWord } from "../lib/bulk";
import { MAX_QUOTE_QTY, quoteList, useQuoteList } from "../lib/quote";
import { useSeo } from "../lib/seo";
import { QUOTES_ONLY } from "../lib/features";

const BUYERS = [
  { code: "PHARMACY", label: "Pharmacy / chemist", rx: true },
  { code: "DISTRIBUTOR", label: "Distributor / wholesaler", rx: true },
  { code: "HOSPITAL", label: "Hospital / clinic", rx: true },
  { code: "BUSINESS", label: "Other business", rx: false },
  { code: "INDIVIDUAL", label: "Individual", rx: false },
] as const;

// How long the confirmation shows before WhatsApp opens.
const REDIRECT_MS = 2000;

// Quote list → buyer details → WhatsApp. Nothing is sold or charged here: the
// seller replies with price and stock. The API enforces who may ask for
// prescription medicines; this page only explains it early.
export default function Quote() {
  useSeo({ title: "Request a quote", description: QUOTES_ONLY ? "Send your product list and get price and stock from licensed suppliers on WhatsApp." : "Send your product list and get price and stock on WhatsApp.", path: "/quote", noindex: true });
  const lines = useQuoteList();
  const [form, setForm] = useState({ buyerType: "PHARMACY", name: "", businessName: "", mobile: "", email: "", city: "", licenceNumber: "", note: "", website: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const buyer = BUYERS.find((b) => b.code === form.buyerType)!;
  const hasRx = lines.some((l) => l.rx);
  const blocked = hasRx && !buyer.rx;

  const send = useMutation({
    mutationFn: () =>
      api.post<Envelope<{ reference: string; whatsappLink: string }>>("/api/v1/enquiries/quote", {
        ...form,
        businessName: form.buyerType === "INDIVIDUAL" ? "" : form.businessName,
        licenceNumber: hasRx ? form.licenceNumber : "",
        items: lines.map((l) => ({ slug: l.slug, qty: l.qty })),
      }),
    onSuccess: () => {
      quoteList.clear();
      window.scrollTo({ top: 0 });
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
                    {l.rx && <p className="text-xs font-medium text-rx-700">Prescription medicine</p>}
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
          <Field label="You are a" error={fieldErr("buyerType")}>
            <select className="input" value={form.buyerType} onChange={set("buyerType")}>
              {BUYERS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.label}
                </option>
              ))}
            </select>
          </Field>
          {blocked && (
            <div role="alert" className="rounded-xl bg-rx-50 p-4 text-sm text-rx-800 ring-1 ring-inset ring-rx-200">
              <p className="flex gap-2 font-semibold text-ink-900">
                <AlertTriangle size={17} className="mt-0.5 shrink-0 text-rx-600" aria-hidden /> Prescription medicines need a licensed buyer
              </p>
              <p className="mt-1">They are quoted only to pharmacies, distributors and hospitals with a drug licence.</p>
              <button type="button" onClick={quoteList.removeRx} className="btn btn-sm btn-secondary mt-3">
                Remove prescription medicines
              </button>
            </div>
          )}
          <Field label="Your name" error={fieldErr("name")}>
            <input required maxLength={120} autoComplete="name" className="input" value={form.name} onChange={set("name")} />
          </Field>
          {form.buyerType !== "INDIVIDUAL" && (
            <Field label="Business name" error={fieldErr("businessName")}>
              <input required maxLength={160} autoComplete="organization" className="input" value={form.businessName} onChange={set("businessName")} />
            </Field>
          )}
          {hasRx && buyer.rx && (
            <Field label="Drug licence number" error={fieldErr("licenceNumber")} hint={QUOTES_ONLY ? "The supplier checks this before quoting prescription medicines." : "We check this before quoting prescription medicines."}>
              <input required maxLength={80} className="input" value={form.licenceNumber} onChange={set("licenceNumber")} />
            </Field>
          )}
          <Field label="Mobile number" error={fieldErr("mobile")}>
            <input
              required
              inputMode="numeric"
              autoComplete="tel-national"
              pattern="\d{10}"
              title="10-digit mobile number"
              className="input tabular"
              value={form.mobile}
              onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value.replace(/\D/g, "").slice(-10) }))}
            />
          </Field>
          <Field label="City" error={fieldErr("city")}>
            <input required maxLength={100} autoComplete="address-level2" className="input" value={form.city} onChange={set("city")} />
          </Field>
          <Field label="Email (optional)" error={fieldErr("email")}>
            <input type="email" maxLength={254} autoComplete="email" className="input" value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Anything else (optional)" error={fieldErr("note")}>
            <textarea rows={2} maxLength={500} className="input h-auto py-2.5" value={form.note} onChange={set("note")} />
          </Field>
          {/* Honeypot: invisible to people and to assistive technology. */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
          </div>
          {send.isError && !(send.error instanceof ApiError && send.error.fields) && (
            <p role="alert" className="text-sm text-red-700">
              {send.error instanceof ApiError ? send.error.message : "Something went wrong. Please try again."}
            </p>
          )}
          <button type="submit" disabled={send.isPending || blocked} className="btn btn-primary btn-lg w-full">
            {send.isPending ? "Sending…" : "Send quote request"}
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
  useEffect(() => {
    if (!link) return;
    const id = setTimeout(() => window.location.assign(link), REDIRECT_MS);
    return () => clearTimeout(id);
  }, [link]);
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
            Opening WhatsApp with your list. Send the message there to get your price faster.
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
