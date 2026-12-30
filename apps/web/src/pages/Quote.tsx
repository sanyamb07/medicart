import { useProductsBySlug } from "../components/ProductRail";
import { ProductImage } from "../components/product/bits";
import { productImage } from "../lib/illustration";
import { marketerShort } from "../lib/catalog";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, Check, ClipboardList, Copy, Mail, MessageCircle, MessageSquareText, Paperclip, SearchX, Send, Sparkles, Trash2 } from "lucide-react";
import { useSendOnce } from "../lib/sendOnce";
import { api, ApiError, type Envelope } from "../lib/api";
import { titleCase } from "../lib/categories";
import { unitWord } from "../lib/bulk";
import { MAX_QUOTE_LINES, MAX_QUOTE_QTY, MAX_REQUEST_LINES, MAX_REQUEST_TEXT, quoteAttachments, quoteList, quoteOriginal, quoteRequests, quoteSource, useQuoteList, useQuoteRequests, type QuoteAttachment, type QuoteLine, type RequestLine } from "../lib/quote";
import PrescriptionAttach from "../components/PrescriptionAttach";
import { MedicineAutocomplete } from "../components/MedicineAutocomplete";
import { AI_NAME, useAiEnabled } from "../lib/ai";
import { useSeo } from "../lib/seo";
import { QUOTES_ONLY, SHOW_RX_LABEL, RX_TAG } from "../lib/features";
import PhoneFields from "../components/PhoneFields";
import { useSupportConfig } from "../lib/support";
import { internationalNumber, useDetectedCountry } from "../lib/phone";
import FormError from "../components/FormError";
import { track } from "../lib/analytics";
import { visitProps } from "../lib/visit";
import { sentEnquiries } from "../lib/sentEnquiries";
import { useToast } from "../components/Toast";

// Quote list → a few details → straight to WhatsApp. Nothing is sold or
// charged here: the supplier replies with price and stock. The form asks only
// what is needed to reach the buyer; the supplier asks for a prescription or
// drug licence on WhatsApp where a medicine needs one.
// Ways to send the list. WhatsApp opens wa.me; email opens the buyer's mail
// app; "text message" opens Messages (iMessage on an iPhone, SMS elsewhere).
type Channel = "whatsapp" | "email" | "sms";
type Links = { reference: string; whatsappLink: string; emailLink?: string; smsLink?: string };
const linkFor = (d: Links, c: Channel) => (c === "email" ? d.emailLink : c === "sms" ? d.smsLink : d.whatsappLink) || "";

const SHOWN_FIELDS = ["name", "email", "countryCode", "mobile", "address"];
const FIELD_LABELS: Record<string, string> = { notes: "Notes", qty: "Quantity" };

