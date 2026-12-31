import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, Building2, ClipboardList, Pause, Play } from "lucide-react";
import { ProductImage } from "../product/bits";
import { productImage } from "../../lib/illustration";
import { titleCase } from "../../lib/categories";
import { homeSafe } from "../../lib/homeShowcase";
import { api, type Envelope } from "../../lib/api";
import type { Product } from "../../types";
import { EYEBROW, INTRO, SMALL, HeroSearch, Img, Quick, usePacks } from "./NewHeroes";

// Design review only: round 3, eight hero concepts chosen with
// ?hero=concept-1 … concept-8 on the dev server. Concept 2 is the round-2
// cinematic hero (n1); concept 3 is the refined catalogue wall (n2).
// Every pack shown is a manufacturer photograph from the catalogue.

// Curated for colour balance: cool and warm packs alternate along each row.
// Only everyday medicine groups (no controlled, hormonal or oncology packs).
const WALL_A = ["cetriheal-tab-523", "zoviclovir-400mg-3280", "citicoheal-500mg-554", "naproheal-500mg-1918", "uriheal-100mg-3034", "telmaheal-80mg-2773", "esoheal-20mg-898", "carvenol-25mg-452", "finobrate-145-1044", "torseheal-10mg-2939", "refaxinol-550mg-2353", "angiotensin-10mg-120"];
const WALL_B = ["amloheal-5mg-89", "fluconaz-150mg-1075", "metform-sr-1000mg-1713", "nebivol-5mg-1930", "itrotab-100mg-1341", "clariface-500mg-558", "pantodice-40mg-2119", "valclovir-1000mg-3050", "ursodec-300mg-3038", "atenheal-100mg-190", "celeheal-200mg-486"];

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

