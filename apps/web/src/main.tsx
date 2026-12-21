import { createRoot, hydrateRoot } from "react-dom/client";
import { hydrate, QueryClient, type DehydratedState } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import Root from "./Root";
import { boot, whenIdle } from "./lib/hydration";

// The deploy's commit id. Being in the entry chunk, it gives every deploy a
// new entry file name, so an entry cached wrongly at the edge during one
// rollout (Pages serving index.html before the file exists) can never stick.
document.documentElement.dataset.build = import.meta.env.VITE_BUILD_REV ?? "dev";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
  },
});

// A tab opened before a deploy can ask for a page chunk that no longer exists.
// Reload once to get the new site; a second failure in a row is a real error.
let fetchingAhead = false;
window.addEventListener("vite:preloadError", (e) => {
  if (fetchingAhead) return; // nobody is waiting for it: leave the page alone
  const KEY = "otd_chunk_reload";
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 30_000) return;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return; // cannot remember the reload, so do not risk a loop
  }
  e.preventDefault();
  window.location.reload();
});

// A prerendered page carries the data it was built from, so the app starts
// with the same content instead of a skeleton. That data counts as fresh
// while the page loads, so nothing competes with the photos and scripts, and
// is brought up to date right after.
const state = document.getElementById("page-data")?.textContent;
if (state) {
  const page = JSON.parse(state) as DehydratedState;
  const now = Date.now();
  for (const q of page.queries) q.state.dataUpdatedAt = now;
  hydrate(queryClient, page);
  const built = new Set(page.queries.map((q) => q.queryHash));
  whenIdle(() => void queryClient.invalidateQueries({ predicate: (q) => built.has(q.queryHash) && q.state.dataUpdatedAt === now }));
}

const root = document.getElementById("root")!;
const app = <Root client={queryClient} Router={BrowserRouter} />;
// Static files ignore the query string: /products?q=dolo arrives as the plain
// /products page, so there the app has to draw the page itself.
if (state && !window.location.search) {
  boot.hydrating = true;
  hydrateRoot(root, app);
  // <HydrationDone> in App.tsx clears the flag when the page itself is attached.
} else {
  createRoot(root).render(app);
}

// The pages people open next, ready before they tap (not on data-saver).
whenIdle(() => {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  if (/^\/(admin|platform|affiliate)/.test(window.location.pathname)) return;
  fetchingAhead = true;
  void Promise.allSettled([import("./pages/ProductDetail"), import("./pages/ProductListing"), import("./pages/Home"), import("./pages/Quote")]).then(() => {
    fetchingAhead = false; // a page that failed is asked for again, and reported, when visited
  });
});
