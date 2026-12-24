import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Envelope } from "./api";

// Speech to text with the browser's own speech recognition (Web Speech API):
// free, and no audio reaches OneTrueDose or is kept by it. Chrome and Edge
// send the audio to their maker's speech service to turn it into text;
// Safari uses Apple's. Firefox has none, so typing is always the fallback.
// The site's Permissions-Policy must allow microphone=(self).

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [guess: number]: { transcript: string };
}
interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  phrases?: unknown;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onsoundstart: (() => void) | null;
  onsoundend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const speechSupported = () => !!ctor();

/**
 * Languages offered. The accent matters: a service listening for US English
 * mishears British, Indian or Australian speakers more. French requests are
 * read by the API (services/api/internal/medai/french.go); to add a language,
 * add it here and there.
 */
export const SPEECH_LANGS = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-AU", label: "English (Australia)" },
  { code: "en-CA", label: "English (Canada)" },
  { code: "en-IN", label: "English (India)" },
  { code: "en-IE", label: "English (Ireland)" },
  { code: "en-NZ", label: "English (New Zealand)" },
  { code: "en-ZA", label: "English (South Africa)" },
  { code: "en-NG", label: "English (Nigeria)" },
  { code: "en-KE", label: "English (Kenya)" },
  { code: "en-GH", label: "English (Ghana)" },
  { code: "en-PH", label: "English (Philippines)" },
  { code: "en-SG", label: "English (Singapore)" },
  { code: "fr-FR", label: "Français (France)" },
  { code: "fr-CA", label: "Français (Canada)" },
  { code: "hi-IN", label: "हिन्दी / Hindi" },
] as const;

const offered = (code: string) => SPEECH_LANGS.some((l) => l.code === code);

// Where the clock says the buyer is. Phones everywhere are sold set to US
// English, so "en-US" alone says little about how its owner speaks.
const ZONES: [RegExp, string][] = [
  [/^Asia\/(Kolkata|Calcutta|Karachi|Dhaka|Colombo|Kathmandu)$/, "en-IN"],
  [/^Europe\/(London|Belfast|Jersey|Guernsey|Isle_of_Man)$/, "en-GB"],
  [/^Europe\/Dublin$/, "en-IE"],
  [/^Australia\//, "en-AU"],
  [/^Pacific\/(Auckland|Chatham)$/, "en-NZ"],
  [/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|St_Johns|Montreal|Moncton)$/, "en-CA"],
  [/^Africa\/Johannesburg$/, "en-ZA"],
  [/^Africa\/Lagos$/, "en-NG"],
  [/^Africa\/Nairobi$/, "en-KE"],
  [/^Africa\/Accra$/, "en-GH"],
  [/^Asia\/Manila$/, "en-PH"],
  [/^Asia\/Singapore$/, "en-SG"],
  [/^(Europe|Africa|Asia)\//, "en-GB"],
];

/**
 * The accent to listen for when none was chosen: the browser's language when
 * it says more than plain or US English, else where the buyer is. Nobody has
 * to choose; the menu is there for when the guess is wrong.
 */
export function defaultSpeechLang(): string {
  const nav = typeof navigator !== "undefined" ? navigator.language : "";
  const zone = typeof Intl !== "undefined" ? (Intl.DateTimeFormat().resolvedOptions().timeZone ?? "") : "";
  if (/^hi\b/i.test(nav)) return "hi-IN";
  if (/^fr\b/i.test(nav)) return /-CA$/i.test(nav) ? "fr-CA" : "fr-FR";
  if (nav !== "en-US" && offered(nav)) return nav;
  const here = ZONES.find(([re]) => re.test(zone))?.[1];
  // US English in, say, Germany is a choice; in London it is the factory setting.
  if (nav === "en-US" && here === "en-GB" && !/^Europe\/(London|Belfast|Jersey|Guernsey|Isle_of_Man)$/.test(zone)) return nav;
  return here ?? "en-US";
}

const LANG_KEY = "otd:speech-lang";

/** The language last chosen on this device, else the likely one. Used by every microphone. */
export function speechLang(): string {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (SPEECH_LANGS.some((l) => l.code === saved)) return saved!;
  } catch {
    // storage is off: nothing to remember
  }
  return defaultSpeechLang();
}
export function saveSpeechLang(code: string) {
  try {
    localStorage.setItem(LANG_KEY, code);
  } catch {
    // storage is off: it lasts for this page
  }
}

