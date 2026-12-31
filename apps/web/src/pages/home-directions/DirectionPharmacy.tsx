import { Link } from "react-router-dom";
import {
  Activity, ArrowRight, BadgeCheck, Building2, ChevronRight, ClipboardList, Droplets, Factory, FileText, Globe2, Leaf,
  Mail, MessageCircle, Microscope, Pill, Search, ShieldCheck, Soup, Sparkles, Thermometer, Hand, type LucideIcon,
} from "lucide-react";
import SearchBox from "../../components/SearchBox";
import QuoteButton from "../../components/QuoteButton";
import { ProductImage } from "../../components/product/bits";
import { productImage } from "../../lib/illustration";
import { titleCase } from "../../lib/categories";
import { categoryPath, makerPath } from "../../lib/paths";
import type { Product } from "../../types";
import { BUSINESS_STEPS, EYEBROW, GUIDES, HEADLINE_1, HEADLINE_2, INDIVIDUAL_POINTS, INTRO, SMALL, fmt, useCatalogueFacts, useContact, usePhotoPacks, useQuickSearches } from "./shared";
import { DirectionFooter, useDirectionChrome } from "./chrome";
import { PHARMACY_HEROES } from "./PharmacyHeroes";

// Direction D, "Pharmacy": the conventions of international pharmacy sites
// (a coloured hero band with a large search, quick-action tiles, medicine
// groups as icons, dense product shelves with one clear action per card,
// promotional-style banners for the two journeys, a factual trust strip).
// Clinical blue with a green accent, Inter throughout. Only real catalogue
// data: no prices, discounts, ratings, stock or badges we cannot back up.
// Design review only (?home=d, dev server).

const GROUP_ICON: Record<string, LucideIcon> = {
  antibiotics: Pill, "cold-immunity": Thermometer, "diabetes-care": Droplets, "digestive-care": Soup,
  "pain-relief": Activity, "skin-care": Hand, "vitamins-supplements": Leaf,
};

function Head({ title, sub, to, label = "View all" }: { title: string; sub?: string; to?: string; label?: string }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <h2 className="text-[1.5rem] font-bold tracking-[-0.02em] text-ink-900 sm:text-[1.875rem]">{title}</h2>
        {sub && <p className="mt-1 text-[15px] text-ink-600">{sub}</p>}
      </div>
      {to && <Link to={to} className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-brand-700 hover:underline">{label} <ChevronRight size={16} aria-hidden /></Link>}
    </div>
  );
}

function Card({ p }: { p: Product }) {
  return (
    <div className="flex h-full flex-col rounded-2xl border border-ink-200 bg-white p-3 transition-shadow hover:shadow-[0_12px_32px_-16px_rgba(10,40,80,0.25)] sm:p-4">
      <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="relative block aspect-square overflow-hidden rounded-xl bg-white">
        <ProductImage src={productImage(p)} alt="" pad="p-3" sizes="(min-width:1024px) 220px, 45vw" />
      </Link>
      {p.requiresPrescription && <span className="mt-3 inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-md bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-800">Rx · prescription</span>}
      <Link to={`/products/${p.slug}`} className="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug text-ink-900 hover:text-brand-700">{titleCase(p.name)}</Link>
      <p className="mt-0.5 truncate text-[13px] text-ink-600">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</p>
      <p className="truncate text-[12px] text-ink-500">{p.manufacturer ?? "\u00a0"}</p>
      <div className="mt-auto pt-3"><QuoteButton product={p} className="btn-sm w-full" /></div>
    </div>
  );
}

function Shelf({ list, title, sub }: { list: Product[]; title: string; sub: string }) {
  return (
    <section aria-label={title} className="page py-10 sm:py-14">
      <Head title={title} sub={sub} to="/products?photo=1" />
      <ul className="no-scrollbar -mx-4 mt-6 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-6">
        {(list.length ? list : Array.from({ length: 6 }).map(() => null)).map((p, i) => (
          <li key={p?.slug ?? i} className="w-[11.5rem] shrink-0 snap-start sm:w-auto">{p ? <Card p={p} /> : <span className="skeleton block h-80 rounded-2xl" />}</li>
        ))}
      </ul>
    </section>
  );
}