export default function Quote() {
  useSeo({ title: "Request a quote", description: QUOTES_ONLY ? "Send your product list and get price and stock from licensed suppliers on WhatsApp." : "Send your product list and get price and stock on WhatsApp.", path: "/quote", noindex: true });
  const lines = useQuoteList();
  const requests = useQuoteRequests();
  const toast = useToast();
  const removeLine = (l: QuoteLine, index: number) => {
    quoteList.remove(l.slug);
    toast({ tone: "success", title: `Removed ${titleCase(l.name)}`, action: { label: "Undo", onClick: () => quoteList.restore(l, index) } });
  };
  const aiEnabled = useAiEnabled();
  // Only channels with a configured number or address (all of them until the settings load).
  const support = useSupportConfig();
  const offers = (c: Channel) => !support.data || support.data.channels.some((x) => x.key === c);
  // What was sent, for the confirmation screen (the lists are cleared on send).
  const [sentList, setSentList] = useState<SentInfo>({ lines: [], requests: [], files: 0, at: new Date() });
  const [attachments, setAttachmentsState] = useState<QuoteAttachment[]>(() => quoteAttachments.get());
  const setAttachments = (list: QuoteAttachment[]) => {
    setAttachmentsState(list);
    quoteAttachments.set(list);
  };
  const [notes, setNotes] = useState("");
  // Pressing a send button first shows what will be sent.
  const [review, setReview] = useState<Channel | null>(null);
  // Pack photo, composition and maker for each line (one request for all).
  const details = useProductsBySlug(lines.map((l) => l.slug));
  // One key per content: a double tap or an unchanged retry can't create a
  // second enquiry, and a list edited after a failed send gets a new key (the
  // first send may have been saved, and the API keeps what it saved).
  const idem = useRef({ content: "", key: "" });
  const keyFor = (content: string) => {
    if (idem.current.content !== content) idem.current = { content, key: newKey() };
    return idem.current.key;
  };
  const [form, setForm] = useState({ name: "", email: "", mobile: "", countryCode: "", address: "", website: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const detected = useDetectedCountry();
  // A journey link (/quote?country=US) starts the form in that country;
  // "other" leaves the choice to the buyer.
  const [params] = useSearchParams();
  const fromLink = (params.get("country") ?? "").toUpperCase();
  const linked = /^[A-Z]{2}$/.test(fromLink) ? fromLink : "";
  const country = form.countryCode || linked || detected || "IN";
  const india = country === "IN";
  // Outside India OneTrueDose works with licensed businesses only: their
  // details travel at the top of the notes (no change to the API contract).
  const TYPES = ["Pharmacy", "Distributor or wholesaler", "Importer", "Hospital or clinic", "Other healthcare business"];
  const linkedType = params.get("type") ?? "";
  const [biz, setBiz] = useState({ company: "", type: TYPES.includes(linkedType) ? linkedType : "", licence: "" });
  const bizNote = india ? "" : `Business: ${biz.company.trim()}${biz.type ? ` (${biz.type})` : ""} · Licence or registration: ${biz.licence.trim()}`;
  // Controlled medicines: licensed buyers in India only (the API enforces it).
  const hasControlled = lines.some((l) => l.controlled);
  const blocked = hasControlled && !india;

  const [channel, setChannel] = useState<Channel>("whatsapp");
  const sendOnce = useSendOnce();
  const send = useMutation({
    mutationFn: (via: Channel) => {
      const content = {
        ...form,
        countryCode: country,
        mobile: internationalNumber(country, form.mobile),
        items: lines.map((l) => ({ slug: l.slug, qty: l.qty, asWritten: l.asWritten ?? "", method: l.method ?? "", history: l.history ?? [] })),
        requests: requests.map((r) => ({ text: r.text, qty: r.qty, asWritten: r.asWritten ?? "", history: r.history ?? [] })),
        source: quoteSource.get(),
        notes: [bizNote, notes.trim()].filter(Boolean).join("\n").slice(0, 1000),
        attachments: attachments.map((a) => a.token),
        originalInput: quoteOriginal.get(),
      };
      return api.post<Envelope<Links>>("/api/v1/enquiries/quote", { ...content, channel: via, idempotencyKey: keyFor(JSON.stringify(content)) });
    },
    onSuccess: (res, via) => {
      setSentList({ lines, requests, files: attachments.length, at: new Date() });
      track("quote_sent", { lines: lines.length, written: requests.length, channel: via, country, files: attachments.length, ...visitProps() });
      // On this device only: the reference and the list, for status checks
      // and "Enquire again" (no contact details).
      sentEnquiries.record({ reference: res.data.reference, sentAt: Date.now(), channel: via, lines, requests: requests.map((r) => ({ text: r.text, qty: r.qty })) });
      quoteList.clear();
      quoteRequests.clear();
      quoteSource.clear();
      quoteOriginal.clear();
      quoteAttachments.clear();
      idem.current = { content: "", key: "" };
      window.scrollTo({ top: 0 });
      // Straight to the chosen app; the confirmation below stays as a fallback.
      const link = linkFor(res.data, via);
      if (link) window.location.assign(link);
    },
  });
  useEffect(() => {
    if (send.isError) track("quote_failed", { status: send.error instanceof ApiError ? send.error.status : 0 });
  }, [send.isError, send.error]);
  // Once per visit to the page, with what was on the list when it opened.
  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current || (lines.length === 0 && requests.length === 0)) return;
    viewed.current = true;
    track("quote_list_viewed", { lines: lines.length, written: requests.length });
  }, [lines.length, requests.length]);
  const fieldErr = (k: string) => (send.error instanceof ApiError ? send.error.fields?.[k] : undefined);
  // Field errors with no input of their own to appear next to.
  const otherErrs = send.error instanceof ApiError ? Object.entries(send.error.fields ?? {}).filter(([k]) => !SHOWN_FIELDS.includes(k)) : [];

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
    <div className="page py-5 sm:py-8">
      <h1 className="text-[1.75rem] font-bold leading-tight text-ink-900 sm:text-3xl">Request a quote</h1>
      {/* Phones: one line, so the list itself is on the first screen. */}
      <p className="mt-1.5 text-[15px] text-ink-600 sm:hidden">
        {QUOTES_ONLY ? "A licensed supplier replies with price and stock. Nothing is charged here." : "We reply with price and stock. Nothing is charged here."}
      </p>
      <p className="mt-2 hidden max-w-2xl text-ink-600 sm:block">
        {QUOTES_ONLY
          ? "Set how much you need and tell us who you are. Send it on WhatsApp, by email or by text message, and a licensed supplier replies with price, stock and delivery time. OneTrueDose does not sell or charge anything."
          : "Set how much you need and tell us who you are. Send it on WhatsApp, by email or by text message, and we reply with price, stock and delivery time. Nothing is charged here."}
      </p>

      {/* Where the buyer is: the list and details are one screen, then a
          review before anything is sent. */}
      <ol className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] sm:text-sm" aria-label="Steps">
        {["Your list", "Your details", "Review and send"].map((label, i) => {
          const on = review ? i === 2 : i < 2;
          const done = !!review && i < 2;
          return (
            <li key={label} className="flex items-center gap-3">
              {/* Phones: no connectors, so all three steps fit on one line. */}
              {i > 0 && <span className="h-px w-6 bg-ink-300 max-sm:hidden" aria-hidden />}
              <span className={`flex items-center gap-2 font-medium ${on ? "text-ink-900" : done ? "text-brand-700" : "text-ink-500"}`} aria-current={on ? "step" : undefined}>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular ${
                    on ? "bg-brand-600 text-white" : done ? "bg-brand-50 text-brand-700" : "bg-ink-100 text-ink-500"
                  }`}
                  aria-hidden
                >
                  {i + 1}
                </span>
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      <form
        className="mt-6 grid gap-6 lg:grid-cols-[1fr_26rem] lg:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          // The button pressed picks the channel (Enter in a field = WhatsApp).
          const via = ((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") as Channel | null) ?? "whatsapp";
          setChannel(via);
          if (!blocked) {
            setReview(via);
            track("quote_review_opened", { lines: lines.length + requests.length, channel: via });
          }
        }}
      >
        <section className="card p-5 sm:p-6" aria-labelledby="quote-items">
          <h2 id="quote-items" className="font-sans text-lg font-semibold text-ink-900">
            {lines.length + requests.length} {lines.length + requests.length === 1 ? "medicine" : "medicines"}
          </h2>
          <ul className="mt-2 divide-y divide-ink-100">
            {lines.map((l, index) => {
              const name = titleCase(l.name);
              const p = details.products.find((x) => x.slug === l.slug);
              const sub = p ? [p.genericName && titleCase(p.genericName), p.brandName ?? marketerShort(p.manufacturerInfo)].filter(Boolean).join(" · ") : "";
              return (
                <li key={l.slug} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  {/* Thumbnail: the buyer checks the pack they mean. */}
                  <Link to={`/products/${l.slug}`} tabIndex={-1} aria-hidden className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-ink-100">
                    {p ? <ProductImage src={productImage(p)} alt="" pad="p-1.5" /> : <span className="skeleton block h-full w-full" />}
                  </Link>
                  <div className="min-w-0 flex-1 basis-40">
                    <Link to={`/products/${l.slug}`} className="font-medium text-ink-900 hover:underline">
                      {name}
                    </Link>
                    {sub && <p className="truncate text-xs text-ink-500">{sub}</p>}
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
                  <button type="button" onClick={() => removeLine(l, index)} className="icon-btn text-ink-500 hover:text-red-700" aria-label={`Remove ${name}`}>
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
          <label className="mt-5 block">
            <span className="label">Notes for the supplier (optional)</span>
            <textarea
              className="input min-h-20"
              maxLength={india ? 1000 : 700}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. brand only, no substitutes · needed by Friday"
            />
          </label>
          <div className="mt-4">
            <PrescriptionAttach value={attachments} onChange={setAttachments} />
          </div>
        </section>

        <section className="card space-y-4 p-5 sm:p-6" aria-labelledby="quote-buyer">
          <h2 id="quote-buyer" className="font-sans text-lg font-semibold text-ink-900">
            {india ? "Buyer details" : "Business details"}
          </h2>
          <Field label={india ? "Name" : "Contact person"} error={fieldErr("name")}>
            <input required maxLength={120} autoComplete="name" className="input" value={form.name} onChange={set("name")} />
          </Field>
          <Field label={india ? "Email" : "Business email"} error={fieldErr("email")}>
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
          {!india && (
            <fieldset className="space-y-3 rounded-xl border border-ink-200 bg-ink-50 p-4">
              <legend className="px-1 text-sm font-semibold text-ink-900">Your business</legend>
              <p className="text-xs leading-relaxed text-ink-600">
                Outside India, OneTrueDose accepts enquiries from licensed businesses only, subject to local regulations. The supplier may ask for
                proof of your licence before quoting.
              </p>
              <Field label="Company name">
                <input required maxLength={120} autoComplete="organization" className="input" value={biz.company} onChange={(e) => setBiz((b) => ({ ...b, company: e.target.value }))} />
              </Field>
              <Field label="Type of business">
                <select required className="input" value={biz.type} onChange={(e) => setBiz((b) => ({ ...b, type: e.target.value }))}>
                  <option value="">Choose one</option>
                  {TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Licence or registration number">
                <input required maxLength={80} className="input" value={biz.licence} onChange={(e) => setBiz((b) => ({ ...b, licence: e.target.value }))} />
              </Field>
            </fieldset>
          )}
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
          {send.isError && (!(send.error instanceof ApiError && send.error.fields) || otherErrs.length > 0) && (
            <FormError error={send.error}>
              {otherErrs.map(([k, m]) => ` ${FIELD_LABELS[k] ? `${FIELD_LABELS[k]}: ` : ""}${m}`)}
            </FormError>
          )}
          {review ? (
            <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4" role="region" aria-label="Check and send">
              <h3 className="text-base font-semibold text-ink-900">Ready to send?</h3>
              <p className="mt-1 text-sm text-ink-700">This sends an enquiry, not an order: nothing is bought and no payment is taken. The supplier replies with a quotation, and you decide then.</p>
              <dl className="mt-2 space-y-1 text-sm">
                {[
                  ...(india ? [] : [["Business", `${biz.company.trim()}${biz.type ? ` · ${biz.type}` : ""}`]]),
                  ["Medicines", String(lines.length + requests.length)],
                  ["From the catalogue", String(lines.length)],
                  ["Checked by hand (not in the catalogue)", String(requests.length)],
                  ["Prescription", attachments.length ? `${attachments.length} attached` : "None"],
                  ["Notes", notes.trim() ? "Included" : "None"],
                  ["Send by", CHANNELS.find((c) => c.id === review)?.label ?? review],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-ink-600">{k}</dt>
                    <dd className="text-right font-medium text-ink-900">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-ink-600">
                Your request will be reviewed by our supplier. Prices and availability will be confirmed in your quotation.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button type="button" className="btn btn-ghost w-full" onClick={() => setReview(null)} disabled={send.isPending}>
                  <ArrowLeft size={17} aria-hidden /> Continue editing
                </button>
                <button
                  type="button"
                  autoFocus
                  className="btn btn-primary w-full"
                  disabled={send.isPending}
                  onClick={() => sendOnce((done) => send.mutate(review, { onSettled: done }))}
                >
                  <Send size={17} aria-hidden /> {send.isPending ? "Sending…" : "Send enquiry"}
                </button>
              </div>
            </div>
          ) : (
          <div className="space-y-2">
            {offers("whatsapp") && (
              <button type="submit" value="whatsapp" disabled={send.isPending || blocked} className="btn btn-lg w-full bg-[#15803d] text-white hover:bg-[#166534] disabled:opacity-70">
                <MessageCircle size={18} aria-hidden /> Send on WhatsApp
              </button>
            )}
            {(offers("email") || offers("sms")) && (
              <div className={offers("email") && offers("sms") ? "grid grid-cols-2 gap-2" : "grid gap-2"}>
                {offers("email") && (
                  <button type="submit" value="email" disabled={send.isPending || blocked} className="btn btn-secondary w-full disabled:opacity-70">
                    <Mail size={17} aria-hidden /> Send by email
                  </button>
                )}
                {offers("sms") && (
                  <button type="submit" value="sms" disabled={send.isPending || blocked} className="btn btn-secondary w-full disabled:opacity-70">
                    <MessageSquareText size={17} aria-hidden /> Text / iMessage
                  </button>
                )}
              </div>
            )}
            {QUOTES_ONLY && (
              <p className="text-center text-xs text-ink-500">
                <Link to="/trust#channels" className="underline underline-offset-2">What happens with each option?</Link>
              </p>
            )}
          </div>
          )}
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

// "Can't find a medicine? Add it by name": catalogue suggestions while
// typing (select one to add that product), or Add to send the name exactly as
// typed, for the supplier to check. A suggestion is never added by itself.
function AddByName() {
  const [full, setFull] = useState("");
  return (
    <div>
      <label htmlFor="add-by-name" className="text-sm font-medium text-ink-700">
        Can't find a medicine? Add it by name
      </label>
      <div className="mt-1.5">
        <MedicineAutocomplete
          id="add-by-name"
          size="sm"
          maxLength={MAX_REQUEST_TEXT}
          placeholder="e.g. Crocin Advance 500 mg"
          ariaLabel="Can't find a medicine? Add it by name"
          onSelect={(p, typed) => setFull(quoteList.add(p, { asWritten: typed, method: "selected" }) ? "" : `Your list can hold up to ${MAX_QUOTE_LINES} products.`)}
          onSubmit={(text) => setFull(quoteRequests.add(text, 1, { asWritten: text }) ? "" : `You can add up to ${MAX_REQUEST_LINES} medicines by name.`)}
        />
      </div>
      {full && <p className="mt-1 text-xs text-red-700">{full}</p>}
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

type SentInfo = { lines: QuoteLine[]; requests: RequestLine[]; files: number; at: Date };

function newKey(): string {
  const c = typeof crypto !== "undefined" ? crypto : undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function Sent({ data, channel, sent }: { data: Links; channel: Channel; sent: SentInfo }) {
  const chosen = CHANNELS.find((c) => c.id === channel) ?? CHANNELS[0];
  const link = linkFor(data, channel);
  const others = CHANNELS.filter((c) => c.id !== channel && linkFor(data, c.id));
  const count = sent.lines.length + sent.requests.length;
  const [copied, setCopied] = useState(false);
  return (
    <div className="page max-w-xl py-12 sm:py-16">
      <div className="text-center">
        <span className="mx-auto flex h-16 w-16 animate-pop-in items-center justify-center rounded-full bg-save-50 text-save-600 ring-8 ring-save-50/60">
          <Check size={34} strokeWidth={2.5} aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">Your medicine enquiry has been received.</h1>
        <p className="mx-auto mt-2 max-w-md text-ink-600">
          It's saved and ready for supplier review. You'll get a quotation once the supplier confirms pricing and availability. This is not an order, and nothing has been charged.
        </p>
      </div>

      <div className="card mt-6 p-5">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="col-span-2 flex items-center justify-between gap-2 rounded-xl bg-ink-50 px-3 py-2">
            <div>
              <dt className="text-xs text-ink-500">Enquiry reference</dt>
              <dd className="font-mono text-lg font-semibold text-ink-900">{data.reference}</dd>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(data.reference).then(() => setCopied(true));
              }}
            >
              {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Sent</dt>
            <dd className="font-medium text-ink-900">{sent.at.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Medicines</dt>
            <dd className="font-medium text-ink-900">
              {count}
              {sent.files > 0 && (
                <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-ink-600">
                  <Paperclip size={12} aria-hidden /> prescription attached
                </span>
              )}
            </dd>
          </div>
        </dl>
        {count > 0 && (
          <ul className="mt-4 divide-y divide-ink-100 border-t border-ink-100 text-sm">
            {sent.lines.map((l) => (
              <li key={l.slug} className="flex justify-between gap-3 py-2">
                <span className="text-ink-800">{titleCase(l.name)}</span>
                <span className="shrink-0 text-ink-600">
                  {l.qty} {unitWord(l.dosageForm, l.qty)}
                </span>
              </li>
            ))}
            {sent.requests.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 py-2">
                <span className="text-ink-800">
                  {r.text} <span className="text-xs text-amber-800">· checked by hand</span>
                </span>
                <span className="shrink-0 text-ink-600">
                  {r.qty} {r.qty === 1 ? "pack" : "packs"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card mt-4 p-5">
        <h2 className="text-sm font-semibold text-ink-900">What happens next</h2>
        <ol className="mt-2 space-y-2 text-sm text-ink-700">
          {link && (
            <li className="flex gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-semibold text-white">1</span>
              <span>
                Send the message we prepared in {chosen.label}.{channel === "whatsapp" && " It has your name and reference only; your list is saved with us."} If it didn't open, use the button below. Your enquiry is already saved either way.
              </span>
            </li>
          )}
          <li className="flex gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-semibold text-white">{link ? 2 : 1}</span>
            <span>The supplier checks your list{sent.files ? " and prescription" : ""} and replies with price, availability and delivery.</span>
          </li>
          <li className="flex gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-semibold text-white">{link ? 3 : 2}</span>
            <span>
              Quote the reference {data.reference} in any message about this request. It's saved under{" "}
              <Link to="/enquiry-status" className="font-medium text-brand-700 underline underline-offset-2">
                Your enquiries
              </Link>{" "}
              on this device, where you can check its status or send the same list again.
            </span>
          </li>
        </ol>
        {link && (
          <a href={link} className="btn btn-lg mt-4 w-full bg-[#15803d] text-white hover:bg-[#166534]">
            <chosen.Icon size={19} aria-hidden /> Open {chosen.label}
          </a>
        )}
        {others.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm text-ink-600">
            Or send it by
            {others.map((c) => (
              <a key={c.id} href={linkFor(data, c.id)} className="btn btn-sm btn-secondary">
                <c.Icon size={15} aria-hidden /> {c.label}
              </a>
            ))}
          </p>
        )}
      </div>

      <p className="mt-6 text-center">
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
