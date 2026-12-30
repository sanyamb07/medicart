import { Fragment, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Download, Paperclip, Search, SearchX } from "lucide-react";
import { api, ApiError, type Envelope } from "../../lib/api";
import { ENQUIRY_STATUS_LABELS, type Enquiry, type EnquiryStatus } from "../../types";

// Enquiries: every request from the site, from NEW to a confirmed sale. A
// sale (WON) is only ever recorded here by a person; sending a quote is not a
// sale. Status changes are logged with who made them.

const STATUS_STYLE: Record<EnquiryStatus, string> = {
  NEW: "bg-slate-100 text-slate-700",
  UNDER_REVIEW: "bg-blue-50 text-blue-700",
  QUOTE_PREPARED: "bg-indigo-50 text-indigo-700",
  QUOTE_SENT: "bg-purple-50 text-purple-700",
  WON: "bg-green-50 text-green-700",
  LOST: "bg-red-50 text-red-700",
  NO_RESPONSE: "bg-amber-50 text-amber-800",
  CANCELLED: "bg-slate-100 text-slate-500",
};

const SOURCES: { value: string; label: string }[] = [
  { value: "search", label: "Search / quote list" },
  { value: "ai_text", label: "AI: typed" },
  { value: "ai_voice", label: "AI: microphone" },
  { value: "ai_photo", label: "AI: photo" },
  { value: "OTHER", label: "WhatsApp button" },
  { value: "WEB_FORM", label: "Website form" },
  { value: "AI_CHAT", label: "AI chat" },
];
const sourceLabel = (r: Enquiry) =>
  SOURCES.find((s) => s.value === r.inputSource)?.label ?? SOURCES.find((s) => s.value === r.channel)?.label ?? r.channel;

const COUNTRIES = ["IN", "US", "GB", "SG", "AU"];
const CURRENCIES = ["INR", "USD", "GBP", "SGD", "AUD", "EUR"];
const currencyFor = (country: string | null) => ({ IN: "INR", US: "USD", GB: "GBP", SG: "SGD", AU: "AUD" })[country ?? ""] ?? "USD";
const LOST_REASONS = ["Price too high", "Not available", "Bought elsewhere", "Needs prescription / licence", "Can't ship to country", "Changed mind"];

type Filters = { q: string; status: string; country: string; source: string; from: string; to: string };
const NO_FILTERS: Filters = { q: "", status: "", country: "", source: "", from: "", to: "" };

