import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Mail, MessageCircle, Sparkles } from "lucide-react";
import SearchBox from "../../components/SearchBox";
import QuoteButton from "../../components/QuoteButton";
import { ProductImage } from "../../components/product/bits";
import { productImage } from "../../lib/illustration";
import { titleCase } from "../../lib/categories";
import { categoryPath } from "../../lib/paths";
import type { Product } from "../../types";
import { BUSINESS_STEPS, EYEBROW, GUIDES, INDIVIDUAL_POINTS, INTRO, SMALL, Pic, fmt, useCatalogueFacts, useContact, usePhotoPacks, useQuickSearches } from "./shared";
import { DirectionFooter, useDirectionChrome } from "./chrome";

// Direction C, "Atelier": human-centred editorial. Warm stone paper, deep ink
// navy, a saffron accent used sparingly, a serif display face (Instrument
// Serif) over Inter. Photographs of people reading labels and helping each
// other carry the story; genuine packs sit on cream plates like objects in a
// catalogue. Design review only (?home=c, dev server).

const serif = "font-['Instrument_Serif',Georgia,serif] font-normal";

function Kicker({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <p className={`text-[12px] font-semibold uppercase tracking-[0.16em] ${light ? "text-accent-300" : "text-accent-700"}`}>{children}</p>;
}

function H2({ id, children, light = false, className = "" }: { id?: string; children: React.ReactNode; light?: boolean; className?: string }) {
  return <h2 id={id} className={`${serif} mt-4 text-[2.5rem] leading-[1] tracking-[-0.02em] [text-wrap:balance] sm:text-[3.5rem] ${light ? "text-white" : "text-brand-900"} ${className}`}>{children}</h2>;
}

function Plate({ p, sizes = "260px" }: { p: Product; sizes?: string }) {
  return (
    <span className="block aspect-[4/5] bg-[#EFE9DF] transition-colors group-hover:bg-[#E8E0D2]">
      <ProductImage src={productImage(p)} alt="" pad="p-[16%]" sizes={sizes} />
    </span>
  );
}

function Hero() {
  const quick = useQuickSearches();
  const pack = usePhotoPacks()[0];
  return (
    <section aria-labelledby="c-title" className="bg-sage">
      <div className="page grid gap-10 pb-12 pt-8 sm:pt-12 lg:grid-cols-12 lg:gap-12 lg:pb-20 lg:pt-16">
        <div className="lg:col-span-6 lg:self-center">
          <Kicker>{EYEBROW}</Kicker>
          <h1 id="c-title" className={`${serif} mt-5 text-[3.25rem] leading-[0.92] tracking-[-0.025em] text-brand-900 min-[400px]:text-[3.6rem] sm:text-[5.25rem] xl:text-[6.5rem]`}>
            Medicine quotes, <em className="text-accent-700">in one list.</em>
          </h1>
          <p className="mt-6 max-w-lg text-[1.0625rem] leading-relaxed text-ink-700 sm:text-lg">{INTRO}</p>
          <div id="hero-search" className="mt-8 hidden max-w-xl lg:block"><SearchBox variant="hero" /></div>
          <p className="mt-3 hidden flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-500 lg:flex">
            <span>{quick.label}</span>
            {quick.items.map((q) => <button key={q} type="button" onClick={() => quick.go(q)} className="underline decoration-ink-300 underline-offset-4 hover:text-brand-900">{q}</button>)}
          </p>
          <div className="mt-8 grid gap-3 sm:flex">
            <Link to="/business-enquiry" className="btn btn-lg rounded-full bg-brand-900 px-7 text-white hover:bg-brand-800">Start a business enquiry <ArrowRight size={18} aria-hidden /></Link>
            <Link to="/products" className="btn btn-lg rounded-full border border-brand-900/25 bg-transparent px-7 text-brand-900 hover:bg-white">Browse the catalogue</Link>
          </div>
          <p className="mt-5 max-w-lg text-[13px] leading-relaxed text-ink-500">{SMALL}</p>
        </div>
        <div className="relative lg:col-span-6">
          <div className="aspect-[4/3] overflow-hidden rounded-t-[999px] rounded-b-[1.5rem] sm:aspect-[5/4] lg:aspect-[4/5]">
            <Pic name="c1" mob="c1-m" w={[800, 1200, 1600]} sizes="(min-width: 1024px) 45vw, 100vw" alt="A woman reading the label on a medicine bottle" eager className="object-[38%_50%]" />
          </div>
          {pack && (
            <Link to={`/products/${pack.slug}`} className="group absolute -bottom-6 left-4 flex w-[16.5rem] items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_30px_60px_-30px_rgba(13,26,48,0.45)] sm:left-8 lg:-left-10 lg:bottom-12">
              <span className="h-16 w-16 shrink-0 bg-[#EFE9DF]"><ProductImage src={productImage(pack)} alt="" pad="p-1.5" sizes="64px" eager /></span>
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-700">From the catalogue</span>
                <span className="block truncate font-semibold text-brand-900 group-hover:underline">{titleCase(pack.name)}</span>
                <span className="block truncate text-xs text-ink-500">{pack.genericName ? titleCase(pack.genericName) : ""}</span>
              </span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

function TwoWays() {
  return (
    <section aria-labelledby="c-ways" className="page py-16 sm:py-28">
      <div className="max-w-3xl">
        <Kicker>Two ways in</Kicker>
        <H2 id="c-ways">For a business buying in volume, or a person looking for one medicine.</H2>
      </div>
      <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-12">
        <article className="flex flex-col">
          <div className="aspect-[4/3] overflow-hidden rounded-[1.5rem]"><Pic name="n3-m" w={[480, 800, 1200]} sizes="(min-width:1024px) 45vw, 92vw" alt="A man smiling while reading his phone" /></div>
          <h3 className={`${serif} mt-6 text-[2rem] leading-tight text-brand-900`}>Businesses</h3>
          <p className="mt-2 max-w-md leading-relaxed text-ink-600">Pharmacies, distributors, importers, hospitals and procurement teams: one list, one enquiry, one quotation from a licensed supplier.</p>
          <ol className="mt-6 divide-y divide-ink-200 border-y border-ink-200">
            {BUSINESS_STEPS.map((s, i) => (
              <li key={s.t} className="flex gap-4 py-3"><span className={`${serif} w-6 text-xl text-accent-700`}>{i + 1}</span><span className="font-medium text-brand-900">{s.t}</span></li>
            ))}
          </ol>
          <Link to="/business-enquiry" className="mt-6 inline-flex items-center gap-1.5 font-semibold text-brand-900 underline decoration-accent-400 decoration-2 underline-offset-[6px]">Start a business enquiry <ArrowRight size={16} aria-hidden /></Link>
        </article>
        <article className="flex flex-col lg:mt-24">
          <div className="aspect-[4/3] overflow-hidden rounded-[1.5rem]"><Pic name="n5" mob="n5-m" w={[1200, 1600]} sizes="(min-width:1024px) 45vw, 92vw" alt="A young man helping an older man sort his medicines at a table" /></div>
          <h3 className={`${serif} mt-6 text-[2rem] leading-tight text-brand-900`}>Individuals</h3>
          <ul className="mt-2 space-y-3">
            {INDIVIDUAL_POINTS.map((x) => <li key={x.t} className="max-w-md leading-relaxed text-ink-600"><span className="font-semibold text-brand-900">{x.t}.</span> {x.b}</li>)}
          </ul>
          <Link to="/quote?country=IN" className="mt-6 inline-flex items-center gap-1.5 font-semibold text-brand-900 underline decoration-accent-400 decoration-2 underline-offset-[6px]">Enquire from India <ArrowRight size={16} aria-hidden /></Link>
        </article>
      </div>
    </section>
  );
}

function Catalogue() {
  const packs = usePhotoPacks().slice(1, 13);
  const { categories } = useCatalogueFacts();
  return (
    <section aria-labelledby="c-cat" className="bg-white py-16 sm:py-28">
      <div className="page flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <Kicker>The catalogue</Kicker>
          <H2 id="c-cat">Real packs, photographed by the people who make them.</H2>
        </div>
        <Link to="/products?photo=1" className="inline-flex items-center gap-1.5 font-semibold text-brand-900 underline decoration-accent-400 decoration-2 underline-offset-[6px]">See every pack <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <ul className="no-scrollbar mt-12 flex snap-x snap-mandatory gap-5 overflow-x-auto px-[max(1rem,calc((100vw_-_80rem)/2_+_2rem))] scroll-px-[max(1rem,calc((100vw_-_80rem)/2_+_2rem))] pb-2">
        {packs.map((p) => (
          <li key={p.slug} className="w-[13.5rem] shrink-0 snap-start sm:w-[15rem]">
            <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="group block"><Plate p={p} /></Link>
            <Link to={`/products/${p.slug}`} className="mt-3 block truncate font-semibold text-brand-900 hover:underline">{titleCase(p.name)}</Link>
            <p className="truncate text-sm text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</p>
            <p className="truncate text-xs text-ink-500">{p.manufacturer ?? "\u00a0"}</p>
            <div className="mt-3"><QuoteButton product={p} className="btn-sm w-full rounded-full" /></div>
          </li>
        ))}
      </ul>
      <div className="page mt-12">
        <ul className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <li key={c.slug}><Link to={categoryPath(c.slug)} className="inline-flex items-baseline gap-2 rounded-full border border-ink-200 px-4 py-2 text-brand-900 transition-colors hover:border-brand-900">{c.name} <span className="text-xs text-ink-500">{c.productCount}</span></Link></li>
          ))}
          <li><Link to="/manufacturers" className="inline-flex rounded-full bg-brand-900 px-4 py-2 text-white hover:bg-brand-800">Manufacturers</Link></li>
          <li><Link to="/ingredients" className="inline-flex rounded-full bg-brand-900 px-4 py-2 text-white hover:bg-brand-800">Ingredients A–Z</Link></li>
        </ul>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section aria-labelledby="c-how" className="page py-16 sm:py-28">
      <div className="max-w-2xl"><Kicker>How a quotation works</Kicker><H2 id="c-how">Four steps, and nothing to pay on this website.</H2></div>
      <ol className="mt-12 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4 lg:gap-8">
        {BUSINESS_STEPS.map((s, i) => (
          <li key={s.t} className="border-t border-brand-900 pt-5">
            <span className={`${serif} block text-[3rem] leading-none text-accent-600 sm:text-[4rem]`}>{i + 1}</span>
            <h3 className="mt-4 text-lg font-semibold text-brand-900">{s.t}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-600 sm:text-base">{s.b}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Trust() {
  const does = ["Lists medicines marketed in India with composition, strength, pack and marketer", "Shows the manufacturer's own pack photo where it has been checked against the listing", "Passes your list and details to a licensed supplier", "Publishes guides on documents, CoAs and supplier checks"];
  const doesnt = ["Sell, stock, dispense or deliver medicines", "Take payments", "Set prices: the supplier quotes them", "Approve a medicine for your market"];
  return (
    <section aria-labelledby="c-trust" className="bg-white py-16 sm:py-28">
      <div className="page grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4"><Kicker>Quality and trust</Kicker><H2 id="c-trust">Plainly, what we do and don't.</H2>
          <Link to="/trust" className="mt-8 inline-flex items-center gap-1.5 font-semibold text-brand-900 underline decoration-accent-400 decoration-2 underline-offset-[6px]">Trust and safety <ArrowRight size={16} aria-hidden /></Link>
        </div>
        <div className="grid gap-10 sm:grid-cols-2 lg:col-span-8">
          {[["OneTrueDose does", does], ["OneTrueDose does not", doesnt]].map(([t, list]) => (
            <div key={t as string}>
              <h3 className={`${serif} text-[1.75rem] text-brand-900`}>{t as string}</h3>
              <ul className="mt-4 divide-y divide-ink-200 border-y border-ink-200">
                {(list as string[]).map((x) => <li key={x} className="py-3.5 leading-relaxed text-ink-700">{x}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function International() {
  const f = useCatalogueFacts();
  return (
    <section aria-labelledby="c-intl" className="bg-brand-900 py-20 text-white sm:py-32">
      <div className="page grid gap-12 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8">
          <Kicker light>International</Kicker>
          <H2 id="c-intl" light className="sm:text-[4.25rem]">From India&rsquo;s catalogue to a buyer anywhere, <em className="text-accent-300">in one enquiry.</em></H2>
        </div>
        <div className="lg:col-span-4">
          <p className="leading-relaxed text-white/80">{SMALL}</p>
          <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-white/20 pt-6">
            <div><dt className="text-sm text-white/70">Medicines listed</dt><dd className={`${serif} text-[2.5rem] leading-none`}>{fmt(f.total)}</dd></div>
            <div><dt className="text-sm text-white/70">With the maker&rsquo;s pack photo</dt><dd className={`${serif} text-[2.5rem] leading-none`}>{fmt(f.withPhoto)}</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}

function Journal() {
  const [lead, ...rest] = GUIDES;
  return (
    <section aria-labelledby="c-guides" className="page py-16 sm:py-28">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl"><Kicker>Buyer guides</Kicker><H2 id="c-guides">Read before you buy.</H2></div>
        <Link to="/guides" className="inline-flex items-center gap-1.5 font-semibold text-brand-900 underline decoration-accent-400 decoration-2 underline-offset-[6px]">All guides <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <div className="mt-12 grid gap-10 lg:grid-cols-12">
        <Link to={lead.to} className="group lg:col-span-7">
          <span className="block aspect-[2/1] overflow-hidden rounded-[1.5rem]"><Pic name="guides" w={[800, 1200, 1600]} sizes="(min-width:1024px) 55vw, 92vw" alt="A woman reading the label on a medicine bottle" ratio={[2, 1]} className="transition-transform duration-700 group-hover:scale-[1.02]" /></span>
          <span className="mt-5 block text-[12px] font-semibold uppercase tracking-[0.16em] text-accent-700">{lead.k}</span>
          <span className={`${serif} mt-2 block text-[2.25rem] leading-tight text-brand-900 group-hover:underline`}>{lead.t}</span>
          <span className="mt-2 block max-w-lg text-ink-600">{lead.b}</span>
        </Link>
        <ul className="divide-y divide-ink-200 border-y border-ink-200 lg:col-span-5">
          {rest.map((g) => (
            <li key={g.to}>
              <Link to={g.to} className="group flex items-start justify-between gap-4 py-5">
                <span>
                  <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-accent-700">{g.k}</span>
                  <span className={`${serif} mt-1 block text-[1.5rem] leading-tight text-brand-900 group-hover:underline`}>{g.t}</span>
                </span>
                <ArrowUpRight size={20} className="mt-1 shrink-0 text-brand-900" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Contact() {
  const c = useContact();
  return (
    <section aria-labelledby="c-help" className="bg-sage py-16 sm:py-24">
      <div className="page grid items-center gap-10 lg:grid-cols-12">
        <div className="aspect-square overflow-hidden rounded-full lg:col-span-4"><Pic name="support" w={[480, 800, 1200]} sizes="(min-width:1024px) 30vw, 80vw" alt="A smiling man reading a message on his phone" ratio={[1, 1]} /></div>
        <div className="lg:col-span-7 lg:col-start-6">
          <Kicker>Talk to us</Kicker>
          <H2 id="c-help">Questions about a list? Write to us.</H2>
          <p className="mt-4 max-w-lg leading-relaxed text-ink-600">Your message on WhatsApp or by email comes to the OneTrueDose team. OneTrueDose AI can help you find medicines at any hour; it is an automatic assistant, not a person or a pharmacist.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {c.whatsapp && <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className="btn rounded-full bg-brand-900 px-6 text-white hover:bg-brand-800"><MessageCircle size={16} aria-hidden /> WhatsApp</a>}
            {c.email && <a href={c.email} className="btn rounded-full border border-brand-900/25 px-6 text-brand-900 hover:bg-white"><Mail size={16} aria-hidden /> Email</a>}
            {c.aiEnabled && <button type="button" onClick={c.openAssistant} className="btn rounded-full border border-brand-900/25 px-6 text-brand-900 hover:bg-white"><Sparkles size={16} aria-hidden /> Ask OneTrueDose AI</button>}
          </div>
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section aria-labelledby="c-close" className="page py-20 text-center sm:py-28">
      <h2 id="c-close" className={`${serif} mx-auto max-w-4xl text-[2.75rem] leading-[0.98] tracking-[-0.02em] text-brand-900 sm:text-[4.5rem]`}>Write the list once. <em className="text-accent-700">Let the supplier answer.</em></h2>
      <div className="mx-auto mt-10 grid max-w-md gap-3 sm:flex sm:max-w-none sm:justify-center">
        <Link to="/business-enquiry" className="btn btn-lg rounded-full bg-brand-900 px-7 text-white hover:bg-brand-800">Start a business enquiry</Link>
        <Link to="/products" className="btn btn-lg rounded-full border border-brand-900/25 px-7 text-brand-900 hover:bg-sage">Browse the catalogue</Link>
      </div>
    </section>
  );
}

export default function DirectionAtelier() {
  useDirectionChrome("home-c");
  return (
    <div>
      <Hero />
      <TwoWays />
      <Catalogue />
      <HowItWorks />
      <Trust />
      <International />
      <Journal />
      <Contact />
      <Closing />
      <DirectionFooter tone="atelier" />
    </div>
  );
}
