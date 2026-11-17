import { useEffect, useId, useRef, useState } from "react";
import { Check, Globe, X } from "lucide-react";
import { useMarket } from "../hooks/useMarket";

// Lets the customer see and change the country they shop in. Only LIVE
// markets are listed: a country appears here once we can legally sell and
// deliver there, never before.
export default function CountrySelector({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const { market, liveMarkets, chooseCountry, t } = useMarket();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("button")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onClick(e: MouseEvent) {
      if (!panelRef.current?.contains(e.target as Node) && !buttonRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const text = tone === "light" ? "text-ink-300 hover:text-white" : "text-ink-600 hover:text-ink-900";

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium ${text}`}
        title={t("country.change")}
      >
        <Globe size={16} aria-hidden />
        <span>{market.name}</span>
        <span className="opacity-70">· {market.currency}</span>
        <span className="sr-only">— {t("country.change")}</span>
      </button>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          className="absolute bottom-full z-50 mb-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-ink-200 bg-white p-4 text-ink-800 shadow-xl sm:bottom-auto sm:top-full sm:mb-0 sm:mt-2 start-0"
        >
          <div className="flex items-center justify-between">
            <h2 id={titleId} className="text-sm font-semibold text-ink-900">
              {t("country.dialogTitle")}
            </h2>
            <button type="button" className="icon-btn h-8 w-8" onClick={() => setOpen(false)} aria-label={t("country.close")}>
              <X size={16} aria-hidden />
            </button>
          </div>
          <ul className="mt-3 space-y-1">
            {liveMarkets.map((m) => (
              <li key={m.code}>
                <button
                  type="button"
                  aria-current={m.code === market.code || undefined}
                  onClick={async () => {
                    await chooseCountry(m.code);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-start text-sm hover:bg-ink-50 aria-[current]:bg-brand-50"
                >
                  <span>
                    <span className="font-medium">{m.name}</span>
                    <span className="block text-xs text-ink-500">{t("country.prices", { currency: m.currency })}</span>
                  </span>
                  {m.code === market.code && <Check size={16} className="text-brand-700" aria-label={t("country.current")} />}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-ink-500">{t("country.onlyLegal")}</p>
        </div>
      )}
    </div>
  );
}
