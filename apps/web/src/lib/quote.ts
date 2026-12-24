// The quote list: products a buyer wants a price for. Kept in this browser
// until it is sent (POST /api/v1/enquiries/quote). It holds no prices, and it
// is separate from the cart, which is only for products sold on the site.
import { useSyncExternalStore } from "react";
import type { Product } from "../types";
import { packStep } from "./bulk";
import { track } from "./analytics";

export interface QuoteLine {
  slug: string;
  name: string;
  dosageForm: string | null;
  rx: boolean;
  /** Controlled medicine: quoted only to licensed buyers in India. */
  controlled?: boolean;
  qty: number;
  /** How the buyer got to this product (AI helper / name search); see ItemMeta. */
  asWritten?: string;
  method?: "exact" | "selected";
  history?: string[];
}

/**
 * What the buyer wrote for an item and how it became this product: "exact"
 * (brand and strength as written; the server checks it again) or "selected"
 * (the buyer chose it from possible matches). Products added from a product
 * page carry none.
 */
export interface ItemMeta {
  asWritten?: string;
  method?: "exact" | "selected";
  history?: string[];
}

const cleanMeta = (m?: ItemMeta): ItemMeta =>
  m
    ? {
        ...(m.asWritten?.trim() ? { asWritten: m.asWritten.replace(/\s+/g, " ").trim().slice(0, 200) } : {}),
        ...(m.method ? { method: m.method } : {}),
        ...(m.history?.length ? { history: m.history.map((h) => h.slice(0, 200)).slice(-5) } : {}),
      }
    : {};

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
  add(p: Product, meta?: ItemMeta): boolean {
    const m = cleanMeta(meta);
    if (lines.some((l) => l.slug === p.slug)) {
      // Already listed: keep the first record of how it was chosen, unless
      // it had none (added from a product page) and this one has.
      if (m.method) save(lines.map((l) => (l.slug === p.slug && !l.method ? { ...l, ...m } : l)));
      return true;
    }
    if (lines.length >= MAX_QUOTE_LINES) return false;
    save([...lines, { slug: p.slug, name: p.name, dosageForm: p.dosageForm, rx: p.requiresPrescription, controlled: !!p.controlled, qty: packStep(p.dosageForm), ...m }]);
    track("quote_added", { slug: p.slug, via: m.method ?? "catalogue", lines: lines.length });
    return true;
  },
  setQty(slug: string, qty: number) {
    save(lines.map((l) => (l.slug === slug ? { ...l, qty: Math.min(MAX_QUOTE_QTY, Math.max(1, Math.floor(qty) || 1)) } : l)));
  },
  remove(slug: string) {
    save(lines.filter((l) => l.slug !== slug));
  },
  /** Enquire again: earlier lines join the list with their quantities.
   *  A product already on the list keeps its current quantity. Returns how
   *  many were added (the list holds at most MAX_QUOTE_LINES). */
  addLines(earlier: QuoteLine[]): number {
    const have = new Set(lines.map((l) => l.slug));
    const add = earlier
      .filter((l) => !have.has(l.slug))
      .slice(0, Math.max(0, MAX_QUOTE_LINES - lines.length))
      .map((l) => ({ slug: l.slug, name: l.name, dosageForm: l.dosageForm, rx: l.rx, controlled: l.controlled, qty: l.qty }));
    if (add.length) {
      save([...lines, ...add]);
      track("quote_repeated", { lines: add.length });
    }
    return add.length;
  },
  /** Undo of remove: the line goes back where it was, with its quantity. */
  restore(line: QuoteLine, index: number) {
    if (lines.some((l) => l.slug === line.slug) || lines.length >= MAX_QUOTE_LINES) return;
    const next = [...lines];
    next.splice(Math.min(index, next.length), 0, line);
    save(next);
  },
  removeRx() {
    save(lines.filter((l) => !l.rx));
  },
  clear() {
    save([]);
  },
};

export const useQuoteList = () => useSyncExternalStore(subscribe, () => lines, () => NONE);

// ------------------------------------------------------------- by-name requests
// Medicines the buyer asked for that are not in the catalogue (or not in the
// strength asked for). They are sent with the list as written, for the
// supplier to check by hand: never matched to a product here.

export interface RequestLine {
  id: string;
  text: string;
  /** Strips/packs, as the buyer said it. */
  qty: number;
  asWritten?: string;
  history?: string[];
}

const RKEY = "otd_quote_requests";
export const MAX_REQUEST_LINES = 20;
export const MAX_REQUEST_TEXT = 120;
let requests: RequestLine[] = loadRequests();
const NO_REQUESTS: RequestLine[] = [];
const requestListeners = new Set<() => void>();

