import { SearchX } from "lucide-react";
import { Link } from "react-router-dom";
import { useNoIndex } from "../lib/seo";
import SearchBox from "./SearchBox";

export default function NotFound() {
  useNoIndex();
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center sm:py-20">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <SearchX size={26} aria-hidden />
      </span>
      <h1 className="font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">We couldn't find that page</h1>
      <p className="mt-2 text-ink-600">The link may be old, or the page may have moved. Search for the medicine instead:</p>
      <div className="mt-6 text-left">
        <SearchBox variant="hero" />
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn btn-primary">Go to home</Link>
        <Link to="/products" className="btn btn-secondary">Browse products</Link>
      </div>
    </div>
  );
}
