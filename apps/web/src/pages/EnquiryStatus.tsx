import { Link, useSearchParams } from "react-router-dom";
import { BRAND_NAME } from "../lib/brand";
import { useSeo } from "../lib/seo";
import { EnquiryStatusForm } from "../components/support/SupportForms";

export default function EnquiryStatus() {
  const [params] = useSearchParams();
  useSeo({ title: "Check enquiry status", description: `Check the status of your ${BRAND_NAME} medicine enquiry.`, path: "/enquiry-status", noindex: true });
  return (
    <div className="page max-w-2xl py-8">
      <h1 className="text-2xl font-bold text-ink-900">Check enquiry status</h1>
      <p className="mb-5 mt-2 text-ink-600">
        Enter the reference from your confirmation (QR-…) and the email address or phone number you used. We ask for both so that only you can see your enquiry.
      </p>
      <div className="rounded-2xl border border-ink-200 bg-white p-5">
        <EnquiryStatusForm initialReference={params.get("ref") ?? ""} />
      </div>
      <p className="mt-4 text-sm text-ink-600">
        The quotation itself is sent on the channel you used. For anything else, see{" "}
        <Link to="/trust" className="font-medium text-brand-700 underline underline-offset-2">
          Trust &amp; safety
        </Link>
        .
      </p>
    </div>
  );
}