export type MicState = "idle" | "asking" | "starting" | "listening" | "paused" | "processing" | "blocked" | "error";

/** How to switch the microphone back on, for the browser in use. */
export function micHelp(): string[] {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document);
  if (ios)
    return [
      "Tap “aA” (or the page icon) next to the web address, then Website Settings.",
      "Set Microphone to Allow, then tap the microphone here again.",
      "Still blocked? Settings → Safari → Microphone → Allow, and check that Siri & Dictation is on.",
    ];
  if (/Android/.test(ua))
    return [
      "Tap the icon to the left of the web address, then Permissions.",
      "Turn Microphone on, then tap the microphone here again.",
      "Still blocked? Android Settings → Apps → your browser → Permissions → Microphone → Allow.",
    ];
  if (/Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua))
    return ["Safari menu → Settings for this website…", "Set Microphone to Allow, then click the microphone here again."];
  return [
    "Click the icon to the left of the web address (a padlock or sliders).",
    "Set Microphone to Allow, then click the microphone here again.",
    "Still blocked? Check that your computer lets the browser use the microphone (system privacy settings).",
  ];
}

/** Human-readable reason a recognition stopped with an error ("" = none to show). */
function errorText(code: string): string {
  switch (code) {
    case "no-speech":
      return "I didn't hear anything. Tap the microphone and speak a little closer, or type instead.";
    case "audio-capture":
      return "No working microphone was found. Check it's connected, or type your medicines instead.";
    case "network":
      return "Speech recognition needs an internet connection and the connection dropped. Your text is kept: try again or type instead.";
    case "language-not-supported":
      return "This browser can't recognise that language. Choose English, or type instead.";
    case "aborted":
      return "";
    default:
      return "Speech recognition stopped unexpectedly. Your text is kept: tap the microphone to try again, or type instead.";
  }
}

/** Asks the browser for the microphone (shows its "Allow" prompt the first time) and releases it at once. */
async function askMicrophone(): Promise<"granted" | "blocked" | "missing" | "unknown"> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return "unknown";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop()); // only permission; speech recognition opens its own
    return "granted";
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
    if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
    return "unknown";
  }
}

/** Already allowed? Then there is no prompt to show, and no need to open the microphone twice. */
async function microphoneAllowed(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state === "granted";
  } catch {
    return false; // older browsers can't say
  }
}

const isAndroid = () => typeof navigator !== "undefined" && /Android/.test(navigator.userAgent);
const plain = (s: string) => s.trim().toLowerCase();

/** How many ways of hearing the same words are asked for; the API tries them against the catalogue. */
const GUESSES = 5;

/**
 * Everything heard in one recognition session, read afresh from all its
 * results: the best guess first, then the service's other guesses. Chrome on
 * Android sends "Dolo", "Dolo 650", "Dolo 650 two strips" as three finished
 * results: there, a result that repeats the one before it and goes on
 * replaces it.
 */
function transcripts(results: ArrayLike<RecognitionResult>): string[] {
  const kept: RecognitionResult[] = [];
  const android = isAndroid();
  for (let i = 0; i < results.length; i++) {
    const t = plain(results[i][0].transcript);
    if (!t) continue;
    const last = kept[kept.length - 1];
    if (android && last && `${t} `.startsWith(`${plain(last[0].transcript)} `)) kept[kept.length - 1] = results[i];
    else kept.push(results[i]);
  }
  return Array.from({ length: GUESSES }, (_, g) => kept.map((r) => (r[g] ?? r[0]).transcript.trim()).join(" "));
}

