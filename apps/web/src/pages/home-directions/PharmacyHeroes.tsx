import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, ClipboardList, Mail, MessageCircle, Pause, Play, Search as SearchIcon, Send } from "lucide-react";
import QuoteButton from "../../components/QuoteButton";
import { useQuoteList } from "../../lib/quote";
import SearchBox from "../../components/SearchBox";
import { ProductImage } from "../../components/product/bits";
import { productImage } from "../../lib/illustration";
import { titleCase } from "../../lib/categories";
import type { Product } from "../../types";
import { EYEBROW, HEADLINE_1, HEADLINE_2, INTRO, SMALL, Pic, fmt, useCatalogueFacts, useContact, usePhotoPacks, useQuickSearches } from "./shared";

// Six hero concepts for Concept A (Pharmacy, blue). Design review only:
// /?home=d&hero=a1 … a6 on the dev server or a VITE_DESIGN_PREVIEW build.
// Every photo of people is a Pexels-licensed photo already in the project
// (docs/design/onetruedose-image-licences.md); every medicine pack is the
// manufacturer's own photo from the catalogue (the 23 checked home packs).
// Wording is the approved home copy; no new claims.

type Tone = "dark" | "light";

const IVORY = "bg-[#F7F4EE]";

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setR(m.matches);
    const on = () => setR(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return r;
}

function Eyebrow({ tone, children = EYEBROW }: { tone: Tone; children?: ReactNode }) {
  return (
    <p className={`text-[12px] font-semibold uppercase tracking-[0.16em] ${tone === "dark" ? "text-white/75" : "text-brand-700"}`}>
      {children}
    </p>
  );
}

function Search({ tone, wide = true }: { tone: Tone; wide?: boolean }) {
  const quick = useQuickSearches();
  return (
    <>
      <div id="hero-search" className={`mt-8 hidden lg:block ${wide ? "max-w-2xl" : "max-w-xl"}`}><SearchBox variant="hero" /></div>
      <p className={`mt-3 hidden flex-wrap items-center gap-x-3 gap-y-1 text-sm lg:flex ${tone === "dark" ? "text-white/70" : "text-ink-500"}`}>
        <span>{quick.label}</span>
        {quick.items.map((q) => (
          <button key={q} type="button" onClick={() => quick.go(q)} className={`underline-offset-4 hover:underline ${tone === "dark" ? "text-white" : "text-ink-800"}`}>{q}</button>
        ))}
      </p>
    </>
  );
}

function Actions({ tone, primary = "blue" }: { tone: Tone; primary?: "blue" | "white" }) {
  const p = primary === "white" ? "bg-white text-brand-800 hover:bg-brand-50" : "bg-brand-700 text-white hover:bg-brand-800";
  const s = tone === "dark" ? "text-white ring-1 ring-white/45 hover:bg-white/10" : "bg-white text-ink-900 ring-1 ring-ink-300 hover:ring-ink-400";
  return (
    <div className="mt-7 grid gap-3 sm:flex">
      <Link to="/business-enquiry" className={`btn btn-lg ${p}`}>Start a business enquiry <ArrowRight size={18} aria-hidden /></Link>
      <Link to="/products" className={`btn btn-lg ${s}`}>Browse the catalogue</Link>
    </div>
  );
}

function Small({ tone }: { tone: Tone }) {
  return <p className={`mt-5 max-w-xl text-[13px] leading-relaxed ${tone === "dark" ? "text-white/65" : "text-ink-500"}`}>{SMALL}</p>;
}

function PackTile({ p, className = "", label = true, eager = false }: { p: Product | null; className?: string; label?: boolean; eager?: boolean }) {
  if (!p) return <span className={`skeleton block rounded-2xl ${className}`} />;
  return (
    <Link to={`/products/${p.slug}`} className={`group block rounded-2xl bg-white p-3 shadow-[0_18px_40px_-22px_rgba(7,30,60,0.45)] ring-1 ring-black/5 transition-transform duration-300 hover:-translate-y-0.5 ${className}`}>
      <span className="block aspect-[5/4]"><ProductImage src={productImage(p)} alt="" pad="p-1" sizes="200px" eager={eager} /></span>
      {label && (
        <>
          <span className="mt-2 block truncate text-[13px] font-semibold text-ink-900 group-hover:text-brand-700">{titleCase(p.name)}</span>
          <span className="block truncate text-[12px] text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</span>
        </>
      )}
    </Link>
  );
}

