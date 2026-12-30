import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import { getAnalyticsChoice, setAnalyticsChoice } from "../lib/analytics";
import { useAuth } from "../hooks/useAuth";
import { useMarket } from "../hooks/useMarket";

interface ConsentState {
  policyVersion: string;
  consents: { purpose: "MARKETING" | "WHATSAPP" | "ANALYTICS"; granted: boolean; updatedAt: string | null }[];
}

const LABELS: Record<string, { title: string; body: string }> = {
  MARKETING: { title: "Offers and updates", body: "Occasional messages about offers. Never about your medicines or health." },
  WHATSAPP: { title: "WhatsApp messages", body: "Order updates and offers on WhatsApp, in addition to SMS." },
};

function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? "bg-brand-600" : "bg-ink-300"
      }`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}

// Privacy choices. Analytics works for everyone (stored in this browser, and
// on the account when signed in); the rest needs a signed-in customer.
export default function PrivacySettings() {
  const { user } = useAuth();
  const { market } = useMarket();
  const qc = useQueryClient();
  const [analytics, setAnalytics] = useState(() => {
    const c = getAnalyticsChoice();
    return c === null ? !market.analyticsOptInRequired : c === "granted";
  });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const consents = useQuery({
    queryKey: ["privacy-consents"],
    queryFn: () => api.get<Envelope<ConsentState>>("/api/v1/me/privacy/consents"),
    enabled: !!user,
  });
  const setConsent = useMutation({
    mutationFn: ({ purpose, granted }: { purpose: string; granted: boolean }) =>
      api.put<Envelope<ConsentState>>(`/api/v1/me/privacy/consents/${purpose}`, { granted }),
    onSuccess: (res) => qc.setQueryData(["privacy-consents"], res),
  });
  const exportData = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080"}/api/v1/me/privacy/export`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Download failed. Please try again.");
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "onetruedose-my-data.json";
      a.click();
      URL.revokeObjectURL(a.href);
    },
  });
  const requestDeletion = useMutation({
    mutationFn: () => api.post("/api/v1/me/privacy/deletion-request", {}),
  });

  function chooseAnalytics(v: boolean) {
    setAnalytics(v);
    setAnalyticsChoice(v ? "granted" : "denied");
    if (user) setConsent.mutate({ purpose: "ANALYTICS", granted: v });
  }

  const current = (p: string) => consents.data?.data.consents.find((c) => c.purpose === p)?.granted ?? false;

  return (
    <section aria-labelledby="privacy-heading" className="rounded-2xl border border-ink-200/80 bg-white p-5 sm:p-6">
      <h2 id="privacy-heading" className="flex items-center gap-2 text-lg font-semibold text-ink-900">
        <ShieldCheck size={20} className="text-brand-700" aria-hidden /> Privacy and your data
      </h2>
      <ul className="mt-4 divide-y divide-ink-100">
        <li className="flex items-start justify-between gap-4 py-3">
          <div>
            <p className="font-medium text-ink-900">Anonymous usage statistics</p>
            <p className="text-sm text-ink-600">
              Helps us improve search and pages. We record the pages you use and the country you visit from, not your exact
              location or IP address. Your name, phone number, address and search text are never included.
            </p>
          </div>
          <Toggle checked={analytics} onChange={chooseAnalytics} label="Anonymous usage statistics" />
        </li>
        {user &&
          (["MARKETING", "WHATSAPP"] as const).map((p) => (
            <li key={p} className="flex items-start justify-between gap-4 py-3">
              <div>
                <p className="font-medium text-ink-900">{LABELS[p].title}</p>
                <p className="text-sm text-ink-600">{LABELS[p].body}</p>
              </div>
              <Toggle
                checked={current(p)}
                disabled={consents.isLoading || setConsent.isPending}
                onChange={(granted) => setConsent.mutate({ purpose: p, granted })}
                label={LABELS[p].title}
              />
            </li>
          ))}
      </ul>

      {user ? (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="btn btn-soft" onClick={() => exportData.mutate()} disabled={exportData.isPending}>
            <Download size={16} aria-hidden /> {exportData.isPending ? "Preparing…" : "Download my data"}
          </button>
          {!confirmDelete && !requestDeletion.isSuccess && (
            <button type="button" className="btn btn-ghost text-red-700" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={16} aria-hidden /> Delete my account
            </button>
          )}
        </div>
      ) : (
        <p className="mt-4 text-sm text-ink-600">Sign in to manage messages, download your data or delete your account.</p>
      )}

      {confirmDelete && !requestDeletion.isSuccess && (
        <div role="alertdialog" aria-labelledby="del-title" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p id="del-title" className="font-semibold">Delete your account?</p>
          <p className="mt-1">
            We'll erase your sign-in, name, saved addresses and message preferences. Order and prescription records are kept for
            the period pharmacy and tax law requires, without being used for anything else. A team member completes the request.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-sm bg-red-700 text-white hover:bg-red-800" onClick={() => requestDeletion.mutate()}>
              Request deletion
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirmDelete(false)}>
              Keep my account
            </button>
          </div>
        </div>
      )}
      {requestDeletion.isSuccess && (
        <p role="status" className="mt-4 text-sm text-ink-700">Your deletion request has been received. We'll confirm when it's done.</p>
      )}
      {[setConsent, exportData, requestDeletion].map((m, i) =>
        m.isError ? (
          <p key={i} role="alert" className="mt-3 text-sm text-red-700">
            {m.error instanceof ApiError || m.error instanceof Error ? m.error.message : "Something went wrong."}
          </p>
        ) : null,
      )}
    </section>
  );
}
