import { micHelp, type useSpeech } from "../lib/speech";

/** What the microphone is doing, with pause, resume and cancel. Shared by the search box and the assistant chat. */
export function MicPanel({ speech, hint, className }: { speech: ReturnType<typeof useSpeech>; hint: string; className: string }) {
  return (
    <div role="status" className={className}>
      {speech.state === "asking" ? (
        <p className="font-medium text-ink-900">Allow the microphone when your browser asks.</p>
      ) : speech.state === "starting" ? (
        <p className="font-medium text-ink-900">Starting the microphone…</p>
      ) : speech.listening ? (
        <>
          <p className="max-h-32 overflow-y-auto font-medium text-ink-900">{speech.interim || (speech.state === "paused" ? "Paused" : hint)}</p>
          <p className="mt-0.5 text-xs text-ink-500">
            {speech.silent ? "I can't hear anything yet. Check your microphone or move closer." : "Tap the square when you're done. You'll check the words first."}
          </p>
          <div className="mt-1.5 flex gap-4 text-xs font-medium text-brand-700">
            <button type="button" className="min-h-8 hover:underline" onClick={speech.state === "paused" ? speech.resume : speech.pause}>
              {speech.state === "paused" ? "Resume" : "Pause"}
            </button>
            <button type="button" className="min-h-8 hover:underline" onClick={speech.cancel}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="font-medium text-red-700">{speech.error}</p>
          {speech.state === "blocked" && (
            <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-xs text-ink-600">
              {micHelp().map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ol>
          )}
          <button type="button" className="mt-2 text-xs font-medium text-brand-700 hover:underline" onClick={speech.reset}>
            Type instead
          </button>
        </>
      )}
    </div>
  );
}