function PauseToggle({ paused, onToggle, tone }: { paused: boolean; onToggle: () => void; tone: Tone }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={paused} aria-label={paused ? "Play the pack animation" : "Pause the pack animation"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full ${tone === "dark" ? "bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20" : "bg-white text-ink-700 ring-1 ring-ink-200 hover:ring-ink-300"}`}>
      {paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />}
    </button>
  );
}

// 1. HUMAN CONNECTION: warm ivory, one natural daylight photograph of care.
function HeroHuman() {
  return (
    <section aria-labelledby="h-title" className={`${IVORY} text-ink-900`}>
      <div className="page grid items-center gap-8 pb-10 pt-8 sm:pt-12 lg:grid-cols-[1.08fr_1fr] lg:gap-12 lg:pb-16 lg:pt-14">
        <div className="motion-safe:animate-[otd-hero-in_0.7s_ease-out_both]">
          <Eyebrow tone="light" />
          <h1 id="h-title" className="mt-4 text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-brand-950 min-[400px]:text-[2.75rem] sm:text-[3.75rem] xl:text-[4.25rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-brand-600">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-ink-700 sm:text-lg">{INTRO}</p>
          <Search tone="light" />
          <Actions tone="light" />
          <Small tone="light" />
        </div>
        <figure className="relative">
          <div className="aspect-[16/10] overflow-hidden rounded-[1.75rem] sm:aspect-[4/3] lg:aspect-[1/1] lg:rounded-[2.25rem]">
            <Pic name="n5" mob="n5-m" w={[1200, 1600, 2400]} sizes="(min-width:1024px) 46vw, 100vw" eager ratio={[5, 6]}
              className="object-[46%_85%]" alt="A young man helping an older man sort his tablets at a kitchen table" />
          </div>
          <figcaption className="absolute bottom-4 left-4 right-4 max-w-sm rounded-2xl bg-white/90 px-4 py-3 text-[13px] leading-snug text-ink-700 shadow-sm backdrop-blur sm:bottom-6 sm:left-6">
            Every listing shows the composition, strength, pack and maker, so the right medicine is easy to name.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

// 2. HUMAN + CATALOGUE: the buyer at the shelf, and the genuine packs.
function HeroHumanCatalogue() {
  const packs = usePhotoPacks().slice(0, 3);
  return (
    <section aria-labelledby="h-title" className="bg-brand-50/70 text-ink-900">
      <div className="page grid items-center gap-8 pb-12 pt-8 sm:pt-12 lg:grid-cols-[1.08fr_1fr] lg:gap-12 lg:pb-16 lg:pt-14">
        <div className="motion-safe:animate-[otd-hero-in_0.7s_ease-out_both]">
          <Eyebrow tone="light" />
          <h1 id="h-title" className="mt-4 text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-brand-950 min-[400px]:text-[2.75rem] sm:text-[3.75rem] xl:text-[4.25rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-brand-600">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-ink-700 sm:text-lg">{INTRO}</p>
          <Search tone="light" />
          <Actions tone="light" />
          <Small tone="light" />
        </div>
        <div className="relative pb-16 sm:pb-20">
          <div className="aspect-[16/10] overflow-hidden rounded-[1.75rem] lg:aspect-[4/3.4]">
            <Pic name="business" w={[480, 800, 1200]} sizes="(min-width:1024px) 50vw, 100vw" eager ratio={[16, 9]}
              className="object-[62%_40%]" alt="A pharmacist reaching for a medicine pack on a shelf" />
          </div>
          <div className="absolute -bottom-1 left-3 right-3 sm:left-6 sm:right-auto">
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-medium text-ink-700 shadow-sm ring-1 ring-black/5">
              <BadgeCheck size={14} className="text-accent-600" aria-hidden /> Manufacturer pack photos from the catalogue
            </p>
            <ul className="grid grid-cols-3 gap-2 sm:w-[30rem] sm:gap-3">
              {(packs.length ? packs : [null, null, null]).map((p, i) => (
                <li key={p?.slug ?? i} className={i === 1 ? "sm:-translate-y-4" : ""}><PackTile p={p} eager className="h-full" /></li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

// 3. CINEMATIC: one full-bleed photograph, navy light, white type.
function HeroCinematic() {
  return (
    <section aria-labelledby="h-title" className="relative isolate overflow-hidden bg-brand-950 text-white">
      <div className="relative h-[15rem] min-[400px]:h-[17rem] sm:h-[22rem] lg:absolute lg:inset-0 lg:h-auto">
        <div className="h-full w-full motion-safe:animate-[otd-hero-zoom_2.4s_ease-out_both]">
          <Pic name="hero-counter" mob="hero-counter-m" w={[1200, 1600, 2400]} sizes="100vw" eager ratio={[16, 9]}
            className="object-[70%_35%] lg:object-[62%_40%]" alt="A woman reading the label on a medicine pack" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-brand-950 via-brand-950/20 to-transparent lg:bg-gradient-to-r lg:from-brand-950 lg:via-brand-950/75 lg:to-brand-950/0" />
      </div>
      <div className="page relative -mt-14 pb-12 lg:mt-0 lg:flex lg:min-h-[44rem] lg:items-center lg:py-20">
        <div className="max-w-2xl motion-safe:animate-[otd-hero-in_0.9s_0.15s_ease-out_both]">
          <Eyebrow tone="dark" />
          <h1 id="h-title" className="mt-4 text-[2.6rem] font-extrabold leading-[1] tracking-[-0.04em] min-[400px]:text-[2.9rem] sm:text-[4rem] xl:text-[4.75rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-brand-300">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-white/85 sm:text-lg">{INTRO}</p>
          <Search tone="dark" />
          <Actions tone="dark" primary="white" />
          <Small tone="dark" />
        </div>
      </div>
    </section>
  );
}

// 4. EDITORIAL: ivory paper, a serif headline, a captioned photograph.
function HeroEditorial() {
  const f = useCatalogueFacts();
  return (
    <section aria-labelledby="h-title" className={`${IVORY} text-ink-900`}>
      <div className="page pb-12 pt-8 sm:pt-12 lg:pb-16 lg:pt-14">
        <div className="hidden items-center justify-between border-b border-ink-900/15 pb-3 text-[12px] uppercase tracking-[0.16em] text-ink-600 sm:flex">
          <span>{EYEBROW}</span>
          <span>{f.total ? `${fmt(f.total)} listings · ${f.makers.length} manufacturers · ${f.categories.length} medicine groups` : "\u00a0"}</span>
        </div>
        <div className="mt-6 grid items-center gap-8 sm:mt-10 lg:grid-cols-[1.45fr_1fr] lg:gap-12">
          <div className="motion-safe:animate-[otd-hero-in_0.8s_ease-out_both]">
            <p className="text-[12px] uppercase tracking-[0.16em] text-ink-600 sm:hidden">{EYEBROW}</p>
            <h1 id="h-title" className="mt-3 font-['Instrument_Serif',Georgia,serif] text-[3.1rem] font-normal leading-[0.98] tracking-[-0.02em] text-brand-950 min-[400px]:text-[3.4rem] sm:mt-0 sm:text-[4.5rem] xl:text-[5.25rem]">
              <span className="block">{HEADLINE_1}</span>
              <span className="block italic text-brand-600">{HEADLINE_2}</span>
            </h1>
            <p className="mt-6 max-w-xl text-[1.0625rem] leading-relaxed text-ink-700 sm:text-lg">{INTRO}</p>
            <Search tone="light" />
            <Actions tone="light" />
          </div>
          <figure>
            <div className="aspect-[16/10] overflow-hidden rounded-[0.5rem] lg:aspect-[4/5]">
              <Pic name="c1" mob="c1-m" w={[800, 1200, 1600]} sizes="(min-width:1024px) 34vw, 100vw" eager ratio={[3, 2]}
                className="object-[52%_45%]" alt="A woman reading the label on a medicine container" />
            </div>
            <figcaption className="mt-3 flex gap-3 border-t border-ink-900/15 pt-3 text-[13px] leading-snug text-ink-600">
              <span className="font-semibold text-ink-900">Read the label.</span>
              <span>Each listing names the composition, strength, pack and manufacturer.</span>
            </figcaption>
          </figure>
        </div>
        <Small tone="light" />
      </div>
    </section>
  );
}

// 5. COMMERCE REIMAGINED: genuine packs laid out on a lit table.
function HeroLightTable() {
  const packs = usePhotoPacks().slice(0, 12);
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const still = reduced || paused;
  const list = packs.length ? packs : Array.from({ length: 12 }).map(() => null);
  return (
    <section aria-labelledby="h-title" className="relative overflow-hidden bg-gradient-to-b from-white via-brand-50/60 to-white text-ink-900">
      <div className="page grid items-center gap-6 pb-10 pt-8 sm:pt-12 lg:grid-cols-[1.08fr_1fr] lg:gap-10 lg:pb-14 lg:pt-14">
        <div className="relative z-10 motion-safe:animate-[otd-hero-in_0.7s_ease-out_both]">
          <Eyebrow tone="light" />
          <h1 id="h-title" className="mt-4 text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-brand-950 min-[400px]:text-[2.75rem] sm:text-[3.75rem] xl:text-[4.25rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-brand-600">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-ink-700 sm:text-lg">{INTRO}</p>
          <Search tone="light" />
          <Actions tone="light" />
          <Small tone="light" />
        </div>
        <div className="relative">
          <div className="[perspective:1600px]">
            <ul
              className={`grid grid-cols-4 gap-2.5 sm:gap-3.5 lg:grid-cols-3 lg:gap-4 [transform:rotateX(18deg)_rotateZ(-8deg)] lg:[transform:rotateX(24deg)_rotateZ(-10deg)] ${still ? "" : "motion-safe:animate-[otd-table-drift_28s_ease-in-out_infinite_alternate]"}`}
              aria-label="Medicines from the catalogue"
            >
              {list.slice(0, 12).map((p, i) => (
                <li key={p?.slug ?? i} className={`${i >= 8 ? "hidden lg:block" : ""} ${i % 3 === 1 ? "lg:translate-y-6" : ""}`}>
                  <PackTile p={p} label={false} eager={i < 6} className="p-2 sm:p-3" />
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 text-[12px] text-ink-500 lg:mt-8">
            <span className="inline-flex items-center gap-1.5"><BadgeCheck size={14} className="text-accent-600" aria-hidden /> Genuine manufacturer pack photos, checked against each listing</span>
            {!reduced && <PauseToggle paused={paused} onToggle={() => setPaused((v) => !v)} tone="light" />}
          </div>
        </div>
      </div>
    </section>
  );
}

// 6. THE RING (own direction): the logo's ring becomes a lens. A human
// moment inside, genuine packs travelling slowly around its edge.
function HeroRing() {
  const packs = usePhotoPacks().slice(0, 6);
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const still = reduced || paused;
  const spin = still ? "" : "motion-safe:animate-[otd-ring-spin_120s_linear_infinite]";
  const counter = still ? "" : "motion-safe:animate-[otd-ring-spin_120s_linear_infinite_reverse]";
  return (
    <section aria-labelledby="h-title" className="relative isolate overflow-hidden bg-brand-950 text-white">
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[42rem] w-[42rem] rounded-full border border-white/[0.06]" />
      <div className="page grid items-center gap-8 pb-12 pt-8 sm:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-16 lg:pt-14">
        <div className="motion-safe:animate-[otd-hero-in_0.8s_ease-out_both]">
          <Eyebrow tone="dark" />
          <h1 id="h-title" className="mt-4 text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] min-[400px]:text-[2.75rem] sm:text-[3.75rem] xl:text-[4.25rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-[#E3C48E]">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-white/80 sm:text-lg">{INTRO}</p>
          <Search tone="dark" />
          <Actions tone="dark" primary="white" />
          <Small tone="dark" />
        </div>
        <div className="relative mx-auto w-full max-w-[19rem] sm:max-w-[26rem] lg:max-w-[33rem]">
          <div className="relative aspect-square">
            <div className="absolute inset-[13%] overflow-hidden rounded-full ring-1 ring-white/20">
              <Pic name="individuals" w={[480, 800, 1200]} sizes="(min-width:1024px) 400px, 70vw" eager ratio={[1, 1]}
                className="object-[72%_45%]" alt="A woman reading the label on a medicine box at home" />
            </div>
            <div aria-hidden className="absolute inset-[6%] rounded-full border-2 border-white/80" />
            <span aria-hidden className="absolute right-[13%] top-[13%] h-3 w-3 rounded-full bg-[#E3C48E]" />
            <ul className={`absolute inset-0 ${spin}`} aria-label="Medicines from the catalogue">
              {(packs.length ? packs : Array.from({ length: 6 }).map(() => null)).map((p, i) => {
                const a = (i / 6) * 2 * Math.PI - Math.PI / 2;
                const x = 50 + 44 * Math.cos(a);
                const y = 50 + 44 * Math.sin(a);
                return (
                  <li key={p?.slug ?? i} className="absolute w-[24%] -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
                    <div className={counter}><PackTile p={p} label={false} eager className="rounded-xl p-1.5 sm:p-2" /></div>
                  </li>
                );
              })}
            </ul>
          </div>
          {!reduced && <div className="mt-2 flex justify-end"><PauseToggle paused={paused} onToggle={() => setPaused((v) => !v)} tone="dark" /></div>}
        </div>
      </div>
    </section>
  );
}


// DESK: the hero shows the real tool. The right-hand card is the visitor's
// actual quote list (this device). Empty, it offers three genuine packs to
// start with; each Add button really adds. Idea from Flexport and Linear,
// who show their working product instead of decoration.
function HeroDesk() {
  const lines = useQuoteList();
  const packs = usePhotoPacks().slice(0, 3);
  const c = useContact();
  const f = useCatalogueFacts();
  const steps = [
    { icon: SearchIcon, t: "Search", b: "Brand, salt or manufacturer" },
    { icon: ClipboardList, t: "Add to your list", b: "With the quantity you need" },
    { icon: Send, t: "Send one enquiry", b: "Form, WhatsApp or email" },
  ];
  return (
    <section aria-labelledby="h-title" className={`${IVORY} text-ink-900`}>
      <div className="page grid items-start gap-8 pb-12 pt-8 sm:pt-12 lg:grid-cols-[1.08fr_1fr] lg:gap-12 lg:pb-16 lg:pt-14">
        <div className="motion-safe:animate-[otd-hero-in_0.7s_ease-out_both]">
          <Eyebrow tone="light" />
          <h1 id="h-title" className="mt-4 text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-brand-900 min-[400px]:text-[2.75rem] sm:text-[3.75rem] xl:text-[4.25rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-brand-600">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-ink-700 sm:text-lg">{INTRO}</p>
          <Search tone="light" />
          <Actions tone="light" />
          <ol className="mt-8 hidden gap-3 sm:grid sm:grid-cols-3">
            {steps.map(({ icon: Icon, t, b }, i) => (
              <li key={t} className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                <span><span className="flex items-center gap-1.5 font-semibold"><Icon size={15} aria-hidden className="text-brand-600" />{t}</span><span className="block text-[13px] text-ink-600">{b}</span></span>
              </li>
            ))}
          </ol>
        </div>
        <aside aria-label="Your quote list" className="rounded-[1.75rem] bg-white p-5 shadow-[0_30px_70px_-40px_rgba(1,58,55,0.45)] ring-1 ring-black/5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 font-semibold"><ClipboardList size={18} className="text-brand-600" aria-hidden /> Your quote list</p>
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[12px] font-semibold text-brand-700">{lines.length} {lines.length === 1 ? "medicine" : "medicines"}</span>
          </div>
          {lines.length > 0 ? (
            <>
              <ul className="mt-4 divide-y divide-ink-100">
                {lines.slice(0, 4).map((l) => (
                  <li key={l.slug} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <Link to={`/products/${l.slug}`} className="min-w-0 truncate font-medium hover:text-brand-700">{titleCase(l.name)}</Link>
                    <span className="shrink-0 text-ink-500">Qty {fmt(l.qty)}</span>
                  </li>
                ))}
              </ul>
              {lines.length > 4 && <p className="text-[13px] text-ink-500">and {lines.length - 4} more</p>}
              <Link to="/quote" className="btn btn-lg mt-4 w-full bg-brand-600 text-white hover:bg-brand-700">Review and send <ArrowRight size={18} aria-hidden /></Link>
            </>
          ) : (
            <>
              <p className="mt-1 text-[13px] text-ink-500">Empty for now. Start with a medicine from the catalogue, or search on the left.</p>
              <ul className="mt-4 space-y-3">
                {(packs.length ? packs : [null, null, null]).map((p, i) => (
                  <li key={p?.slug ?? i} className="flex items-center gap-3 rounded-2xl border border-ink-200 p-2.5">
                    {p ? (
                      <>
                        <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="block h-16 w-20 shrink-0"><ProductImage src={productImage(p)} alt="" pad="p-1" sizes="80px" eager /></Link>
                        <span className="min-w-0 flex-1">
                          <Link to={`/products/${p.slug}`} className="block truncate text-sm font-semibold hover:text-brand-700">{titleCase(p.name)}</Link>
                          <span className="block truncate text-[12px] text-ink-500">{p.genericName ? titleCase(p.genericName) : ""}{p.manufacturer ? ` · ${p.manufacturer}` : ""}</span>
                        </span>
                        <QuoteButton product={p} className="btn-sm shrink-0" />
                      </>
                    ) : <span className="skeleton block h-16 w-full rounded-xl" />}
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-5 border-t border-ink-100 pt-4">
            <p className="text-[13px] text-ink-600">Prefer to talk? Send your list or a question:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {c.whatsapp && <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-sm bg-white text-ink-900 ring-1 ring-ink-200 hover:ring-ink-300"><MessageCircle size={15} aria-hidden /> WhatsApp</a>}
              {c.email && <a href={c.email} className="btn btn-sm bg-white text-ink-900 ring-1 ring-ink-200 hover:ring-ink-300"><Mail size={15} aria-hidden /> Email</a>}
            </div>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-[12px] text-ink-500"><BadgeCheck size={14} className="text-brand-600" aria-hidden /> {f.total ? `${fmt(f.total)} listings · ` : ""}manufacturer pack photos · no payment on this site</p>
        </aside>
      </div>
      <div className="page"><Small tone="light" /></div>
    </section>
  );
}

// GEN6: generated test image (Concept 6, "One List, Still Life", OpenAI
// gpt-image-2.6-sunburst, 31 Dec 2026). Preview only, not approved.
function HeroGenerated() {
  return (
    <section aria-labelledby="h-title" className="relative isolate overflow-hidden bg-[#EFE7DC] text-ink-900">
      <picture>
        <source media="(min-width: 1024px)" srcSet="/img/generated-preview/gen6-960.webp 960w, /img/generated-preview/gen6-1536.webp 1536w" sizes="100vw" />
        <img src="/img/generated-preview/gen6-m-800.webp" width={800} height={891} alt="" fetchPriority="high"
          className="block aspect-[2/1] w-full object-cover object-[50%_50%] sm:aspect-[16/7] lg:absolute lg:inset-0 lg:aspect-auto lg:h-full lg:object-[100%_50%]" />
      </picture>
      <div aria-hidden className="absolute inset-0 hidden bg-gradient-to-r from-[#EFE7DC] via-[#EFE7DC]/70 to-transparent lg:block" />
      <div className="page relative pb-12 pt-6 lg:flex lg:min-h-[40rem] lg:items-center lg:py-16">
        <div className="max-w-2xl motion-safe:animate-[otd-hero-in_0.7s_ease-out_both]">
          <Eyebrow tone="light" />
          <h1 id="h-title" className="mt-4 text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-brand-900 min-[400px]:text-[2.75rem] sm:text-[3.75rem] xl:text-[4.25rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-brand-600">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-ink-800 sm:text-lg">{INTRO}</p>
          <Search tone="light" />
          <Actions tone="light" />
          <Small tone="light" />
        </div>
      </div>
    </section>
  );
}

// Stage 1 generated candidates (OpenAI gpt-image-2.6-sunburst, 31 Dec 2026).
// Blue-direction preview only: ?home=d&hero=s1a|s1b|s1c|s1d. Not approved.
function makeStage1Hero(key: string, bg: string, tone: Tone, pos: string) {
  return function HeroStage1() {
    const dark = tone === "dark";
    return (
      <section aria-labelledby="h-title" className={`relative isolate overflow-hidden ${dark ? "text-white" : "text-ink-900"}`} style={{ backgroundColor: bg }}>
        <picture>
          <source media="(min-width: 1024px)" srcSet={`/img/generated-preview/${key}-960.webp 960w, /img/generated-preview/${key}-1536.webp 1536w`} sizes="100vw" />
          <img src={`/img/generated-preview/${key}-m-800.webp`} width={800} height={800} alt="" fetchPriority="high"
            className={`block aspect-[2/1] w-full object-cover object-[50%_35%] sm:aspect-[16/7] lg:absolute lg:inset-0 lg:aspect-auto lg:h-full ${pos}`} />
        </picture>
        <div aria-hidden className="absolute inset-0 hidden lg:block" style={{ background: `linear-gradient(90deg, ${bg} 0%, ${bg}d9 30%, ${bg}00 58%)` }} />
        <div className="page relative pb-12 pt-6 lg:flex lg:min-h-[40rem] lg:items-center lg:py-16">
          <div className="max-w-2xl motion-safe:animate-[otd-hero-in_0.7s_ease-out_both]">
            <Eyebrow tone={tone} />
            <h1 id="h-title" className={`mt-4 text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] min-[400px]:text-[2.75rem] sm:text-[3.75rem] xl:text-[4.25rem] ${dark ? "text-white" : "text-brand-900"}`}>
              <span className="block">{HEADLINE_1}</span>
              <span className={`block ${dark ? "text-[#9CC3F0]" : "text-brand-600"}`}>{HEADLINE_2}</span>
            </h1>
            <p className={`mt-5 max-w-xl text-[1.0625rem] leading-relaxed sm:text-lg ${dark ? "text-white/85" : "text-ink-800"}`}>{INTRO}</p>
            <Search tone={tone} />
            <Actions tone={tone} primary={dark ? "white" : "blue"} />
            <Small tone={tone} />
          </div>
        </div>
      </section>
    );
  };
}

export const PHARMACY_HEROES: Record<string, () => JSX.Element> = {
  a1: HeroHuman,
  a2: HeroHumanCatalogue,
  a3: HeroCinematic,
  a4: HeroEditorial,
  a5: HeroLightTable,
  a6: HeroRing,
  desk: HeroDesk,
  gen6: HeroGenerated,
  s1a: makeStage1Hero("s1a", "#DAD1CD", "light", "lg:object-[100%_30%]"),
  s1b: makeStage1Hero("s1b", "#D5CECB", "light", "lg:object-[100%_30%]"),
  s1c: makeStage1Hero("s1c", "#D4C8BF", "light", "lg:object-[100%_30%]"),
  s1d: makeStage1Hero("s1d", "#06162E", "dark", "lg:object-[100%_40%]"),
};
