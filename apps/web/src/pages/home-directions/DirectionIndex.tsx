import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Mail, MessageCircle, Sparkles } from "lucide-react";
import SearchBox from "../../components/SearchBox";
import QuoteButton from "../../components/QuoteButton";
import { ProductImage } from "../../components/product/bits";
import { productImage } from "../../lib/illustration";
import { titleCase } from "../../lib/categories";
import { categoryPath, makerPath } from "../../lib/paths";
import type { Product } from "../../types";
import {
  BUSINESS_STEPS, EYEBROW, GUIDES, HEADLINE_1, HEADLINE_2, INDIVIDUAL_POINTS, INTRO, LISTING_SHOWS, SMALL,
  fmt, useCatalogueFacts, useCategoryPacks, useContact, usePhotoPacks, useQuickSearches,
} from "./shared";
import { DirectionFooter, useDirectionChrome } from "./chrome";

// Direction A, "Index": a Swiss-style sourcing index. White paper, graphite
// type, one cobalt signal colour, IBM Plex Mono for catalogue data. Numbered
// sections on a 12-column grid, hairline rules instead of cards, genuine
// packs on flat paper plates. Design review only (?home=a, dev server).

const mono = "font-[IBM_Plex_Mono,ui-monospace,monospace]";

function Label({ n, children, light = false }: { n?: string; children: React.ReactNode; light?: boolean }) {
  return (
    <p className={`${mono} flex items-center gap-3 text-[12px] uppercase tracking-[0.12em] ${light ? "text-white/70" : "text-ink-500"}`}>
      {n && <span className={light ? "text-white" : "text-brand-600"}>{n}</span>}
      <span>{children}</span>
    </p>
  );
}

function SectionHead({ n, label, title, aside }: { n: string; label: string; title: string; aside?: React.ReactNode }) {
  return (
    <div className="grid gap-6 border-t border-ink-900 pt-5 lg:grid-cols-12">
      <div className="lg:col-span-3"><Label n={n}>{label}</Label></div>
      <h2 className="text-[2rem] font-bold leading-[1.02] tracking-[-0.035em] text-ink-900 [text-wrap:balance] sm:text-[2.75rem] lg:col-span-7">{title}</h2>
      {aside && <div className="lg:col-span-2 lg:text-right">{aside}</div>}
    </div>
  );
}

function Plate({ p, eager = false, caption = true }: { p: Product; eager?: boolean; caption?: boolean }) {
  return (
    <Link to={`/products/${p.slug}`} className="group block">
      <span className="block aspect-square bg-sage transition-colors group-hover:bg-ink-100">
        <ProductImage src={productImage(p)} alt={`${titleCase(p.name)} pack`} pad="p-[10%]" sizes="(min-width: 1024px) 220px, 45vw" eager={eager} />
      </span>
      {caption && (
        <span className={`${mono} mt-2.5 block text-[12px] leading-snug`}>
          <span className="block truncate font-medium text-ink-900">{titleCase(p.name)}</span>
          <span className="block truncate text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</span>
        </span>
      )}
    </Link>
  );
}

