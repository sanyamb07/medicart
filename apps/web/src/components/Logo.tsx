import { Link } from "react-router-dom";
import { BRAND_NAME, BRAND_PARTS } from "../lib/brand";

export function LogoMark({ size = 36 }: { size?: number }) {
  if (BRAND_NAME === "OneTrueDose") {
    // The dose mark: one champagne dose held in an open ring. No cross, no
    // pill clip-art; it reads at favicon size and is the same drawing as
    // public/favicon-otd.svg.
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden>
        <rect width="36" height="36" rx="10" fill="rgb(var(--c-brand-700))" />
        <path d="M26.93 14.75A9.5 9.5 0 1 1 19.65 8.64" fill="none" stroke="#faf8f3" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="18" cy="18" r="3.4" fill="rgb(var(--c-accent-300))" />
      </svg>
    );
  }
  // A rounded cross inside a soft square: reads as "health" at favicon size
  // without borrowing the red-cross emblem (which is legally protected).
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden>
      <rect width="36" height="36" rx="10" fill="#176b55" />
      <path
        d="M15 9.5h6a1 1 0 0 1 1 1V14h3.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H22v3.5a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V22h-3.5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1H14v-3.5a1 1 0 0 1 1-1Z"
        fill="#fff"
      />
      <circle cx="18" cy="18" r="2.25" fill="#57a287" />
    </svg>
  );
}

export default function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg" aria-label={`${BRAND_NAME} home`}>
      <LogoMark />
      <span className={`font-display text-xl font-bold tracking-[-0.02em] ${tone === "light" ? "text-white" : "text-ink-900"}`}>
        {BRAND_PARTS[0]}
        <span className={tone === "light" ? "text-brand-300" : "text-brand-700"}>{BRAND_PARTS[1]}</span>
      </span>
    </Link>
  );
}
