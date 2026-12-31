import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "../../lib/analytics";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Loader2, Mic, RotateCcw, Send, Sparkles, Square, UserRound, X } from "lucide-react";
import { LogoMark } from "../Logo";
import { api, ApiError, type Envelope } from "../../lib/api";
import { trackContactLink } from "../../lib/visit";
import { OPEN_SUPPORT, channelHref, chatSession, useSupportConfig, type SupportReply } from "../../lib/support";
import { EnquiryStatusForm, SupportRequestForm } from "./SupportForms";
import { MatchPreview } from "./MatchPreview";
import { SpokenMatches, type SpokenItem } from "./SpokenMatches";
import { MicPanel } from "../MicPanel";
import { useAiEnabled } from "../../lib/ai";
import { isCounterHome } from "../../lib/homeVariant";
import { addVoice, speechLang, useSpeech, type Heard } from "../../lib/speech";
import type { Unit } from "../../lib/listCommands";
import type { Product } from "../../types";

type Msg = { id: number; role: "user" | "assistant"; text: string; reply?: SupportReply; spoken?: { heard: Heard; items: SpokenItem[] } };
type View = "chat" | "human" | "status" | "report";

const STORE = "otd-support-chat";
const MAX_KEPT = 40;
const MAX_CHARS = 500;

/** Medicines in spoken words, read as the other microphones read them; nothing when there are none or it can't be asked. */
async function spokenItems(heard: Heard): Promise<SpokenItem[]> {
  const form = new FormData();
  form.append("message", heard.text);
  addVoice(form, heard.text, heard);
  try {
    const res = await api.upload<Envelope<{ items: { read: string; qty: number; qtyUnit: Unit; unclear?: string; products: Product[] }[] }>>("/api/v1/ai/ask", form);
    return res.data.items.slice(0, 5).map((it) => ({
      read: it.read,
      qty: it.qty,
      unit: it.qtyUnit || "strip",
      note: it.unclear ?? "",
      products: it.products.slice(0, 3).map((p) => ({
        slug: p.slug,
        name: p.name,
        detail: [p.strength, p.dosageForm, p.manufacturer].filter(Boolean).join(" · "),
        rx: p.requiresPrescription,
      })),
    }));
  } catch {
    return []; // the chat's own answer still stands
  }
}

function load(): Msg[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(STORE) || "[]");
    return Array.isArray(v) ? v.slice(-MAX_KEPT) : [];
  } catch {
    return [];
  }
}

/** Pages with their own bar along the bottom of a phone screen: the floating button would cover it. */
// Form pages: the button stays round at every size so it covers no fields.
const FORM_PAGE = (path: string) => path === "/quote" || path === "/business-enquiry" || path === "/enquiry";
const BUSY_BOTTOM = (path: string) => path === "/ai" || path === "/quote" || path.startsWith("/products/");

/**
 * The counter home (Direction D) is dense with controls right up to the edge.
 * There the launcher gives way: while a link, button, field or the footer is
 * underneath it, it fades and lets taps through, and comes back once the spot
 * is clear. Keyboard focus always shows it. The header's "OneTrueDose AI"
 * button stays as the other way in.
 */
function useGiveWay(ref: React.RefObject<HTMLElement | null>, active: boolean) {
  const [covering, setCovering] = useState(false);
  useEffect(() => {
    if (!active) { setCovering(false); return; }
    let frame = 0;
    const check = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      // A 4 x 4 grid over the button (and 4 px beyond it), so edge-to-edge
      // controls are caught too.
      const points: [number, number][] = [];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
        points.push([r.left - 4 + ((r.width + 8) * (i + 0.5)) / 4, r.top - 4 + ((r.height + 8) * (j + 0.5)) / 4]);
      const under = points.some(([x, y]) =>
        document.elementsFromPoint(x, y).some((n) =>
          n !== el && !el.contains(n) && !n.closest("header, nav.fixed") &&
          (n.closest("footer") !== null || n.closest("a, button, input, select, textarea, label, [role=button]") !== null)));
      setCovering(under);
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(check); };
    queue();
    // Content arrives and moves (lists fill in, images load): check now and then too.
    const timer = window.setInterval(queue, 700);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [active, ref]);
  return covering;
}

