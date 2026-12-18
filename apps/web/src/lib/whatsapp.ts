import type { Product } from "../types";
import { MARKETPLACE } from "./features";

/** One-tap WhatsApp: every product, prescription ones included, except
 *  controlled medicines, which go through Add to quote (licence check). */
export const canWhatsApp = (p: Product) => MARKETPLACE && !!p.quotable && !p.controlled;
