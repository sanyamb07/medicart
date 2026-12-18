import type { Product } from "../types";
import { MARKETPLACE } from "./features";

/** WhatsApp enquiry: every quotable product, prescription ones included.
 *  Controlled medicines (not quotable) get none. */
export const canWhatsApp = (p: Product) => MARKETPLACE && p.quotable;
