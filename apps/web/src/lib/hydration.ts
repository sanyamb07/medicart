/**
 * True while React attaches to prerendered HTML. The first render then has to
 * produce exactly what the build produced, before anything browser-specific
 * (screen size, saved lists, image load state) is applied.
 */
export const boot = { hydrating: false };

/** Runs once the page has loaded and the browser has nothing better to do. */
export function whenIdle(run: () => void) {
  const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 1500));
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}
