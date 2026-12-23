// A medicine name box with catalogue suggestions (GET /api/v1/ai/match).
// Suggestions are possible matches only: nothing is added until the buyer
// selects one (click, tap, or arrow keys + Enter). Pressing Enter or the
// button without selecting sends exactly what was typed. Searching waits for
// a pause in typing, starts at three letters (a number or two Devanagari
// letters also count), and drops answers that are no longer wanted.
import { useQuery } from "@tanstack/react-query";
import { Loader2, Plus, SearchX } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { api, type Envelope } from "../lib/api";
import { RX_TAG } from "../lib/features";
import { titleCase } from "../lib/categories";
import type { Product } from "../types";
import { meaningful } from "../lib/meaningful";

interface Candidate {
  product: Product;
  method: string;
  confidence: number;
}
interface Candidates {
  query: string;
  state: "incomplete" | "exact" | "choose" | "none";
  items: Candidate[];
  didYouMean: { name: string; slug: string }[];
  note?: string;
}

type Row = { kind: "product"; product: Product } | { kind: "spelling"; name: string; slug: string };

export function MedicineAutocomplete({
  id,
  placeholder,
  ariaLabel,
  submitLabel = "Add",
  busy = false,
  maxLength = 120,
  suggestFor = (t) => t,
  onSelect,
  onSubmit,
  size = "md",
}: {
  id?: string;
  placeholder: string;
  ariaLabel: string;
  submitLabel?: string;
  busy?: boolean;
  maxLength?: number;
  /** The part of the text to look up, or "" for none (e.g. a list command). */
  suggestFor?: (text: string) => string;
  onSelect: (p: Product, typed: string) => void;
  onSubmit: (text: string) => void;
  size?: "sm" | "md";
}) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Enter picks a suggestion only when the buyer moved to it with the arrow
  // keys; a row that happens to sit under the mouse is never chosen by Enter.
  const [byKeyboard, setByKeyboard] = useState(false);
  const [picking, setPicking] = useState(false);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(suggestFor(q).trim()), 250);
    return () => clearTimeout(t);
  }, [q, suggestFor]);
  const want = meaningful(debounced);
  const { data, isFetching, isError } = useQuery({
    queryKey: ["ai-match", debounced],
    queryFn: ({ signal }) => api.get<Envelope<Candidates>>(`/api/v1/ai/match?q=${encodeURIComponent(debounced)}`, signal),
    enabled: want,
    staleTime: 60_000,
    retry: 0,
  });
  const res = want && data?.data.query === debounced ? data.data : undefined;
  const rows: Row[] = res
    ? res.items.length
      ? res.items.map((c) => ({ kind: "product", product: c.product }))
      : res.didYouMean.map((s) => ({ kind: "spelling", ...s }))
    : [];
  useEffect(() => {
    setActive(-1);
    setByKeyboard(false);
  }, [debounced]);

  const reset = () => {
    setQ("");
    setDebounced("");
    setActive(-1);
    setByKeyboard(false);
    setOpen(false);
  };
  const select = async (r: Row) => {
    const typed = q.trim();
    if (r.kind === "product") {
      onSelect(r.product, typed);
      reset();
      return;
    }
    setPicking(true);
    try {
      const p = (await api.get<Envelope<Product[]>>(`/api/v1/products?slugs=${encodeURIComponent(r.slug)}`)).data[0];
      if (p) {
        onSelect(p, typed);
        reset();
      }
    } finally {
      setPicking(false);
    }
  };
  const submit = () => {
    if (!q.trim() || busy) return;
    onSubmit(q.trim());
    reset();
  };

  const showPanel = open && want && suggestFor(q).trim() !== "";
  const h = size === "sm" ? "h-10" : "h-11";
  return (
    <div className="relative">
      <div className="flex gap-2">
        <input
          ref={inputRef}
          id={id}
          className={`input ${h} min-w-0 flex-1`}
          maxLength={maxLength}
          placeholder={placeholder}
          value={q}
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={byKeyboard && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setByKeyboard(false);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && rows.length) {
              e.preventDefault();
              setOpen(true);
              setByKeyboard(true);
              setActive((i) => Math.min(i + 1, rows.length - 1));
            } else if (e.key === "ArrowUp" && rows.length) {
              e.preventDefault();
              setByKeyboard(true);
              setActive((i) => Math.max(i - 1, -1));
            } else if (e.key === "Escape") {
              setOpen(false);
              setActive(-1);
            } else if (e.key === "Enter") {
              e.preventDefault();
              // Only a suggestion the buyer moved to is chosen; otherwise
              // what they typed is used as it is.
              if (showPanel && byKeyboard && active >= 0 && rows[active]) void select(rows[active]);
              else submit();
            }
          }}
        />
        <button type="button" className={`btn btn-secondary ${size === "sm" ? "btn-sm" : ""} ${h}`} disabled={busy || !q.trim()} onMouseDown={(e) => e.preventDefault()} onClick={submit}>
          <Plus size={16} aria-hidden /> {submitLabel}
        </button>
      </div>
      {showPanel && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-pop animate-pop-in" onMouseDown={(e) => e.preventDefault()}>
          {!res && isFetching ? (
            <p className="flex items-center gap-2 px-4 py-3 text-sm text-ink-500" role="status">
              <Loader2 size={15} className="animate-spin" aria-hidden /> Looking in the catalogue…
            </p>
          ) : isError && !res ? (
            <p className="px-4 py-3 text-sm text-ink-600" role="status">
              Suggestions aren't available right now. Press {submitLabel} to use what you typed.
            </p>
          ) : res && rows.length > 0 ? (
            <>
              <p className="flex items-center justify-between px-4 pb-1 pt-2.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
                <span>{res.items.length ? "Possible matches" : "Did you mean"}</span>
                <span className="normal-case tracking-normal font-normal">Not selected yet</span>
              </p>
              <ul id={listId} role="listbox" aria-label="Possible matches" className="max-h-72 overflow-y-auto pb-1.5">
                {rows.map((r, i) => (
                  <li
                    key={r.kind === "product" ? r.product.slug : r.slug}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    className={`mx-1.5 flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 ${i === active ? "bg-brand-50" : "hover:bg-ink-50"}`}
                    onMouseEnter={() => {
                      setActive(i);
                      setByKeyboard(false);
                    }}
                    onClick={() => void select(r)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink-900">{titleCase(r.kind === "product" ? r.product.name : r.name)}</span>
                      {r.kind === "product" && (
                        <span className="block truncate text-xs text-ink-500">
                          {[r.product.strength, r.product.dosageForm?.toLowerCase(), r.product.manufacturer].filter(Boolean).join(" · ")}
                          {r.product.requiresPrescription && <span className="ml-1.5 font-medium text-rx-700">{RX_TAG}</span>}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-brand-700">{picking && i === active ? "…" : "Select"}</span>
                  </li>
                ))}
              </ul>
              {res.note && res.state !== "exact" && <p className="border-t border-ink-100 px-4 py-2 text-xs text-ink-500">{res.note}</p>}
            </>
          ) : res ? (
            <p className="flex items-start gap-2 px-4 py-3 text-sm text-ink-600" role="status">
              <SearchX size={15} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                {res.state === "incomplete" ? "Keep typing: that's too short to look up." : res.note || "No catalogue match."} Press {submitLabel} to keep “{q.trim()}” as written.
              </span>
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
