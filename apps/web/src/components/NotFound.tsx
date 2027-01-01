import { SearchX } from "lucide-react";
import { Link } from "react-router-dom";
import { useNoIndex } from "../lib/seo";

export default function NotFound() {
  useNoIndex();
  return (
    <div className="max-w-xl mx-auto px-4 py-20 text-center">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
        <SearchX size={26} />
      </span>
      <h1 className="text-2xl font-bold text-ink-900">We couldn't find that page</h1>
      <p className="mt-2 text-ink-500">The link may be old, or the page may have moved.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link to="/" className="btn btn-primary">Go to home</Link>
        <Link to="/products" className="btn btn-secondary">Browse products</Link>
      </div>
    </div>
  );
}
