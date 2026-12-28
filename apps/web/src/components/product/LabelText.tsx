import { useState } from "react";
import type { MedicineInfo } from "../../types";

// Label text arrives as plain paragraphs; " - " runs are list items and an
// "Ingredient: …" prefix (multi-ingredient products) is shown as a heading.
function Prose({ text }: { text: string }) {
  return (
    <div className="space-y-3">
      {text.split(/\n{2,}/).map((para, i) => {
        const m = para.match(/^([A-Z][A-Za-z0-9 ,'()-]{2,48}):\s+(.*)$/s);
        const label = m && !/\s(is|are|the|of)\s/i.test(m[1]) ? m[1] : null;
        const body = label ? m![2] : para;
        const parts = body.split(/\s+-\s+(?=\S)/);
        return (
          <div key={i}>
            {label && <p className="text-sm font-semibold text-ink-900">{label}</p>}
            {parts.length >= 3 ? (
              <>
                {parts[0] && <p>{parts[0]}</p>}
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {parts.slice(1).map((li, j) => (
                    <li key={j}>{li}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p>{body}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Long label sections start clamped so the page stays scannable.
export function Expandable({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 420;
  return (
    <div>
      <div className={long && !open ? "relative max-h-40 overflow-hidden" : ""}>
        <Prose text={text} />
        {long && !open && <div aria-hidden className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white" />}
      </div>
      {long && (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="tap mt-2 text-sm font-semibold text-brand-700 hover:underline">
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}

/** The quoted label sections of a medicine, collapsed until asked for. */
export function LabelText({ info, uses = info.uses }: { info: MedicineInfo; uses?: string | null }) {
  const label = [
    { title: "Uses", text: uses },
    { title: "How it works", text: info.mechanismOfAction },
    { title: "Precautions", text: info.precautions },
    { title: "Side effects", text: info.sideEffects },
    { title: "Who should not use it", text: info.contraindications },
  ].filter((l): l is { title: string; text: string } => !!l.text);
  if (label.length === 0) return null;
  return (
    <details>
      <summary className="cursor-pointer font-semibold text-brand-700 hover:underline">Read the detailed label text</summary>
      <div className="mt-4 space-y-5">
        {label.map((l) => (
          <div key={l.title}>
            <p className="font-semibold text-ink-900">{l.title}</p>
            <div className="mt-1">
              <Expandable text={l.text} />
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
