import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api, type Envelope } from "../../lib/api";
import type { Category, MakerSummary, Product } from "../../types";
import { homeSafe } from "../../lib/homeShowcase";
import { useProductsBySlug } from "../../components/ProductRail";
import { WALL_A, WALL_B } from "../../components/heroes/CatalogueWallHero";
import { OPEN_SUPPORT, channelHref, useSupportConfig } from "../../lib/support";
import { CONTACT_EMAIL } from "../../lib/brand";
import { SEARCH_SUGGESTIONS } from "../../lib/categories";
import { useSearchHistory } from "../../lib/prefs";

// Design review only: data and words shared by the three full-homepage
// directions (?home=a|b|c on the dev server). Every number shown comes from
// the live catalogue API at view time; nothing here is a price, stock level,
// rating, approval or certification.

export const EYEBROW = "Medicine sourcing for licensed businesses";
export const HEADLINE_1 = "Medicine quotes,";
export const HEADLINE_2 = "in one list.";
export const INTRO = "Search more than 3,000 medicines marketed in India by brand or composition, put them on one list, and receive a quotation from a licensed supplier.";
export const SMALL = "Outside India, for licensed businesses only, subject to local regulations. Buyers in India are welcome too.";

export const BUSINESS_STEPS = [
  { t: "Find the medicines", b: "Search by brand, salt or manufacturer. Every listing shows composition, strength, pack and marketer." },
  { t: "Build one list", b: "Add every product with its quantity. The list stays on your device until you send it." },
  { t: "Send your details", b: "Your name, contact, country and, for businesses, company details go with the list in one enquiry." },
  { t: "Receive a quotation", b: "A licensed supplier replies with price, availability and delivery terms. Nothing is charged on OneTrueDose." },
];

export const INDIVIDUAL_POINTS = [
  { t: "Buyers in India", b: "Send an enquiry for the medicines you need. Prescription medicines need a valid prescription." },
  { t: "Outside India", b: "Supply is for licensed businesses only, subject to local regulations. Individuals abroad cannot order through OneTrueDose." },
  { t: "Look things up freely", b: "Anyone can read a listing, compare brands with the same composition and use the guides." },
];

export const LISTING_SHOWS = ["Brand and composition", "Strength and dosage form", "Pack size", "Marketing company", "Manufacturer's own pack photo, where checked", "Prescription status"];

export const GUIDES = [
  { t: "Read a medicine listing", b: "What each part of a product page tells you, and what it doesn't.", to: "/guides/reading-a-medicine-listing", k: "Basics" },
  { t: "Sourcing checklist for licensed buyers", b: "The checks to run before the first order with a new supplier.", to: "/guides/sourcing-checklist-for-licensed-buyers", k: "Business" },
  { t: "Documents to request", b: "Which papers to ask an Indian supplier for, and why.", to: "/guides/documents-to-request-indian-pharmaceutical-supplier", k: "Business" },
  { t: "Read a Certificate of Analysis", b: "How to read a CoA from a supplier, line by line.", to: "/guides/read-certificate-of-analysis-medicines", k: "Quality" },
  { t: "Check WHO-GMP status", b: "How to check a manufacturing site's status yourself.", to: "/guides/check-who-gmp-status-india", k: "Quality" },
  { t: "Purchase enquiry template", b: "A ready structure for a clear pharmaceutical enquiry.", to: "/guides/pharmaceutical-purchase-enquiry-template", k: "Business" },
];

export function useCatalogueFacts() {
  const all = useQuery({ queryKey: ["dir-total"], queryFn: () => api.get<Envelope<Product[]>>("/api/v1/products?pageSize=1"), staleTime: 600_000 });
  const photo = useQuery({ queryKey: ["dir-photo-total"], queryFn: () => api.get<Envelope<Product[]>>("/api/v1/products?photo=1&pageSize=1"), staleTime: 600_000 });
  const makers = useQuery({ queryKey: ["manufacturers"], queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"), staleTime: 600_000 });
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api.get<Envelope<Category[]>>("/api/v1/categories"), staleTime: 300_000 });
  const total = all.data?.meta?.totalItems;
  const withPhoto = photo.data?.meta?.totalItems;
  return { total, withPhoto, makers: makers.data?.data ?? [], categories: cats.data?.data ?? [] };
}

export function useCategoryPacks(slug: string, n = 4) {
  const q = useQuery({
    queryKey: ["dir-cat-packs", slug],
    queryFn: () => api.get<Envelope<Product[]>>(`/api/v1/products?category=${encodeURIComponent(slug)}&photo=1&sort=name_asc&pageSize=24`),
    staleTime: 600_000,
  });
  const seen = new Set<string>();
  return (q.data?.data ?? [])
    .filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p) && !/\b(inj|injection)\b/i.test(p.name))
    .filter((p) => { const k = (p.genericName ?? p.name).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, n);
}

/** The 23 packs checked for the home page (see CatalogueWallHero): genuine
 *  manufacturer photos, active listings, everyday medicine groups only. */
export function usePhotoPacks(n = 23) {
  const { products } = useProductsBySlug(CURATED);
  return products.filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p)).slice(0, n);
}
const CURATED = [...WALL_B, ...WALL_A];

export function useQuickSearches() {
  const navigate = useNavigate();
  const history = useSearchHistory();
  const items = history.items.length > 0 ? history.items.slice(0, 4) : SEARCH_SUGGESTIONS.slice(0, 4);
  return { label: history.items.length > 0 ? "Search again:" : "Popular:", items, go: (q: string) => navigate(`/products?q=${encodeURIComponent(q)}`) };
}

export function useContact() {
  const cfg = useSupportConfig();
  const wa = cfg.data?.channels.find((c) => c.key === "whatsapp");
  const mail = cfg.data?.channels.find((c) => c.key === "email");
  return {
    whatsapp: wa ? channelHref(wa, "Hello OneTrueDose, I would like help with a medicine enquiry.") : null,
    email: mail ? channelHref(mail, "") : CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}` : null,
    emailAddress: mail?.address ?? CONTACT_EMAIL ?? null,
    aiEnabled: !(cfg.data && !cfg.data.enabled),
    openAssistant: () => window.dispatchEvent(new CustomEvent(OPEN_SUPPORT)),
    openHuman: () => window.dispatchEvent(new CustomEvent(OPEN_SUPPORT, { detail: "human" })),
  };
}

export function fmt(n?: number) {
  return typeof n === "number" ? n.toLocaleString("en-IN") : "…";
}

/** A Pexels photograph from /img/photos (licences: docs/design/onetruedose-image-licences.md). */
export function Pic({ name, w, sizes, alt, mob, mobW = [480, 800, 1200], className = "", eager = false, ratio = [4, 3] }: { name: string; w: number[]; sizes: string; alt: string; mob?: string; mobW?: number[]; className?: string; eager?: boolean; ratio?: [number, number] }) {
  const set = (n: string, ws: number[]) => ws.map((x) => `/img/photos/${n}-${x}.webp ${x}w`).join(", ");
  const first = mob ?? name;
  const ws = mob ? mobW : w;
  return (
    <picture>
      {mob && <source media="(min-width: 1024px)" srcSet={set(name, w)} sizes={sizes} />}
      <img
        src={`/img/photos/${first}-${ws.includes(800) ? 800 : ws[0]}.webp`}
        srcSet={set(first, ws)}
        sizes={mob ? "100vw" : sizes}
        width={ratio[0] * 200}
        height={ratio[1] * 200}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        className={`h-full w-full object-cover ${className}`}
      />
    </picture>
  );
}
