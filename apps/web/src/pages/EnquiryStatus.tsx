import { useRef, useState } from "react";
import PageHeader from "../components/PageHeader";
import { Link, useSearchParams } from "react-router-dom";
import { BRAND_NAME } from "../lib/brand";
import { useSeo } from "../lib/seo";
import { EnquiryStatusForm } from "../components/support/SupportForms";
import PastEnquiries from "../components/PastEnquiries";

export default function EnquiryStatus() {
  const [params] = useSearchParams();
  useSeo({ title: "Your enquiries", description: `Check the status of your ${BRAND_NAME} medicine enquiry.`, path: "/enquiry-status", noindex: true });
  // "Check status" on an enquiry below fills in its reference (a new form,
  // so the reference field starts with it).
  const [reference, setReference] = useState(params.get("ref") ?? "");
  const [round, setRound] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);
  const check = (ref: string) => {
    setReference(ref);
    setRound((n) => n + 1);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
      formRef.current?.querySelectorAll("input")[1]?.focus({ preventScroll: true });
    });
  };
  return (
    <div className="page max-w-2xl py-6 sm:py-8">
      <PageHeader
        className="mb-5"
        title="Your enquiries"
        intro={
          <p>
            Check where an enquiry is: enter the reference from your confirmation (QR-…) and the email address or phone number you used. We ask for both so
            that only you can see it.
          </p>
        }
      />
      <div ref={formRef} className="scroll-mt-40 rounded-2xl border border-ink-200 bg-white p-5">
        <EnquiryStatusForm key={`${reference}-${round}`} initialReference={reference} />
      </div>
      <p className="mt-4 text-sm text-ink-600">
        The quotation itself is sent on the channel you used. For anything else, see{" "}
        <Link to="/trust" className="font-medium text-brand-700 underline underline-offset-2">
          Trust &amp; safety
        </Link>
        .
      </p>
      <div className="mt-10">
        <PastEnquiries onCheck={check} />
      </div>
    </div>
  );
}
