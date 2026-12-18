import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "@tanstack/react-query";
import { FileText, MessageCircle, X } from "lucide-react";
import type { Product } from "../types";
import { api, ApiError, type Envelope } from "../lib/api";
import { track } from "../lib/analytics";
import { titleCase } from "../lib/categories";
import { canWhatsApp, loadBuyerLicence, saveBuyerLicence, LICENSED_BUYERS, type BuyerLicence } from "../lib/whatsapp";
import { useToast } from "./Toast";

// One tap → WhatsApp with "Hello, I am interested in <product>…" written
// out. The API stores the tap as an enquiry with a reference and builds the
// link, so it can point at the right supplier. A prescription medicine first
// asks which licensed business the buyer is and their drug licence number
// (remembered on this device); that goes into the message for the supplier
// to check. Controlled medicines get no button: they are not quoted.
export default function WhatsAppButton({
  product,
  className = "btn-sm w-full",
  iconOnly = false,
  label = "Enquire on WhatsApp",
}: {
  product: Product;
  className?: string;
  iconOnly?: boolean;
  label?: string;
}) {
  const toast = useToast();
  const name = titleCase(product.name);
  const [asking, setAsking] = useState(false);
  const open = useMutation({
    mutationFn: (buyer?: BuyerLicence) =>
      api.post<Envelope<{ reference: string; whatsappLink: string }>>("/api/v1/enquiries/whatsapp", { slug: product.slug, ...buyer }),
    onSuccess: (res, buyer) => {
      if (buyer) saveBuyerLicence(buyer);
      track("whatsapp_enquiry", { productId: product.id, rx: product.requiresPrescription });
      if (res.data.whatsappLink) window.location.assign(res.data.whatsappLink);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.fields?.licenceNumber) return; // shown in the dialog
      toast({ tone: "error", title: err instanceof ApiError ? err.message : "Could not open WhatsApp. Please try Add to quote." });
    },
  });
  if (!canWhatsApp(product)) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => (product.requiresPrescription ? setAsking(true) : open.mutate(undefined))}
        disabled={open.isPending}
        className={`btn bg-[#1fa855] text-white hover:bg-[#178a45] disabled:opacity-70 ${className}`}
        aria-label={`Enquire about ${name} on WhatsApp`}
        aria-haspopup={product.requiresPrescription ? "dialog" : undefined}
        title={iconOnly ? "Enquire on WhatsApp" : undefined}
      >
        <MessageCircle size={iconOnly ? 17 : 15} aria-hidden />
        {!iconOnly && (open.isPending && !asking ? "Opening…" : label)}
      </button>
      {asking &&
        createPortal(
          <LicenceDialog
            productName={name}
            busy={open.isPending}
            error={open.error instanceof ApiError ? open.error.fields?.licenceNumber : undefined}
            onClose={() => {
              setAsking(false);
              open.reset();
            }}
            onSubmit={(buyer) => open.mutate(buyer)}
          />,
          document.body,
        )}
    </>
  );
}

function LicenceDialog({
  productName,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  productName: string;
  busy: boolean;
  error?: string;
  onClose: () => void;
  onSubmit: (b: BuyerLicence) => void;
}) {
  const [form, setForm] = useState<BuyerLicence>(() => loadBuyerLicence());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink-900/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-licence-title"
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-pop animate-pop-in pb-safe sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rx-50 text-rx-600">
              <FileText size={20} aria-hidden />
            </span>
            <div>
              <h2 id="wa-licence-title" className="font-display text-lg font-bold text-ink-900">
                Prescription medicine
              </h2>
              <p className="mt-0.5 text-sm text-ink-600">
                {productName} is quoted only to pharmacies, distributors and hospitals with a drug licence. The supplier checks it before
                quoting.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="-mr-1 -mt-1 rounded-lg p-1.5 text-ink-500 hover:bg-ink-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit({ buyerType: form.buyerType, licenceNumber: form.licenceNumber.trim() });
          }}
        >
          <label className="block">
            <span className="label">You are a</span>
            <select className="input" value={form.buyerType} onChange={(e) => setForm((f) => ({ ...f, buyerType: e.target.value }))}>
              {LICENSED_BUYERS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Drug licence number</span>
            <input
              autoFocus
              required
              maxLength={80}
              className="input"
              placeholder="e.g. your 20B / 21B licence number"
              value={form.licenceNumber}
              onChange={(e) => setForm((f) => ({ ...f, licenceNumber: e.target.value }))}
              aria-invalid={!!error}
            />
            {error ? (
              <span role="alert" className="mt-1 block text-sm text-red-700">
                {error}
              </span>
            ) : (
              <span className="mt-1 block text-xs text-ink-500">Sent in your WhatsApp message and remembered on this device.</span>
            )}
          </label>
          <button type="submit" disabled={busy} className="btn btn-lg w-full bg-[#1fa855] text-white hover:bg-[#178a45] disabled:opacity-70">
            <MessageCircle size={18} aria-hidden /> {busy ? "Opening WhatsApp…" : "Continue on WhatsApp"}
          </button>
        </form>
      </div>
    </div>
  );
}
