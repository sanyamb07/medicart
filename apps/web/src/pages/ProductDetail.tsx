import QuoteButton from "../components/QuoteButton";
import PriceRequest from "../components/PriceRequest";
import ListingChecks from "../components/ListingChecks";
import { productImage } from "../lib/illustration";
import { useEffect, useState } from "react";
import { useSeo } from "../lib/seo";
import { useMarket } from "../hooks/useMarket";
import { Link, Navigate, useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgeIndianRupee,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FileUp,
  FlaskConical,
  ExternalLink,
  Info,
  Lock,
  Pill,
  ShieldAlert,
  ShoppingCart,
  Truck,
  Flag,
} from "lucide-react";
import { api, ApiError, type Envelope } from "../lib/api";
import { formatUsd, pillUsdCents, usdDiscountPercent, usdFlat, usdLine, usdUnit } from "../lib/usdPrice";
import { isBulk, PACK_SIZES, packName, packStep, unitWord } from "../lib/bulk";
import { CATALOGUE_NOTICE_LONG, CATALOGUE_ONLY, LIMITED_ORDERING, MARKETPLACE, QUOTES_ONLY, canOrder, SHOW_RX_LABEL, RX_TAG } from "../lib/features";
import type { MedicineInfo, Product, ProductPhoto } from "../types";
import { track } from "../lib/analytics";
import { recordView, useRecentlyViewed } from "../lib/prefs";
import { compositionKey } from "../lib/catalog";
import { ingredientOf, ingredientPath } from "../lib/ingredients";
import { Expandable, LabelText } from "../components/product/LabelText";
import { categoryPath, makerPath, productPath } from "../lib/paths";
import { productAlt, productSeo } from "../lib/seoText";
import ProductGallery from "../components/product/ProductGallery";
import { illustrationTint } from "../lib/tint";
import { titleCase } from "../lib/categories";
import { useAddToCart, useCart, useSetCartQty } from "../hooks/useCart";
import { useDeliveryEstimate } from "../hooks/useDelivery";
import ProductRail, { useProductsBySlug } from "../components/ProductRail";
import { Price, ProductImage, QtyStepper, WishlistButton } from "../components/product/bits";
import PinSelector from "../components/PinSelector";
import { guideSections } from "../components/product/MedicineGuide";
import WhatsAppButton from "../components/WhatsAppButton";
import { canWhatsApp } from "../lib/whatsapp";

const FORM_IMAGES = new Set([
  "capsule", "cream", "device", "drops", "gel", "inhaler", "injection", "lotion", "ointment", "powder", "sachet", "solution", "spray", "suspension", "syrup", "tablet",
]);

