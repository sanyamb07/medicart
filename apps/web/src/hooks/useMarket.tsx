import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type Envelope } from "../lib/api";
import { formatMoney, setMoneyFormat } from "../lib/money";
import { setAnalyticsPolicy } from "../lib/analytics";
import { trackVisit } from "../lib/visit";
import { CATALOGUE_ONLY } from "../lib/features";
import { directionFor, translate, type MessageKey } from "../i18n/messages";
import { useStorefront } from "./useStorefront";

export interface Market {
  code: string;
  name: string;
  currency: string;
  currencyMinorUnits: number;
  currencySymbol: string;
  defaultLocale: string;
  supportedLocales: string[];
  taxDisplay: "INCLUSIVE" | "EXCLUSIVE";
  status: string;
  isDefault: boolean;
  analyticsOptInRequired: boolean;
}

interface Storefront {
  businessSlug: string;
  businessName: string;
  market: Market;
}

export interface Suggestion {
  countryCode: string | null;
  countryName: string | null;
  available: boolean;
  source: "cdn" | "browser" | "none";
}

// Used until /storefront answers, so the first paint matches what India
// (the only live market) has always shown.
const FALLBACK: Market = {
  code: "IN",
  name: "India",
  currency: "INR",
  currencyMinorUnits: 2,
  currencySymbol: "₹",
  defaultLocale: "en-IN",
  supportedLocales: ["en-IN"],
  taxDisplay: "INCLUSIVE",
  status: "LIVE",
  isDefault: true,
  analyticsOptInRequired: false,
};

const PREF_KEY = "otd_country";

interface MarketContextValue {
  market: Market;
  locale: string;
  dir: "ltr" | "rtl";
  liveMarkets: Market[];
  suggestion: Suggestion | null;
  /** The country the customer explicitly chose, if any. */
  preferredCountry: string | null;
  chooseCountry: (code: string) => Promise<void>;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  money: (minor: number) => string;
}

const MarketContext = createContext<MarketContextValue | null>(null);

function readPref(): string | null {
  try {
    return localStorage.getItem(PREF_KEY);
  } catch {
    return null;
  }
}

export function MarketProvider({ children }: { children: React.ReactNode }) {
  const { slug, setSlug } = useStorefront();

  const storefront = useQuery({
    queryKey: ["storefront", slug],
    queryFn: () => api.get<Envelope<Storefront>>("/api/v1/storefront"),
    staleTime: 10 * 60_000,
  });
  const live = useQuery({
    queryKey: ["markets"],
    queryFn: () => api.get<Envelope<Market[]>>("/api/v1/markets"),
    staleTime: 10 * 60_000,
  });
  const suggest = useQuery({
    queryKey: ["markets-suggest"],
    queryFn: () => api.get<Envelope<Suggestion>>("/api/v1/markets/suggest"),
    // Only the store-switch banner uses it, which this mode does not show.
    enabled: !CATALOGUE_ONLY,
    staleTime: Infinity,
    retry: false,
  });

  const market = storefront.data?.data.market ?? FALLBACK;
  const locale = market.defaultLocale;
  const dir = directionFor(locale);

  // Set synchronously so every price rendered in this pass uses the right
  // currency (setMoneyFormat is idempotent module state).
  setMoneyFormat({ currency: market.currency, locale, minorUnits: market.currencyMinorUnits });
  setAnalyticsPolicy(market.analyticsOptInRequired);

  const known = storefront.isSuccess;
  useEffect(() => {
    if (known) trackVisit();
  }, [known]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);

  const chooseCountry = useCallback(
    async (code: string) => {
      try {
        localStorage.setItem(PREF_KEY, code);
      } catch {
        // storage unavailable: the choice still applies to this tab
      }
      if (code === market.code) return;
      // Switch to a storefront that trades in the chosen market. Only LIVE
      // markets are offered, so this always finds one or does nothing.
      const res = await api.get<Envelope<{ slug: string; marketCode: string }[]>>("/api/v1/businesses");
      const target = res.data.find((b) => b.marketCode === code);
      if (target) setSlug(target.slug);
    },
    [market.code, setSlug],
  );

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale],
  );
  const money = useCallback(
    (minor: number) => formatMoney(minor, market.currency, locale, market.currencyMinorUnits),
    [market.currency, locale, market.currencyMinorUnits],
  );

  const value = useMemo<MarketContextValue>(
    () => ({
      market,
      locale,
      dir,
      liveMarkets: live.data?.data ?? [market],
      suggestion: suggest.data?.data ?? null,
      preferredCountry: readPref(),
      chooseCountry,
      t,
      money,
    }),
    [market, locale, dir, live.data, suggest.data, chooseCountry, t, money],
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error("useMarket must be used within MarketProvider");
  return ctx;
}
