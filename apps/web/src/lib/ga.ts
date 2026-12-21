// Optional Google Analytics 4. Off unless the build sets VITE_GA4_ID.
//
// It follows the same consent rule as our own analytics and, because the
// pages are about medicines, sends less than GA4 does by default: only the
// path of public catalogue pages. Search words and other query strings,
// account, order, quote and staff pages are never sent. Keep "Enhanced
// measurement" off in GA4, or it collects those by itself (docs/SEO.md).
import { analyticsAllowed } from "./analytics";

const GA_ID = import.meta.env.VITE_GA4_ID as string | undefined;
const PUBLIC = /^\/($|products(\/|$)|categor(y\/|ies$)|manufacturer(\/|s$)|help\/)/;

let loaded = false;

export function gaPageView(pathname: string) {
  if (!GA_ID || !PUBLIC.test(pathname) || !analyticsAllowed()) return;
  const w = window as unknown as { dataLayer: unknown[]; gtag: (...args: unknown[]) => void };
  if (!loaded) {
    loaded = true;
    w.dataLayer = [];
    // gtag.js only accepts the `arguments` object, not an array.
    w.gtag = function () {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer.push(arguments);
    };
    w.gtag("js", new Date());
    w.gtag("config", GA_ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(s);
  }
  w.gtag("event", "page_view", { page_location: window.location.origin + pathname, page_title: document.title });
}