export default function SupportChat() {
  const config = useSupportConfig();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("chat");
  const [allQuick, setAllQuick] = useState(false);
  const [messages, setMessages] = useState<Msg[]>(load);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [prefill, setPrefill] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const counterHome = location.pathname === "/" && isCounterHome();
  const givingWay = useGiveWay(buttonRef, counterHome && !open);
  const pending = useRef("");
  const [askSoon, setAskSoon] = useState(0);
  const nextId = useRef(messages.reduce((m, x) => Math.max(m, x.id), 0) + 1);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(messages.slice(-MAX_KEPT)));
    } catch {
      /* private mode: history lasts until the page closes */
    }
  }, [messages]);
  useEffect(() => {
    // A new chat opens at the welcome; a running one at the latest message.
    if (open && view === "chat") scrollRef.current?.scrollTo({ top: messages.length === 0 ? 0 : scrollRef.current.scrollHeight });
  }, [messages, open, view]);
  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent).detail as View | { message?: string } | undefined;
      const v = typeof d === "string" ? d : undefined;
      setView(v && ["chat", "human", "status", "report"].includes(v) ? v : "chat");
      setOpen(true);
      track("assistant_opened", { view: v ?? "chat" });
      if (d && typeof d === "object" && d.message) pending.current = d.message;
      setAskSoon((n) => n + 1);
    };
    window.addEventListener(OPEN_SUPPORT, onOpen);
    return () => window.removeEventListener(OPEN_SUPPORT, onOpen);
  }, []);
  // Spoken words wait in the box to be checked, as at the other microphones.
  const aiEnabled = useAiEnabled();
  const [said, setSaid] = useState<Heard | null>(null);
  const speech = useSpeech((heard) => {
    const text = heard.text.slice(0, MAX_CHARS);
    setInput(text);
    setSaid({ ...heard, text });
    speech.reset();
  });
  const { cancel: cancelMic, listening } = speech;
  useEffect(() => {
    if (!open || view !== "chat") cancelMic(); // never listening out of sight
  }, [open, view, cancelMic]);
  const close = useCallback(() => {
    setOpen(false);
    setView("chat");
    requestAnimationFrame(() => buttonRef.current?.focus());
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const last = [...messages].reverse().find((m) => m.reply?.article)?.reply?.article ?? "";

  async function send(text: string, quick = false) {
    const t = text.trim();
    if (!t || sending) return;
    const heard: Heard | null = said && !quick ? (said.text === t ? said : { text: t, alternatives: [], lang: said.lang }) : null;
    setSaid(null);
    if (listening) cancelMic();
    setMessages((m) => [...m, { id: nextId.current++, role: "user", text: t }]);
    setInput("");
    // A count and whether it was a suggested question: never the message.
    track("assistant_message_sent", { quick, turn: messages.filter((m) => m.role === "user").length + 1 });
    setSending(true);
    try {
      const res = await api.post<Envelope<SupportReply>>("/api/v1/support/chat", { message: t, last, session: chatSession(), quick });
      let reply = res.data;
      let spoken: Msg["spoken"];
      // The chat's own rules come first (symptoms, emergencies, questions).
      // Medicines, or words it could not place, get the voice reading.
      if (heard && aiEnabled && (reply.names?.length || !reply.answered)) {
        const items = await spokenItems(heard);
        const found = items.some((it) => it.products.length > 0);
        if (reply.names?.length ? items.length > 0 : found && items.some((it) => /\d/.test(it.read))) {
          spoken = { heard, items };
          if (!reply.answered)
            reply = { ...reply, answered: true, kind: "medicine_redirect", action: undefined, links: [], suggestions: [], text: "If you're asking for medicines, this is what I heard. Nothing is added: you choose each product yourself on the next screen." };
        }
      }
      setMessages((m) => [...m, { id: nextId.current++, role: "assistant", text: reply.text, reply, spoken }]);
    } catch (e) {
      const text =
        e instanceof ApiError && e.status === 429
          ? "You've sent a lot of messages. Please wait a little, or talk to our team directly."
          : "I can't answer right now. You can still reach our team directly.";
      setMessages((m) => [...m, { id: nextId.current++, role: "assistant", text, reply: { text, suggestions: [], links: [], answered: false, action: "human" } }]);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  // A question passed from another page (OPEN_SUPPORT with { message }).
  useEffect(() => {
    if (!pending.current) return;
    const m = pending.current;
    pending.current = "";
    void send(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askSoon]);

  function act(r: SupportReply) {
    if (r.action === "human" || r.action === "report" || r.action === "status") {
      setPrefill(r.prefill ?? "");
      setView(r.action);
    }
  }

  const summary = messages
    .filter((m) => m.role === "user")
    .slice(-5)
    .map((m) => `• ${m.text.slice(0, 160)}`)
    .join("\n");

  if (!config.data?.enabled) return null;
  const channels = config.data.channels;
  const hideButtonOnPhone = BUSY_BOTTOM(location.pathname);
  const round = FORM_PAGE(location.pathname) || counterHome;

  return (
    <>
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => {
            setOpen(true);
            track("assistant_opened", { view: "launcher" });
          }}
          className={`fixed bottom-20 right-4 z-40 h-12 w-12 items-center justify-center gap-2 rounded-full bg-brand-700 px-0 text-sm ${round ? "" : "md:w-auto md:px-4"} font-semibold text-white shadow-pop hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 md:bottom-6 md:right-6 ${hideButtonOnPhone ? "hidden md:inline-flex" : "inline-flex"} ${counterHome ? `transition-opacity duration-150 ${givingWay ? "pointer-events-none opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100" : "opacity-100"}` : ""}`}
          style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
          aria-haspopup="dialog"
          title={round ? "Ask OneTrueDose AI" : undefined}
        >
          {/* The same sparkle as "OneTrueDose AI" in the header menu. */}
          <Sparkles size={18} aria-hidden />
          {/* Phones: a round button that leaves the products visible; the
              name stays for screen readers. */}
          <span className={round ? "sr-only" : "sr-only md:not-sr-only"}>Ask OneTrueDose AI</span>
        </button>
      )}
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="OneTrueDose AI assistant"
          className="fixed inset-0 z-50 flex flex-col bg-white md:inset-auto md:bottom-6 md:right-6 md:h-[min(80vh,620px)] md:w-[400px] md:rounded-2xl md:border md:border-ink-200 md:shadow-pop"
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-brand-950 bg-brand-900 px-3 py-2.5 text-white md:rounded-t-2xl" style={{ paddingTop: "max(0.625rem, env(safe-area-inset-top))" }}>
            {view !== "chat" ? (
              <button type="button" onClick={() => setView("chat")} className="icon-btn h-9 w-9 text-white hover:bg-white/10 hover:text-white" aria-label="Back to chat">
                <ArrowLeft size={18} />
              </button>
            ) : (
              <span className="grid h-9 w-9 place-items-center" aria-hidden>
                <LogoMark size={32} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">
                {view === "human" ? "Talk to a human" : view === "status" ? "Check enquiry status" : view === "report" ? "Report a concern" : "OneTrueDose AI"}
              </p>
              <p className="text-[11px] leading-tight text-brand-100">Automatic assistant, not a doctor · nobody from our team is in this chat</p>
            </div>
            {view === "chat" && messages.length > 0 && (
              <button type="button" onClick={() => setMessages([])} className="icon-btn h-9 w-9 text-white hover:bg-white/10 hover:text-white" aria-label="Clear this chat" title="Clear this chat">
                <RotateCcw size={16} />
              </button>
            )}
            <button type="button" onClick={close} className="icon-btn h-9 w-9 text-white hover:bg-white/10 hover:text-white" aria-label="Close chat">
              <X size={18} />
            </button>
          </div>

          {view === "chat" ? (
            <>
              <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-ink-50 px-3 py-3" aria-live="polite" aria-relevant="additions">
                <Bubble role="assistant">
                  <p className="whitespace-pre-line">{config.data.welcome}</p>
                  <p className="mt-1.5 text-xs text-ink-500">You can type{speech.supported ? " or speak" : ""} in English, Hindi or Hinglish. Answers are in English.</p>
                </Bubble>
                {messages.length === 0 && (
                  <div className="flex flex-wrap gap-1.5" aria-label="Suggested questions">
                    {(allQuick ? config.data.quickActions : config.data.quickActions.slice(0, 4)).map((q) => (
                      <button key={q} type="button" onClick={() => (q === "Talk to a human" ? setView("human") : send(q, true))} className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-left text-[13px] font-medium text-brand-800 hover:border-brand-400 hover:bg-brand-50">
                        {q}
                      </button>
                    ))}
                    <button type="button" onClick={() => setView("status")} className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-[13px] font-medium text-brand-800 hover:border-brand-400 hover:bg-brand-50">
                      Check my enquiry status
                    </button>
                    {!allQuick && config.data.quickActions.length > 4 && (
                      <button type="button" onClick={() => setAllQuick(true)} className="rounded-full px-3 py-1.5 text-[13px] font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline">
                        More questions
                      </button>
                    )}
                  </div>
                )}
                {messages.map((m) =>
                  m.role === "user" ? (
                    <Bubble key={m.id} role="user">
                      {m.text}
                    </Bubble>
                  ) : (
                    <Bubble key={m.id} role="assistant" unanswered={m.reply ? !m.reply.answered : false} urgent={m.reply?.kind === "emergency"}>
                      <p className="whitespace-pre-line">{m.text}</p>
                      {m.spoken && <SpokenMatches items={m.spoken.items} heard={m.spoken.heard} onGo={close} />}
                      {!m.spoken && m.reply?.names && m.reply.names.length > 0 && <MatchPreview names={m.reply.names} text={m.reply.prefill || m.reply.names.join(", ")} onGo={close} />}
                      {m.reply?.kind === "emergency" && (
                        // One button per market's emergency number; the text above names them too.
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {[["911", "US"], ["999", "UK"], ["000", "Australia"], ["112", "India & Europe"]].map(([n, where]) => (
                            <a key={n} href={`tel:${n}`} className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-2 text-sm font-bold text-white hover:bg-red-800">
                              Call {n} <span className="font-medium text-red-100">({where})</span>
                            </a>
                          ))}
                        </div>
                      )}
                      {m.reply?.kind === "health" && (
                        <p className="mt-2 border-t border-ink-100 pt-1.5 text-[11px] text-ink-500">General information only, not medical advice. I'm automatic, not a doctor or pharmacist.</p>
                      )}
                      {m.reply && (m.reply.links.length > 0 || m.reply.action) && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.reply.links.filter((l) => !(m.reply?.action === "status" && l.href === "/enquiry-status") && !(m.reply?.names?.length && l.href.startsWith("/ai?q="))).map((l) => (
                            <Link key={l.href} to={l.href} onClick={close} className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700">
                              {l.label}
                            </Link>
                          ))}
                          {(m.reply.action === "human" || m.reply.action === "status" || m.reply.action === "report") && (
                            <button type="button" onClick={() => act(m.reply!)} className="rounded-lg border border-brand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50">
                              {m.reply.action === "human" ? "Contact our team" : m.reply.action === "status" ? "Check enquiry status" : "Report a concern"}
                            </button>
                          )}
                        </div>
                      )}
                      {m.reply && m.reply.suggestions.length > 0 && m.id === messages[messages.length - 1]?.id && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-ink-100 pt-2" aria-label="Related questions">
                          {m.reply.suggestions.map((s) => (
                            <button key={s} type="button" onClick={() => send(s, true)} className="rounded-full bg-ink-100 px-2.5 py-1 text-left text-xs font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800">
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </Bubble>
                  ),
                )}
                {sending && (
                  <p className="flex items-center gap-1.5 text-xs text-ink-500" role="status">
                    <Loader2 size={14} className="animate-spin" aria-hidden /> Looking that up…
                  </p>
                )}
              </div>
              <div className="shrink-0 border-t border-ink-200 bg-white p-2.5" style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}>
                {(listening || speech.error) && (
                  <MicPanel speech={speech} hint="Listening… say your medicines or your question" className="mb-2 rounded-xl border border-ink-200 bg-ink-50 px-3 py-2.5 text-sm" />
                )}
                {said && !listening && (
                  <p role="status" className="mb-1.5 text-xs text-ink-700">
                    <strong className="font-semibold">Is this what you said?</strong> Correct any word, then send.
                  </p>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    send(input);
                  }}
                  className="flex items-end gap-2"
                >
                  <label htmlFor="support-input" className="sr-only">
                    Your question
                  </label>
                  <textarea
                    id="support-input"
                    rows={said ? 3 : 1}
                    ref={inputRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      if (!e.target.value) setSaid(null);
                      if (speech.error) speech.reset(); // typing instead
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        send(input);
                      }
                    }}
                    maxLength={MAX_CHARS}
                    placeholder="Medicines or a question…"
                    autoComplete="off"
                    className={`input flex-1 resize-none py-2.5 text-sm ${said ? "" : "h-11"}`}
                  />
                  {speech.supported && (
                    <button
                      type="button"
                      onClick={() => (listening ? speech.stop() : void speech.start(speechLang()))}
                      aria-label={listening ? "Stop listening" : "Speak your question or medicines"}
                      aria-pressed={listening}
                      title={listening ? "Stop listening" : "Speak"}
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
                        listening ? `${speech.hearing ? "animate-pulse " : ""}bg-red-600 text-white` : "text-brand-700 hover:bg-brand-50"
                      }`}
                    >
                      {listening ? <Square size={14} aria-hidden /> : <Mic size={18} aria-hidden />}
                    </button>
                  )}
                  <button type="submit" disabled={sending || listening || !input.trim()} className="btn btn-primary h-11 w-11 shrink-0 px-0" aria-label="Send">
                    <Send size={17} aria-hidden />
                  </button>
                </form>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-ink-500">
                  <span>{speech.supported ? "Say or type" : "Type"} medicines, a question, or how you feel.</span>
                  <button type="button" onClick={() => setView("human")} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                    <UserRound size={12} aria-hidden /> Talk to a human
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto px-4 py-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
              {view === "human" && (
                <>
                  {channels.length > 0 && (
                    <div className="mb-4 rounded-xl bg-ink-50 p-3 text-sm text-ink-700">
                      <p className="font-medium text-ink-900">Message us directly</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {channels.map((c) => (
                          <a
                            key={c.key}
                            href={channelHref(c, summary && c.key !== "whatsapp" ? `Hello, I need help with OneTrueDose.\n${summary}` : "Hello, I need help with OneTrueDose.")}
                            target={c.key === "whatsapp" ? "_blank" : undefined}
                            rel="noreferrer"
                            onClick={() => {
                              if (c.key !== "sms") trackContactLink(c.key);
                              api.post("/api/v1/support/events", { kind: "escalated", session: chatSession() }).catch(() => {});
                            }}
                            className="btn btn-secondary btn-sm"
                          >
                            {c.name}
                          </a>
                        ))}
                      </div>
                      <p className="mt-2 text-xs text-ink-500">Or leave your details below and the team will get back to you.</p>
                    </div>
                  )}
                  <SupportRequestForm kind="help" summary={summary || undefined} compact />
                </>
              )}
              {view === "status" && (
                <>
                  <p className="mb-3 text-sm text-ink-700">Enter the reference from your confirmation (QR-…) and the email or phone number you used, so that only you can see it.</p>
                  <EnquiryStatusForm initialReference={prefill} compact />
                </>
              )}
              {view === "report" && (
                <>
                  <p className="mb-3 text-sm text-ink-700">Tell us about suspicious or damaged packaging, incorrect product information, a suspected counterfeit or an incorrect quotation. Our team reviews every report.</p>
                  <SupportRequestForm kind="report" compact />
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Bubble({ role, unanswered, urgent, children }: { role: "user" | "assistant"; unanswered?: boolean; urgent?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex ${role === "user" ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
          role === "user"
            ? "rounded-br-sm bg-brand-700 text-white"
            : urgent
              ? "rounded-bl-sm border-2 border-red-300 bg-red-50 text-red-950"
              : unanswered
              ? "rounded-bl-sm border border-amber-200 bg-amber-50 text-ink-800"
              : "rounded-bl-sm border border-ink-200 bg-white text-ink-800"
        }`}
      >
        {role === "assistant" && <span className="sr-only">OneTrueDose AI: </span>}
        {children}
      </div>
    </div>
  );
}
