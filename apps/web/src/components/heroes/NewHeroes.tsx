import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building2, ClipboardList, PackageCheck, Search, Send, ListPlus, Check } from "lucide-react";
import SearchBox from "../SearchBox";
import { useProductsBySlug } from "../ProductRail";
import { ProductImage } from "../product/bits";
import { productImage } from "../../lib/illustration";
import { SEARCH_SUGGESTIONS, titleCase } from "../../lib/categories";
import { useSearchHistory } from "../../lib/prefs";
import { homeSafe } from "../../lib/homeShowcase";
import type { Product } from "../../types";

// Design review only: six hero prototypes drawn from a blank page, chosen with
// ?hero=n1..n6 on the dev server. They share only the owner's words (headline,
// intro, actions, small print), the search box and real catalogue packs.

export const EYEBROW = "Medicine sourcing for licensed businesses";
export const INTRO = "Search more than 3,000 medicines marketed in India by brand or composition, put them on one list, and receive a quotation from a licensed supplier.";
export const SMALL = "Outside India, for licensed businesses only, subject to local regulations. Buyers in India are welcome too.";
const PACKS = ["cetriheal-tab-523", "citicoheal-500mg-554", "celeheal-200mg-486", "azelax-cream-20gm-243", "uriheal-100mg-3034", "torseheal-10mg-2939", "amloheal-5mg-89", "atenheal-50mg-191", "bacloheal-10mg-263"];

export function usePacks(n: number, slugs: string[] = PACKS): Product[] {
  const picks = useProductsBySlug(slugs);
  return picks.products
    .filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p))
    .sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug))
    .slice(0, n);
}

