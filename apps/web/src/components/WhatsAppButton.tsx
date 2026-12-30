import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { MessageCircle, X } from "lucide-react";
import type { Product } from "../types";
import { useSendOnce } from "../lib/sendOnce";
import { api, ApiError, type Envelope } from "../lib/api";
import { track } from "../lib/analytics";
import { titleCase } from "../lib/categories";
import { internationalNumber, useDetectedCountry } from "../lib/phone";
import { canWhatsApp } from "../lib/whatsapp";
import PhoneFields from "./PhoneFields";

// Enquire on WhatsApp: name and phone number first, so every enquiry says who
// wants what, then WhatsApp opens with a message that carries the name and the
// enquiry reference, never the product. The API
// stores the enquiry with a reference and builds the link, so it can point at
// the right supplier. Every quotable product gets the button, prescription
// and controlled medicines included.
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
  const [open, setOpen] = useState(false);
  if (!canWhatsApp(product)) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`btn btn-secondary ${className}`}
        aria-label={`${iconOnly ? "Enquire on WhatsApp" : label}: ${titleCase(product.name)}`}
        aria-haspopup="dialog"
        title={iconOnly ? "Enquire on WhatsApp" : undefined}
      >
        <MessageCircle size={iconOnly ? 17 : 15} className="text-[#15803d]" aria-hidden />
        {!iconOnly && label}
      </button>
      {open && createPortal(<EnquiryDialog product={product} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

// Kept until the tab closes, so asking about a second product is one tap.
const KEY = "otd_enquirer";
function remembered(): { name: string; phone: string; country: string } {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
    return { name: String(v.name ?? ""), phone: String(v.phone ?? ""), country: String(v.country ?? "") };
  } catch {
    return { name: "", phone: "", country: "" };
  }
}

function EnquiryDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(() => ({ ...remembered(), website: "" }));
  const detected = useDetectedCountry();
  const country = form.country || detected || "IN";

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const sendOnce = useSendOnce();
  const send = useMutation({
    mutationFn: () =>
      api.post<Envelope<{ reference: string; whatsappLink: string }>>("/api/v1/enquiries/whatsapp", {
        slug: product.slug,
        name: form.name,
        countryCode: country,
        mobile: internationalNumber(country, form.phone),
        website: form.website,
      }),
    onSuccess: (res) => {
      try {
        sessionStorage.setItem(KEY, JSON.stringify({ name: form.name, phone: form.phone, country }));
      } catch {
        // Storage blocked: they type it again next time.
      }
      track("whatsapp_enquiry", { productId: product.id, rx: product.requiresPrescription });
      if (res.data.whatsappLink) window.location.assign(res.data.whatsappLink);
    },
  });
  const fields = send.error instanceof ApiError ? send.error.fields : undefined;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-labelledby="wa-title"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl p-0 shadow-xl backdrop:bg-black/50"
    >
      <form
        className="space-y-4 p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          sendOnce((done) => send.mutate(undefined, { onSettled: done }));
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="wa-title" className="font-sans text-lg font-semibold text-ink-900">
              Enquire on WhatsApp
            </h2>
            <p className="mt-0.5 text-sm text-ink-600">{titleCase(product.name)}</p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} className="icon-btn text-ink-500" aria-label="Close">
            <X size={18} aria-hidden />
          </button>
        </div>
        {send.isSuccess ? (
          <div className="space-y-3 text-center" aria-live="polite">
            <p className="text-ink-700">Opening WhatsApp. If it did not open, tap the button below.</p>
            <a href={send.data.data.whatsappLink} className="btn btn-lg w-full bg-[#15803d] text-white hover:bg-[#166534]">
              <MessageCircle size={18} aria-hidden /> Open WhatsApp
            </a>
          </div>
        ) : (
          <>
            <label className="block">
              <span className="label">Name</span>
              <input
                required
                autoFocus
                maxLength={120}
                autoComplete="name"
                className="input"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
              {fields?.name && (
                <span role="alert" className="mt-1 block text-sm text-red-700">
                  {fields.name}
                </span>
              )}
            </label>
            <PhoneFields
              country={country}
              phone={form.phone}
              onCountry={(c) => setForm((f) => ({ ...f, country: c }))}
              onPhone={(p) => setForm((f) => ({ ...f, phone: p }))}
              countryError={fields?.countryCode}
              phoneError={fields?.mobile}
            />
            {/* Honeypot: invisible to people and to assistive technology. */}
            <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} />
            </div>
            {send.isError && !fields && (
              <p role="alert" className="text-sm text-red-700">
                {send.error instanceof ApiError ? send.error.message : "Could not open WhatsApp. Please try again."}
              </p>
            )}
            <button type="submit" disabled={send.isPending} className="btn btn-lg w-full bg-[#15803d] text-white hover:bg-[#166534] disabled:opacity-70">
              <MessageCircle size={18} aria-hidden /> {send.isPending ? "Opening WhatsApp…" : "Continue to WhatsApp"}
            </button>
            <p className="text-xs leading-relaxed text-ink-500">
              WhatsApp opens with your name and enquiry reference only. The product stays with your saved enquiry. We use these details only to answer
              it. See our{" "}
              <Link to="/privacy" className="underline underline-offset-2">
                privacy notice
              </Link>
              .
            </p>
          </>
        )}
      </form>
    </dialog>
  );
}
