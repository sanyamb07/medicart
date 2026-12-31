import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, ClipboardList, Pause, Play } from "lucide-react";
import SearchBox from "../SearchBox";
import { useProductsBySlug } from "../ProductRail";
import { ProductImage } from "../product/bits";
import { productImage } from "../../lib/illustration";
import { SEARCH_SUGGESTIONS, titleCase } from "../../lib/categories";
import { useSearchHistory } from "../../lib/prefs";
import { homeSafe } from "../../lib/homeShowcase";
import type { Product } from "../../types";

// OneTrueDose home hero: the catalogue wall (owner-approved 31 Dec 2026).
// A centred headline and search, framed on large screens by columns of real
// manufacturer packs drifting slowly up and down; on phones the words come
// first and one quiet row of packs follows.
//
// The 23 packs are manufacturer photographs from the catalogue, each checked
// against the live catalogue (active, image verified and QA-passed, source:
// the manufacturer's own catalogue). Chosen for colour balance (cool and warm
// alternate) and from everyday medicine groups only: no controlled, hormonal,
// oncology or erectile-dysfunction packs. homeSafe() filters again at run
// time. Change the lists only with the same checks.
//
// Motion: 70-170 s per loop; paused on hover, on keyboard focus and by the
// pause button (WCAG 2.2.2); still for prefers-reduced-motion. The moving
// packs are decorative for assistive technology and the Tab key: the same
// products are reached through search and "Browse the catalogue".

const EYEBROW = "Medicine sourcing for licensed businesses";

const INTRO = "Search more than 3,000 medicines marketed in India by brand or composition, put them on one list, and receive a quotation from a licensed supplier.";

const SMALL = "Outside India, for licensed businesses only, subject to local regulations. Buyers in India are welcome too.";

export const WALL_A = ["cetriheal-tab-523", "zoviclovir-400mg-3280", "citicoheal-500mg-554", "naproheal-500mg-1918", "uriheal-100mg-3034", "telmaheal-80mg-2773", "esoheal-20mg-898", "carvenol-25mg-452", "finobrate-145-1044", "torseheal-10mg-2939", "refaxinol-550mg-2353", "angiotensin-10mg-120"];

export const WALL_B = ["amloheal-5mg-89", "fluconaz-150mg-1075", "metform-sr-1000mg-1713", "nebivol-5mg-1930", "itrotab-100mg-1341", "clariface-500mg-558", "pantodice-40mg-2119", "valclovir-1000mg-3050", "ursodec-300mg-3038", "atenheal-100mg-190", "celeheal-200mg-486"];

function usePacks(n: number, slugs: string[]): Product[] {
  const picks = useProductsBySlug(slugs);
  return picks.products
    .filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p))
    .sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug))
    .slice(0, n);
}

