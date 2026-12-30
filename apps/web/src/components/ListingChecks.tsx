import { Check, ChevronDown, CircleDashed, Info } from "lucide-react";
import type { MedicineInfo, Product } from "../types";

type Row = { label: string; state: "yes" | "no" | "note"; text: string };

/** What OneTrueDose has and hasn't checked for one listing. These are
 *  separate things: a listed product is not a verified one, and neither
 *  means it is approved in the buyer's country or in stock. */
export function listingChecks(product: Product, info: MedicineInfo | undefined, illustration: boolean): Row[] {
  const photo: Row =
    info?.imageVerification === "VERIFIED" && !illustration
      ? { label: "Pack photo", state: "yes", text: "Checked against the manufacturer's pack." }
      : { label: "Pack photo", state: "no", text: illustration ? "Not available: the picture is an illustration." : "Not yet checked." };
  const ingredients: Row = !product.genericName
    ? { label: "Ingredients", state: "no", text: "Not listed for this product yet." }
    : info?.infoSource && !(info.unmatchedIngredients?.length)
      ? { label: "Ingredients", state: "yes", text: `Matched to a reference record (${info.infoSource}).` }
      : { label: "Ingredients", state: "no", text: "As listed by the supplier; not yet checked by us." };
  const maker: Row = !product.manufacturer
    ? { label: "Manufacturer", state: "no", text: "Manufacturer information is not yet verified for this listing." }
    : info?.manufacturerSourceUrl || info?.officialProductUrl
      ? { label: "Manufacturer", state: "yes", text: `${product.manufacturer}, confirmed on the maker's own website.` }
      : { label: "Manufacturer", state: "no", text: `${product.manufacturer} is named in the listing; not yet verified with the maker.` };
  return [
    { label: "Listed in the catalogue", state: "yes", text: "Marketed in India and listed for enquiries." },
    photo,
    ingredients,
    maker,
    { label: "Approval in your country", state: "note", text: "Not checked by OneTrueDose. Being listed here does not mean it is approved where you are." },
    { label: "Availability and price", state: "note", text: "Confirmed only in the supplier's quotation." },
  ];
}

const ICON = {
  yes: <Check size={15} className="mt-0.5 shrink-0 text-brand-700" aria-hidden />,
  no: <CircleDashed size={15} className="mt-0.5 shrink-0 text-ink-400" aria-hidden />,
  note: <Info size={15} className="mt-0.5 shrink-0 text-accent-700" aria-hidden />,
};
const SR = { yes: "Checked: ", no: "Not checked: ", note: "" };

export default function ListingChecks({ product, info, illustration }: { product: Product; info?: MedicineInfo; illustration: boolean }) {
  const rows = listingChecks(product, info, illustration);
  const checked = rows.filter((r) => r.state === "yes").length;
  return (
    <details className="group mt-3 rounded-xl border border-ink-200 bg-white text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium text-ink-800 [&::-webkit-details-marker]:hidden">
        <span>
          What this listing confirms <span className="font-normal text-ink-500">· {checked} of 4 checked</span>
        </span>
        <ChevronDown size={16} className="shrink-0 text-ink-500 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="space-y-2.5 border-t border-ink-100 px-4 py-3">
        {rows.map((r) => (
          <li key={r.label} className="flex gap-2">
            {ICON[r.state]}
            <span>
              <span className="sr-only">{SR[r.state]}</span>
              <strong className="font-semibold text-ink-800">{r.label}.</strong> <span className="text-ink-600">{r.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
