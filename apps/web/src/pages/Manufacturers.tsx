import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { api, type Envelope } from "../lib/api";
import { makerPath } from "../lib/paths";
import { useNoIndex, useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";
import type { MakerSummary } from "../types";

export default function Manufacturers() {
  useSeo({
    title: "Medicine manufacturers and marketing companies",
    description: "Browse medicines by the company that markets them. Only companies confirmed for at least three listings are shown.",
    path: "/manufacturers",
    jsonLd: breadcrumbs([{ name: "Manufacturers" }]),
  });
  const { data, isLoading } = useQuery({
    queryKey: ["makers"],
    queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"),
    staleTime: 5 * 60_000,
  });
  useNoIndex(data?.data.length === 0); // nothing to list yet
  return (
    <div className="page max-w-4xl py-8">
      <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">Manufacturers</h1>
      <p className="mt-1 text-ink-500">
        Companies whose name we have confirmed on their own listings. Many products do not have a confirmed company yet.
      </p>
      <ul className="mt-6 divide-y divide-ink-200 overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
        {isLoading && <li className="p-4 text-ink-500">Loading…</li>}
        {(data?.data ?? []).map((m) => (
          <li key={m.slug}>
            <Link to={makerPath(m.slug)} className="flex items-center gap-4 p-4 hover:bg-ink-50">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink-900">{m.name}</span>
                <span className="block text-sm text-ink-500">{m.products.toLocaleString("en-IN")} products</span>
              </span>
              <ChevronRight size={18} className="text-ink-300" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