export function Quick({ dark = false, center = false }: { dark?: boolean; center?: boolean }) {
  const navigate = useNavigate();
  const history = useSearchHistory();
  const quick = history.items.length > 0 ? history.items.slice(0, 4) : SEARCH_SUGGESTIONS.slice(0, 4);
  return (
    <div className={`no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0 ${center ? "lg:justify-center" : ""}`}>
      <span className={`shrink-0 text-sm ${dark ? "text-white/75" : "text-ink-500"}`}>{history.items.length > 0 ? "Search again:" : "Popular:"}</span>
      {quick.map((q) => (
        <button
          key={q}
          onClick={() => navigate(`/products?q=${encodeURIComponent(q)}`)}
          className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors ${dark ? "bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20" : "bg-white text-ink-700 ring-1 ring-ink-200 hover:text-brand-800 hover:ring-brand-300"}`}
        >
          {q}
        </button>
      ))}
    </div>
  );
}

export function HeroSearch({ always = false }: { always?: boolean }) {
  return (
    <div id="hero-search" className={always ? "" : "hidden lg:block"}>
      <SearchBox variant="hero" />
    </div>
  );
}

export function Img({ name, w, sizes, alt, className = "", mob, mobW = [480, 800, 1200] }: { name: string; w: number[]; sizes: string; alt: string; className?: string; mob?: string; mobW?: number[] }) {
  const set = (n: string, ws: number[]) => ws.map((x) => `/img/photos/${n}-${x}.webp ${x}w`).join(", ");
  return (
    <picture>
      {mob && <source media="(min-width: 1024px)" srcSet={set(name, w)} sizes={sizes} />}
      <img
        src={`/img/photos/${mob ?? name}-800.webp`}
        srcSet={set(mob ?? name, mob ? mobW : w)}
        sizes={mob ? "100vw" : sizes}
        width={800}
        height={600}
        alt={alt}
        fetchPriority="high"
        decoding="async"
        className={`h-full w-full object-cover ${className}`}
      />
    </picture>
  );
}

// ---------------------------------------------------------------- N1 Cinematic
// One photograph across the whole hero, edge to edge, the words set on its
// shadowed side. No boxes, no cards: the picture is the page.
export function HeroCinematic() {
  return (
    <section className="relative isolate overflow-hidden bg-ink-900 text-white">
      <div className="absolute inset-x-0 top-0 -z-10 aspect-[4/5] sm:aspect-[16/10] lg:inset-0 lg:aspect-auto">
        <Img name="n1" w={[1200, 1600, 2400]} sizes="100vw" mob="n1-m" alt="A woman at her kitchen table looking at a small box, her laptop open beside her" className="object-[70%_30%] lg:object-[62%_40%]" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgb(var(--c-ink-900)/0)_30%,rgb(var(--c-ink-900)/0.85)_72%,rgb(var(--c-ink-900))_100%)] lg:bg-[linear-gradient(90deg,rgb(var(--c-ink-900)/0.94)_0%,rgb(var(--c-ink-900)/0.82)_34%,rgb(var(--c-ink-900)/0.15)_62%,rgb(var(--c-ink-900)/0)_80%)]" />
      </div>
      <div className="page flex min-h-[34rem] flex-col justify-end pb-10 pt-[46vw] sm:pt-[40vw] lg:min-h-[44rem] lg:justify-center lg:py-24">
        <div className="min-w-0 max-w-[40rem]">
          <p className="text-[12px] font-semibold uppercase tracking-[0.22em] text-brand-200">{EYEBROW}</p>
          <h1 className="mt-5 font-display text-[2.6rem] font-semibold leading-[0.98] tracking-[-0.035em] sm:text-[3.6rem] lg:text-[4.75rem]">
            Medicine quotes, in one list.
          </h1>
          <p className="mt-6 max-w-[30rem] text-base leading-relaxed text-white/85 sm:text-lg">{INTRO}</p>
          <div className="mt-8 max-w-[34rem] space-y-3.5">
            <HeroSearch />
            <Quick dark />
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link to="/business-enquiry" className="btn btn-lg flex-1 bg-white text-ink-900 hover:bg-brand-50 sm:flex-none"><Building2 size={18} aria-hidden /> Start a business enquiry</Link>
            <Link to="/products" className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-white underline-offset-4 hover:underline">Browse the catalogue <ArrowRight size={16} aria-hidden /></Link>
          </div>
          <p className="mt-7 max-w-[30rem] text-[13px] leading-relaxed text-white/70">{SMALL}</p>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- N2 Catalogue wall
// No stock photograph. A centred, oversized headline, and a slow wall of real
// manufacturer packs from the catalogue underneath: the product is the image.
export function HeroCatalogueWall() {
  const packs = usePacks(8);
  const row = [...packs, ...packs];
  return (
    <section className="relative isolate overflow-hidden bg-sage">
      <div className="page pb-10 pt-10 text-center sm:pt-16 lg:pb-14 lg:pt-20">
        <p className="mx-auto inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-brand-800 ring-1 ring-brand-200">{EYEBROW}</p>
        <h1 className="mx-auto mt-6 max-w-5xl font-display text-[2.6rem] font-extrabold leading-[0.95] tracking-[-0.045em] text-ink-900 sm:text-[4rem] lg:text-[6rem]">
          Medicine quotes, <span className="block text-brand-600">in one list.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-ink-600 sm:text-lg">{INTRO}</p>
        <div className="mx-auto mt-8 max-w-2xl space-y-3.5 text-left">
          <HeroSearch />
          <Quick center />
        </div>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/business-enquiry" className="btn btn-lg btn-primary flex-1 sm:flex-none"><Building2 size={18} aria-hidden /> Start a business enquiry</Link>
          <Link to="/products" className="btn btn-lg btn-secondary flex-1 sm:flex-none"><ClipboardList size={18} aria-hidden /> Browse the catalogue</Link>
        </div>
        <p className="mx-auto mt-5 max-w-xl text-[13px] leading-relaxed text-ink-500">{SMALL}</p>
      </div>
      <div className="relative pb-12 lg:pb-16" aria-label="Packs from the catalogue">
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-sage lg:w-40" />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-sage lg:w-40" />
        <ul className="flex w-max gap-4 motion-safe:animate-[otd-marquee_60s_linear_infinite] hover:[animation-play-state:paused]">
          {(row.length ? row : Array.from({ length: 10 }).map(() => null)).map((p, i) => (
            <li key={i} aria-hidden={i >= packs.length || undefined} className="w-44 shrink-0 sm:w-52">
              {p ? (
                <Link to={`/products/${p.slug}`} tabIndex={i >= packs.length ? -1 : undefined} className="block rounded-2xl bg-white p-3 text-left shadow-[0_18px_40px_-28px_rgba(16,40,48,0.5)] ring-1 ring-ink-200/70 transition-transform motion-safe:hover:-translate-y-1">
                  <span className="block aspect-square overflow-hidden rounded-xl bg-white"><ProductImage src={productImage(p)} alt="" pad="p-2" /></span>
                  <span className="mt-2 block truncate text-[13px] font-semibold text-ink-900">{titleCase(p.name)}</span>
                  {p.genericName && <span className="block truncate text-[12px] text-ink-500">{titleCase(p.genericName)}</span>}
                </Link>
              ) : (
                <span className="skeleton block aspect-[4/5] rounded-2xl" />
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- N3 Editorial split
// A magazine spread: warm paper on the left with a serif headline, a full-height
// portrait bleeding off the right edge. No rounding, no overlays.
export function HeroEditorial() {
  return (
    <section className="bg-[#F6F1E9] lg:grid lg:min-h-[42rem] lg:grid-cols-2">
      <div className="aspect-[16/9] overflow-hidden lg:order-2 lg:aspect-auto">
        <Img name="n3" w={[480, 800, 1200]} sizes="50vw" mob="n3-m" alt="A smiling man in a turban reading messages on his phone at home" className="object-[40%_30%]" />
      </div>
      <div className="flex items-center px-4 pb-10 pt-8 sm:px-8 lg:order-1 lg:py-16 lg:pl-[max(2rem,calc((100vw-80rem)/2+2rem))] lg:pr-14">
        <div className="w-full min-w-0 max-w-[34rem]">
          <p className="flex items-center gap-3 text-[12px] font-semibold uppercase tracking-[0.2em] text-ink-600">
            <span aria-hidden className="h-px w-8 bg-ink-400" /> {EYEBROW}
          </p>
          <h1 className="mt-6 font-[Instrument_Serif,Georgia,serif] text-[2.75rem] font-normal leading-[0.95] tracking-[-0.01em] text-ink-900 sm:text-[4.25rem] lg:text-[5.5rem]">
            Medicine quotes, <em className="text-brand-700">in one list.</em>
          </h1>
          <p className="mt-6 max-w-[30rem] text-base leading-relaxed text-ink-700 sm:text-[17px]">{INTRO}</p>
          <div className="mt-8 space-y-3.5">
            <HeroSearch />
            <Quick />
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/business-enquiry" className="btn btn-lg flex-1 rounded-none bg-ink-900 text-white hover:bg-ink-800 sm:flex-none"><Building2 size={18} aria-hidden /> Start a business enquiry</Link>
            <Link to="/products" className="btn btn-lg flex-1 rounded-none border border-ink-900 bg-transparent text-ink-900 hover:bg-white sm:flex-none"><ClipboardList size={18} aria-hidden /> Browse the catalogue</Link>
          </div>
          <p className="mt-6 max-w-[30rem] border-t border-ink-300 pt-4 text-[13px] leading-relaxed text-ink-600">{SMALL}</p>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- N4 Bento
// A grid of tiles that each say one thing: the promise and search, a photo,
// real packs, the three steps, and the catalogue size.
export function HeroBento() {
  const packs = usePacks(3);
  return (
    <section className="bg-white">
      <div className="page grid gap-3 pb-8 pt-4 sm:gap-4 sm:pt-6 lg:grid-cols-12 lg:grid-rows-[auto_auto] lg:pb-12">
        <div className="min-w-0 rounded-[1.75rem] bg-brand-50 p-5 sm:p-9 lg:col-span-7 lg:row-span-2 lg:flex lg:flex-col lg:justify-center lg:p-12">
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-700">{EYEBROW}</p>
          <h1 className="mt-4 font-display text-[2.25rem] font-bold leading-[1] tracking-[-0.04em] text-ink-900 sm:text-[3.5rem] lg:text-[4.5rem]">
            Medicine quotes,<br /><span className="text-brand-600">in one list.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-600 sm:text-lg">{INTRO}</p>
          <div className="mt-7 space-y-3.5">
            <HeroSearch />
            <Quick />
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/business-enquiry" className="btn btn-lg btn-primary flex-1 sm:flex-none"><Building2 size={18} aria-hidden /> Start a business enquiry</Link>
            <Link to="/products" className="btn btn-lg btn-secondary flex-1 sm:flex-none"><ClipboardList size={18} aria-hidden /> Browse the catalogue</Link>
          </div>
          <p className="mt-5 max-w-xl text-[13px] leading-relaxed text-ink-500">{SMALL}</p>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] lg:col-span-5 lg:aspect-auto lg:min-h-[19rem]">
          <Img name="n4" w={[480, 800, 1200]} sizes="40vw" mob="n4-m" alt="A young woman showing an older woman something on her phone on a park bench" className="object-[45%_40%]" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-5">
          <div className="flex flex-col justify-between rounded-[1.75rem] bg-brand-900 p-5 text-white">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-200">How it works</p>
            <ol className="mt-4 space-y-2.5 text-[14px] font-medium">
              <li className="flex items-center gap-2.5"><Search size={16} className="text-brand-200" aria-hidden /> Search</li>
              <li className="flex items-center gap-2.5"><ListPlus size={16} className="text-brand-200" aria-hidden /> Add to one list</li>
              <li className="flex items-center gap-2.5"><Send size={16} className="text-brand-200" aria-hidden /> Receive a quotation</li>
            </ol>
          </div>
          <Link to="/products" className="group flex flex-col justify-between rounded-[1.75rem] bg-accent-50 p-5">
            <div className="flex -space-x-3">
              {packs.map((p) => (
                <span key={p.id} className="block h-14 w-14 overflow-hidden rounded-xl bg-white ring-2 ring-accent-50"><ProductImage src={productImage(p)} alt="" pad="p-1" /></span>
              ))}
              {packs.length === 0 && <span className="skeleton block h-14 w-28 rounded-xl" />}
            </div>
            <p className="mt-4 font-display text-[1.6rem] font-bold leading-none text-ink-900">3,000+</p>
            <p className="mt-1 flex items-center gap-1 text-[13px] font-medium text-ink-700">medicines to browse <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" aria-hidden /></p>
          </Link>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- N5 Panorama
// Stacked, like a book cover: the headline and the actions across the top in
// two columns, then a wide cinematic photograph with the search lying on it.
export function HeroPanorama() {
  return (
    <section className="bg-white">
      <div className="page grid gap-6 pb-6 pt-8 sm:pt-12 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16 lg:pb-10 lg:pt-16">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-brand-700">{EYEBROW}</p>
          <h1 className="mt-4 font-display text-[2.6rem] font-bold leading-[0.98] tracking-[-0.04em] text-ink-900 sm:text-[3.75rem] lg:text-[5rem]">
            Medicine quotes, <span className="text-brand-600">in one list.</span>
          </h1>
        </div>
        <div className="min-w-0">
          <p className="text-base leading-relaxed text-ink-600 sm:text-lg">{INTRO}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/business-enquiry" className="btn btn-lg btn-primary flex-1 sm:flex-none"><Building2 size={18} aria-hidden /> Start a business enquiry</Link>
            <Link to="/products" className="btn btn-lg btn-secondary flex-1 sm:flex-none"><ClipboardList size={18} aria-hidden /> Browse the catalogue</Link>
          </div>
        </div>
      </div>
      <div className="lg:page pb-8 lg:pb-12">
        <div className="relative">
          <div className="aspect-[4/3] overflow-hidden sm:aspect-[16/8] lg:aspect-[21/9] lg:rounded-[2rem]">
            <Img name="n5" w={[1200, 1600, 2400]} sizes="(min-width: 1280px) 80rem, 100vw" mob="n5-m" alt="A young man helping an older man sort his medicines at a table at home" className="object-[50%_35%]" />
          </div>
          <div className="px-4 pt-5 lg:absolute lg:inset-x-0 lg:bottom-0 lg:translate-y-1/2 lg:px-0 lg:pt-0">
            <div className="mx-auto max-w-3xl space-y-3 lg:rounded-[1.5rem] lg:bg-white lg:p-4 lg:shadow-[0_30px_60px_-30px_rgba(16,40,48,0.45)] lg:ring-1 lg:ring-ink-200/70">
              <HeroSearch />
              <Quick center />
            </div>
          </div>
        </div>
        <p className="page mt-5 text-[13px] leading-relaxed text-ink-500 lg:mt-24 lg:text-center">{SMALL}</p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- N6 Live demo
// No photograph. Deep ink, and the product itself as the picture: a working
// walk-through of search, list and quotation made from real catalogue packs.
export function HeroDemo() {
  const packs = usePacks(3);
  const qty = ["20 boxes", "50 boxes", "10 boxes"];
  return (
    <section className="relative isolate overflow-hidden bg-ink-900 text-white">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(60rem_30rem_at_85%_0%,rgb(var(--c-brand-700)/0.55),transparent_60%),radial-gradient(40rem_24rem_at_0%_100%,rgb(var(--c-brand-800)/0.6),transparent_60%)]" />
      <div aria-hidden className="absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:48px_48px]" />
      <div className="page grid gap-10 pb-12 pt-10 sm:pt-14 xl:grid-cols-[minmax(0,1fr)_30rem] xl:items-center xl:gap-16 lg:py-20">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-brand-200 ring-1 ring-white/15">{EYEBROW}</p>
          <h1 className="mt-5 font-display text-[2.6rem] font-bold leading-[1] tracking-[-0.04em] sm:text-[3.6rem] lg:text-[4.5rem]">
            Medicine quotes,<br /><span className="bg-gradient-to-r from-brand-200 to-accent-200 bg-clip-text text-transparent">in one list.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">{INTRO}</p>
          <div className="mt-8 max-w-xl space-y-3.5">
            <HeroSearch />
            <Quick dark />
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/business-enquiry" className="btn btn-lg btn-primary flex-1 sm:flex-none"><Building2 size={18} aria-hidden /> Start a business enquiry</Link>
            <Link to="/products" className="btn btn-lg flex-1 border border-white/30 bg-white/5 text-white hover:bg-white/10 sm:flex-none"><ClipboardList size={18} aria-hidden /> Browse the catalogue</Link>
          </div>
          <p className="mt-6 max-w-xl text-[13px] leading-relaxed text-white/65">{SMALL}</p>
        </div>
        <div className="relative min-w-0 lg:max-w-xl" aria-label="Example of how a quote list is built">
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] px-4 py-3.5 ring-1 ring-white/15 motion-safe:animate-[otd-rise_.6s_.1s_both]">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-[12px] font-bold">1</span>
              <Search size={16} className="text-white/60" aria-hidden />
              <span className="text-[15px] text-white/90">Cetirizine<span aria-hidden className="ml-0.5 inline-block h-4 w-px translate-y-0.5 bg-brand-200 motion-safe:animate-pulse" /></span>
            </div>
            <div className="rounded-2xl bg-white text-ink-900 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.7)] motion-safe:animate-[otd-rise_.6s_.35s_both]">
              <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
                <p className="flex items-center gap-2 text-[13px] font-semibold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-[12px] font-bold text-white">2</span> Quote list</p>
                <span className="rounded-full bg-accent-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-accent-800">Example</span>
              </div>
              <ul className="divide-y divide-ink-100 px-1.5">
                {packs.length === 0 && Array.from({ length: 3 }).map((_, i) => <li key={i} className="px-2.5 py-2"><span className="skeleton block h-11 rounded-lg" /></li>)}
                {packs.map((p, i) => (
                  <li key={p.id}>
                    <Link to={`/products/${p.slug}`} className="flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-ink-50">
                      <span className="block h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-ink-50"><ProductImage src={productImage(p)} alt="" pad="p-0.5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">{titleCase(p.name)}</span>
                        {p.genericName && <span className="block truncate text-[11px] text-ink-500">{titleCase(p.genericName)}</span>}
                      </span>
                      <span className="shrink-0 text-xs text-ink-500 tabular">{qty[i]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-brand-600 px-4 py-3.5 motion-safe:animate-[otd-rise_.6s_.6s_both]">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[12px] font-bold text-brand-800">3</span>
              <PackageCheck size={18} aria-hidden />
              <span className="text-[14px] font-semibold">The supplier sends the quotation</span>
              <Check size={18} className="ml-auto text-brand-100" aria-hidden />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