function Hero() {
  const packs = usePhotoPacks().slice(0, 4);
  const quick = useQuickSearches();
  return (
    <section aria-labelledby="d-title" className="bg-brand-700 text-white">
      <div className="page grid items-center gap-10 pb-24 pt-9 sm:pb-28 sm:pt-12 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:pb-32 lg:pt-14">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[13px] font-medium text-white/90 ring-1 ring-white/20"><Globe2 size={14} aria-hidden /> {EYEBROW}</p>
          <h1 id="d-title" className="mt-5 text-[2.5rem] font-extrabold leading-[1] tracking-[-0.035em] min-[400px]:text-[2.75rem] sm:text-[3.75rem] xl:text-[4.25rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-accent-300">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-white/85 sm:text-lg">{INTRO}</p>
          <div id="hero-search" className="mt-7 hidden max-w-2xl lg:block"><SearchBox variant="hero" /></div>
          <p className="mt-3 hidden flex-wrap items-center gap-2 text-sm text-white/75 lg:flex">
            <span>{quick.label}</span>
            {quick.items.map((q) => <button key={q} type="button" onClick={() => quick.go(q)} className="rounded-full bg-white/10 px-3 py-1 text-white ring-1 ring-white/20 hover:bg-white/20">{q}</button>)}
          </p>
          <div className="mt-7 grid gap-3 sm:flex">
            <Link to="/business-enquiry" className="btn btn-lg bg-white text-brand-800 hover:bg-brand-50">Start a business enquiry <ArrowRight size={18} aria-hidden /></Link>
            <Link to="/products" className="btn btn-lg bg-transparent text-white ring-1 ring-white/50 hover:bg-white/10">Browse the catalogue</Link>
          </div>
          <p className="mt-5 max-w-xl text-[13px] leading-relaxed text-white/70">{SMALL}</p>
        </div>
        <div className="hidden rounded-[1.75rem] bg-white p-4 text-ink-900 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.45)] sm:p-5 lg:block">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">From the catalogue</p>
            <span className="inline-flex items-center gap-1 text-xs text-ink-500"><BadgeCheck size={14} className="text-accent-600" aria-hidden /> Manufacturer pack photos</span>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {(packs.length ? packs : Array.from({ length: 4 }).map(() => null)).map((p, i) => (
              <li key={p?.slug ?? i}>
                {p ? (
                  <Link to={`/products/${p.slug}`} className="group block rounded-2xl border border-ink-200 p-3 hover:border-brand-300">
                    <span className="block aspect-[5/4]"><ProductImage src={productImage(p)} alt="" pad="p-1" sizes="220px" eager /></span>
                    <span className="mt-2 block truncate text-sm font-semibold group-hover:text-brand-700">{titleCase(p.name)}</span>
                    <span className="block truncate text-xs text-ink-500">{p.genericName ? titleCase(p.genericName) : ""}</span>
                  </Link>
                ) : <span className="skeleton block aspect-square rounded-2xl" />}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function QuickTiles({ overlap = true }: { overlap?: boolean }) {
  const c = useContact();
  const tiles: { icon: LucideIcon; t: string; b: string; to?: string; onClick?: () => void }[] = [
    { icon: Search, t: "Find a medicine", b: "By brand, salt or manufacturer", to: "/products" },
    { icon: ClipboardList, t: "Build a quote list", b: "Add products and quantities", to: "/quote" },
    { icon: Building2, t: "Business enquiry", b: "For licensed buyers worldwide", to: "/business-enquiry" },
    ...(c.aiEnabled ? [{ icon: Sparkles, t: "Ask OneTrueDose AI", b: "Type or speak your question", onClick: c.openAssistant }] : []),
  ];
  return (
    <div className={`page relative z-10 ${overlap ? "-mt-16 sm:-mt-20" : "pt-8 sm:pt-10"}`}>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {tiles.map(({ icon: Icon, t, b, to, onClick }) => {
          const inner = (
            <>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon size={21} aria-hidden /></span>
              <span className="min-w-0">
                <span className="block font-semibold leading-tight text-ink-900">{t}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink-600">{b}</span>
              </span>
              <ChevronRight size={18} className="ml-auto hidden shrink-0 text-ink-400 sm:block" aria-hidden />
            </>
          );
          const cls = "flex h-full w-full flex-col items-start gap-3 rounded-2xl bg-white p-4 text-left shadow-[0_16px_40px_-20px_rgba(10,40,80,0.35)] ring-1 ring-ink-200/70 transition-shadow hover:ring-brand-300 sm:flex-row sm:items-center sm:p-5";
          return <li key={t}>{to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>}</li>;
        })}
      </ul>
    </div>
  );
}

function Groups() {
  const { categories } = useCatalogueFacts();
  return (
    <section aria-labelledby="d-groups" className="page pt-12 sm:pt-16">
      <div className="flex items-end justify-between gap-4">
        <h2 id="d-groups" className="text-[1.5rem] font-bold tracking-[-0.02em] text-ink-900 sm:text-[1.875rem]">Browse by medicine group</h2>
        <Link to="/categories" className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-brand-700 hover:underline">All groups <ChevronRight size={16} aria-hidden /></Link>
      </div>
      <ul className="mt-6 grid grid-cols-4 gap-x-2 gap-y-5 sm:grid-cols-4 lg:grid-cols-8">
        {categories.map((c) => {
          const Icon = GROUP_ICON[c.slug] ?? Pill;
          return (
            <li key={c.slug}>
              <Link to={categoryPath(c.slug)} className="group flex flex-col items-center text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-sage text-brand-700 ring-1 ring-ink-200/70 transition-colors group-hover:bg-brand-50 group-hover:ring-brand-300 sm:h-20 sm:w-20"><Icon size={28} aria-hidden /></span>
                <span className="mt-2 text-[13px] font-semibold leading-tight text-ink-900 sm:text-sm">{c.name}</span>
                <span className="text-[12px] text-ink-500">{c.productCount}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <Link to="/ingredients" className="group flex flex-col items-center text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-700 text-white transition-colors group-hover:bg-brand-800 sm:h-20 sm:w-20"><Microscope size={28} aria-hidden /></span>
            <span className="mt-2 text-[13px] font-semibold leading-tight text-ink-900 sm:text-sm">Ingredients A–Z</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}

function Journeys() {
  return (
    <section aria-label="Business and individual buyers" className="page grid gap-4 py-10 sm:py-14 lg:grid-cols-[1.35fr_1fr]">
      <div className="rounded-[1.75rem] bg-brand-50 p-6 sm:p-8">
        <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-brand-800"><Building2 size={16} aria-hidden /> For pharmacies, distributors, importers and hospitals</p>
        <h2 className="mt-3 text-[1.625rem] font-bold leading-tight tracking-[-0.02em] text-ink-900 sm:text-[2rem]">One list. One enquiry. One quotation.</h2>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2">
          {BUSINESS_STEPS.map((s, i) => (
            <li key={s.t} className="flex gap-3 rounded-2xl bg-white p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">{i + 1}</span>
              <span><span className="block font-semibold text-ink-900">{s.t}</span><span className="mt-0.5 block text-[13px] leading-relaxed text-ink-600">{s.b}</span></span>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/business-enquiry" className="btn btn-primary">Start a business enquiry <ArrowRight size={16} aria-hidden /></Link>
          <Link to="/businesses" className="btn btn-secondary">How it works</Link>
        </div>
      </div>
      <div className="flex flex-col rounded-[1.75rem] border border-ink-200 bg-white p-6 sm:p-8">
        <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-accent-800"><Pill size={16} aria-hidden /> For individuals</p>
        <h2 className="mt-3 text-[1.625rem] font-bold leading-tight tracking-[-0.02em] text-ink-900 sm:text-[2rem]">Need a medicine for yourself?</h2>
        <ul className="mt-5 space-y-3">
          {INDIVIDUAL_POINTS.map((x) => <li key={x.t} className="text-[15px] leading-relaxed text-ink-600"><span className="font-semibold text-ink-900">{x.t}:</span> {x.b}</li>)}
        </ul>
        <div className="mt-auto pt-6"><Link to="/quote?country=IN" className="btn btn-secondary">Enquire from India</Link></div>
      </div>
    </section>
  );
}

function Makers() {
  const { makers } = useCatalogueFacts();
  return (
    <section aria-labelledby="d-makers" className="bg-sage py-10 sm:py-14">
      <div className="page">
        <div className="flex items-end justify-between gap-4">
          <h2 id="d-makers" className="text-[1.5rem] font-bold tracking-[-0.02em] text-ink-900 sm:text-[1.875rem]">Browse by manufacturer</h2>
          <Link to="/manufacturers" className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-brand-700 hover:underline">All manufacturers <ChevronRight size={16} aria-hidden /></Link>
        </div>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {makers.slice(0, 6).map((m) => (
            <li key={m.slug}>
              <Link to={makerPath(m.slug)} className="flex h-full items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-ink-200/70 hover:ring-brand-300">
                <Factory size={20} className="shrink-0 text-brand-700" aria-hidden />
                <span className="min-w-0"><span className="block text-sm font-semibold leading-tight text-ink-900">{m.name}</span><span className="text-[12px] text-ink-500">{m.products} listings</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function TrustStrip() {
  const f = useCatalogueFacts();
  const items: [LucideIcon, string, string][] = [
    [BadgeCheck, "Manufacturer pack photos", `${fmt(f.withPhoto)} listings show the maker's own photo, checked against the listing.`],
    [FileText, "Clear listing details", "Composition, strength, pack and marketing company on every listing."],
    [ShieldCheck, "Licensed suppliers quote", "Your enquiry goes to a licensed supplier, who sets price and terms."],
    [Globe2, "No payments here", "OneTrueDose does not sell, stock or deliver medicines and takes no payments."],
  ];
  return (
    <section aria-labelledby="d-trust" className="page py-10 sm:py-14">
      <h2 id="d-trust" className="sr-only">Why buyers use OneTrueDose</h2>
      <ul className="grid gap-px overflow-hidden rounded-[1.75rem] bg-ink-200 ring-1 ring-ink-200 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([Icon, t, b]) => (
          <li key={t} className="flex gap-4 bg-white p-5 sm:p-6">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-50 text-accent-700"><Icon size={21} aria-hidden /></span>
            <span><span className="block font-semibold text-ink-900">{t}</span><span className="mt-1 block text-[13px] leading-relaxed text-ink-600">{b}</span></span>
          </li>
        ))}
      </ul>
      <Link to="/trust" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">What we check, and what we don't <ArrowRight size={14} aria-hidden /></Link>
    </section>
  );
}

function International() {
  return (
    <section aria-labelledby="d-intl" className="page pb-10 sm:pb-14">
      <div className="grid items-center gap-6 rounded-[1.75rem] bg-brand-900 p-6 text-white sm:p-10 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-accent-300"><Globe2 size={16} aria-hidden /> International buyers</p>
          <h2 id="d-intl" className="mt-3 text-[1.75rem] font-bold leading-tight tracking-[-0.02em] sm:text-[2.25rem]">Buying medicines marketed in India from abroad?</h2>
          <p className="mt-3 max-w-xl leading-relaxed text-white/80">{SMALL}</p>
        </div>
        <div className="grid gap-3 sm:flex sm:flex-wrap lg:justify-end">
          <Link to="/wholesale-medicine-procurement" className="btn bg-white text-brand-900 hover:bg-brand-50">How procurement works</Link>
          <Link to="/pharmaceutical-suppliers-india" className="btn text-white ring-1 ring-white/40 hover:bg-white/10">Suppliers in India</Link>
        </div>
      </div>
    </section>
  );
}

function Guides() {
  const icons = [FileText, ClipboardList, FileText, Microscope, ShieldCheck, ClipboardList];
  return (
    <section aria-labelledby="d-guides" className="page pb-10 sm:pb-14">
      <div className="flex items-end justify-between gap-4">
        <h2 id="d-guides" className="text-[1.5rem] font-bold tracking-[-0.02em] text-ink-900 sm:text-[1.875rem]">Buyer guides</h2>
        <Link to="/guides" className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-brand-700 hover:underline">All guides <ChevronRight size={16} aria-hidden /></Link>
      </div>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {GUIDES.map((g, i) => {
          const Icon = icons[i];
          return (
            <li key={g.to}>
              <Link to={g.to} className="group flex h-full gap-4 rounded-2xl border border-ink-200 bg-white p-5 hover:border-brand-300">
                <Icon size={22} className="mt-0.5 shrink-0 text-brand-700" aria-hidden />
                <span><span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">{g.k}</span><span className="block font-semibold text-ink-900 group-hover:text-brand-700">{g.t}</span><span className="mt-1 block text-[13px] leading-relaxed text-ink-600">{g.b}</span></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Help() {
  const c = useContact();
  return (
    <section aria-labelledby="d-help" className="bg-sage py-10 sm:py-14">
      <div className="page grid items-center gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <h2 id="d-help" className="text-[1.5rem] font-bold tracking-[-0.02em] text-ink-900 sm:text-[1.875rem]">Need help with a list?</h2>
          <p className="mt-1 text-[15px] text-ink-600">Write to the OneTrueDose team, or ask the automatic assistant (not a person or a pharmacist).</p>
        </div>
        <div className="grid gap-3 sm:flex sm:flex-wrap">
          {c.whatsapp && <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-primary"><MessageCircle size={16} aria-hidden /> WhatsApp</a>}
          {c.email && <a href={c.email} className="btn btn-secondary"><Mail size={16} aria-hidden /> Email</a>}
          {c.aiEnabled && <button type="button" onClick={c.openAssistant} className="btn btn-secondary"><Sparkles size={16} aria-hidden /> Ask OneTrueDose AI</button>}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section aria-labelledby="d-close" className="bg-brand-700 text-white">
      <div className="page flex flex-col items-start justify-between gap-6 py-12 sm:py-14 lg:flex-row lg:items-center">
        <h2 id="d-close" className="text-[1.75rem] font-bold leading-tight tracking-[-0.02em] sm:text-[2.25rem]">Ready to send your list?</h2>
        <div className="grid w-full gap-3 sm:flex sm:w-auto">
          <Link to="/business-enquiry" className="btn btn-lg bg-white text-brand-800 hover:bg-brand-50">Start a business enquiry</Link>
          <Link to="/products" className="btn btn-lg text-white ring-1 ring-white/50 hover:bg-white/10">Browse the catalogue</Link>
        </div>
      </div>
    </section>
  );
}

export default function DirectionPharmacy({ palette = "home-d" }: { palette?: string }) {
  useDirectionChrome(palette);
  const packs = usePhotoPacks();
  const Alt = PHARMACY_HEROES[document.documentElement.dataset.hero ?? ""];
  return (
    <div className="bg-white">
      {Alt ? <Alt /> : <Hero />}
      <QuickTiles overlap={!Alt} />
      <Groups />
      <Shelf list={packs.slice(4, 10)} title="Medicines with the maker's pack photo" sub="Genuine manufacturer photographs, checked against each listing" />
      <Journeys />
      <Makers />
      <Shelf list={packs.slice(10, 16)} title="More from the catalogue" sub="Add any product to your quote list" />
      <TrustStrip />
      <International />
      <Guides />
      <Help />
      <Closing />
      <DirectionFooter tone="pharmacy" />
    </div>
  );
}
