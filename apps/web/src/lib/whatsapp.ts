import type { Product } from "../types";
import { MARKETPLACE } from "./features";

/** One-tap WhatsApp enquiry: not for prescription medicines (the quote form
 *  asks for a drug licence) or controlled ones (not quoted at all). */
export const canWhatsApp = (p: Product) => MARKETPLACE && p.quotable && !p.requiresPrescription;
