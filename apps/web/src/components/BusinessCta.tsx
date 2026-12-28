import { Building2 } from "lucide-react";
import { Link } from "react-router-dom";

// The way from a page to the business enquiry form. `products` is written into
// the form's product box; it travels with the click, not in the address.
export default function BusinessCta({ heading, products, children }: { heading: string; products?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 rounded-2xl border border-brand-200 bg-brand-50 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-900">
        <Building2 size={20} className="shrink-0 text-brand-700" aria-hidden /> {heading}
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-700">{children}</p>
      <Link to="/business-enquiry" state={products ? { products } : undefined} className="btn btn-primary mt-4">
        Send a business enquiry
      </Link>
    </section>
  );
}