/** What the buyer said: the words shown to them, and what else it may have been. */
export interface Heard {
  text: string;
  alternatives: string[];
  lang: string;
}

/** Adds to a /ai/ask form what came with spoken words: the language and, unless the buyer corrected the words, the other guesses. */
export function addVoice(form: FormData, text: string, heard: Heard) {
  // Counted separately in Staff Insights (how well spoken names match).
  form.append("source", "voice");
  form.append("lang", heard.lang);
  if (heard.text === text) heard.alternatives.slice(0, 4).forEach((a) => form.append("alt", a.slice(0, 2000)));
}

// Chrome and Edge (142 on) let a page say which words to expect. The names
// come from the live catalogue, so new products are included by themselves.
type PhraseCtor = new (phrase: string, boost: number) => unknown;
let phrases: Promise<unknown[]> | null = null;
// Most speech services still refuse them, which costs a restart: ask a browser once.
const NO_PHRASES_KEY = "otd_speech_no_hints";
let phrasesRefused = false;
const refusedBefore = () => {
  try {
    return localStorage.getItem(NO_PHRASES_KEY) === navigator.userAgent; // an updated browser is asked again
  } catch {
    return false;
  }
};
function refusePhrases() {
  phrasesRefused = true;
  try {
    localStorage.setItem(NO_PHRASES_KEY, navigator.userAgent);
  } catch {
    /* private browsing: asked again next visit */
  }
}
function expectedWords(): Promise<unknown[]> {
  const P = (window as unknown as { SpeechRecognitionPhrase?: PhraseCtor }).SpeechRecognitionPhrase;
  if (!P || phrasesRefused || refusedBefore()) return Promise.resolve([]);
  phrases ??= api
    .get<Envelope<string[]>>("/api/v1/ai/vocabulary")
    .then((r) => r.data.map((w) => new P(w, 2)))
    .catch(() => {
      phrases = null; // only a hint: listen without it, ask again next time
      return [];
    });
  return Promise.race([phrases, new Promise<unknown[]>((done) => setTimeout(() => done([]), 600))]);
}

const PAUSE_MS = 5_000; // silence after some words: the buyer has finished
const NOTHING_MS = 15_000; // nothing said at all
const SILENT_MS = 6_000; // listening, but no sound reaches the browser: say so
const LIMIT_MS = 120_000;
const RESTART_MS = 150;
const MAX_RETRIES = 3; // microphone busy or snatched away, in a row

// A browser listens for one microphone button at a time (the page can show
// two: the search box and the assistant). Starting one stops the other.
let stopOther: { owner: object; stop: () => void } | null = null;

/** One tap of the microphone. The browser may need several recognition sessions to cover it. */
interface Run {
  rec: Recognition | null;
  /** Words from sessions that have ended, and from the current one. */
  before: string[];
  now: string[];
  lang: string;
  paused: boolean;
  resume(): void;
  retries: number;
  stopping: boolean;
  quiet?: number;
  silent?: number;
  limit?: number;
  restart?: number;
  finish(): void;
}

/**
 * useSpeech: tap to start; the browser asks for the microphone if it hasn't
 * yet; words appear while the buyer speaks; it stops after a longer silence or
 * on tap and hands over the whole transcript. Browsers end recognition at
 * short pauses (phones after every phrase), so it is started again until then.
 * Nothing is recorded or kept here.
 */
