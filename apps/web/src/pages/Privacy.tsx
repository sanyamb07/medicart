import { useEffect } from "react";
import PageHeader from "../components/PageHeader";
import { BRAND_NAME } from "../lib/brand";
import PrivacySettings from "../components/PrivacySettings";

export default function Privacy() {
  useEffect(() => {
    document.title = `Privacy choices | ${BRAND_NAME}`;
  }, []);
  return (
    <div className="page max-w-3xl py-8">
      <PageHeader
        className="mb-6"
        title="Privacy choices"
        intro={
          <p>
            Prescriptions and order details are used only to fulfil your orders and meet pharmacy record-keeping rules. They are never used for
            advertising.
          </p>
        }
      />
      <PrivacySettings />
    </div>
  );
}
