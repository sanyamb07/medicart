// Small, shared product UI primitives: price block, wishlist toggle, quantity
// stepper and product image. Kept together because they are always used as a
// set and each is a few lines.
import { useState } from "react";
import { Heart, Minus, Pill, Plus, Trash2 } from "lucide-react";
import { usdDiscountPercent, usdUnit } from "../../lib/usdPrice";
import { useWishlist } from "../../lib/prefs";
import { useToast } from "../Toast";
import { boot } from "../../lib/hydration";

export function Price({
  pricePaise,
  mrpPaise,
  discountPercent,
  size = "md",
}: {
  pricePaise: number;
  mrpPaise: number;
  discountPercent: number;
  size?: "sm" | "md" | "lg";
}) {
  discountPercent = usdDiscountPercent(pricePaise, mrpPaise);
  const main = size === "lg" ? "text-3xl" : size === "sm" ? "text-[15px]" : "text-lg";
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular">
      <span className={`${main} font-bold text-ink-900 leading-none`}>{usdUnit(pricePaise)}</span>
      {discountPercent > 0 && (
        <>
          <span className={`${size === "lg" ? "text-base" : "text-xs"} text-ink-400 line-through`}>
            <span className="sr-only">MRP </span>
            {usdUnit(mrpPaise)}
          </span>
          <span className={`badge badge-save ${size === "lg" ? "text-sm" : ""}`}>{discountPercent}% off</span>
        </>
      )}
    </div>
  );
}

