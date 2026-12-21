import { createRoot, hydrateRoot } from "react-dom/client";
import { hydrate, QueryClient } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import Root from "./Root";
import { boot } from "./lib/hydration";

// The deploy's commit id. Being in the entry chunk, it gives every deploy a
// new entry file name, so an entry cached wrongly at the edge during one
// rollout (Pages serving index.html before the file exists) can never stick.
document.documentElement.dataset.build = import.meta.env.VITE_BUILD_REV ?? "dev";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
  },
});

// A prerendered page carries the data it was built from, so the app starts
// with the same content instead of a skeleton; anything stale is then
// refetched in the background.
const state = document.getElementById("page-data")?.textContent;
if (state) hydrate(queryClient, JSON.parse(state));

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
