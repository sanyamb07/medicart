import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ChevronRight, ClipboardList, Factory, FileText, Globe2, Mail, MessageCircle, Sparkles, X } from "lucide-react";
import QuoteButton from "../../components/QuoteButton";
import { ProductImage } from "../../components/product/bits";
import { productImage } from "../../lib/illustration";
import { titleCase } from "../../lib/categories";
import { categoryPath, makerPath } from "../../lib/paths";
import { ENQUIRY_MARKETS, RX_TAG } from "../../lib/features";
import { quoteList, useQuoteList } from "../../lib/quote";
import type { Product } from "../../types";
import { GUIDES, fmt, useCatalogueFacts, useCategoryPacks, useContact, usePhotoPacks } from "./shared";
import { PHARMACY_HEROES } from "./PharmacyHeroes";
import { counterTreatment, previewCounterHero } from "../../lib/homeVariant";
import { catalogueFaqs } from "../../lib/catalogueFaqs";
import { AnnotatedListing, ClosingPanel, HeroDetail, ListOnLacquer, STONE, WALNUT, WALNUT_DARK, STONE_EDGE } from "./CounterTreatments";

// Direction D, "Counter to Catalogue" (owner-approved 31 Dec 2026; design
// preview ?home=g). The approved counter-final hero, then three steps of the
// real journey: Find it, Check it, List it. Real catalogue data and working
// controls come first; photos support them. On phones every section shows
// its controls before its photo. Photos marked "Stand-in" are placeholders
// for the planned images X1-X5 (docs/design/strategy/image-production-plan.md).
// Nothing here is a price, stock level, approval, certification or claim of
// supply to a country.

const WALL = "#F1EBE2";
const OAK = "#B8986B";
const INK = "text-brand-950";


function Kicker({ n, children }: { n: number; children: string }) {
  return (
    <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-700">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-[12px] tracking-normal text-white">{n}</span>
      {children}
    </p>
  );
}

/** A photo with a fixed shape (no layout shift), lazy below the hero. */
function Photo({ src, srcSet, alt, aspect, position = "50% 50%", standIn, className = "" }: { src: string; srcSet?: string; alt: string; aspect: string; position?: string; standIn?: string; className?: string }) {
  return (
    <figure className={`relative overflow-hidden rounded-[1.5rem] bg-[#E9E1D6] ${aspect} ${className}`}>
      <img src={src} srcSet={srcSet} sizes="(min-width: 1024px) 560px, 100vw" alt={alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: position }} />
      {standIn && <figcaption className="absolute left-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white">Stand-in photo · {standIn}</figcaption>}
    </figure>
  );
}

function PackCard({ p, even = false }: { p: Product | null; even?: boolean }) {
  if (!p) return <span className="skeleton block h-[19.5rem] rounded-2xl" />;
  return (
    <div className="flex h-full flex-col rounded-2xl bg-white p-3 ring-1 ring-black/[0.06] shadow-[0_1px_0_rgba(0,0,0,0.04),-6px_12px_22px_-16px_rgba(60,40,20,0.5)] transition-transform motion-safe:hover:-translate-y-0.5">
      <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className={`block aspect-[4/3] rounded-xl bg-[#F7F5F1] ${even ? "overflow-hidden" : ""}`}>
        <ProductImage src={productImage(p)} alt="" pad="p-2" sizes="(min-width: 1024px) 200px, 60vw" />
      </Link>
      {even ? <span className="mt-2.5 block h-5">{p.requiresPrescription && <span className="inline-block rounded-md bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-800">{RX_TAG}</span>}</span>
        : p.requiresPrescription && <span className="mt-2.5 w-fit rounded-md bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-800">{RX_TAG}</span>}
      <Link to={`/products/${p.slug}`} className={`mt-1.5 line-clamp-2 ${even ? "min-h-[2.6em]" : ""} text-[15px] font-semibold leading-snug text-ink-900 hover:text-brand-700`}>{titleCase(p.name)}</Link>
      <p className="truncate text-[13px] text-ink-600">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</p>
      <div className="mt-auto pt-3"><QuoteButton product={p} className="btn-sm w-full" /></div>
    </div>
  );
}

