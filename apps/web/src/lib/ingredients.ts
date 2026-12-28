// Ingredient pages: one page per main ingredient, listing every product that
// contains only that ingredient. The list is kept by hand (ingredients.json,
// also read by scripts/prerender.mjs). Medicines controlled in any market we
// serve do not belong on it: these pages are made to be found in search.
import list from "./ingredients.json";
import { api, type Envelope } from "./api";
import { compositionKey } from "./catalog";
import type { Product } from "../types";

export interface Ingredient {
  slug: string;
  name: string;
  /** Catalogue compositions that mean this ingredient alone, in lower case. */
  compositions: string[];
}

export const INGREDIENTS: Ingredient[] = list;
export const ingredientPath = (slug: string) => `/ingredients/${slug}`;

const byComposition = new Map(INGREDIENTS.flatMap((i) => i.compositions.map((c) => [compositionKey(c), i] as const)));

/** The ingredient page for a composition; none for combinations. */
export const ingredientOf = (generic: string | null | undefined): Ingredient | undefined => byComposition.get(compositionKey(generic));

/** Every listed product with this ingredient alone, by name. */
export async function ingredientProducts(i: Ingredient): Promise<Envelope<Product[]>> {
  const found = new Map<string, Product>();
  for (const c of i.compositions)
    for (let page = 1, pages = 1; page <= pages; page++) {
      const r = await api.get<Envelope<Product[]>>(`/api/v1/products?q=${encodeURIComponent(c)}&pageSize=100&page=${page}`);
      pages = Math.min(r.meta?.totalPages ?? 1, 10);
      for (const p of r.data) if (ingredientOf(p.genericName) === i && !p.controlled) found.set(p.id, p);
    }
  return { data: [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })) };
}

/** "20MG" and "20 mg" are one strength; null when the listing has none. */
export function strengthLabel(s: string | null): string | null {
  const t = s?.trim().replace(/(\d)\s*([a-z%])/gi, "$1 $2").replace(/\s+%/g, "%").toLowerCase().replace(/\biu\b/g, "IU").replace(/\bgm\b/g, "g");
  return t || null;
}

/** Orders strengths by amount: 500 mcg before 1 mg before 1 g. */
export function strengthOrder(s: string): number {
  const m = /([\d.]+)\s*(mcg|mg|g)?\b/.exec(s);
  return m ? Number(m[1]) * (m[2] === "mcg" ? 0.001 : m[2] === "g" ? 1000 : 1) : Infinity;
}
