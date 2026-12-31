import { Link } from "react-router-dom";
import { ArrowRight, Check, Mail, MessageCircle, Minus, Sparkles, X } from "lucide-react";
import CatalogueWallHero from "../../components/heroes/CatalogueWallHero";
import QuoteButton from "../../components/QuoteButton";
import { ProductImage } from "../../components/product/bits";
import { productImage } from "../../lib/illustration";
import { titleCase } from "../../lib/categories";
import { categoryPath } from "../../lib/paths";
import type { Category, Product } from "../../types";
import { BUSINESS_STEPS, GUIDES, INDIVIDUAL_POINTS, LISTING_SHOWS, SMALL, Pic, fmt, useCatalogueFacts, useCategoryPacks, useContact, usePhotoPacks } from "./shared";
import { DirectionFooter, useDirectionChrome } from "./chrome";

// Direction B, "Catalogue Wall": product-led. The owner-approved wall hero,
// then every section keeps talking in real packs: groups shown by their own
// packs, the journey told with a real list, the trust section built around
// one real listing. Teal palette A, Plus Jakarta Sans and Inter, soft white
// tiles on a sage wash. Design review only (?home=b, dev server).

function Head({ kicker, title, sub, action }: { kicker: string; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className="eyebrow">{kicker}</p>
        <h2 className="mt-3 font-display text-[2rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink-900 [text-wrap:balance] sm:text-[2.75rem]">{title}</h2>
        {sub && <p className="mt-3 text-[1.0625rem] leading-relaxed text-ink-600">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

function Tile({ p, className = "", pad = "p-3 sm:p-4", sizes = "240px" }: { p: Product; className?: string; pad?: string; sizes?: string }) {
  return (
    <span className={`block aspect-[5/4] overflow-hidden rounded-[1.25rem] bg-white shadow-[0_1px_2px_rgba(16,40,48,0.06),0_24px_48px_-32px_rgba(16,40,48,0.35)] ring-1 ring-ink-200/60 ${className}`}>
      <ProductImage src={productImage(p)} alt="" pad={pad} sizes={sizes} />
    </span>
  );
}

function GroupCard({ c }: { c: Category }) {
  const packs = useCategoryPacks(c.slug, 3);
  return (
    <li>
      <Link to={categoryPath(c.slug)} className="group flex h-full flex-col overflow-hidden rounded-[1.5rem] bg-sage p-3.5 transition-colors hover:bg-brand-100 sm:rounded-[1.75rem] sm:p-6">
        <span className="relative mx-auto block h-20 w-full max-w-[17rem] min-[400px]:h-24 sm:h-36" aria-hidden>
          {packs[1] && <Tile p={packs[1]} pad="p-2" sizes="140px" className="absolute left-0 top-4 w-[46%] -rotate-6 transition-transform duration-500 group-hover:-rotate-[9deg]" />}
          {packs[2] && <Tile p={packs[2]} pad="p-2" sizes="140px" className="absolute right-0 top-4 w-[46%] rotate-6 transition-transform duration-500 group-hover:rotate-[9deg]" />}
          {packs[0] && <Tile p={packs[0]} pad="p-2" sizes="160px" className="absolute left-1/2 top-0 z-10 w-[52%] -translate-x-1/2" />}
        </span>
        <span className="mt-4 flex items-end justify-between gap-3 sm:mt-6">
          <span>
            <span className="block font-display text-[15px] font-bold leading-tight tracking-[-0.02em] text-ink-900 sm:text-xl">{c.name}</span>
            <span className="text-[13px] text-ink-600 sm:text-sm">{c.productCount} medicines</span>
          </span>
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white sm:flex text-brand-700 transition-transform group-hover:translate-x-0.5"><ArrowRight size={18} aria-hidden /></span>
        </span>
      </Link>
    </li>
  );
}

function Groups() {
  const { categories } = useCatalogueFacts();
  return (
    <section aria-labelledby="b-groups" className="page py-16 sm:py-24">
      <Head kicker="Browse the catalogue" title="Every group, shown by its own packs." action={<Link to="/categories" className="text-sm font-semibold text-brand-700 hover:underline">All groups</Link>} />
      <h3 id="b-groups" className="sr-only">Medicine groups</h3>
      <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {categories.slice(0, 7).map((c) => <GroupCard key={c.slug} c={c} />)}
        <li className="col-span-2 flex h-full flex-col justify-between rounded-[1.5rem] bg-brand-700 p-5 text-white sm:col-span-1 sm:rounded-[1.75rem] sm:p-6">
          <span className="font-display text-xl font-bold leading-tight">Search by manufacturer or active ingredient</span>
          <span className="mt-8 space-y-2 text-sm">
            <Link to="/manufacturers" className="flex items-center justify-between border-t border-white/20 pt-2 hover:underline">Manufacturers <ArrowRight size={16} aria-hidden /></Link>
            <Link to="/ingredients" className="flex items-center justify-between border-t border-white/20 pt-2 hover:underline">Ingredients A to Z <ArrowRight size={16} aria-hidden /></Link>
          </span>
        </li>
      </ul>
    </section>
  );
}

function Journey() {
  const sample = usePhotoPacks().slice(3, 7);
  return (
    <section aria-labelledby="b-journey" className="bg-sage py-16 sm:py-24">
      <div className="page grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className="eyebrow">For businesses</p>
          <h2 id="b-journey" className="mt-3 font-display text-[2rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink-900 sm:text-[2.75rem]">From search to quotation in four steps.</h2>
          <ol className="relative mt-10 space-y-7 before:absolute before:bottom-3 before:left-[1.1875rem] before:top-3 before:w-px before:bg-brand-200">
            {BUSINESS_STEPS.map((s, i) => (
              <li key={s.t} className="relative flex gap-5">
                <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white font-display text-base font-bold text-brand-700 ring-1 ring-brand-200">{i + 1}</span>
                <span>
                  <span className="block font-display text-lg font-bold text-ink-900">{s.t}</span>
                  <span className="mt-1 block leading-relaxed text-ink-600">{s.b}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-10 grid gap-3 sm:flex">
            <Link to="/business-enquiry" className="btn btn-lg btn-primary">Start a business enquiry <ArrowRight size={18} aria-hidden /></Link>
            <Link to="/businesses" className="btn btn-lg btn-secondary">How it works for businesses</Link>
          </div>
        </div>
        <figure>
          <div className="rounded-[2rem] bg-white p-4 shadow-[0_40px_80px_-40px_rgba(16,40,48,0.35)] ring-1 ring-ink-200/70 sm:p-6">
            <div className="flex items-center justify-between border-b border-ink-100 pb-4">
              <span className="font-display text-lg font-bold text-ink-900">Your list</span>
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">{sample.length} products</span>
            </div>
            <ul className="divide-y divide-ink-100">
              {sample.map((p) => (
                <li key={p.slug} className="flex items-center gap-4 py-3.5">
                  <span className="h-14 w-16 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-ink-200/70"><ProductImage src={productImage(p)} alt="" pad="p-1.5" sizes="64px" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink-900">{titleCase(p.name)}</span>
                    <span className="block truncate text-sm text-ink-500">{p.genericName ? titleCase(p.genericName) : ""}</span>
                  </span>
                  <span className="hidden items-center gap-2 rounded-full ring-1 ring-ink-200 sm:flex" aria-hidden>
                    <span className="flex h-8 w-8 items-center justify-center text-ink-400"><Minus size={14} /></span>
                    <span className="w-6 text-center text-sm text-ink-400">–</span>
                    <span className="flex h-8 w-8 items-center justify-center text-ink-400">+</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-2 rounded-2xl bg-brand-700 px-5 py-3.5 text-center font-semibold text-white">Send enquiry</div>
          </div>
          <figcaption className="mt-3 text-center text-sm text-ink-500">An illustration made from real listings. Quantities are yours to fill in.</figcaption>
        </figure>
      </div>
    </section>
  );
}

function Individuals() {
  return (
    <section aria-labelledby="b-ind" className="page py-16 sm:py-24">
      <div className="grid overflow-hidden rounded-[2rem] ring-1 ring-ink-200 lg:grid-cols-[1fr_1.4fr]">
        <div className="aspect-[4/3] lg:aspect-auto"><Pic name="n5" mob="n5-m" w={[1200, 1600]} sizes="40vw" alt="A young man helping an older man sort his medicines at a table" /></div>
        <div className="p-6 sm:p-10">
          <p className="eyebrow">For individuals</p>
          <h2 id="b-ind" className="mt-3 font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] text-ink-900 sm:text-[2.25rem]">Looking for a medicine for yourself or your family?</h2>
          <ul className="mt-6 space-y-4">
            {INDIVIDUAL_POINTS.map((x, i) => (
              <li key={x.t} className="flex gap-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${i === 1 ? "bg-accent-100 text-accent-800" : "bg-brand-50 text-brand-700"}`}>{i === 1 ? <X size={13} aria-hidden /> : <Check size={13} aria-hidden />}</span>
                <span><span className="font-semibold text-ink-900">{x.t}.</span> <span className="text-ink-600">{x.b}</span></span>
              </li>
            ))}
          </ul>
          <Link to="/quote?country=IN" className="btn btn-secondary mt-8">Enquire from India</Link>
        </div>
      </div>
    </section>
  );
}

function Packs() {
  const packs = usePhotoPacks().slice(8, 16);
  return (
    <section aria-labelledby="b-packs" className="page pb-16 sm:pb-24">
      <Head kicker="Genuine packs" title="Know the pack when you see it." sub="Listings shown with the manufacturer's own pack photo." action={<Link to="/products?photo=1" className="text-sm font-semibold text-brand-700 hover:underline">See all</Link>} />
      <h3 id="b-packs" className="sr-only">Packs</h3>
      <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4">
        {packs.map((p) => (
          <li key={p.slug} className="flex flex-col">
            <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="group block"><Tile p={p} className="transition-transform duration-500 group-hover:-translate-y-1" /></Link>
            <Link to={`/products/${p.slug}`} className="mt-3 truncate font-semibold text-ink-900 hover:text-brand-700">{titleCase(p.name)}</Link>
            <span className="truncate text-sm text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</span>
            <div className="mt-3"><QuoteButton product={p} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Trust() {
  const p = usePhotoPacks()[16];
  return (
    <section aria-labelledby="b-trust" className="bg-white py-16 sm:py-24">
      <div className="page grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <div className="relative mx-auto w-full max-w-md">
          {p ? <Tile p={p} pad="p-8" sizes="420px" className="rounded-[2rem]" /> : <span className="skeleton block aspect-[5/4] rounded-[2rem]" />}
          {p && (
            <div className="mt-5 text-center">
              <p className="font-display text-xl font-bold text-ink-900">{titleCase(p.name)}</p>
              <p className="text-ink-600">{p.genericName ? titleCase(p.genericName) : ""}</p>
              <p className="mt-1 text-sm text-ink-500">{p.manufacturer}</p>
            </div>
          )}
        </div>
        <div>
          <p className="eyebrow">Quality and trust</p>
          <h2 id="b-trust" className="mt-3 font-display text-[2rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink-900 sm:text-[2.75rem]">Every listing, in plain words.</h2>
          <ul className="mt-8 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {LISTING_SHOWS.map((x) => (
              <li key={x} className="flex items-start gap-2.5 text-ink-700"><Check size={18} className="mt-0.5 shrink-0 text-brand-600" aria-hidden />{x}</li>
            ))}
          </ul>
          <p className="mt-8 rounded-2xl bg-sage p-5 text-sm leading-relaxed text-ink-700">
            OneTrueDose does not sell, stock, dispense or deliver medicines and takes no payments. Price, availability and documents come from the supplier in the quotation.
          </p>
          <Link to="/trust" className="mt-5 inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">What we check, and what we don't <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}

function International() {
  const f = useCatalogueFacts();
  return (
    <section aria-labelledby="b-intl" className="bg-brand-900 py-16 text-white sm:py-24">
      <div className="page grid gap-12 lg:grid-cols-[1.3fr_1fr] lg:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent-300">International buyers</p>
          <h2 id="b-intl" className="mt-4 font-display text-[2rem] font-extrabold leading-[1.02] tracking-[-0.035em] [text-wrap:balance] sm:text-[3.25rem]">Medicines marketed in India, one enquiry from wherever you are.</h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-brand-100">{SMALL}</p>
        </div>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[1.5rem] bg-white/10">
          {[[fmt(f.total), "medicines listed"], [fmt(f.withPhoto), "with the maker's pack photo"], [f.makers.length ? String(f.makers.length) : "…", "manufacturer pages"], [f.categories.length ? String(f.categories.length) : "…", "medicine groups"]].map(([v, k]) => (
            <div key={k} className="bg-brand-900 p-5">
              <dt className="sr-only">{k}</dt>
              <dd><span className="block font-display text-3xl font-extrabold">{v}</span><span className="text-sm text-brand-100">{k}</span></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Guides() {
  const [first, ...rest] = GUIDES;
  return (
    <section aria-labelledby="b-guides" className="page py-16 sm:py-24">
      <Head kicker="Buyer guides" title="Check a medicine and a supplier before you buy." action={<Link to="/guides" className="text-sm font-semibold text-brand-700 hover:underline">All guides</Link>} />
      <h3 id="b-guides" className="sr-only">Guides</h3>
      <div className="mt-10 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Link to={first.to} className="group overflow-hidden rounded-[1.75rem] bg-sage">
          <span className="block aspect-[2/1] overflow-hidden"><Pic name="guides" w={[800, 1200, 1600]} sizes="(min-width:1024px) 50vw, 92vw" alt="A woman reading the label on a medicine bottle" ratio={[2, 1]} className="transition-transform duration-700 group-hover:scale-[1.02]" /></span>
          <span className="block p-6">
            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-700">{first.k}</span>
            <span className="mt-2 block font-display text-2xl font-bold text-ink-900">{first.t}</span>
            <span className="mt-2 block text-ink-600">{first.b}</span>
          </span>
        </Link>
        <ul className="grid gap-3">
          {rest.map((g) => (
            <li key={g.to}>
              <Link to={g.to} className="group flex items-center justify-between gap-4 rounded-2xl border border-ink-200 bg-white px-5 py-4 transition-colors hover:border-brand-300">
                <span>
                  <span className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-700">{g.k}</span>
                  <span className="block font-semibold text-ink-900">{g.t}</span>
                </span>
                <ArrowRight size={18} className="shrink-0 text-brand-700 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Help() {
  const c = useContact();
  return (
    <section aria-labelledby="b-help" className="page pb-16 sm:pb-24">
      <div className="grid gap-4 lg:grid-cols-2">
        {c.aiEnabled && (
          <div className="rounded-[1.75rem] bg-brand-50 p-6 sm:p-8">
            <Sparkles size={22} className="text-brand-700" aria-hidden />
            <h2 id="b-help" className="mt-4 font-display text-2xl font-bold text-ink-900">Not sure where to start? Ask.</h2>
            <p className="mt-2 leading-relaxed text-ink-600">Describe a medicine by brand or salt, or ask how a quotation works. Type or speak in English, Hindi or Hinglish. An automatic assistant, not a person or a pharmacist.</p>
            <button type="button" onClick={c.openAssistant} className="btn btn-primary mt-6"><Sparkles size={16} aria-hidden /> Ask OneTrueDose AI</button>
          </div>
        )}
        <div className="rounded-[1.75rem] border border-ink-200 p-6 sm:p-8">
          <MessageCircle size={22} className="text-brand-700" aria-hidden />
          <h2 className="mt-4 font-display text-2xl font-bold text-ink-900">Prefer to write to a person?</h2>
          <p className="mt-2 leading-relaxed text-ink-600">Your message comes to the OneTrueDose team, not to the assistant.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {c.whatsapp && <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-secondary"><MessageCircle size={16} aria-hidden /> WhatsApp</a>}
            {c.email && <a href={c.email} className="btn btn-secondary"><Mail size={16} aria-hidden /> Email</a>}
          </div>
        </div>
      </div>
    </section>
  );
}

function Closing() {
  const packs = usePhotoPacks().slice(17, 23);
  return (
    <section aria-labelledby="b-close" className="overflow-hidden bg-[radial-gradient(60rem_30rem_at_50%_0%,rgb(var(--c-canvas))_20%,rgb(var(--c-sage))_100%)] pt-16 sm:pt-24">
      <div className="page text-center">
        <h2 id="b-close" className="mx-auto max-w-3xl font-display text-[2.25rem] font-extrabold leading-[1] tracking-[-0.04em] text-ink-900 sm:text-[3.5rem]">Put your list together. <span className="text-brand-600">We'll pass it on.</span></h2>
        <div className="mx-auto mt-8 grid max-w-md gap-3 sm:flex sm:max-w-none sm:justify-center">
          <Link to="/products" className="btn btn-lg btn-primary">Browse the catalogue</Link>
          <Link to="/business-enquiry" className="btn btn-lg btn-secondary">Start a business enquiry</Link>
        </div>
      </div>
      <ul className="mx-auto mt-14 flex max-w-6xl translate-y-8 justify-center gap-4 px-4" aria-hidden>
        {packs.map((p, i) => <li key={p.slug} className={`w-40 shrink-0 sm:w-48 ${i > 2 ? "hidden md:block" : ""} ${i % 2 ? "translate-y-6" : ""}`}><Tile p={p} /></li>)}
      </ul>
    </section>
  );
}

export default function DirectionWall() {
  useDirectionChrome("a");
  return (
    <div>
      <CatalogueWallHero />
      <Groups />
      <Journey />
      <Individuals />
      <Packs />
      <Trust />
      <International />
      <Guides />
      <Help />
      <Closing />
      <DirectionFooter tone="wall" />
    </div>
  );
}
