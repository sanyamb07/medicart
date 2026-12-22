import { useCallback, useEffect, useRef, useState } from "react";

// Speech to text with the browser's own speech recognition (Web Speech API):
// free, no audio is uploaded to us or kept. Chrome and Edge send the audio to
// their maker's speech service to turn it into text; Safari uses Apple's.
// Firefox has none, so callers keep typing as the fallback.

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

/** Human-readable reason a recognition stopped with an error. */
function errorText(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access is blocked. Allow the microphone for this site in your browser settings, or type instead.";
    case "no-speech":
      return "I didn't hear anything. Tap the microphone and try again.";
    case "audio-capture":
      return "No microphone was found. Type your medicines instead.";
    case "network":
      return "Speech recognition needs an internet connection. Type your medicines instead.";
    case "aborted":
      return "";
    default:
      return "Speech recognition stopped. Tap the microphone to try again, or type instead.";
  }
}

/**
 * useSpeech listens once (until the speaker pauses or stop() is called) and
 * reports the text. onFinal gets the whole transcript when listening ends.
 */
export function useSpeech(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<Recognition | null>(null);
  const finalText = useRef("");
  const cb = useRef(onFinal);
  useEffect(() => {
    cb.current = onFinal;
  }, [onFinal]);
  useEffect(() => () => rec.current?.abort(), []);

  const start = useCallback((lang: string) => {
    const C = ctor();
    if (!C) {
      setError("Speech input isn't available in this browser. Try Chrome, Edge or Safari, or type instead.");
      return;
    }
    rec.current?.abort();
    const r = new C();
    r.lang = lang;
    r.continuous = true; // a list takes a while to say; it stops after a pause or on tap
    r.interimResults = true;
    r.maxAlternatives = 1;
    finalText.current = "";
    setInterim("");
    setError("");
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText.current += `${res[0].transcript} `;
        else live += res[0].transcript;
      }
      setInterim(`${finalText.current}${live}`.trim());
    };
    r.onerror = (e) => setError(errorText(e.error));
    r.onend = () => {
      setListening(false);
      rec.current = null;
      const t = finalText.current.trim();
      setInterim("");
      if (t) cb.current(t);
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setError("Couldn't start the microphone. Try again, or type instead.");
    }
  }, []);

  const stop = useCallback(() => rec.current?.stop(), []);

  return { listening, interim, error, start, stop, supported: speechSupported() };
}

/** True when the text has Devanagari letters (Hindi recognition output). */
export const hasDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);