function loadRequests(): RequestLine[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RKEY) ?? "[]");
    return Array.isArray(v) ? v.filter((r) => typeof r?.id === "string" && typeof r?.text === "string" && r.qty > 0) : [];
  } catch {
    return [];
  }
}

function saveRequests(next: RequestLine[]) {
  requests = next;
  try {
    localStorage.setItem(RKEY, JSON.stringify(next));
  } catch {
    // Storage blocked: the list still works until the tab closes.
  }
  requestListeners.forEach((l) => l());
}

function subscribeRequests(l: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === RKEY) {
      requests = loadRequests();
      l();
    }
  };
  requestListeners.add(l);
  window.addEventListener("storage", onStorage);
  return () => {
    requestListeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export const quoteRequests = {
  /** False when the list is full or the text is empty. A repeat raises the quantity instead. */
  add(text: string, qty = 1, meta?: Pick<ItemMeta, "asWritten" | "history">): boolean {
    const t = text.replace(/\s+/g, " ").trim().slice(0, MAX_REQUEST_TEXT);
    const { asWritten, history } = cleanMeta(meta);
    if (!t) return false;
    const same = requests.find((r) => r.text.toLowerCase() === t.toLowerCase());
    if (same) {
      saveRequests(requests.map((r) => (r === same ? { ...r, qty: Math.max(r.qty, qty) } : r)));
      return true;
    }
    if (requests.length >= MAX_REQUEST_LINES) return false;
    saveRequests([
      ...requests,
      {
        id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        text: t,
        qty: Math.max(1, Math.floor(qty) || 1),
        ...(asWritten ? { asWritten } : {}),
        ...(history ? { history } : {}),
      },
    ]);
    return true;
  },
  setQty(id: string, qty: number) {
    saveRequests(requests.map((r) => (r.id === id ? { ...r, qty: Math.min(100_000, Math.max(1, Math.floor(qty) || 1)) } : r)));
  },
  remove(id: string) {
    saveRequests(requests.filter((r) => r.id !== id));
  },
  clear() {
    saveRequests([]);
  },
};

export const useQuoteRequests = () => useSyncExternalStore(subscribeRequests, () => requests, () => NO_REQUESTS);

// ---------------------------------------------------------------- list source
// How the list was built, recorded with the request for the admin's channel
// report: the AI page sets it when it adds to the list.
export type QuoteSource = "search" | "ai_text" | "ai_voice" | "ai_photo";
const SKEY = "otd_quote_source";
export const quoteSource = {
  get(): QuoteSource {
    try {
      const v = localStorage.getItem(SKEY);
      return v === "ai_text" || v === "ai_voice" || v === "ai_photo" ? v : "search";
    } catch {
      return "search";
    }
  },
  set(s: QuoteSource) {
    try {
      localStorage.setItem(SKEY, s);
    } catch {
      // ignore
    }
  },
  clear() {
    try {
      localStorage.removeItem(SKEY);
    } catch {
      // ignore
    }
  },
};

// What the buyer typed or said in the AI helper, sent with the enquiry so the
// supplier can see the original words next to the list. At most 2,000 chars.
const OKEY = "otd_quote_original";
export const quoteOriginal = {
  get(): string {
    try {
      return localStorage.getItem(OKEY) ?? "";
    } catch {
      return "";
    }
  },
  add(text: string) {
    const t = text.trim();
    if (!t) return;
    try {
      const prev = localStorage.getItem(OKEY) ?? "";
      if (prev.includes(t)) return;
      localStorage.setItem(OKEY, (prev ? `${prev}\n${t}` : t).slice(-2000));
    } catch {
      /* private mode */
    }
  },
  clear() {
    try {
      localStorage.removeItem(OKEY);
    } catch {
      /* private mode */
    }
  },
};

// Prescription files uploaded for the next enquiry. The token is a one-time
// key the API gave for the upload; uploads expire after a day if not sent.
export type QuoteAttachment = { token: string; name: string; contentType: string; size: number; uploadedAt: number };
const AKEY = "otd_quote_attachments";
export const MAX_ATTACHMENTS = 3;
const ATTACHMENT_TTL = 23 * 3600 * 1000;
export const quoteAttachments = {
  get(): QuoteAttachment[] {
    try {
      const list = JSON.parse(localStorage.getItem(AKEY) ?? "[]") as QuoteAttachment[];
      return Array.isArray(list) ? list.filter((a) => a && a.token && Date.now() - a.uploadedAt < ATTACHMENT_TTL) : [];
    } catch {
      return [];
    }
  },
  set(list: QuoteAttachment[]) {
    try {
      localStorage.setItem(AKEY, JSON.stringify(list.slice(0, MAX_ATTACHMENTS)));
    } catch {
      /* private mode */
    }
  },
  clear() {
    try {
      localStorage.removeItem(AKEY);
    } catch {
      /* private mode */
    }
  },
};
