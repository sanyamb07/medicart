import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { makerPath } from "../lib/paths";
import type { MakerSummary } from "../types";

// Words that say nothing about which company it is.
const FILLER = new Set(["pharma", "pharmaceuticals", "pharmaceutical", "healthcare", "health", "care", "laboratories", "labs", "india", "ltd", "limited", "pvt", "and", "&", "the", "remedies", "industries"]);

/** Two letters for a company, from its distinctive words: "Sun Pharmaceutical Industries" → "SU", "Dr. Reddy's" → "DR". */
function makerInitials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const own = words.filter((w) => !FILLER.has(w.toLowerCase()));
  const pick = own.length ? own : words;
  if (pick.length >= 2) return (pick[0][0] + pick[1][0]).toUpperCase();
  return (pick[0] ?? "?").slice(0, 2).toUpperCase();
}

/** A neutral monogram: no logos, since we hold none of the companies' marks. */
export function MakerMonogram({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-12 w-12 text-base rounded-xl" : "h-10 w-10 text-sm rounded-lg";
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center border border-brand-100 bg-brand-50 font-display font-bold tracking-tight text-brand-800 ${box}`}>
      {makerInitials(name)}
    </span>
  );
}

export function MakerTile({ maker }: { maker: MakerSummary }) {
  return (
    <Link
      to={makerPath(maker.slug)}
      className="group flex h-full items-center gap-3 rounded-2xl border border-ink-200/80 bg-white p-3.5 shadow-card transition-[box-shadow,border-color] hover:border-brand-200 hover:shadow-cardHover focus-visible:ring-2 focus-visible:ring-brand-600 sm:p-4"
    >
      <MakerMonogram name={maker.name} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-[15px] font-semibold leading-snug text-ink-900">
          {maker.name}
        </span>
        <span className="mt-0.5 block text-[13px] text-ink-500 tabular">
          {maker.products.toLocaleString("en-US")} {maker.products === 1 ? "product" : "products"}
        </span>
      </span>
      <ArrowRight size={16} className="shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700 motion-reduce:transition-none" aria-hidden />
    </Link>
  );
}

export function MakerTileSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-ink-200/80 bg-white p-4">
      <div className="skeleton h-10 w-10 rounded-lg" />
      <div className="flex-1">
        <div className="skeleton h-4 w-2/3" />
        <div className="skeleton mt-2 h-3 w-1/3" />
      </div>
    </div>
  );
}
