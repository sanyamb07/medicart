import { useEffect, useRef, useState } from "react";
import { X, ZoomIn } from "lucide-react";
import type { ProductPhoto } from "../../types";
import { ProductImage } from "./bits";

const LABEL: Record<ProductPhoto["type"], string> = {
  FRONT: "front of pack",
  BACK: "back of pack",
  SIDE: "side of pack",
  CONTENTS: "what is inside",
  OTHER: "another view",
};

// Photos of one pack: swipe on a phone, thumbnails to jump, tap to enlarge.
// Shows exactly the approved photos there are, one included; never fillers.
export default function ProductGallery({ photos, alt, children }: { photos: ProductPhoto[]; alt: string; children?: React.ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);
  const altOf = (p: ProductPhoto) => `${alt} - ${LABEL[p.type]}`;

  const show = (i: number) => {
    const el = track.current;
    el?.scrollTo({ left: i * el.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setActive(i);
  };

  return (
    <div>
      <div className="relative aspect-[5/4] overflow-hidden rounded-3xl border border-ink-200/70 bg-white shadow-card lg:aspect-square">
        <div
          ref={track}
          className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            const el = e.currentTarget;
            const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
            if (i !== active) setActive(i);
          }}
        >
          {photos.map((p, i) => (
            <button
              key={p.url}
              type="button"
              onClick={() => setZoom(true)}
              tabIndex={i === active ? 0 : -1}
              aria-label={`Enlarge photo: ${LABEL[p.type]}`}
              className="h-full w-full shrink-0 cursor-zoom-in snap-center"
            >
              <ProductImage src={p.url} alt={altOf(p)} pad="p-4 sm:p-6" priority={i === 0} sizes="(min-width: 1024px) 560px, calc(100vw - 64px)" />
            </button>
          ))}
        </div>
        {children}
        <span className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-ink-600 shadow-sm">
          <ZoomIn size={14} aria-hidden />
          {photos.length > 1 ? (
            <span data-testid="photo-count">
              {active + 1} / {photos.length}
            </span>
          ) : (
            "Tap to enlarge"
          )}
        </span>
      </div>
      {photos.length > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto pb-1" role="group" aria-label="Product photos">
          {photos.map((p, i) => (
            <button
              key={p.url}
              type="button"
              aria-current={i === active}
              aria-label={`Show photo: ${LABEL[p.type]}`}
              onClick={() => show(i)}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-white sm:h-20 sm:w-20 ${i === active ? "border-brand-600" : "border-ink-200 hover:border-ink-300"}`}
            >
              <ProductImage src={p.url} alt="" pad="p-1.5" sizes="80px" />
            </button>
          ))}
        </div>
      )}
      {zoom && photos[active] && <Enlarged photo={photos[active]} alt={altOf(photos[active])} onClose={() => setZoom(false)} />}
    </div>
  );
}

// The stored photo at its own size: tap to switch between fitting the screen
// and full detail, where the pack text can be read by scrolling around.
function Enlarged({ photo, alt, onClose }: { photo: ProductPhoto; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={alt} className="m-0 h-dvh max-h-none w-screen max-w-none bg-white p-0">
      <button type="button" onClick={() => ref.current?.close()} className="icon-btn fixed right-3 top-3 z-10 bg-white shadow-card" aria-label="Close">
        <X size={20} aria-hidden />
      </button>
      <div className="h-full w-full overflow-auto">
        <button
          type="button"
          onClick={() => setFull((v) => !v)}
          aria-label={full ? "Fit photo to screen" : "Show photo at full size"}
          className={full ? "block cursor-zoom-out" : "flex h-full w-full cursor-zoom-in items-center justify-center"}
        >
          <img src={photo.url} alt={alt} width={photo.width ?? undefined} height={photo.height ?? undefined} className={full ? "h-auto w-auto max-w-none" : "h-full w-full object-contain p-4"} />
        </button>
      </div>
    </dialog>
  );
}