function Quick({ dark = false, center = false }: { dark?: boolean; center?: boolean }) {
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

function HeroSearch({ always = false }: { always?: boolean }) {
  return (
    <div id="hero-search" className={always ? "" : "hidden lg:block"}>
      <SearchBox variant="hero" />
    </div>
  );
}

function useReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(m.matches);
    const on = () => setReduce(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduce;
}

function PackTile({ p, hidden, size = "w-40 sm:w-48 lg:w-56" }: { p: Product | null; hidden?: boolean; size?: string }) {
  if (!p) return <li className={`${size} shrink-0`}><span className="skeleton block aspect-[5/4] rounded-[1.25rem]" /></li>;
  return (
    <li className={`${size} shrink-0`} aria-hidden={hidden || undefined}>
      <Link to={`/products/${p.slug}`} tabIndex={hidden ? -1 : undefined} className="group block">
        <span className="block aspect-[5/4] overflow-hidden rounded-[1.25rem] bg-white shadow-[0_1px_2px_rgba(16,40,48,0.06),0_24px_48px_-32px_rgba(16,40,48,0.35)] ring-1 ring-ink-200/60 transition-[transform,box-shadow] duration-500 group-hover:-translate-y-1 group-hover:shadow-[0_1px_2px_rgba(16,40,48,0.06),0_30px_60px_-30px_rgba(16,40,48,0.45)]">
          <ProductImage src={productImage(p)} alt="" pad="p-3 sm:p-4" sizes="224px" />
        </span>
        <span className="mt-2.5 block truncate px-1 text-[13px] font-semibold text-ink-800">{titleCase(p.name)}</span>
        {p.genericName && <span className="block truncate px-1 text-[12px] text-ink-500">{titleCase(p.genericName)}</span>}
      </Link>
    </li>
  );
}

function PackWall({ tone = "light", rows = 2, decorative = false, held }: { tone?: "light" | "dark"; rows?: 1 | 2; decorative?: boolean; held?: boolean }) {
  const a = usePacks(12, WALL_A);
  const b = usePacks(11, WALL_B);
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const still = reduce || paused || !!held;
  const row = (list: Product[], dir: "l" | "r", secs: number) => {
    const items = list.length ? [...list, ...list] : Array.from({ length: 12 }).map(() => null);
    return (
      <div className={`${still ? "no-scrollbar overflow-x-auto" : "overflow-hidden"} [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]`}>
        <ul
          className="flex w-max gap-4 px-4 sm:gap-5 lg:gap-6"
          style={still ? undefined : { animation: `otd-marquee${dir === "r" ? "-r" : ""} ${secs}s linear infinite` }}
        >
          {items.map((p, i) => <PackTile key={i} p={p} hidden={decorative || i >= list.length} />)}
        </ul>
      </div>
    );
  };
  return (
    <div className="group/wall relative space-y-5 sm:space-y-7 [&:focus-within_ul]:[animation-play-state:paused] [&:hover_ul]:[animation-play-state:paused]">
      {row(a, "l", 150)}
      {rows === 2 && <div className="hidden sm:block">{row(b, "r", 170)}</div>}
      {!reduce && held === undefined && (
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          aria-pressed={paused}
          aria-label={paused ? "Play the moving pack rows" : "Pause the moving pack rows"}
          className={`absolute -bottom-2 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full ring-1 transition-colors sm:right-8 ${tone === "dark" ? "bg-white/10 text-white ring-white/25 hover:bg-white/20" : "bg-white text-ink-600 ring-ink-200 hover:text-ink-900"}`}
        >
          {paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
        </button>
      )}
    </div>
  );
}

function PackColumn({ list, dir, secs, still, hideFrom }: { list: Product[]; dir: "up" | "down"; secs: number; still: boolean; hideFrom?: string }) {
  const items = list.length ? [...list, ...list] : Array.from({ length: 8 }).map(() => null);
  return (
    <div className={`h-full overflow-hidden ${hideFrom ?? ""}`}>
      <ul className="flex flex-col gap-5" style={still ? undefined : { animation: `otd-col-${dir} ${secs}s linear infinite` }}>
        {items.map((p, i) => (
          <li key={i}>
            {p ? (
              <Link to={`/products/${p.slug}`} tabIndex={-1} className="group block">
                <span className="block aspect-[5/4] overflow-hidden rounded-[1.1rem] bg-white shadow-[0_1px_2px_rgba(16,40,48,0.05),0_22px_44px_-30px_rgba(16,40,48,0.4)] ring-1 ring-ink-200/60 transition-transform duration-500 group-hover:-translate-y-0.5">
                  <ProductImage src={productImage(p)} alt="" pad="p-3" sizes="200px" />
                </span>
                <span className="mt-2 block truncate px-0.5 text-[12px] font-semibold text-ink-700">{titleCase(p.name)}</span>
              </Link>
            ) : <span className="skeleton block aspect-[5/4] rounded-[1.1rem]" />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PauseButton({ paused, onClick, className }: { paused: boolean; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={paused}
      aria-label={paused ? "Play the moving packs" : "Pause the moving packs"}
      className={`h-9 w-9 items-center justify-center rounded-full bg-white text-ink-600 ring-1 ring-ink-200 hover:text-ink-900 ${className}`}
    >
      {paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
    </button>
  );
}

export default function CatalogueWallHero() {
  const a = usePacks(12, WALL_A);
  const b = usePacks(11, WALL_B);
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const still = reduce || paused;
  const cols = [a.filter((_, i) => i % 2 === 0), b.filter((_, i) => i % 2 === 0), b.filter((_, i) => i % 2 === 1), a.filter((_, i) => i % 2 === 1)];
  return (
    <section className="relative isolate overflow-hidden bg-[radial-gradient(70rem_36rem_at_50%_40%,rgb(var(--c-canvas))_35%,rgb(var(--c-sage))_100%)]">
      {/* Large screens: two columns of packs on each side of the words. */}
      <div aria-hidden className="pointer-events-auto absolute inset-y-0 left-0 right-0 -z-10 mx-auto hidden max-w-[90rem] justify-between px-6 lg:flex [mask-image:linear-gradient(180deg,transparent,black_14%,black_86%,transparent)] [&:hover_ul]:[animation-play-state:paused] [&:focus-within_ul]:[animation-play-state:paused]">
        <div className="grid h-full w-[10.5rem] grid-cols-1 gap-5 xl:w-[23rem] xl:grid-cols-2">
          <PackColumn list={cols[0]} dir="up" secs={70} still={still} hideFrom="hidden xl:block" />
          <PackColumn list={cols[1]} dir="down" secs={80} still={still} />
        </div>
        <div className="grid h-full w-[10.5rem] grid-cols-1 gap-5 xl:w-[23rem] xl:grid-cols-2">
          <PackColumn list={cols[2]} dir="up" secs={76} still={still} />
          <PackColumn list={cols[3]} dir="down" secs={86} still={still} hideFrom="hidden xl:block" />
        </div>
      </div>
      <div className="page relative pb-6 pt-7 text-center sm:pb-12 sm:pt-14 lg:flex lg:min-h-[44rem] lg:flex-col lg:items-center lg:justify-center lg:py-16">
        <div className="mx-auto max-w-[44rem] lg:max-w-[36rem] xl:max-w-[42rem]">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-700 sm:text-[12px]">
            <span aria-hidden className="hidden h-1.5 w-1.5 rounded-full bg-accent-400 sm:inline-block" /> {EYEBROW}
          </p>
          <h1 className="mt-4 font-display text-[2.5rem] font-extrabold leading-[0.94] min-[400px]:text-[2.75rem] tracking-[-0.045em] text-ink-900 sm:mt-5 sm:text-[4.25rem] lg:text-[4.25rem] xl:text-[5rem]">
            <span className="sm:whitespace-nowrap">Medicine quotes,</span>
            <span className="block text-brand-600">in one list.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-[34rem] text-[15px] leading-relaxed text-ink-600 sm:mt-6 sm:text-[17px]">{INTRO}</p>
          <div className="mt-6 text-left sm:mt-8">
            <HeroSearch />
            <div className="mt-3"><Quick center /></div>
          </div>
          <div className="mt-5 grid gap-3 sm:mt-7 sm:flex sm:justify-center">
            <Link to="/products" className="btn btn-lg btn-primary"><ClipboardList size={18} aria-hidden /> Browse the catalogue</Link>
            <Link to="/business-enquiry" className="btn btn-lg btn-secondary"><Building2 size={18} aria-hidden /> Start a business enquiry</Link>
          </div>
          <p className="mx-auto mt-4 max-w-[30rem] text-[12px] leading-relaxed text-ink-500 sm:mt-5 sm:text-[13px]">{SMALL}</p>
        </div>
        {!reduce && <PauseButton paused={paused} onClick={() => setPaused((v) => !v)} className="absolute bottom-5 right-4 hidden lg:inline-flex" />}
      </div>
      {/* Phones and tablets: one quiet row after the actions. */}
      <div className="relative pb-10 lg:hidden">
        <div aria-hidden><PackWall rows={1} decorative held={still} /></div>
        {!reduce && <PauseButton paused={paused} onClick={() => setPaused((v) => !v)} className="absolute bottom-0 right-4 inline-flex" />}
      </div>
    </section>
  );
}
