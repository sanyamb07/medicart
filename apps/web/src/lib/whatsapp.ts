import type { Product } from "../types";
import { MARKETPLACE } from "./features";

/** WhatsApp enquiry: every quotable product. Prescription medicines first ask
 *  for a licensed buyer type and drug licence number; controlled medicines
 *  (not quotable) get none. */
export const canWhatsApp = (p: Product) => MARKETPLACE && p.quotable;

/** Buyers who may ask about prescription medicines (the API checks the same). */
export const LICENSED_BUYERS = [
  { code: "PHARMACY", label: "Pharmacy / chemist" },
  { code: "DISTRIBUTOR", label: "Distributor / wholesaler" },
  { code: "HOSPITAL", label: "Hospital / clinic" },
] as const;

export type BuyerLicence = { buyerType: string; licenceNumber: string };

const KEY = "otd.buyerLicence";

/** The buyer type and licence last used on this device, so it is typed once. */
export function loadBuyerLicence(): BuyerLicence {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && LICENSED_BUYERS.some((b) => b.code === v.buyerType) && typeof v.licenceNumber === "string") return v;
  } catch {
    /* storage unavailable or corrupt: start empty */
  }
  return { buyerType: "PHARMACY", licenceNumber: "" };
}

export function saveBuyerLicence(b: BuyerLicence) {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch {
    /* private mode: just not remembered */
  }
}
