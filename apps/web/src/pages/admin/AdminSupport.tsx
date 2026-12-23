import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BookOpen, Flag, Inbox, Wrench } from "lucide-react";
import { api, ApiError, type Envelope } from "../../lib/api";
import { CATEGORY_LABEL, REPORT_LABEL } from "../../lib/support";

type Tab = "help" | "report" | "kb" | "corrections";

interface Req {
  id: string;
  reference: string;
  kind: "help" | "report";
  category: string;
  reportType: string | null;
  subject: string;
  message: string;
  name: string | null;
  mobile: string | null;
  email: string | null;
  enquiryReference: string | null;
  productSlug: string | null;
  summary: string | null;
  status: string;
  staffNotes: string | null;
  resolution: string | null;
  createdAt: string;
}

interface Article {
  id: string;
  slug: string;
  category: string;
  question: string;
  answer: string;
  keywords: string;
  quickAction: string;
  related: string[];
  position: number;
  active: boolean;
  needsBusinessInput: boolean;
  updatedAt?: string;
}

interface Correction {
  id: string;
  query: string;
  expected: string;
  note: string | null;
  status: "open" | "fixed" | "wont_fix";
  createdAt: string;
}

const STATUS_LABEL: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  AWAITING_CUSTOMER: "Waiting for customer",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};
const when = (s: string) => new Date(s).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function AdminSupport() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("help");
  const onAuth = (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) navigate("/admin");
  };
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Support</h1>
          <p className="text-sm text-slate-500">Requests to talk to a person, customer reports, the help chat's answers, and matching problems to fix.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/admin/enquiries" className="text-sm font-medium text-brand-600 hover:underline">
            Enquiries
          </Link>
          <Link to="/admin/business-enquiries" className="text-sm font-medium text-brand-600 hover:underline">Business enquiries</Link>
          <Link to="/admin/insights" className="text-sm text-slate-400 hover:text-slate-600">
            Insights
          </Link>
        </div>
      </div>
      <div role="tablist" aria-label="Support sections" className="mb-5 flex flex-wrap gap-1.5">
        {(
          [
            ["help", "Talk to a human", Inbox],
            ["report", "Reports", Flag],
            ["kb", "Help answers", BookOpen],
            ["corrections", "Matching corrections", Wrench],
          ] as const
        ).map(([k, l, Icon]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
          >
            <Icon size={15} aria-hidden /> {l}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {(tab === "help" || tab === "report") && <Requests kind={tab} onAuth={onAuth} />}
        {tab === "kb" && <Knowledge onAuth={onAuth} />}
        {tab === "corrections" && <Corrections onAuth={onAuth} />}
      </div>
    </div>
  );
}

function Requests({ kind, onAuth }: { kind: "help" | "report"; onAuth: (e: unknown) => void }) {
  const q = useQuery({
    queryKey: ["support-requests", kind],
    queryFn: () => api.get<Envelope<Req[]>>(`/api/v1/admin/support/requests?kind=${kind}`).then((r) => r.data),
    retry: false,
  });
  if (q.isError) onAuth(q.error);
  if (q.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (q.isError) return <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{q.error instanceof Error ? q.error.message : "Could not load."}</p>;
  const rows = q.data ?? [];
  if (!rows.length) return <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">{kind === "report" ? "No reports yet." : "No requests yet."}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <RequestCard key={r.id} r={r} />
      ))}
    </ul>
  );
}

