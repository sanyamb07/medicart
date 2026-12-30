import { useId, useState } from "react";
import { track } from "../../lib/analytics";
import { trackContactLink } from "../../lib/visit";
import { CheckCircle2, Loader2 } from "lucide-react";
import { api, ApiError, type Envelope } from "../../lib/api";
import { CATEGORY_LABEL, REPORT_LABEL, channelHref, useSupportConfig, type EnquiryStatus } from "../../lib/support";

const field = "input";

function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={id} className="mt-1 text-xs text-red-700">
      {text}
    </p>
  );
}

function errorsOf(e: unknown): { form: string; fields: Record<string, string> } {
  if (e instanceof ApiError) return { form: e.fields ? "Please check the highlighted details." : e.message, fields: e.fields ?? {} };
  return { form: "We couldn't send this. Check your connection and try again.", fields: {} };
}

/**
 * "Talk to a human" (kind help) or "Report a concern" (kind report). Saves a
 * request staff see in admin; nobody is pretended to be chatting.
 */
export function SupportRequestForm({
  kind,
  summary,
  productSlug,
  enquiryReference,
  compact,
  onDone,
}: {
  kind: "help" | "report";
  summary?: string;
  productSlug?: string;
  enquiryReference?: string;
  compact?: boolean;
  onDone?: (reference: string) => void;
}) {
  const id = useId();
  const config = useSupportConfig();
  const channels = config.data?.channels ?? [];
  const [form, setForm] = useState({
    category: kind === "help" ? "QUOTATION" : "",
    reportType: kind === "report" ? "" : "",
    name: "",
    email: "",
    phone: "",
    preferredChannel: "",
    message: "",
    enquiryReference: enquiryReference ?? "",
    includeSummary: !!summary,
    website: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ form: string; fields: Record<string, string> }>({ form: "", fields: {} });
  const [done, setDone] = useState<{ reference: string; staffAlerted: boolean } | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!form.name.trim()) local.name = "Enter your name.";
    if (!form.email.trim() && form.phone.replace(/\D/g, "").length < 7) local.email = "Enter an email address or a phone number so the team can reply.";
    if (form.message.trim().length < 5) local.message = kind === "report" ? "Tell us what you noticed." : "Tell us how we can help.";
    if (kind === "report" && !form.reportType) local.reportType = "Choose what the concern is about.";
    if (Object.keys(local).length) {
      setErr({ form: "Please check the highlighted details.", fields: local });
      return;
    }
    setBusy(true);
    setErr({ form: "", fields: {} });
    try {
      const res = await api.post<Envelope<{ reference: string; staffAlerted: boolean }>>("/api/v1/support/requests", {
        kind,
        category: kind === "help" ? form.category : undefined,
        reportType: kind === "report" ? form.reportType : undefined,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        preferredChannel: form.preferredChannel || undefined,
        message: form.message.trim(),
        enquiryReference: form.enquiryReference.trim(),
        productSlug: productSlug ?? "",
        summary: form.includeSummary && summary ? summary : "",
        website: form.website,
      });
      track("support_request_sent", { kind, category: kind === "help" ? form.category || null : null });
      setDone(res.data);
      onDone?.(res.data.reference);
    } catch (e2) {
      setErr(errorsOf(e2));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const how = form.preferredChannel
      ? { whatsapp: "on WhatsApp", email: "by email", sms: "by text message" }[form.preferredChannel]
      : form.email
        ? "by email"
        : "on your phone number";
    return (
      <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="flex items-center gap-2 font-semibold">
          <CheckCircle2 size={18} aria-hidden /> {kind === "report" ? "Report received" : "Request saved"}: {done.reference}
        </p>
        <p className="mt-1.5">
          {kind === "report"
            ? "Our team will review it and may contact you for details such as photos of the pack and its batch label."
            : `A member of our team will reply ${how}.`}{" "}
          We can't promise a reply time. Keep the reference {done.reference} if you contact us about it.
        </p>
        {kind === "help" && channels.length > 0 && (
          <p className="mt-2 text-emerald-800">
            Prefer to message us yourself?{" "}
            {channels.map((c, i) => (
              <span key={c.key}>
                {i > 0 && " · "}
                <a
                  className="font-medium underline underline-offset-2"
                  href={channelHref(c, `Hello, my support reference is ${done.reference}.`)}
                  target={c.key === "whatsapp" ? "_blank" : undefined}
                  rel="noreferrer"
                  onClick={() => c.key !== "sms" && trackContactLink(c.key)}
                >
                  {c.name}
                </a>
              </span>
            ))}
          </p>
        )}
      </div>
    );
  }

  const gap = compact ? "space-y-2.5" : "space-y-3.5";
  const label = compact ? "mb-1 block text-xs font-medium text-ink-700" : "label";
  const input = compact ? `${field} h-10 text-sm` : field;
  return (
    <form onSubmit={submit} noValidate className={gap} aria-label={kind === "report" ? "Report a concern" : "Talk to a human"}>
      {kind === "help" ? (
        <div>
          <label htmlFor={`${id}-cat`} className={label}>
            What is it about?
          </label>
          <select id={`${id}-cat`} className={input} value={form.category} onChange={set("category")}>
            {(config.data?.categories ?? Object.keys(CATEGORY_LABEL))
              .filter((c) => c !== "AUTHENTICITY_REPORT")
              .map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c] ?? c}
                </option>
              ))}
          </select>
        </div>
      ) : (
        <fieldset>
          <legend className={label}>What did you notice?</legend>
          <div className="grid gap-1.5 sm:grid-cols-2" aria-describedby={err.fields.reportType ? `${id}-rt-e` : undefined}>
            {(config.data?.reportTypes ?? Object.keys(REPORT_LABEL)).map((t) => (
              <label key={t} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-ink-200 px-3 py-2 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="radio" name={`${id}-rt`} value={t} checked={form.reportType === t} onChange={set("reportType")} className="accent-brand-600" />
                {REPORT_LABEL[t] ?? t}
              </label>
            ))}
          </div>
          <FieldError id={`${id}-rt-e`} text={err.fields.reportType} />
        </fieldset>
      )}
      <div className={compact ? "space-y-2.5" : "grid gap-3 sm:grid-cols-2"}>
        <div>
          <label htmlFor={`${id}-name`} className={label}>
            Your name
          </label>
          <input id={`${id}-name`} className={input} autoComplete="name" value={form.name} onChange={set("name")} aria-invalid={!!err.fields.name} aria-describedby={`${id}-name-e`} />
          <FieldError id={`${id}-name-e`} text={err.fields.name} />
        </div>
        <div>
          <label htmlFor={`${id}-email`} className={label}>
            Email
          </label>
          <input id={`${id}-email`} type="email" className={input} autoComplete="email" value={form.email} onChange={set("email")} aria-invalid={!!err.fields.email} aria-describedby={`${id}-email-e`} />
          <FieldError id={`${id}-email-e`} text={err.fields.email} />
        </div>
        <div>
          <label htmlFor={`${id}-phone`} className={label}>
            Phone or WhatsApp number <span className="font-normal text-ink-500">(with country code)</span>
          </label>
          <input id={`${id}-phone`} type="tel" className={input} autoComplete="tel" value={form.phone} onChange={set("phone")} />
        </div>
        {channels.length > 1 && (
          <div>
            <label htmlFor={`${id}-ch`} className={label}>
              How should we reply?
            </label>
            <select id={`${id}-ch`} className={input} value={form.preferredChannel} onChange={set("preferredChannel")}>
              <option value="">Any</option>
              {channels.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div>
        <label htmlFor={`${id}-ref`} className={label}>
          Enquiry reference <span className="font-normal text-ink-500">(optional, looks like QR-…)</span>
        </label>
        <input id={`${id}-ref`} className={input} value={form.enquiryReference} onChange={set("enquiryReference")} autoCapitalize="characters" />
      </div>
      <div>
        <label htmlFor={`${id}-msg`} className={label}>
          {kind === "report" ? "What did you notice?" : "How can we help?"}
        </label>
        <textarea id={`${id}-msg`} rows={compact ? 3 : 4} className={`${field} ${compact ? "text-sm" : ""}`} value={form.message} onChange={set("message")} maxLength={2000} aria-invalid={!!err.fields.message} aria-describedby={`${id}-msg-e`} />
        <FieldError id={`${id}-msg-e`} text={err.fields.message} />
      </div>
      {summary && (
        <div className="rounded-xl bg-ink-50 p-3 text-xs text-ink-700">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={form.includeSummary} onChange={set("includeSummary")} className="mt-0.5 accent-brand-600" />
            <span>Include this summary of our chat so you don't have to explain again:</span>
          </label>
          <p className="mt-1.5 whitespace-pre-line pl-6 text-ink-600">{summary}</p>
        </div>
      )}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} className="hidden" aria-hidden />
      {err.form && (
        <p role="alert" className="text-sm text-red-700">
          {err.form}
        </p>
      )}
      <button type="submit" disabled={busy} className={`btn btn-primary w-full ${compact ? "btn-sm h-10" : ""}`}>
        {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
        {kind === "report" ? "Send report" : "Send to the team"}
      </button>
      <p className="text-xs text-ink-500">
        {kind === "report"
          ? "Reports are read by our staff. We use your details only to look into this report."
          : "Nobody from our team is in this chat. Your request is saved for the team, who reply on the channel you choose."}
      </p>
    </form>
  );
}

/** Enquiry status: reference plus the email or phone used, so only the buyer sees it. */
export function EnquiryStatusForm({ initialReference, compact }: { initialReference?: string; compact?: boolean }) {
  const id = useId();
  const [reference, setReference] = useState(initialReference ?? "");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<EnquiryStatus | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reference.trim() || contact.trim().length < 5) {
      setError("Enter your enquiry reference and the email or phone number you used.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus(null);
    try {
      const res = await api.post<Envelope<EnquiryStatus>>("/api/v1/support/enquiry-status", { reference: reference.trim(), contact: contact.trim() });
      setStatus(res.data);
    } catch (e2) {
      setError(
        e2 instanceof ApiError && e2.status === 404
          ? "We couldn't find an enquiry with that reference and contact detail. Check both and try again."
          : e2 instanceof ApiError && e2.status === 429
            ? "Too many attempts. Please wait a minute and try again."
            : "We couldn't check right now. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const steps: EnquiryStatus["stage"][] = ["received", "reviewing", "quotation_sent"];
  const at = status ? steps.indexOf(status.stage) : -1;
  const input = compact ? "input h-10 text-sm" : "input";
  const label = compact ? "mb-1 block text-xs font-medium text-ink-700" : "label";
  return (
    <div className={compact ? "space-y-2.5" : "space-y-4"}>
      <form onSubmit={submit} noValidate className={compact ? "space-y-2.5" : "grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"} aria-label="Check enquiry status">
        <div>
          <label htmlFor={`${id}-ref`} className={label}>
            Enquiry reference
          </label>
          <input id={`${id}-ref`} className={input} placeholder="QR-…" value={reference} onChange={(e) => setReference(e.target.value)} autoCapitalize="characters" />
        </div>
        <div>
          <label htmlFor={`${id}-c`} className={label}>
            Email or phone you used
          </label>
          <input id={`${id}-c`} className={input} value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" />
        </div>
        <button type="submit" disabled={busy} className={`btn btn-primary ${compact ? "btn-sm h-10 w-full" : ""}`}>
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
          Check status
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {status && (
        <div role="status" className="rounded-2xl border border-ink-200 bg-white p-4 text-sm">
          <p className="font-semibold text-ink-900">
            {status.reference}: {status.label}
          </p>
          <p className="mt-1 text-ink-700">{status.detail}</p>
          {status.stage !== "closed" && (
            <ol className="mt-3 grid grid-cols-3 gap-1.5 text-xs" aria-label="Progress">
              {["Received", "Supplier review", "Quotation sent"].map((s, i) => (
                <li key={s} className={`rounded-lg px-2 py-1.5 text-center ${i <= at ? "bg-brand-600 font-medium text-white" : "bg-ink-100 text-ink-500"}`} aria-current={i === at ? "step" : undefined}>
                  {s}
                </li>
              ))}
            </ol>
          )}
          <p className="mt-2 text-xs text-ink-500">
            {status.items} {status.items === 1 ? "medicine" : "medicines"} · sent{" "}
            {new Date(status.receivedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}. We can't promise when the supplier will reply.
          </p>
        </div>
      )}
    </div>
  );
}
