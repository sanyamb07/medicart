import { Building2, MessageCircle, UserRound } from "lucide-react";
import { Photo } from "./Photo";
import { Link } from "react-router-dom";
import { BRAND_NAME } from "../lib/brand";
import { channelHref, useSupportConfig } from "../lib/support";
import { trackContactLink } from "../lib/visit";

// Two ways to reach the team, kept apart from the first tap: a business starts
// with the enquiry form (its details are checked before any quotation), anyone
// else gets help with the website. The WhatsApp messages name the kind of
// contact and the page, so staff can tell them apart, and never a medicine:
// WhatsApp's business policy does not allow dealing in medicines there.
const MESSAGES = {
  business: `Hello ${BRAND_NAME}. I represent a business and need help with the business enquiry process. (Website: business)`,
  individual: `Hello ${BRAND_NAME}. I need help with the website or an enquiry I sent. (Website: support)`,
};

export default function ContactPaths() {
  // No WhatsApp number, or the settings can't be loaded: the forms still work.
  const whatsapp = useSupportConfig().data?.channels.find((c) => c.key === "whatsapp");
  const button = (audience: keyof typeof MESSAGES, label: string) =>
    whatsapp && (
      <a
        href={channelHref(whatsapp, MESSAGES[audience])}
        target="_blank"
        rel="noreferrer"
        onClick={() => trackContactLink("whatsapp", audience)}
        className="btn btn-secondary btn-sm w-full"
      >
        <MessageCircle size={15} className="text-[#15803d]" aria-hidden /> {label}
      </a>
    );
  return (
    <section aria-label="Choose how to contact us" className="mt-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col overflow-hidden rounded-2xl border border-brand-200 bg-brand-50 p-4">
          <div className="-mx-4 -mt-4 mb-3 hidden aspect-[16/7] bg-ink-100 sm:block">
            <Photo name="business" alt="A man taking a medicine box from a shelf of stock" sizes="(min-width: 640px) 20rem, 92vw" className="object-[60%_30%]" />
          </div>
          <h2 className="flex items-center gap-2 font-sans text-base font-semibold text-ink-900">
            <Building2 size={18} className="shrink-0 text-brand-700" aria-hidden /> For businesses
          </h2>
          <p className="mb-3 mt-1.5 flex-1 text-sm leading-relaxed text-ink-700">
            Pharmacies, distributors, importers and hospitals: send your product list on the business form.
          </p>
          <div className="space-y-2">
            <Link to="/business-enquiry" className="btn btn-primary btn-sm w-full">
              Send a business enquiry
            </Link>
            {button("business", "Business help on WhatsApp")}
          </div>
        </div>
        <div className="flex flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white p-4">
          <div className="-mx-4 -mt-4 mb-3 hidden aspect-[16/7] bg-ink-100 sm:block">
            <Photo name="individuals" alt="A woman at her kitchen table reading the label on a medicine box" sizes="(min-width: 640px) 20rem, 92vw" className="object-[70%_35%]" />
          </div>
          <h2 className="flex items-center gap-2 font-sans text-base font-semibold text-ink-900">
            <UserRound size={18} className="shrink-0 text-brand-700" aria-hidden /> For individuals
          </h2>
          <p className="mb-3 mt-1.5 flex-1 text-sm leading-relaxed text-ink-700">Help with using this website or with an enquiry you already sent.</p>
          <div className="space-y-2">
            <Link to="/enquiry-status" className="btn btn-secondary btn-sm w-full">
              Check an enquiry
            </Link>
            {button("individual", "Website help on WhatsApp")}
          </div>
        </div>
      </div>
      {whatsapp && (
        <p className="mt-3 text-xs leading-relaxed text-ink-600">
          WhatsApp is for general questions. Please don't send medicine orders, prescriptions or health details there: use the forms on this website.
        </p>
      )}
    </section>
  );
}
