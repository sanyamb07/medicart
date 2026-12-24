import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { BRAND_NAME } from "../lib/brand";
import { CATALOGUE_ONLY, QUOTES_ONLY } from "../lib/features";
import { useNoIndex } from "../lib/seo";
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { useSavedMakers, useWishlist } from "../lib/prefs";
import { api, type Envelope } from "../lib/api";
import type { MakerSummary } from "../types";
import ProductCard, { ProductCardSkeleton } from "../components/ProductCard";
import { MakerTile, MakerTileSkeleton } from "../components/MakerTile";
import { useProductsBySlug } from "../components/ProductRail";

// Saved products and manufacturers are stored on this device (see lib/prefs).
// Product details are fetched live, so a saved item never shows stale data.
export default function Wishlist() {
  useNoIndex();
  const wishlist = useWishlist();
  const makers = useSavedMakers();
  const { products, loading } = useProductsBySlug(wishlist.slugs);
  const { data: allMakers, isLoading: makersLoading } = useQuery({
    queryKey: ["manufacturers"],
    queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"),
    staleTime: 10 * 60_000,
    enabled: makers.slugs.length > 0,
  });
  const savedMakers = makers.slugs.map((s) => allMakers?.data.find((m) => m.slug === s)).filter((m): m is MakerSummary => !!m);
  const title = QUOTES_ONLY ? "Saved" : "Your wishlist";
  useEffect(() => {
    document.title = `${title} | ${BRAND_NAME}`;
  }, [title]);
  const nothing = wishlist.slugs.length === 0 && makers.slugs.length === 0;

  return (
    <div className="page py-8">
      <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">{title}</h1>
      <p className="mt-1 text-sm text-ink-500">Saved on this device</p>

      {nothing ? (
        <div className="mx-auto mt-10 max-w-md rounded-2xl border border-ink-200/80 bg-white p-10 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-ink-100 text-brand-700">
            <Heart size={28} />
          </span>
          <h2 className="mt-4 text-xl font-bold text-ink-900">Nothing saved yet</h2>
          <p className="mt-2 text-ink-600">
            {QUOTES_ONLY
              ? "Tap the heart on a product, or Save manufacturer on a company's page, to keep it here."
              : CATALOGUE_ONLY
                ? "Tap the heart on any product to keep it here for later."
                : "Tap the heart on any product to keep it here for later, with its current price and stock."}
          </p>
          <Link to="/products" className="btn btn-primary mt-6">
            Browse products
          </Link>
        </div>
      ) : (
        <>
          {makers.slugs.length > 0 && (
            <section aria-labelledby="saved-makers" className="mt-6">
              <h2 id="saved-makers" className="text-lg font-bold text-ink-900">
                Manufacturers <span className="font-normal text-ink-500">· {makers.slugs.length}</span>
              </h2>
              <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {makersLoading
                  ? makers.slugs.slice(0, 4).map((s) => (
                      <li key={s}>
                        <MakerTileSkeleton />
                      </li>
                    ))
                  : savedMakers.map((m) => (
                      <li key={m.slug}>
                        <MakerTile maker={m} />
                      </li>
                    ))}
              </ul>
            </section>
          )}
          {wishlist.slugs.length > 0 && (
            <section aria-labelledby="saved-products" className="mt-8">
              <h2 id="saved-products" className="text-lg font-bold text-ink-900">
                Products <span className="font-normal text-ink-500">· {wishlist.slugs.length}</span>
              </h2>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
                {loading && products.length === 0
                  ? wishlist.slugs.slice(0, 8).map((s) => (
                      <li key={s}>
                        <ProductCardSkeleton />
                      </li>
                    ))
                  : products.map((p) => (
                      <li key={p.id}>
                        <ProductCard product={p} />
                      </li>
                    ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
