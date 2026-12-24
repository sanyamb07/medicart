// Medicines said in the assistant chat, read the way both other microphones
// are. Shown only, as in MatchPreview: choosing happens in the medicine finder.
import { Link } from "react-router-dom";
import { titleCase } from "../../lib/categories";
import { unitLabel, type Unit } from "../../lib/listCommands";
import type { Heard } from "../../lib/speech";

export interface SpokenItem {
  read: string;
  qty: number;
  unit: Unit;
  note: string;
  products: { slug: string; name: string; detail: string; rx: boolean }[];
}

export function SpokenMatches({ items, heard, onGo }: { items: SpokenItem[]; heard: Heard; onGo: () => void }) {
  return (
    <div className="mt-2 space-y-2" aria-label="Possible catalogue matches, not selected">
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-ink-200 bg-ink-50/60 p-2">
          <p className="text-xs font-semibold text-ink-700">
            “{it.read}”{" "}
            <span className="font-normal text-ink-500">
              · {it.qty} {unitLabel(it.unit, it.qty)}
              {it.products.length ? "" : " · not found in the catalogue"}
            </span>
          </p>
          {it.note && <p className="mt-0.5 text-xs text-amber-800">{it.note}</p>}
          <ul className="mt-1 space-y-0.5">
            {it.products.map((p) => (
              <li key={p.slug} className="text-xs text-ink-800">
                {titleCase(p.name)}
                {p.detail && <span className="text-ink-500"> · {p.detail}</span>}
                {p.rx && <span className="text-red-800"> · Rx</span>}
              </li>
            ))}
          </ul>
          {!it.products.length && !it.note && <p className="mt-0.5 text-[11px] text-ink-500">You can still send it as written: the supplier checks it by hand.</p>}
        </div>
      ))}
      <Link
        to={`/ai?q=${encodeURIComponent(heard.text)}&via=voice`}
        state={{ heard, checked: true }}
        onClick={onGo}
        className="flex w-full items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Review and choose
      </Link>
      <p className="text-[11px] text-ink-500">Nothing is added until you choose each product on the next screen.</p>
    </div>
  );
}
