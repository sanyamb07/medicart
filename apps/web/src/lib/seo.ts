import { useEffect } from "react";
import { BRAND_NAME } from "./brand";

// Per-page metadata for search engines and link previews. The SPA renders
// in the browser; Google executes JavaScript, but other crawlers and link
// unfurlers may only see index.html — prerendering public pages is the
// planned follow-up (docs/SEO.md).

const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, "") ?? window.location.origin;
const BRAND = BRAND_NAME;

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

export interface SeoInput {
  title: string;
  description?: string;
  /** Path (no query) of the canonical URL; omit to use the current path. */
  path?: string;
  /** Locales the page exists in (one per LIVE market). */
  locales?: string[];
  jsonLd?: object | object[] | null;
  image?: string | null;
  /** Internal search results and similar pages: crawlable links, not indexed. */
  noindex?: boolean;
}

export function useSeo({ title, description, path, locales = ["en-IN"], jsonLd, image, noindex = false }: SeoInput) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : "";
  const localeKey = locales.join(",");
  useEffect(() => {
    const full = title.includes(BRAND) ? title : `${title} | ${BRAND}`;
    const url = SITE_URL + (path ?? window.location.pathname);
    document.title = full;
    setMeta("name", "robots", noindex ? "noindex, follow" : null);
    if (description) setMeta("name", "description", description);
    setLink("canonical", url);
    // One market today: every page exists in en-IN, which is also x-default.
    // With /xx/ market paths each locale gets its own URL here.
    for (const l of localeKey.split(",")) setLink("alternate", url, l);
    setLink("alternate", url, "x-default");
    setMeta("property", "og:title", full);
    setMeta("property", "og:url", url);
    setMeta("property", "og:type", "website");
    if (description) setMeta("property", "og:description", description);
    setMeta("property", "og:image", image ?? null);

    let script = document.getElementById("ld-json") as HTMLScriptElement | null;
    if (ld) {
      if (!script) {
        script = document.createElement("script");
        script.type = "application/ld+json";
        script.id = "ld-json";
        document.head.appendChild(script);
      }
      script.textContent = ld;
    } else {
      script?.remove();
    }
  }, [title, description, path, localeKey, ld, image, noindex]);
}

/** Keeps private pages (cart, account, checkout…) out of search results. */
export function useNoIndex() {
  useEffect(() => {
    setMeta("name", "robots", "noindex, nofollow");
    setLink("canonical", null);
    document.getElementById("ld-json")?.remove();
    return () => setMeta("name", "robots", null);
  }, []);
}

export function absoluteUrl(pathOrUrl: string) {
  return /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : SITE_URL + pathOrUrl;
}
