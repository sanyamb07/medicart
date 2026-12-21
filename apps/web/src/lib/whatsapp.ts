import type { Product } from "../types";
import { MARKETPLACE } from "./features";

/** Enquire on WhatsApp on every product, prescription and controlled ones
 *  included. */
export const canWhatsApp = (p: Product) => MARKETPLACE && !!p.quotable;
