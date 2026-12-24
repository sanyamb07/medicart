import { Link, useNavigate } from "react-router-dom";
import { RotateCcw, Search, Trash2 } from "lucide-react";
import { titleCase } from "../lib/categories";
import { quoteList, quoteRequests } from "../lib/quote";
import { sentEnquiries, useSentEnquiries, type SentEnquiry } from "../lib/sentEnquiries";
import { useToast } from "./Toast";

const CHANNEL: Record<string, string> = { whatsapp: "WhatsApp", email: "email", sms: "text message" };

/** Enquiries sent from this browser: check the status or send the same list
 *  again. Shows nothing until one has been sent here. */
export default function PastEnquiries({ onCheck }: { onCheck?: (reference: string) => void }) {
  const items = useSentEnquiries();
  const toast = useToast();
  const navigate = useNavigate();
  if (items.length === 0) return null;

  const again = (e: SentEnquiry) => {
    const added = quoteList.addLines(e.lines);
    let notes = 0;
    for (const r of e.requests) if (quoteRequests.add(r.text, r.qty)) notes++;
    const total = added + notes;
    toast({
      tone: "success",
      title: total > 0 ? `Added ${total} ${total === 1 ? "medicine" : "medicines"} to your quote list` : "Those medicines are already on your list",
      action: { label: "View list", to: "/quote" },
    });
    if (total > 0) navigate("/quote");
  };

  const remove = (e: SentEnquiry) => {
    sentEnquiries.remove(e.reference);
    toast({ tone: "success", title: `Removed ${e.reference} from this device`, action: { label: "Undo", onClick: () => sentEnquiries.record(e) } });
  };

  return (
    <section aria-labelledby="past-title">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="past-title" className="text-lg font-bold text-ink-900">
            Sent from this device
          </h2>
          <p className="text-sm text-ink-500">Kept in this browser only. Your name, email and phone are not stored here.</p>
        </div>
      </div>
      <ul className="mt-3 space-y-3">
        {items.map((e) => {
          const names = [...e.lines.map((l) => titleCase(l.name)), ...e.requests.map((r) => r.text)];
          const count = names.length;
          return (
            <li key={e.reference} className="rounded-2xl border border-ink-200 bg-white p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="font-mono text-base font-semibold text-ink-900">{e.reference}</p>
                <p className="text-xs text-ink-500">
                  {new Date(e.sentAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  {CHANNEL[e.channel] ? ` · by ${CHANNEL[e.channel]}` : ""}
                </p>
              </div>
              <p className="mt-1 text-sm text-ink-700">
                <span className="font-medium">
                  {count} {count === 1 ? "medicine" : "medicines"}:
                </span>{" "}
                {names.slice(0, 3).join(", ")}
                {count > 3 ? `, and ${count - 3} more` : ""}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {onCheck ? (
                  <button type="button" onClick={() => onCheck(e.reference)} className="btn btn-sm btn-secondary">
                    <Search size={15} aria-hidden /> Check status
                  </button>
                ) : (
                  <Link to={`/enquiry-status?ref=${encodeURIComponent(e.reference)}`} className="btn btn-sm btn-secondary">
                    <Search size={15} aria-hidden /> Check status
                  </Link>
                )}
                <button type="button" onClick={() => again(e)} className="btn btn-sm btn-soft">
                  <RotateCcw size={15} aria-hidden /> Enquire again
                </button>
                <button
                  type="button"
                  onClick={() => remove(e)}
                  className="icon-btn ml-auto h-9 w-9 text-ink-500 hover:text-red-700"
                  aria-label={`Remove ${e.reference} from this device`}
                  title="Remove from this device"
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
