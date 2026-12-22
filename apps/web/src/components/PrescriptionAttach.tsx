import { useEffect, useRef, useState } from "react";
import { Camera, FileText, ImageUp, Loader2, Lock, RefreshCw, Trash2 } from "lucide-react";
import { api, ApiError, uploadWithProgress, type Envelope } from "../lib/api";
import { MAX_ATTACHMENTS, type QuoteAttachment } from "../lib/quote";

// Optional prescription for a quote enquiry. Shared with the supplier only
// when the buyer agrees; checked and stored privately by the API (no public
// link), visible to OneTrueDose staff handling this request. Unsent uploads
// are deleted after a day.

const MAX_MB = 10;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];
const ACCEPT = TYPES.join(",");

type Uploading = { name: string; progress: number; error?: string; file: File };

export default function PrescriptionAttach({ value, onChange }: { value: QuoteAttachment[]; onChange: (list: QuoteAttachment[]) => void }) {
  const [consent, setConsent] = useState(value.length > 0);
  const [busy, setBusy] = useState<Uploading | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [replacing, setReplacing] = useState<string | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  useEffect(() => () => Object.values(previews).forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const remove = (token: string) => {
    onChange(value.filter((a) => a.token !== token));
    void api.delete(`/api/v1/enquiries/attachments/${encodeURIComponent(token)}`).catch(() => undefined);
  };

  const upload = async (file: File) => {
    if (!TYPES.includes(file.type)) {
      setBusy({ name: file.name, progress: 0, file, error: "Use a photo (JPG, PNG, HEIC, WebP) or a PDF." });
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setBusy({ name: file.name, progress: 0, file, error: `This file is larger than ${MAX_MB} MB. Take a new photo or choose a smaller file.` });
      return;
    }
    setBusy({ name: file.name, progress: 0, file });
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await uploadWithProgress<Envelope<Omit<QuoteAttachment, "uploadedAt">>>("/api/v1/enquiries/attachments", form, (p) =>
        setBusy((b) => (b ? { ...b, progress: p } : b)),
      );
      const a: QuoteAttachment = { ...res.data, uploadedAt: Date.now() };
      const kept = replacing ? value.filter((x) => x.token !== replacing) : value;
      if (replacing) void api.delete(`/api/v1/enquiries/attachments/${encodeURIComponent(replacing)}`).catch(() => undefined);
      onChange([...kept, a].slice(0, MAX_ATTACHMENTS));
      if (file.type.startsWith("image/") && file.type !== "image/heic" && file.type !== "image/heif") {
        setPreviews((p) => ({ ...p, [a.token]: URL.createObjectURL(file) }));
      }
      setBusy(null);
      setReplacing(null);
    } catch (e) {
      setBusy({ name: file.name, progress: 0, file, error: e instanceof ApiError && e.message ? e.message : "The upload failed. Please try again." });
    }
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) void upload(f);
  };

  const full = value.length >= MAX_ATTACHMENTS && !replacing;
  return (
    <div className="rounded-2xl border border-ink-200 bg-ink-50/40 p-4">
      <h3 className="text-sm font-semibold text-ink-900">Prescription (optional)</h3>
      <p className="mt-0.5 text-xs text-ink-600">Helps the supplier check your request. Not needed to get a quote.</p>

      <label className="mt-3 flex items-start gap-2 text-sm text-ink-800">
        <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-ink-300" checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            // Withdrawing consent removes what was attached: nothing is shared.
            if (!e.target.checked && value.length) {
              value.forEach((a) => void api.delete(`/api/v1/enquiries/attachments/${encodeURIComponent(a.token)}`).catch(() => undefined));
              onChange([]);
            }
          }}
        />
        <span>I agree to share my prescription with the OneTrueDose supplier for this quote.</span>
      </label>

      {value.length > 0 && (
        <ul className="mt-3 space-y-2">
          {value.map((a) => (
            <li key={a.token} className="flex items-center gap-3 rounded-xl border border-ink-200 bg-white p-2 pr-1">
              {previews[a.token] ? (
                <img src={previews[a.token]} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-500">
                  {a.contentType === "application/pdf" ? <FileText size={20} aria-hidden /> : <ImageUp size={20} aria-hidden />}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink-900">{a.name || "Prescription"}</span>
                <span className="text-xs text-save-700">Attached · {(a.size / 1024 / 1024).toFixed(1)} MB</span>
              </span>
              <button
                type="button"
                className="icon-btn h-10 w-10 text-ink-500 hover:text-ink-800"
                aria-label={`Replace ${a.name || "prescription"}`}
                onClick={() => {
                  setReplacing(a.token);
                  pick.current?.click();
                }}
              >
                <RefreshCw size={17} aria-hidden />
              </button>
              <button type="button" className="icon-btn h-10 w-10 text-ink-500 hover:text-red-700" aria-label={`Remove ${a.name || "prescription"}`} onClick={() => remove(a.token)}>
                <Trash2 size={17} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {busy && (
        <div className="mt-3 rounded-xl border border-ink-200 bg-white p-3" role={busy.error ? "alert" : "status"} aria-live="polite">
          <p className="truncate text-sm text-ink-800">{busy.name}</p>
          {busy.error ? (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-sm text-red-700">{busy.error}</p>
              {TYPES.includes(busy.file.type) && busy.file.size <= MAX_MB * 1024 * 1024 && (
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => void upload(busy.file)}>
                  Try again
                </button>
              )}
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setBusy(null)}>
                Dismiss
              </button>
            </div>
          ) : (
            <>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-100" aria-hidden>
                <div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${Math.round(busy.progress * 100)}%` }} />
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-500">
                <Loader2 size={12} className="animate-spin" aria-hidden />
                {busy.progress < 1 ? `Uploading… ${Math.round(busy.progress * 100)}%` : "Checking the file…"}
              </p>
            </>
          )}
        </div>
      )}

      <input ref={pick} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={onFile} />
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={onFile} />
      {!full && (
        <div className="mt-3 flex flex-wrap gap-2">
          {touch && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={!consent || !!busy && !busy.error} onClick={() => camera.current?.click()}>
              <Camera size={16} aria-hidden /> Take a photo
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" disabled={!consent || !!busy && !busy.error} onClick={() => pick.current?.click()}>
            <ImageUp size={16} aria-hidden /> {value.length ? "Add another file" : touch ? "Choose from gallery" : "Choose a file"}
          </button>
        </div>
      )}
      {!consent && value.length === 0 && <p className="mt-2 text-xs text-ink-500">Tick the box above to attach a prescription.</p>}
      <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-500">
        <Lock size={13} className="mt-px shrink-0" aria-hidden />
        Stored privately and seen only by the OneTrueDose team handling your request. JPG, PNG, HEIC, WebP or PDF, up to {MAX_MB} MB. Unsent files are deleted within a day.
      </p>
    </div>
  );
}
