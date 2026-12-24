import { useCallback, useEffect, useRef, useState } from "react";

// Speech to text with the browser's own speech recognition (Web Speech API):
// free, and no audio reaches OneTrueDose or is kept by it. Chrome and Edge
// send the audio to their maker's speech service to turn it into text;
// Safari uses Apple's. Firefox has none, so typing is always the fallback.
// The site's Permissions-Policy must allow microphone=(self).

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0: { transcript: string };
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
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const speechSupported = () => !!ctor();

/** Languages offered. English (India) also copes with Hindi-English mixed speech best for brand names. */
export const SPEECH_LANGS = [
  { code: "en-IN", label: "English (India)" },
  { code: "hi-IN", label: "हिन्दी / Hindi" },
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-AU", label: "English (Australia)" },
  { code: "en-SG", label: "English (Singapore)" },
] as const;

/**
 * The browser's own language when offered, else English for its region, else
 * English (US). Most phones sold in India are set to US English, which hears
 * Indian speakers and brand names badly, so there the clock decides.
 */
export function defaultSpeechLang(): string {
  const nav = typeof navigator !== "undefined" ? navigator.language : "";
  const zone = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";
  if (/^hi\b/i.test(nav)) return "hi-IN";
  if (/^en(-US)?$/i.test(nav) && /^Asia\/(Kolkata|Calcutta)$/.test(zone)) return "en-IN";
  if (SPEECH_LANGS.some((l) => l.code === nav)) return nav;
  const region = nav.split("-")[1]?.toUpperCase();
  const byRegion = SPEECH_LANGS.find((l) => l.code === `en-${region}`);
  return byRegion?.code ?? "en-US";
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

export type MicState = "idle" | "asking" | "starting" | "listening" | "processing" | "blocked" | "error";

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

/**
 * Everything heard in one recognition session, read afresh from all its
 * results. Chrome on Android sends "Dolo", "Dolo 650", "Dolo 650 two strips"
 * as three finished results: there, a result that repeats the one before it
 * and goes on replaces it.
 */
function transcript(results: ArrayLike<RecognitionResult>): string {
  const parts: string[] = [];
  const android = isAndroid();
  for (let i = 0; i < results.length; i++) {
    const t = results[i][0].transcript.trim();
    if (!t) continue;
    const last = parts[parts.length - 1];
    if (android && last && `${plain(t)} `.startsWith(`${plain(last)} `)) parts[parts.length - 1] = t;
    else parts.push(t);
  }
  return parts.join(" ");
}

const PAUSE_MS = 5_000; // silence after some words: the buyer has finished
const NOTHING_MS = 15_000; // nothing said at all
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
  before: string;
  now: string;
  retries: number;
  stopping: boolean;
  quiet?: number;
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
export function useSpeech(onFinal: (text: string) => void) {
  const [state, setState] = useState<MicState>("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const run = useRef<Run | null>(null);
  const cb = useRef(onFinal);
  useEffect(() => {
    cb.current = onFinal;
  }, [onFinal]);

  /** Ends the current run, if any; its late events are then ignored. */
  const drop = useCallback(() => {
    const r = run.current;
    run.current = null;
    if (!r) return;
    window.clearTimeout(r.quiet);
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
      const words = () => `${me.before} ${me.now}`.trim();
      const me: Run = {
        rec: null,
        before: "",
        now: "",
        retries: 0,
        stopping: false,
        finish: () => {
          if (run.current !== me) return;
          const t = words();
          if (!t) return fail("error", errorText("no-speech"));
          drop();
          setInterim("");
          setState("processing");
          cb.current(t);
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

      const waitForQuiet = () => {
        window.clearTimeout(me.quiet);
        me.quiet = window.setTimeout(me.finish, words() ? PAUSE_MS : NOTHING_MS);
      };

      const listen = () => {
        const r = new C();
        let problem = "";
        r.lang = lang;
        r.continuous = true;
        r.interimResults = true;
        r.maxAlternatives = 1;
        r.onstart = () => {
          if (mine()) setState("listening"); // only now is anything heard
        };
        r.onresult = (e) => {
          if (!mine() || me.rec !== r) return;
          setState("listening");
          me.retries = 0;
          me.now = transcript(e.results);
          setInterim(words());
          if (!me.stopping) waitForQuiet();
        };
        r.onerror = (e) => {
          if (mine() && me.rec === r) problem = e.error;
        };
        r.onend = () => {
          if (!mine() || me.rec !== r) return;
          me.rec = null;
          // Words never marked final still count: the buyer saw them.
          me.before = words();
          me.now = "";
          if (problem === "not-allowed" || problem === "service-not-allowed") return fail("blocked", "Microphone access is blocked for this site.");
          if (me.stopping) return me.finish();
          if (problem && problem !== "no-speech") {
            const passing = problem === "aborted" || problem === "audio-capture";
            if (!passing || ++me.retries > MAX_RETRIES) {
              if (me.before) return me.finish();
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
      waitForQuiet();
      me.limit = window.setTimeout(me.finish, LIMIT_MS);
      listen();
    },
    [drop, fail],
  );

  const stop = useCallback(() => {
    const me = run.current;
    if (!me) return;
    if (!me.rec) {
      // Between sessions: use what was heard. Before the first one: just cancel.
      if (me.before) return me.finish();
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
  /** Back to idle (after the transcript has been handled, or to dismiss an error). */
  const reset = useCallback(() => {
    setState("idle");
    setError("");
  }, []);

  return {
    state,
    listening: state === "listening" || state === "asking" || state === "starting",
    interim,
    error,
    start,
    stop,
    reset,
    supported: speechSupported(),
  };
}

/** True when the text has Devanagari letters (Hindi recognition output). */
export const hasDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);