export default function AdminEnquiries() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Filters>(NO_FILTERS);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [editing, setEditing] = useState<string | null>(null);

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => v && p.set(k, v));
    return p.toString();
  }, [filters]);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["enquiries", qs],
    queryFn: () => api.get<Envelope<Enquiry[]>>(`/api/v1/admin/enquiries${qs ? `?${qs}` : ""}`),
    retry: false,
  });
  const rows = data?.data ?? [];

  const update = useMutation({
    mutationFn: (v: { id: string; body: Record<string, unknown> }) => api.put<Envelope<Enquiry>>(`/api/v1/admin/enquiries/${v.id}`, v.body),
    onSuccess: (_, v) => {
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ["enquiries"] });
      void qc.invalidateQueries({ queryKey: ["enquiry-events", v.id] });
    },
  });

  if (isError && error instanceof ApiError && error.status === 401) {
    navigate("/admin");
    return null;
  }

  const counts = rows.reduce<Partial<Record<EnquiryStatus, number>>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
  const setF = (k: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const next = { ...draft, [k]: e.target.value };
    setDraft(next);
    if (k !== "q") setFilters(next); // selects and dates apply at once; search on Enter
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Enquiries</h1>
          <p className="text-sm text-slate-500">Every request, from new to a confirmed sale. Tap a phone number to open the WhatsApp chat.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => downloadCsv(rows)}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download size={15} aria-hidden /> Export CSV
          </button>
          <Link to="/admin/insights" className="text-sm font-medium text-brand-600 hover:underline">Insights</Link>
          <Link to="/admin/support" className="text-sm font-medium text-brand-600 hover:underline">Support</Link>
          <Link to="/admin/business-enquiries" className="text-sm font-medium text-brand-600 hover:underline">Business enquiries</Link>
          <Link to="/admin/whatsapp" className="text-sm font-medium text-brand-600 hover:underline">WhatsApp</Link>
          <Link to="/admin/catalog" className="text-sm text-slate-400 hover:text-slate-600">Catalog</Link>
          <Link to="/admin/customers" className="text-sm text-slate-400 hover:text-slate-600">Customers</Link>
        </div>
      </div>

      <form
        className="mb-4 grid gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr]"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters(draft);
        }}
      >
        <label className="relative">
          <span className="sr-only">Search enquiries</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
          <input value={draft.q} onChange={setF("q")} className="input pl-9 text-sm" placeholder="Name, phone, email, reference, medicine… (Enter)" />
        </label>
        <select value={draft.status} onChange={setF("status")} className="input text-sm" aria-label="Status">
          <option value="">All statuses</option>
          {Object.entries(ENQUIRY_STATUS_LABELS).map(([code, label]) => (
            <option key={code} value={code}>{label}</option>
          ))}
        </select>
        <select value={draft.country} onChange={setF("country")} className="input text-sm" aria-label="Country">
          <option value="">All countries</option>
          {COUNTRIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={draft.source} onChange={setF("source")} className="input text-sm" aria-label="Source">
          <option value="">All sources</option>
          {SOURCES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <input type="date" value={draft.from} onChange={setF("from")} className="input text-sm" aria-label="From date" />
        <input type="date" value={draft.to} onChange={setF("to")} className="input text-sm" aria-label="To date" />
      </form>

      {rows.length > 0 && (
        <p className="mb-3 flex flex-wrap gap-1.5 text-xs">
          <span className="rounded-full bg-slate-800 px-2 py-0.5 font-medium text-white">{rows.length} shown</span>
          {(Object.keys(ENQUIRY_STATUS_LABELS) as EnquiryStatus[])
            .filter((s) => counts[s])
            .map((s) => (
              <span key={s} className={`rounded-full px-2 py-0.5 font-medium ${STATUS_STYLE[s]}`}>
                {ENQUIRY_STATUS_LABELS[s]} {counts[s]}
              </span>
            ))}
        </p>
      )}

      {isLoading && <p className="text-slate-400">Loading…</p>}
      {isError && !(error instanceof ApiError && error.status === 401) && (
        <p role="alert" className="text-sm text-red-700">{error instanceof ApiError ? error.message : "Couldn't load enquiries."}</p>
      )}

      {data && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Customer</th>
                <th className="px-4 py-2.5 text-left">Request</th>
                <th className="px-4 py-2.5 text-left">Status</th>
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <Fragment key={row.id}>
                  <tr className="align-top hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <span className="block font-medium text-slate-800">{row.fullName ?? row.contactName ?? "Unnamed"}</span>
                      <span className="block text-xs text-slate-400">
                        <Contact row={row} />
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span className="block text-slate-400">
                        {row.quoteReference && <span className="font-mono font-medium text-slate-600">{row.quoteReference}</span>}
                        {row.quoteReference && " · "}
                        {fmtDate(row.createdAt)} · {sourceLabel(row)}
                      </span>
                      <span className="mt-1 block text-slate-700">{row.productsDiscussed.length > 0 ? row.productsDiscussed.join(", ") : row.requestedItems.length ? "" : "—"}</span>
                      {row.requestedItems.length > 0 && (
                        <span className="mt-1 flex items-start gap-1 text-amber-800">
                          <SearchX size={12} className="mt-0.5 shrink-0" aria-hidden />
                          <span>
                            <span className="font-medium">Not in catalogue:</span> {row.requestedItems.join(", ")}
                          </span>
                        </span>
                      )}
                      {row.itemDetails && row.itemDetails.some((d) => d.asWritten || d.method !== "product_page") && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-slate-400">How each medicine was chosen</summary>
                          <ul className="mt-1 space-y-1">
                            {row.itemDetails.map((d, i) => (
                              <li key={i} className="text-slate-700">
                                <span className="font-medium">{d.kind === "catalogue" ? d.product : d.text}</span>{" "}
                                <span className={d.method === "as_written" ? "text-amber-800" : "text-slate-500"}>· {METHOD_LABEL[d.method]}</span>
                                {d.asWritten && <span className="block text-slate-500">Buyer wrote “{d.asWritten}”</span>}
                                {d.history && d.history.length > 0 && <span className="block text-slate-400">Corrected from {d.history.map((h) => `“${h}”`).join(" → ")}</span>}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                      {row.message && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-slate-400">Message</summary>
                          <span className="block whitespace-pre-line text-slate-700">{row.message}</span>
                        </details>
                      )}
                      {row.originalInput && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-slate-400">Buyer's own words</summary>
                          <span className="block whitespace-pre-line text-slate-700">“{row.originalInput}”</span>
                        </details>
                      )}
                      {row.attachmentCount > 0 && <Attachments id={row.id} count={row.attachmentCount} />}
                      {row.notes && <span className="mt-1 block italic text-slate-500">Note: {row.notes}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[row.status]}`}>
                        {ENQUIRY_STATUS_LABELS[row.status] ?? row.status}
                      </span>
                      {row.quoteAmount != null && (
                        <span className="mt-1 block text-xs font-medium text-slate-700">{fmtMoney(row.quoteAmount, row.quoteCurrency)}</span>
                      )}
                      {row.status === "LOST" && row.lostReason && <span className="mt-1 block text-xs text-slate-500">{row.lostReason}</span>}
                      {row.status === "NEW" && (
                        <span className="mt-1 flex items-center gap-1 text-xs text-amber-600">
                          <AlertTriangle size={11} /> Needs review
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setEditing(editing === row.id ? null : row.id)} className="text-xs font-medium text-brand-600 hover:underline">
                        {editing === row.id ? "Close" : "Update"}
                      </button>
                    </td>
                  </tr>
                  {editing === row.id && (
                    <tr className="bg-brand-50/40">
                      <td colSpan={4} className="px-4 py-4">
                        <EditForm
                          row={row}
                          saving={update.isPending}
                          error={update.error instanceof ApiError ? update.error.message : update.error ? "Couldn't save." : ""}
                          onSave={(body) => update.mutate({ id: row.id, body })}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                    {qs ? "No enquiries match these filters." : "No enquiries yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Link to="/" className="mt-6 inline-block text-sm text-slate-400 hover:text-slate-600">
        ← Back to storefront
      </Link>
    </div>
  );
}

const fmtDate = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function fmtMoney(n: number, cur: string | null) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: cur ?? "USD" }).format(n);
  } catch {
    return `${cur ?? ""} ${n}`;
  }
}

// Indian numbers are stored as 10 digits, all others with their country code.
function Contact({ row }: { row: Enquiry }) {
  const digits = (row.mobile ?? row.contactMobile ?? "").replace(/\D/g, "");
  const full = digits.length === 10 && (row.countryCode ?? "IN") === "IN" ? `91${digits}` : digits;
  const rest = [row.contactEmail, row.countryCode].filter(Boolean).join(" · ");
  if (!full && !rest) return <>—</>;
  return (
    <>
      {full && (
        <a href={`https://wa.me/${full}`} target="_blank" rel="noreferrer" className="block text-sm font-medium text-brand-700 hover:underline">
          +{full}
        </a>
      )}
      {rest}
    </>
  );
}

interface StatusEvent {
  fromStatus: EnquiryStatus | null;
  toStatus: EnquiryStatus;
  changedBy: string | null;
  createdAt: string;
}

function EditForm({ row, onSave, saving, error }: { row: Enquiry; onSave: (body: Record<string, unknown>) => void; saving: boolean; error: string }) {
  const [status, setStatus] = useState<EnquiryStatus>(row.status);
  const [notes, setNotes] = useState(row.notes ?? "");
  const [amount, setAmount] = useState(row.quoteAmount != null ? String(row.quoteAmount) : "");
  const [currency, setCurrency] = useState(row.quoteCurrency ?? currencyFor(row.countryCode));
  const [reason, setReason] = useState(row.lostReason ?? "");
  const events = useQuery({
    queryKey: ["enquiry-events", row.id],
    queryFn: () => api.get<Envelope<StatusEvent[]>>(`/api/v1/admin/enquiries/${row.id}/events`),
  });
  const amountNum = amount.trim() === "" ? null : Number(amount);
  const badAmount = amountNum != null && (!Number.isFinite(amountNum) || amountNum < 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as EnquiryStatus)} className="input w-auto text-sm">
            {Object.entries(ENQUIRY_STATUS_LABELS).map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Quote amount</span>
          <span className="flex gap-1">
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="input w-auto text-sm" aria-label="Currency">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input type="number" min={0} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="input w-32 text-sm" placeholder="0.00" />
          </span>
        </label>
        {status === "LOST" && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Why lost</span>
            <input list={`reasons-${row.id}`} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className="input w-56 text-sm" placeholder="Choose or type" />
            <datalist id={`reasons-${row.id}`}>
              {LOST_REASONS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </label>
        )}
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">Notes (internal)</span>
        <textarea value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} className="input min-h-16 w-full text-sm" placeholder="What was quoted, follow-up…" />
      </label>
      {status === "WON" && row.status !== "WON" && (
        <p className="text-xs text-green-800">Mark as won only when the buyer has confirmed and paid or ordered. Sending a quote is not a sale.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={saving || badAmount}
          onClick={() =>
            onSave({
              status,
              notes: notes.trim() || null,
              followUpAt: row.followUpAt,
              quoteAmount: amountNum,
              quoteCurrency: amountNum != null ? currency : null,
              lostReason: status === "LOST" ? reason.trim() || null : null,
            })
          }
          className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {badAmount && <span className="text-xs text-red-700">Enter an amount of 0 or more.</span>}
        {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
      </div>
      <div className="text-xs text-slate-500">
        <span className="font-medium text-slate-600">History: </span>
        received {fmtDate(row.createdAt)}
        {row.reviewedAt && ` · reviewed ${fmtDate(row.reviewedAt)}`}
        {row.quotedAt && ` · quote sent ${fmtDate(row.quotedAt)}`}
        {row.wonAt && ` · won ${fmtDate(row.wonAt)}`}
        {row.closedAt && !row.wonAt && ` · closed ${fmtDate(row.closedAt)}`}
        {(events.data?.data ?? []).map((e, i) => (
          <span key={i} className="block">
            {fmtDate(e.createdAt)}: {e.fromStatus ? ENQUIRY_STATUS_LABELS[e.fromStatus] ?? e.fromStatus : "—"} → {ENQUIRY_STATUS_LABELS[e.toStatus] ?? e.toStatus}
            {e.changedBy && ` by ${e.changedBy}`}
          </span>
        ))}
      </div>
    </div>
  );
}

// The rows on screen (with the filters applied) as a spreadsheet. It holds
// buyers' contact details: keep the file private.
const METHOD_LABEL: Record<string, string> = {
  exact: "matched exactly to what they wrote",
  selected: "selected by the buyer",
  product_page: "added from a product page",
  as_written: "not in catalogue, sent as written",
};

// Prescriptions attached by the buyer. Each link is signed and expires in a
// few minutes; it is fetched only when staff ask for it.
function Attachments({ id, count }: { id: string; count: number }) {
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["enquiry-attachments", id],
    queryFn: () => api.get<Envelope<{ id: string; name: string | null; contentType: string; size: number; url: string }[]>>(`/api/v1/admin/enquiries/${id}/attachments`),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <span className="mt-1 block">
      {!open ? (
        <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline" onClick={() => setOpen(true)}>
          <Paperclip size={12} aria-hidden /> {count === 1 ? "Prescription attached" : `${count} prescriptions attached`} · view
        </button>
      ) : isLoading ? (
        <span className="text-xs text-slate-500">Getting a secure link…</span>
      ) : isError ? (
        <button type="button" className="text-xs text-red-700 underline" onClick={() => void refetch()}>
          Couldn't get the files. Try again
        </button>
      ) : (
        <span className="flex flex-wrap gap-2">
          {(data?.data ?? []).map((a, i) => (
            <a
              key={a.id}
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
              onClick={() => setTimeout(() => void refetch(), 1000)}
            >
              <Paperclip size={12} aria-hidden /> {a.name || `Prescription ${i + 1}`} ({a.contentType === "application/pdf" ? "PDF" : "image"})
            </a>
          ))}
          <span className="text-[11px] text-slate-400">Links expire in a few minutes.</span>
        </span>
      )}
    </span>
  );
}

function downloadCsv(rows: Enquiry[]) {
  const head = ["Reference", "Received", "Status", "Name", "Phone", "Email", "Country", "Source", "Products", "Not in catalogue",
    "Quote amount", "Currency", "Quote sent", "Won", "Closed", "Lost reason", "Notes"];
  const cell = (v: unknown) => {
    const s = v == null ? "" : String(v);
    // Quote, and stop spreadsheet formulas (=, +, -, @) from running.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = rows.map((r) =>
    [r.quoteReference, r.createdAt, r.status, r.fullName ?? r.contactName, r.mobile ?? r.contactMobile, r.contactEmail, r.countryCode, sourceLabel(r),
      r.productsDiscussed.join("; "), r.requestedItems.join("; "), r.quoteAmount, r.quoteCurrency, r.quotedAt, r.wonAt, r.closedAt, r.lostReason, r.notes]
      .map(cell)
      .join(","),
  );
  const blob = new Blob([`\uFEFF${[head.map(cell).join(","), ...lines].join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
