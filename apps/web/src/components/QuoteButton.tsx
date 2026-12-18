import { Link } from "react-router-dom";
import { Check, ClipboardList, MessageSquareText } from "lucide-react";
import type { Product } from "../types";
import { titleCase } from "../lib/categories";
import { MAX_QUOTE_LINES, quoteList, useQuoteList } from "../lib/quote";
import { useToast } from "./Toast";

// The action for a product that is quoted rather than sold on the site. Every
// product is quotable; the plain enquiry link stays only as a fallback.
export default function QuoteButton({ product, className = "btn-sm w-full" }: { product: Product; className?: string }) {
  const toast = useToast();
  const listed = useQuoteList().some((l) => l.slug === product.slug);
  const name = titleCase(product.name);
  if (!product.quotable) {
    return (
      <Link to={`/enquiry?product=${encodeURIComponent(product.slug)}`} className={`btn btn-secondary ${className}`} aria-label={`Enquire about ${name}`}>
        <MessageSquareText size={15} aria-hidden /> Enquire
      </Link>
    );
  }
  if (listed) {
    return (
      <Link to="/quote" className={`btn btn-soft ${className}`} aria-label={`${name} is in your quote list. View list`}>
        <Check size={15} aria-hidden /> In list · View
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={`btn btn-primary ${className}`}
      aria-label={`Add ${name} to quote list`}
      onClick={() =>
        quoteList.add(product)
          ? toast({ tone: "success", title: "Added to quote list", action: { label: "View list", to: "/quote" } })
          : toast({ tone: "error", title: `Your list is full (${MAX_QUOTE_LINES} products). Send it, then start another.` })
      }
    >
      <ClipboardList size={15} aria-hidden /> Add to quote
    </button>
  );
}
