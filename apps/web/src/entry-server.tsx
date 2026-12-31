// Renders one public page to HTML for scripts/prerender.mjs. It runs the
// same components as the browser, so crawlers and visitors get the same page.
import { renderToString } from "react-dom/server";
import { dehydrate, QueryClient, type Query } from "@tanstack/react-query";
import { StaticRouter } from "react-router-dom";
import Root from "./Root";
import { headHtml, serverHead } from "./lib/seo";
import type { Product } from "./types";

// Public catalogue data only: nothing about a visitor is fetched at build time.
const PUBLIC_QUERIES = new Set([
  "storefront", "markets", "categories", "category", "brands", "makers", "maker", "products", "products-by-slug", "product", "product-info", "alternatives", "ingredient",
  // The counter home (Direction D): catalogue counts, makers and group cards.
  "dir-total", "dir-photo-total", "dir-cat-packs", "manufacturers",
]);

const isPublic = (q: Query) =>
  PUBLIC_QUERIES.has(String(q.queryKey[0])) && (q.options as { enabled?: boolean }).enabled !== false;

// Listing cards do not show these long texts; leaving them out keeps the
// embedded data small. The page's own product keeps everything.
const slim = (p: Product): Product => ({ ...p, description: null, keyUses: null, storageInfo: null });

function slimData(q: Query): unknown {
  const d = q.state.data as { data: unknown } | undefined;
  if (!d) return d;
  if (q.queryKey[0] === "products" || q.queryKey[0] === "products-by-slug" || q.queryKey[0] === "alternatives" || q.queryKey[0] === "ingredient") return { ...d, data: (d.data as Product[]).map(slim) };
  if (q.queryKey[0] === "product") {
    const v = d.data as { product: Product; related: Product[] };
    return { ...d, data: { ...v, related: v.related.map(slim) } };
  }
  return d;
}

export async function render(path: string): Promise<{ html: string; head: string; state: string }> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } });
  const Router = ({ children }: { children: React.ReactNode }) => <StaticRouter location={path}>{children}</StaticRouter>;
  const tried = new Set<string>();

  // Rendering tells us which data the page wants; fetch it and render again
  // until nothing new is asked for.
  for (let pass = 0; pass < 8; pass++) {
    serverHead.current = null;
    serverHead.path = path;
    const html = renderToString(<Root client={client} Router={Router} />);
    const head = serverHead.current;
    const wanted = client.getQueryCache().getAll().filter((q) => isPublic(q) && !tried.has(q.queryHash) && q.state.data === undefined);
    const waiting = html.includes("<!--$!-->"); // a lazy page still loading
    if (wanted.length === 0 && !waiting) {
      if (!head) throw new Error(`${path}: the page sets no metadata`);
      const state = dehydrate(client, { shouldDehydrateQuery: (q) => isPublic(q) && q.state.status === "success" });
      for (const q of state.queries) q.state.data = slimData(client.getQueryCache().get(q.queryHash)!);
      return { html, head: headHtml(head), state: JSON.stringify(state).replace(/</g, "\\u003c") };
    }
    await Promise.all(
      wanted.map(async (q) => {
        tried.add(q.queryHash);
        try {
          await q.fetch();
        } catch (e) {
          // A few listings have no medicine information, and a hand-picked
          // product (home page) may have left the catalogue: the page skips
          // those. Everything else, above all the page's own product, must load.
          const [kind, slug] = q.queryKey;
          const optional = kind === "product-info" || (kind === "product" && path !== `/products/${slug}`);
          if (optional && (e as { status?: number }).status === 404) return;
          throw new Error(`${path}: ${JSON.stringify(q.queryKey)} failed: ${(e as Error).message}`);
        }
      }),
    );
    if (waiting) await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`${path}: did not settle`);
}