export default function ProductDetail() {
  const { slug = "" } = useParams();
  const { market } = useMarket();
  const [qty, setQty] = useState(1);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["product", slug],
    queryFn: () => api.get<Envelope<{ product: Product; related: Product[] }>>(`/api/v1/products/${slug}`),
  });
  const product = data?.data.product;
  // Structured medicine information (uses, precautions, side effects…) from
  // the enrichment pipeline. Optional: the page works without it.
  const { data: infoData } = useQuery({
    queryKey: ["product-info", slug],
    queryFn: () => api.get<Envelope<MedicineInfo>>(`/api/v1/products/${slug}/info`),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const info = infoData?.data;

  useEffect(() => {
    setQty(1);
  }, [slug]);

  useEffect(() => {
    if (!product) return;
    track("product_viewed", { productId: product.id, pricePaise: product.pricePaise });
    recordView(product.slug);
  }, [product]);

  const notFound = error instanceof ApiError && error.status === 404;
  useSeo(
    product
      ? productSeo(product, info, { code: market.currency, minorUnits: market.currencyMinorUnits })
      : { title: notFound ? "Product not found" : "Product", path: productPath(slug), noindex: notFound },
  );

  if (isLoading) return <DetailSkeleton />;
  // A failed background refresh keeps showing the product we already have.
  if (!data || !product || (isError && notFound)) {
    return (
      <div className="page max-w-xl py-20 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
          <Pill size={26} />
        </span>
        <h1 className="mt-4 text-2xl font-bold text-ink-900">{notFound ? "We couldn't find that product" : "Something went wrong"}</h1>
        <p className="mt-2 text-ink-600">
          {notFound ? "It may have been renamed or is no longer listed." : "Please check your connection and try again."}
        </p>
        <Link to="/products" className="btn btn-primary mt-6">
          Browse all products
        </Link>
      </div>
    );
  }

  // The product was renamed: the API answered the old address with the new one.
  if (product.slug !== slug) return <Navigate to={productPath(product.slug)} replace />;

  const related = data.data.related;
  const name = titleCase(product.name);
  const form = product.dosageForm?.toLowerCase() ?? "";
  // Every image that is still a drawing (not a verified photo of this pack)
  // is labelled as one, so nobody mistakes it for the product they'll receive.
  const isIllustration = !product.photos?.length && (!product.imageUrl || product.imageUrl.startsWith("/img/") || (info ? info.imageStatus !== "verified" : false));
  const illustration = productImage(product) ?? (FORM_IMAGES.has(form) ? `/img/forms/${form}.svg` : null);
  // Older API answers have no photo list: the main photo is still shown.
  const photos: ProductPhoto[] = product.photos?.length
    ? product.photos
    : isIllustration || !product.imageUrl
      ? []
      : [{ url: product.imageUrl, type: "FRONT", width: null, height: null }];
  const onPhoto = (
    <>
      <WishlistButton slug={product.slug} name={name} className="absolute right-4 top-4 h-11 w-11" />
      {product.requiresPrescription && (
        <span className="badge badge-rx absolute left-4 top-4 px-2 py-1 text-sm">
          <FileText size={14} /> {SHOW_RX_LABEL ? "Prescription required" : RX_TAG}
        </span>
      )}
    </>
  );
  const category = product.categories?.[0];
  const ingredientPage = QUOTES_ONLY ? ingredientOf(product.genericName) : undefined;

  return (
    <div className="pb-28 md:pb-0">
      <div className="page py-5 sm:py-8">
        <nav aria-label="Breadcrumb" className="mb-5 text-sm text-ink-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link to="/" className="hover:text-ink-800">Home</Link>
            </li>
            <li aria-hidden><ChevronRight size={14} /></li>
            {category ? (
              <li>
                <Link to={categoryPath(category.slug)} className="hover:text-ink-800">{category.name}</Link>
              </li>
            ) : (
              <li>
                <Link to="/products" className="hover:text-ink-800">Products</Link>
              </li>
            )}
            <li aria-hidden><ChevronRight size={14} /></li>
            <li className="max-w-[16rem] truncate font-medium text-ink-800" aria-current="page">{name}</li>
          </ol>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
          {/* Gallery */}
          <div className="min-w-0 lg:sticky lg:top-36 lg:self-start">
            {photos.length > 0 ? (
              <ProductGallery key={product.slug} photos={photos} alt={productAlt(product)}>
                {onPhoto}
              </ProductGallery>
            ) : (
              <div className={`relative aspect-[5/4] overflow-hidden rounded-3xl border border-ink-200 lg:aspect-square ${illustrationTint(product.genericName ?? product.name)}`}>
                <ProductImage src={illustration} alt={`Illustration of a ${form || "medicine"} pack`} pad="p-10 sm:p-16" priority />
                {onPhoto}
              </div>
            )}
            {photos.length > 0 && (
              <p className="mt-2.5 flex items-start gap-1.5 text-xs text-ink-500">
                <Info size={13} className="mt-0.5 shrink-0" aria-hidden />
                Pack pictures are for identification. The pack may look different from batch to batch.
              </p>
            )}
            {isIllustration && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-ink-500">
                <Info size={13} aria-hidden /> Illustration of the {form || "product"} form. The pack you receive may look different.
              </p>
            )}
          </div>

          {/* Buy box */}
          <div className="min-w-0">
            {product.brandName && (
              <Link to={product.brandSlug ? `/products?brand=${product.brandSlug}` : "/products"} className="text-sm font-semibold text-brand-700 hover:underline">
                {product.brandName}
              </Link>
            )}
            <h1 className="mt-1 text-2xl font-bold leading-tight text-ink-900 sm:text-[2rem]">{name}</h1>
            {!product.brandName && product.maker && (
              <p className="mt-1 text-sm text-ink-500">
                By{" "}
                {product.maker.slug ? (
                  <Link to={makerPath(product.maker.slug)} className="font-medium text-ink-700 hover:text-brand-700 hover:underline">
                    {product.maker.name}
                  </Link>
                ) : (
                  <a href="#manufacturer" className="font-medium text-ink-700 hover:text-brand-700 hover:underline">
                    {product.maker.name}
                  </a>
                )}
              </p>
            )}
            {product.genericName && (
              <p className="mt-2 text-ink-600">
                Contains{" "}
                <Link to={ingredientPage ? ingredientPath(ingredientPage.slug) : `/products?q=${encodeURIComponent(product.genericName)}`} className="font-semibold text-ink-900 underline decoration-ink-300 underline-offset-4 hover:decoration-brand-600">
                  {titleCase(product.genericName)}
                </Link>
              </p>
            )}

            {/* Key facts as a specification table: the details a buyer
                checks against a prescription, in one scannable block. */}
            <dl className="mt-5 flex flex-wrap overflow-hidden rounded-2xl border border-ink-200 bg-white text-sm [&>div]:-mt-px">
              {[
                ["Strength", product.strength ? titleCase(product.strength) : null],
                ["Form", product.dosageForm ? titleCase(product.dosageForm) : null],
                ["Pack", product.packSize],
                ["Manufacturer", product.manufacturer ?? product.maker?.name ?? null],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className={`min-w-0 flex-1 border-r border-t border-ink-100 px-4 py-3 last:border-r-0 ${k === "Manufacturer" ? "basis-[12rem]" : "basis-[7rem]"}`}>
                    <dt className="text-xs font-medium uppercase tracking-[0.06em] text-ink-500">{k}</dt>
                    <dd className="mt-1 break-words font-semibold text-ink-900">{v}</dd>
                  </div>
                ))}
            </dl>

            {!canOrder(product) ? (
              <EnquiryBox product={product} />
            ) : (
            <div className="mt-6 rounded-2xl border border-ink-200/80 bg-white p-5 sm:p-6">
              <Price pricePaise={product.pricePaise} mrpPaise={product.mrpPaise} discountPercent={product.discountPercent} size="lg" />
              {isBulk(product.dosageForm) && <p className="mt-1 text-sm font-medium text-ink-600">per {unitWord(product.dosageForm, 1)}</p>}
              <p className="mt-2 text-sm text-ink-500">
                {usdDiscountPercent(product.pricePaise, product.mrpPaise) > 0 ? (
                  <>
                    MRP {usdUnit(product.mrpPaise)} · <span className="font-semibold text-save-700">You save {formatUsd(pillUsdCents(product.mrpPaise) - pillUsdCents(product.pricePaise))}</span> ·{" "}
                  </>
                ) : null}
                {LIMITED_ORDERING ? "We confirm the final price with you before you pay" : "Inclusive of all taxes"}
              </p>

              {SHOW_RX_LABEL && product.requiresPrescription && (
                <div className="mt-5 flex gap-3 rounded-xl bg-rx-50 p-4 ring-1 ring-inset ring-rx-200">
                  <FileText size={20} className="mt-0.5 shrink-0 text-rx-600" />
                  <div className="text-sm text-rx-800">
                    <p className="font-semibold">A valid prescription is required</p>
                    <p className="mt-1 leading-relaxed">
                      A pharmacist must verify your prescription before an order containing this medicine is confirmed. Payment is only
                      requested after that review.
                    </p>
                    {LIMITED_ORDERING ? (
                      <p className="mt-2 font-semibold">You upload it at checkout.</p>
                    ) : (
                      <Link to="/upload-prescription" className="mt-2 inline-flex items-center gap-1 font-semibold underline underline-offset-2">
                        <FileUp size={14} /> Upload prescription
                      </Link>
                    )}
                  </div>
                </div>
              )}

              <Availability product={product} />

              <BuyActions product={product} qty={qty} setQty={setQty} name={name} />

              <ul className="mt-5 grid grid-cols-3 gap-2 border-t border-ink-100 pt-4 text-center text-xs text-ink-600">
                <li className="flex flex-col items-center gap-1.5">
                  <ClipboardCheck size={18} className="text-brand-600" /> {LIMITED_ORDERING ? "Confirmed on WhatsApp" : "Pharmacist reviewed"}
                </li>
                <li className="flex flex-col items-center gap-1.5">
                  {LIMITED_ORDERING ? <Truck size={18} className="text-brand-600" /> : <BadgeIndianRupee size={18} className="text-brand-600" />}{" "}
                  {LIMITED_ORDERING ? "Delivered to your door" : "Price vs MRP shown"}
                </li>
                <li className="flex flex-col items-center gap-1.5">
                  <Lock size={18} className="text-brand-600" /> {LIMITED_ORDERING ? "Pay after confirmation" : "Secure checkout"}
                </li>
              </ul>
            </div>
            )}

            {QUOTES_ONLY ? (
              <ListingChecks product={product} info={info} illustration={isIllustration} />
            ) : (
              product.isDemoData &&
              !(LIMITED_ORDERING && canOrder(product)) && (
                <p className="mt-3 text-xs text-ink-500">{MARKETPLACE
                    ? "Details not yet confirmed with the manufacturer."
                    : "This is a demonstration product listing with sample data."}</p>
              )
            )}
          </div>
        </div>

        <ProductInfo product={product} info={info} />
      </div>

      <div className="page space-y-14">
        <Alternatives product={product} />
        <ProductRail id="similar" title="Similar products" subtitle="From the same category" products={related} />
        <RecentlyViewed exclude={product.slug} />
      </div>

      {!canOrder(product) ? <MobileEnquiryBar product={product} /> : <MobileBuyBar product={product} qty={qty} name={name} />}
    </div>
  );
}

