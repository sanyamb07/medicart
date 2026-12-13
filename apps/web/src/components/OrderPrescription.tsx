import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, FileUp } from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import type { Order } from "../types";

export const RX_ACCEPT = "image/jpeg,image/png,image/heic,image/webp,application/pdf";
const MAX_BYTES = 10 * 1024 * 1024;

/** Why a file cannot be sent, or null when it is fine. The API checks again. */
export function rxFileProblem(file: File): string | null {
  return file.size > MAX_BYTES ? "That file is larger than 10 MB. Please choose a smaller photo or PDF." : null;
}

/** Attaches a prescription to an order; reference + mobile authorise it. */
export async function uploadOrderPrescription(reference: string, mobile: string, file: File): Promise<Order> {
  const form = new FormData();
  form.append("contactMobile", mobile);
  form.append("file", file);
  return (await api.upload<Envelope<Order>>(`/api/v1/orders/${reference}/prescription`, form)).data;
}

// The prescription step of an order: where it stands, and a way to send a
// file whenever the pharmacist still needs one.
export default function OrderPrescription({ order, mobile, onUploaded }: { order: Order; mobile: string; onUploaded: (o: Order) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const upload = useMutation({
    mutationFn: (file: File) => uploadOrderPrescription(order.reference, mobile, file),
    onSuccess: onUploaded,
  });
  if (!order.requiresPrescription || ["CANCELLED", "REFUNDED", "REFUND_PENDING"].includes(order.status)) return null;

  const rx = order.prescription;
  const status = rx?.status;
  if (status === "APPROVED") {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-save-50 p-4 text-sm font-medium text-save-700">
        <CheckCircle2 size={17} className="shrink-0" /> Our pharmacist has approved your prescription.
      </p>
    );
  }
  const error = problem ?? (upload.isError ? (upload.error instanceof ApiError ? upload.error.message : "Upload failed. Please try again.") : null);
  const waiting = status === "PENDING_REVIEW";
  return (
    <div className="rounded-2xl bg-rx-50 p-5 text-sm text-rx-800 ring-1 ring-inset ring-rx-200">
      <p className="flex items-center gap-2 text-base font-semibold text-ink-900">
        {waiting ? <Clock size={18} className="text-rx-600" /> : <AlertTriangle size={18} className="text-rx-600" />}
        {waiting ? "Pharmacist is checking your prescription" : status === "REJECTED" ? "We need a different prescription" : "Upload your prescription"}
      </p>
      <p className="mt-1 leading-relaxed">
        {waiting
          ? "You pay only after it is approved. You can send a clearer copy if you need to."
          : "Send a photo or PDF that shows the doctor's name and registration number, the patient's name, the date, and the medicines."}
      </p>
      {rx?.note && <p className="mt-2 rounded-lg bg-white px-3 py-2 text-ink-800">Pharmacist's note: {rx.note}</p>}
      <label className={`btn btn-sm mt-3 cursor-pointer ${waiting ? "btn-secondary" : "btn-primary"} ${upload.isPending ? "pointer-events-none opacity-70" : ""}`}>
        <FileUp size={15} aria-hidden /> {upload.isPending ? "Uploading…" : waiting ? "Replace file" : "Choose file"}
        <input
          type="file"
          accept={RX_ACCEPT}
          className="sr-only"
          aria-label="Prescription file"
          disabled={upload.isPending}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            const p = rxFileProblem(f);
            setProblem(p);
            if (!p) upload.mutate(f);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
