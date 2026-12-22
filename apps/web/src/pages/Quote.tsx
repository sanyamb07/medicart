import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, Mail, MessageCircle, MessageSquareText, Plus, SearchX, Sparkles, Trash2 } from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import { titleCase } from "../lib/categories";
import { unitWord } from "../lib/bulk";
import { MAX_QUOTE_QTY, MAX_REQUEST_LINES, MAX_REQUEST_TEXT, quoteList, quoteRequests, quoteSource, useQuoteList, useQuoteRequests, type QuoteLine, type RequestLine } from "../lib/quote";
import { AI_NAME, useAiEnabled } from "../lib/ai";
import { useSeo } from "../lib/seo";
import { QUOTES_ONLY, SHOW_RX_LABEL, RX_TAG } from "../lib/features";
import PhoneFields from "../components/PhoneFields";
import { internationalNumber, useDetectedCountry } from "../lib/phone";

// Quote list → a few details → straight to WhatsApp. Nothing is sold or
// charged here: the supplier replies with price and stock. The form asks only
// what is needed to reach the buyer; the supplier asks for a prescription or
// drug licence on WhatsApp where a medicine needs one.
// Ways to send the list. WhatsApp opens wa.me; email opens the buyer's mail
// app; "text message" opens Messages (iMessage on an iPhone, SMS elsewhere).
type Channel = "whatsapp" | "email" | "sms";
type Links = { reference: string; whatsappLink: string; emailLink?: string; smsLink?: string };
const linkFor = (d: Links, c: Channel) => (c === "email" ? d.emailLink : c === "sms" ? d.smsLink : d.whatsappLink) || "";

