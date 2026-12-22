import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ClipboardList, FileText, ImageUp, Info, Loader2, Mic, Plus, SearchX, Sparkles, Square, Stethoscope, Trash2, X } from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import { AI_NAME, useAiStatus } from "../lib/ai";
import { packStep } from "../lib/bulk";
import { titleCase } from "../lib/categories";
import { productPath } from "../lib/paths";
import { quoteList, quoteRequests, quoteSource, type QuoteSource } from "../lib/quote";
import { useSeo } from "../lib/seo";
import { defaultSpeechLang, hasDevanagari, SPEECH_LANGS, useSpeech } from "../lib/speech";
import { RX_TAG } from "../lib/features";
import type { Product } from "../types";

// Find my medicines: say it, type it or (with Claude) photograph it; check
// the list; send it for a quote. The API reads the request and decides every
// product shown (services/api/internal/medai); this page only lets the buyer
// correct it. Nothing is added to the quote list until the buyer confirms,
// a product is never chosen for them when there is more than one, and
// anything not found is kept and sent as written.

interface Suggestion {
  name: string;
  slug: string;
}
interface AnswerItem {
  asWritten: string;
  read: string;
  quantity: string;
  qty: number;
  qtyUnit: Unit;
  confident: boolean;
  unclear?: string;
  match: "brand" | "composition" | "none";
  products: Product[];
  didYouMean?: Suggestion[];
}
interface Note {
  kind: "supplier_quotes" | "clinical" | "rx" | "controlled" | "not_found" | "not_medical" | "check";
  text: string;
}
interface Answer {
  kind: string;
  readBy?: string;
  items: AnswerItem[];
  notes: Note[];
  unreadable?: string;
}

type Unit = "strip" | "box" | "unit";
/** The buyer's choice for one item: a product slug, AS_WRITTEN, or "" (not chosen yet). */
const AS_WRITTEN = "__as_written";

interface Draft {
  key: string;
  read: string;
  asWritten: string;
  confident: boolean;
  unclear?: string;
  match: AnswerItem["match"];
  options: Product[];
  choice: string;
  qty: number;
  unit: Unit;
  didYouMean: Suggestion[];
}

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,application/pdf";
const EXAMPLES = ["Dolo 650 two strips, Pan 40 five strips", "Paracetamol 500 mg x 3", "Glycomet 500 x 2"];
let seq = 0;

function toDraft(it: AnswerItem): Draft {
  // Pre-chosen only when there is exactly one product of the brand named and
  // the reading was clear; otherwise the buyer picks.
  const one = it.match === "brand" && it.products.length === 1 && it.confident;
  return {
    key: `d${++seq}`,
    read: it.read.replace(/ · /g, " "),
    asWritten: it.asWritten,
    confident: it.confident,
    unclear: it.unclear,
    match: it.match,
    options: it.products,
    choice: one ? it.products[0].slug : it.match === "none" ? AS_WRITTEN : "",
    qty: Math.max(1, it.qty || 1),
    unit: it.qtyUnit || "strip",
    didYouMean: it.didYouMean ?? [],
  };
}

const isPill = (p?: Product) => !!p && packStep(p.dosageForm) > 1;

/** The quote list counts tablets/capsules singly; strips hold 10, boxes 100. */
function unitsFor(p: Product, qty: number, unit: Unit): number {
  if (!isPill(p)) return qty;
  return unit === "box" ? qty * 100 : unit === "unit" ? qty : qty * packStep(p.dosageForm);
}

