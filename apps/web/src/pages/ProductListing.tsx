import { useEffect, useState } from "react";
import { useSeo, type SeoInput } from "../lib/seo";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, FlaskConical, Heart, SearchX, SlidersHorizontal, X } from "lucide-react";
import { useSavedMakers } from "../lib/prefs";
import { useToast } from "../components/Toast";
import { api, ApiError, type Envelope } from "../lib/api";
import { listingPath, makerPath, type ListingState } from "../lib/paths";
import { breadcrumbs, collectionPage, groupIntro, groupSeo } from "../lib/seoText";
import type { Category, FormCount, GroupSummary, MakerSummary, Product } from "../types";
import ProductCard, { ProductCardSkeleton } from "../components/ProductCard";
import { track } from "../lib/analytics";
import { quoteRequests, useQuoteRequests } from "../lib/quote";
import { categoryLook, SEARCH_SUGGESTIONS, titleCase } from "../lib/categories";

import { CATALOGUE_ONLY, LIMITED_ORDERING, QUOTES_ONLY, SHOW_RX_LABEL } from "../lib/features";

const PAGE_SIZE = 24;

const ALL_SORTS = [
  ["relevance", "Relevance"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["name_asc", "Name: A to Z"],
  ["newest", "Newest"],
] as const;
// Products without a visible price cannot be sorted by it: the order would look arbitrary.
const UNPRICED_SORTS = ALL_SORTS.filter(([v]) => !v.startsWith("price_"));

const PRICE_BANDS = [
  { label: "Under $2", min: "", max: "100" },
  { label: "$2 – $10", min: "100", max: "500" },
  { label: "$10 – $20", min: "500", max: "1000" },
  { label: "Over $20", min: "1000", max: "" },
];

interface Brand {
  id: string;
  name: string;
  slug: string;
}

export default function ProductListing() {
  const route = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = route.category ?? "";
  const maker = route.maker ?? "";
  const brand = params.get("brand") ?? "";
  const rx = params.get("rx") ?? ""; // "" | "otc" | "rx"
  const order = params.get("order") === "1" ? "1" : ""; // only products sold online
  const min = params.get("min") ?? "";
  const max = params.get("max") ?? "";
  const sort = params.get("sort") ?? "relevance";
  const photo = params.get("photo") === "1" ? "1" : "";
  const form = (params.get("form") ?? "").toLowerCase().replace(/[^a-z_]/g, "");
  const page = Math.max(1, Number(route.page ?? params.get("page") ?? "1") || 1);
  const [sheetOpen, setSheetOpen] = useState(false);

  const state: ListingState = { category, maker, q, brand, rx, order, min, max, sort, photo, form, page };
  const filtered = !!(q || brand || rx || order || min || max || photo || form || sort !== "relevance");
  const group = category ? "category" : maker ? "maker" : null;

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Envelope<Category[]>>("/api/v1/categories"),
    staleTime: 5 * 60_000,
  });
  const { data: makers } = useQuery({
    queryKey: ["manufacturers"],
    queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"),
    staleTime: 10 * 60_000,
  });
  const { data: brands } = useQuery({
    queryKey: ["brands"],
    queryFn: () => api.get<Envelope<Brand[]>>("/api/v1/brands"),
    staleTime: 5 * 60_000,
  });

  // Name and catalogue figures for a category or manufacturer page.
  const { data: groupData, error: groupError } = useQuery({
    queryKey: [group ?? "category", category || maker],
    queryFn: () =>
      api.get<Envelope<GroupSummary>>(category ? `/api/v1/categories/${encodeURIComponent(category)}` : `/api/v1/manufacturers/${encodeURIComponent(maker)}`),
    enabled: !!group,
    staleTime: 5 * 60_000,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 1,
  });
  const summary = group ? groupData?.data : undefined;
  const groupMissing = !!group && groupError instanceof ApiError && groupError.status === 404;

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["products", { q, category, maker, brand, rx, order, min, max, sort, photo, form, page }],
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams();
      if (q) qs.set("q", q);
      if (category) qs.set("category", category);
      if (maker) qs.set("manufacturer", maker);
      if (brand) qs.set("brand", brand);
      if (rx) qs.set("rxOnly", rx === "rx" ? "true" : "false");
      if (order) qs.set("orderable", "true");
      if (photo) qs.set("photo", "1");
      if (form) qs.set("form", form);
      if (min) qs.set("minPrice", min);
      if (max) qs.set("maxPrice", max);
      qs.set("sort", sort);
      qs.set("page", String(page));
      qs.set("pageSize", String(PAGE_SIZE));
      return api.get<Envelope<Product[]>>(`/api/v1/products?${qs.toString()}`, signal);
    },
    placeholderData: keepPreviousData,
  });

  // Dosage forms in these results (whatever form is chosen), with counts, so
  // the filter offers only forms that return products.
  const { data: facets } = useQuery({
    queryKey: ["product-facets", { q, category, maker, brand, photo }],
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams();
      if (q) qs.set("q", q);
      if (category) qs.set("category", category);
      if (maker) qs.set("manufacturer", maker);
      if (brand) qs.set("brand", brand);
      if (photo) qs.set("photo", "1");
      return api.get<Envelope<{ forms: FormCount[] }>>(`/api/v1/product-facets?${qs.toString()}`, signal);
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
  const forms = facets?.data.forms ?? [];
  const formName = forms.find((f) => f.code.toLowerCase() === form)?.name;

  const products = data?.data ?? [];
  const total = data?.meta?.totalItems ?? 0;
  const totalPages = data?.meta?.totalPages ?? 1;

  useEffect(() => {
    if (!data || isLoading) return;
    if (q && data.data.length === 0) track("search_no_results", { query_len: q.length });
  }, [data, isLoading, q]);

  // A manufacturer page view (first page, unfiltered): the maker's slug only.
  useEffect(() => {
    if (maker && page === 1) track("manufacturer_viewed", { maker });
  }, [maker, page]);

  const categoryName = summary?.name ?? categories?.data.find((c) => c.slug === category)?.name;
  const brandName = brands?.data.find((b) => b.slug === brand)?.name;
  const title = q ? `Results for “${q}”` : categoryName ?? (order ? "Order online" : rx === "otc" ? "Everyday essentials" : rx === "rx" ? "Prescription medicines" : "All products");

  const plain: SeoInput = {
    title: q ? `${q} – search` : page > 1 ? `${title} – Page ${page}` : title,
    description:
      filtered || group
        ? undefined
        : `Browse ${total ? `${total.toLocaleString("en-IN")} ` : ""}medicines and health products by brand, composition, strength and form.${page > 1 ? ` Page ${page}.` : ""}`,
    path: listingPath({ category, maker, page: filtered ? 1 : page }),
    jsonLd:
      filtered || group
        ? undefined
        : [collectionPage("All products", listingPath({ category, maker, page })), breadcrumbs([{ name: "All products" }])],
  };
  useSeo({
    ...(summary && group && !filtered ? groupSeo(group, summary, page) : plain),
    // Searches, filters and pages past the end are for visitors, not the index.
    noindex: filtered || groupMissing || (!!data && !isFetching && products.length === 0),
  });

  function update(patch: Partial<ListingState>) {
    navigate(listingPath({ ...state, ...patch, page: 1 }));
  }

  // Typo-tolerant search can return names that are only close (a brand we
  // don't list matching a similar salt). Say so instead of calling them
  // results for what was typed.
  const closeOnly = !!q && page === 1 && products.length > 0 && !products.some((p) => matchesTyped(q, p));

  // GoodRx-style salt comparison: when a search lands on several brands that
  // share one composition, offer to line them up by price.
  const saltMatch =
    q && products.length > 1
      ? (() => {
          const counts = new Map<string, number>();
          for (const p of products) if (p.genericName) counts.set(p.genericName, (counts.get(p.genericName) ?? 0) + 1);
          const [salt, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
          return salt && n && n >= 2 ? { salt, n } : null;
        })()
      : null;

  const activeChips = [
    category && { key: "category", label: categoryName ?? category },
    maker && { key: "maker", label: summary?.name ?? maker },
    brand && { key: "brand", label: brandName ?? brand },
    rx && { key: "rx", label: rx === "otc" ? "No prescription needed" : "Prescription only" },
    photo && { key: "photo", label: "With pack photo" },
    form && { key: "form", label: formName ?? form.replace(/_/g, " ") },
    (min || max) && { key: "price", label: PRICE_BANDS.find((b) => b.min === min && b.max === max)?.label ?? `$${(Number(min) || 0) / 50} – ${max ? "$" + Number(max) / 50 : "∞"}` },
  ].filter(Boolean) as { key: string; label: string }[];

  const filters = (
    <Filters
      categories={categories?.data ?? []}
      // Only brands that appear in these results: most catalogue items are
      // listed by product name without a brand record, so a full brand list
      // would offer filters that match almost nothing.
      brands={(brands?.data ?? []).filter((b) => b.slug === brand || products.some((p) => p.brandSlug === b.slug))}
      makers={makers?.data ?? []}
      category={category}
      maker={maker}
      photo={photo}
      forms={forms}
      form={form}
      brand={brand}
      rx={rx}
      min={min}
      max={max}
      update={update}
    />
  );

  // Links from before categories had their own pages.
  const oldCategory = params.get("category");
  if (oldCategory && !group) return <Navigate to={listingPath({ ...state, category: oldCategory })} replace />;
  if (groupMissing) {
    return (
      <div className="page max-w-xl py-20 text-center">
        <h1 className="text-2xl font-bold text-ink-900">We couldn't find that page</h1>
        <p className="mt-2 text-ink-600">It may have been renamed or is no longer listed.</p>
        <Link to="/products" className="btn btn-primary mt-6">
          Browse all products
        </Link>
      </div>
    );
  }

  return (
    <div className="page py-6 sm:py-8">
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-ink-500">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link to="/" className="hover:text-ink-800">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link to="/products" className="hover:text-ink-800">
              Products
            </Link>
          </li>
          {group && (
            <>
              <li aria-hidden>/</li>
              <li>
                <Link to={category ? "/categories" : "/manufacturers"} className="hover:text-ink-800">
                  {category ? "Categories" : "Manufacturers"}
                </Link>
              </li>
            </>
          )}
          {(categoryName || q) && (
            <>
              <li aria-hidden>/</li>
              <li className="text-ink-800 font-medium truncate max-w-[14rem]" aria-current="page">
                {q ? "Search" : categoryName}
              </li>
            </>
          )}
        </ol>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">{closeOnly ? `Close matches for “${q}”` : title}</h1>
            {maker && <SaveMakerButton slug={maker} name={summary?.name ?? maker} />}
          </div>
          <p className="mt-1 text-sm text-ink-500" aria-live="polite">
            {isLoading ? "Loading products…" : `${total.toLocaleString("en-IN")} product${total === 1 ? "" : "s"}`}
            {page > 1 && ` · page ${page} of ${totalPages}`}
          </p>
          {summary && group && !filtered && page === 1 && (
            <GroupIntro text={groupIntro(group, summary)} />
          )}
          {QUOTES_ONLY && summary && maker && !filtered && page === 1 && (
            <CompanyFacts name={summary.name} />
          )}
        </div>
      </div>

      {LIMITED_ORDERING && !q && (
        <div className="mt-5 flex gap-2" role="group" aria-label="What to show">
          {[
            { on: !!order, label: "Order online", go: () => navigate(listingPath({ order: "1" })) },
            { on: !order, label: "All products & medicines", go: () => navigate("/products") },
          ].map((tab) => (
            <button key={tab.label} type="button" aria-pressed={tab.on} onClick={tab.go} className={`chip ${tab.on ? "chip-active" : ""}`}>
              {tab.label}
            </button>
          ))}
        </div>
      )}
      {order && (
        <p className="mt-4 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
          Add to cart, check out as a guest, then confirm on WhatsApp. <strong>You pay only after we confirm your order.</strong>
        </p>
      )}

      {closeOnly && (
        <div role="status" className="mt-4 rounded-2xl border border-accent-300 bg-accent-50 p-4 text-sm text-ink-800">
          <p>
            <strong className="text-ink-900">We couldn't find an exact match for “{q}”.</strong> The products below have similar names. If none is the one you
            need, check the spelling or search by the salt name, or ask the supplier for it by name.
          </p>
          {CATALOGUE_ONLY && <AskByName q={q} />}
        </div>
      )}
      {saltMatch && !closeOnly && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-3 sm:p-4">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 ring-1 ring-brand-200 sm:flex">
            <FlaskConical size={20} />
          </span>
          <p className="basis-full text-sm text-ink-700 sm:flex-1 sm:basis-0">
            <strong className="text-ink-900">{saltMatch.n} brands contain {titleCase(saltMatch.salt)}.</strong>
            <span className="hidden sm:inline">
              {CATALOGUE_ONLY
                ? " Check strength and form with your doctor or pharmacist."
                : " Same salt can mean very different prices. Check strength and form match your prescription before switching."}
            </span>
          </p>
          <Link to={`/compare?salt=${encodeURIComponent(saltMatch.salt)}`} className="btn btn-sm btn-secondary shrink-0">
            Compare brands
          </Link>
          {!CATALOGUE_ONLY && sort !== "price_asc" && (
            <button onClick={() => update({ sort: "price_asc" })} className="btn btn-sm btn-primary shrink-0">
              <span className="sm:hidden">Cheapest first</span>
              <span className="hidden sm:inline">Show lowest price first</span>
            </button>
          )}
        </div>
      )}

      <div className={`mt-6 grid gap-8 ${order ? "" : "lg:grid-cols-[15.5rem_1fr]"}`}>
        {/* The online range is one short page: filters would only empty it. */}
        <aside className={order ? "hidden" : "hidden lg:block"} aria-label="Filters">
          <div className="no-scrollbar sticky top-36 max-h-[calc(100vh-10rem)] overflow-y-auto pb-6">{filters}</div>
        </aside>

        <div className="min-w-0">
          {/* Toolbar */}
          <div className="sticky top-[var(--header-h,7.5rem)] lg:static z-20 -mx-4 mb-4 flex items-center gap-2 border-b border-ink-200/70 bg-canvas/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
            <button onClick={() => setSheetOpen(true)} className={`btn btn-sm btn-secondary lg:hidden ${order ? "!hidden" : ""}`}>
              <SlidersHorizontal size={15} /> Filters
              {activeChips.length > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-xs text-white">
                  {activeChips.length}
                </span>
              )}
            </button>
            <div className="no-scrollbar hidden flex-1 items-center gap-2 overflow-x-auto sm:flex">
              {activeChips.map((c) => (
                <button
                  key={c.key}
                  onClick={() => update(c.key === "price" ? { min: "", max: "" } : { [c.key]: "" })}
                  className="chip h-8 bg-brand-50 border-brand-200 text-brand-800 text-[13px]"
                  aria-label={`Remove filter: ${c.label}`}
                >
                  {c.label} <X size={14} />
                </button>
              ))}
              {activeChips.length > 1 && (
                <button onClick={() => update({ category: "", maker: "", brand: "", rx: "", min: "", max: "", photo: "", form: "" })} className="text-sm font-medium text-ink-500 hover:text-ink-800 whitespace-nowrap">
                  Clear all
                </button>
              )}
            </div>
            <label className="ml-auto flex items-center gap-2 text-sm text-ink-500">
              <span className="hidden sm:inline">Sort by</span>
              <select
                aria-label="Sort by"
                value={sort}
                onChange={(e) => update({ sort: e.target.value === "relevance" ? "" : e.target.value })}
                className="h-9 rounded-lg border border-ink-200 bg-white pl-3 pr-8 text-sm font-medium text-ink-800 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 outline-none"
              >
                {(CATALOGUE_ONLY && !order ? UNPRICED_SORTS : ALL_SORTS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {isLoading && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          )}

          {isError && !data && (
            <div className="panel p-10 text-center">
              <p className="font-semibold text-ink-800">We couldn't load products right now.</p>
              <p className="mt-1 text-sm text-ink-500">Check your connection and try again.</p>
              <button onClick={() => refetch()} className="btn btn-secondary mt-5">
                Try again
              </button>
            </div>
          )}

          {!isLoading && data && products.length === 0 && (
            <EmptyResults q={q} hasFilters={activeChips.length > 0} clear={() => update({ category: "", maker: "", brand: "", rx: "", min: "", max: "", photo: "", form: "" })} categories={categories?.data ?? []} />
          )}

          {!isLoading && data && products.length > 0 && (
            <>
              <h2 className="sr-only">Products</h2>
              <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 ${order ? "lg:grid-cols-4 xl:grid-cols-5" : "xl:grid-cols-4"} transition-opacity ${isFetching ? "opacity-60" : ""}`}>
                {products.map((p, i) => (
                  <li key={p.id}>
                    <ProductCard product={p} eager={i < 4} priority={i < 2} />
                  </li>
                ))}
              </ul>
              {totalPages > 1 && <Pagination page={page} totalPages={totalPages} hrefFor={(p) => listingPath({ ...state, page: p })} />}
            </>
          )}
        </div>
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-ink-900/40 animate-fade-in" onClick={() => setSheetOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-3xl bg-white animate-sheet-up">
            <div className="flex items-center justify-between border-b border-ink-200 px-5 py-4">
              <h2 className="text-lg font-bold">Filters</h2>
              <button onClick={() => setSheetOpen(false)} className="icon-btn" aria-label="Close filters">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">{filters}</div>
            <div className="flex gap-3 border-t border-ink-200 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <button onClick={() => update({ category: "", maker: "", brand: "", rx: "", min: "", max: "", photo: "", form: "" })} className="btn btn-secondary flex-1">
                Clear all
              </button>
              <button onClick={() => setSheetOpen(false)} className="btn btn-primary flex-[2]">
                Show {total.toLocaleString("en-IN")} results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Filters({
  categories,
  makers,
  brands,
  category,
  maker,
  photo,
  forms,
  form,
  brand,
  rx,
  min,
  max,
  update,
}: {
  categories: Category[];
  makers: MakerSummary[];
  brands: Brand[];
  category: string;
  maker: string;
  photo: string;
  forms: FormCount[];
  form: string;
  brand: string;
  rx: string;
  min: string;
  max: string;
  update: (patch: Partial<ListingState>) => void;
}) {
  return (
    <div className="space-y-7">
      <FilterGroup title="Category">
        <Radio name="category" checked={!category} onChange={() => update({ category: "" })} label="All categories" />
        {categories.map((c) => {
          const Icon = categoryLook(c.slug).icon;
          return (
            <Radio
              key={c.id}
              name="category"
              checked={category === c.slug}
              onChange={() => update({ category: c.slug, maker: "" })}
              label={
                <span className="flex flex-1 items-center gap-2">
                  <Icon size={15} className="text-ink-400" /> {c.name}
                  <span className="ml-auto text-xs text-ink-400 tabular">{c.productCount}</span>
                </span>
              }
            />
          );
        })}
      </FilterGroup>

      <FilterGroup title="Product photo">
        <label className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-ink-100 ${photo ? "font-semibold text-ink-900" : "text-ink-700"}`}>
          <input type="checkbox" checked={!!photo} onChange={() => update({ photo: photo ? "" : "1" })} className="h-4 w-4 rounded accent-brand-600" />
          Only with the manufacturer's pack photo
        </label>
      </FilterGroup>

      {(forms.length > 1 || form) && (
        <FilterGroup title="Form">
          <Radio name="form" checked={!form} onChange={() => update({ form: "" })} label="All forms" />
          {forms.map((f) => (
            <Radio
              key={f.code}
              name="form"
              checked={form === f.code.toLowerCase()}
              onChange={() => update({ form: f.code.toLowerCase() })}
              label={
                <span className="flex flex-1 items-center gap-2">
                  {f.name}
                  <span className="ml-auto text-xs text-ink-400 tabular">{f.count}</span>
                </span>
              }
            />
          ))}
        </FilterGroup>
      )}

      {makers.length > 0 && <MakerFilter makers={makers} maker={maker} update={update} />}

      {SHOW_RX_LABEL && (
        <FilterGroup title="Prescription">
          <Radio name="rx" checked={!rx} onChange={() => update({ rx: "" })} label="Show all" />
          <Radio name="rx" checked={rx === "otc"} onChange={() => update({ rx: "otc" })} label="No prescription needed" />
          <Radio name="rx" checked={rx === "rx"} onChange={() => update({ rx: "rx" })} label="Prescription only (Rx)" />
        </FilterGroup>
      )}

      {!CATALOGUE_ONLY && (
      <FilterGroup title="Price">
        <Radio name="price" checked={!min && !max} onChange={() => update({ min: "", max: "" })} label="Any price" />
        {PRICE_BANDS.map((b) => (
          <Radio key={b.label} name="price" checked={min === b.min && max === b.max} onChange={() => update({ min: b.min, max: b.max })} label={b.label} />
        ))}
      </FilterGroup>
      )}

      {brands.length > 0 && (
        <FilterGroup title="Brand">
          <Radio name="brand" checked={!brand} onChange={() => update({ brand: "" })} label="All brands" />
          {brands.map((b) => (
            <Radio key={b.id} name="brand" checked={brand === b.slug} onChange={() => update({ brand: b.slug })} label={b.name} />
          ))}
        </FilterGroup>
      )}
    </div>
  );
}

// Manufacturers with the most products first; the rest behind "Show all".
// Choosing one opens its own page (/manufacturer/…), as a category does.
function MakerFilter({ makers, maker, update }: { makers: MakerSummary[]; maker: string; update: (patch: Partial<ListingState>) => void }) {
  const [all, setAll] = useState(false);
  const [find, setFind] = useState("");
  const shown = find
    ? makers.filter((m) => m.name.toLowerCase().includes(find.toLowerCase()))
    : all
      ? makers
      : makers.filter((m, i) => i < 8 || m.slug === maker);
  return (
    <FilterGroup title="Manufacturer">
      {makers.length > 8 && (
        <input
          type="search"
          value={find}
          onChange={(e) => setFind(e.target.value)}
          placeholder="Find a manufacturer"
          aria-label="Find a manufacturer"
          className="input mb-1.5 h-9 text-sm"
        />
      )}
      <Radio name="maker" checked={!maker} onChange={() => update({ maker: "" })} label="All manufacturers" />
      <div className={all || find ? "max-h-72 overflow-y-auto" : ""}>
        {shown.map((m) => (
          <Radio
            key={m.slug}
            name="maker"
            checked={maker === m.slug}
            onChange={() => update({ maker: m.slug, category: "" })}
            label={
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="truncate">{m.name}</span>
                <span className="ml-auto text-xs text-ink-400 tabular">{m.products}</span>
              </span>
            }
          />
        ))}
        {find && shown.length === 0 && <p className="px-2 py-1.5 text-sm text-ink-500">No manufacturer by that name</p>}
      </div>
      {!find && makers.length > 8 && (
        <button type="button" onClick={() => setAll(!all)} className="tap mt-1 px-2 text-sm font-semibold text-brand-700 hover:text-brand-800">
          {all ? "Show fewer" : `Show all ${makers.length}`}
        </button>
      )}
    </FilterGroup>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    // min-w-0: a fieldset is as wide as its longest line by default.
    <fieldset className="min-w-0">
      <legend className="mb-2 font-sans text-sm font-semibold text-ink-900">{title}</legend>
      <div className="space-y-0.5">{children}</div>
    </fieldset>
  );
}

function Radio({ name, checked, onChange, label }: { name: string; checked: boolean; onChange: () => void; label: React.ReactNode }) {
  return (
    <label className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-ink-100 ${checked ? "font-semibold text-ink-900" : "text-ink-700"}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="h-4 w-4 accent-brand-600" />
      {label}
    </label>
  );
}

// Real links, so crawlers can follow them. Long listings also link every
// 25th page: any page is then a few clicks away instead of a hundred.
function Pagination({ page, totalPages, hrefFor }: { page: number; totalPages: number; hrefFor: (p: number) => string }) {
  const pages = new Set([1, totalPages, page - 2, page - 1, page, page + 1, page + 2].filter((p) => p >= 1 && p <= totalPages));
  const sorted = [...pages].sort((a, b) => a - b);
  // Every 5th page, so any page (and the products on it) is a few clicks
  // from the first one, for people and for search engines.
  const jumps: number[] = [];
  if (totalPages > 10) for (let p = 5; p < totalPages; p += 5) if (!pages.has(p)) jumps.push(p);
  // A filtered listing pages by query string, which does not scroll by itself.
  const toTop = () => window.scrollTo({ top: 0 });
  const step = (to: number, label: string, children: React.ReactNode) =>
    to >= 1 && to <= totalPages ? (
      <Link to={hrefFor(to)} onClick={toTop} className="btn btn-sm btn-secondary" aria-label={label}>
        {children}
      </Link>
    ) : (
      // A disabled button, not faded text: it keeps its place in the row and
      // is exempt from text contrast as an inactive control.
      <button type="button" disabled className="btn btn-sm btn-secondary" aria-label={label}>
        {children}
      </button>
    );
  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
      {step(page - 1, "Previous page", <><ChevronLeft size={16} /> <span className="hidden sm:inline">Previous</span></>)}
      {sorted.map((p, i) => (
        <span key={p} className="flex items-center gap-1.5">
          {i > 0 && p - sorted[i - 1] > 1 && <span className="px-1 text-ink-400">…</span>}
          <Link
            to={hrefFor(p)}
            onClick={toTop}
            aria-label={`Page ${p}`}
            aria-current={p === page ? "page" : undefined}
            className={`inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-semibold tabular ${p === page ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-100"}`}
          >
            {p}
          </Link>
        </span>
      ))}
      {step(page + 1, "Next page", <><span className="hidden sm:inline">Next</span> <ChevronRight size={16} /></>)}
      {jumps.length > 0 && (
        <p className="mt-2 w-full text-center text-xs text-ink-500">
          Jump to page{" "}
          {jumps.map((p, i) => (
            <span key={p}>
              {i > 0 && " · "}
              <Link to={hrefFor(p)} onClick={toTop} className="font-medium text-ink-600 underline-offset-2 hover:underline">
                {p}
              </Link>
            </span>
          ))}
        </p>
      )}
    </nav>
  );
}

// "Did you mean Zudena 100mg?": listed products spelled like the search. Only
// brand names spelled close are offered, never another medicine.
function DidYouMean({ q }: { q: string }) {
  const { data } = useQuery({
    queryKey: ["suggest", q],
    queryFn: () => api.get<Envelope<{ name: string; slug: string }[]>>(`/api/v1/search/suggest?q=${encodeURIComponent(q)}`),
    staleTime: 5 * 60_000,
  });
  const s = data?.data ?? [];
  if (s.length === 0) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center justify-center gap-2 text-ink-700">
      Did you mean
      {s.map((x) => (
        <Link key={x.slug} to={`/products/${x.slug}`} className="chip font-semibold text-brand-800">
          {titleCase(x.name)}
        </Link>
      ))}
      ?
    </p>
  );
}