export function useSpeech(onFinal: (heard: Heard) => void) {
  const [state, setState] = useState<MicState>("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  /** Sound is reaching the browser right now. */
  const [hearing, setHearing] = useState(false);
  /** Listening for a while and no sound at all. */
  const [silent, setSilent] = useState(false);
  const run = useRef<Run | null>(null);
  const cb = useRef(onFinal);
  useEffect(() => {
    cb.current = onFinal;
  }, [onFinal]);

  /** Ends the current run, if any; its late events are then ignored. */
  const drop = useCallback(() => {
    const r = run.current;
    run.current = null;
    setHearing(false);
    setSilent(false);
    if (!r) return;
    window.clearTimeout(r.quiet);
    window.clearTimeout(r.silent);
    window.clearTimeout(r.limit);
    window.clearTimeout(r.restart);
    r.rec?.abort();
  }, []);
  useEffect(() => drop, [drop]);

  const fail = useCallback(
    (s: MicState, msg: string) => {
      drop();
      setInterim("");
      setError(msg);
      setState(s);
    },
    [drop],
  );

  const start = useCallback(
    async (lang: string) => {
      const C = ctor();
      if (!C) {
        fail("error", "Speaking isn't available in this browser. Type your medicines below, or use Chrome, Edge or Safari to speak them.");
        return;
      }
      if (typeof window !== "undefined" && !window.isSecureContext) {
        fail("error", "The microphone only works on a secure (https) page. Type your medicines instead.");
        return;
      }
      if (stopOther && stopOther.owner !== run) stopOther.stop();
      drop();
      stopOther = {
        owner: run,
        stop: () => {
          if (!run.current) return;
          drop();
          setInterim("");
          setState("idle");
        },
      };
      const guess = (g: number) => `${me.before[g] ?? me.before[0] ?? ""} ${me.now[g] ?? me.now[0] ?? ""}`.trim();
      const words = () => guess(0);
      const me: Run = {
        rec: null,
        before: [],
        now: [],
        lang,
        paused: false,
        resume: () => undefined,
        retries: 0,
        stopping: false,
        finish: () => {
          if (run.current !== me) return;
          const t = words();
          if (!t) return fail("error", errorText("no-speech"));
          const alternatives = [...new Set(Array.from({ length: GUESSES }, (_, g) => guess(g)))].filter((a) => a !== t);
          drop();
          setInterim("");
          setState("processing");
          cb.current({ text: t, alternatives, lang: me.lang });
        },
      };
      run.current = me;
      const mine = () => run.current === me;
      setError("");
      setInterim("");
      setState("starting");
      if (!(await microphoneAllowed())) {
        if (!mine()) return;
        setState("asking");
        const perm = await askMicrophone();
        if (!mine()) return; // stopped, or left the page, while the browser was asking
        if (perm === "blocked") return fail("blocked", "Microphone access is blocked for this site.");
        if (perm === "missing") return fail("error", "No microphone was found. Check it's connected, or type your medicines instead.");
        setState("starting");
      }
      if (!mine()) return;
      const expected = await expectedWords();
      if (!mine()) return;

      const heardSound = () => {
        window.clearTimeout(me.silent);
        setSilent(false);
        setHearing(true);
      };
      const waitForQuiet = () => {
        window.clearTimeout(me.quiet);
        me.quiet = window.setTimeout(me.finish, words() ? PAUSE_MS : NOTHING_MS);
      };

      const listen = () => {
        const r = new C();
        let problem = "";
        r.lang = me.lang;
        r.continuous = true;
        r.interimResults = true;
        r.maxAlternatives = GUESSES;
        if (expected.length && !phrasesRefused) {
          try {
            r.phrases = expected;
          } catch {
            refusePhrases();
          }
        }
        r.onstart = () => {
          if (!mine()) return;
          setState("listening"); // only now is anything heard
          window.clearTimeout(me.silent);
          if (!words()) me.silent = window.setTimeout(() => mine() && setSilent(true), SILENT_MS);
        };
        r.onsoundstart = () => {
          if (mine() && me.rec === r) heardSound();
        };
        r.onsoundend = () => {
          if (mine() && me.rec === r) setHearing(false);
        };
        r.onresult = (e) => {
          if (!mine() || me.rec !== r) return;
          if (!me.paused) setState("listening");
          heardSound();
          me.retries = 0;
          me.now = transcripts(e.results);
          setInterim(words());
          if (!me.stopping && !me.paused) waitForQuiet();
        };
        r.onerror = (e) => {
          if (mine() && me.rec === r) problem = e.error;
        };
        r.onend = () => {
          if (!mine() || me.rec !== r) return;
          me.rec = null;
          // Words never marked final still count: the buyer saw them.
          me.before = words() ? Array.from({ length: GUESSES }, (_, g) => guess(g)) : [];
          me.now = [];
          setHearing(false);
          if (problem === "not-allowed" || problem === "service-not-allowed") return fail("blocked", "Microphone access is blocked for this site.");
          if (me.stopping) return me.finish();
          if (me.paused) return;
          if (problem === "phrases-not-supported" && !phrasesRefused) {
            refusePhrases(); // this browser's service takes no hints
            problem = "";
          }
          if (problem === "language-not-supported" && me.lang.startsWith("en-") && me.lang !== "en-US") {
            me.lang = me.lang === "en-GB" ? "en-US" : "en-GB"; // the nearest accent it does know
            problem = "";
          }
          if (problem && problem !== "no-speech") {
            const passing = problem === "aborted" || problem === "audio-capture";
            if (!passing || ++me.retries > MAX_RETRIES) {
              if (words()) return me.finish();
              return fail("error", errorText(problem) || errorText("unknown"));
            }
          }
          me.restart = window.setTimeout(listen, RESTART_MS * (1 + me.retries));
        };
        me.rec = r;
        try {
          r.start();
        } catch {
          me.rec = null;
          if (words()) return me.finish();
          fail("error", "Couldn't start the microphone. Try again, or type instead.");
        }
      };
      me.resume = () => {
        me.paused = false;
        setState("starting");
        waitForQuiet();
        window.clearTimeout(me.limit);
        me.limit = window.setTimeout(me.finish, LIMIT_MS);
        // Still closing after a quick pause and resume: onend starts it again.
        if (!me.rec) listen();
      };
      me.resume();
    },
    [drop, fail],
  );

  const stop = useCallback(() => {
    const me = run.current;
    if (!me) return;
    if (!me.rec) {
      // Between sessions: use what was heard. Before the first one: just cancel.
      if (me.before[0]) return me.finish();
      drop();
      setState("idle");
      return;
    }
    if (me.stopping) return me.finish();
    me.stopping = true;
    window.clearTimeout(me.quiet);
    me.quiet = window.setTimeout(me.finish, 1_500); // some browsers never say they ended
    me.rec.stop(); // the last words arrive before it ends
  }, [drop]);
  /** Stops listening but keeps the words; resume goes on from there. */
  const pause = useCallback(() => {
    const me = run.current;
    if (!me || me.stopping || me.paused) return;
    me.paused = true;
    for (const t of [me.quiet, me.limit, me.restart, me.silent]) window.clearTimeout(t);
    setHearing(false);
    setSilent(false);
    setState("paused");
    me.rec?.stop();
  }, []);
  const resume = useCallback(() => {
    if (run.current?.paused) run.current.resume();
  }, []);
  /** Stops and forgets what was said. */
  const cancel = useCallback(() => {
    drop();
    setInterim("");
    setState("idle");
  }, [drop]);
  /** Back to idle (after the transcript has been handled, or to dismiss an error). */
  const reset = useCallback(() => {
    setState("idle");
    setError("");
  }, []);

  return {
    state,
    listening: state === "listening" || state === "asking" || state === "starting" || state === "paused",
    hearing,
    silent,
    interim,
    error,
    start,
    stop,
    pause,
    resume,
    cancel,
    reset,
    supported: speechSupported(),
  };
}

/** True when the text has Devanagari letters (Hindi recognition output). */
export const hasDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);