function Hero() {
  const packs = usePhotoPacks();
  const facts = useCatalogueFacts();
  const quick = useQuickSearches();
  const spec = packs.slice(0, 6);
  return (
    <section aria-labelledby="dir-a-title" className="bg-canvas">
      <div className="page grid gap-10 pb-12 pt-8 sm:pt-12 lg:grid-cols-12 lg:gap-8 lg:pb-16 lg:pt-16">
        <div className="lg:col-span-7 lg:pr-6">
          <Label>{EYEBROW}</Label>
          <h1 id="dir-a-title" className="mt-6 text-[2.4rem] font-extrabold leading-[0.92] tracking-[-0.055em] text-ink-900 min-[400px]:text-[3.1rem] sm:text-[4.75rem] xl:text-[5.6rem]">
            <span className="block sm:whitespace-nowrap">{HEADLINE_1}</span>
            <span className="block text-brand-600">{HEADLINE_2}</span>
          </h1>
          <p className="mt-6 max-w-xl text-[1.0625rem] leading-relaxed text-ink-700 sm:text-lg">{INTRO}</p>
          <div id="hero-search" className="mt-8 hidden max-w-xl lg:block"><SearchBox variant="hero" /></div>
          <p className={`${mono} mt-3 hidden flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-500 lg:flex`}>
            <span>{quick.label}</span>
            {quick.items.map((q) => (
              <button key={q} type="button" onClick={() => quick.go(q)} className="underline decoration-ink-300 underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">{q}</button>
            ))}
          </p>
          <div className="mt-8 grid gap-3 sm:flex sm:flex-wrap">
            <Link to="/business-enquiry" className="btn btn-lg rounded-none bg-ink-900 text-white hover:bg-brand-700">Start a business enquiry <ArrowRight size={18} aria-hidden /></Link>
            <Link to="/products" className="btn btn-lg rounded-none border border-ink-900 bg-white text-ink-900 hover:bg-ink-100">Browse the catalogue</Link>
          </div>
          <p className="mt-5 max-w-xl text-[13px] leading-relaxed text-ink-500">{SMALL}</p>
        </div>
        <div className="lg:col-span-5">
          <div className="flex items-baseline justify-between border-b border-ink-200 pb-2">
            <Label>From the catalogue</Label>
            <Link to="/products?photo=1" className={`${mono} text-[12px] text-brand-700 hover:underline`}>All packs →</Link>
          </div>
          <ul className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-4">
            {(spec.length ? spec : Array.from({ length: 6 }).map(() => null)).map((p, i) => (
              <li key={p?.slug ?? i}>{p ? <Plate p={p} eager={i < 3} /> : <span className="skeleton block aspect-square" />}</li>
            ))}
          </ul>
          <p className="mt-4 text-[12px] leading-relaxed text-ink-500">Manufacturer pack photographs, checked against each listing.</p>
        </div>
      </div>
      <div className="border-y border-ink-200 bg-sage">
        <dl className={`page ${mono} grid grid-cols-2 divide-ink-200 text-[12px] sm:grid-cols-4 sm:divide-x`}>
          {[
            [fmt(facts.total), "medicines listed"],
            [fmt(facts.withPhoto), "with the maker's pack photo"],
            [facts.makers.length ? String(facts.makers.length) : "…", "manufacturer pages"],
            [facts.categories.length ? String(facts.categories.length) : "…", "medicine groups"],
          ].map(([v, k]) => (
            <div key={k} className="py-4 sm:px-5 sm:first:pl-0">
              <dt className="sr-only">{k}</dt>
              <dd><span className="block text-xl font-medium text-ink-900 sm:text-2xl">{v}</span><span className="text-ink-500">{k}</span></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function GroupRow({ slug, name, count }: { slug: string; name: string; count: number }) {
  const packs = useCategoryPacks(slug, 3);
  return (
    <li className="border-b border-ink-200">
      <Link to={categoryPath(slug)} className="group grid grid-cols-[1fr_auto] items-center gap-4 py-4 sm:grid-cols-[1fr_14rem_6rem_auto] sm:py-5">
        <span className="text-xl font-semibold tracking-[-0.02em] text-ink-900 group-hover:text-brand-700 sm:text-2xl">{name}</span>
        <span className="hidden gap-2 sm:flex" aria-hidden>
          {packs.map((p) => (
            <span key={p.slug} className="h-14 w-14 bg-sage"><ProductImage src={productImage(p)} alt="" pad="p-1.5" sizes="56px" /></span>
          ))}
        </span>
        <span className={`${mono} hidden text-right text-[13px] text-ink-500 sm:block`}>{count}</span>
        <ArrowUpRight size={20} className="text-ink-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-700" aria-hidden />
      </Link>
    </li>
  );
}

function Groups() {
  const { categories, makers } = useCatalogueFacts();
  return (
    <section aria-labelledby="a-groups" className="page py-16 sm:py-24">
      <SectionHead n="01" label="Catalogue" title="Start from a medicine group, an ingredient or a maker." />
      <div className="mt-10 grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-8 lg:col-start-4">
          <h3 id="a-groups" className="sr-only">Medicine groups</h3>
          <ul className="border-t border-ink-200">
            {categories.map((c) => <GroupRow key={c.slug} slug={c.slug} name={c.name} count={c.productCount} />)}
          </ul>
          <div className="mt-10 grid gap-8 sm:grid-cols-2">
            <div>
              <Label>Manufacturers</Label>
              <ul className="mt-3 flex flex-wrap gap-2">
                {makers.slice(0, 8).map((m) => (
                  <li key={m.slug}><Link to={makerPath(m.slug)} className="inline-block border border-ink-200 px-3 py-1.5 text-sm text-ink-800 hover:border-ink-900">{m.name}</Link></li>
                ))}
                <li><Link to="/manufacturers" className="inline-block px-3 py-1.5 text-sm font-semibold text-brand-700 hover:underline">All →</Link></li>
              </ul>
            </div>
            <div>
              <Label>Active ingredients</Label>
              <p className="mt-3 text-sm leading-relaxed text-ink-600">Every brand that shares a composition, side by side, A to Z.</p>
              <Link to="/ingredients" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Ingredient index <ArrowRight size={14} aria-hidden /></Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Packs() {
  const packs = usePhotoPacks().slice(6, 14);
  return (
    <section aria-labelledby="a-packs" className="bg-sage py-16 sm:py-24">
      <div className="page">
        <SectionHead n="02" label="Packs" title="Know the pack before you ask for it." aside={<Link to="/products?photo=1" className="text-sm font-semibold text-brand-700 hover:underline">See all</Link>} />
        <h3 id="a-packs" className="sr-only">Medicines with a manufacturer pack photo</h3>
        <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4 lg:gap-x-6">
          {packs.map((p, i) => (
            <li key={p.slug} className={`flex-col bg-white p-3 sm:p-4 ${i > 5 ? "hidden sm:flex" : "flex"}`}>
              <Plate p={p} caption={false} />
              <p className="mt-3 truncate font-semibold text-ink-900">{titleCase(p.name)}</p>
              <p className="truncate text-sm text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</p>
              <p className={`${mono} mt-1 truncate text-[12px] text-ink-500`}>{p.manufacturer ?? "\u00a0"}</p>
              <div className="mt-auto pt-3"><QuoteButton product={p} className="btn-sm w-full rounded-none" /></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Business() {
  const sample = usePhotoPacks().slice(14, 18);
  return (
    <section aria-labelledby="a-biz" className="page py-16 sm:py-24">
      <SectionHead n="03" label="For businesses" title="One list in. One quotation back." />
      <div className="mt-10 grid gap-12 lg:grid-cols-12">
        <ol className="grid gap-px bg-ink-200 sm:grid-cols-2 lg:col-span-6 lg:col-start-4">
          {BUSINESS_STEPS.map((s, i) => (
            <li key={s.t} className="bg-white p-5 sm:p-6">
              <span className={`${mono} text-[12px] text-brand-600`}>{String(i + 1).padStart(2, "0")}</span>
              <h3 id={i === 0 ? "a-biz" : undefined} className="mt-6 text-lg font-semibold tracking-[-0.01em] text-ink-900">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{s.b}</p>
            </li>
          ))}
        </ol>
        <figure className="lg:col-span-3 lg:col-start-10">
          <div className="border border-ink-900 bg-white">
            <p className={`${mono} border-b border-ink-900 px-3 py-2 text-[11px] uppercase tracking-[0.1em] text-ink-900`}>Example list</p>
            <ul className="divide-y divide-ink-200">
              {sample.map((p) => (
                <li key={p.slug} className="flex items-center gap-2 px-3 py-2">
                  <span className="h-8 w-8 shrink-0 bg-sage"><ProductImage src={productImage(p)} alt="" pad="p-1" sizes="32px" /></span>
                  <span className="min-w-0 truncate text-[12px] font-medium text-ink-900">{titleCase(p.name)}</span>
                </li>
              ))}
            </ul>
            <Link to="/quote" className={`${mono} block border-t border-ink-900 bg-ink-900 px-3 py-2 text-center text-[11px] uppercase tracking-[0.1em] text-white hover:bg-brand-700`}>Open your list</Link>
          </div>
          <figcaption className="mt-2 text-[12px] text-ink-500">Illustration with real listings. Your list lives on your device until you send it.</figcaption>
        </figure>
      </div>
    </section>
  );
}

function Individuals() {
  return (
    <section aria-labelledby="a-ind" className="page pb-16 sm:pb-24">
      <SectionHead n="04" label="For individuals" title="Looking for a medicine for yourself?" />
      <ul className="mt-10 grid gap-px bg-ink-200 lg:col-span-9 lg:ml-[25%] sm:grid-cols-3">
        {INDIVIDUAL_POINTS.map((x) => (
          <li key={x.t} className="bg-white p-5 sm:p-6">
            <h3 id={x.t === INDIVIDUAL_POINTS[0].t ? "a-ind" : undefined} className="font-semibold text-ink-900">{x.t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">{x.b}</p>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 lg:ml-[25%]">
        <Link to="/quote?country=IN" className="text-sm font-semibold text-brand-700 hover:underline">Enquire from India →</Link>
        <Link to="/guides/reading-a-medicine-listing" className="text-sm font-semibold text-brand-700 hover:underline">How to read a listing →</Link>
      </div>
    </section>
  );
}

function Trust() {
  const p = usePhotoPacks()[19];
  return (
    <section aria-labelledby="a-trust" className="bg-ink-900 py-16 text-white sm:py-24">
      <div className="page">
        <div className="grid gap-6 border-t border-white pt-5 lg:grid-cols-12">
          <div className="lg:col-span-3"><Label n="05" light>Quality and trust</Label></div>
          <h2 id="a-trust" className="text-[2rem] font-bold leading-[1.02] tracking-[-0.035em] [text-wrap:balance] sm:text-[2.75rem] lg:col-span-7">What a listing tells you, and what it doesn't.</h2>
        </div>
        <div className="mt-12 grid items-start gap-12 lg:grid-cols-12">
          <div className="bg-white p-5 text-ink-900 lg:col-span-4 lg:col-start-4">
            {p ? (
              <>
                <span className="block aspect-square bg-sage"><ProductImage src={productImage(p)} alt={`${titleCase(p.name)} pack`} pad="p-[12%]" sizes="320px" /></span>
                <p className="mt-4 text-lg font-semibold">{titleCase(p.name)}</p>
                <p className="text-sm text-ink-600">{p.genericName ? titleCase(p.genericName) : ""}</p>
                <p className={`${mono} mt-2 text-[12px] text-ink-500`}>{p.manufacturer}</p>
              </>
            ) : <span className="skeleton block aspect-square" />}
          </div>
          <div className="lg:col-span-4">
            <ol className="divide-y divide-white/15 border-y border-white/15">
              {LISTING_SHOWS.map((x, i) => (
                <li key={x} className="flex gap-4 py-3 text-[15px]">
                  <span className={`${mono} w-6 shrink-0 text-[12px] leading-6 text-white/60`}>{String(i + 1).padStart(2, "0")}</span>
                  <span>{x}</span>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm leading-relaxed text-white/75">
              Prices, availability and documents come from the supplier in the quotation. A listing is information, not an offer or an approval for your market.
            </p>
            <Link to="/trust" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-white underline underline-offset-4">What we check, and what we don't <ArrowRight size={14} aria-hidden /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function International() {
  return (
    <section aria-labelledby="a-intl" className="page py-16 sm:py-24">
      <SectionHead n="06" label="International" title="Medicines marketed in India, for buyers wherever they are." />
      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        <p className="text-lg leading-relaxed text-ink-700 lg:col-span-5 lg:col-start-4">
          Search in English by brand or composition, put the products you need on one list and send it from any country. A licensed supplier answers with a quotation.
        </p>
        <div className="lg:col-span-3 lg:col-start-10">
          <p className="border-l-2 border-brand-600 pl-4 text-sm leading-relaxed text-ink-600">{SMALL}</p>
          <Link to="/wholesale-medicine-procurement" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">How procurement from India works <ArrowRight size={14} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}

function Resources() {
  return (
    <section aria-labelledby="a-res" className="border-t border-ink-200 bg-sage py-16 sm:py-24">
      <div className="page">
        <SectionHead n="07" label="Guides" title="Read before you buy." aside={<Link to="/guides" className="text-sm font-semibold text-brand-700 hover:underline">All guides</Link>} />
        <h3 id="a-res" className="sr-only">Buyer guides</h3>
        <ol className="mt-10 grid gap-px bg-ink-200 sm:grid-cols-2 lg:grid-cols-3">
          {GUIDES.map((g, i) => (
            <li key={g.to} className="bg-sage">
              <Link to={g.to} className="group flex h-full flex-col bg-white p-5 transition-colors hover:bg-ink-50 sm:p-6">
                <span className={`${mono} flex justify-between text-[12px] text-ink-500`}><span>{String(i + 1).padStart(2, "0")}</span><span>{g.k}</span></span>
                <span className="mt-8 text-lg font-semibold leading-snug tracking-[-0.01em] text-ink-900 group-hover:text-brand-700">{g.t}</span>
                <span className="mt-2 text-sm leading-relaxed text-ink-600">{g.b}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Help() {
  const c = useContact();
  return (
    <section aria-labelledby="a-help" className="page py-16 sm:py-24">
      <SectionHead n="08" label="Help" title="Ask the assistant, or write to the team." />
      <div className="mt-10 grid gap-px bg-ink-200 sm:grid-cols-3 lg:ml-[25%]">
        {c.aiEnabled && (
          <button type="button" onClick={c.openAssistant} className="group bg-white p-5 text-left hover:bg-ink-50 sm:p-6">
            <Sparkles size={20} className="text-brand-600" aria-hidden />
            <span id="a-help" className="mt-6 block font-semibold text-ink-900">OneTrueDose AI</span>
            <span className="mt-1 block text-sm leading-relaxed text-ink-600">Find a medicine by brand or salt, or ask how a quotation works. An automatic assistant, not a person or a pharmacist.</span>
          </button>
        )}
        {c.whatsapp && (
          <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className="bg-white p-5 hover:bg-ink-50 sm:p-6">
            <MessageCircle size={20} className="text-brand-600" aria-hidden />
            <span className="mt-6 block font-semibold text-ink-900">WhatsApp</span>
            <span className="mt-1 block text-sm leading-relaxed text-ink-600">Write to the OneTrueDose team.</span>
          </a>
        )}
        {c.email && (
          <a href={c.email} className="bg-white p-5 hover:bg-ink-50 sm:p-6">
            <Mail size={20} className="text-brand-600" aria-hidden />
            <span className="mt-6 block font-semibold text-ink-900">Email</span>
            <span className="mt-1 block break-all text-sm leading-relaxed text-ink-600">{c.emailAddress}</span>
          </a>
        )}
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section aria-labelledby="a-close" className="bg-brand-600 text-white">
      <div className="page grid gap-8 py-16 sm:py-20 lg:grid-cols-12 lg:items-end">
        <h2 id="a-close" className="text-[2.5rem] font-extrabold leading-[0.95] tracking-[-0.05em] sm:text-[4rem] lg:col-span-8">Send one list.<br />Get one quotation.</h2>
        <div className="grid gap-3 lg:col-span-4">
          <Link to="/business-enquiry" className="btn btn-lg rounded-none bg-white text-ink-900 hover:bg-ink-100">Start a business enquiry <ArrowRight size={18} aria-hidden /></Link>
          <Link to="/products" className="btn btn-lg rounded-none border border-white/70 text-white hover:bg-white/10">Browse the catalogue</Link>
        </div>
      </div>
    </section>
  );
}

export default function DirectionIndex() {
  useDirectionChrome("home-a");
  useEffect(() => { document.documentElement.dataset.homeType = "index"; return () => { delete document.documentElement.dataset.homeType; }; }, []);
  return (
    <div className="[&_h1]:font-sans [&_h2]:font-sans">
      <Hero />
      <Groups />
      <Packs />
      <Business />
      <Individuals />
      <Trust />
      <International />
      <Resources />
      <Help />
      <Closing />
      <DirectionFooter tone="index" />
    </div>
  );
}
