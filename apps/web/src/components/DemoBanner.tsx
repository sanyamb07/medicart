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
      // OneTrueDose: the deep emerald band that opens every page (the footer
      // closes it in the same colour).
      <div className={`text-xs ${QUOTES_ONLY ? "bg-brand-900 text-brand-100" : "border-b border-ink-200 bg-ink-100 text-ink-600"}`}>
        <div className="page flex items-center justify-center gap-2 py-2 text-center">
          <Info size={13} className={`shrink-0 ${QUOTES_ONLY ? "text-accent-300" : "text-ink-500"}`} aria-hidden />
          <p>
            <strong className={`font-semibold ${QUOTES_ONLY ? "text-white" : "text-ink-800"}`}>{CATALOGUE_NOTICE_SHORT}</strong>{" "}
            <Link
              to="/enquiry"
              className={`font-medium underline underline-offset-2 ${QUOTES_ONLY ? "text-accent-200 decoration-accent-400/60 hover:text-white" : "text-brand-700 hover:text-brand-800"}`}
            >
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
