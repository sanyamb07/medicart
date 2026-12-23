import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Clock } from "lucide-react";
import { api, ApiError, type Envelope } from "../../lib/api";

// Insights: what buyers ask for, what the catalogue lacks, where enquiries
// come from, how far they get and how fast staff reply. Built only from
// recorded enquiries: counts and totals, no contact details. A sale is
// counted only when staff marked the enquiry Won.

type Count = { key: string; count: number };
type Demand = { name: string; enquiries: number; qty: number };
type Money = { currency: string; amount: number; count: number };
type Hours = { median: number; count: number } | null;
type Insights = {
  from: string;
  to: string;
  total: number;
  byStatus: Record<string, number>;
  funnel: { received: number; reviewed: number; quoteSent: number; won: number; lost: number; noResponse: number; cancelled: number; open: number };
  byCountry: Count[];
  bySource: Count[];
  byDay: Count[];
  topProducts: Demand[];
  unmet: Demand[];
  lostReasons: Count[];
  wonValue: Money[];
  quotedValue: Money[];
  reviewHours: Hours;
  quoteHours: Hours;
  openOverdue: number;
  repeatBuyers: number;
};

const SOURCE_LABELS: Record<string, string> = {
  search: "Search / quote list",
  ai_text: "AI: typed",
  ai_voice: "AI: microphone",
  ai_photo: "AI: photo",
  OTHER: "WhatsApp button",
  WEB_FORM: "Website form",
  AI_CHAT: "AI chat",
};
const COUNTRY_LABELS: Record<string, string> = { IN: "India", US: "United States", GB: "United Kingdom", SG: "Singapore", AU: "Australia" };
const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "12 months" },
];

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const money = (m: Money) => new Intl.NumberFormat(undefined, { style: "currency", currency: m.currency, maximumFractionDigits: 0 }).format(m.amount);
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : "—");
const duration = (h: Hours) => {
  if (!h) return "—";
  if (h.median < 1) return `${Math.max(1, Math.round(h.median * 60))} min`;
  if (h.median < 48) return `${h.median.toFixed(h.median < 10 ? 1 : 0)} h`;
  return `${(h.median / 24).toFixed(1)} days`;
};

