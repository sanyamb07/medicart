import { useQuery } from "@tanstack/react-query";
import { api, type Envelope } from "./api";

/** Other parts of the site open the assistant chat with: window.dispatchEvent(new CustomEvent(OPEN_SUPPORT, { detail: "human" })),
 *  or ask it a question with { detail: { message: "Are your medicines genuine?" } }. */
export const OPEN_SUPPORT = "otd:open-support";

export type ChannelKey = "whatsapp" | "email" | "sms";

export interface SupportChannel {
  key: ChannelKey;
  name: string;
  address: string;
  explanation: string;
  next: string;
  note?: string;
}

export interface SupportConfig {
  enabled: boolean;
  welcome: string;
  quickActions: string[];
  channels: SupportChannel[];
  categories: string[];
  reportTypes: string[];
  staffAlerts: boolean;
}

export interface SupportReply {
  text: string;
  article?: string;
  suggestions: string[];
  action?: "human" | "status" | "report" | "find_medicines";
  prefill?: string;
  /** Medicine names found in the message: possible matches are shown, never selected. */
  names?: string[];
  links: { label: string; href: string }[];
  answered: boolean;
  /** health | emergency | product_info | answered | … */
  kind?: string;
}

export interface EnquiryStatus {
  reference: string;
  stage: "received" | "reviewing" | "quotation_sent" | "closed";
  label: string;
  detail: string;
  items: number;
  receivedAt: string;
  updatedAt: string;
}

/** Live support settings: which channels exist, quick actions, whether the chat is on. */
export function useSupportConfig() {
  return useQuery({
    queryKey: ["support-config"],
    queryFn: () => api.get<Envelope<SupportConfig>>("/api/v1/support/config").then((r) => r.data),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export const CATEGORY_LABEL: Record<string, string> = {
  MEDICINE_ENQUIRY: "Medicine enquiry",
  QUOTATION: "Quotation",
  PRODUCT_INFORMATION: "Product information",
  SUPPLIER_CONCERN: "Supplier concern",
  PAYMENT_QUESTION: "Payment question",
  DELIVERY_QUESTION: "Delivery question",
  PRESCRIPTION_UPLOAD: "Prescription upload",
  PRIVACY_CONCERN: "Privacy concern",
  TECHNICAL_ISSUE: "Technical issue",
  AUTHENTICITY_REPORT: "Report",
  OTHER: "Something else",
};

export const REPORT_LABEL: Record<string, string> = {
  suspicious_packaging: "Suspicious packaging",
  incorrect_information: "Incorrect product information",
  damaged_packaging: "Damaged packaging",
  suspected_counterfeit: "Suspected counterfeit",
  incorrect_quotation: "Incorrect quotation",
  other: "Something else",
};

/** A short random id for this browser tab's chat, so usage can be counted per conversation (no personal data). */
export function chatSession(): string {
  const k = "otd-support-session";
  try {
    let v = sessionStorage.getItem(k);
    if (!v) {
      v = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      sessionStorage.setItem(k, v);
    }
    return v;
  } catch {
    return "";
  }
}

/** Direct link to a channel with an optional prepared message. */
export function channelHref(c: SupportChannel, text: string): string {
  const digits = c.address.replace(/\D/g, "");
  const body = encodeURIComponent(text);
  if (c.key === "whatsapp") return `https://wa.me/${digits}${text ? `?text=${body}` : ""}`;
  if (c.key === "email") return `mailto:${c.address}${text ? `?subject=${encodeURIComponent("OneTrueDose support")}&body=${body}` : ""}`;
  return `sms:+${digits}${text ? `?&body=${body}` : ""}`;
}

// Questions typed into the medicine finder that belong to the assistant chat:
// trust, privacy, support, enquiry status, or how someone feels. A message
// with a strength or quantity ("Dolo 650 2 strips") stays a medicine lookup.
const QUESTION = new RegExp(
  "\\b(genuine|fake|original|authentic|privacy|private|secure|safe to share|human|person|talk to|speak to|customer care|complaint|complain|" +
    "track|status|where is my|whatsapp number|imessage|refund|return policy|delivery|payment|how does|how do i|what is onetruedose|" +
    "fever|feverish|headache|cough|pain|vomit|vomiting|diarrh|dizzy|unwell|sick|symptom|pregnan|allerg|breath|chest|bukhar|dard|" +
    "khansi|tabiyat|insaan|baat karni|asli|nakli)",
  "i",
);
export function isAssistantQuestion(text: string): boolean {
  const t = text.trim();
  if (!t || /\d/.test(t)) return false;
  return QUESTION.test(t);
}
export function askAssistant(message: string) {
  window.dispatchEvent(new CustomEvent(OPEN_SUPPORT, { detail: { message } }));
}