function RequestCard({ r }: { r: Req }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState(r.status);
  const [notes, setNotes] = useState(r.staffNotes ?? "");
  const [resolution, setResolution] = useState(r.resolution ?? "");
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/admin/support/requests/${r.id}`, { status, staffNotes: notes, resolution }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["support-requests"] }),
  });
  const open = !["RESOLVED", "CLOSED"].includes(r.status);
  return (
    <li className={`rounded-2xl border bg-white p-4 ${open ? "border-amber-300" : "border-slate-200"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            {r.kind === "report" ? REPORT_LABEL[r.reportType ?? "other"] : CATEGORY_LABEL[r.category] ?? r.category}
            <span className="ml-2 font-mono text-xs font-normal text-slate-500">{r.reference}</span>
          </p>
          <p className="text-xs text-slate-500">
            {when(r.createdAt)} · {r.subject}
          </p>
        </div>
        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${open ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm text-slate-800">{r.message}</p>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs text-slate-600 sm:grid-cols-2">
        {r.name && <Row k="Name" v={r.name} />}
        {r.email && <Row k="Email" v={<a className="text-brand-700 underline" href={`mailto:${r.email}`}>{r.email}</a>} />}
        {r.mobile && <Row k="Phone" v={<a className="text-brand-700 underline" href={`https://wa.me/${r.mobile}`} target="_blank" rel="noreferrer">+{r.mobile}</a>} />}
        {r.enquiryReference && <Row k="Enquiry" v={r.enquiryReference} />}
        {r.productSlug && <Row k="Product" v={<Link className="text-brand-700 underline" to={`/products/${r.productSlug}`}>{r.productSlug}</Link>} />}
      </dl>
      {r.summary && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer font-medium text-slate-700">Chat summary (questions the customer asked the help chat)</summary>
          <p className="mt-1 whitespace-pre-line rounded-lg bg-slate-50 p-2 text-slate-700">{r.summary}</p>
        </details>
      )}
      <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[10rem_1fr_1fr_auto] sm:items-end">
        <label className="text-xs text-slate-500">
          Status
          <select className="input mt-0.5 h-9 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
            {Object.entries(STATUS_LABEL).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-500">
          Staff notes (not shown to the customer)
          <input className="input mt-0.5 h-9 text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </label>
        <label className="text-xs text-slate-500">
          {r.kind === "report" ? "Outcome of the review" : "Resolution"}
          <input className="input mt-0.5 h-9 text-sm" value={resolution} onChange={(e) => setResolution(e.target.value)} maxLength={2000} />
        </label>
        <button type="button" className="btn btn-primary btn-sm" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
      </div>
      {save.isError && <p className="mt-1 text-xs text-red-700">{save.error instanceof Error ? save.error.message : "Could not save."}</p>}
    </li>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-slate-500">{k}:</dt>
      <dd className="min-w-0 break-words text-slate-800">{v}</dd>
    </div>
  );
}

function Knowledge({ onAuth }: { onAuth: (e: unknown) => void }) {
  const q = useQuery({
    queryKey: ["support-articles"],
    queryFn: () => api.get<Envelope<{ articles: Article[] }>>("/api/v1/admin/support/articles").then((r) => r.data.articles),
    retry: false,
  });
  const [adding, setAdding] = useState(false);
  if (q.isError) onAuth(q.error);
  if (q.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (q.isError) return <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{q.error instanceof Error ? q.error.message : "Could not load."}</p>;
  const rows = q.data ?? [];
  const missing = rows.filter((a) => a.active && a.needsBusinessInput);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        The help chat answers only from these. It picks the answer whose keywords best match the question. Placeholders: <code>{"{{whatsapp}}"}</code>, <code>{"{{email}}"}</code>, <code>{"{{sms}}"}</code>, <code>{"{{channels}}"}</code>,{" "}
        <code>{"{{brand}}"}</code>, <code>{"{{max_mb}}"}</code> are filled from the live settings.
      </p>
      {missing.length > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            <strong>Needs your input:</strong> {missing.map((a) => a.question).join(" · ")}. Until you write these policies, the chat says it has no confirmed information and offers a person.
          </span>
        </p>
      )}
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdding((v) => !v)}>
        {adding ? "Cancel" : "Add an answer"}
      </button>
      {adding && <ArticleEditor onDone={() => setAdding(false)} />}
      <ul className="space-y-2">
        {rows.map((a) => (
          <ArticleRow key={a.id} a={a} />
        ))}
      </ul>
    </div>
  );
}

