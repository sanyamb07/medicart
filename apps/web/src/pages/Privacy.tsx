import { useEffect } from "react";
import { BRAND_NAME } from "../lib/brand";
import PrivacySettings from "../components/PrivacySettings";

export default function Privacy() {
  useEffect(() => {
    document.title = `Privacy choices | ${BRAND_NAME}`;
  }, []);
  return (
    <div className="page max-w-3xl py-8">
      <h1 className="mb-2 text-2xl font-bold text-ink-900">Privacy choices</h1>
      <p className="mb-6 text-ink-600">
        Prescriptions and order details are used only to fulfil your orders and meet pharmacy record-keeping rules. They are
        never used for advertising.
      </p>
      <PrivacySettings />
    </div>
  );
}