export default function Quote() {
  useSeo({ title: "Request a quote", description: QUOTES_ONLY ? "Send your product list and get price and stock from licensed suppliers on WhatsApp." : "Send your product list and get price and stock on WhatsApp.", path: "/quote", noindex: true });
  const lines = useQuoteList();
  const requests = useQuoteRequests();
  const aiEnabled = useAiEnabled();
  // What was sent, for the confirmation screen (the lists are cleared on send).
  const [sentList, setSentList] = useState<{ lines: QuoteLine[]; requests: RequestLine[] }>({ lines: [], requests: [] });
  const [form, setForm] = useState({ name: "", email: "", mobile: "", countryCode: "", address: "", website: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const detected = useDetectedCountry();
  const country = form.countryCode || detected || "IN";
  const india = country === "IN";
  // Controlled medicines: licensed buyers in India only (the API enforces it).
  const hasControlled = lines.some((l) => l.controlled);
  const blocked = hasControlled && !india;

  const [channel, setChannel] = useState<Channel>("whatsapp");
  const send = useMutation({
    mutationFn: (via: Channel) =>
      api.post<Envelope<Links>>("/api/v1/enquiries/quote", {
        ...form,
        channel: via,
        countryCode: country,
        mobile: internationalNumber(country, form.mobile),
        items: lines.map((l) => ({ slug: l.slug, qty: l.qty })),
        requests: requests.map((r) => ({ text: r.text, qty: r.qty })),
        source: quoteSource.get(),
      }),
    onSuccess: (res, via) => {
      setSentList({ lines, requests });
      quoteList.clear();
      quoteRequests.clear();
      quoteSource.clear();
      window.scrollTo({ top: 0 });
      // Straight to the chosen app; the confirmation below stays as a fallback.
      const link = linkFor(res.data, via);
      if (link) window.location.assign(link);
    },
  });
  const fieldErr = (k: string) => (send.error instanceof ApiError ? send.error.fields?.[k] : undefined);

  if (send.isSuccess) return <Sent data={send.data.data} channel={channel} sent={sentList} />;

  if (lines.length === 0 && requests.length === 0) {
    return (
      <div className="page max-w-md py-20 text-center">
        <ClipboardList size={40} className="mx-auto text-ink-400" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Your quote list is empty</h1>
        <p className="mt-2 text-ink-600">Tap “Add to quote” on the products you need, then send the list to get price and stock.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {aiEnabled && (
            <Link to="/ai" className="btn btn-primary">
              <Sparkles size={17} aria-hidden /> Find my medicines
            </Link>
          )}
          <Link to="/products" className={`btn ${aiEnabled ? "btn-secondary" : "btn-primary"}`}>
            Browse products
          </Link>
        </div>
        <div className="mx-auto mt-8 max-w-sm text-left">
          <AddByName />
        </div>
      </div>
    );
  }

  return (
    <div className="page py-8">
      <h1 className="text-3xl font-bold text-ink-900">Request a quote</h1>
      <p className="mt-2 max-w-2xl text-ink-600">
        {QUOTES_ONLY
          ? "Set how much you need and tell us who you are. Send it on WhatsApp, by email or by text message, and a licensed supplier replies with price, stock and delivery time. OneTrueDose does not sell or charge anything."
          : "Set how much you need and tell us who you are. Send it on WhatsApp, by email or by text message, and we reply with price, stock and delivery time. Nothing is charged here."}
      </p>

      <form
        className="mt-6 grid gap-6 lg:grid-cols-[1fr_26rem] lg:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          // The button pressed picks the channel (Enter in a field = WhatsApp).
          const via = ((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") as Channel | null) ?? "whatsapp";
          setChannel(via);
          if (!blocked) send.mutate(via);
        }}
      >
        <section className="card p-5 sm:p-6" aria-labelledby="quote-items">
          <h2 id="quote-items" className="font-sans text-lg font-semibold text-ink-900">
            {lines.length + requests.length} {lines.length + requests.length === 1 ? "medicine" : "medicines"}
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
                      <p className="text-xs font-medium text-rx-700">Controlled medicine · licensed buyers in India only</p>
                    ) : (
                      l.rx && <p className="text-xs font-medium text-rx-700">{SHOW_RX_LABEL ? "Prescription medicine" : RX_TAG}</p>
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
          {requests.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
                <SearchX size={16} aria-hidden /> Also requested · checked by hand
              </h3>
              <p className="mt-0.5 text-xs text-amber-900/80">Not found in the catalogue under these names. They are sent with your list as written.</p>
              <ul className="mt-2 divide-y divide-amber-200/70">
                {requests.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                    <span className="min-w-0 flex-1 basis-40 font-medium text-ink-900">{r.text}</span>
                    <label className="flex items-center gap-2 text-sm text-ink-600">
                      <span className="sr-only">Quantity of {r.text}</span>
                      <QtyInput value={r.qty} max={100_000} onChange={(q) => quoteRequests.setQty(r.id, q)} />
                      <span className="w-16">{r.qty === 1 ? "pack" : "packs"}</span>
                    </label>
                    <button type="button" onClick={() => quoteRequests.remove(r.id)} className="icon-btn text-ink-500 hover:text-red-700" aria-label={`Remove ${r.text}`}>
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/products" className="btn btn-sm btn-secondary">
              Add more products
            </Link>
            {aiEnabled && (
              <Link to="/ai" className="btn btn-sm btn-soft">
                <Sparkles size={15} aria-hidden /> {AI_NAME}
              </Link>
            )}
          </div>
          <div className="mt-4">
            <AddByName />
          </div>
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
          <PhoneFields
            country={country}
            phone={form.mobile}
            onCountry={(c) => setForm((f) => ({ ...f, countryCode: c }))}
            onPhone={(p) => setForm((f) => ({ ...f, mobile: p }))}
            countryError={fieldErr("countryCode")}
            phoneError={fieldErr("mobile")}
          />
          <Field label="Address (optional)" error={fieldErr("address")}>
            <input maxLength={300} autoComplete="street-address" className="input" value={form.address} onChange={set("address")} />
          </Field>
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
          <div className="space-y-2">
            <button type="submit" value="whatsapp" disabled={send.isPending || blocked} className="btn btn-lg w-full bg-[#15803d] text-white hover:bg-[#166534] disabled:opacity-70">
              <MessageCircle size={18} aria-hidden /> {send.isPending && channel === "whatsapp" ? "Opening WhatsApp…" : "Send on WhatsApp"}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="submit" value="email" disabled={send.isPending || blocked} className="btn btn-secondary w-full disabled:opacity-70">
                <Mail size={17} aria-hidden /> {send.isPending && channel === "email" ? "Opening…" : "Send by email"}
              </button>
              <button type="submit" value="sms" disabled={send.isPending || blocked} className="btn btn-secondary w-full disabled:opacity-70">
                <MessageSquareText size={17} aria-hidden /> {send.isPending && channel === "sms" ? "Opening…" : "Text / iMessage"}
              </button>
            </div>
          </div>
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

// "Can't find a medicine? Add it by name": a by-name request, sent as written.
// Not a <form>: it sits inside the quote form, so Enter is handled here.
function AddByName() {
  const [text, setText] = useState("");
  const [full, setFull] = useState(false);
  const add = () => {
    if (!text.trim()) return;
    if (quoteRequests.add(text, 1)) setText("");
    else setFull(true);
  };
  return (
    <div>
      <label htmlFor="add-by-name" className="text-sm font-medium text-ink-700">
        Can't find a medicine? Add it by name
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="add-by-name"
          className="input h-10 flex-1"
          maxLength={MAX_REQUEST_TEXT}
          placeholder="e.g. Crocin Advance 500 mg"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn btn-sm btn-secondary h-10" onClick={add} disabled={!text.trim()}>
          <Plus size={15} aria-hidden /> Add
        </button>
      </div>
      {full && <p className="mt-1 text-xs text-red-700">You can add up to {MAX_REQUEST_LINES} medicines by name.</p>}
    </div>
  );
}

// Lets the field be empty while typing; the list only ever holds valid amounts.
function QtyInput({ value, onChange, max = MAX_QUOTE_QTY }: { value: number; onChange: (q: number) => void; max?: number }) {
  const [text, setText] = useState(String(value));
  return (
    <input
      type="number"
      inputMode="numeric"
      required
      min={1}
      max={max}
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

const CHANNELS: { id: Channel; label: string; Icon: typeof Mail }[] = [
  { id: "whatsapp", label: "WhatsApp", Icon: MessageCircle },
  { id: "email", label: "email", Icon: Mail },
  { id: "sms", label: "text message / iMessage", Icon: MessageSquareText },
];

function Sent({ data, channel, sent }: { data: Links; channel: Channel; sent: { lines: QuoteLine[]; requests: RequestLine[] } }) {
  const chosen = CHANNELS.find((c) => c.id === channel) ?? CHANNELS[0];
  const link = linkFor(data, channel);
  const others = CHANNELS.filter((c) => c.id !== channel && linkFor(data, c.id));
  return (
    <div className="page max-w-xl py-16 text-center">
      <CheckCircle2 size={48} className="mx-auto text-save-600" aria-hidden />
      <h1 className="mt-4 text-3xl font-bold text-ink-900">Quote request received</h1>
      <p className="mt-2 text-ink-600">
        Reference <span className="font-mono font-semibold text-ink-900">{data.reference}</span>
      </p>
      {link ? (
        <>
          <p className="mt-4 text-ink-600" aria-live="polite">
            Opening {chosen.label} with your list. If it did not open, tap the button below.
          </p>
          <a href={link} className="btn btn-lg mt-5 bg-[#15803d] text-white hover:bg-[#166534]">
            <chosen.Icon size={19} aria-hidden /> Open {chosen.label}
          </a>
        </>
      ) : (
        <p className="mt-4 text-ink-600" aria-live="polite">
          Your list is saved. A supplier will reply using the contact details you gave.
        </p>
      )}
      {sent.lines.length + sent.requests.length > 0 && (
        <div className="card mx-auto mt-6 max-w-md p-4 text-left text-sm">
          <p className="font-semibold text-ink-900">Your list</p>
          <ul className="mt-1.5 space-y-1 text-ink-700">
            {sent.lines.map((l) => (
              <li key={l.slug}>
                {titleCase(l.name)} · {l.qty} {unitWord(l.dosageForm, l.qty)}
              </li>
            ))}
            {sent.requests.map((r) => (
              <li key={r.id}>
                {r.text} · {r.qty} {r.qty === 1 ? "pack" : "packs"} <span className="text-amber-800">(checked by hand)</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {others.length > 0 && (
        <p className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm text-ink-600">
          Or send it by
          {others.map((c) => (
            <a key={c.id} href={linkFor(data, c.id)} className="btn btn-sm btn-secondary">
              <c.Icon size={15} aria-hidden /> {c.label}
            </a>
          ))}
        </p>
      )}
      <p className="mt-6">
        <Link to="/products" className="font-semibold text-brand-700 underline underline-offset-2">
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
