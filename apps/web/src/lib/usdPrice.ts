// Customer-facing US-dollar prices, derived from the rupee cost stored on
// every product (per pill / per unit). The database, the server's totals and
// the staff screens stay in rupees; only what the customer sees is converted.
//
// Rule (owner's price list):
//   up to ₹2  → $0.10        ₹10–₹14 → $0.30
//   ₹2–₹4     → $0.15        ₹14–₹17 → $0.35
//   ₹4–₹6     → $0.20        ₹17–₹20 → $0.40
//   ₹6–₹10    → $0.25        ₹20–₹23 → $0.45
//                            ₹23–₹25 → $0.50
//   above ₹25 → rupees ÷ 50  (₹50 → $1.00, ₹172 → $3.44)
// A band's upper bound belongs to that band (₹2 exactly → $0.10).
// Delivery fees are not per-pill, so they use the flat ÷50 rate.

import { LIMITED_ORDERING } from "./features";

// The MRPs in the catalogue are placeholders (price + 25%), not the figures
// printed on the packs. A live store must not advertise a discount against
// them, so it shows no MRP and no "% off" until real MRPs are loaded.
export const SHOW_MRP = !LIMITED_ORDERING;

const BANDS: [maxPaise: number, cents: number][] = [
  [200, 10],
  [400, 15],
  [600, 20],
  [1000, 25],
  [1400, 30],
  [1700, 35],
  [2000, 40],
  [2300, 45],
  [2500, 50],
];

/** US cents for one unit costing `paise` rupee-paise. */
export function pillUsdCents(paise: number): number {
  if (!paise || paise <= 0) return 0;
  for (const [max, cents] of BANDS) if (paise <= max) return cents;
  return Math.round(paise / 50);
}

/** Flat ₹50 = $1 conversion, for amounts that are not a unit price (delivery fees). */
export function flatUsdCents(paise: number): number {
  return Math.round((paise || 0) / 50);
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatUsd(cents: number): string {
  return usd.format(cents / 100);
}

/** Formatted $ price of one unit. */
export const usdUnit = (paise: number) => formatUsd(pillUsdCents(paise));
/** Formatted $ price of `qty` units. */
export const usdLine = (unitPaise: number, qty: number) => formatUsd(pillUsdCents(unitPaise) * qty);
/** Formatted $ delivery fee. */
export const usdFlat = (paise: number) => formatUsd(flatUsdCents(paise));

interface PricedLine {
  qty: number;
  unitPricePaise: number;
  unitMrpPaise?: number;
}

/** Item totals in US cents: what the customer pays for items, the MRP total, and the saving. */
export function usdItemTotals(lines: PricedLine[]) {
  const subtotal = lines.reduce((s, l) => s + pillUsdCents(l.unitPricePaise) * l.qty, 0);
  const mrp = lines.reduce((s, l) => s + pillUsdCents((SHOW_MRP && l.unitMrpPaise) || l.unitPricePaise) * l.qty, 0);
  return { subtotal, mrp, discount: Math.max(0, mrp - subtotal) };
}

/** Order total in US cents: items + delivery (+ tax, if any). */
export function usdOrderTotal(o: { items: PricedLine[]; deliveryFeePaise: number; taxPaise?: number }): number {
  return usdItemTotals(o.items).subtotal + flatUsdCents(o.deliveryFeePaise) + flatUsdCents(o.taxPaise ?? 0);
}

/** "% off" in dollars (rupee bands can collapse MRP and price into the same $ amount). */
export function usdDiscountPercent(pricePaise: number, mrpPaise: number): number {
  if (!SHOW_MRP) return 0;
  const p = pillUsdCents(pricePaise), m = pillUsdCents(mrpPaise);
  return m > p ? Math.round(((m - p) / m) * 100) : 0;
}