export function WishlistButton({ slug, name, className = "" }: { slug: string; name: string; className?: string }) {
  const wishlist = useWishlist();
  const toast = useToast();
  const [bump, setBump] = useState(false);
  const active = wishlist.has(slug);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const added = wishlist.toggle(slug);
        setBump(true);
        toast(
          added
            ? { tone: "wishlist", title: "Saved to wishlist", action: { label: "View", to: "/wishlist" } }
            : { tone: "success", title: "Removed from wishlist" },
        );
      }}
      onAnimationEnd={() => setBump(false)}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 ring-1 ring-ink-200/80 transition-colors hover:ring-brand-200 ${
        active ? "text-brand-700" : "text-ink-400 hover:text-brand-700"
      } ${className}`}
    >
      <Heart size={17} fill={active ? "currentColor" : "none"} className={bump ? "animate-bump" : ""} />
    </button>
  );
}

export function QtyStepper({
  qty,
  max,
  onChange,
  busy,
  size = "md",
  label,
  removeAtOne = true,
  step = 1,
}: {
  qty: number;
  max: number;
  onChange: (next: number) => void;
  busy?: boolean;
  size?: "sm" | "md";
  label: string;
  removeAtOne?: boolean;
  /** Pills per click for bulk packs (10 for tablets/capsules). */
  step?: number;
}) {
  const h = size === "sm" ? "h-9" : "h-11";
  const w = size === "sm" ? "w-9" : "w-11";
  const showTrash = removeAtOne && qty <= step;
  return (
    <div
      className={`inline-flex ${h} items-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-200 ${busy ? "opacity-70" : ""}`}
      role="group"
      aria-label={`Quantity for ${label}`}
    >
      <button
        type="button"
        onClick={() => onChange(showTrash ? 0 : qty - step)}
        disabled={busy || (!removeAtOne && qty <= step)}
        aria-label={showTrash ? `Remove ${label}` : `Decrease quantity of ${label}`}
        className={`${h} ${w} inline-flex items-center justify-center rounded-l-xl hover:bg-brand-100 disabled:text-brand-300`}
      >
        {showTrash ? <Trash2 size={15} /> : <Minus size={15} />}
      </button>
      <span className="min-w-[2rem] text-center text-sm font-bold tabular" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        onClick={() => onChange(qty + step)}
        disabled={busy || qty + step > max}
        aria-label={`Increase quantity of ${label}`}
        className={`${h} ${w} inline-flex items-center justify-center rounded-r-xl hover:bg-brand-100 disabled:text-brand-300`}
      >
        <Plus size={15} />
      </button>
    </div>
  );
}

// Width of a photo on a product card. On phones two cards share the screen;
// leaving out the margins lets a 3x screen take the sharp 400 px copy instead
// of the 1200 px original, which is up to seven times the download.
const CARD_SIZES = "(min-width: 1280px) 200px, (min-width: 640px) 26vw, calc(50vw - 62px)";

export function ProductImage({
  src,
  alt,
  className = "",
  pad = "p-5",
  eager = false,
  priority = false,
  sizes = CARD_SIZES,
}: {
  src: string | null;
  alt: string;
  className?: string;
  pad?: string;
  /** Above the fold: load at once instead of when scrolled near. */
  eager?: boolean;
  /** The main picture of the page: load before everything else. */
  priority?: boolean;
  /** Shown width of the photo itself, without padding. */
  sizes?: string;
}) {
  // State is keyed to the URL so a gallery switching images re-runs the
  // loading shimmer and clears an earlier failure.
  const [state, setState] = useState<{ src: string | null; status: "loading" | "loaded" | "failed"; direct?: boolean }>({
    src,
    // Prerendered pictures must show before (or without) JavaScript.
    status: import.meta.env.SSR || boot.hydrating ? "loaded" : "loading",
  });
  const status = state.src === src ? state.status : "loading";
  if (!src || status === "failed") {
    // Neutral fallback: never a picture of some other medicine.
    return (
      <div className={`flex h-full w-full items-center justify-center text-ink-300 ${className}`} aria-hidden>
        <Pill size={36} />
      </div>
    );
  }
  // The page's main photo comes from the site's own address when it can; if
  // that fails, once more straight from the API before giving up.
  const viaSite = priority && !(state.src === src && state.direct) ? onSite(src) : null;
  const shown = viaSite ?? src;
  const fail = () => setState(viaSite ? { src, status: "loading", direct: true } : { src, status: "failed", direct: state.direct });
  const small = smallVariant(shown);
  return (
    <div className="relative h-full w-full">
      {status === "loading" && (
        <div className="absolute inset-0 animate-pulse rounded-[inherit] bg-ink-100/70" aria-hidden />
      )}
      <img
        // A new element for the retry: the failed one still reports its error.
        key={viaSite ? "site" : "api"}
        src={shown}
        srcSet={small ? `${small} 400w, ${shown.replace(/\.webp$/, "-800.webp")} 800w, ${shown} 1200w` : undefined}
        sizes={small ? sizes : undefined}
        alt={alt}
        width={240}
        height={240}
        loading={eager || priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        // Already downloaded (cached, or shown by the prerendered page): no fade.
        ref={(el) => {
          if (!el?.complete || !el.currentSrc) return;
          // Prerendered pictures can finish (or fail) before React listens.
          if (el.naturalWidth > 0 && status === "loading") setState({ src, status: "loaded", direct: state.direct });
          else if (el.naturalWidth === 0 && !src.includes(".svg")) fail();
        }}
        onLoad={() => setState({ src, status: "loaded", direct: state.direct })}
        onError={fail}
        // multiply: a pack shot on white takes the tile's tone, so photos
        // from different sources sit in one consistent frame.
        className={`h-full w-full object-contain mix-blend-multiply transition-opacity duration-300 ${status === "loaded" || eager || priority ? "opacity-100" : "opacity-0"} ${pad} ${className}`}
      />
    </div>
  );
}

// Product photos as the site serves them itself (functions/files/products),
// when the build turns that on.
const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
function onSite(src: string): string | null {
  if (import.meta.env.VITE_PHOTO_PROXY !== "true" || !API_ORIGIN || !src.startsWith(`${API_ORIGIN}/files/products/`)) return null;
  return smallVariant(src) ? src.slice(API_ORIGIN.length) : null;
}

// Product photos stored by the catalogue pipeline have a 400 px card-size
// copy next to them ("<name>.webp" + "<name>-400.webp"); the API makes the
// 800 px one ("<name>-800.webp") when it is first asked for.
function smallVariant(src: string): string | null {
  return /\/products\/IMP-\d{4}\/[a-z0-9-]+\.webp$/.test(src) ? src.replace(/\.webp$/, "-400.webp") : null;
}
