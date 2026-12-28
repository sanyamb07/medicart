import { useQueries, useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { guideSections } from "../components/product/MedicineGuide";
import IngredientCrumbs from "../components/IngredientCrumbs";
import BusinessCta from "../components/BusinessCta";
import NotFound from "../components/NotFound";
import { LabelText } from "../components/product/LabelText";
import { api, type Envelope } from "../lib/api";
import { marketerShort } from "../lib/catalog";
import { titleCase } from "../lib/categories";
import { INGREDIENTS, ingredientPath, ingredientProducts, strengthLabel, strengthOrder } from "../lib/ingredients";
import { productPath } from "../lib/paths";
import { useSeo } from "../lib/seo";
import { breadcrumbs, collectionPage, listOf } from "../lib/seoText";
import type { MedicineInfo, Product } from "../types";

const FORM_PLURAL: Record<string, string> = {
  TABLET: "Tablets", CAPSULE: "Capsules", INJECTION: "Injections", CREAM: "Creams", GEL: "Gels", OINTMENT: "Ointments", LOTION: "Lotions",
  DROPS: "Drops", SYRUP: "Syrups", SUSPENSION: "Suspensions", SOLUTION: "Solutions", SPRAY: "Sprays", INHALER: "Inhalers", POWDER: "Powders", SACHET: "Sachets",
};
const formName = (f: string) => FORM_PLURAL[f] ?? "Other or unconfirmed forms";
// A tablet is not sold as 5% or in 60 ml: the recorded form is wrong, so the
// page does not repeat it.
const formOf = (p: Product) =>
  !p.dosageForm || !FORM_PLURAL[p.dosageForm] || (/^(TABLET|CAPSULE)$/.test(p.dosageForm) && /%|\d\s*(ml|gm?)\b/i.test(`${p.strength ?? ""} ${p.packSize ?? ""}`) && !/^\s*\d+(\.\d+)?\s*gm?\s*$/i.test(p.strength ?? ""))
    ? "OTHER"
    : p.dosageForm;
const link = "font-semibold text-brand-700 hover:underline";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export default function Ingredient() {
  const { slug = "" } = useParams();
  const ingredient = INGREDIENTS.find((i) => i.slug === slug);
  const { data, isLoading } = useQuery({
    queryKey: ["ingredient", slug],
    queryFn: () => ingredientProducts(ingredient!),
    enabled: !!ingredient,
    staleTime: 5 * 60_000,
  });
  const products = data?.data ?? [];

  const groups = new Map<string, Product[]>();
  for (const p of products) {
    const f = formOf(p);
    groups.set(f, [...(groups.get(f) ?? []), p]);
  }
  const forms = [...groups].sort((a, b) => (a[0] === "OTHER" ? 1 : b[0] === "OTHER" ? -1 : b[1].length - a[1].length));
  // The medicine guide depends on the form (a cream is not used like a
  // tablet), so each form shows the guide of its own first product.
  const known = forms.filter(([f]) => f !== "OTHER");
  const infos = useQueries({
    queries: known.map(([, ps]) => ({
      queryKey: ["product-info", ps[0].slug],
      queryFn: () => api.get<Envelope<MedicineInfo>>(`/api/v1/products/${ps[0].slug}/info`),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });

  const name = ingredient?.name ?? "";
  const strengths = [...new Set(products.map((p) => strengthLabel(p.strength)).filter((s): s is string => !!s))].sort((a, b) => strengthOrder(a) - strengthOrder(b));
  const companies = [...new Set(products.map((p) => p.maker?.name ?? marketerShort(p.manufacturerInfo)).filter((s): s is string => !!s))].sort((a, b) => a.localeCompare(b));
  const formList = forms.filter(([f]) => f !== "OTHER").map(([f]) => formName(f).toLowerCase());
  const noStrength = products.filter((p) => !p.strength).length;
  const path = ingredientPath(slug);

  useSeo({
    title: `${name}: Indian Brands, Strengths & Companies`,
    description: `${count(products.length, "product")} listed with ${name} as the only ingredient${formList.length ? `: ${listOf(formList.slice(0, 3))}` : ""}. Compare strengths, packs and marketing companies.`,
    path,
    noindex: !ingredient || (!isLoading && products.length === 0),
    jsonLd: [collectionPage(`${name} products`, path), breadcrumbs([{ name: "Ingredients", path: "/ingredients" }, { name }])],
  });
  if (!ingredient) return <NotFound />;

  // The same guide text for two forms is shown once.
  const seen = new Set<string>();
  const guides = known.flatMap(([form], i) => {
    const info = infos[i]?.data?.data;
    if (!info) return [];
    const key = JSON.stringify([info.guide?.uses, info.guide?.howItWorks, info.uses]);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ form, info }];
  });

  return (
    <div className="page max-w-5xl py-8 sm:py-10">
      <IngredientCrumbs name={name} />
      <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">{name}</h1>
      {isLoading ? (
        <div className="skeleton mt-4 h-40 rounded-2xl" role="status" aria-label="Loading" />
      ) : (
        <>
          <p className="mt-3 max-w-3xl leading-relaxed text-ink-700">
            OneTrueDose lists {count(products.length, "product")} marketed in India with {name} as the only active ingredient
            {formList.length > 0 && <>, as {listOf(formList)}</>}. Combinations with other ingredients are listed separately.
          </p>
          <dl className="mt-5 grid gap-px overflow-hidden rounded-2xl border border-ink-200 bg-ink-200 text-sm sm:grid-cols-2">
            <Fact label="Strengths listed" value={strengths.join(", ") || "None confirmed yet"} note={noStrength > 0 ? `${count(noStrength, "listing")} without a confirmed strength` : undefined} />
            <Fact label="Marketing companies named" value={companies.join(", ") || "None confirmed yet"} note="The factory named on the pack can be a different company" />
          </dl>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-ink-600">
            A listing does not mean a product is approved in your country. See{" "}
            <Link to="/trust/regulatory-transparency" className={link}>what our listings do and do not confirm</Link>.
          </p>

          <BusinessCta heading={`Buying ${name} for a licensed business?`} products={name}>
            Say which strength{strengths.length > 1 ? ` (${strengths.length} are listed)` : ""}, form, pack and quantity you need, and the
            destination country. Brand names differ between companies, so the ingredient, strength and form are what make quotations comparable. We
            check your company and licence before any quotation.{" "}
            <Link to="/guides/documents-to-request-indian-pharmaceutical-supplier" className={link}>Documents to ask a supplier for</Link>.
          </BusinessCta>

          <h2 className="section-title mt-10">Products by form</h2>
          {forms.map(([form, ps]) => (
            <FormTable key={form} form={form} products={ps} />
          ))}

          {guides.map(({ form, info }) => (
            <Guide key={form} name={name} form={guides.length > 1 ? form : null} info={info} />
          ))}
          <p className="mt-6 text-xs leading-relaxed text-ink-500">
            General information about the ingredient, not about any one brand. Our pharmacist has not yet reviewed it. It does not replace advice from
            a doctor or pharmacist, or the leaflet in the pack.
          </p>
        </>
      )}
    </div>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-white px-4 py-3">
      <dt className="text-xs font-medium text-ink-500">{label}</dt>
      <dd className="mt-1 font-semibold text-ink-900">{value}</dd>
      {note && <dd className="mt-1 text-xs text-ink-500">{note}</dd>}
    </div>
  );
}

function FormTable({ form, products }: { form: string; products: Product[] }) {
  const rows = [...products].sort((a, b) => strengthOrder(strengthLabel(a.strength) ?? "") - strengthOrder(strengthLabel(b.strength) ?? "") || a.name.localeCompare(b.name));
  return (
    <section className="mt-5" aria-label={formName(form)}>
      <h3 className="font-sans text-lg font-semibold text-ink-900">
        {formName(form)} <span className="font-normal text-ink-500">({products.length})</span>
      </h3>
      <div className="mt-2 overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="hidden bg-ink-50 text-ink-600 sm:table-header-group">
            <tr>
              <th className="px-4 py-2.5 font-medium">Product</th>
              <th className="px-4 py-2.5 font-medium">Strength</th>
              <th className="px-4 py-2.5 font-medium">Marketing company</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {rows.map((p) => {
              const maker = p.maker?.name ?? marketerShort(p.manufacturerInfo);
              const strength = strengthLabel(p.strength);
              return (
                <tr key={p.id} className="block px-4 py-2 sm:table-row sm:p-0">
                  <td className="block sm:table-cell sm:px-4 sm:py-2.5">
                    <Link to={productPath(p.slug)} className="tap inline-block py-1 font-semibold text-brand-700 hover:underline">{titleCase(p.name)}</Link>
                    {p.packSize && <span className="text-ink-500"> · {p.packSize}</span>}
                  </td>
                  <td className="inline text-ink-700 sm:table-cell sm:px-4 sm:py-2.5">{strength ?? <span className="text-ink-500">Strength not confirmed</span>}</td>
                  <td className="inline text-ink-700 before:content-['_·_'] sm:table-cell sm:px-4 sm:py-2.5 sm:before:content-none">{maker ?? <span className="text-ink-500">Company not confirmed</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// How to take it depends on the product and stays on the product pages.
const GUIDE_PARTS = ["warning", "benefits", "how", "interactions"];
const TITLES: Record<string, string> = { warning: "Important warning", benefits: "What it is used for", how: "How it works", interactions: "Main interactions" };

function Guide({ name, form, info }: { name: string; form: string | null; info: MedicineInfo }) {
  const parts = info.guide ? guideSections(name, info.guide).filter((s) => GUIDE_PARTS.includes(s.id)) : [];
  if (parts.length === 0 && !info.infoSource) return null;
  return (
    <section className="mt-10">
      <h2 className="section-title">
        About {name}
        {form && ` ${formName(form).toLowerCase()}`}
      </h2>
      <div className="mt-4 divide-y divide-ink-200 overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
        {parts.map((s) => (
          <div key={s.id} className={`p-5 sm:p-6 ${s.tone === "warn" ? "bg-red-50/50" : ""}`}>
            <h3 className={`font-sans text-base font-semibold ${s.tone === "warn" ? "text-red-800" : "text-ink-900"}`}>{TITLES[s.id]}</h3>
            <div className="mt-2 max-w-3xl leading-relaxed text-ink-700">{s.body}</div>
          </div>
        ))}
        {info.infoSource && (
          <div className="p-5 sm:p-6">
            <h3 className="font-sans text-base font-semibold text-ink-900">Official US label information</h3>
            <p className="mt-2 max-w-3xl leading-relaxed text-ink-700">
              Quoted from a US label for the same ingredient. It does not describe the products listed here or show that they are approved in the US.{" "}
              {info.infoSourceUrl && (
                <a href={info.infoSourceUrl} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${link}`}>
                  View the label <ExternalLink size={13} aria-hidden />
                </a>
              )}
            </p>
            <div className="mt-3"><LabelText info={info} /></div>
          </div>
        )}
      </div>
    </section>
  );
}
