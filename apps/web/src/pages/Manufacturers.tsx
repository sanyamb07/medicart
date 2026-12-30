import { useMemo, useState } from "react";
import { IS_OTD } from "../lib/brand";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { Link } from "react-router-dom";
import { api, type Envelope } from "../lib/api";
import { useNoIndex, useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";
import type { MakerSummary } from "../types";
import { MakerTile, MakerTileSkeleton } from "../components/MakerTile";

type Sort = "products" | "name";

export default function Manufacturers() {
  useSeo({
    title: "Pharmaceutical Companies in India: Product Lists",
    description: "Pharmaceutical companies whose medicines are marketed in India, each with its listed products, compositions and strengths. For licensed trade buyers.",
    path: "/manufacturers",
    jsonLd: breadcrumbs([{ name: "Manufacturers" }]),
  });
  const { data, isLoading } = useQuery({
    queryKey: ["makers"],
    queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"),
    staleTime: 5 * 60_000,
  });
  useNoIndex(data?.data.length === 0); // nothing to list yet

  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("products");
  const all = useMemo(() => data?.data ?? [], [data]);
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = all.filter((m) => {
      const name = m.name.toLowerCase();
      return words.every((w) => name.includes(w));
    });
    return sort === "name" ? [...hit].sort((a, b) => a.name.localeCompare(b.name)) : hit;
  }, [all, q, sort]);
  const total = all.reduce((n, m) => n + m.products, 0);

  return (
    <div className="page py-8 sm:py-10">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
        <Link to="/" className="hover:text-ink-800">Home</Link>
        <span aria-hidden className="mx-1.5">/</span>
        <span className="text-ink-800">Manufacturers</span>
      </nav>
      <div className={`mt-3 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between ${IS_OTD ? "rounded-3xl bg-sage px-5 py-6 sm:px-8 sm:py-8" : ""}`}>
        <div className="max-w-2xl">
          <h1 className="font-display text-[1.75rem] font-bold leading-tight tracking-tight text-ink-900 [text-wrap:balance] sm:text-4xl">Pharmaceutical companies in India</h1>
          <p className="mt-2 text-ink-600">
            Manufacturers and marketing companies whose name we have confirmed on their own listings. Being named here is not a partnership or an
            endorsement, and many products do not have a confirmed company yet.
          </p>
          <p className="mt-2 text-sm">
            <Link to="/pharmaceutical-suppliers-india" className="inline-block py-1.5 font-semibold text-brand-700 hover:underline">
              How suppliers in India differ, and what to ask each one
            </Link>
          </p>
          {all.length > 0 && (
            <p className="mt-3 text-sm text-ink-600 tabular">
              <strong className="font-semibold text-ink-900">{all.length}</strong> companies ·{" "}
              <strong className="font-semibold text-ink-900">{total.toLocaleString("en-US")}</strong> listed products
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative block sm:w-72">
            <span className="sr-only">Filter manufacturers</span>
            <Search size={18} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by company name"
              className="input h-11 w-full ps-10 pe-10"
            />
            {q && (
              <button type="button" onClick={() => setQ("")} className="icon-btn absolute end-1 top-1/2 h-9 w-9 -translate-y-1/2" aria-label="Clear filter">
                <X size={16} aria-hidden />
              </button>
            )}
          </label>
          <div role="group" aria-label="Sort manufacturers" className="inline-flex h-11 rounded-xl border border-ink-200 bg-white p-1 text-sm font-medium">
            {(["products", "name"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sort === s}
                onClick={() => setSort(s)}
                className={`flex-1 rounded-lg px-3 whitespace-nowrap transition-colors ${sort === s ? "bg-brand-700 text-white" : "text-ink-600 hover:text-ink-900"}`}
              >
                {s === "products" ? "Most products" : "A–Z"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy={isLoading}>
        {isLoading && Array.from({ length: 12 }).map((_, i) => <li key={i}><MakerTileSkeleton /></li>)}
        {shown.map((m) => (
          <li key={m.slug}>
            <MakerTile maker={m} />
          </li>
        ))}
      </ul>
      {!isLoading && all.length > 0 && shown.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-ink-300 bg-white p-8 text-center">
          <p className="font-semibold text-ink-900">No company matches “{q}”</p>
          <p className="mt-1 text-sm text-ink-500">
            The medicine may still be listed without a confirmed company.{" "}
            <Link to={`/products?q=${encodeURIComponent(q)}`} className="font-semibold text-brand-700 underline underline-offset-2">
              Search products for “{q}”
            </Link>
          </p>
        </div>
      )}
      <p aria-live="polite" className="sr-only">
        {q ? `${shown.length} companies match` : ""}
      </p>
    </div>
  );
}
