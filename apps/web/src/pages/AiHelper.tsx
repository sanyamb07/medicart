import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ClipboardList, FileText, ImageUp, Info, Keyboard, Loader2, Mic, MicOff, Pause, Pencil, SearchX, ShieldCheck, Sparkles, Square, Stethoscope, Trash2, X } from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import { AI_NAME, useAiStatus } from "../lib/ai";
import { packStep } from "../lib/bulk";
import { titleCase } from "../lib/categories";
import { productPath } from "../lib/paths";
import { quoteList, quoteOriginal, quoteRequests, quoteSource, type QuoteSource } from "../lib/quote";
import { useSeo } from "../lib/seo";
import { hasDevanagari, micHelp, saveSpeechLang, SPEECH_LANGS, speechLang, useSpeech, type Heard } from "../lib/speech";
import { parseCommand, unitLabel } from "../lib/listCommands";
import { QUOTES_ONLY, RX_TAG } from "../lib/features";
import { OPEN_SUPPORT, askAssistant, isAssistantQuestion } from "../lib/support";
import { MedicineAutocomplete } from "../components/MedicineAutocomplete";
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
  match: "brand" | "composition" | "possible" | "none";
  products: Product[];
  didYouMean?: Suggestion[];
  /** Server rule: "exact" only for brand + strength as written with one product. */
  confirm?: "exact" | "choose" | "incomplete" | "none";
  method?: string;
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
  confirm: NonNullable<AnswerItem["confirm"]>;
  /** How the chosen product was established: matched exactly, or selected by the buyer. */
  method?: "exact" | "selected";
  /** Earlier versions of this item the buyer corrected ("Dolo 650" → "Dolo 500"). */
  history: string[];
}

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,application/pdf";
const EXAMPLES = ["Dolo 650 two strips, Pan 40 five strips", "Paracetamol 500 mg x 3", "Glycomet 500 x 2"];
let seq = 0;

