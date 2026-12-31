import { useEffect, useState, type JSX, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, Building2, ClipboardList, FileText, Mail, MessageCircle, Pause, Pill, Play, Search as SearchIcon, Send } from "lucide-react";
import { RX_TAG } from "../../lib/features";
import { quoteList } from "../../lib/quote";
import { counterStageCss, type StageImage, type StageStep } from "../../lib/counterStage";
import { X } from "lucide-react";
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

function Search({ tone, wide = true, popular = "lg:flex" }: { tone: Tone; wide?: boolean; popular?: string }) {
  const quick = useQuickSearches();
  return (
    <>
      <div id="hero-search" className={`mt-8 hidden lg:block ${wide ? "max-w-2xl" : "max-w-xl"}`}><SearchBox variant="hero" /></div>
      <p className={`mt-3 hidden flex-wrap items-center gap-x-3 gap-y-1 text-sm ${popular} ${tone === "dark" ? "text-white/70" : "text-ink-500"}`}>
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

// RX: medicine-first hero (positioning clarification, 31 Dec 2026). The
// medicines and the discover → list → enquire journey are the picture: a real
// catalogue product you can switch between, add to the list and send.
// Only real catalogue fields are shown (dosage form left out: not reliable).
function StepBadge({ n }: { n: number }) {
  return <span aria-hidden className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[12px] font-bold text-white">{n}</span>;
}

function HeroMedicine() {
  const packs = usePhotoPacks().slice(0, 5);
  const lines = useQuoteList();
  const c = useContact();
  const f = useCatalogueFacts();
  const [pick, setPick] = useState(0);
  const p = packs[pick] ?? null;
  const facts = p ? [
    ["Strength", p.strength],
    ["Pack", p.packSize],
    p.manufacturer ?? p.maker?.name
      ? ["Manufacturer", p.manufacturer ?? p.maker?.name ?? null]
      : ["Marketed by", p.manufacturerInfo?.replace(/^marketed by\s*/i, "").replace(/\.$/, "") ?? null],
  ].filter(([, v]) => v) as [string, string][] : [];
  const journey = [
    { icon: SearchIcon, t: "Find a medicine", b: "By brand, salt or manufacturer" },
    { icon: FileText, t: "Check the details", b: "Composition, strength, maker, pack photo" },
    { icon: ClipboardList, t: "Add it to your list", b: "With the quantity you need" },
    { icon: Send, t: "Send one enquiry", b: c.whatsapp ? "Form, WhatsApp or email" : "Form or email" },
  ];
  return (
    <section aria-labelledby="h-title" className="bg-gradient-to-b from-brand-50/80 via-white to-white text-ink-900">
      <div className="page grid items-center gap-8 pb-8 pt-8 sm:pt-12 lg:grid-cols-[1fr_1.05fr] lg:gap-12 lg:pb-10 lg:pt-14">
        <div className="motion-safe:animate-[otd-hero-in_0.7s_ease-out_both]">
          <Eyebrow tone="light" />
          <h1 id="h-title" className="mt-4 text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-brand-950 min-[400px]:text-[2.75rem] sm:text-[3.5rem] xl:text-[4rem]">
            <span className="block">{HEADLINE_1}</span>
            <span className="block text-brand-600">{HEADLINE_2}</span>
          </h1>
          <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-ink-700 sm:text-lg">{INTRO}</p>
          <Search tone="light" />
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link to="/business-enquiry" className="group flex items-center gap-3 rounded-2xl bg-brand-600 p-4 text-white shadow-sm hover:bg-brand-700">
              <Building2 size={22} aria-hidden className="shrink-0" />
              <span className="min-w-0 flex-1"><span className="block text-[13px] text-white/80">Pharmacy or business</span><span className="block text-[15px] font-semibold leading-snug">Start a business enquiry</span></span>
              <ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link to="/products" className="group flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-ink-200 hover:ring-brand-300">
              <Pill size={22} aria-hidden className="shrink-0 text-brand-600" />
              <span className="min-w-0 flex-1"><span className="block text-[13px] text-ink-500">Looking for a medicine</span><span className="block font-semibold">Browse the catalogue</span></span>
              <ArrowRight size={18} aria-hidden className="text-ink-500 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>

        <div aria-label="From the catalogue" role="region" className="rounded-[1.75rem] bg-white p-4 shadow-[0_30px_70px_-40px_rgba(7,30,60,0.5)] ring-1 ring-black/5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[13px] font-semibold text-ink-700"><StepBadge n={1} /> From the catalogue</p>
            <span className="flex items-center gap-1 text-[12px] text-ink-500"><BadgeCheck size={14} aria-hidden className="text-brand-600" /> Manufacturer pack photo</span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-[1.1fr_1fr] sm:items-center">
            <Link to={p ? `/products/${p.slug}` : "/products"} className="block aspect-[4/3] rounded-2xl bg-ink-50/70 p-3" aria-label={p ? `${titleCase(p.name)} product page` : "Catalogue"}>
              {p ? <ProductImage key={p.slug} src={productImage(p)} alt="" pad="p-1" sizes="(min-width:1024px) 320px, 90vw" eager /> : <span className="skeleton block h-full w-full rounded-xl" />}
            </Link>
            <div className="min-w-0" aria-live="polite">
              {p ? (
                <>
                  {p.requiresPrescription && <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">{RX_TAG}</span>}
                  <Link to={`/products/${p.slug}`} className="mt-1.5 block text-xl font-bold leading-tight hover:text-brand-700">{titleCase(p.name)}</Link>
                  {p.genericName && <p className="mt-1 text-sm text-ink-600">Contains <span className="font-medium text-ink-800">{titleCase(p.genericName)}</span></p>}
                  <dl className="mt-3 space-y-1 text-[13px]">
                    {facts.map(([k, v]) => (<div key={k} className="flex gap-2"><dt className="w-24 shrink-0 text-ink-500">{k}</dt><dd className="min-w-0 truncate text-ink-800">{v}</dd></div>))}
                  </dl>
                  <div className="mt-4 flex items-center gap-2"><StepBadge n={2} /><QuoteButton product={p} className="btn-sm flex-1" /></div>
                </>
              ) : <span className="skeleton block h-40 w-full rounded-xl" />}
            </div>
          </div>
          <div className="mt-4 hidden grid-cols-5 gap-2 sm:grid" role="group" aria-label="Show another medicine">
            {(packs.length ? packs : Array.from({ length: 5 }).map(() => null)).map((q, i) => q ? (
              <button key={q.slug} type="button" onClick={() => setPick(i)} aria-pressed={i === pick} aria-label={titleCase(q.name)}
                className={`aspect-square rounded-xl bg-ink-50/70 p-1.5 ring-2 transition ${i === pick ? "ring-brand-600" : "ring-transparent hover:ring-ink-200"}`}>
                <ProductImage src={productImage(q)} alt="" pad="p-0.5" sizes="80px" />
              </button>
            ) : <span key={i} className="skeleton block aspect-square rounded-xl" />)}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-brand-50 p-3">
            <StepBadge n={3} />
            <p className="min-w-0 flex-1 text-sm"><span className="font-semibold">Your list</span> <span className="text-ink-600">· {lines.length} {lines.length === 1 ? "medicine" : "medicines"}</span></p>
            <Link to="/quote" className="btn btn-sm bg-white text-ink-900 ring-1 ring-ink-200 hover:ring-ink-300">Review and send <ArrowRight size={15} aria-hidden /></Link>
          </div>
        </div>
      </div>

      <div className="page pb-10">
        <ol aria-label="How OneTrueDose works" className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-2xl border border-ink-100 bg-white p-4 sm:p-5 lg:grid-cols-4">
          {journey.map(({ icon: Icon, t, b }, i) => (
            <li key={t} className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon size={19} aria-hidden /></span>
              <span className="min-w-0"><span className="block text-[12px] font-semibold text-brand-700">Step {i + 1}</span><span className="block font-semibold leading-snug">{t}</span><span className="hidden text-[13px] text-ink-600 sm:block">{b}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[12px] text-ink-500">{f.total ? `${fmt(f.total)} listings · ` : ""}{SMALL}</p>
      </div>
    </section>
  );
}

// COUNTER: "The Dispensary Counter" (approved direction, 31 Dec 2026). A photo
// composed with a level counter edge; real catalogue cards stand on that edge
// and the live quote list sits on the counter front. The photo is a flat
// stand-in until Round 1 images are approved. Geometry: lib/counterStage.ts.
type CounterImage = StageImage & { srcSet?: string };
const STANDIN_DESKTOP: CounterImage = { src: "/img/counter-standin/desktop.svg", ratio: 16 / 9, lineAt: 0.7, seat: 0.025 };
const STANDIN_PHONE: CounterImage = { src: "/img/counter-standin/phone.svg", ratio: 0.8, lineAt: 0.78, seat: 0.022 };
// Round 1 images (OpenAI gpt-image-2.6-sunburst, 1536x864 / 1024x1280 medium,
// 31 Dec 2026). Counter edges measured from the pixels: 0.700, 0.718, 0.788.
const R1_DRAWER: CounterImage = { src: "/img/generated-preview/s2a-drawer-1536.webp", srcSet: "/img/generated-preview/s2a-drawer-960.webp 960w, /img/generated-preview/s2a-drawer-1536.webp 1536w", ratio: 16 / 9, lineAt: 0.7, seat: 0.008 };
const R1_LIST: CounterImage = { src: "/img/generated-preview/s2b-list-1536.webp", srcSet: "/img/generated-preview/s2b-list-960.webp 960w, /img/generated-preview/s2b-list-1536.webp 1536w", ratio: 16 / 9, lineAt: 0.718, seat: 0.009 };
// Final (high, 2560x1440 / 1024x1280, generated with Round 1 references).
// Measured edges: desktop 0.694 (counter top 0.649–0.677), phone 0.824.
const FINAL_DESKTOP: CounterImage = { src: "/img/generated-preview/final-desktop-1536.webp", srcSet: "/img/generated-preview/final-desktop-960.webp 960w, /img/generated-preview/final-desktop-1536.webp 1536w, /img/generated-preview/final-desktop-2560.webp 2560w", ratio: 16 / 9, lineAt: 0.694, seat: 0.03 };
const FINAL_PHONE: CounterImage = { src: "/img/generated-preview/final-phone-800.webp", srcSet: "/img/generated-preview/final-phone-800.webp 800w, /img/generated-preview/final-phone-1024.webp 1024w", ratio: 0.8, lineAt: 0.824, seat: 0.024 };
export const EMERALD_DESKTOP: CounterImage = { src: "/img/generated-preview/f2/emerald-desktop-1536.webp", srcSet: "/img/generated-preview/f2/emerald-desktop-960.webp 960w, /img/generated-preview/f2/emerald-desktop-1536.webp 1536w, /img/generated-preview/f2/emerald-desktop-2560.webp 2560w", ratio: 16 / 9, lineAt: 0.755, seat: 0.02 };
export const EMERALD_PHONE: CounterImage = { src: "/img/generated-preview/f2/emerald-phone-800.webp", srcSet: "/img/generated-preview/f2/emerald-phone-640.webp 640w, /img/generated-preview/f2/emerald-phone-800.webp 800w, /img/generated-preview/f2/emerald-phone-1024.webp 1024w", ratio: 0.8, lineAt: 0.73, seat: 0.02 };
const EMERALD_OPTS = {
  fullBleed: true, mobileSearch: true, compactBelow: true,
  steps: [
    { minWidth: 0, image: EMERALD_PHONE, stageRatio: 0.98, anchorY: 0.7 },
    { minWidth: 640, image: EMERALD_DESKTOP, stageRatio: 1.6, anchorY: 1 },
    { minWidth: 1280, image: EMERALD_DESKTOP, stageRatio: 1.5, anchorY: 1 },
    { minWidth: 1366, image: EMERALD_DESKTOP, stageRatio: 1.68, anchorY: 0.5 },
    { minWidth: 1700, image: EMERALD_DESKTOP, stageRatio: 2.2, anchorY: 0.5 },
    { minWidth: 2200, image: EMERALD_DESKTOP, stageRatio: 2.5, anchorY: 0.5 },
  ],
};
const R1_PHONE: CounterImage = { src: "/img/generated-preview/s2-phone-800.webp", ratio: 0.8, lineAt: 0.788, seat: 0.005 };

function counterSteps(desktop: CounterImage, phone: CounterImage, phoneAnchor = 0.3): StageStep[] {
  return [
    { minWidth: 0, image: phone, stageRatio: 0.92, anchorY: phoneAnchor },
    { minWidth: 640, image: desktop, stageRatio: 1.6, anchorY: 1 },
    { minWidth: 1280, image: desktop, stageRatio: 1.75, anchorY: 1 },
    { minWidth: 1366, image: desktop, stageRatio: 2, anchorY: 0.2 },
    { minWidth: 1700, image: desktop, stageRatio: 2.4, anchorY: 0.35 },
  ];
}
const WALL = "#F1EBE2";
const OAK = "#B8986B";
const STAND = "bottom-[calc(100%-var(--line)+var(--seat))]";

/** Contact shadow under an object standing on the counter (light from the right). */
function Contact() {
  return <span aria-hidden className="pointer-events-none absolute -bottom-1 left-[6%] h-2.5 w-[92%] rounded-[50%] bg-[rgba(70,45,20,0.32)] blur-[5px]" />;
}

/** Portrait pack card (phone and tablet): a real catalogue pack standing on the counter. */
function CounterCard({ p, className = "" }: { p: Product | null; className?: string }) {
  return (
    <div className={`absolute ${STAND} ${className}`}>
      <div className="relative rounded-xl bg-white p-2.5 ring-1 ring-black/[0.06] shadow-[0_1px_0_rgba(0,0,0,0.04),-6px_10px_18px_-12px_rgba(60,40,20,0.45)]">
        {p ? (
          <>
            <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="block aspect-[4/3] rounded-lg bg-[#F7F5F1]">
              <ProductImage src={productImage(p)} alt="" pad="p-1.5" sizes="200px" eager />
            </Link>
            <Link to={`/products/${p.slug}`} className="relative -mb-2.5 mt-0.5 block truncate pb-2.5 pt-1.5 text-[13px] font-semibold leading-tight text-ink-900 hover:text-brand-700">{titleCase(p.name)}</Link>
            <p className="truncate text-[11.5px] text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</p>
            <QuoteButton product={p} className="btn-sm mt-2 w-full" />
          </>
        ) : <span className="skeleton block aspect-[3/4] w-full rounded-lg" />}
      </div>
      <Contact />
    </div>
  );
}

/** Landscape pack card (desktop): low enough to stand under the search without hiding the photo's action. */
function CounterTile({ p }: { p: Product | null }) {
  return (
    <div className="relative w-[15.5rem]">
      <div className="flex items-center gap-3 rounded-xl bg-white p-2.5 ring-1 ring-black/[0.06] shadow-[0_1px_0_rgba(0,0,0,0.04),-6px_10px_18px_-12px_rgba(60,40,20,0.45)]">
        {p ? (
          <>
            <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="block h-[4.5rem] w-24 shrink-0 rounded-lg bg-[#F7F5F1]"><ProductImage src={productImage(p)} alt="" pad="p-1" sizes="96px" eager /></Link>
            <span className="min-w-0 flex-1">
              <Link to={`/products/${p.slug}`} className="relative -my-1.5 block truncate py-1.5 text-[13px] font-semibold leading-tight text-ink-900 hover:text-brand-700">{titleCase(p.name)}</Link>
              <span className="block truncate text-[11.5px] text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</span>
              <QuoteButton product={p} className="btn-sm mt-1.5 w-full" />
            </span>
          </>
        ) : <span className="skeleton block h-[4.5rem] w-full rounded-lg" />}
      </div>
      <Contact />
    </div>
  );
}

function ListCard({ compact = false }: { compact?: boolean }) {
  const lines = useQuoteList();
  const n = lines.length;
  if (compact) {
    return (
      <Link to="/quote" aria-label={`Your list, ${n} ${n === 1 ? "medicine" : "medicines"}`} className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-white/95 px-3 text-[13px] font-semibold text-ink-900 shadow-sm ring-1 ring-black/5">
        <ClipboardList size={16} aria-hidden className="text-brand-600" />
        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[12px] text-white">{n}</span>
      </Link>
    );
  }
  return (
    <section aria-label="Your quote list" className="w-[19rem] rounded-xl bg-white/95 p-3.5 shadow-[0_10px_30px_-18px_rgba(40,25,10,0.6)] ring-1 ring-black/5 backdrop-blur">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold"><ClipboardList size={15} aria-hidden className="text-brand-600" /> Your list</p>
        <span className="text-[12px] text-ink-500">{n} {n === 1 ? "medicine" : "medicines"}</span>
      </div>
      {n === 0 ? (
        <p className="mt-2 text-[12.5px] leading-snug text-ink-600">Add a medicine from the counter or search. One list, one enquiry.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {lines.slice(-2).reverse().map((l) => (
            <li key={l.slug} className="flex items-center gap-2 text-[12.5px] motion-safe:animate-[otd-hero-in_0.35s_ease-out_both]">
              <Link to={`/products/${l.slug}`} className="-my-2 min-w-0 flex-1 truncate py-2 font-medium hover:text-brand-700">{titleCase(l.name)}</Link>
              <span className="shrink-0 text-ink-500">Qty {fmt(l.qty)}</span>
              <button type="button" onClick={() => quoteList.remove(l.slug)} aria-label={`Remove ${titleCase(l.name)}`} className="rounded p-0.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"><X size={14} aria-hidden /></button>
            </li>
          ))}
          {n > 2 && <li className="text-[12px] text-ink-500">and {n - 2} more</li>}
        </ul>
      )}
      <Link to="/quote" className={`btn btn-sm mt-2.5 w-full ${n ? "bg-brand-600 text-white hover:bg-brand-700" : "bg-ink-50 text-ink-700 ring-1 ring-ink-200 hover:ring-ink-300"}`}>
        {n ? "Review and send" : "Open your list"} <ArrowRight size={15} aria-hidden />
      </Link>
    </section>
  );
}

/** Options for the "Counter to Catalogue" homepage (?home=g):
 *  fullBleed: photo fills up to 2560 px (no hard edges on wide screens);
 *  mobileSearch: phones get the hero's own search under the headline;
 *  compactBelow: drop the swipe row and step strip (the page has its own sections);
 *  steps: stage geometry per breakpoint (room for the Popular row on desktop). */
type CounterOpts = { fullBleed?: boolean; mobileSearch?: boolean; compactBelow?: boolean; steps?: StageStep[] };

// Owner, 31 Dec 2026: the counter home serves businesses and individuals, so
// its eyebrow drops "for licensed businesses".
const COUNTER_EYEBROW = "Medicine sourcing from India";

function makeCounterHero(desktop: CounterImage, phone: CounterImage, standIn = false, phoneAnchor = 0.3, fade = true, opts: CounterOpts = {}) {
  const steps = opts.steps ?? counterSteps(desktop, phone, phoneAnchor);
  const popularFrom = opts.steps ? "xl:flex" : fade ? "min-[1366px]:flex" : "min-[1700px]:flex";
  return function HeroCounter() {
    const quick = useQuickSearches();
    const packs = usePhotoPacks().slice(0, 6);
    const c = useContact();
    const pk = (i: number) => packs[i] ?? null;
    const journey = [
      { icon: SearchIcon, t: "Find a medicine", b: "By brand, salt or manufacturer" },
      { icon: FileText, t: "Check the details", b: "Composition, strength, maker, pack photo" },
      { icon: ClipboardList, t: "Add it to your list", b: "With the quantity you need" },
      { icon: Send, t: "Send one enquiry", b: c.whatsapp ? "Form, WhatsApp or email" : "Form or email" },
    ];
    return (
      <section id="counter-hero" aria-labelledby="h-title" className="text-ink-900">
        <style>{counterStageCss("counter-hero", steps) + (opts.fullBleed ? "@media (min-width:2561px){#counter-hero [data-stage] img{-webkit-mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent);mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)}}" : "")}</style>
        <div className="relative" style={{ background: `linear-gradient(to bottom, ${WALL} 0, ${WALL} var(--line), #A8885A var(--line), ${OAK} calc(var(--line) + 3px), ${OAK} 100%)` }}>
          {/* one heading block: above the scene below 1280 px, on the wall from 1280 px */}
          <div className={`relative z-10 bg-[#F1EBE2] px-4 pb-4 sm:px-6 sm:pb-6 xl:pointer-events-none ${opts.mobileSearch ? "pt-4 sm:pt-6" : "pt-6"} xl:absolute xl:inset-x-0 xl:top-0 xl:bottom-[calc(100%-var(--line))] xl:bg-transparent xl:p-0`}>
            <div className="xl:page xl:h-full xl:pt-[clamp(2rem,4.5vw,4.5rem)]">
              <div className="max-w-xl xl:pointer-events-auto xl:max-w-[33rem] motion-safe:animate-[otd-hero-in_0.7s_ease-out_both]">
                <div className={opts.mobileSearch ? "hidden sm:block" : "hidden min-[375px]:block"}><Eyebrow tone="light">{COUNTER_EYEBROW}</Eyebrow></div>
                <h1 id="h-title" className={`mt-2 ${opts.mobileSearch ? "text-[2.1rem] min-[375px]:text-[2.3rem]" : "text-[2.3rem]"} font-extrabold leading-[1.02] tracking-[-0.035em] text-brand-950 min-[375px]:mt-3 min-[400px]:text-[2.6rem] sm:text-[3.25rem] xl:text-[3.4rem] min-[1700px]:text-[4rem]`}>
                  <span className="block">{HEADLINE_1}</span><span className="block text-brand-600">{HEADLINE_2}</span>
                </h1>
                <p className="mt-4 hidden text-[1.0625rem] leading-relaxed text-ink-700 xl:block xl:text-lg">{INTRO}</p>
                <div className="hidden xl:block"><Search tone="light" popular={popularFrom} /></div>
                {opts.mobileSearch && (
                  <div className="xl:hidden">
                    {/* phones: the compact box (its placeholder fits); tablets: the large one */}
                    <div id="hero-search-m" className="mt-3 max-w-xl rounded-xl bg-white shadow-[0_8px_24px_-16px_rgba(40,25,10,0.5)] sm:mt-4 sm:rounded-none sm:bg-transparent sm:shadow-none"><div className="sm:hidden"><SearchBox /></div><div className="hidden sm:block"><SearchBox variant="hero" /></div></div>
                    <div className="no-scrollbar -mx-4 mt-2 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:mt-2.5 sm:px-0" role="group" aria-label={quick.label.replace(":", "") + " searches"}>
                      <span className="shrink-0 text-[13px] text-ink-500">{quick.label}</span>
                      {quick.items.map((q) => <button key={q} type="button" onClick={() => quick.go(q)} className="shrink-0 rounded-full bg-white px-3 py-1 text-[13px] font-medium leading-6 text-ink-800 ring-1 ring-ink-200 hover:ring-brand-300">{q}</button>)}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div data-stage className={`relative mx-auto overflow-hidden ${opts.fullBleed ? "max-w-[2560px]" : "max-w-[1920px]"}`}>
            <picture>
              <source media="(min-width: 640px)" srcSet={desktop.srcSet ?? desktop.src} sizes={opts.fullBleed ? "(min-width: 2560px) 2560px, 100vw" : "(min-width: 1920px) 1920px, 100vw"} />
              <img src={phone.src} srcSet={phone.srcSet} sizes="100vw" alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
            </picture>
            {/* desktop: the wall extended softly behind the words (the photos' plain wall is narrower than the column) */}
            {fade && <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 hidden w-[62%] xl:block" style={{ background: `linear-gradient(90deg, ${WALL}f2 0%, ${WALL}e6 55%, ${WALL}00 100%)`, maskImage: "linear-gradient(to bottom, #000 0, #000 calc(var(--line) - 9rem), transparent var(--line))", WebkitMaskImage: "linear-gradient(to bottom, #000 0, #000 calc(var(--line) - 9rem), transparent var(--line))" }} />}
            {standIn && <span className="absolute right-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white">Stand-in image · preview</span>}

            {/* phone and tablet: one real pack standing on the counter, clear of the pharmacist's hands */}
            <CounterCard p={pk(0)} className="left-[3%] w-[38%] max-w-[12rem] sm:left-[6%] sm:w-[22%] xl:hidden" />

            {/* desktop: two real packs standing on the counter under the search */}
            <div className={`absolute inset-x-0 hidden xl:block ${STAND}`}>
              <div className="page flex gap-3"><CounterTile p={pk(0)} /><CounterTile p={pk(1)} /></div>
            </div>

            {/* the counter front */}
            <div className="absolute inset-x-0 bottom-0 top-[var(--line)]">
              <div className={`page flex h-full items-center gap-3 max-sm:pr-16 xl:gap-6 ${opts.fullBleed ? "" : "xl:justify-between"}`}>
                <div className="hidden min-[375px]:block xl:hidden"><ListCard compact /></div>
                <div className="flex min-w-0 flex-1 gap-3 xl:flex-none">
                  <Link to="/business-enquiry" className="btn btn-lg min-w-0 flex-1 whitespace-nowrap bg-brand-600 text-white shadow-[0_8px_20px_-12px_rgba(0,0,0,0.6)] hover:bg-brand-700 max-sm:px-3 max-sm:text-[15px] xl:flex-none">Start a business enquiry <ArrowRight size={18} aria-hidden className="max-sm:hidden" /></Link>
                  <Link to="/products" className="btn btn-lg hidden bg-white/95 text-ink-900 ring-1 ring-black/5 hover:bg-white sm:inline-flex">Browse the catalogue</Link>
                </div>
                <div className="hidden xl:block"><ListCard /></div>
              </div>
            </div>
          </div>
        </div>

        {/* phone and tablet: the words that sit on the wall on desktop, then more real packs */}
        <div className="bg-white px-4 pt-5 sm:px-6 xl:hidden">
          <p className="max-w-xl text-[1.0625rem] leading-relaxed text-ink-700">{INTRO}</p>
          <Link to="/products" className="btn btn-lg mt-4 w-full bg-white text-ink-900 ring-1 ring-ink-300 sm:hidden">Browse the catalogue</Link>
          {!opts.compactBelow && <p className="mt-6 text-[13px] font-semibold text-ink-700">More from the catalogue</p>}
        </div>
        {!opts.compactBelow && (<>
        <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto bg-white px-4 pb-2 pt-3 sm:px-6 xl:hidden" aria-label="More medicines">
          {(packs.length ? packs.slice(1) : [null, null, null]).map((p, i) => (
            <li key={p?.slug ?? i} className="w-40 shrink-0 snap-start rounded-xl border border-ink-100 bg-white p-2.5">
              {p ? (
                <>
                  <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="block aspect-[4/3] rounded-lg bg-[#F7F5F1]"><ProductImage src={productImage(p)} alt="" pad="p-1.5" sizes="160px" /></Link>
                  <Link to={`/products/${p.slug}`} className="mt-2 block truncate text-[13px] font-semibold">{titleCase(p.name)}</Link>
                  <p className="truncate text-[11.5px] text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</p>
                  <QuoteButton product={p} className="btn-sm mt-2 w-full" />
                </>
              ) : <span className="skeleton block h-44 rounded-lg" />}
            </li>
          ))}
        </ul>

        <div className="bg-gradient-to-b from-white to-white pt-6 xl:from-[#B8986B]/25 xl:to-40% xl:pt-8">
          <div className="page pb-8">
            <ol aria-label="How OneTrueDose works" className="grid grid-cols-2 gap-4 rounded-2xl border border-ink-100 bg-white p-4 shadow-sm sm:p-5 lg:grid-cols-4">
              {journey.map(({ icon: Icon, t, b }, i) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon size={19} aria-hidden /></span>
                  <span className="min-w-0"><span className="block text-[12px] font-semibold text-brand-700">Step {i + 1}</span><span className="block font-semibold leading-snug">{t}</span><span className="hidden text-[13px] text-ink-600 sm:block">{b}</span></span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-[12px] text-ink-500">{SMALL}</p>
          </div>
        </div>
        </>)}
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
  rx: HeroMedicine,
  counter: makeCounterHero(STANDIN_DESKTOP, STANDIN_PHONE, true),
  "counter-a": makeCounterHero(R1_DRAWER, R1_PHONE),
  "counter-b": makeCounterHero(R1_LIST, R1_PHONE),
  "counter-final": makeCounterHero(FINAL_DESKTOP, FINAL_PHONE, false, 0.8, false),
  // Direction D final hero, "emerald counter" (batch F2, high quality, 31 Dec 2026).
  "counter-g": makeCounterHero(EMERALD_DESKTOP, EMERALD_PHONE, false, 0.8, false, EMERALD_OPTS),
  "g-final": makeCounterHero(EMERALD_DESKTOP, EMERALD_PHONE, false, 0.8, false, EMERALD_OPTS),
  // Fallback: Direction D with the counter-final images.
  "g-counter-final": makeCounterHero(FINAL_DESKTOP, FINAL_PHONE, false, 0.8, false, {
    fullBleed: true, mobileSearch: true, compactBelow: true,
    steps: [
      { minWidth: 0, image: FINAL_PHONE, stageRatio: 0.98, anchorY: 0.8 },
      { minWidth: 400, image: FINAL_PHONE, stageRatio: 0.92, anchorY: 0.8 },
      { minWidth: 640, image: FINAL_DESKTOP, stageRatio: 1.6, anchorY: 1 },
      { minWidth: 1280, image: FINAL_DESKTOP, stageRatio: 1.5, anchorY: 1 },
      { minWidth: 1366, image: FINAL_DESKTOP, stageRatio: 1.68, anchorY: 0.4 },
      { minWidth: 1700, image: FINAL_DESKTOP, stageRatio: 2.2, anchorY: 0.4 },
      { minWidth: 2200, image: FINAL_DESKTOP, stageRatio: 2.5, anchorY: 0.4 },
    ],
  }),
  // Exploration batch E2 (31 Dec 2026), preview only: ?home=g&hero=g-e2a..g-e2d.
  // Phones crop the desktop image until a dedicated phone shot exists.
  ...Object.fromEntries(([["a", 0.68], ["b", 0.72], ["c", 0.84], ["d", 0.74]] as const).map(([k, line]) => {
    const img: CounterImage = { src: `/img/generated-preview/e2/e2${k}-1536.webp`, srcSet: `/img/generated-preview/e2/e2${k}-960.webp 960w, /img/generated-preview/e2/e2${k}-1536.webp 1536w`, ratio: 16 / 9, lineAt: line, seat: 0.02 };
    return [`g-e2${k}`, makeCounterHero(img, img, false, 0.8, false, {
      fullBleed: true, mobileSearch: true, compactBelow: true,
      steps: [
        { minWidth: 0, image: img, stageRatio: 0.98, anchorY: 0.8 },
        { minWidth: 640, image: img, stageRatio: 1.6, anchorY: 1 },
        { minWidth: 1280, image: img, stageRatio: 1.5, anchorY: 1 },
        { minWidth: 1366, image: img, stageRatio: 1.68, anchorY: 0.4 },
        { minWidth: 1700, image: img, stageRatio: 2.2, anchorY: 0.4 },
      ],
    })];
  })),
  // E2-E "emerald counter": A's room and people with a full-width counter, plus its own phone shot.
  "g-e2e": (() => {
    const desk: CounterImage = { src: "/img/generated-preview/e2/e2e-1536.webp", srcSet: "/img/generated-preview/e2/e2e-960.webp 960w, /img/generated-preview/e2/e2e-1536.webp 1536w", ratio: 16 / 9, lineAt: 0.755, seat: 0.02 };
    const phone: CounterImage = { src: "/img/generated-preview/e2/e2e-m-800.webp", srcSet: "/img/generated-preview/e2/e2e-m-800.webp 800w, /img/generated-preview/e2/e2e-m-1024.webp 1024w", ratio: 0.8, lineAt: 0.74, seat: 0.02 };
    return makeCounterHero(desk, phone, false, 0.8, false, {
      fullBleed: true, mobileSearch: true, compactBelow: true,
      steps: [
        { minWidth: 0, image: phone, stageRatio: 0.98, anchorY: 0.75 },
        { minWidth: 640, image: desk, stageRatio: 1.6, anchorY: 1 },
        { minWidth: 1280, image: desk, stageRatio: 1.5, anchorY: 1 },
        { minWidth: 1366, image: desk, stageRatio: 1.68, anchorY: 0.5 },
        { minWidth: 1700, image: desk, stageRatio: 2.2, anchorY: 0.5 },
      ],
    });
  })(),
  s1a: makeStage1Hero("s1a", "#DAD1CD", "light", "lg:object-[100%_30%]"),
  s1b: makeStage1Hero("s1b", "#D5CECB", "light", "lg:object-[100%_30%]"),
  s1c: makeStage1Hero("s1c", "#D4C8BF", "light", "lg:object-[100%_30%]"),
  s1d: makeStage1Hero("s1d", "#06162E", "dark", "lg:object-[100%_40%]"),
};
