// Enquiries sent from this browser: the reference, when, and what was on the
// list, so a buyer can check the status or ask again without retyping.
// Stored on this device only (never sent anywhere), at most MAX entries, and
// each can be removed. No names, emails or phone numbers are kept here.
import { useSyncExternalStore } from "react";
import type { QuoteLine } from "./quote";

export interface SentEnquiry {
  reference: string;
  sentAt: number;
  channel: string;
  lines: QuoteLine[];
  /** Medicines written by name (not in the catalogue). */
  requests: { text: string; qty: number }[];
}

const KEY = "otd_sent_enquiries";
const MAX = 20;
const NONE: SentEnquiry[] = [];
let items: SentEnquiry[] = load();
const listeners = new Set<() => void>();

function load(): SentEnquiry[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v)
      ? v.filter((e) => typeof e?.reference === "string" && typeof e?.sentAt === "number" && Array.isArray(e?.lines) && Array.isArray(e?.requests))
      : [];
  } catch {
    return [];
  }
}

function save(next: SentEnquiry[]) {
  items = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: kept until the tab closes.
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      items = load();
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

export const sentEnquiries = {
  record(e: SentEnquiry) {
    save([e, ...items.filter((x) => x.reference !== e.reference)].slice(0, MAX));
  },
  remove(reference: string) {
    save(items.filter((x) => x.reference !== reference));
  },
  clear() {
    save([]);
  },
};

/** Newest first. Prerendered pages show none. */
export const useSentEnquiries = () => useSyncExternalStore(subscribe, () => items, () => NONE);