function toDraft(it: AnswerItem, history: string[] = []): Draft {
  // Ticked for the buyer only when the server says the one product is
  // exactly what they wrote (brand + strength). Everything else: they
  // choose, or keep their own words. A suggestion is never a selection.
  const confirm = it.confirm ?? (it.match === "none" ? "none" : "choose");
  const one = confirm === "exact" && it.products.length === 1;
  return {
    key: `d${++seq}`,
    read: it.read.replace(/ · /g, " "),
    asWritten: it.asWritten,
    confident: it.confident,
    unclear: it.unclear,
    match: it.match,
    options: it.products,
    choice: one ? it.products[0].slug : confirm === "none" ? AS_WRITTEN : "",
    qty: Math.max(1, it.qty || 1),
    unit: it.qtyUnit || "strip",
    didYouMean: it.didYouMean ?? [],
    confirm,
    method: one ? "exact" : undefined,
    history,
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
  const [lang, setLang] = useState(speechLang);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [unreadable, setUnreadable] = useState("");
  const [asked, setAsked] = useState(false);
  const [jump, setJump] = useState(0);

  const [review, setReview] = useState<Heard | null>(null);
  const ask = useMutation({
    mutationFn: (v: { text: string; file: File | null; append: boolean; replace?: string; voice?: Heard }) => {
      const form = new FormData();
      form.append("message", v.text.trim());
      // Counted separately in Staff Insights (how well spoken names match).
      if (v.voice) {
        form.append("source", "voice");
        form.append("lang", v.voice.lang);
        // The speech service's other guesses, but not once the buyer has corrected the words.
        if (v.voice.text === v.text) v.voice.alternatives.slice(0, 4).forEach((a) => form.append("alt", a.slice(0, 2000)));
      }
      if (v.file) form.append("file", v.file);
      return api.upload<Envelope<Answer>>("/api/v1/ai/ask", form);
    },
    onSuccess: (res, v) => {
      const a = res.data;
      if (v.voice) setReview(null); // kept after a lost connection, so trying again sends the same
      // A new request: bring the list into view (a phone would otherwise stay on the input).
      if (!v.append && !v.replace) setJump((n) => n + 1);
      // A correction keeps what the item was before, for the supplier and
      // staff, and can be undone.
      const old = v.replace ? draftsRef.current.find((x) => x.key === v.replace) : undefined;
      const history = old ? [...old.history, old.asWritten || old.read].slice(-5) : [];
      const next = a.items.map((it) => toDraft(it, history));
      const before = draftsRef.current;
      setDrafts((d) => (v.replace ? d.flatMap((x) => (x.key === v.replace ? next : [x])) : v.append ? [...d, ...next] : next));
      if (v.append || v.replace) {
        setReply(
          next.length
            ? {
                text: `${v.replace ? `Changed “${old?.read ?? ""}” to` : "Added"} ${next.map((n) => n.read).join(", ")}. ${
                  next.some((n) => n.choice === "") ? "Choose the product you mean below." : "Please check it in the list."
                }`,
                undo: v.replace ? before : undefined,
              }
            : { text: "I couldn't find a medicine name in that. Try just the name, for example “Azithral 500”." },
        );
      } else setReply(null);
      setNotes((n) => (v.append ? mergeNotes(n, a.notes) : a.notes));
      setUnreadable(a.unreadable ?? "");
      setAsked(true);
    },
  });
  const run = useCallback(
    (t: string, f: File | null, append = false, voice?: Heard) => {
      if (t.trim() || f) ask.mutate({ text: t, file: f, append, voice });
    },
    [ask],
  );

  // What was said waits in the box to be checked: the buyer can correct a
  // word before anything is looked up. Speaking again adds to the list already
  // there; it never wipes it.
  const hasList = useRef(false);
  const heard = useCallback((h: Heard) => {
    setSource("ai_voice");
    if (hasList.current && instructRef.current(h.text)) {
      micResetRef.current(); // "make Dolo three strips": done, and can be undone
      return;
    }
    setText(h.text);
    setReview(h);
    micResetRef.current();
  }, []);
  const speech = useSpeech(heard);
  useEffect(() => {
    hasList.current = drafts.length > 0;
  }, [drafts]);
  // The voice callback is created once; these refs give it the latest list.
  const instructRef = useRef<(t: string) => boolean>(() => false);
  const micResetRef = useRef<() => void>(() => undefined);
  // The transcript has been read: the microphone is ready again.
  const { state: micState, reset: micReset } = speech;
  useEffect(() => {
    if (micState === "processing" && !ask.isPending) micReset();
  }, [micState, ask.isPending, micReset]);
  useEffect(() => {
    instructRef.current = instruct;
    micResetRef.current = speech.reset;
  });
  const textArea = useRef<HTMLTextAreaElement>(null);
  const typeInstead = () => {
    speech.reset();
    textArea.current?.focus();
  };

  // From the search box microphone: /ai?q=...&via=voice brings the words here,
  // and again each time the buyer speaks there with this page open. Going
  // back to an earlier address is not speaking again.
  const { key: visit, state } = useLocation();
  const arrived = useNavigationType();
  const ranFor = useRef<string | null>(null);
  useEffect(() => {
    const q = params.get("q");
    if (!q || ranFor.current === visit) return;
    const first = ranFor.current === null;
    ranFor.current = visit;
    if (!first && arrived !== "PUSH") return;
    if (params.get("via") === "voice") {
      const said = (state as { heard?: Heard } | null)?.heard;
      return heard(said?.text === q ? said : { text: q, alternatives: [], lang: "" });
    }
    setText(q);
    run(q, null);
  }, [params, run, heard, visit, arrived, state]);

  const draftsRef = useRef<Draft[]>([]);
  const listTop = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!jump || !listTop.current) return;
    const el = listTop.current;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const frame = requestAnimationFrame(() => {
      // Just below the site's sticky header, whatever its height on this screen.
      const header = document.querySelector<HTMLElement>("header.sticky");
      const offset = (header?.offsetHeight ?? 0) + 12;
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset), behavior: reduce ? "auto" : "smooth" });
      el.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [jump]);
  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);
  const update = (key: string, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const remove = (key: string) => setDrafts((ds) => ds.filter((d) => d.key !== key));

  // Follow-up instructions ("make Dolo three strips", "remove Pan 40"): read
  // by rules, change only the item named, always say what changed (with
  // undo), and ask when the name fits more than one item.
  const [reply, setReply] = useState<{ text: string; undo?: Draft[]; ask?: { cmd: string; options: { key: string; label: string }[] } } | null>(null);
  const labelOf = (d: Draft) => {
    const p = d.options.find((o) => o.slug === d.choice);
    return p ? titleCase(p.name) : d.read;
  };
  const instruct = (text: string, only?: string): boolean => {
    const items = drafts.filter((d) => !only || d.key === only).map((d) => ({ key: d.key, label: labelOf(d), qty: d.qty, unit: d.unit }));
    const cmd = parseCommand(text, items);
    if (cmd.kind === "none") return false;
    if (cmd.kind === "ask") {
      setReply({ text: cmd.question, ask: cmd.options.length ? { cmd: text, options: items.filter((i) => cmd.options.includes(i.label)) } : undefined });
      return true;
    }
    const d = drafts.find((x) => x.key === cmd.key);
    if (!d) return false;
    const before = drafts;
    if (cmd.kind === "correct") {
      setReply({ text: `Looking up “${cmd.text}” in place of ${labelOf(d)}…` });
      ask.mutate({ text: cmd.text, file: null, append: true, replace: d.key });
      return true;
    }
    if (cmd.kind === "remove") {
      remove(d.key);
      setReply({ text: `Removed ${labelOf(d)}.`, undo: before });
    } else {
      const unit = cmd.unit ?? d.unit;
      const qty = Math.min(999, cmd.kind === "more" ? (unit === d.unit ? d.qty : 0) + cmd.qty : cmd.qty);
      update(d.key, { qty, unit });
      setReply({ text: `Updated ${labelOf(d)} to ${qty} ${unitLabel(unit, qty)}.`, undo: before });
    }
    return true;
  };

  const undecided = drafts.filter((d) => d.choice === "").length;
  const [full, setFull] = useState(false);
  const confirm = () => {
    let ok = true;
    for (const d of drafts) {
      const p = d.options.find((o) => o.slug === d.choice);
      if (p) {
        if (!quoteList.add(p, { asWritten: d.asWritten || d.read, method: d.method ?? "selected", history: d.history })) ok = false;
        else quoteList.setQty(p.slug, unitsFor(p, d.qty, d.unit));
      } else if (d.choice === AS_WRITTEN) {
        const label = d.unit === "box" ? " (boxes)" : d.unit === "unit" ? " (tablets)" : "";
        if (!quoteRequests.add(`${d.read}${label}`, d.qty, { asWritten: d.asWritten, history: d.history })) ok = false;
      }
    }
    quoteSource.set(file ? "ai_photo" : source);
    quoteOriginal.add(text);
    if (!ok) setFull(true);
    else navigate("/quote");
  };

  const error = ask.error instanceof ApiError ? ask.error.message : ask.error ? "Something went wrong. Please try again." : "";

  const busy = ask.isPending;
  const hasDrafts = drafts.length > 0;
  const micBusy = speech.listening;
  const submit = () => run(text, file, !!review && hasList.current, review ?? undefined);
  const talk = () => {
    setReview(null);
    void speech.start(lang);
  };
  return (
    <div className="page max-w-3xl py-6 sm:py-10">
      <header className="text-center sm:text-left">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-100">
          <Sparkles size={13} aria-hidden /> {AI_NAME}
        </p>
        <h1 className={hasDrafts ? "sr-only" : "mt-3 text-[1.75rem] font-bold leading-tight tracking-tight text-ink-900 sm:text-4xl"}>Find your medicines, effortlessly.</h1>
        <p className={hasDrafts ? "hidden" : "mx-auto mt-2 max-w-xl text-base leading-relaxed text-ink-600 sm:mx-0"}>
          Tell us what you need in your own words. {AI_NAME} organises it into a list you can check, then you request a quote.
        </p>
        <ol className={`mt-4 hidden flex-wrap gap-x-5 gap-y-1.5 text-sm text-ink-600 ${hasDrafts ? "" : "sm:flex"}`} aria-label="How it works">
          {["Speak or type", "Check the list", "Request a quote"].map((step, i) => (
            <li key={step} className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-[11px] font-semibold text-white">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </header>

      <form
        className="mt-6 overflow-hidden rounded-3xl border border-ink-200 bg-white shadow-sm focus-within:border-brand-300 focus-within:shadow-md transition-shadow"
        onSubmit={(e) => {
          e.preventDefault();
          // A question, not a medicine list: the assistant chat answers it.
          if (QUOTES_ONLY && !file && isAssistantQuestion(text)) {
            askAssistant(text.trim());
            return;
          }
          submit();
        }}
        aria-label="Your medicines"
      >
        {micBusy ? (
          <div className="flex min-h-44 flex-col items-center justify-center gap-3 bg-gradient-to-b from-red-50/60 to-white px-5 py-6 text-center" role="status" aria-live="polite">
            {speech.state === "asking" ? (
              <>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                  <Mic size={24} aria-hidden />
                </span>
                <p className="text-base font-semibold text-ink-900">Allow microphone access</p>
                <p className="max-w-sm text-sm text-ink-600">
                  Your browser will ask to use the microphone. Choose <strong>Allow</strong>: it's used only while you speak.
                </p>
              </>
            ) : speech.state === "starting" ? (
              <p className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Loader2 size={18} className="animate-spin" aria-hidden /> Starting the microphone…
              </p>
            ) : (
              <>
                <span className={`flex items-end gap-1 ${speech.hearing ? "text-red-600" : "text-ink-300"}`} aria-hidden>
                  {[0, 0.15, 0.3, 0.45, 0.6].map((d) => (
                    <span key={d} className="mic-bar" style={{ animationDelay: `${d}s`, animationPlayState: speech.hearing ? "running" : "paused" }} />
                  ))}
                </span>
                <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${speech.state === "paused" ? "text-ink-600" : "text-red-700"}`}>
                  <span className={`h-2 w-2 rounded-full ${speech.state === "paused" ? "bg-ink-400" : "bg-red-600"}`} aria-hidden /> {speech.state === "paused" ? "Paused" : "Listening"}
                </p>
                <p className={`max-w-lg text-lg leading-snug ${speech.interim ? "text-ink-900" : "text-ink-400"}`}>
                  {speech.interim || "Say your medicines, e.g. “Dolo 650 two strips, Pan 40 five strips”"}
                </p>
                {speech.silent && <p className="text-sm text-amber-800">I can't hear anything yet. Check your microphone or move closer.</p>}
                <div className="flex gap-2">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={speech.state === "paused" ? speech.resume : speech.pause}>
                    {speech.state === "paused" ? <Mic size={15} aria-hidden /> : <Pause size={15} aria-hidden />} {speech.state === "paused" ? "Resume" : "Pause"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={speech.cancel}>
                    <X size={15} aria-hidden /> Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <label className="block">
            <span className="sr-only">Type or say your medicines</span>
            <textarea
              ref={textArea}
              className={`block w-full resize-y ${hasDrafts ? "min-h-20" : "min-h-36"} border-0 bg-transparent px-5 pt-5 text-base leading-relaxed text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-0 sm:text-lg`}
              maxLength={2000}
              placeholder={"Type or say your medicines…\ne.g. Dolo 650 two strips, Pan 40 five strips"}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (!e.target.value) setSource("ai_text");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  submit();
                }
              }}
            />
          </label>
        )}

        {review && !micBusy && !ask.isPending && (
          <div role="status" className="mx-4 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-brand-200 bg-brand-50/60 px-4 py-3 text-sm text-ink-800">
            <p className="min-w-0 flex-1 basis-52">
              <strong className="font-semibold">Is this what you said?</strong> Correct any word above, then find your medicines.
            </p>
            <span className="flex gap-2">
              <button type="button" className="btn btn-secondary btn-sm" onClick={talk}>
                <Mic size={15} aria-hidden /> Say it again
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setReview(null);
                  setText("");
                }}
              >
                <X size={15} aria-hidden /> Clear
              </button>
            </span>
          </div>
        )}
        {(speech.state === "blocked" || speech.state === "error") && (
          <div role="alert" className="mx-4 mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p className="flex items-start gap-2 font-semibold">
              <MicOff size={17} className="mt-0.5 shrink-0" aria-hidden /> {speech.error}
            </p>
            {speech.state === "blocked" && (
              <>
                <p className="mt-1 text-amber-900">To speak your medicines, let this site use the microphone:</p>
                <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-amber-900">
                  {micHelp().map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ol>
              </>
            )}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {speech.supported && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => talk()}>
                  <Mic size={15} aria-hidden /> Try again
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={typeInstead}>
                <Keyboard size={15} aria-hidden /> Type instead
              </button>
            </div>
          </div>
        )}

        {hasDevanagari(text) && !micBusy && (
          <p className="px-5 pb-2 text-xs text-ink-600">Tip: brand names are found more reliably in English. Try English (India) if a medicine isn't found.</p>
        )}

        {file && (
          <div className="mx-4 mb-3 flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 px-3 py-2 text-sm">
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
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 bg-ink-50/50 px-3 py-3 sm:px-4">
          {speech.supported && (
            <>
              <button
                type="button"
                onClick={() => (micBusy ? speech.stop() : talk())}
                disabled={busy}
                className={`inline-flex h-12 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white shadow-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${
                  micBusy ? "mic-ring bg-red-600 hover:bg-red-700 focus-visible:outline-red-600" : "bg-brand-600 hover:bg-brand-700 focus-visible:outline-brand-600"
                }`}
                aria-label={micBusy ? "Stop listening" : "Speak your medicines"}
                aria-pressed={micBusy}
              >
                {micBusy ? <Square size={18} aria-hidden /> : <Mic size={20} aria-hidden />}
                {micBusy ? "Stop" : "Speak"}
              </button>
              <label className="inline-flex items-center">
                <span className="sr-only">Speech language</span>
                <select
                  className="h-10 rounded-full border border-ink-200 bg-white px-3 text-sm text-ink-700"
                  value={lang}
                  onChange={(e) => {
                    setLang(e.target.value);
                    saveSpeechLang(e.target.value);
                  }}
                  disabled={micBusy}
                >
                  {SPEECH_LANGS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {photos && (
            <>
              <input ref={fileInput} type="file" accept={ACCEPT} className="sr-only" id="ai-file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <label htmlFor="ai-file" className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 text-sm text-ink-700 hover:bg-ink-50" title="JPG, PNG, WebP or PDF, up to 8 MB. Read once and not stored.">
                <ImageUp size={16} aria-hidden /> Prescription
              </label>
            </>
          )}
          <button type="submit" className="btn btn-primary ml-auto h-12 w-full rounded-full px-6 sm:w-auto" disabled={busy || micBusy || (!text.trim() && !file)}>
            {busy ? (
              <>
                <Loader2 size={18} className="animate-spin" aria-hidden /> {speech.state === "processing" ? "Reading what you said…" : "Reading your list…"}
              </>
            ) : (
              <>
                <Sparkles size={18} aria-hidden /> Find my medicines
              </>
            )}
          </button>
        </div>
      </form>
      {QUOTES_ONLY && !hasDrafts && (
        <p className="mt-2 text-center text-xs text-ink-500 sm:text-left">
          A question about genuine medicines, privacy, your enquiry or how you feel?{" "}
          <button type="button" className="font-medium text-brand-700 underline underline-offset-2" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SUPPORT))}>
            Ask OneTrueDose AI
          </button>
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {error} Your text is kept, so you can try again.
        </p>
      )}

      {!text && !micBusy && !asked && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
          <span className="text-xs font-medium text-ink-500">Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              className="rounded-full border border-ink-200 bg-white px-3 py-1.5 text-sm text-ink-700 hover:border-brand-300 hover:bg-brand-50"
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

      <ul className={hasDrafts ? "hidden" : "mt-5 grid gap-2 text-xs text-ink-600 sm:grid-cols-3"}>
        <li className="flex items-start gap-1.5">
          <ShieldCheck size={15} className="mt-px shrink-0 text-brand-700" aria-hidden /> You check every medicine before anything is sent.
        </li>
        <li className="flex items-start gap-1.5">
          <Mic size={15} className="mt-px shrink-0 text-brand-700" aria-hidden /> Your browser turns speech into text (Chrome, Edge and Safari use their own speech service). We don't record or keep audio.
        </li>
        <li className="flex items-start gap-1.5">
          <Stethoscope size={15} className="mt-px shrink-0 text-brand-700" aria-hidden /> Prices come from the supplier. We don't give medical advice.
        </li>
      </ul>
      {!photos && !hasDrafts && <p className="mt-3 text-xs text-ink-500">Have a prescription? Send it to the supplier with your quote on WhatsApp.</p>}

      {asked && (
        <section className="mt-6 space-y-3" aria-live="polite" aria-label="Your medicine list">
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
              <h2 ref={listTop} tabIndex={-1} className="pt-2 text-lg font-semibold text-ink-900 outline-none">
                Check your list <span className="text-sm font-normal text-ink-500">· {drafts.length} {drafts.length === 1 ? "medicine" : "medicines"}</span>
              </h2>
              {(
                [
                  ["choose", "Needs clarification", "Possible matches only. Nothing here is selected until you choose."],
                  ["confirmed", "Your medicine list", "Medicines you selected, or that match exactly what you wrote."],
                  ["manual", "Not found in catalogue", "Kept exactly as you wrote them, for the supplier to check. Nothing is substituted."],
                ] as const
              ).map(([group, title, hint]) => {
                const inGroup = drafts.filter((d) => groupOf(d) === group);
                if (!inGroup.length) return null;
                return (
                  <section key={group} aria-label={title} className="space-y-3">
                    <h3 className={`pt-1 text-sm font-semibold uppercase tracking-wide ${STATUS[group].text}`}>
                      {title} <span className="font-normal text-ink-500">· {inGroup.length}</span>
                    </h3>
                    <p className="-mt-2 text-xs text-ink-500">{hint}</p>
                    {inGroup.map((d) => (
                      <DraftCard
                        key={d.key}
                        d={d}
                        busy={ask.isPending}
                        onChange={(p) => update(d.key, p)}
                        onRemove={() => {
                          const before = drafts;
                          remove(d.key);
                          setReply({ text: `Removed ${labelOf(d)}.`, undo: before });
                        }}
                        onEdit={(t) => {
                          setReply({ text: `Looking up “${t}” in place of “${d.read}”…` });
                          ask.mutate({ text: t, file: null, append: true, replace: d.key });
                        }}
                      />
                    ))}
                  </section>
                );
              })}
            </>
          )}

          {reply && (
            <div className="flex items-start gap-2 rounded-2xl border border-brand-100 bg-brand-50/70 px-4 py-3 text-sm text-ink-800" role="status" aria-live="polite">
              <Sparkles size={16} className="mt-0.5 shrink-0 text-brand-700" aria-hidden />
              <div className="min-w-0 flex-1">
                <p>{reply.text}</p>
                {reply.ask && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {reply.ask.options.map((o) => (
                      <button key={o.key} type="button" className="btn btn-sm btn-secondary" onClick={() => instruct(reply.ask!.cmd, o.key)}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {reply.undo && (
                <button
                  type="button"
                  className="shrink-0 text-sm font-medium text-brand-700 hover:underline"
                  onClick={() => {
                    setDrafts(reply.undo!);
                    setReply({ text: "Undone." });
                  }}
                >
                  Undo
                </button>
              )}
              <button type="button" className="icon-btn -my-1 h-8 w-8 shrink-0 text-ink-500" aria-label="Dismiss" onClick={() => setReply(null)}>
                <X size={15} aria-hidden />
              </button>
            </div>
          )}
          <AddAnother
            busy={ask.isPending}
            onSelect={(p, typed) => {
              setDrafts((ds) => [...ds, selectedDraft(p, typed)]);
              setReply({ text: `Added ${titleCase(p.name)} to your list, as you selected.` });
            }}
            onAdd={(t) => {
              if (instruct(t)) return;
              if (QUOTES_ONLY && isAssistantQuestion(t)) {
                askAssistant(t.trim());
                return;
              }
              setReply({ text: `Looking up “${t.trim()}”. Check it in the list when it appears.` });
              run(t, null, true);
            }}
          />
          <p className="-mt-1 text-xs text-ink-500">You can also type or say changes, like “make Dolo three strips” or “remove Pan 40”.</p>
          {notes.length > 0 && (
            <div className="space-y-2 pt-1">
              {notes.map((n) => (
                <NoteBox key={n.kind} note={n} />
              ))}
            </div>
          )}

          {drafts.length > 0 && (
            <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 rounded-2xl bg-white/95 p-3 shadow-pop ring-1 ring-ink-200 backdrop-blur md:bottom-3">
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

// The three groups of the list. "confirmed": a catalogue product the buyer
// selected or that matches exactly what they wrote; "choose": possible
// matches, nothing selected; "manual": not in the catalogue, kept as written.
type Group = "confirmed" | "choose" | "manual";
function groupOf(d: Draft): Group {
  if (d.options.some((o) => o.slug === d.choice)) return "confirmed";
  return d.choice === AS_WRITTEN ? "manual" : "choose";
}

const STATUS = {
  confirmed: { label: "In your list", dot: "bg-save-600", text: "text-save-700", edge: "border-l-save-600" },
  choose: { label: "Needs clarification", dot: "bg-amber-500", text: "text-amber-800", edge: "border-l-amber-400" },
  manual: { label: "Not found in catalogue", dot: "bg-ink-400", text: "text-ink-600", edge: "border-l-ink-300" },
} as const;

/** A product the buyer picked from the suggestions box: selected by them. */
function selectedDraft(p: Product, typed: string): Draft {
  return {
    key: `d${++seq}`,
    read: titleCase(p.name),
    asWritten: typed,
    confident: true,
    match: "brand",
    options: [p],
    choice: p.slug,
    qty: 1,
    unit: "strip",
    didYouMean: [],
    confirm: "choose",
    method: "selected",
    history: [],
  };
}

const productMeta = (p: Product) => [p.strength, p.dosageForm?.toLowerCase(), p.manufacturer].filter(Boolean).join(" · ");

function DraftCard({ d, busy, onChange, onRemove, onEdit }: { d: Draft; busy: boolean; onChange: (p: Partial<Draft>) => void; onRemove: () => void; onEdit: (text: string) => void }) {
  const chosen = d.options.find((o) => o.slug === d.choice);
  const group = groupOf(d);
  const status = STATUS[group];
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(d.read);
  const pill = chosen ? isPill(chosen) : d.options.length ? isPill(d.options[0]) : true;
  const pick = useMutation({
    mutationFn: (slug: string) => api.get<Envelope<Product[]>>(`/api/v1/products?slugs=${encodeURIComponent(slug)}`),
    onSuccess: (res) => {
      const p = res.data[0];
      if (p) onChange({ options: [p], choice: p.slug, match: "brand", unclear: undefined, didYouMean: [], method: "selected" });
    },
  });
  const title = chosen ? titleCase(chosen.name) : d.read;
  return (
    <div className={`card border-l-4 p-3.5 sm:p-5 ${status.edge}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <span className="sr-only">{status.label}: </span>
          {editing ? (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const t = draftName.trim();
                if (!t) return;
                setEditing(false);
                if (t !== d.read) onEdit(t);
              }}
            >
              <label className="min-w-0 flex-1 basis-48">
                <span className="sr-only">Medicine name and strength</span>
                <input autoFocus className="input h-10" maxLength={120} value={draftName} onChange={(e) => setDraftName(e.target.value)} />
              </label>
              <button type="submit" className="btn btn-primary btn-sm h-10" disabled={busy || !draftName.trim()}>
                Look up
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm h-10"
                onClick={() => {
                  setEditing(false);
                  setDraftName(d.read);
                }}
              >
                Cancel
              </button>
            </form>
          ) : (
            <p className="flex items-center gap-2 text-base font-semibold text-ink-900">
              <span className={`h-2 w-2 shrink-0 rounded-full ${status.dot}`} aria-hidden />
              {title}
            </p>
          )}
          {chosen && !editing && (
            <p className="text-xs text-ink-500">
              {productMeta(chosen)}
              {chosen.requiresPrescription && <span className="ml-1.5 whitespace-nowrap font-medium text-rx-700">{RX_TAG}</span>}
            </p>
          )}
          {d.asWritten && (chosen || d.asWritten.trim().toLowerCase() !== d.read.trim().toLowerCase()) && (
            <p className="mt-0.5 text-xs text-ink-500">
              {chosen ? (d.method === "exact" ? "Matches exactly what you wrote: " : "You selected this for ") : "You wrote: "}“{d.asWritten}”
            </p>
          )}
          {d.history.length > 0 && <p className="text-xs text-ink-400">Changed from: {d.history.map((h) => `“${h}”`).join(" → ")}</p>}
        </div>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="icon-btn h-9 w-9 shrink-0 text-ink-500 hover:text-ink-800" aria-label={`Edit name or strength of ${title}`}>
            <Pencil size={16} aria-hidden />
          </button>
        )}
        <button type="button" onClick={onRemove} className="icon-btn h-9 w-9 shrink-0 text-ink-500 hover:text-red-700" aria-label={`Remove ${title}`}>
          <Trash2 size={17} aria-hidden />
        </button>
      </div>

      {group === "choose" && d.confirm === "incomplete" && (
        <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          <p>{d.unclear || `“${d.read}” is too short to look up.`}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => setEditing(true)}>
              Type the full name
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange({ choice: AS_WRITTEN })}>
              Keep “{d.read}” as written
            </button>
          </div>
        </div>
      )}

      {group === "choose" && d.confirm !== "incomplete" && (
        <div className="mt-2">
          {(d.unclear || !d.confident) && (
            <p className="mb-2 flex gap-1.5 text-sm text-amber-800">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
              {d.unclear || "This was hard to read. Check it against your prescription or pack."}
            </p>
          )}
          {!(d.unclear || !d.confident) && (
            <p className="mb-1.5 text-sm text-ink-600">
              {d.options.length === 1 ? "Possible match. Select it only if it's the one you need:" : "Possible matches. Select the one you need:"}
            </p>
          )}
          <ul className="space-y-1.5">
            {d.options.map((p) => (
              <li key={p.slug} className="flex items-center gap-3 rounded-xl border border-ink-200 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-snug text-ink-900">{titleCase(p.name)}</span>
                  <span className="block text-xs leading-snug text-ink-500">
                    {productMeta(p)}
                    {p.requiresPrescription && <span className="ml-1.5 whitespace-nowrap font-medium text-rx-700">{RX_TAG}</span>}
                    <Link to={productPath(p.slug)} className="ml-1.5 whitespace-nowrap text-brand-700 underline">
                      Details
                    </Link>
                  </span>
                </span>
                <button type="button" className="btn btn-sm btn-secondary shrink-0" onClick={() => onChange({ choice: p.slug, method: "selected" })} aria-label={`Select ${titleCase(p.name)}`}>
                  Select
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="mt-2 text-sm font-medium text-ink-700 underline decoration-ink-300 underline-offset-2 hover:text-ink-900" onClick={() => onChange({ choice: AS_WRITTEN, method: undefined })}>
            None of these: keep “{d.read}” as written
          </button>
        </div>
      )}

      {group === "manual" && (
        <div className="mt-3 rounded-xl bg-ink-50 px-3 py-2.5 text-sm text-ink-700">
          <p className="flex items-start gap-1.5">
            <SearchX size={16} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              {d.unclear && d.options.length === 0 ? `${d.unclear} ` : d.options.length ? "You chose to keep your own words. " : "Not found in the catalogue under this name. "}
              It will be sent as “{d.read}” for the supplier to check.
            </span>
          </p>
          {d.didYouMean.length > 0 && (
            <div className="mt-2">
              <p className="text-xs text-ink-500">Possible match{d.didYouMean.length > 1 ? "es" : ""} (not selected):</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {d.didYouMean.map((s) => (
                  <button
                    key={s.slug}
                    type="button"
                    disabled={pick.isPending}
                    onClick={() => pick.mutate(s.slug)}
                    className="rounded-full border border-ink-300 bg-white px-2.5 py-1 text-sm font-medium text-ink-900 hover:bg-ink-100"
                    aria-label={`Select ${titleCase(s.name)} instead`}
                  >
                    {titleCase(s.name)} · Select
                  </button>
                ))}
              </div>
            </div>
          )}
          {d.options.length > 0 && (
            <button type="button" className="mt-2 text-sm font-medium text-brand-700 hover:underline" onClick={() => onChange({ choice: "" })}>
              Choose from the possible matches instead
            </button>
          )}
        </div>
      )}

      {d.confirm !== "incomplete" && (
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
              max={100_000}
              aria-label={`Quantity of ${d.read}`}
              className="h-9 w-14 border-x border-ink-200 text-center tabular outline-none"
              value={d.qty}
              onChange={(e) => onChange({ qty: Math.min(100_000, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })}
            />
            <button type="button" className="h-9 w-9 text-lg text-ink-700" aria-label="More" onClick={() => onChange({ qty: Math.min(100_000, d.qty + 1) })}>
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
          {chosen && (
            <button type="button" className="ml-auto text-sm font-medium text-brand-700 hover:underline" onClick={() => onChange({ choice: "", method: undefined })}>
              Change product
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// "Add a medicine or a change": catalogue suggestions while typing (select
// one to add it), or press Add to look up / apply exactly what was typed.
const COMMAND_START = /^\s*(make|change|set|update|put|remove|delete|drop|cancel|take|no\b|not\b|i meant|meant|sorry|\d+\s+more|add\s+\w+\s+more)/i;
function AddAnother({ busy, onAdd, onSelect }: { busy: boolean; onAdd: (t: string) => void; onSelect: (p: Product, typed: string) => void }) {
  return (
    <MedicineAutocomplete
      placeholder="Add a medicine or a change, e.g. Azithral 500 · make Pan 40 five strips"
      ariaLabel="Add a medicine or change the list"
      busy={busy}
      suggestFor={suggestPart}
      onSelect={onSelect}
      onSubmit={onAdd}
    />
  );
}
function suggestPart(t: string): string {
  if (COMMAND_START.test(t) || /\b(hatao|hata do|nikalo|kar do|kardo)\b/i.test(t)) return "";
  return t.replace(/^\s*add\s+/i, "");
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