function Ctas({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  return (
    <div className={`grid gap-3 ${compact ? "grid-cols-2 sm:flex sm:flex-wrap" : "sm:flex sm:flex-wrap"}`}>
      <Link to="/products" className={`btn btn-lg ${compact ? "px-3 text-[15px] sm:px-6" : ""} ${dark ? "bg-white text-ink-900 hover:bg-brand-50" : "btn-primary"}`}>
        <ClipboardList size={18} aria-hidden /> Browse the catalogue
      </Link>
      <Link to="/business-enquiry" className={`btn btn-lg ${compact ? "px-3 text-[15px] sm:px-6" : ""} ${dark ? "border border-white/35 bg-transparent text-white hover:bg-white/10" : "btn-secondary"}`}>
        <Building2 size={18} aria-hidden /> {compact ? <><span className="sm:hidden">Business enquiry</span><span className="hidden sm:inline">Start a business enquiry</span></> : "Start a business enquiry"}
      </Link>
    </div>
  );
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

// Two rows drifting in opposite directions, very slowly; paused on hover,
// on keyboard focus, by the button, and for anyone who asks for less motion
// (then the rows simply scroll by hand).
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

// ------------------------------------------------------------ 1 Editorial
// A health-magazine opening spread: a serif headline across the page, then a
// captioned photograph beside the copy, set on a narrow column grid.
export function Concept1Editorial() {
  return (
    <section className="bg-canvas">
      <div className="page pb-10 pt-8 sm:pt-12 lg:pb-16 lg:pt-10">
        <div className="flex items-center justify-between gap-4 border-b border-ink-900 pb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-700 sm:text-[12px]">
          <span>{EYEBROW}</span>
          <span className="hidden sm:inline">3,000+ medicines · India</span>
        </div>
        <h1 className="mt-6 font-[Instrument_Serif,Georgia,serif] text-[3rem] leading-[0.92] tracking-[-0.015em] text-ink-900 sm:text-[5rem] lg:mt-6 lg:text-[6.25rem]">
          Medicine quotes, <em className="text-brand-700">in one list.</em>
        </h1>
        <div className="mt-6 grid gap-8 lg:mt-8 lg:grid-cols-12 lg:gap-10">
          <div className="order-2 lg:order-1 lg:col-span-7">
            <figure>
              <div className="aspect-[4/3] overflow-hidden sm:aspect-[3/2]">
                <Img name="c1" w={[800, 1200, 1600]} sizes="(min-width: 1024px) 46rem, 100vw" mob="c1-m" alt="A young woman reading the label on a medicine bottle in soft daylight" className="object-[60%_40%]" />
              </div>
              <figcaption className="mt-2 text-[12px] text-ink-500">Search by composition and compare every brand that contains it.</figcaption>
            </figure>
          </div>
          <div className="order-1 min-w-0 lg:order-2 lg:col-span-5 lg:border-l lg:border-ink-200 lg:pl-10">
            <p className="text-[17px] leading-relaxed text-ink-700 lg:text-lg">{INTRO}</p>
            <div className="mt-7 space-y-3.5">
              <HeroSearch />
              <Quick />
            </div>
            <div className="mt-7"><Ctas /></div>
            <p className="mt-6 text-[13px] leading-relaxed text-ink-500">{SMALL}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ 3 Catalogue wall (refined N2)
// The product is the picture. A powerful centred headline and search, framed
// on large screens by columns of real manufacturer packs drifting slowly up
// and down, like a catalogue being leafed through. On phones the words come
// first and one quiet row of packs follows.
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

export function Concept3CatalogueWall() {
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

// ------------------------------------------------------------ 4 Minimal luxury
// Quiet, like a fine retail house: one genuine pack, large, on a plinth of
// light; small precise type; an index of ways in instead of buttons and badges.
export function Concept4Minimal() {
  const [pack] = usePacks(1, ["citicoheal-500mg-554"]);
  return (
    <section className="bg-ink-50">
      <div className="page grid gap-10 pb-12 pt-8 sm:pt-12 lg:min-h-[40rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-16 lg:py-16">
        <div className="min-w-0 max-w-[30rem]">
          <p className="text-[12px] tracking-[0.08em] text-ink-500">{EYEBROW}</p>
          <h1 className="mt-6 font-display text-[2.4rem] font-medium leading-[1.05] tracking-[-0.03em] text-ink-900 sm:text-[3.25rem] lg:text-[3.75rem]">
            Medicine quotes,<br />in one list.
          </h1>
          <p className="mt-6 text-[15px] leading-[1.75] text-ink-600">{INTRO}</p>
          <div className="mt-8"><HeroSearch /></div>
          <div className="mt-4"><Quick /></div>
          <ul className="mt-8 divide-y divide-ink-200 border-y border-ink-200 text-[15px]">
            <li><Link to="/products" className="flex items-center justify-between py-3.5 font-medium text-ink-900 hover:text-brand-700">Browse the catalogue <ArrowRight size={16} aria-hidden /></Link></li>
            <li><Link to="/business-enquiry" className="flex items-center justify-between py-3.5 font-medium text-ink-900 hover:text-brand-700">Start a business enquiry <ArrowRight size={16} aria-hidden /></Link></li>
            <li><Link to="/manufacturers" className="flex items-center justify-between py-3.5 text-ink-600 hover:text-brand-700">Manufacturers <ArrowRight size={16} aria-hidden /></Link></li>
          </ul>
          <p className="mt-6 text-[12px] leading-relaxed text-ink-500">{SMALL}</p>
        </div>
        <div className="relative mx-auto flex aspect-square w-full max-w-[34rem] items-center justify-center">
          <div aria-hidden className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle_at_50%_40%,white,rgb(var(--c-ink-100))_70%)]" />
          <div aria-hidden className="absolute bottom-[20%] left-1/2 h-6 w-[58%] -translate-x-1/2 rounded-[100%] bg-ink-900/15 blur-xl" />
          {pack ? (
            <Link to={`/products/${pack.slug}`} className="relative block w-[72%] transition-transform duration-700 hover:-translate-y-1">
              <span className="block aspect-[5/4]"><ProductImage src={productImage(pack)} alt="" pad="p-0" eager sizes="(min-width: 1024px) 26rem, 70vw" /></span>
              <span className="mt-5 block text-center text-[13px] text-ink-600">{titleCase(pack.name)} · {titleCase(pack.genericName ?? "")}</span>
            </Link>
          ) : <span className="skeleton relative block aspect-[5/4] w-[72%] rounded-2xl" />}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ 5 Bold type
// The headline is the whole design: set very large across the page, with
// real packs dropped into the line like words.
function InlinePack({ p }: { p?: Product }) {
  return (
    <span aria-hidden className="mx-[0.08em] inline-block h-[0.78em] w-[1.15em] translate-y-[0.06em] overflow-hidden rounded-[0.18em] bg-white align-baseline shadow-[0_10px_30px_-14px_rgba(16,40,48,0.45)] ring-1 ring-ink-200">
      {p && <ProductImage src={productImage(p)} alt="" pad="p-[0.05em]" eager sizes="160px" />}
    </span>
  );
}

export function Concept5BoldType() {
  const packs = usePacks(2, ["cetriheal-tab-523", "zoviclovir-400mg-3280"]);
  return (
    <section className="bg-canvas">
      <div className="page pb-10 pt-8 sm:pt-12 lg:pb-14 lg:pt-14">
        <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-brand-700">{EYEBROW}</p>
        <h1 className="mt-4 font-display text-[3.1rem] font-extrabold leading-[0.92] tracking-[-0.055em] text-ink-900 sm:text-[5.5rem] lg:text-[8.5rem] xl:text-[9.5rem]">
          Medicine <InlinePack p={packs[0]} />quotes,<br />
          <span className="text-brand-600">in one <InlinePack p={packs[1]} />list.</span>
        </h1>
        <div className="mt-8 grid gap-8 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start lg:gap-16">
          <div className="min-w-0">
            <p className="max-w-xl text-base leading-relaxed text-ink-600 sm:text-lg">{INTRO}</p>
            <p className="mt-4 max-w-xl text-[13px] leading-relaxed text-ink-500">{SMALL}</p>
          </div>
          <div className="min-w-0 space-y-4">
            <HeroSearch />
            <Quick />
            <Ctas />
          </div>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ 6 Human-centred
// Who it is for, shown by people rather than told: three portraits as a row
// of equals under a plain headline.
export function Concept6People() {
  const people = [
    { name: "c6a", label: "Pharmacies and distributors", alt: "A healthcare professional in a white coat smiling in a bright room" },
    { name: "c6b", label: "Buyers in India", alt: "A smiling man reading messages on his phone at home" },
    { name: "c6c", label: "Families and carers", alt: "A young man helping an older man sort his medicines at a table" },
  ];
  return (
    <section className="bg-canvas">
      <div className="page pb-10 pt-8 sm:pt-12 lg:pb-14 lg:pt-14">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-brand-700">{EYEBROW}</p>
            <h1 className="mt-4 font-display text-[2.6rem] font-bold leading-[0.98] tracking-[-0.04em] text-ink-900 sm:text-[3.75rem] lg:text-[4.75rem]">
              Medicine quotes, <span className="text-brand-600">in one list.</span>
            </h1>
          </div>
          <div className="min-w-0">
            <p className="text-base leading-relaxed text-ink-600 sm:text-lg">{INTRO}</p>
            <div className="mt-6"><HeroSearch /></div>
            <div className="mt-5"><Ctas /></div>
          </div>
        </div>
        <ul className="no-scrollbar -mx-4 mt-8 flex snap-x gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:px-0 lg:mt-12">
          {people.map((p) => (
            <li key={p.name} className="w-[72%] shrink-0 snap-start sm:w-auto">
              <div className="aspect-[4/5] overflow-hidden rounded-2xl sm:aspect-[4/4.6]">
                <img src={`/img/photos/${p.name}-800.webp`} srcSet={`/img/photos/${p.name}-480.webp 480w, /img/photos/${p.name}-800.webp 800w`} sizes="(min-width: 640px) 30vw, 72vw" width={800} height={1000} alt={p.alt} fetchPriority="high" decoding="async" className="h-full w-full object-cover" />
              </div>
              <p className="mt-3 flex items-center justify-between text-[15px] font-semibold text-ink-900">{p.label}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-[13px] leading-relaxed text-ink-500">{SMALL}</p>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ 7 Interactive discovery
// Try it in the hero: pick a composition and see the real brands that contain
// it, straight from the catalogue, before going any further.
const SALTS = ["Cetirizine", "Amlodipine", "Fluconazole", "Telmisartan", "Pantoprazole", "Metformin"];

export function Concept7Discovery() {
  const [salt, setSalt] = useState(SALTS[0]);
  const { data, isFetching } = useQuery({
    queryKey: ["hero-discover", salt],
    queryFn: ({ signal }) => api.get<Envelope<Product[]>>(`/api/v1/products?q=${encodeURIComponent(salt)}&photo=1&pageSize=12`, signal),
    staleTime: 300_000,
  });
  const brands = (data?.data ?? []).filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p)).slice(0, 4);
  return (
    <section className="bg-sage">
      <div className="page grid gap-8 pb-10 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-14 lg:py-16">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-brand-700">{EYEBROW}</p>
          <h1 className="mt-4 font-display text-[2.6rem] font-bold leading-[0.98] tracking-[-0.04em] text-ink-900 sm:text-[3.6rem] lg:text-[4.5rem]">
            Medicine quotes,<br /><span className="text-brand-600">in one list.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-600 sm:text-lg">{INTRO}</p>
          <div className="mt-7 max-w-xl"><HeroSearch /></div>
          <div className="mt-6"><Ctas /></div>
          <p className="mt-5 max-w-xl text-[13px] leading-relaxed text-ink-500">{SMALL}</p>
        </div>
        <div className="min-w-0 rounded-[1.75rem] bg-white p-4 shadow-[0_30px_60px_-40px_rgba(16,40,48,0.4)] ring-1 ring-ink-200/70 sm:p-6">
          <p className="text-[13px] font-semibold text-ink-900" id="discover-label">Try it: pick a composition</p>
          <div role="radiogroup" aria-labelledby="discover-label" className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {SALTS.map((s) => (
              <button key={s} role="radio" aria-checked={s === salt} onClick={() => setSalt(s)} className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition-colors ${s === salt ? "bg-brand-700 text-white" : "bg-ink-50 text-ink-700 ring-1 ring-ink-200 hover:text-brand-800"}`}>
                {s}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3" aria-live="polite" aria-busy={isFetching}>
            {brands.length === 0 && Array.from({ length: 4 }).map((_, i) => <span key={i} className="skeleton block aspect-[5/4] rounded-xl" />)}
            {brands.map((p) => (
              <Link key={p.id} to={`/products/${p.slug}`} className="group rounded-xl p-2 ring-1 ring-ink-100 hover:ring-brand-300">
                <span className="block aspect-[5/4] overflow-hidden rounded-lg bg-white"><ProductImage src={productImage(p)} alt="" pad="p-2" sizes="200px" /></span>
                <span className="mt-1.5 block truncate text-[13px] font-semibold text-ink-900">{titleCase(p.name)}</span>
                {p.genericName && <span className="block truncate text-[11px] text-ink-500">{titleCase(p.genericName)}</span>}
              </Link>
            ))}
          </div>
          <Link to={`/products?q=${encodeURIComponent(salt)}`} className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand-800 hover:underline">
            See every {salt.toLowerCase()} brand <ArrowUpRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ 8 Original: the pack field
// An original composition made only of real packs: the catalogue laid out as a
// tilted field, like a plan seen from above, drifting slowly on deep teal.
export function Concept8PackField() {
  const a = usePacks(12, WALL_A);
  const b = usePacks(11, WALL_B);
  const all = [...a, ...b];
  const reduce = useReducedMotion();
  const tiles = all.length ? [...all, ...all].slice(0, 30) : [];
  return (
    <section className="relative isolate overflow-hidden bg-brand-900 text-white">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[-20%] z-0 w-[85%] [perspective:1600px] max-lg:inset-x-0 max-lg:right-0 max-lg:top-0 max-lg:h-[14rem] max-lg:w-full max-lg:overflow-hidden">
        <div className="absolute left-1/2 top-1/2 w-[64rem] -translate-x-1/2 -translate-y-1/2 [transform:translate(-50%,-50%)_rotateX(52deg)_rotateZ(-32deg)]">
          <div className="grid grid-cols-6 gap-5" style={reduce ? undefined : { animation: "otd-drift 40s ease-in-out infinite alternate" }}>
            {tiles.map((p, i) => (
              <span key={i} className="block aspect-[5/4] overflow-hidden rounded-xl bg-white shadow-[0_30px_40px_-20px_rgba(0,0,0,0.6)]">
                <ProductImage src={productImage(p)} alt="" pad="p-2" sizes="160px" />
              </span>
            ))}
          </div>
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(var(--c-brand-900))_0%,rgb(var(--c-brand-900)/0.6)_22%,transparent_50%)] max-lg:bg-[linear-gradient(180deg,transparent_40%,rgb(var(--c-brand-900))_100%)]" />
      </div>
      <div className="page relative z-10 pb-12 pt-[13rem] lg:min-h-[42rem] lg:py-20 lg:pt-20">
        <div className="min-w-0 max-w-[36rem]">
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-brand-200">{EYEBROW}</p>
          <h1 className="mt-5 font-display text-[2.7rem] font-bold leading-[0.98] tracking-[-0.045em] sm:text-[3.75rem] lg:text-[5rem]">
            Medicine quotes,<br /><span className="text-brand-200">in one list.</span>
          </h1>
          <p className="mt-6 max-w-[32rem] text-base leading-relaxed text-white/85 sm:text-lg">{INTRO}</p>
          <div className="mt-8 space-y-3.5">
            <HeroSearch />
            <Quick dark />
          </div>
          <div className="mt-7"><Ctas dark /></div>
          <p className="mt-6 max-w-[32rem] text-[13px] leading-relaxed text-white/70">{SMALL}</p>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ 2 Cinematic (refined N1)
// One photograph edge to edge, the words on its shadowed side. Refined: the
// catalogue is the primary action, both actions sit on the first phone screen,
// and the phone crop is shorter so the words arrive sooner.
export function Concept2Cinematic() {
  return (
    <section className="relative isolate overflow-hidden bg-ink-900 text-white">
      <div className="absolute inset-x-0 top-0 -z-10 aspect-[4/3] sm:aspect-[16/10] lg:inset-0 lg:aspect-auto">
        <Img name="n1" w={[1200, 1600, 2400]} sizes="100vw" mob="n1-m" alt="A woman at her kitchen table looking at a small box, her laptop open beside her" className="object-[70%_22%] lg:object-[62%_40%]" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgb(var(--c-ink-900)/0)_25%,rgb(var(--c-ink-900)/0.8)_70%,rgb(var(--c-ink-900))_100%)] lg:bg-[linear-gradient(90deg,rgb(var(--c-ink-900)/0.95)_0%,rgb(var(--c-ink-900)/0.85)_32%,rgb(var(--c-ink-900)/0.2)_60%,rgb(var(--c-ink-900)/0)_78%)]" />
      </div>
      <div className="page flex flex-col justify-end pb-9 pt-[44vw] sm:pt-[42vw] lg:min-h-[44rem] lg:justify-center lg:py-20">
        <div className="min-w-0 max-w-[40rem]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-200 sm:text-[12px]">{EYEBROW}</p>
          <h1 className="mt-4 font-display text-[2.6rem] font-semibold leading-[0.98] tracking-[-0.035em] sm:mt-5 sm:text-[3.6rem] lg:text-[4.75rem]">
            Medicine quotes,<br />in one list.
          </h1>
          <p className="mt-4 max-w-[30rem] text-[15px] leading-relaxed text-white/85 sm:mt-6 sm:text-lg">{INTRO}</p>
          <div className="mt-7 hidden max-w-[34rem] space-y-3.5 lg:block">
            <HeroSearch />
            <Quick dark />
          </div>
          <div className="mt-6 sm:mt-7"><Ctas dark /></div>
          <p className="mt-5 max-w-[30rem] text-[12px] leading-relaxed text-white/70 sm:mt-7 sm:text-[13px]">{SMALL}</p>
        </div>
      </div>
    </section>
  );
}
