import { ChevronRight } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { Link } from "react-router-dom";
import IngredientCrumbs from "../components/IngredientCrumbs";
import { INGREDIENTS, ingredientPath } from "../lib/ingredients";
import { useSeo } from "../lib/seo";
import { breadcrumbs } from "../lib/seoText";

/** /ingredients: every ingredient that has its own page. */
export default function Ingredients() {
  useSeo({
    title: "Medicines by active ingredient",
    description: "Find medicines marketed in India by active ingredient, with the strengths, forms and marketing companies listed for each.",
    path: "/ingredients",
    jsonLd: breadcrumbs([{ name: "Ingredients" }]),
  });
  const sorted = [...INGREDIENTS].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="page max-w-4xl py-8 sm:py-10">
      <IngredientCrumbs />
      <PageHeader
        className="mt-3"
        eyebrow="Browse by ingredient"
        title="Medicines by active ingredient"
        intro={
          <p>
            Each page lists the products that contain only that ingredient, with their strengths, forms and marketing companies. For anything else,{" "}
            <Link to="/products" className="font-semibold text-brand-700 hover:underline">search the full catalogue</Link>.
          </p>
        }
      />
      <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((i) => (
          <li key={i.slug}>
            <Link to={ingredientPath(i.slug)} className="flex min-h-12 items-center justify-between rounded-xl border border-ink-200 bg-white px-4 py-3 font-semibold text-ink-900 hover:border-brand-300">
              {i.name} <ChevronRight size={16} className="text-ink-400" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
