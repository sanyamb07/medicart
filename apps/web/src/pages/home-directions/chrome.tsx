import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, type Envelope } from "../../lib/api";
import type { Category } from "../../types";
import { categoryPath } from "../../lib/paths";
import { CATALOGUE_NOTICE_LONG } from "../../lib/features";
import Logo from "../../components/Logo";
import { SMALL, useContact } from "./shared";

// Design review only. Each direction swaps the colour tokens (the header and
// every page follow) and draws its own footer in place of the site footer.

export function useDirectionChrome(palette: string) {
  useEffect(() => {
    const el = document.documentElement;
    const before = el.dataset.palette;
    el.dataset.palette = palette;
    el.dataset.ownFooter = "1";
    return () => {
      if (before) el.dataset.palette = before; else delete el.dataset.palette;
      delete el.dataset.ownFooter;
    };
  }, [palette]);
}

const COLS = (cats: Category[]) => [
  { t: "Catalogue", l: [...cats.slice(0, 5).map((c) => [c.name, categoryPath(c.slug)]), ["All medicines", "/products"], ["Manufacturers", "/manufacturers"], ["Active ingredients", "/ingredients"]] },
  { t: "Enquire", l: [["Business enquiry", "/business-enquiry"], ["Your list", "/quote"], ["Enquire from India", "/quote?country=IN"], ["Your enquiries", "/enquiry-status"], ["Procurement from India", "/wholesale-medicine-procurement"]] },
  { t: "Learn", l: [["Buyer guides", "/guides"], ["Suppliers in India", "/pharmaceutical-suppliers-india"], ["Generic medicines", "/source-generic-medicines-india"], ["Trust & safety", "/trust"], ["Report a concern", "/trust#report"]] },
  { t: "Company", l: [["About OneTrueDose", "/about"], ["For businesses", "/businesses"], ["Privacy", "/privacy"]] },
];

export function DirectionFooter({ tone }: { tone: "index" | "wall" | "atelier" | "pharmacy" }) {
  const { data } = useQuery({ queryKey: ["categories"], queryFn: () => api.get<Envelope<Category[]>>("/api/v1/categories"), staleTime: 300_000 });
  const c = useContact();
  const dark = tone !== "index";
  const bg = tone === "index" ? "bg-white text-ink-700 border-t border-ink-900" : tone === "wall" || tone === "pharmacy" ? "bg-brand-950 text-brand-100" : "bg-brand-900 text-white/80";
  const head = dark ? "text-white" : "text-ink-900";
  const link = dark ? "hover:text-white" : "hover:text-brand-700";
  return (
    <footer className={`${bg} pb-24 md:pb-0`} aria-label="Site">
      <div className="page grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Logo tone={dark ? "light" : "dark"} />
          <p className="mt-4 max-w-sm text-sm leading-relaxed">
            A sourcing platform for licensed pharmacies, distributors, importers and healthcare businesses: search medicines marketed in India by brand or composition and request a quotation from a licensed supplier.
          </p>
          <ul className="mt-6 space-y-1.5 text-sm">
            {c.whatsapp && <li><a className={`underline-offset-4 hover:underline ${head}`} href={c.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp the team</a></li>}
            {c.emailAddress && c.email && <li><a className={`break-all underline-offset-4 hover:underline ${head}`} href={c.email}>{c.emailAddress}</a></li>}
            {c.aiEnabled && <li><button type="button" onClick={c.openAssistant} className={`underline-offset-4 hover:underline ${head}`}>Ask OneTrueDose AI</button></li>}
          </ul>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
          {COLS(data?.data ?? []).map((col) => (
            <div key={col.t}>
              <p className={`text-sm font-semibold ${head}`}>{col.t}</p>
              <ul className="mt-2 space-y-1 text-sm">
                {col.l.map(([label, to]) => <li key={to}><Link to={to} className={`inline-block py-1 transition-colors ${link}`}>{label}</Link></li>)}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className={`border-t ${dark ? "border-white/10" : "border-ink-200"}`}>
        <div className="page grid gap-3 py-6 text-[12px] leading-relaxed lg:grid-cols-2 lg:gap-10">
          <p>{SMALL}</p>
          <p>{CATALOGUE_NOTICE_LONG}</p>
        </div>
      </div>
    </footer>
  );
}
