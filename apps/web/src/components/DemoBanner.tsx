import { Info } from "lucide-react";
import { Link } from "react-router-dom";
import { CATALOGUE_NOTICE_SHORT, CATALOGUE_ONLY, ENQUIRY_PITCH, QUOTES_ONLY } from "../lib/features";

// Persistent, honest reminder that the catalogue is demonstration data and
// payments/WhatsApp run in sandbox mode — never let a demo look like a real
// pharmacy with real stock. Kept to one slim line so it informs without
// pushing the store below the fold.
export default function DemoBanner() {
  if (CATALOGUE_ONLY) {
    return (
      <div className="border-b border-ink-200 bg-ink-100 text-xs text-ink-600">
        <div className="page flex items-center justify-center gap-2 py-2 text-center">
          <Info size={13} className="shrink-0 text-ink-500" aria-hidden />
          <p>
            <strong className="font-semibold text-ink-800">{CATALOGUE_NOTICE_SHORT}</strong>{" "}
            <Link to="/enquiry" className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800">
              {QUOTES_ONLY ? ENQUIRY_PITCH : "Questions? Send an enquiry."}
            </Link>
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="bg-ink-900 text-ink-200 text-xs">
      <div className="page flex items-center justify-center gap-2 py-1.5 text-center">
        <Info size={13} className="shrink-0 text-rx-200" aria-hidden />
        <p>
          <strong className="font-semibold text-white">Demo store.</strong> Sample products and prices; payments and
          WhatsApp run in test mode, so no real orders are fulfilled.
        </p>
      </div>
    </div>
  );
}
