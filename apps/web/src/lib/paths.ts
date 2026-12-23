// Public catalogue URLs, built in one place so links, canonicals and the
// prerendered files always agree. Filters and searches stay in the query
// string (never indexed); categories, manufacturers and plain page numbers
// are paths, so each can be served as its own static page.

export const productPath = (slug: string) => `/products/${slug}`;
export const categoryPath = (slug: string) => `/category/${slug}`;
export const makerPath = (slug: string) => `/manufacturer/${slug}`;

export interface ListingState {
  category: string;
  maker: string;
  q: string;
  brand: string;
  rx: string;
  order: string;
  min: string;
  max: string;
  sort: string;
  /** "1": only products with an approved pack photo. */
  photo: string;
  /** Dosage form code in lower case ("tablet"), or "". */
  form: string;
  page: number;
}

const FILTERS = ["q", "brand", "rx", "order", "min", "max", "sort", "photo", "form"] as const;

export function listingPath(s: Partial<ListingState>): string {
  const base = s.category ? categoryPath(s.category) : s.maker ? makerPath(s.maker) : "/products";
  const qs = new URLSearchParams();
  for (const k of FILTERS) if (s[k] && !(k === "sort" && s[k] === "relevance")) qs.set(k, s[k]!);
  const page = s.page ?? 1;
  if (qs.size === 0) return page > 1 ? `${base}/page/${page}` : base;
  if (page > 1) qs.set("page", String(page));
  return `${base}?${qs}`;
}
