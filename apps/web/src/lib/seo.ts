import { useEffect } from "react";
import { BRAND_NAME } from "./brand";

// Per-page metadata for search engines and link previews. The same head is
// written twice: as text by the prerender build (scripts/prerender.mjs), so
// every crawler sees it in the HTML, and in the DOM as a visitor moves
// between pages. The wording comes from lib/seoText.ts.

const SITE_URL =
  (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, "") ??
  (typeof window === "undefined" ? (import.meta.env.DEV ? "http://localhost:5173" : "") : window.location.origin);

export interface SeoInput {
  title: string;
  description?: string;
  /** Path of the canonical URL; omit to use the current path. */
  path?: string;
  /** Locales the page exists in (one per LIVE market). */
  locales?: string[];
  /**
   * Language versions that are separate pages (e.g. the country pages): each
   * hreflang with its own path, the page itself included. Replaces `locales`.
   * Only for pages whose versions really differ; product pages keep en-IN.
   */
  alternates?: { hreflang: string; path: string }[];
  jsonLd?: object | object[] | null;
  image?: string | null;
  /** Internal search results and similar pages: crawlable links, not indexed. */
  noindex?: boolean;
}

interface Head {
  title: string;
  /** null removes the tag. */
  metas: ["name" | "property", string, string | null][];
  links: { rel: string; href: string; hreflang?: string }[];
  ld: string;
}

function buildHead(s: SeoInput, currentPath: string): Head {
  // The site name is added when it fits in 70 characters; product titles
  // that need the room for their composition go without it (seoText.ts).
  const branded = `${s.title} | ${BRAND_NAME}`;
  const title = s.title.includes(BRAND_NAME) || branded.length > 70 ? s.title : branded;
  const url = SITE_URL + (s.path ?? currentPath);
  const image = s.image ?? null;
  const text = s.description ?? null;
  return {
    title,
    metas: [
      ["name", "robots", s.noindex ? "noindex, follow" : null],
      ...(text ? ([["name", "description", text]] as Head["metas"]) : []),
      ["property", "og:site_name", BRAND_NAME],
      ["property", "og:type", "website"],
      ["property", "og:title", title],
      ["property", "og:url", url],
      ...(text ? ([["property", "og:description", text]] as Head["metas"]) : []),
      ["property", "og:image", image],
      ["name", "twitter:card", image ? "summary_large_image" : "summary"],
      ["name", "twitter:title", title],
      ...(text ? ([["name", "twitter:description", text]] as Head["metas"]) : []),
      ["name", "twitter:image", image],
    ],
    links: [
      { rel: "canonical", href: url },
      // One market today: every page exists in en-IN, which is also x-default.
      // With /xx/ market paths each locale gets its own URL here.
      ...(s.alternates
        ? s.alternates.map((a) => ({ rel: "alternate", href: SITE_URL + a.path, hreflang: a.hreflang }))
        : (s.locales ?? ["en-IN"]).concat("x-default").map((hreflang) => ({ rel: "alternate", href: url, hreflang }))),
    ],
    ld: s.jsonLd ? JSON.stringify(s.jsonLd) : "",
  };
}

function setMeta(attr: "name" | "property", key: string, content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (content === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function setLink(rel: string, href: string | null, hreflang?: string) {
  const sel = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector<HTMLLinkElement>(sel);
  if (href === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("link");
    el.rel = rel;
    if (hreflang) el.hreflang = hreflang;
    document.head.appendChild(el);
  }
  el.href = href;
}

function applyHead(h: Head) {
  document.title = h.title;
  for (const [attr, key, content] of h.metas) setMeta(attr, key, content);
  for (const l of h.links) setLink(l.rel, l.href, l.hreflang);
  // A language listed by the previous page but not this one must go.
  const langs = new Set(h.links.map((l) => l.hreflang).filter(Boolean));
  for (const el of document.head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]'))
    if (!langs.has(el.hreflang)) el.remove();
  let script = document.getElementById("ld-json") as HTMLScriptElement | null;
  if (h.ld) {
    if (!script) {
      script = document.createElement("script");
      script.type = "application/ld+json";
      script.id = "ld-json";
      document.head.appendChild(script);
    }
    script.textContent = h.ld;
  } else {
    script?.remove();
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The page's head as HTML, for the prerender build. */
export function headHtml(h: Head): string {
  return [
    `<title>${esc(h.title)}</title>`,
    ...h.metas.filter(([, , c]) => c !== null).map(([a, k, c]) => `<meta ${a}="${k}" content="${esc(c!)}" />`),
    ...h.links.map((l) => `<link rel="${l.rel}"${l.hreflang ? ` hreflang="${l.hreflang}"` : ""} href="${esc(l.href)}" />`),
    ...(h.ld ? [`<script type="application/ld+json" id="ld-json">${h.ld.replace(/</g, "\\u003c")}</script>`] : []),
  ].join("\n    ");
}

/** Filled by useSeo while a page renders on the build machine (one at a time). */
export const serverHead: { current: Head | null; path: string } = { current: null, path: "/" };

export function useSeo(input: SeoInput) {
  const head = buildHead(input, import.meta.env.SSR ? serverHead.path : window.location.pathname);
  if (import.meta.env.SSR) serverHead.current = head;
  const key = JSON.stringify(head);
  useEffect(() => applyHead(JSON.parse(key) as Head), [key]);
}

/** Keeps private pages (cart, account, checkout…) out of search results. */
export function useNoIndex(active = true) {
  useEffect(() => {
    if (!active) return;
    setMeta("name", "robots", "noindex, nofollow");
    setLink("canonical", null);
    document.getElementById("ld-json")?.remove();
    return () => setMeta("name", "robots", null);
  }, [active]);
}

export function absoluteUrl(pathOrUrl: string) {
  return /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : SITE_URL + pathOrUrl;
}
