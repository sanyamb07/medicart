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

/** The browser's own language when offered, else English for its region, else English (US). */
export function defaultSpeechLang(): string {
  const nav = typeof navigator !== "undefined" ? navigator.language : "";
  if (SPEECH_LANGS.some((l) => l.code === nav)) return nav;
  const region = nav.split("-")[1]?.toUpperCase();
  const byRegion = SPEECH_LANGS.find((l) => l.code === `en-${region}`);
  return byRegion?.code ?? "en-US";
}

export type MicState = "idle" | "asking" | "listening" | "processing" | "blocked" | "error";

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

/**
 * useSpeech: tap to start; the browser asks for the microphone if it hasn't
 * yet; words appear while the buyer speaks; it stops after a pause or on tap
 * and hands over the whole transcript. Nothing is recorded or kept here.
 */
export function useSpeech(onFinal: (text: string) => void) {
  const [state, setState] = useState<MicState>("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<Recognition | null>(null);
  const finalText = useRef("");
  const failed = useRef(false);
  const cb = useRef(onFinal);
  useEffect(() => {
    cb.current = onFinal;
  }, [onFinal]);
  useEffect(() => () => rec.current?.abort(), []);

  const fail = useCallback((s: MicState, msg: string) => {
    failed.current = true;
    setError(msg);
    setState(s);
  }, []);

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
      rec.current?.abort();
      failed.current = false;
      setError("");
      setInterim("");
      setState("asking");
      const perm = await askMicrophone();
      if (perm === "blocked") return fail("blocked", "Microphone access is blocked for this site.");
      if (perm === "missing") return fail("error", "No microphone was found. Check it's connected, or type your medicines instead.");

      const r = new C();
      r.lang = lang;
      r.continuous = true; // a list takes a while to say; it stops after a pause or on tap
      r.interimResults = true;
      r.maxAlternatives = 1;
      finalText.current = "";
      r.onresult = (e) => {
        let live = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finalText.current += `${res[0].transcript} `;
          else live += res[0].transcript;
        }
        setInterim(`${finalText.current}${live}`.trim());
      };
      r.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") fail("blocked", "Microphone access is blocked for this site.");
        else {
          const msg = errorText(e.error);
          if (msg) fail("error", msg);
        }
      };
      r.onend = () => {
        rec.current = null;
        const t = finalText.current.trim();
        setInterim("");
        if (t) {
          setState("processing");
          cb.current(t);
        } else if (!failed.current) {
          fail("error", errorText("no-speech"));
        }
      };
      rec.current = r;
      try {
        r.start();
        setState("listening");
      } catch {
        fail("error", "Couldn't start the microphone. Try again, or type instead.");
      }
    },
    [fail],
  );

  const stop = useCallback(() => rec.current?.stop(), []);
  /** Back to idle (after the transcript has been handled, or to dismiss an error). */
  const reset = useCallback(() => {
    setState("idle");
    setError("");
  }, []);

  return { state, listening: state === "listening" || state === "asking", interim, error, start, stop, reset, supported: speechSupported() };
}

/** True when the text has Devanagari letters (Hindi recognition output). */
export const hasDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);
