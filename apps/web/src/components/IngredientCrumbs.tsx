import { Link } from "react-router-dom";

export default function IngredientCrumbs({ name }: { name?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
      <Link to="/" className="hover:text-ink-800">Home</Link>
      <span aria-hidden className="mx-1.5">/</span>
      {name ? <Link to="/ingredients" className="hover:text-ink-800">Ingredients</Link> : <span className="text-ink-800">Ingredients</span>}
      {name && (<><span aria-hidden className="mx-1.5">/</span><span className="text-ink-800">{name}</span></>)}
    </nav>
  );
}