function ArticleRow({ a }: { a: Article }) {
  const [edit, setEdit] = useState(false);
  return (
    <li className={`rounded-2xl border bg-white p-4 ${a.active ? "border-slate-200" : "border-dashed border-slate-300 opacity-70"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{a.question}</p>
          <p className="text-xs text-slate-500">
            {a.category} · {a.slug}
            {a.quickAction && " · quick action"}
            {!a.active && " · switched off"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {a.needsBusinessInput && <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Needs business input</span>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit((v) => !v)} aria-expanded={edit}>
            {edit ? "Close" : "Edit"}
          </button>
        </div>
      </div>
      {edit ? <ArticleEditor a={a} onDone={() => setEdit(false)} /> : <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-slate-700">{a.answer}</p>}
    </li>
  );
}

function ArticleEditor({ a, onDone }: { a?: Article; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    category: a?.category ?? "platform",
    question: a?.question ?? "",
    answer: a?.answer ?? "",
    keywords: a?.keywords ?? "",
    quickAction: a?.quickAction ?? "",
    related: (a?.related ?? []).join(", "),
    position: a?.position ?? 100,
    active: a?.active ?? true,
    needsBusinessInput: a?.needsBusinessInput ?? false,
  });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, position: Number(f.position) || 0, related: f.related.split(",").map((s) => s.trim()).filter(Boolean) };
      return a ? api.put(`/api/v1/admin/support/articles/${a.id}`, body) : api.post("/api/v1/admin/support/articles", body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["support-articles"] });
      qc.invalidateQueries({ queryKey: ["support-config"] });
      onDone();
    },
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const err = save.error instanceof ApiError ? save.error : null;
  return (
    <form
      className="mt-3 space-y-2.5 rounded-xl bg-slate-50 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="grid gap-2 sm:grid-cols-[1fr_10rem_6rem]">
        <label className="text-xs text-slate-600">
          Question
          <input className="input mt-0.5 h-9 text-sm" value={f.question} onChange={set("question")} required maxLength={300} />
        </label>
        <label className="text-xs text-slate-600">
          Category
          <input className="input mt-0.5 h-9 text-sm" value={f.category} onChange={set("category")} required maxLength={40} />
        </label>
        <label className="text-xs text-slate-600">
          Order
          <input type="number" className="input mt-0.5 h-9 text-sm" value={f.position} onChange={set("position")} min={0} max={10000} />
        </label>
      </div>
      <label className="block text-xs text-slate-600">
        Answer
        <textarea className="input mt-0.5 text-sm" rows={6} value={f.answer} onChange={set("answer")} required maxLength={4000} />
      </label>
      <label className="block text-xs text-slate-600">
        Keywords and phrases customers use, separated by commas (English, Hinglish)
        <textarea className="input mt-0.5 text-sm" rows={2} value={f.keywords} onChange={set("keywords")} maxLength={1500} />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-slate-600">
          Quick-action button text (optional)
          <input className="input mt-0.5 h-9 text-sm" value={f.quickAction} onChange={set("quickAction")} maxLength={80} />
        </label>
        <label className="text-xs text-slate-600">
          Related answers (slugs, comma separated)
          <input className="input mt-0.5 h-9 text-sm" value={f.related} onChange={set("related")} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm text-slate-700">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={f.active} onChange={set("active")} /> Used by the chat
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={f.needsBusinessInput} onChange={set("needsBusinessInput")} /> Needs business input (the chat says it has no confirmed information)
        </label>
      </div>
      {err && <p className="text-xs text-red-700">{err.fields ? Object.values(err.fields).join(" ") : err.message}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Corrections({ onAuth }: { onAuth: (e: unknown) => void }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["support-corrections"],
    queryFn: () => api.get<Envelope<Correction[]>>("/api/v1/admin/support/corrections").then((r) => r.data),
    retry: false,
  });
  const [f, setF] = useState({ query: "", expected: "", note: "" });
  const add = useMutation({
    mutationFn: () => api.post("/api/v1/admin/support/corrections", f),
    onSuccess: () => {
      setF({ query: "", expected: "", note: "" });
      qc.invalidateQueries({ queryKey: ["support-corrections"] });
    },
  });
  const update = useMutation({
    mutationFn: (c: Correction) => api.put(`/api/v1/admin/support/corrections/${c.id}`, { query: c.query, expected: c.expected, note: c.note ?? "", status: c.status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["support-corrections"] }),
  });
  if (q.isError) onAuth(q.error);
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Record a search that matched badly and what should have happened. Nothing changes automatically: each entry is reviewed and becomes a test and a fix in the matching rules. Names buyers searched for that weren't found are in Insights.
      </p>
      <form
        className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_2fr_1.5fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.query.trim() && f.expected.trim()) add.mutate();
        }}
      >
        <label className="text-xs text-slate-600">
          What was typed or said
          <input className="input mt-0.5 h-9 text-sm" value={f.query} onChange={(e) => setF({ ...f, query: e.target.value })} maxLength={200} required />
        </label>
        <label className="text-xs text-slate-600">
          What should have happened
          <input className="input mt-0.5 h-9 text-sm" value={f.expected} onChange={(e) => setF({ ...f, expected: e.target.value })} maxLength={300} required />
        </label>
        <label className="text-xs text-slate-600">
          Note (optional)
          <input className="input mt-0.5 h-9 text-sm" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={1000} />
        </label>
        <button type="submit" className="btn btn-primary btn-sm" disabled={add.isPending}>
          Add
        </button>
      </form>
      {q.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
      {q.data && q.data.length === 0 && <p className="text-sm text-slate-500">No corrections recorded.</p>}
      {q.data && q.data.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Typed</th>
                <th className="px-3 py-2 font-medium">Should have</th>
                <th className="px-3 py-2 font-medium">Recorded</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 align-top">
                  <td className="px-3 py-2 font-medium text-slate-900">{c.query}</td>
                  <td className="px-3 py-2 text-slate-700">
                    {c.expected}
                    {c.note && <span className="block text-xs text-slate-500">{c.note}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{when(c.createdAt)}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Status of ${c.query}`}
                      className="input h-8 w-36 text-xs"
                      value={c.status}
                      onChange={(e) => update.mutate({ ...c, status: e.target.value as Correction["status"] })}
                    >
                      <option value="open">Open</option>
                      <option value="fixed">Fixed</option>
                      <option value="wont_fix">Won't fix</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
