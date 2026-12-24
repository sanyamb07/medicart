import { productImage } from "../lib/illustration";
import { Link } from "react-router-dom";
import { FileText, ShoppingCart, Truck } from "lucide-react";
import { LIMITED_ORDERING, canOrder, SHOW_RX_LABEL, RX_TAG } from "../lib/features";
import type { Product } from "../types";
import { useAddToCart, useCart, useSetCartQty } from "../hooks/useCart";
import { useDeliveryEstimate } from "../hooks/useDelivery";
import { titleCase } from "../lib/categories";
import { ProductImage, QtyStepper, WishlistButton } from "./product/bits";
import { usdDiscountPercent, usdUnit } from "../lib/usdPrice";
import { isBulk, packStep, unitWord } from "../lib/bulk";
import { marketerShort } from "../lib/catalog";
import { productAlt } from "../lib/seoText";
import QuoteButton from "./QuoteButton";
import { useQuoteList } from "../lib/quote";
import WhatsAppButton from "./WhatsAppButton";

// The storefront's one product card. Information order follows how people
// actually scan a pharmacy listing: what is it (name, pack) → is it for me
// (salt, Rx) → what does it cost → can I get it → act.
export default function ProductCard({ product, eager = false, priority = false }: { product: Product; eager?: boolean; priority?: boolean }) {
  const { qtyOf } = useCart();
  const add = useAddToCart();
  const setQty = useSetCartQty();
  const { eta } = useDeliveryEstimate();
  const inCart = qtyOf(product.id);
  // Selected: already on the quote list, so a long catalogue shows at a
  // glance what has been picked.
  const listed = useQuoteList().some((l) => l.slug === product.slug);
  const name = titleCase(product.name);
  const href = `/products/${product.slug}`;
  // Strength is often already in the name ("Paracip 500mg"); don't repeat it.
  const squash = (v: string) => v.toLowerCase().replace(/\s+/g, "");
  const strength = product.strength && !squash(product.name).includes(squash(product.strength)) ? product.strength : null;
  const maker = product.brandName ?? marketerShort(product.manufacturerInfo);
  const form = [product.dosageForm && titleCase(product.dosageForm), strength, product.packSize].filter(Boolean).join(" · ");
  // The drawn form illustration is a stand-in, not the pack: it sits on a
  // tint and says so, while real pack photos fill a white frame.
  const isIllustration = !product.imageUrl || product.imageUrl.startsWith("/img/");

  return (
    <article className={`group relative flex h-full flex-col rounded-2xl border bg-white p-2 ${listed ? "border-brand-400 ring-1 ring-brand-400" : "border-ink-200 hover:border-ink-300"} transition-[box-shadow,border-color] duration-200 hover:shadow-cardHover has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand-600 has-[a:focus-visible]:ring-offset-2`}>
      <div className="relative">
        {/* One frame for every product: a soft neutral tile. Pack photos
            blend into it (multiply), illustrations sit on it and say so. */}
        <Link to={href} tabIndex={-1} aria-hidden className="block aspect-square overflow-hidden rounded-xl bg-ink-100">
          <ProductImage
            src={productImage(product)}
            alt={isIllustration ? "" : productAlt(product)}
            eager={eager}
            priority={priority}
            pad={isIllustration ? "px-7 pb-8 pt-6" : "p-4"}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>
        {product.requiresPrescription && (
          <span
            className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 text-xs font-semibold text-rx-700 ring-1 ring-inset ring-rx-200"
            title="Prescription required"
          >
            <FileText size={12} aria-hidden /> {SHOW_RX_LABEL ? "Rx" : RX_TAG}
          </span>
        )}
        {isIllustration && (
          <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-2xs font-medium text-ink-500">
            Illustration, not the pack
          </span>
        )}
        <WishlistButton slug={product.slug} name={name} className="absolute right-2 top-2 z-10" />
      </div>

      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        {/* Who makes it, then what it is: the order people check a pack in. */}
        <p className="truncate text-xs font-medium text-ink-500" title={maker ?? undefined}>{maker || "\u00a0"}</p>
        <h3 className="mt-0.5 min-h-[2.5rem] font-sans text-[15px] font-semibold leading-5 tracking-normal text-ink-900 line-clamp-2">
          <Link to={href} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
            {name}
          </Link>
        </h3>
        <p className="mt-1 truncate text-xs text-ink-500 tabular" title={form || undefined}>{form || "\u00a0"}</p>
        {/* The salt is what a pharmacy shopper compares on; always show it. */}
        <p className="mt-2 truncate rounded-md bg-ink-50 px-2 py-1 text-xs text-ink-700" title={product.genericName ?? undefined}>
          {product.genericName ? (
            <>
              <span className="text-ink-500">Contains </span>
              {titleCase(product.genericName)}
            </>
          ) : (
            <span className="text-ink-500">Composition not listed</span>
          )}
        </p>

        {!canOrder(product) ? (
          <div className="relative z-10 mt-auto flex gap-2 pt-3">
            <QuoteButton product={product} className="btn-sm min-w-0 flex-1" />
            {/* Phones: one clear action per card; WhatsApp is on the product page. */}
            <WhatsAppButton product={product} iconOnly className="btn-sm hidden shrink-0 px-2.5 sm:inline-flex" />
          </div>
        ) : (
        <div className="mt-auto pt-3">
          {/* Fixed two-line price block so every card in a row lines up. */}
          <div className="flex items-center gap-2 whitespace-nowrap tabular">
            <span className="text-lg font-bold leading-none text-ink-900">{usdUnit(product.pricePaise)}</span>
            {isBulk(product.dosageForm) && <span className="text-xs text-ink-500">/ {unitWord(product.dosageForm, 1)}</span>}
          </div>
          <p className="mt-1 flex min-h-[1.25rem] items-center gap-1.5 whitespace-nowrap text-xs text-ink-500 tabular">
            {usdDiscountPercent(product.pricePaise, product.mrpPaise) > 0 ? (
              <>
                <span>
                  MRP <span className="line-through">{usdUnit(product.mrpPaise)}</span>
                </span>
                <span className="badge badge-save">{usdDiscountPercent(product.pricePaise, product.mrpPaise)}% off</span>
              </>
            ) : LIMITED_ORDERING ? (
              "Pay after we confirm"
            ) : (
              "MRP, incl. taxes"
            )}
          </p>
          <p className="mt-1.5 flex items-center gap-1 text-xs text-ink-500 min-h-[1rem]">
            {!product.inStock ? (
              <span className="font-medium text-red-700">Currently unavailable</span>
            ) : eta ? (
              <>
                <Truck size={13} className="text-brand-600" aria-hidden /> Delivery in {eta}
              </>
            ) : (
              <span className="text-save-700 font-medium">{LIMITED_ORDERING ? "Order online" : "In stock"}</span>
            )}
          </p>

          {/* relative z-10 lifts actions above the card-wide link overlay */}
          <div className="relative z-10 mt-3">
            {inCart > 0 ? (
              <QtyStepper
                size="sm"
                qty={inCart}
                max={Math.min(product.maxQtyPerOrder, product.availableQty)}
                step={packStep(product.dosageForm)}
                busy={setQty.isPending}
                label={name}
                onChange={(q) => setQty.mutate({ productId: product.id, qty: q })}
              />
            ) : (
              <button
                type="button"
                onClick={() => add.mutate({ productId: product.id, qty: packStep(product.dosageForm), pricePaise: product.pricePaise, name })}
                disabled={!product.inStock || add.isPending}
                aria-label={`Add ${name} to cart`}
                className="btn btn-sm btn-primary w-full"
              >
                {!product.inStock ? "Out of stock" : add.isPending ? "Adding…" : (
                  <>
                    <ShoppingCart size={15} /> Add to cart
                  </>
                )}
              </button>
            )}
          </div>
        </div>
        )}
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="rounded-2xl border border-ink-200 bg-white p-2" aria-hidden>
      <div className="skeleton aspect-square rounded-xl" />
      <div className="skeleton mt-3 h-3 w-1/3" />
      <div className="skeleton mt-2 h-4 w-full" />
      <div className="skeleton mt-1.5 h-4 w-2/3" />
      <div className="skeleton mt-5 h-5 w-1/2" />
      <div className="skeleton mt-3 h-9 w-full rounded-lg" />
    </div>
  );
}
