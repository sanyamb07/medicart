// Possible catalogue matches for medicine names typed in the assistant chat.
// Shown only: nothing can be selected or added here. Choosing happens in the
// medicine finder, which opens with the same text already looked up.
import { useQueries } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { api, type Envelope } from "../../lib/api";
import { titleCase } from "../../lib/categories";
import type { Product } from "../../types";

interface Candidates {
  query: string;
  state: "incomplete" | "exact" | "choose" | "none";
  items: { product: Product; method: string; confidence: number }[];
}

export function MatchPreview({ names, text, onGo }: { names: string[]; text: string; onGo: () => void }) {
  const results = useQueries({
    queries: names.map((n) => ({
      queryKey: ["assistant-match", n],
      queryFn: ({ signal }: { signal: AbortSignal }) => api.get<Envelope<Candidates>>(`/api/v1/ai/match?q=${encodeURIComponent(n)}`, signal),
      staleTime: 60_000,
      retry: 0,
    })),
  });
  return (
    <div className="mt-2 space-y-2" aria-label="Possible catalogue matches, not selected">
      {names.map((n, i) => {
        const r = results[i];
        const items = r.data?.data.items.slice(0, 3) ?? [];
        return (
          <div key={n} className="rounded-xl border border-ink-200 bg-ink-50/60 p-2">
            <p className="text-xs font-semibold text-ink-700">
              “{n}” <span className="font-normal text-ink-500">· {r.isLoading ? "looking up…" : items.length ? (items.length === 1 ? "possible match" : `${items.length} possible matches`) : "not found in the catalogue"}</span>
            </p>
            {r.isLoading && <Loader2 size={14} className="mt-1 animate-spin text-ink-400" aria-hidden />}
            {items.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {items.map((c) => (
                  <li key={c.product.slug} className="text-xs text-ink-800">
                    {titleCase(c.product.name)}
                    <span className="text-ink-500">
                      {[c.product.strength, c.product.dosageForm, c.product.manufacturer].filter(Boolean).length ? " · " + [c.product.strength, c.product.dosageForm, c.product.manufacturer].filter(Boolean).join(" · ") : ""}
                    </span>
                    {c.product.requiresPrescription && <span className="text-red-800"> · Rx</span>}
                  </li>
                ))}
              </ul>
            )}
            {!r.isLoading && !items.length && <p className="mt-0.5 text-[11px] text-ink-500">You can still send it as written: the supplier checks it by hand.</p>}
          </div>
        );
      })}
      <Link to={`/ai?q=${encodeURIComponent(text)}`} onClick={onGo} className="flex w-full items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700">
        Review and choose
      </Link>
      <p className="text-[11px] text-ink-500">Nothing is added until you choose each product on the next screen.</p>
    </div>
  );
}
