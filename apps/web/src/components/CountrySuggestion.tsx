import { useState } from "react";
import { Info, X } from "lucide-react";
import { useMarket } from "../hooks/useMarket";

const DISMISS_KEY = "otd_suggest_dismissed";

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
}

// Tells a visitor whose browser/network suggests another country which store
// they are looking at. It never switches anything on its own.
export default function CountrySuggestion() {
  const { market, suggestion, preferredCountry, chooseCountry, t } = useMarket();
  const [dismissed, setDismissed] = useState(readDismissed);

  if (!suggestion || suggestion.source === "none" || !suggestion.countryCode) return null;
  if (suggestion.countryCode === market.code) return null;
  if (preferredCountry === market.code) return null; // the customer already chose this store
  if (dismissed === suggestion.countryCode) return null;

  function dismiss() {
    setDismissed(suggestion!.countryCode);
    try {
      localStorage.setItem(DISMISS_KEY, suggestion!.countryCode!);
    } catch {
      // storage unavailable: hidden for this page view only
    }
  }

  const message = suggestion.available
    ? t("suggest.switchTo", { country: suggestion.countryName ?? suggestion.countryCode })
    : suggestion.countryName
      ? t("suggest.notAvailable", { country: suggestion.countryName, market: market.name, currency: market.currency })
      : t("suggest.unknownCountry", { market: market.name, currency: market.currency });

  return (
    <div role="status" className="border-b border-amber-200 bg-amber-50 text-amber-900">
      <div className="page flex items-start gap-3 py-2.5 text-sm">
        <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
        <p className="flex-1 leading-snug">{message}</p>
        {suggestion.available && (
          <button type="button" className="btn btn-sm btn-soft" onClick={() => chooseCountry(suggestion.countryCode!)}>
            {t("suggest.switch")}
          </button>
        )}
        <button type="button" onClick={dismiss} className="icon-btn h-8 w-8 shrink-0" aria-label={t("suggest.dismiss")}>
          <X size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
