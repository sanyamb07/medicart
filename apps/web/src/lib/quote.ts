// The quote list: products a buyer wants a price for. Kept in this browser
// until it is sent (POST /api/v1/enquiries/quote). It holds no prices, and it
// is separate from the cart, which is only for products sold on the site.
import { useSyncExternalStore } from "react";
import type { Product } from "../types";
import { packStep } from "./bulk";

export interface QuoteLine {
  slug: string;
  name: string;
  dosageForm: string | null;
  rx: boolean;
  /** Controlled medicine: quoted only to licensed buyers in India. */
  controlled?: boolean;
  qty: number;
}

const KEY = "otd_quote_list";
export const MAX_QUOTE_LINES = 50;
export const MAX_QUOTE_QTY = 1_000_000;

let lines: QuoteLine[] = load();
const NONE: QuoteLine[] = []; // what prerendered pages show
const listeners = new Set<() => void>();

function load(): QuoteLine[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((l) => typeof l?.slug === "string" && typeof l?.name === "string" && l.qty > 0) : [];
  } catch {
    return [];
  }
}

function save(next: QuoteLine[]) {
  lines = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: the list still works until the tab closes.
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      lines = load();
      l();
    }
  };
  listeners.add(l);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export const quoteList = {
  /** False when the list is full. */
  add(p: Product): boolean {
    if (lines.some((l) => l.slug === p.slug)) return true;
    if (lines.length >= MAX_QUOTE_LINES) return false;
    save([...lines, { slug: p.slug, name: p.name, dosageForm: p.dosageForm, rx: p.requiresPrescription, controlled: !!p.controlled, qty: packStep(p.dosageForm) }]);
    return true;
  },
  setQty(slug: string, qty: number) {
    save(lines.map((l) => (l.slug === slug ? { ...l, qty: Math.min(MAX_QUOTE_QTY, Math.max(1, Math.floor(qty) || 1)) } : l)));
  },
  remove(slug: string) {
    save(lines.filter((l) => l.slug !== slug));
  },
  removeRx() {
    save(lines.filter((l) => !l.rx));
  },
  clear() {
    save([]);
  },
};

export const useQuoteList = () => useSyncExternalStore(subscribe, () => lines, () => NONE);