// 1. FIND IT: the catalogue set out on a counter. Group chips swap which real
// products (genuine pack photos only) stand on the oak.
function FindIt({ tv }: { tv?: string }) {
  const f = useCatalogueFacts();
  const cats = f.categories;
  const [slug, setSlug] = useState<string | null>(null);
  const active = slug ?? cats[0]?.slug ?? "";
  const packs = useCategoryPacks(active, 6);
  const list: (Product | null)[] = packs.length ? packs : Array.from({ length: 6 }, () => null);
  const current = cats.find((c) => c.slug === active);
  return (
    <section aria-labelledby="g-find" className="pt-12 sm:pt-16">
      <div className="page">
        <Kicker n={1}>Find it</Kicker>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h2 id="g-find" className={`text-[1.75rem] font-bold leading-tight tracking-[-0.025em] sm:text-[2.25rem] ${INK}`}>The catalogue, set out on the counter</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-600 sm:text-base">
              {f.total ? `${fmt(f.total)} medicines marketed in India` : "Medicines marketed in India"}, by brand, composition or manufacturer.
              {f.withPhoto ? ` ${fmt(f.withPhoto)} show the maker's own pack photo; the rest show a clearly marked illustration.` : ""}
            </p>
          </div>
          <div className="flex gap-4 text-sm font-semibold">
            <Link to="/products" className="tap-y inline-flex items-center gap-0.5 text-brand-700 hover:underline">All medicines <ChevronRight size={16} aria-hidden /></Link>
            <Link to="/ingredients" className="tap-y inline-flex items-center gap-0.5 text-brand-700 hover:underline">Ingredients A–Z <ChevronRight size={16} aria-hidden /></Link>
          </div>
        </div>
        <div role="group" aria-label="Medicine groups" className="no-scrollbar -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {(cats.length ? cats : Array.from({ length: 7 }, () => null)).map((c, i) => c ? (
            <button key={c.slug} type="button" aria-pressed={c.slug === active} onClick={() => setSlug(c.slug)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition-colors ${c.slug === active ? "bg-brand-950 text-white ring-brand-950" : "bg-white text-ink-800 ring-ink-200 hover:ring-brand-300"}`}>
              {c.name} <span className={c.slug === active ? "text-white/70" : "text-ink-500"}>{fmt(c.productCount)}</span>
            </button>
          ) : <span key={i} className="skeleton h-9 w-28 shrink-0 rounded-full" />)}
        </div>
      </div>

      {/* the counter: a wall with a level oak edge; the cards stand on it (stand-in for photo X2) */}
      <div className="relative mt-6" style={{ background: tv
        ? `linear-gradient(to bottom, ${STONE} 0, ${STONE} 62%, ${STONE_EDGE} 62%, ${STONE_EDGE} calc(62% + 10px), ${WALNUT} calc(62% + 10px), ${WALNUT_DARK} 100%)`
        : `linear-gradient(to bottom, ${WALL} 0, ${WALL} 62%, #A8885A 62%, ${OAK} calc(62% + 3px), #C9AD82 100%)` }}>
        <div aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 h-[62%] opacity-[0.35] ${tv ? "hidden" : ""}`} style={{ backgroundImage: "repeating-linear-gradient(90deg, transparent 0 calc(16.66% - 2px), rgba(120,90,50,0.18) calc(16.66% - 2px) 16.66%), repeating-linear-gradient(180deg, transparent 0 calc(25% - 2px), rgba(120,90,50,0.14) calc(25% - 2px) 25%)" }} />
        <ul key={active} aria-label={current ? `${current.name}: medicines with the maker's pack photo` : "Medicines"} className="no-scrollbar page relative flex snap-x snap-mandatory gap-3 overflow-x-auto pb-8 pt-8 motion-safe:animate-[otd-hero-in_0.4s_ease-out_both] sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible lg:grid-cols-6 lg:pb-10 lg:pt-10">
          {list.map((p, i) => <li key={p?.slug ?? i} className="w-[62%] shrink-0 snap-start min-[480px]:w-[42%] sm:w-auto"><PackCard p={p} even={!!tv} /></li>)}
        </ul>
        {current && (
          <div className="page relative pb-6">
            <Link to={categoryPath(current.slug)} className="inline-flex items-center gap-1 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-ink-900 ring-1 ring-black/5 hover:bg-white">
              All {fmt(current.productCount)} in {current.name} <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

// 2. CHECK IT: one real listing, read the way a buyer reads it, next to the
// guides that help check a supplier.
function CheckIt({ tv }: { tv?: string }) {
  const packs = usePhotoPacks();
  const p = packs[2] ?? packs[0] ?? null;
  const maker = p ? (p.manufacturer ?? p.maker?.name ?? null) : null;
  const marketed = p && !maker ? p.manufacturerInfo?.replace(/^marketed by\s*/i, "").replace(/\.$/, "") ?? null : null;
  const facts: [string, string | null | undefined][] = p ? [
    ["Composition", p.genericName ? titleCase(p.genericName) : null],
    ["Strength", p.strength],
    ["Pack", p.packSize],
    [maker ? "Manufacturer" : "Marketed by", maker ?? marketed],
    ["Prescription", p.requiresPrescription ? "Prescription medicine (Rx)" : "Not marked as prescription-only"],
  ] : [];
  const guides = GUIDES.filter((g) => /certificate|who-gmp|documents/.test(g.to));
  return (
    <section aria-labelledby="g-check" className="page grid gap-8 py-14 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14">
      <div>
        <Kicker n={2}>Check it</Kicker>
        <h2 id="g-check" className={`mt-3 text-[1.75rem] font-bold leading-tight tracking-[-0.025em] sm:text-[2.25rem] ${INK}`}>Know exactly what you're asking for</h2>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-600 sm:text-base">Every listing shows what the pack says: composition, strength, pack size and the company behind it. Here is one, as it appears in the catalogue.</p>

        {!tv && <div className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-ink-200 sm:p-5">
          {p ? (
            <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
              <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="block aspect-[4/3] rounded-xl bg-[#F7F5F1] sm:aspect-square"><ProductImage src={productImage(p)} alt="" pad="p-2" sizes="160px" /></Link>
              <div className="min-w-0">
                <Link to={`/products/${p.slug}`} className="text-lg font-semibold leading-snug text-ink-900 hover:text-brand-700">{titleCase(p.name)}</Link>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
                  {facts.filter(([, v]) => v).map(([k, v]) => (
                    <div key={k} className="contents"><dt className="text-ink-500">{k}</dt><dd className="font-medium tabular-nums text-ink-900">{v}</dd></div>
                  ))}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <QuoteButton product={p} className="btn-sm" />
                  <Link to={`/products/${p.slug}`} className="btn btn-sm bg-white text-ink-900 ring-1 ring-ink-200 hover:ring-ink-300">Open the full listing</Link>
                </div>
              </div>
            </div>
          ) : <span className="skeleton block h-48 rounded-xl" />}
        </div>}

        <p className="mt-6 text-[13px] font-semibold uppercase tracking-[0.1em] text-ink-500">Checking a supplier</p>
        <ul className="mt-2 divide-y divide-ink-200 border-y border-ink-200">
          {guides.map((g) => (
            <li key={g.to}>
              <Link to={g.to} className="group flex items-center gap-3 py-3">
                <FileText size={18} className="shrink-0 text-brand-700" aria-hidden />
                <span className="min-w-0 flex-1"><span className="block font-semibold text-ink-900 group-hover:text-brand-700">{g.t}</span><span className="block text-[13px] text-ink-600">{g.b}</span></span>
                <ChevronRight size={18} className="shrink-0 text-ink-400" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
        <Link to="/guides" className="tap-y mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">All buyer guides <ArrowRight size={14} aria-hidden /></Link>
      </div>
      {tv ? <AnnotatedListing p={p} /> : <Photo src="/img/photos/guides-800.webp" srcSet="/img/photos/guides-800.webp 800w, /img/photos/guides-1200.webp 1200w, /img/photos/guides-1600.webp 1600w" alt="" aspect="aspect-[4/3] lg:aspect-[4/5]" position="50% 40%" standIn="X3, documents" className="max-sm:hidden" />}
    </section>
  );
}

// 3. LIST IT: the live quote list and what honestly happens after sending.
function ListIt({ tv }: { tv?: string }) {
  const lines = useQuoteList();
  const c = useContact();
  const n = lines.length;
  const listCard = (
  <section aria-label="Your quote list" className={`${tv === "a" ? "shadow-[0_18px_40px_-20px_rgba(0,0,0,0.55)]" : "mt-6"} rounded-2xl bg-white p-4 ring-1 ring-ink-200 sm:p-5`}>
    <div className="flex items-center justify-between">
      <p className="flex items-center gap-2 font-semibold"><ClipboardList size={18} className="text-brand-600" aria-hidden /> Your list</p>
      <span className="text-sm text-ink-500">{n} {n === 1 ? "medicine" : "medicines"}</span>
    </div>
    {n === 0 ? (
      <p className="mt-2 text-[14px] leading-relaxed text-ink-600">Empty for now. Tap "Add to quote" on any medicine above, or search for one.</p>
    ) : (
      <ul className="mt-3 divide-y divide-ink-100">
        {lines.slice(-4).reverse().map((l) => (
          <li key={l.slug} className="flex items-center gap-3 py-2 text-[14px] motion-safe:animate-[otd-hero-in_0.35s_ease-out_both]">
            <Link to={`/products/${l.slug}`} className="relative -my-2 min-w-0 flex-1 truncate py-2 font-medium hover:text-brand-700">{titleCase(l.name)}</Link>
            <span className="shrink-0 tabular-nums text-ink-500">Qty {fmt(l.qty)}</span>
            <button type="button" onClick={() => quoteList.remove(l.slug)} aria-label={`Remove ${titleCase(l.name)}`} className="icon-btn h-9 w-9 text-ink-400 hover:text-ink-700"><X size={16} aria-hidden /></button>
          </li>
        ))}
        {n > 4 && <li className="py-2 text-[13px] text-ink-500">and {n - 4} more</li>}
      </ul>
    )}
    {tv ? (
      // Owner wording (31 Dec 2026): one primary action, then one plain line per route. For businesses and individuals alike: no "licensed only" line.
      <div className="mt-4">
        <Link to="/quote" className={`btn w-full sm:w-auto ${n ? "btn-primary" : "bg-white text-ink-900 ring-1 ring-ink-300 hover:ring-ink-400"}`}>{n ? "Review and send your list" : "Open your list"} <ArrowRight size={16} aria-hidden /></Link>
        <ul className="mt-3 space-y-2 text-[14px] text-ink-600">
          <li>Buying for a business? <Link to="/business-enquiry" className="tap-inline font-semibold text-brand-700 underline-offset-2 hover:underline">Use the business enquiry form.</Link></li>
          <li>Buying in India? <Link to="/quote?country=IN" className="tap-inline font-semibold text-brand-700 underline-offset-2 hover:underline">Send your list here.</Link></li>
        </ul>
      </div>
    ) : (
    <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
      <Link to="/quote" className={`btn ${n ? "btn-primary" : "bg-white text-ink-900 ring-1 ring-ink-300 hover:ring-ink-400"}`}>{n ? "Review and send" : "Open your list"} <ArrowRight size={16} aria-hidden /></Link>
      <Link to="/business-enquiry" className="btn bg-white text-ink-900 ring-1 ring-ink-300 hover:ring-ink-400">Start a business enquiry</Link>
      <Link to="/quote?country=IN" className="btn bg-white text-ink-900 ring-1 ring-ink-300 hover:ring-ink-400">Enquire from India</Link>
    </div>
    )}
  </section>
  );
  return (
    <section aria-labelledby="g-list" className="bg-[#F6F1E9]">
      <div className="page grid gap-8 py-14 sm:py-20 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-14">
        <div className="lg:order-2">
          <Kicker n={3}>List it</Kicker>
          <h2 id="g-list" className={`mt-3 text-[1.75rem] font-bold leading-tight tracking-[-0.025em] sm:text-[2.25rem] ${INK}`}>One list. One enquiry.</h2>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-600 sm:text-base">Add every medicine with its quantity. The list stays on your device until you send it. An enquiry is not an order.</p>

          {tv !== "a" && listCard}
          {/* Option A on phones (below md): the list on its panel, under the intro. Tablet and desktop keep the panel as its own column, below. */}
          {tv === "a" && <div className="mt-6 md:hidden"><ListOnLacquer>{listCard}</ListOnLacquer></div>}

          {(c.whatsapp || c.email) && (
            <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-600">
              <span>Prefer to talk first?</span>
              {c.whatsapp && <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className="tap-y inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline"><MessageCircle size={16} aria-hidden /> WhatsApp</a>}
              {c.email && <a href={c.email} className="tap-y inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline"><Mail size={16} aria-hidden /> Email</a>}
            </p>
          )}
        </div>
        {tv === "a" ? <div className="hidden md:block lg:order-1"><ListOnLacquer>{listCard}</ListOnLacquer></div> : tv === "b" ? <HeroDetail /> : <Photo src="/img/generated-preview/s2b-list-1536.webp" srcSet="/img/generated-preview/s2b-list-960.webp 960w, /img/generated-preview/s2b-list-1536.webp 1536w" alt="" aspect="aspect-[16/10] sm:aspect-[4/3] lg:aspect-[4/5]" position="72% 45%" standIn="X1, people checking a list" className="lg:order-1" />}
      </div>
    </section>
  );
}

// Manufacturers and countries: a typographic index, no photo.
function MakersAndCountries() {
  const f = useCatalogueFacts();
  return (
    <section aria-label="Manufacturers and countries" className="page grid gap-10 py-14 sm:py-20 lg:grid-cols-[1.6fr_1fr] lg:gap-16">
      <div>
        <h2 className={`text-[1.5rem] font-bold tracking-[-0.02em] sm:text-[1.875rem] ${INK}`}>Browse by manufacturer</h2>
        <p className="mt-1 text-[15px] text-ink-600">Companies whose medicines are listed. A listing is not a partnership with the company.</p>
        <ul className="mt-5 grid grid-cols-1 border-t border-ink-200 sm:grid-cols-2">
          {(f.makers.length ? f.makers : Array.from({ length: 8 }, () => null)).slice(0, 12).map((m, i) => m ? (
            <li key={m.slug} className={`border-b border-ink-200 sm:odd:pr-6 sm:even:pl-6 ${i >= 6 ? "max-sm:hidden" : ""}`}>
              <Link to={makerPath(m.slug)} className="group flex items-center gap-3 py-3">
                <Factory size={17} className="shrink-0 text-ink-400 group-hover:text-brand-700" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium text-ink-900 group-hover:text-brand-700">{m.name}</span>
                <span className="shrink-0 text-[13px] tabular-nums text-ink-500">{fmt(m.products)}</span>
              </Link>
            </li>
          ) : <li key={i} className="border-b border-ink-200 py-3"><span className="skeleton block h-5 w-3/4" /></li>)}
        </ul>
        <Link to="/manufacturers" className="tap-y mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">All manufacturers <ArrowRight size={14} aria-hidden /></Link>
      </div>
      <div className="rounded-[1.5rem] bg-brand-950 p-6 text-white sm:p-8">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-accent-300"><Globe2 size={16} aria-hidden /> Buying from outside India</p>
        <h2 className="mt-3 text-[1.5rem] font-bold leading-tight tracking-[-0.02em] sm:text-[1.75rem]">What you need to know for your country</h2>
        <ul className="mt-5 space-y-1">
          {ENQUIRY_MARKETS.map((m) => (
            <li key={m.code}><Link to={m.path} className="flex items-center justify-between rounded-xl px-3 py-2.5 font-semibold ring-1 ring-white/15 hover:bg-white/10">Businesses in {m.code === "GB" ? "the UK" : m.code === "US" ? "the US" : "Australia"} <ChevronRight size={18} aria-hidden /></Link></li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link to="/wholesale-medicine-procurement" className="tap-inline text-white/85 underline-offset-4 hover:underline">How procurement works</Link>
          <Link to="/pharmaceutical-suppliers-india" className="tap-inline text-white/85 underline-offset-4 hover:underline">Suppliers in India</Link>
        </div>
      </div>
    </section>
  );
}

// The same published answers as the classic home page's FAQ (lib/catalogueFaqs),
// folded so the page stays short. No structured data: the answers are for
// visitors, not a search feature.
function Questions() {
  // The owner removed the "licensed businesses only" and "being listed does not
  // mean approved" wording from this page (31 Dec 2026), so those two answers stay out here.
  const faqs = catalogueFaqs().filter(([q]) => q !== "Who can send an enquiry?" && q !== "Are these products approved in my country?");
  return (
    <section aria-labelledby="g-faq" className="page grid gap-6 pb-14 sm:pb-20 lg:grid-cols-[1fr_2fr] lg:gap-14">
      <div>
        <h2 id="g-faq" className={`text-[1.5rem] font-bold tracking-[-0.02em] sm:text-[1.875rem] ${INK}`}>Questions, answered</h2>
        <p className="mt-1 text-[15px] text-ink-600">Before you send a list.</p>
      </div>
      <div className="divide-y divide-ink-200 rounded-2xl bg-white ring-1 ring-ink-200">
        {faqs.map(([q, a]) => (
          <details key={q} className="group px-4 sm:px-6">
            <summary className="flex min-h-[3.25rem] cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
              {q}
              <ChevronRight size={18} className="shrink-0 text-ink-400 transition-transform group-open:rotate-90" aria-hidden />
            </summary>
            <p className="pb-4 text-[15px] leading-relaxed text-ink-600">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Closing({ tv }: { tv?: string }) {
  const c = useContact();
  return (
    <section aria-labelledby="g-close" className="page pb-16 sm:pb-20">
      <div className="grid overflow-hidden rounded-[1.75rem] bg-white ring-1 ring-ink-200 lg:grid-cols-[1.1fr_1fr]">
        <div className="p-6 sm:p-10">
          <h2 id="g-close" className={`text-[1.75rem] font-bold leading-tight tracking-[-0.025em] sm:text-[2.25rem] ${INK}`}>Start with one medicine.</h2>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-600 sm:text-base">Search by brand, salt or manufacturer, add what you need, and send one enquiry when your list is ready.</p>
          <div className="mt-6 grid gap-3 sm:flex">
            <Link to="/products" className="btn btn-lg btn-primary">Search medicines <ArrowRight size={18} aria-hidden /></Link>
            <Link to="/business-enquiry" className="btn btn-lg bg-white text-ink-900 ring-1 ring-ink-300 hover:ring-ink-400">Start a business enquiry</Link>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <li className="flex items-center gap-1.5 text-ink-600"><Check size={15} className="text-brand-600" aria-hidden /> Free to search and enquire</li>
            {c.aiEnabled && <li><button type="button" onClick={c.openAssistant} className="tap-y inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline"><Sparkles size={15} aria-hidden /> Ask OneTrueDose AI</button></li>}
          </ul>
        </div>
        {tv ? <ClosingPanel /> : <Photo src="/img/generated-preview/s2a-drawer-1536.webp" srcSet="/img/generated-preview/s2a-drawer-960.webp 960w, /img/generated-preview/s2a-drawer-1536.webp 1536w" alt="" aspect="aspect-[4/3] lg:aspect-auto lg:min-h-full" position="88% 60%" standIn="X5, a list being written" className="rounded-none max-sm:hidden" />}
      </div>
    </section>
  );
}

export default function DirectionCounter() {
  const tv = counterTreatment();
  const Hero = PHARMACY_HEROES[previewCounterHero() ?? "counter-g"] ?? PHARMACY_HEROES["counter-g"];
  return (
    // The counter home's colours (teal actions, navy depth) apply inside this
    // wrapper only, from the first byte of HTML: header, footer and inner pages keep theirs.
    <div data-home-palette="home-f" className="bg-[#FBF8F3]">
      <Hero />
      <FindIt tv={tv} />
      <CheckIt tv={tv} />
      <ListIt tv={tv} />
      <MakersAndCountries />
      <Questions />
      <Closing tv={tv} />
    </div>
  );
}