// Not in the catalogue: the buyer can still ask for it by name with their quote.
function AskByName({ q }: { q: string }) {
  const requests = useQuoteRequests();
  const added = requests.some((r) => r.text.toLowerCase() === q.trim().toLowerCase());
  return added ? (
    <Link to="/quote" className="btn btn-soft mt-5">
      “{q}” is on your quote list · View
    </Link>
  ) : (
    <button type="button" onClick={() => quoteRequests.add(q, 1)} className="btn btn-secondary mt-3">
      Ask the supplier for “{q}” anyway
    </button>
  );
}

function EmptyResults({ q, hasFilters, clear, categories }: { q: string; hasFilters: boolean; clear: () => void; categories: Category[] }) {
  const makerHits = useMakerMatches(q);
  return (
    <div className="panel px-6 py-12 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
        <SearchX size={26} />
      </span>
      <h2 className="mt-4 text-xl font-bold text-ink-900">{q ? `No matches for “${q}”` : "No products match these filters"}</h2>
      {q && !hasFilters && <MakerMatch q={q} hits={makerHits} />}
      {q && !hasFilters && !makerHits.length && <DidYouMean q={q} />}
      {!makerHits.length && (
        <p className="mx-auto mt-2 max-w-md text-ink-600">
          {hasFilters
            ? "Try removing a filter to see more results."
            : "Check the spelling, or search by the salt name printed on your prescription (for example “paracetamol”)."}
        </p>
      )}
      {q && !hasFilters && CATALOGUE_ONLY && !makerHits.length && <AskByName q={q} />}
      {hasFilters && (
        <button onClick={clear} className="btn btn-primary mt-5">
          Clear filters
        </button>
      )}
      <div className="mt-8">
        <p className="text-sm font-medium text-ink-500">Try one of these</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {SEARCH_SUGGESTIONS.slice(0, 4).map((s) => (
            <Link key={s} to={`/products?q=${encodeURIComponent(s)}`} className="chip">
              {s}
            </Link>
          ))}
          {categories.slice(0, 3).map((c) => (
            <Link key={c.id} to={listingPath({ category: c.slug })} className="chip">
              {c.name}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

// A search for a company name ("sun pharma") finds no product names; offer
// the manufacturer's page instead, matched by word prefixes.
function useMakerMatches(q: string): MakerSummary[] {
  const { data } = useQuery({
    queryKey: ["manufacturers"],
    queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"),
    staleTime: 10 * 60_000,
    enabled: !!q,
  });
  const words = q.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return [];
  return (data?.data ?? [])
    .filter((m) => {
      const name = m.name.toLowerCase().split(/[^a-z0-9]+/);
      return words.every((w) => name.some((n) => n.startsWith(w)));
    })
    .slice(0, 3);
}

function MakerMatch({ q, hits }: { q: string; hits: MakerSummary[] }) {
  if (!hits.length) return null;
  return (
    <div className="mx-auto mt-4 max-w-md rounded-xl border border-ink-200 bg-white p-3 text-left">
      <p className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-500">Manufacturers matching “{q}”</p>
      <ul className="mt-1">
        {hits.map((m) => (
          <li key={m.slug}>
            <Link to={makerPath(m.slug)} className="flex items-center justify-between rounded-lg px-2 py-2.5 hover:bg-ink-50">
              <span className="font-medium text-ink-900">{m.name}</span>
              <span className="text-sm text-ink-500">{m.products} products</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The category or maker introduction. On a phone it is cut to two lines (all of
// it stays in the page) so the first products show without scrolling.
function GroupIntro({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3 max-w-3xl">
      <p className={`leading-relaxed text-ink-600 ${open ? "" : "max-sm:line-clamp-2"}`}>{text}</p>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className="tap mt-1 text-sm font-semibold text-brand-700 sm:hidden">
          More
        </button>
      )}
    </div>
  );
}

/** Save a manufacturer on this device; saved ones are listed on the Saved page. */
function SaveMakerButton({ slug, name }: { slug: string; name: string }) {
  const saved = useSavedMakers();
  const toast = useToast();
  const on = saved.has(slug);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        const now = saved.toggle(slug);
        if (now) track("maker_saved", { maker: slug });
        toast({ tone: "wishlist", title: now ? `Saved ${name}` : `Removed ${name} from saved`, action: now ? { label: "View saved", to: "/wishlist" } : undefined });
      }}
      className={`btn btn-sm ${on ? "btn-soft" : "btn-secondary"}`}
    >
      <Heart size={15} className={on ? "fill-current" : ""} aria-hidden /> {on ? "Saved" : "Save manufacturer"}
    </button>
  );
}

// What we have and have not checked about a company, in plain words. Only the
// name comes from the listings; nothing else is stated until it is verified.
function CompanyFacts({ name }: { name: string }) {
  const link = "font-semibold text-brand-700 underline underline-offset-2";
  return (
    <details className="mt-3 max-w-3xl rounded-xl border border-ink-200 bg-white px-4 text-sm text-ink-700">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-ink-900">Buying from this company? What we have checked</summary>
      <ul className="list-disc space-y-1.5 pb-4 pl-5 leading-relaxed">
        <li>Company name: confirmed on its listings.</li>
        <li>Factory address, licences and GMP status: not verified by us. <Link to="/guides/check-who-gmp-status-india" className={link}>How to check a factory yourself</Link>.</li>
        <li>Relationship: {name} is named because it markets these products. It is not a partner of OneTrueDose.</li>
        <li>Licensed businesses can <Link to="/business-enquiry" state={{ products: `Products marketed by ${name}:\n` }} className={link}>send a business enquiry</Link> about these products.</li>
      </ul>
    </details>
  );
}

const FORM_WORDS = new Set(["tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules", "syp", "syrup", "inj", "injection", "cream", "oint", "ointment", "gel", "drop", "drops", "mg", "ml"]);
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ");

/** Does a product contain at least one of the words typed (names, salt or
 *  maker)? Numbers and dosage-form words don't count. */
function matchesTyped(q: string, p: Product): boolean {
  const words = norm(q).split(" ").filter((w) => w.length >= 3 && !/^\d/.test(w) && !FORM_WORDS.has(w));
  if (words.length === 0) return true;
  const hay = norm([p.name, p.brandName, p.genericName, p.manufacturer].filter(Boolean).join(" "));
  return words.some((w) => hay.includes(w));
}