export default function AdminInsights() {
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [custom, setCustom] = useState({ from: "", to: "" });
  const range = useMemo(() => {
    if (custom.from && custom.to) return custom;
    const to = new Date();
    const from = new Date(to.getTime() - (days - 1) * 86400000);
    return { from: ymd(from), to: ymd(to) };
  }, [days, custom]);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["enquiry-insights", range.from, range.to],
    queryFn: () => api.get<Envelope<Insights>>(`/api/v1/admin/enquiries-insights?from=${range.from}&to=${range.to}`),
    retry: false,
  });
  if (isError && error instanceof ApiError && error.status === 401) {
    navigate("/admin");
    return null;
  }
  const d = data?.data;
  const closed = d ? d.funnel.won + d.funnel.lost + d.funnel.noResponse : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Insights</h1>
          <p className="text-sm text-slate-500">What buyers ask for, what you don't list yet, and how enquiries turn into sales.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/admin/enquiries" className="text-sm font-medium text-brand-600 hover:underline">Enquiries</Link>
          <Link to="/admin/catalog" className="text-sm text-slate-400 hover:text-slate-600">Catalog</Link>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-end gap-2 rounded-2xl border border-slate-200 bg-white p-3" role="group" aria-label="Period">
        {PERIODS.map((p) => {
          const on = !custom.from && days === p.days;
          return (
            <button
              key={p.days}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setCustom({ from: "", to: "" });
                setDays(p.days);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${on ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
            >
              {p.label}
            </button>
          );
        })}
        <label className="ml-auto text-xs text-slate-500">
          From
          <input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} className="input mt-0.5 py-1 text-sm" />
        </label>
        <label className="text-xs text-slate-500">
          To
          <input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} className="input mt-0.5 py-1 text-sm" />
        </label>
      </div>

      {isLoading && <p className="text-sm text-slate-500">Loading…</p>}
      {isError && !(error instanceof ApiError && error.status === 401) && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error instanceof Error ? error.message : "Could not load insights."}</p>
      )}

      {d && (
        <div className="space-y-5">
          <p className="text-xs text-slate-500">
            {new Date(d.from).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} –{" "}
            {new Date(new Date(d.to).getTime() - 86400000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
          </p>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Enquiries" value={String(d.total)} sub={d.repeatBuyers ? `${d.repeatBuyers} buyers asked more than once` : undefined} />
            <Tile label="Quotes sent" value={String(d.funnel.quoteSent)} sub={`${pct(d.funnel.quoteSent, d.total)} of enquiries`} />
            <Tile label="Won (sales)" value={String(d.funnel.won)} sub={closed ? `${pct(d.funnel.won, closed)} of closed enquiries` : "None closed yet"} />
            <Tile
              label="Median time to first review"
              value={duration(d.reviewHours)}
              sub={d.quoteHours ? `Quote sent after ${duration(d.quoteHours)} (median)` : "Set statuses in Enquiries to measure this"}
            />
          </div>

          {d.openOverdue > 0 && (
            <Link
              to="/admin/enquiries"
              className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 hover:bg-amber-100"
            >
              <Clock size={16} aria-hidden /> {d.openOverdue} {d.openOverdue === 1 ? "enquiry has" : "enquiries have"} waited more than 24 hours without review. Open Enquiries →
            </Link>
          )}

          {(d.wonValue.length > 0 || d.quotedValue.length > 0) && (
            <Card title="Value">
              <dl className="grid gap-3 sm:grid-cols-2 text-sm">
                <div>
                  <dt className="text-slate-500">Won (marked as sales)</dt>
                  <dd className="font-semibold text-slate-900">{d.wonValue.length ? d.wonValue.map(money).join(" · ") : "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Quoted</dt>
                  <dd className="font-semibold text-slate-900">{d.quotedValue.length ? d.quotedValue.map(money).join(" · ") : "—"}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-slate-500">Totals use the amounts entered in Enquiries, one per currency (not converted).</p>
            </Card>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="How far enquiries got">
              <Bars
                rows={[
                  { key: "Received", count: d.funnel.received },
                  { key: "Reviewed", count: d.funnel.reviewed },
                  { key: "Quote sent", count: d.funnel.quoteSent },
                  { key: "Won (sale)", count: d.funnel.won },
                ]}
                max={d.funnel.received}
                note={(r) => (r.key === "Received" ? "" : pct(r.count, d.funnel.received))}
              />
              <p className="mt-3 text-xs text-slate-500">
                Still open {d.funnel.open} · lost {d.funnel.lost} · no response {d.funnel.noResponse} · cancelled {d.funnel.cancelled}
              </p>
            </Card>
            <Card title="Enquiries over time">
              <Daily rows={d.byDay} from={d.from} to={d.to} />
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card
              title="Asked for, not in the catalogue"
              hint="Medicines buyers named that weren't matched. Candidates to source or list."
              icon={<AlertTriangle size={15} className="text-amber-600" aria-hidden />}
            >
              <DemandTable rows={d.unmet} empty="Nothing so far. Buyers' unmatched requests will show here." />
            </Card>
            <Card title="Most requested products" hint="Catalogue products in enquiries.">
              <DemandTable rows={d.topProducts} empty="No products in this period." />
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Country">
              <Bars rows={d.byCountry.map((c) => ({ ...c, key: COUNTRY_LABELS[c.key] ?? c.key }))} max={d.total} note={(r) => pct(r.count, d.total)} />
            </Card>
            <Card title="How buyers sent it">
              <Bars rows={d.bySource.map((c) => ({ ...c, key: SOURCE_LABELS[c.key] ?? c.key }))} max={d.total} note={(r) => pct(r.count, d.total)} />
            </Card>
            <Card title="Why enquiries were lost">
              {d.lostReasons.length ? (
                <Bars rows={d.lostReasons} max={d.funnel.lost} note={(r) => pct(r.count, d.funnel.lost)} />
              ) : (
                <p className="text-sm text-slate-500">No enquiries marked lost.</p>
              )}
            </Card>
          </div>
        </div>
      )}
      <SupportFigures from={range.from} to={range.to} />
    </div>
  );
}

interface SupportInsights {
  support: { questions: number; answered: number; unanswered: number; escalated: number; redirected: number; clinical: number; health?: number; emergency?: number; productInfo?: number; topArticles: Count[]; unknown: Count[]; requests: Count[]; open: number };
  accuracy: { names: number; byConfirm: Count[]; bySource: Count[]; notFound: Count[]; incomplete: Count[]; corrections: number };
  trust: { reports: Count[]; open: number; statusChecks: number };
}

const CONFIRM_LABELS: Record<string, string> = { exact: "Exact match (one product)", choose: "Buyer chose from possible matches", incomplete: "Too short to match", none: "Not in the catalogue" };
const MATCH_SOURCE: Record<string, string> = { text: "Typed", voice: "Spoken", photo: "Photo" };
const REPORT_LABELS: Record<string, string> = {
  suspicious_packaging: "Suspicious packaging",
  incorrect_information: "Incorrect product information",
  damaged_packaging: "Damaged packaging",
  suspected_counterfeit: "Suspected counterfeit",
  incorrect_quotation: "Incorrect quotation",
  other: "Other",
};

// Support chat, matching accuracy and trust reports. Counted from anonymous
// events: no names, emails or phone numbers are stored with them.
function SupportFigures({ from, to }: { from: string; to: string }) {
  const { data, isError } = useQuery({
    queryKey: ["support-insights", from, to],
    queryFn: () => api.get<Envelope<SupportInsights>>(`/api/v1/admin/support/insights?from=${from}&to=${to}`),
    retry: false,
  });
  const d = data?.data;
  if (isError) return <p className="mt-5 text-sm text-slate-500">Support figures are not available.</p>;
  if (!d) return null;
  const s = d.support;
  const a = d.accuracy;
  const count = (rows: Count[], k: string) => rows.find((r) => r.key === k)?.count ?? 0;
  return (
    <div className="mt-8 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">Support and accuracy</h2>
        <Link to="/admin/support" className="text-sm font-medium text-brand-600 hover:underline">
          Open support{s.open + d.trust.open > 0 ? ` (${s.open + d.trust.open} open)` : ""}
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Help chat questions" value={String(s.questions)} sub={s.questions ? `${pct(s.answered, s.questions)} answered from the help pages` : undefined} />
        <Tile label="No confirmed answer" value={String(s.unanswered)} sub="Offered a person instead" />
        <Tile label="Asked for a person" value={String(s.escalated)} sub={`${s.open} requests open`} />
        <Tile label="Medicine names matched" value={String(a.names)} sub={a.names ? `${pct(count(a.byConfirm, "exact"), a.names)} exact, ${pct(count(a.byConfirm, "none"), a.names)} not found` : undefined} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Questions the help chat couldn't answer" hint="Write an answer for the common ones in Support → Help answers. Contact details are removed before storing.">
          <Bars rows={s.unknown} max={s.unknown[0]?.count ?? 0} />
        </Card>
        <Card title="Most used help answers">
          <Bars rows={s.topArticles} max={s.topArticles[0]?.count ?? 0} />
        </Card>
        <Card title="How medicine names were matched" hint="OneTrueDose AI: each name typed, spoken or read from a photo.">
          <Bars rows={a.byConfirm.map((c) => ({ ...c, key: CONFIRM_LABELS[c.key] ?? c.key }))} max={a.names} note={(r) => pct(r.count, a.names)} />
          {a.bySource.length > 0 && <p className="mt-3 text-xs text-slate-500">{a.bySource.map((c) => `${MATCH_SOURCE[c.key] ?? c.key}: ${c.count}`).join(" · ")}</p>}
        </Card>
        <Card title="Names not found in the catalogue" hint={`Candidates to list, or matching problems to record.${a.corrections ? ` ${a.corrections} corrections open.` : ""}`}>
          <Bars rows={a.notFound} max={a.notFound[0]?.count ?? 0} />
        </Card>
        <Card title="Reports from customers" hint={`${d.trust.open} open. Every report is reviewed by staff.`}>
          {d.trust.reports.length ? (
            <Bars rows={d.trust.reports.map((c) => ({ ...c, key: REPORT_LABELS[c.key] ?? c.key }))} max={d.trust.reports[0]?.count ?? 0} />
          ) : (
            <p className="text-sm text-slate-500">No reports in this period.</p>
          )}
        </Card>
        <Card title="Other help activity">
          <ul className="space-y-1 text-sm text-slate-700">
            <li>Enquiry status checks: {d.trust.statusChecks}</li>
            <li>Medicine names sent from the chat to OneTrueDose AI: {s.redirected}</li>
            <li>Medical questions redirected to a doctor or pharmacist: {s.clinical}</li>
            <li>Symptom conversations (general information, no medicine named): {s.health ?? 0}</li>
            <li>Told to get emergency help (112): {s.emergency ?? 0}</li>
            <li>“What is this medicine used for?” (sent to the product page): {s.productInfo ?? 0}</li>
            {s.requests.length > 0 && <li>Requests by topic: {s.requests.map((c) => `${c.key.replace(/_/g, " ").toLowerCase()} ${c.count}`).join(", ")}</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function Card({ title, hint, icon, children }: { title: string; hint?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
        {icon}
        {title}
      </h2>
      {hint && <p className="mb-3 text-xs text-slate-500">{hint}</p>}
      <div className={hint ? "" : "mt-3"}>{children}</div>
    </section>
  );
}

// Horizontal bars: one series, label and value always printed as text.
function Bars({ rows, max, note }: { rows: Count[]; max: number; note?: (r: Count) => string }) {
  if (!rows.length) return <p className="text-sm text-slate-500">No data.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key} title={`${r.key}: ${r.count}`}>
          <div className="flex justify-between gap-2 text-sm">
            <span className="truncate text-slate-700">{r.key}</span>
            <span className="shrink-0 tabular-nums text-slate-900">
              {r.count}
              {note && note(r) && <span className="ml-1.5 text-xs text-slate-500">{note(r)}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100" aria-hidden>
            <div className="h-2 rounded-full bg-brand-600" style={{ width: `${max > 0 ? Math.max(2, (r.count / max) * 100) : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function DemandTable({ rows, empty }: { rows: Demand[]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-slate-500">
          <th className="pb-1 font-medium">Medicine</th>
          <th className="pb-1 text-right font-medium">Enquiries</th>
          <th className="pb-1 text-right font-medium">Qty asked</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => (
          <tr key={r.name}>
            <td className="py-1.5 pr-2 text-slate-800">{r.name}</td>
            <td className="py-1.5 text-right tabular-nums">{r.enquiries}</td>
            <td className="py-1.5 text-right tabular-nums text-slate-600">{r.qty}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// One column per day (days with no enquiries shown as gaps), hover for the
// count, and the same numbers as a table underneath.
function Daily({ rows, from, to }: { rows: Count[]; from: string; to: string }) {
  const byKey = new Map(rows.map((r) => [r.key, r.count]));
  const days: Count[] = [];
  for (let t = new Date(from).getTime(); t < new Date(to).getTime() && days.length < 400; t += 86400000) {
    const key = ymd(new Date(t));
    days.push({ key, count: byKey.get(key) ?? 0 });
  }
  // Over three months, one column per week (labelled by its first day).
  const weekly = days.length > 92;
  const cols: Count[] = weekly
    ? days.reduce<Count[]>((acc, x, i) => {
        if (i % 7 === 0) acc.push({ key: x.key, count: 0 });
        acc[acc.length - 1].count += x.count;
        return acc;
      }, [])
    : days;
  const unit = weekly ? "week" : "day";
  const max = Math.max(1, ...cols.map((x) => x.count));
  const label = (k: string) => new Date(k + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <div>
      <div className="flex h-32 items-end gap-px border-b border-slate-200" role="img" aria-label={`Enquiries per ${unit}, highest ${max}`}>
        {cols.map((x) => (
          <div key={x.key} className="group relative flex h-full flex-1 items-end" title={`${weekly ? "Week of " : ""}${label(x.key)}: ${x.count}`}>
            <div className="w-full rounded-t-sm bg-brand-600 group-hover:bg-brand-700" style={{ height: x.count ? `${Math.max(4, (x.count / max) * 100)}%` : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-500">
        <span>{days[0] && label(days[0].key)}</span>
        <span>{weekly ? "per week" : "per day"}, highest {max}</span>
        <span>{cols.length > 0 && label(cols[cols.length - 1].key)}</span>
      </div>
      <details className="mt-2 text-xs text-slate-600">
        <summary className="cursor-pointer text-slate-500">Show as table</summary>
        <table className="mt-1 w-full">
          <tbody>
            {cols.filter((x) => x.count > 0).map((x) => (
              <tr key={x.key}>
                <td className="py-0.5">{weekly ? "Week of " : ""}{label(x.key)}</td>
                <td className="py-0.5 text-right tabular-nums">{x.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
