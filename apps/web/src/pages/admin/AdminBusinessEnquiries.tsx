import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type Envelope } from "../../lib/api";
import { COUNTRIES } from "../../lib/countries";

// Business (B2B) enquiries: check the company, then quote. The API refuses
// "Quoted" until the enquiry has been marked "Verified".

interface BizEnquiry {
  id: string;
  reference: string;
  companyName: string;
  registrationCountry: string;
  registrationNumber: string;
  licenceDetails: string;
  buyerType: string;
  contactName: string;
  email: string;
  phone: string;
  products: string;
  quantities: string;
  destinationMarket: string;
  message: string;
  status: string;
  verifiedAt: string | null;
  staffNotes: string;
  createdAt: string;
}

const STATUS_LABEL: Record<string, string> = {
  new: "New",
  verifying: "Checking company",
  verified: "Verified",
  rejected: "Rejected",
  quoted: "Quoted",
  closed: "Closed",
};
// The moves the API allows from each status (bizenquiry.next).
const NEXT: Record<string, string[]> = {
  new: ["verifying", "rejected", "closed"],
  verifying: ["verified", "rejected", "closed"],
  verified: ["quoted", "rejected", "closed"],
  rejected: ["verifying", "closed"],
  quoted: ["closed"],
  closed: ["verifying"],
};
const country = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;
const when = (s: string) => new Date(s).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function AdminBusinessEnquiries() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("");
  const q = useQuery({
    queryKey: ["business-enquiries", filter],
    queryFn: () => api.get<Envelope<BizEnquiry[]>>(`/api/v1/admin/business-enquiries${filter ? `?status=${filter}` : ""}`).then((r) => r.data),
    retry: false,
  });
  if (q.isError && q.error instanceof ApiError && q.error.status === 401) navigate("/admin");
  const rows = q.data ?? [];
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Business enquiries</h1>
          <p className="text-sm text-slate-500">
            The form asks only for a contact, a country and the medicines. Ask the buyer for company and licence details, check them, then mark
            the enquiry verified. The system refuses a quote until then.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/admin/enquiries" className="text-sm font-medium text-brand-600 hover:underline">Enquiries</Link>
          <Link to="/admin/support" className="text-sm font-medium text-brand-600 hover:underline">Support</Link>
        </div>
      </div>
      <SummaryPanel />
      <label className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600">
        Show
        <select className="input h-9 w-auto text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All</option>
          {Object.entries(STATUS_LABEL).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
      </label>
      {q.isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : q.isError ? (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{q.error instanceof Error ? q.error.message : "Could not load."}</p>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">No business enquiries{filter ? " with this status" : " yet"}.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((e) => (
            <Card key={e.id + e.status} e={e} />
          ))}
        </ul>
      )}
    </div>
  );
}

interface Summary {
  days: number;
  total: number;
  qualified: number;
  byStatus: Record<string, number>;
  byMarket: { market: string; total: number; qualified: number }[];
  countryPageViews: number;
  formStarted: number;
  formSubmitted: number;
}

