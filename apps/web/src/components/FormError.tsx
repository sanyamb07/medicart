import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { ApiError } from "../lib/api";

/** What to tell someone whose form did not go through. A failed request
 *  never reached us, so nothing was sent; a server error may say why. */
export function sendErrorText(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return "Too many attempts in a short time. Wait a minute, then send again.";
    if (err.status >= 500) return "Our server couldn't take this just now, so nothing was sent. Your details are still here: try again in a minute.";
    return err.message;
  }
  return "We couldn't reach OneTrueDose, so nothing was sent. Your details are still here: check your connection and send again.";
}

/** One error box for every form: icon, plain words, and brought into view,
 *  because the button that failed is often below the fold or the header. */
export default function FormError({ error, children }: { error?: unknown; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);
  return (
    <div ref={ref} role="alert" className="flex gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">
      <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden />
      <p>
        {error !== undefined ? sendErrorText(error) : null}
        {children}
      </p>
    </div>
  );
}