// ---------------------------------------------------------------- buy box parts

function Availability({ product }: { product: Product }) {
  const { pin, area, eta } = useDeliveryEstimate();
  if (!product.inStock) {
    return (
      <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-red-700">
        <AlertTriangle size={16} /> Currently unavailable
      </p>
    );
  }
  return (
    <div className="mt-5 space-y-2 text-sm">
      <p className="flex items-center gap-2 font-semibold text-save-700">
        <Check size={16} /> {LIMITED_ORDERING ? "Available to order. We confirm stock on WhatsApp" : "In stock"}
      </p>
      <PinSelector compact />
      {eta && area && (
        <p className="flex items-center gap-2 pl-0.5 text-ink-600">
          <Truck size={15} className="text-brand-600" />
          {area.deliveryFeePaise === 0 ? "Free delivery" : `${usdFlat(area.deliveryFeePaise)} delivery fee`}
          {area.codAvailable && " · Cash on delivery available"}
        </p>
      )}
      {pin && area && !area.isServiceable && <p className="pl-0.5 text-red-700">We don't deliver to {pin} yet.</p>}
    </div>
  );
}

function BuyActions({ product, qty, setQty, name }: { product: Product; qty: number; setQty: (n: number) => void; name: string }) {
  const navigate = useNavigate();
  const add = useAddToCart();
  const buyNow = useAddToCart({ silent: true });
  const { qtyOf } = useCart();
  const inCart = qtyOf(product.id);
  const [packSize, setPackSize] = useState<number>(PACK_SIZES[0]);
  const bulk = isBulk(product.dosageForm);
  const maxUnits = Math.min(product.maxQtyPerOrder, product.availableQty);
  // Bulk: qty counts packs of the chosen size; otherwise it counts units.
  const max = bulk ? Math.max(1, Math.floor(maxUnits / packSize)) : Math.max(1, maxUnits);
  const units = bulk ? qty * packSize : qty;
  const fits = units <= maxUnits;
  return (
    <div className="mt-6">
      {bulk && (
        <fieldset>
          <legend className="text-sm font-semibold text-ink-900">Choose pack</legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {PACK_SIZES.map((size) => {
              const available = size <= maxUnits;
              const selected = size === packSize;
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={selected}
                  disabled={!available}
                  onClick={() => {
                    setPackSize(size);
                    setQty(1);
                  }}
                  className={`relative rounded-xl border-2 px-3 py-2.5 text-left transition ${
                    selected ? "border-brand-600 bg-brand-50" : "border-ink-200 bg-white hover:border-brand-300"
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {selected && <Check size={16} strokeWidth={3} className="absolute right-2.5 top-2.5 text-brand-700" aria-hidden />}
                  <span className="block text-sm font-semibold text-ink-900">{packName(size, product.dosageForm)}</span>
                  <span className="block text-sm font-bold text-ink-900 tabular">{usdLine(product.pricePaise, size)}</span>
                  <span className="block text-xs text-ink-500 tabular">
                    {available ? `${usdUnit(product.pricePaise)} per ${unitWord(product.dosageForm, 1)}` : "Not enough stock"}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-sm font-semibold text-ink-900">Number of packs</p>
        </fieldset>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <QtyStepper qty={qty} max={max} onChange={setQty} label={name} removeAtOne={false} />
        <button
          onClick={() => add.mutate({ productId: product.id, qty: units, pricePaise: product.pricePaise, name })}
          disabled={!product.inStock || add.isPending || !fits}
          className="btn btn-primary btn-lg flex-1 min-w-[12rem]"
        >
          <ShoppingCart size={18} />
          {!product.inStock
            ? "Out of stock"
            : add.isPending
              ? "Adding…"
              : bulk
                ? `Add ${units} ${unitWord(product.dosageForm, units)} · ${usdLine(product.pricePaise, units)}`
                : inCart > 0
                  ? "Add more to cart"
                  : "Add to cart"}
        </button>
        {!bulk && product.inStock && (
          <button
            type="button"
            disabled={add.isPending || buyNow.isPending || !fits}
            onClick={() =>
              // Already in the cart: go straight to checkout, don't add twice.
              inCart > 0
                ? navigate("/checkout")
                : buyNow.mutate({ productId: product.id, qty: units, pricePaise: product.pricePaise, name }, { onSuccess: () => navigate("/checkout") })
            }
            className="btn btn-lg min-w-[9rem] bg-ink-900 text-white hover:bg-ink-800"
          >
            Buy now
          </button>
        )}
      </div>
      <p className="mt-2.5 text-xs text-ink-500">
        {bulk
          ? `Sold in strips of 10, boxes of 100 and bulk packs of 500 · up to ${maxUnits.toLocaleString("en-US")} ${unitWord(product.dosageForm, maxUnits)} per order`
          : `Up to ${product.maxQtyPerOrder} per order`}
        {inCart > 0 && (
          <>
            {" · "}
            <Link to="/cart" className="font-semibold text-brand-700 hover:underline">
              {inCart} in your cart
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

function MobileBuyBar({ product, qty, name }: { product: Product; qty: number; name: string }) {
  const add = useAddToCart();
  const setCartQty = useSetCartQty();
  const { qtyOf } = useCart();
  const inCart = qtyOf(product.id);
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-bar backdrop-blur md:hidden">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold leading-none text-ink-900 tabular">{usdUnit(product.pricePaise)}</p>
          {usdDiscountPercent(product.pricePaise, product.mrpPaise) > 0 && (
            <p className="mt-1 text-xs text-ink-500">
              <span className="line-through">{usdUnit(product.mrpPaise)}</span>{" "}
              <span className="font-semibold text-save-700">{usdDiscountPercent(product.pricePaise, product.mrpPaise)}% off</span>
            </p>
          )}
        </div>
        {inCart > 0 ? (
          <>
            <QtyStepper
              qty={inCart}
              max={Math.min(product.maxQtyPerOrder, product.availableQty)}
              step={packStep(product.dosageForm)}
              onChange={(q) => setCartQty.mutate({ productId: product.id, qty: q })}
              busy={setCartQty.isPending}
              label={name}
            />
            <Link to="/cart" className="btn btn-primary">
              Cart
            </Link>
          </>
        ) : (
          <button
            onClick={() => add.mutate({ productId: product.id, qty: qty * packStep(product.dosageForm), pricePaise: product.pricePaise, name })}
            disabled={!product.inStock || add.isPending}
            className="btn btn-primary flex-1 max-w-[12rem]"
          >
            {!product.inStock ? "Out of stock" : add.isPending ? "Adding…" : "Add to cart"}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- information

// Catalogue-only replacement for the price and buy box: no price, no cart,
// one way to act — add it to a quote list (or ask a question).
function EnquiryBox({ product }: { product: Product }) {
  return (
    <div className="mt-6 rounded-2xl border border-ink-200/80 bg-white p-5 sm:p-6">
      {SHOW_RX_LABEL && product.requiresPrescription && (
        <div className="mb-4 flex gap-3 rounded-xl bg-rx-50 p-4 ring-1 ring-inset ring-rx-200">
          <FileText size={20} className="mt-0.5 shrink-0 text-rx-600" aria-hidden />
          <p className="text-sm font-semibold text-rx-800">Prescription-only medicine</p>
        </div>
      )}
      <div id="product-actions" className={canWhatsApp(product) ? "grid gap-3 sm:grid-cols-[1.4fr_1fr]" : undefined}>
        <QuoteButton product={product} className="btn-lg w-full" />
        <WhatsAppButton product={product} className="btn-lg w-full" />
      </div>
      {QUOTES_ONLY && product.quotable && <PriceRequest key={product.id} product={product} />}
      {QUOTES_ONLY ? (
        // The three things a buyer must know, then the full statement (kept in the page).
        <div className="mt-4 rounded-xl bg-ink-50 p-4 text-[13px] leading-relaxed text-ink-600">
          <ul className="space-y-1.5">
            <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-brand-700" aria-hidden /><span><strong className="font-semibold text-ink-800">An enquiry, not an order.</strong> A licensed supplier replies with price and availability.</span></li>
            <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-brand-700" aria-hidden /><span><strong className="font-semibold text-ink-800">Outside India: licensed businesses only,</strong> subject to local regulations.</span></li>
            <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-brand-700" aria-hidden /><span><strong className="font-semibold text-ink-800">Marketed in India.</strong> Being listed does not mean it is approved or available in your country, so check your import rules first.</span></li>
          </ul>
          <p className="mt-3 border-t border-ink-200 pt-2 text-xs">
            Not medical advice.{" "}
            <Link to="/about#notice" className="font-semibold text-ink-700 underline underline-offset-2">Read the full notice</Link>
          </p>
        </div>
      ) : (
        <p className="mt-4 rounded-xl bg-ink-50 p-4 text-[13px] leading-relaxed text-ink-600">{CATALOGUE_NOTICE_LONG}</p>
      )}
      {product.quotable && (
        <p className="mt-3 text-center text-sm text-ink-500">
          Add more products, then send one list.{" "}
          {QUOTES_ONLY && !product.controlled && (
            <>
              Buying for a licensed business abroad?{" "}
              <Link
                to="/business-enquiry"
                state={{ products: titleCase(product.name) }}
                className="font-medium text-brand-700 underline underline-offset-2"
              >
                Send a business enquiry
              </Link>
              .{" "}
            </>
          )}
          Or{" "}
          <Link to={`/enquiry?product=${encodeURIComponent(product.slug)}`} className="font-medium text-brand-700 underline underline-offset-2">
            ask a question
          </Link>
          .
        </p>
      )}
      {QUOTES_ONLY && (
        <p className="mt-4 flex items-center justify-center gap-1.5 border-t border-ink-100 pt-3 text-xs text-ink-500">
          <Flag size={13} aria-hidden />
          Something wrong with this product's information or packaging?{" "}
          <Link to={`/trust?product=${encodeURIComponent(product.slug)}#report`} className="font-medium text-ink-700 underline underline-offset-2">
            Report a concern
          </Link>
        </p>
      )}
    </div>
  );
}

function MobileEnquiryBar({ product }: { product: Product }) {
  // The same two buttons sit in the page; the bar steps aside while they are
  // on screen, so a buyer never sees two of each.
  const [inPage, setInPage] = useState(false);
  useEffect(() => {
    const el = document.getElementById("product-actions");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInPage(e.isIntersecting), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [product.slug]);
  return (
    <div
      aria-hidden={inPage || undefined}
      inert={inPage || undefined}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-bar backdrop-blur transition-transform duration-200 motion-reduce:transition-none md:hidden ${inPage ? "translate-y-full" : ""}`}
    >
      <div className={canWhatsApp(product) ? "grid grid-cols-2 gap-2" : undefined}>
        <QuoteButton product={product} className="w-full" />
        <WhatsAppButton product={product} label="WhatsApp" className="w-full px-2" />
      </div>
    </div>
  );
}

function ProductInfo({ product, info }: { product: Product; info?: MedicineInfo }) {
  // The pipeline writes a generated description that starts with its short
  // description; a hand-written description is shown as-is instead.
  const generated = !!(info?.shortDescription && product.description?.startsWith(info.shortDescription));
  const overview = generated || !product.description ? info?.shortDescription ?? product.description : product.description;
  const usesText = info?.uses ?? product.keyUses;
  const shortList = usesText && usesText.length < 160 && !usesText.includes("\n") ? usesText.split(/[,;]\s*/).filter(Boolean) : null;

  const guide = info?.guide;
  const hasLabel = !!(usesText || info?.mechanismOfAction || info?.precautions || info?.sideEffects || info?.contraindications);
  const ingredient = QUOTES_ONLY ? ingredientOf(product.genericName) : undefined;

  type Section = { id: string; title: string; body: React.ReactNode; note?: string; tone?: "warn" };
  const sections = [
    // What it does and how it works are told once, on the ingredient page.
    // Warnings, side effects, safety advice and interactions stay here.
    ...(guide ? guideSections(product.name, guide).filter((s) => !(ingredient && (s.id === "benefits" || s.id === "how"))) : []),
    // A description written by hand for this product is never dropped.
    overview && (!guide || !generated) && {
      id: "overview",
      title: "Overview",
      body: (
        <div className="space-y-2">
          <p>{overview}</p>
          {info?.therapeuticCategory && (
            <p className="text-sm text-ink-500">
              Pharmacological class: <span className="font-medium text-ink-700">{info.therapeuticCategory}</span>
            </p>
          )}
        </div>
      ),
    },
    info?.warnings && { id: "important", title: guide ? "Warning on the official label" : "Important warning", body: <Expandable text={info.warnings} />, tone: "warn" as const },
    !guide && usesText && {
      id: "uses",
      title: "Uses",
      body: shortList ? (
        <ul className="flex flex-wrap gap-2">
          {shortList.map((u) => (
            <li key={u} className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-800">
              {u.charAt(0).toUpperCase() + u.slice(1)}
            </li>
          ))}
        </ul>
      ) : (
        <Expandable text={usesText} />
      ),
    },
    !guide && info?.mechanismOfAction && { id: "how", title: "How it works", body: <Expandable text={info.mechanismOfAction} /> },
    !guide && info?.precautions && { id: "precautions", title: "Precautions", body: <Expandable text={info.precautions} /> },
    !guide && info?.sideEffects && { id: "side-effects", title: "Side effects", body: <Expandable text={info.sideEffects} /> },
    !guide && info?.contraindications && { id: "contraindications", title: "Who should not use it", body: <Expandable text={info.contraindications} /> },
    // Word for word the same on every product with this ingredient, so it is
    // kept once, on the ingredient page, when there is one.
    guide && (ingredient || (info?.infoSource && hasLabel)) && {
      id: "label",
      title: ingredient ? `More about ${ingredient.name}` : "Official label information",
      body: ingredient ? (
        <p>
          What {ingredient.name} is used for, how it works and the detailed US label text, including who should not use it, are on the{" "}
          <Link to={ingredientPath(ingredient.slug)} className="font-semibold text-brand-700 hover:underline">
            {ingredient.name} page
          </Link>
          .
        </p>
      ) : (
        <LabelText info={info!} uses={usesText} />
      ),
    },
    ((product.ingredients && product.ingredients.length > 0) || product.genericName) && {
      id: "composition",
      title: "Composition",
      body:
        product.ingredients && product.ingredients.length > 0 ? (
          <ul className="space-y-1.5">
            {product.ingredients.map((i) => (
              <li key={i.name} className="flex items-center gap-2">
                <FlaskConical size={15} className="text-ink-400" />
                <span className="font-medium text-ink-800">{titleCase(i.name)}</span>
                {i.strength && <span className="text-ink-500">· {i.strength}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2">
            <FlaskConical size={15} className="text-ink-400" /> {titleCase(product.genericName!)}
            {product.strength && <span className="text-ink-500">· {product.strength}</span>}
          </p>
        ),
    },
    product.storageInfo && { id: "storage", title: "Storage", body: <Expandable text={product.storageInfo} /> },
    {
      id: "manufacturer",
      title: "Manufacturer",
      body: (
        <>
          <p>{[product.manufacturer, product.manufacturerInfo].filter(Boolean).join(" · ") || <span className="text-ink-500">Not yet confirmed for this listing.</span>}</p>
          {product.maker?.slug && (
            <Link to={makerPath(product.maker.slug)} className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline">
              See all products by {product.maker.name}
            </Link>
          )}
        </>
      ),
    },
    {
      id: "safety",
      title: "Using medicines safely",
      // The guide above already covers other medicines, allergies and pregnancy.
      body: guide ? (
        <p>{product.requiresPrescription ? "Use only as prescribed. " : ""}Read the leaflet in the pack, and keep out of the reach of children.</p>
      ) : (
        <ul className="list-disc space-y-1.5 pl-5">
          {product.requiresPrescription && <li>Use only as prescribed, at the dose and duration on your prescription.</li>}
          <li>Read the leaflet in the pack before use. Do not exceed the recommended dose.</li>
          <li>Tell your doctor about other medicines you take, any allergies, and if you are pregnant or breastfeeding.</li>
          <li>Keep out of the reach of children.</li>
        </ul>
      ),
    },
  ].filter(Boolean) as Section[];

  return (
    <section aria-label="Product information" className="mt-12 grid gap-8 lg:grid-cols-[13rem_1fr]">
      <nav aria-label="On this page" className="hidden lg:block">
        <ul className="sticky top-36 space-y-1 border-l border-ink-200">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-sm text-ink-600 hover:border-brand-600 hover:text-ink-900">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div>
        <div className="divide-y divide-ink-200 overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
          {SHOW_RX_LABEL && product.requiresPrescription && (
            <div className="flex gap-3 bg-rx-50/60 p-5 sm:p-6">
              <FileText size={20} className="shrink-0 text-rx-600" />
              <div>
                <h2 className="font-sans font-semibold text-ink-900">Prescription requirement</h2>
                <p className="mt-1 leading-relaxed text-ink-700">
                  {CATALOGUE_ONLY ? (
                    "This is a prescription-only medicine. It must only be supplied against a valid prescription by a pharmacy licensed where you live."
                  ) : (
                    <>
                  This is a prescription-only medicine. Orders containing it are held until a pharmacist has verified a valid prescription that
                  names this medicine.{" "}
                  <Link to="/help/prescriptions" className="font-semibold text-brand-700 hover:underline">
                    What counts as valid?
                  </Link>
                    </>
                  )}
                </p>
              </div>
            </div>
          )}
          {sections.map((s) => (
            <div key={s.id} id={s.id} className={`scroll-mt-40 p-5 sm:p-6 ${s.tone === "warn" ? "bg-red-50/50" : ""}`}>
              <h2 className={`flex items-center gap-2 font-sans text-base font-semibold ${s.tone === "warn" ? "text-red-800" : "text-ink-900"}`}>
                {s.tone === "warn" && <ShieldAlert size={18} aria-hidden />}
                {s.title}
              </h2>
              <div className="mt-2 max-w-3xl leading-relaxed text-ink-700">{s.body}</div>
              {s.note && <p className="mt-3 text-xs text-ink-500">{s.note}</p>}
            </div>
          ))}
        </div>
        <SourceNote info={info} />
      </div>
    </section>
  );
}

function SourceNote({ info }: { info?: MedicineInfo }) {
  const guideNote = info?.guide && (
    <p>
      General information about the ingredients, not this brand. It is not complete, and our pharmacist has not yet reviewed it. Follow your
      doctor's advice and the pack leaflet.
    </p>
  );
  if (!info?.infoSource && !(info?.unmatchedIngredients?.length)) {
    return (
      <div className="mt-3 space-y-1.5 text-xs leading-relaxed text-ink-500">
        {guideNote}
        <p>General guidance only. It is not a substitute for advice from your doctor or pharmacist.</p>
      </div>
    );
  }
  return (
    <div className="mt-3 space-y-1.5 text-xs leading-relaxed text-ink-500">
      {guideNote}
      {info.infoSource && (
        <p>
          {info.guide ? "The official label information" : "Medicine information"} is quoted from the {info.infoSource.replace(/\s*\(openFDA\)/, "")} for the active ingredient and describes the
          ingredient in general, not this brand specifically.{" "}
          {info.infoSourceUrl && (
            <a href={info.infoSourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-brand-700 hover:underline">
              View source <ExternalLink size={11} aria-hidden />
            </a>
          )}{" "}
          {info.lastVerifiedAt
            ? `Reviewed by our team on ${new Date(info.lastVerifiedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`
            : "Not yet reviewed by our pharmacist."}
        </p>
      )}
      {info.unmatchedIngredients.length > 0 && <p>We don't yet have verified information for: {info.unmatchedIngredients.join(", ")}.</p>}
      <p>It is not a substitute for advice from your doctor or pharmacist.</p>
    </div>
  );
}

// ---------------------------------------------------------------- alternatives

// Other brands with the same composition, cheapest first. Matching is on the
// catalogue's salt field; differences in strength or form are shown so the
// shopper (and their pharmacist) can judge whether a switch is appropriate.
function Alternatives({ product }: { product: Product }) {
  const salt = product.genericName;
  const { data } = useQuery({
    queryKey: ["alternatives", salt],
    queryFn: () => api.get<Envelope<Product[]>>(`/api/v1/products?q=${encodeURIComponent(salt!)}&sort=price_asc&pageSize=30`),
    enabled: !!salt,
    staleTime: 60_000,
  });
  // Only same salt AND same dosage form: an injection is not an alternative
  // to a tablet, whatever it costs.
  const alts = (data?.data ?? [])
    .filter(
      (p) =>
        p.id !== product.id &&
        compositionKey(p.genericName) === compositionKey(salt) &&
        (p.dosageForm ?? "") === (product.dosageForm ?? ""),
    )
    .slice(0, 6);
  if (!salt || alts.length === 0) return null;

  return (
    <section aria-labelledby="alts-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="alts-title" className="section-title">
          Other brands with {titleCase(salt)}
        </h2>
        {!product.genericName ? null : (
          <Link
            to={`/compare?salt=${encodeURIComponent(salt)}&from=${encodeURIComponent(product.slug)}`}
            className="btn btn-sm btn-secondary"
          >
            Compare all brands
          </Link>
        )}
      </div>
      <p className="section-sub">
        {CATALOGUE_ONLY
          ? "Same salt and form. Ask your doctor or pharmacist before switching."
          : "Same salt and form, sorted by price. Price differences are shown only where the strength matches. Ask your doctor or pharmacist before switching."}
      </p>
      <ul className="mt-5 divide-y divide-ink-200 overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
        <li className="flex items-center gap-4 bg-brand-50/60 p-4">
          <AltRow p={product} current reference={product} />
        </li>
        {alts.map((p) => (
          <li key={p.id} className="p-4 hover:bg-ink-50">
            <Link to={`/products/${p.slug}`} className="flex items-center gap-4">
              <AltRow p={p} reference={product} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AltRow({ p, current, reference }: { p: Product; current?: boolean; reference: Product }) {
  const norm = (s: string | null) => (s ?? "").toLowerCase().replace(/\s+/g, "");
  const comparable = !!p.strength && norm(p.strength) === norm(reference.strength);
  const diff = comparable && reference.pricePaise > 0 ? Math.round(((reference.pricePaise - p.pricePaise) / reference.pricePaise) * 100) : 0;
  return (
    <>
      <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-ink-50">
        <ProductImage src={productImage(p)} alt="" pad="p-1.5" sizes="64px" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink-900">
          {titleCase(p.name)} {current && <span className="badge badge-muted ml-1 align-middle">Viewing</span>}
        </span>
        <span className="block truncate text-sm text-ink-500">{[p.brandName, p.strength && titleCase(p.strength), p.dosageForm && titleCase(p.dosageForm), p.packSize].filter(Boolean).join(" · ")}</span>
      </span>
      {canOrder(p) && (
      <span className="shrink-0 text-right">
        <span className="block font-bold text-ink-900 tabular">{usdUnit(p.pricePaise)}</span>
        {!current && canOrder(reference) && diff > 0 && <span className="block text-xs font-semibold text-save-700">{diff}% lower price</span>}
        {!current && canOrder(reference) && diff < 0 && <span className="block text-xs text-ink-500">{Math.abs(diff)}% higher</span>}
        {!current && !comparable && <span className="block text-xs text-ink-500">Different strength</span>}
      </span>
      )}
      {!canOrder(p) && !current && <ChevronRight size={18} className="shrink-0 text-ink-300" aria-hidden />}
    </>
  );
}

function RecentlyViewed({ exclude }: { exclude: string }) {
  const slugs = useRecentlyViewed().filter((s) => s !== exclude).slice(0, 10);
  const { products } = useProductsBySlug(slugs);
  return <ProductRail id="recent" title="Recently viewed" products={products} />;
}

function DetailSkeleton() {
  return (
    <div className="page py-8" role="status" aria-busy="true" aria-label="Loading product">
      <div className="skeleton mb-6 h-4 w-64" />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
        <div className="skeleton aspect-square rounded-3xl" />
        <div className="space-y-4">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-9 w-3/4" />
          <div className="skeleton h-5 w-1/3" />
          <div className="skeleton mt-6 h-64 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
