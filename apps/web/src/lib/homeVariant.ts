import { HOME_VARIANT } from "./features";

const PREVIEW = import.meta.env.DEV || import.meta.env.VITE_DESIGN_PREVIEW === "1";

/** The design-review switch (?home=…), only in dev and preview builds. Never in production. */
export function previewHome(): string | undefined {
  return PREVIEW && typeof document !== "undefined" ? document.documentElement.dataset.home : undefined;
}

/** The hero override for the counter home (?hero=g-…), preview builds only. */
export function previewCounterHero(): string | undefined {
  const h = PREVIEW && typeof document !== "undefined" ? document.documentElement.dataset.hero : undefined;
  return h?.startsWith("g-") ? h : undefined;
}

/**
 * The counter home's section treatment. "a" is the owner-approved one (31 Dec
 * 2026): the live list on the emerald panel, no stand-in photos. Preview builds
 * keep the earlier prototypes for comparison: ?gv=b (hero close-up) and
 * ?gv=standin (the stand-in photos). Production always gets "a".
 */
export function counterTreatment(): "a" | "b" | undefined {
  const v = PREVIEW && typeof document !== "undefined" ? document.documentElement.dataset.gv : undefined;
  if (v === "b") return "b";
  if (v === "standin" || v === "none") return undefined;
  return "a";
}

/**
 * True when the home page is the counter home (Direction D): set by the build
 * (VITE_HOME_VARIANT=counter), or by ?home=g in a preview build. The same
 * answer on the server (prerender) and in the browser, so hydration matches.
 */
export function isCounterHome(): boolean {
  const p = previewHome();
  return p ? p === "g" : HOME_VARIANT === "counter";
}
