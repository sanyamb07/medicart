import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type Envelope } from "../../lib/api";
import { COUNTRIES } from "../../lib/countries";

// WhatsApp contacts to follow up. Staff add each one by hand: the WhatsApp
// Business app does not pass chats on. The API refuses a quotation step until
// the company has been marked Verified.

interface Contact {
  id: string;
  reference: string;
  category: "business" | "individual";
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  country: string;
  source: string;
  enquiryReference: string;
  status: string;
  assignedTo: string;
  assignedName: string;
  nextAction: string;
  nextActionOn: string;
  notes: string;
  receivedAt: string;
  repliedAt: string | null;
  verifiedAt: string | null;
  optedOutAt: string | null;
}

const STATUS: Record<string, string> = {
  NEW: "New",
  ACKNOWLEDGED: "Acknowledged",
  UNDER_REVIEW: "Under review",
  VERIFICATION_PENDING: "Checking company",
  VERIFIED: "Company verified",
  QUOTATION_PENDING: "Preparing quotation",
  QUOTATION_SENT: "Quotation sent",
  FOLLOW_UP: "Follow up",
  COMPLETED: "Completed",
  CLOSED: "Closed",
};
const BUSINESS_ONLY = ["VERIFICATION_PENDING", "VERIFIED", "QUOTATION_PENDING", "QUOTATION_SENT"];
const SOURCE: Record<string, string> = {
  website: "Website",
  instagram: "Instagram",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  qr_code: "QR code",
  search: "Search engine",
  referral: "Someone told them",
  other: "Other",
  unknown: "Not known",
};
const CLICKS: Record<string, string> = { business: "Business help", individual: "Website help", general: "Assistant and other links", product: "Product button" };
const country = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;
const day = (s: string) => new Date(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
/** An ISO time as the value of a datetime-local box, in the reader's own time. */
const local = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export default function AdminWhatsApp() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [open, setOpen] = useState("");
  const q = useQuery({
    queryKey: ["whatsapp-contacts", status, category],
    queryFn: () => api.get<Envelope<Contact[]>>(`/api/v1/admin/whatsapp-contacts?status=${status}&category=${category}`).then((r) => r.data),
    retry: false,
  });
  if (q.isError && q.error instanceof ApiError && q.error.status === 401) navigate("/admin");
  const rows = q.data ?? [];
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="text-lg font-bold text-slate-900">WhatsApp contacts</h1>
          <p className="text-sm text-slate-600">
            Add people who write on WhatsApp and need a follow-up. Don't copy the chat, medicines, prescriptions or health details here: ask for the
            website form and note its reference.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/admin/enquiries" className="text-sm font-medium text-brand-600 hover:underline">Enquiries</Link>
          <Link to="/admin/business-enquiries" className="text-sm font-medium text-brand-600 hover:underline">Business enquiries</Link>
        </div>
      </div>
      <MonthReport />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select aria-label="Show status" className="input h-9 w-auto text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Every status</option>
          {Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select aria-label="Show type" className="input h-9 w-auto text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Businesses and individuals</option>
          <option value="business">Businesses</option>
          <option value="individual">Individuals</option>
        </select>
        <button type="button" className="btn btn-primary btn-sm ml-auto" onClick={() => setOpen(open === "new" ? "" : "new")}>Add a contact</button>
      </div>
      {open === "new" && <div className="mb-4 rounded-2xl border border-brand-300 bg-white p-4"><Editor onDone={() => setOpen("")} /></div>}
      {q.isLoading ? (
        <p className="text-sm text-slate-600">Loading…</p>
      ) : q.isError ? (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{q.error instanceof Error ? q.error.message : "Could not load."}</p>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">No WhatsApp contacts{status || category ? " match" : " yet"}.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((c) => (
            <li key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-slate-900">
                    {c.companyName || c.contactName} <span className="ml-1 font-mono text-xs font-normal text-slate-600">{c.reference}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    {c.category === "business" ? "Business" : "Individual"} · {country(c.country)} · {SOURCE[c.source]} · {day(c.receivedAt)}
                    {c.assignedName && ` · ${c.assignedName}`}
                    {c.enquiryReference && ` · ${c.enquiryReference}`}
                  </p>
                  {c.nextAction && <p className="mt-1 text-sm text-slate-800">Next: {c.nextAction}{c.nextActionOn && ` (${day(c.nextActionOn)})`}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {c.optedOutAt && <span className="rounded-md bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Do not message</span>}
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{STATUS[c.status]}</span>
                  <button type="button" className="text-sm font-medium text-brand-700 hover:underline" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? "" : c.id)}>
                    {open === c.id ? "Close" : "Edit"}
                  </button>
                </div>
              </div>
              {open === c.id && <div className="mt-3 border-t border-slate-100 pt-3"><Editor contact={c} onDone={() => setOpen("")} /></div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Editor({ contact, onDone }: { contact?: Contact; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState(() => ({
    category: contact?.category ?? "business",
    companyName: contact?.companyName ?? "",
    contactName: contact?.contactName ?? "",
    phone: contact?.phone ?? "",
    email: contact?.email ?? "",
    country: contact?.country ?? "",
    source: contact?.source ?? "unknown",
    enquiryReference: contact?.enquiryReference ?? "",
    status: contact?.status ?? "NEW",
    assignedTo: contact?.assignedTo ?? "",
    nextAction: contact?.nextAction ?? "",
    nextActionOn: contact?.nextActionOn ?? "",
    notes: contact?.notes ?? "",
    receivedAt: local(contact?.receivedAt ?? new Date().toISOString()),
    repliedAt: local(contact?.repliedAt ?? null),
    optedOut: !!contact?.optedOutAt,
  }));
  const team = useQuery({
    queryKey: ["whatsapp-team"],
    queryFn: () => api.get<Envelope<{ id: string; name: string }[]>>("/api/v1/admin/whatsapp-contacts/team").then((r) => r.data),
  });
  const save = useMutation({
    mutationFn: () => {
      // An untouched time keeps its seconds; the box only shows minutes.
      const time = (box: string, was?: string | null) => (box === local(was ?? null) && was ? was : new Date(box).toISOString());
      const body = { ...f, receivedAt: time(f.receivedAt, contact?.receivedAt), repliedAt: f.repliedAt ? time(f.repliedAt, contact?.repliedAt) : null };
      return contact ? api.put(`/api/v1/admin/whatsapp-contacts/${contact.id}`, body) : api.post("/api/v1/admin/whatsapp-contacts", body);
    },
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["whatsapp-contacts"] }), qc.invalidateQueries({ queryKey: ["whatsapp-report"] })]);
      onDone();
    },
  });
  const errors = save.error instanceof ApiError ? save.error.fields : undefined;
  type Key = keyof typeof f;
  const props = (k: Key) => ({
    className: "input mt-0.5 h-9 w-full text-sm",
    value: String(f[k]),
    "aria-invalid": !!errors?.[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((v) => ({ ...v, [k]: e.target.value })),
  });
  const box = (k: Key, label: string, control: React.ReactNode, wide = "") => (
    <label className={`block text-xs text-slate-600 ${wide}`}>
      {label}
      {control}
      {errors?.[k] && <span role="alert" className="mt-0.5 block text-red-700">{errors[k]}</span>}
    </label>
  );
  const business = f.category === "business";
  return (
    <form
      aria-label={contact ? `Edit ${contact.reference}` : "Add a contact"}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {box("category", "Type", (
          <select {...props("category")}>
            <option value="business">Business</option>
            <option value="individual">Individual</option>
          </select>
        ))}
        {business && box("companyName", "Company", <input {...props("companyName")} maxLength={200} required />)}
        {box("contactName", "Person", <input {...props("contactName")} maxLength={120} required />)}
        {box("phone", "WhatsApp number with country code", <input {...props("phone")} type="tel" maxLength={24} required />)}
        {box("email", "Email (optional)", <input {...props("email")} type="email" maxLength={254} />)}
        {box("country", "Country", (
          <select {...props("country")} required>
            <option value="">Choose</option>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        ))}
        {box("source", "How they found us", (
          <select {...props("source")}>{Object.entries(SOURCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        ))}
        {box("enquiryReference", "Website reference (optional)", <input {...props("enquiryReference")} maxLength={11} placeholder="BE-… or QR-…" />)}
        {box("receivedAt", "First message", <input {...props("receivedAt")} type="datetime-local" required />)}
        {box("repliedAt", "Our first reply", <input {...props("repliedAt")} type="datetime-local" />)}
        {box("status", "Status", (
          <select {...props("status")}>
            {Object.entries(STATUS).filter(([k]) => business || !BUSINESS_ONLY.includes(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        ))}
        {box("assignedTo", "Assigned to", (
          <select {...props("assignedTo")}>
            <option value="">Nobody yet</option>
            {(team.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        ))}
        {box("nextAction", "Next action", <input {...props("nextAction")} maxLength={300} />, "sm:col-span-2 lg:col-span-3")}
        {box("nextActionOn", "By", <input {...props("nextActionOn")} type="date" />)}
        {box("notes", "Notes: what was checked, and where. No medicines, prescriptions or health details.", (
          <textarea {...props("notes")} className="input mt-0.5 h-auto w-full py-2 text-sm" rows={2} maxLength={2000} />
        ), "sm:col-span-2 lg:col-span-4")}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.optedOut} onChange={(e) => setF((v) => ({ ...v, optedOut: e.target.checked }))} /> Asked us not to message again
        </label>
        <button type="submit" disabled={save.isPending} className="btn btn-primary btn-sm ml-auto">{save.isPending ? "Saving…" : "Save"}</button>
      </div>
      {save.isError && !errors && <p role="alert" className="mt-2 text-sm text-red-700">{save.error instanceof ApiError ? save.error.message : "Could not save. Please try again."}</p>}
    </form>
  );
}

interface Count { key: string; n: number }
interface Report {
  total: number;
  business: number;
  individual: number;
  replied: number;
  verified: number;
  quoted: number;
  completed: number;
  optedOut: number;
  medianReplyMinutes: number | null;
  bySource: Count[];
  byCountry: Count[];
  byStatus: Count[];
  clicks: Count[];
}

const minutes = (m: number | null) => (m === null ? "–" : m < 90 ? `${Math.round(m)} min` : m < 2880 ? `${(m / 60).toFixed(1)} h` : `${(m / 1440).toFixed(1)} days`);
const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "–");

function MonthReport() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const q = useQuery({
    queryKey: ["whatsapp-report", month],
    queryFn: () => api.get<Envelope<Report>>(`/api/v1/admin/whatsapp-contacts/report?month=${month}`).then((r) => r.data),
    retry: false,
  });
  const r = q.data;
  return (
    <section aria-label="Monthly report" className="mb-5 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Monthly report</h2>
        <input type="month" aria-label="Month" className="input h-8 w-auto text-xs" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      </div>
      {!r ? (
        <p className="mt-2 text-xs text-slate-600">{q.isError ? "Could not load the report." : "Loading…"}</p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {([
              ["Taps on WhatsApp links", r.clicks.reduce((n, c) => n + c.n, 0)],
              ["Businesses", r.business],
              ["Individuals", r.individual],
              ["Usual first reply", minutes(r.medianReplyMinutes)],
              ["Answered", share(r.replied, r.total)],
              ["Companies verified", share(r.verified, r.business)],
              ["Quotations sent", r.quoted],
              ["Completed", share(r.completed, r.total)],
            ] as const).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-2">
                <dt className="text-[11px] text-slate-600">{k}</dt>
                <dd className="text-lg font-bold text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            <Table title="Taps by link" rows={r.clicks} name={(k) => CLICKS[k] ?? k} />
            <Table title="How they found us" rows={r.bySource} name={(k) => SOURCE[k] ?? k} />
            <Table title="Country" rows={r.byCountry} name={country} />
            <Table title="Status" rows={r.byStatus} name={(k) => STATUS[k] ?? k} />
          </div>
          <p className="mt-3 text-[11px] text-slate-600">
            Months are counted in UTC. Taps count only visitors who allow statistics, and a tap doesn't mean a message was sent. Contacts are the ones staff added.
          </p>
        </>
      )}
    </section>
  );
}

function Table({ title, rows, name }: { title: string; rows: Count[]; name: (k: string) => string }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-slate-700">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-1 text-xs text-slate-600">None</p>
      ) : (
        <ul className="mt-1 text-xs text-slate-700">
          {rows.map((r) => (
            <li key={r.key} className="flex justify-between gap-2 border-t border-slate-100 py-1"><span>{name(r.key)}</span><span className="font-semibold">{r.n}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}
