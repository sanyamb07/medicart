import type { ReactNode } from "react";
import { Photo, type PhotoName } from "./Photo";
import { IS_OTD } from "../lib/brand";

// The title block of an inner page: one look for every page on OneTrueDose, so
// the catalogue, the business pages and the help pages read as one brand.
// Compact on phones so the page's first action stays near the top.
export default function PageHeader({
  eyebrow,
  title,
  intro,
  photo,
  photoAlt = "",
  children,
  className = "",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  intro?: ReactNode;
  photo?: PhotoName | null;
  photoAlt?: string;
  children?: ReactNode;
  className?: string;
}) {
  if (!IS_OTD) {
    return (
      <header className={className}>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className={`${eyebrow ? "mt-2" : ""} text-2xl font-bold text-ink-900 sm:text-3xl`}>{title}</h1>
        {intro && <div className="mt-2 text-ink-600">{intro}</div>}
        {children}
      </header>
    );
  }
  return (
    <header className={`relative isolate overflow-hidden rounded-3xl bg-sage px-5 py-6 sm:px-8 sm:py-8 ${className}`}>
      <span aria-hidden className="absolute -right-16 -top-20 -z-10 h-56 w-56 rounded-full bg-brand-100/60 sm:h-72 sm:w-72" />
      <div className={photo ? "sm:grid sm:grid-cols-[1fr_9rem] sm:items-center sm:gap-8 lg:grid-cols-[1fr_11rem]" : ""}>
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow max-sm:!hidden">{eyebrow}</p>}
          <h1 className={`${eyebrow ? "sm:mt-2" : ""} font-display text-[1.75rem] font-bold leading-tight tracking-tight text-ink-900 [text-wrap:balance] sm:text-4xl`}>{title}</h1>
          {intro && <div className="mt-3 max-w-2xl leading-relaxed text-ink-600 sm:text-[1.0625rem]">{intro}</div>}
          {children}
        </div>
        {photo && (
          <div className="hidden aspect-square overflow-hidden rounded-2xl shadow-sm ring-4 ring-white/70 sm:block">
            <Photo name={photo} alt={photoAlt} sizes="(min-width: 1024px) 11rem, 9rem" eager />
          </div>
        )}
      </div>
    </header>
  );
}