export default function AiHelper() {
  useSeo({
    title: "Find my medicines",
    description: "Say or type the medicines you need, check the list, and send it for a quote.",
    path: "/ai",
    noindex: true,
  });
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { photos } = useAiStatus();
  const [text, setText] = useState("");
  const [source, setSource] = useState<QuoteSource>("ai_text");
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [lang, setLang] = useState(defaultSpeechLang);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [unreadable, setUnreadable] = useState("");
  const [asked, setAsked] = useState(false);

  const ask = useMutation({
    mutationFn: (v: { text: string; file: File | null; append: boolean }) => {
      const form = new FormData();
      form.append("message", v.text.trim());
      if (v.file) form.append("file", v.file);
      return api.upload<Envelope<Answer>>("/api/v1/ai/ask", form);
    },
    onSuccess: (res, v) => {
      const a = res.data;
      const next = a.items.map(toDraft);
      setDrafts((d) => (v.append ? [...d, ...next] : next));
      setNotes((n) => (v.append ? mergeNotes(n, a.notes) : a.notes));
      setUnreadable(a.unreadable ?? "");
      setAsked(true);
    },
  });
  const run = useCallback(
    (t: string, f: File | null, append = false) => {
      if (t.trim() || f) ask.mutate({ text: t, file: f, append });
    },
    [ask],
  );

  const speech = useSpeech(
    useCallback(
      (t: string) => {
        setText(t);
        setSource("ai_voice");
        run(t, null);
      },
      [run],
    ),
  );

  // From the search box microphone: /ai?q=...&via=voice runs straight away.
  const started = useRef(false);
  useEffect(() => {
    const q = params.get("q");
    if (started.current || !q) return;
    started.current = true;
    setText(q);
    if (params.get("via") === "voice") setSource("ai_voice");
    run(q, null);
  }, [params, run]);

  const update = (key: string, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const remove = (key: string) => setDrafts((ds) => ds.filter((d) => d.key !== key));

  const undecided = drafts.filter((d) => d.choice === "").length;
  const [full, setFull] = useState(false);
  const confirm = () => {
    let ok = true;
    for (const d of drafts) {
      const p = d.options.find((o) => o.slug === d.choice);
      if (p) {
        if (!quoteList.add(p)) ok = false;
        else quoteList.setQty(p.slug, unitsFor(p, d.qty, d.unit));
      } else if (d.choice === AS_WRITTEN) {
        const label = d.unit === "box" ? " (boxes)" : d.unit === "unit" ? " (tablets)" : "";
        if (!quoteRequests.add(`${d.read}${label}`, d.qty)) ok = false;
      }
    }
    quoteSource.set(file ? "ai_photo" : source);
    if (!ok) setFull(true);
    else navigate("/quote");
  };

  const error = ask.error instanceof ApiError ? ask.error.message : ask.error ? "Something went wrong. Please try again." : "";

  return (
    <div className="page max-w-3xl py-6 sm:py-8">
      <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800">
        <Sparkles size={13} aria-hidden /> {AI_NAME}
      </p>
      <h1 className="mt-2 text-2xl font-bold text-ink-900 sm:text-3xl">Find my medicines</h1>
      <p className="mt-1.5 text-ink-600">
        Say or type the medicines you need{photos ? ", or upload a prescription" : ""}. Check the list, then send it for a quote. Prices come from
        the supplier, and we don't give medical advice.
      </p>

      <form
        className="card mt-5 space-y-4 p-4 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          run(text, file);
        }}
      >
        {speech.supported && (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-brand-50/60 px-4 py-5 text-center">
            <button
              type="button"
              onClick={() => (speech.listening ? speech.stop() : speech.start(lang))}
              className={`flex h-16 w-16 items-center justify-center rounded-full text-white shadow-md transition ${
                speech.listening ? "animate-pulse bg-red-600 hover:bg-red-700" : "bg-brand-600 hover:bg-brand-700"
              }`}
              aria-label={speech.listening ? "Stop listening" : "Speak your medicines"}
              aria-pressed={speech.listening}
            >
              {speech.listening ? <Square size={24} aria-hidden /> : <Mic size={28} aria-hidden />}
            </button>
            <p className="text-sm font-medium text-ink-800" aria-live="polite">
              {speech.listening ? speech.interim || "Listening… say your medicines, then tap to stop" : "Tap and say your medicines"}
            </p>
            <p className="text-xs text-ink-500">e.g. “Dolo 650 two strips, Pan 40 five strips and Azithral 500”</p>
            <label className="mt-1 flex items-center gap-1.5 text-xs text-ink-600">
              Language
              <select className="rounded-md border border-ink-200 bg-white px-1.5 py-1 text-xs" value={lang} onChange={(e) => setLang(e.target.value)} disabled={speech.listening}>
                {SPEECH_LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            {speech.error && (
              <p role="alert" className="text-sm text-red-700">
                {speech.error}
              </p>
            )}
            <p className="max-w-md text-[11px] leading-snug text-ink-500">
              Your browser turns speech into text (Chrome and Edge use their own speech service to do it). We don't record or keep any audio.
            </p>
          </div>
        )}

        <label className="block">
          <span className="label">{speech.supported ? "Or type them (you can correct what was heard)" : "What do you need?"}</span>
          <textarea
            className="input min-h-24"
            maxLength={2000}
            placeholder={"e.g. Dolo 650 x 2\nPan 40, 5 strips\nCrocin"}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value) setSource("ai_text");
            }}
          />
        </label>
        {hasDevanagari(text) && (
          <p className="text-xs text-ink-600">Tip: brand names are found more reliably in English. Try the English (India) language if a medicine isn't found.</p>
        )}
        {!text && (
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="rounded-full border border-ink-200 px-3 py-1 text-sm text-ink-700 hover:bg-ink-50"
                onClick={() => {
                  setText(ex);
                  setSource("ai_text");
                }}
              >
                {ex}
              </button>
            ))}
          </div>
        )}

        {photos && (
          <div>
            <input ref={fileInput} type="file" accept={ACCEPT} className="sr-only" id="ai-file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {file ? (
              <div className="flex items-center gap-2 rounded-xl border border-ink-200 px-3 py-2 text-sm">
                {file.type === "application/pdf" ? <FileText size={18} aria-hidden /> : <ImageUp size={18} aria-hidden />}
                <span className="flex-1 truncate">{file.name}</span>
                <button
                  type="button"
                  className="icon-btn h-8 w-8"
                  aria-label="Remove file"
                  onClick={() => {
                    setFile(null);
                    if (fileInput.current) fileInput.current.value = "";
                  }}
                >
                  <X size={16} aria-hidden />
                </button>
              </div>
            ) : (
              <label htmlFor="ai-file" className="btn btn-secondary w-full cursor-pointer sm:w-auto">
                <ImageUp size={17} aria-hidden /> Upload prescription or pack photo
              </label>
            )}
            <p className="mt-1.5 text-xs text-ink-500">JPG, PNG, WebP or PDF, up to 8 MB. Read once and not stored.</p>
          </div>
        )}

        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={ask.isPending || speech.listening || (!text.trim() && !file)}>
          {ask.isPending ? (
            <>
              <Loader2 size={18} className="animate-spin" aria-hidden /> Finding…
            </>
          ) : (
            <>
              <Sparkles size={18} aria-hidden /> Find my medicines
            </>
          )}
        </button>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {!photos && (
          <p className="text-xs text-ink-500">Have a prescription photo? Send it to the supplier with your quote on WhatsApp.</p>
        )}
      </form>

      {asked && (
        <section className="mt-6 space-y-3" aria-live="polite" aria-label="Your medicine list">
          {notes.map((n) => (
            <NoteBox key={n.kind} note={n} />
          ))}
          {unreadable && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <strong>Couldn't read:</strong> {unreadable}
            </p>
          )}
          {drafts.length === 0 ? (
            <p className="card p-5 text-sm text-ink-600">
              I couldn't find any medicine names in that. Try saying or typing just the names, for example “Dolo 650, Pan 40”.
            </p>
          ) : (
            <>
              <h2 className="pt-2 text-lg font-semibold text-ink-900">Check your list</h2>
              {drafts.map((d) => (
                <DraftCard key={d.key} d={d} onChange={(p) => update(d.key, p)} onRemove={() => remove(d.key)} />
              ))}
            </>
          )}

          <AddAnother busy={ask.isPending} onAdd={(t) => run(t, null, true)} />

          {drafts.length > 0 && (
            <div className="sticky bottom-3 z-10 rounded-2xl bg-white/95 p-3 shadow-pop ring-1 ring-ink-200 backdrop-blur">
              {undecided > 0 && (
                <p className="mb-2 text-sm text-amber-800">
                  Choose a product for {undecided} {undecided === 1 ? "medicine" : "medicines"}, or remove {undecided === 1 ? "it" : "them"}.
                </p>
              )}
              {full && <p className="mb-2 text-sm text-red-700">Your quote list is full. Remove something from it first.</p>}
              <button type="button" className="btn btn-primary btn-lg w-full" disabled={undecided > 0} onClick={confirm}>
                <ClipboardList size={18} aria-hidden /> Add {drafts.length} to my quote list
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function mergeNotes(a: Note[], b: Note[]): Note[] {
  const out = [...a];
  for (const n of b) if (!out.some((x) => x.kind === n.kind)) out.push(n);
  return out;
}

function DraftCard({ d, onChange, onRemove }: { d: Draft; onChange: (p: Partial<Draft>) => void; onRemove: () => void }) {
  const chosen = d.options.find((o) => o.slug === d.choice);
  const pill = chosen ? isPill(chosen) : d.options.length ? isPill(d.options[0]) : true;
  const pick = useMutation({
    mutationFn: (slug: string) => api.get<Envelope<Product[]>>(`/api/v1/products?slugs=${encodeURIComponent(slug)}`),
    onSuccess: (res) => {
      const p = res.data[0];
      if (p) onChange({ options: [p], choice: p.slug, match: "brand", unclear: undefined, didYouMean: [] });
    },
  });
  const name = `med-${d.key}`;
  return (
    <div className={`card p-4 sm:p-5 ${d.choice === "" ? "ring-2 ring-amber-300" : ""}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink-900">{d.read}</p>
          {d.asWritten && d.asWritten.toLowerCase() !== d.read.toLowerCase() && <p className="text-xs text-ink-500">Heard / written as “{d.asWritten}”</p>}
        </div>
        <button type="button" onClick={onRemove} className="icon-btn h-9 w-9 shrink-0 text-ink-500 hover:text-red-700" aria-label={`Remove ${d.read}`}>
          <Trash2 size={17} aria-hidden />
        </button>
      </div>

      {!d.confident && d.match !== "none" && (
        <p className="mt-2 flex gap-1.5 text-sm text-amber-800">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          Please check this one{d.unclear ? `: ${d.unclear}` : "."}
        </p>
      )}

      {d.options.length > 0 && (
        <fieldset className="mt-3">
          <legend className="mb-1 text-sm text-ink-600">
            {d.options.length === 1 ? "Found in the catalogue:" : d.match === "brand" ? "Which one do you need?" : "Products with this composition and strength. Which one?"}
          </legend>
          <div className="space-y-1.5">
            {d.options.map((p) => (
              <label
                key={p.slug}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 ${d.choice === p.slug ? "border-brand-500 bg-brand-50/60" : "border-ink-200 hover:bg-ink-50"}`}
              >
                <input type="radio" name={name} checked={d.choice === p.slug} onChange={() => onChange({ choice: p.slug })} className="h-4 w-4 accent-brand-600" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink-900">{titleCase(p.name)}</span>
                  <span className="block text-xs text-ink-500">
                    {[p.genericName, p.strength, p.dosageForm?.toLowerCase(), p.manufacturer].filter(Boolean).join(" · ")}
                    {p.requiresPrescription && <span className="ml-1.5 whitespace-nowrap font-medium text-rx-700">{RX_TAG}</span>}
                  </span>
                </span>
                <Link to={productPath(p.slug)} className="shrink-0 text-xs text-brand-700 underline" onClick={(e) => e.stopPropagation()}>
                  Details
                </Link>
              </label>
            ))}
            <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm ${d.choice === AS_WRITTEN ? "border-brand-500 bg-brand-50/60" : "border-ink-200 hover:bg-ink-50"}`}>
              <input type="radio" name={name} checked={d.choice === AS_WRITTEN} onChange={() => onChange({ choice: AS_WRITTEN })} className="h-4 w-4 accent-brand-600" />
              <span className="text-ink-700">None of these: send “{d.read}” as written</span>
            </label>
          </div>
        </fieldset>
      )}

      {d.options.length === 0 && (
        <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          <p className="flex items-center gap-1.5">
            <SearchX size={16} className="shrink-0" aria-hidden />
            {d.unclear && d.confident ? d.unclear : "Not found in the catalogue under this name."} It will be sent as written, for the supplier to check.
          </p>
          {d.didYouMean.length > 0 && (
            <p className="mt-2 flex flex-wrap items-center gap-1.5">
              Did you mean
              {d.didYouMean.map((s) => (
                <button
                  key={s.slug}
                  type="button"
                  disabled={pick.isPending}
                  onClick={() => pick.mutate(s.slug)}
                  className="rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-sm font-medium text-ink-900 hover:bg-amber-100"
                >
                  {titleCase(s.name)}
                </button>
              ))}
              ?
            </p>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-700">
        <span>Quantity</span>
        <div className="flex items-center rounded-xl border border-ink-200">
          <button type="button" className="h-9 w-9 text-lg text-ink-700 disabled:opacity-40" aria-label="Less" disabled={d.qty <= 1} onClick={() => onChange({ qty: Math.max(1, d.qty - 1) })}>
            −
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            aria-label={`Quantity of ${d.read}`}
            className="h-9 w-14 border-x border-ink-200 text-center tabular outline-none"
            value={d.qty}
            onChange={(e) => onChange({ qty: Math.min(1000, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })}
          />
          <button type="button" className="h-9 w-9 text-lg text-ink-700" aria-label="More" onClick={() => onChange({ qty: Math.min(1000, d.qty + 1) })}>
            +
          </button>
        </div>
        {pill ? (
          <select className="h-9 rounded-xl border border-ink-200 bg-white px-2" aria-label="Unit" value={d.unit} onChange={(e) => onChange({ unit: e.target.value as Unit })}>
            <option value="strip">{d.qty === 1 ? "strip (10)" : "strips (10 each)"}</option>
            <option value="box">{d.qty === 1 ? "box (100)" : "boxes (100 each)"}</option>
            <option value="unit">{d.qty === 1 ? "tablet" : "tablets"}</option>
          </select>
        ) : (
          <span>{d.qty === 1 ? "pack" : "packs"}</span>
        )}
      </div>
    </div>
  );
}

function AddAnother({ busy, onAdd }: { busy: boolean; onAdd: (t: string) => void }) {
  const [t, setT] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!t.trim()) return;
        onAdd(t);
        setT("");
      }}
    >
      <input className="input h-11 flex-1" maxLength={300} placeholder="Add another medicine, e.g. Azithral 500" value={t} onChange={(e) => setT(e.target.value)} aria-label="Add another medicine" />
      <button type="submit" className="btn btn-secondary h-11" disabled={busy || !t.trim()}>
        <Plus size={16} aria-hidden /> Add
      </button>
    </form>
  );
}

function NoteBox({ note }: { note: Note }) {
  const clinical = note.kind === "clinical";
  const Icon = clinical ? Stethoscope : note.kind === "check" || note.kind === "controlled" ? AlertTriangle : Info;
  return (
    <div className={`flex gap-2.5 rounded-xl px-4 py-3 text-sm ${clinical ? "bg-blue-50 text-blue-900" : "bg-ink-50 text-ink-700"}`}>
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <p>
        {note.text}
        {clinical && (
          <>
            {" "}
            <Link to="/enquiry" className="font-medium underline">
              Send a question
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