function SummaryPanel() {
  const [days, setDays] = useState(30);
  const q = useQuery({
    queryKey: ["business-enquiries-summary", days],
    queryFn: () => api.get<Envelope<Summary>>(`/api/v1/admin/business-enquiries/summary?days=${days}`).then((r) => r.data),
    retry: false,
  });
  const s = q.data;
  return (
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Last {days} days</h2>
        <select className="input h-8 w-auto text-xs" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
          <option value={7}>7 days</option>
          <option value={30}>30 days</option>
          <option value={90}>90 days</option>
        </select>
      </div>
      {!s ? (
        <p className="mt-2 text-xs text-slate-500">{q.isError ? "Could not load the summary." : "Loading…"}</p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-center sm:grid-cols-5">
            {[
              ["Country page views", s.countryPageViews],
              ["Forms started", s.formStarted],
              ["Forms sent", s.formSubmitted],
              ["Enquiries stored", s.total],
              ["Qualified (verified)", s.qualified],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-2">
                <dt className="text-[11px] text-slate-500">{k}</dt>
                <dd className="text-lg font-bold text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>
          {s.byMarket.length > 0 && (
            <table className="mt-3 w-full text-left text-xs">
              <thead className="text-slate-500">
                <tr><th className="py-1 font-medium">Destination market</th><th className="py-1 font-medium">Enquiries</th><th className="py-1 font-medium">Qualified</th></tr>
              </thead>
              <tbody>
                {s.byMarket.map((m) => (
                  <tr key={m.market} className="border-t border-slate-100">
                    <td className="py-1">{country(m.market)}</td><td className="py-1">{m.total}</td><td className="py-1">{m.qualified}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-[11px] text-slate-500">
            Page views and form starts count only visitors who allowed analytics; stored enquiries count everyone.
          </p>
        </>
      )}
    </section>
  );
}

function Card({ e }: { e: BizEnquiry }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState(e.status);
  const [notes, setNotes] = useState(e.staffNotes);
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/admin/business-enquiries/${e.id}`, { status, staffNotes: notes }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["business-enquiries"] }),
  });
  const open = !["quoted", "closed", "rejected"].includes(e.status);
  const err = save.error instanceof ApiError ? save.error.fields?.status ?? save.error.message : save.error ? "Could not save." : "";
  return (
    <li className={`rounded-2xl border bg-white p-4 ${open ? "border-amber-300" : "border-slate-200"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            {e.companyName || e.contactName}
            <span className="ml-2 font-mono text-xs font-normal text-slate-500">{e.reference}</span>
          </p>
          <p className="text-xs text-slate-500">
            {when(e.createdAt)}{e.buyerType && ` · ${e.buyerType}`} · for {country(e.destinationMarket)}
          </p>
        </div>
        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${open ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
          {STATUS_LABEL[e.status] ?? e.status}
        </span>
      </div>
      <dl className="mt-3 grid gap-x-4 gap-y-1 text-xs text-slate-600 sm:grid-cols-2">
        {e.registrationCountry && <Row k="Registered in" v={country(e.registrationCountry)} />}
        {e.registrationNumber && <Row k="Registration no." v={e.registrationNumber} />}
        {e.licenceDetails && <Row k="Licence" v={e.licenceDetails} />}
        <Row k="Contact" v={e.contactName} />
        <Row k="Email" v={<a className="text-brand-700 underline" href={`mailto:${e.email}`}>{e.email}</a>} />
        <Row k="Phone" v={<a className="text-brand-700 underline" href={`tel:${e.phone}`}>{e.phone}</a>} />
        {e.quantities && <Row k="Quantities" v={e.quantities} />}
        {e.verifiedAt && <Row k="Verified" v={when(e.verifiedAt)} />}
      </dl>
      <p className="mt-2 text-xs font-medium text-slate-500">Products</p>
      <p className="whitespace-pre-line text-sm text-slate-800">{e.products}</p>
      {e.message && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{e.message}</p>}
      <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
        <label className="text-xs text-slate-500">
          Status
          <select className="input mt-0.5 h-9 text-sm" value={status} onChange={(ev) => setStatus(ev.target.value)}>
            {[e.status, ...(NEXT[e.status] ?? [])].map((k) => (
              <option key={k} value={k}>{STATUS_LABEL[k] ?? k}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-500">
          Staff notes: what was checked, and where (not shown to the buyer)
          <input className="input mt-0.5 h-9 text-sm" value={notes} onChange={(ev) => setNotes(ev.target.value)} maxLength={2000} />
        </label>
        <button type="button" className="btn btn-primary btn-sm" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
      </div>
      {err && <p className="mt-1 text-xs text-red-700">{err}</p>}
    </li>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt className="shrink-0 text-slate-500">{k}:</dt>
      <dd className="min-w-0 break-words text-slate-800">{v}</dd>
    </div>
  );
}
