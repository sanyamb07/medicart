// Money display. The server is always the source of truth for amounts, which
// arrive as integer minor units of the serving business's market currency
// (paise for India). This file only renders them.
//
// The display currency/locale come from the storefront's market (set by
// MarketProvider via setMoneyFormat), never from the visitor's chosen or
// suggested country — a price is always in the currency it is charged in.

interface MoneyFormat {
  currency: string;
  locale: string;
  minorUnits: number;
}

let current: MoneyFormat = { currency: "INR", locale: "en-IN", minorUnits: 2 };
const cache = new Map<string, Intl.NumberFormat>();

function formatter(f: MoneyFormat): Intl.NumberFormat {
  const key = `${f.locale}|${f.currency}|${f.minorUnits}`;
  let nf = cache.get(key);
  if (!nf) {
    nf = new Intl.NumberFormat(f.locale, {
      style: "currency",
      currency: f.currency,
      minimumFractionDigits: f.minorUnits,
      maximumFractionDigits: f.minorUnits,
    });
    cache.set(key, nf);
  }
  return nf;
}

export function setMoneyFormat(f: MoneyFormat) {
  current = f;
}

export function getMoneyFormat(): MoneyFormat {
  return current;
}

/** Formats integer minor units in an explicit currency. */
export function formatMoney(minor: number, currency: string, locale: string, minorUnits = 2): string {
  return formatter({ currency, locale, minorUnits }).format(minor / 10 ** minorUnits);
}

/**
 * Formats integer minor units in the current storefront's currency.
 * (Kept under its historical name: every existing call site passes minor
 * units, which for India are paise. For India the output is byte-identical
 * to the previous hand-written ₹ formatter — verified over 20k values.)
 */
export function formatPaise(minor: number): string {
  return formatter(current).format(minor / 10 ** current.minorUnits);
}
