// The counter home without stand-in photos. Option A (ListOnLacquer) is the
// owner-approved treatment; HeroDetail (option B) stays as a preview prototype.
// Interface first: the real listing, the real list and the hero's own
// materials (emerald lacquer, walnut, stone) drawn in CSS. Nothing here is a
// photo of a medicine, and no new image was generated.
import { Link } from "react-router-dom";
import { Search, ShieldCheck, ClipboardList } from "lucide-react";
import { ProductImage } from "../../components/product/bits";
import QuoteButton from "../../components/QuoteButton";
import { productImage } from "../../lib/illustration";
import { titleCase } from "../../lib/categories";
import type { Product } from "../../types";

// The hero's materials, tuned for screens (the photo's lacquer reads darker).
export const LACQUER = "#163B2D";
export const LACQUER_LIT = "#1F4D3B";
export const WALNUT = "#7A4423";
export const WALNUT_DARK = "#5A3018";
export const STONE = "#ECE3D6";
export const STONE_EDGE = "#D8C9B4";

/** A walnut-and-stone counter edge, the hero's base, as a strip of CSS. */
export function CounterEdge({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={className}>
      <div className="h-3" style={{ background: `linear-gradient(${STONE}, ${STONE_EDGE})` }} />
      <div className="h-6 sm:h-8" style={{ background: `repeating-linear-gradient(90deg, ${WALNUT} 0 22%, ${WALNUT_DARK} 22% 22.4%), ${WALNUT}` }} />
    </div>
  );
}

/** Check it: one real listing, each line explained, and what it can't tell you. */
export function AnnotatedListing({ p }: { p: Product | null }) {
  if (!p) return <span className="skeleton block h-[28rem] rounded-[1.5rem]" />;
  const maker = p.manufacturer ?? p.maker?.name ?? null;
  const marketed = !maker ? p.manufacturerInfo?.replace(/^marketed by\s*/i, "").replace(/\.$/, "") ?? null : null;
  const rows: { k: string; v: string | null | undefined; note: string }[] = [
    { k: "Composition", v: p.genericName ? titleCase(p.genericName) : null, note: "The active ingredient. Search by it to see other brands." },
    { k: "Strength", v: p.strength, note: "As printed on the pack." },
    { k: "Pack", v: p.packSize, note: "What one pack holds, as listed." },
    { k: maker ? "Manufacturer" : "Marketed by", v: maker ?? marketed, note: "The company named on the pack. A listing is not a partnership with it." },
    { k: "Prescription", v: p.requiresPrescription ? "Prescription medicine (Rx)" : "Not marked as prescription-only", note: "How the listing is marked in India." },
  ];
  const shown = rows.filter((r) => r.v);
  return (
    <figure className="rounded-[1.5rem] p-3 sm:p-5" style={{ background: STONE }} aria-label="How to read a listing">
      <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.06] sm:p-5">
        <div className="flex items-start gap-4">
          <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden className="block h-20 w-24 shrink-0 rounded-xl bg-[#F7F5F1] sm:h-24 sm:w-28"><ProductImage src={productImage(p)} alt="" pad="p-1.5" sizes="112px" /></Link>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-500">A real listing</p>
            <Link to={`/products/${p.slug}`} className="mt-0.5 block text-lg font-semibold leading-snug text-ink-900 hover:text-brand-700">{titleCase(p.name)}</Link>
            <p className="text-[13px] text-ink-600">The brand name on the pack.</p>
          </div>
        </div>
        <ol className="mt-4 divide-y divide-ink-100 border-t border-ink-100">
          {shown.map((r, i) => (
            <li key={r.k} className="grid grid-cols-[1.75rem_1fr] gap-x-3 py-2.5 sm:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1.1fr)] sm:items-baseline">
              <span className="flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold text-white" style={{ background: LACQUER }}>{i + 1}</span>
              <span className="min-w-0"><span className="block text-[12px] text-ink-500">{r.k}</span><span className="block font-semibold tabular-nums text-ink-900">{r.v}</span></span>
              <span className="col-start-2 text-[13px] leading-snug text-ink-600 sm:col-start-auto sm:border-l sm:border-dashed sm:border-ink-300 sm:pl-3">{r.note}</span>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <QuoteButton product={p} className="btn-sm" />
          <Link to={`/products/${p.slug}`} className="btn btn-sm bg-white text-ink-900 ring-1 ring-ink-200 hover:ring-ink-300">Open the full listing</Link>
        </div>
      </div>
      <figcaption className="mt-3 rounded-2xl p-4 text-white sm:p-5" style={{ background: LACQUER }}>
        <p className="text-[13px] font-semibold uppercase tracking-[0.1em] text-white/70">What a listing doesn't tell you</p>
        <ul className="mt-2 space-y-1.5 text-[14px] leading-snug">
          <li>Whether the medicine is approved where you are.</li>
          <li>Price, stock or delivery: those come in the supplier's quotation.</li>
          <li>Whether a supplier holds the licences you need. <Link to="/guides/documents-to-request-indian-pharmaceutical-supplier" className="tap-inline font-semibold underline underline-offset-2">Documents to ask for</Link></li>
        </ul>
      </figcaption>
    </figure>
  );
}

/** List it, option A: the live list itself, as paper on the emerald panel. */
export function ListOnLacquer({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[1.5rem]" style={{ background: `linear-gradient(160deg, ${LACQUER_LIT}, ${LACQUER})` }}>
      <div className="p-4 pb-6 sm:p-8 sm:pb-10">{children}</div>
      <CounterEdge />
    </div>
  );
}

/** List it, option B: a detail of the approved hero (hands, clipboard, counter). No new image. */
export function HeroDetail() {
  return (
    <figure className="relative overflow-hidden rounded-[1.5rem] bg-[#E9E1D6] aspect-[4/3] lg:order-1 lg:aspect-[4/5]">
      <img src="/img/generated-preview/f2/emerald-detail-1000.webp" srcSet="/img/generated-preview/f2/emerald-detail-640.webp 640w, /img/generated-preview/f2/emerald-detail-1000.webp 1000w" sizes="(min-width: 1024px) 560px, 100vw" alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: "45% 40%" }} />
    </figure>
  );
}

/** Closing: the emerald panel on a walnut-and-stone base, the hero's three steps in type. */
export function ClosingPanel() {
  const steps = [
    { icon: Search, t: "Find it", b: "By brand, ingredient or maker." },
    { icon: ShieldCheck, t: "Check it", b: "What the pack says, line by line." },
    { icon: ClipboardList, t: "List it", b: "One list, one enquiry." },
  ];
  return (
    <div aria-hidden className="flex flex-col max-sm:hidden" style={{ background: `linear-gradient(160deg, ${LACQUER_LIT}, ${LACQUER})` }}>
      <ol className="flex flex-1 flex-col justify-center gap-5 p-8 text-white lg:p-10">
        {steps.map(({ icon: Icon, t, b }, i) => (
          <li key={t} className="flex items-center gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20"><Icon size={19} /></span>
            <span><span className="block text-[13px] font-semibold text-white/60">{i + 1}</span><span className="block text-lg font-semibold">{t}</span><span className="block text-[14px] text-white/75">{b}</span></span>
          </li>
        ))}
      </ol>
      <CounterEdge />
    </div>
  );
}

