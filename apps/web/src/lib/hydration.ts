/**
 * True while React attaches to prerendered HTML. The first render then has to
 * produce exactly what the build produced, before anything browser-specific
 * (screen size, saved lists, image load state) is applied.
 */
export const boot = { hydrating: false };

let release: () => void = () => {};
const attached = new Promise<void>((r) => (release = r));

/** Called once the page is attached (App.tsx <HydrationDone>). */
export function hydrationDone() {
  boot.hydrating = false;
  release();
}

/**
 * Resolves once the page is attached. A read that lands while React is still
 * attaching a lazily loaded page would be drawn into it and no longer match the
 * prerendered HTML (React error #418): the browser cache can answer before the
 * page file arrives. The 8-second cap keeps a stalled page from blocking data.
 */
export function afterHydration(): Promise<void> | null {
  if (!boot.hydrating) return null;
  return Promise.race([attached, new Promise<void>((r) => setTimeout(r, 8000))]);
}

/** Runs once the page has loaded and the browser has nothing better to do. */
export function whenIdle(run: () => void) {
  const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 1500));
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

/**
 * A tab opened before a deploy can ask for a page file that no longer exists.
 * Reloads once to get the new site and returns true; a second failure within
 * 30 seconds is a real error, so it returns false and the caller shows it.
 */
export function reloadForNewDeploy(): boolean {
  const KEY = "otd_chunk_reload";
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 30_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false; // cannot remember the reload, so do not risk a loop
  }
  window.location.reload();
  return true;
}
