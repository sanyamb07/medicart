import { createRoot, hydrateRoot } from "react-dom/client";
import { hydrate, QueryClient, type DehydratedState } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import Root from "./Root";
import { boot, whenIdle } from "./lib/hydration";
import { startVisit } from "./lib/visit";

// The deploy's commit id. Being in the entry chunk, it gives every deploy a
// new entry file name, so an entry cached wrongly at the edge during one
// rollout (Pages serving index.html before the file exists) can never stick.
document.documentElement.dataset.build = import.meta.env.VITE_BUILD_REV ?? "dev";

// Design review only (dev server): ?palette=a..f and ?hero=1..5 preview the
// colour and hero concepts; the choice is kept while browsing.
// VITE_DESIGN_PREVIEW=1 makes a scratch build with the previews, for Lighthouse.
if (import.meta.env.DEV || import.meta.env.VITE_DESIGN_PREVIEW === "1") {
  void import("./styles/palette-preview.css");
  const q = new URLSearchParams(location.search);
  for (const key of ["palette", "hero", "home", "gv"]) {
    const v = q.get(key) ?? sessionStorage.getItem(`preview-${key}`);
    if (v) {
      sessionStorage.setItem(`preview-${key}`, v);
      document.documentElement.dataset[key] = v;
    }
  }
  // Direction D preview: start the hero photo download before React and the
  // home chunk load (the default home page is not affected).
  const d = document.documentElement.dataset;
  if (d.home === "g" && location.pathname === "/" && (!d.hero || d.hero === "g-final")) {
    const base = "/img/generated-preview/f2/emerald-";
    for (const [media, srcset, sizes] of [
      ["(max-width: 639px)", `${base}phone-640.webp 640w, ${base}phone-800.webp 800w, ${base}phone-1024.webp 1024w`, "100vw"],
      ["(min-width: 640px)", `${base}desktop-960.webp 960w, ${base}desktop-1536.webp 1536w, ${base}desktop-2560.webp 2560w`, "(min-width: 2560px) 2560px, 100vw"],
    ]) {
      const l = document.createElement("link");
      Object.assign(l, { rel: "preload", as: "image", media, fetchPriority: "high" });
      l.setAttribute("imagesrcset", srcset);
      l.setAttribute("imagesizes", sizes);
      document.head.appendChild(l);
    }
  }
}

startVisit();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
  },
});

// A page file missing after a deploy: Vite rejects the import, and the page
// loader in App.tsx reloads once (prefetches below just fail quietly).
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
  // A page that fails here is asked for again, and handled, when visited.
  void Promise.allSettled([import("./pages/ProductDetail"), import("./pages/ProductListing"), import("./pages/Home"), import("./pages/Quote")]);
});
