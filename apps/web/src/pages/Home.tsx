import { categoryPath, makerPath } from "../lib/paths";
import { productImage } from "../lib/illustration";
import { absoluteUrl, useSeo } from "../lib/seo";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeIndianRupee,
  Boxes,
  Building2,
  Globe2,
  Hospital,
  Store,
  ChevronRight,
  ClipboardCheck,
  FileUp,
  FlaskConical,
  Lock,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  ClipboardList,
  ShoppingCart,
  Thermometer,
  Truck,
} from "lucide-react";
import { api, type Envelope } from "../lib/api";
import type { Category, MakerSummary, Product } from "../types";
import { rankEssentials } from "../lib/catalog";
import ProductRail, { useProductsBySlug } from "../components/ProductRail";
import SearchBox from "../components/SearchBox";
import { categoryLook, SEARCH_SUGGESTIONS, titleCase } from "../lib/categories";
import { clearRecentlyViewed, useRecentlyViewed, useSearchHistory, useWishlist } from "../lib/prefs";
import { useDeliveryEstimate } from "../hooks/useDelivery";
import { useAuth } from "../hooks/useAuth";
import { ProductImage } from "../components/product/bits";
import { usdUnit } from "../lib/usdPrice";
import { CATALOGUE_ONLY, ENQUIRY_MARKETS, IMPORT_NOTE, INTERNATIONAL_RULE, LIMITED_ORDERING, MARKETPLACE, QUOTES_ONLY, RX_ORDERING } from "../lib/features";
import { BRAND_NAME } from "../lib/brand";

function useProducts(key: string, qs: string, enabled = true) {
  return useQuery({
    queryKey: ["products", "home", key],
    queryFn: () => api.get<Envelope<Product[]>>(`/api/v1/products?${qs}`),
    staleTime: 60_000,
    enabled,
  });
}

export default function Home() {
  useSeo({
    title: CATALOGUE_ONLY
      ? QUOTES_ONLY
        ? `${BRAND_NAME} — Medicine Sourcing for Licensed Businesses`
        : LIMITED_ORDERING
        ? `${BRAND_NAME} — Health Products Online`
        : `${BRAND_NAME} — Medicine Information Catalogue`
      : BRAND_NAME === "MediCart"
        ? "MediCart — Medicines & Health Products Delivered (Demo)"
        : `${BRAND_NAME} — Medicines & Health Products`,
    description: CATALOGUE_ONLY
      ? QUOTES_ONLY
        ? "Source 3,000+ medicines marketed in India by brand or composition and get a quotation from a licensed supplier. Outside India: licensed businesses only."
        : LIMITED_ORDERING
        ? "Order health devices, supplies and wellness products online, and look up medicines by brand or salt. Prescription medicines are shown for information only."
        : "Search medicines by brand or salt and compare brands with the same composition. Information only: we do not sell or ship medicines."
      : "Search medicines by brand or salt, compare brands with the same composition, and see prices against MRP. Prescriptions are checked by a pharmacist.",
    path: "/",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        "@id": absoluteUrl("/#organization"),
        name: BRAND_NAME,
        // Spellings people search for; only names this site actually goes by.
        alternateName: BRAND_NAME === "OneTrueDose" ? ["One True Dose", "OneTrueDose.com"] : undefined,
        url: absoluteUrl("/"),
        logo: absoluteUrl("/favicon.svg"),
      },
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: `${BRAND_NAME} home`,
        url: absoluteUrl("/"),
        about: { "@id": absoluteUrl("/#organization") },
        isPartOf: { "@type": "WebSite", name: BRAND_NAME, url: absoluteUrl("/") },
      },
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: BRAND_NAME,
        url: absoluteUrl("/"),
        potentialAction: {
          "@type": "SearchAction",
          target: absoluteUrl("/products?q={search_term_string}"),
          "query-input": "required name=search_term_string",
        },
      },
    ],
  });

  const { data: categories, isLoading: loadingCats } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Envelope<Category[]>>("/api/v1/categories"),
    staleTime: 5 * 60_000,
  });

  // Shelves come back photo-first from the API (products with an approved
  // genuine pack photo sort ahead of illustrated ones), so the categories
  // with the most real packs lead the page.
  // The business site shows one photo shelf instead of consumer shelves.
  const shop = !QUOTES_ONLY;
  const essentials = useProducts("otc", "rxOnly=false&pageSize=40", shop);
  const pain = useProducts("pain", "category=pain-relief&pageSize=12", shop);
  const diabetes = useProducts("diabetes", "category=diabetes-care&pageSize=12", shop);
  const skin = useProducts("skin", "category=skin-care&pageSize=12", shop);
  const packs = useProducts("packs", "photo=1&pageSize=12", QUOTES_ONLY);

  const recentSlugs = useRecentlyViewed();
  const recent = useProductsBySlug(recentSlugs.slice(0, 10));
  const wishlist = useWishlist();
  const saved = useProductsBySlug(wishlist.slugs.slice(0, 10));

  // "Recommended for you" = what the catalogue relates to the last thing this
  // shopper looked at (same API the product page uses). No profile, no
  // tracking beyond this browser.
  const anchorSlug = recentSlugs[0];
  const { data: anchor } = useQuery({
    queryKey: ["product", anchorSlug],
    queryFn: () => api.get<Envelope<{ product: Product; related: Product[] }>>(`/api/v1/products/${anchorSlug}`),
    enabled: !!anchorSlug,
    staleTime: 60_000,
  });
  const recommended = (anchor?.data.related ?? []).filter((p) => !recentSlugs.includes(p.slug));

  const returning = recentSlugs.length > 0;

  // "/#enquire" (header link): bring the enquiry journeys into view.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#enquire") document.getElementById("enquire")?.scrollIntoView();
  }, [hash]);

  // Monthly buyers: what this signed-in customer ordered before, with live
  // prices and stock (each product is loaded through the catalogue).
  const { user: me } = useAuth();
  const { data: buyAgainSlugs } = useQuery({
    queryKey: ["buy-again", me?.id],
    queryFn: () => api.get<Envelope<string[]>>("/api/v1/me/buy-again"),
    enabled: !!me,
    staleTime: 60_000,
  });
  const buyAgain = useProductsBySlug((buyAgainSlugs?.data ?? []).slice(0, 12));

  // The business site: who it is for and how to enquire come first; the
  // catalogue is shown as a sourcing range, not as consumer shelves.
  if (QUOTES_ONLY) {
    return (
      <div>
        <Hero />
        <div className="page space-y-16 py-12 sm:space-y-20 sm:py-16">
          <EnquiryJourneys />
          <HowItWorks />
          <CategoryGrid categories={categories?.data} loading={loadingCats} />
          <MakerGrid />
          <ProductRail
            id="packs"
            title="Manufacturer pack photos"
            subtitle="Products in the catalogue shown with the manufacturer's own pack"
            seeAllTo="/products?photo=1"
            products={packs.data?.data}
            loading={packs.isLoading}
          />
          {returning && (
            <ProductRail
              id="recent"
              title="Recently viewed"
              subtitle="On this device"
              products={recent.products}
              loading={recent.loading && recent.products.length === 0}
              action={
                <button onClick={clearRecentlyViewed} className="text-sm font-medium text-ink-500 hover:text-ink-800">
                  Clear
                </button>
              }
            />
          )}
          <WhyUs />
          <CatalogueFAQ />
        </div>
      </div>
    );
  }

  return (
    <div>
      <Hero />

      <div className="page space-y-14 py-10 sm:space-y-16 sm:py-14">

        {(buyAgainSlugs?.data.length ?? 0) > 0 && (
          <ProductRail
            id="buy-again"
            title="Buy again"
            subtitle="From your previous orders, at today's price"
            seeAllTo="/account"
            products={buyAgain.products}
            loading={buyAgain.loading && buyAgain.products.length === 0}
          />
        )}

        {returning && (
          <ProductRail
            id="recent"
            title="Continue where you left off"
            subtitle="Recently viewed on this device"
            products={recent.products}
            loading={recent.loading && recent.products.length === 0}
            action={
              <button onClick={clearRecentlyViewed} className="text-sm font-medium text-ink-500 hover:text-ink-800">
                Clear
              </button>
            }
          />
        )}


        <CategoryGrid categories={categories?.data} loading={loadingCats} />

        {recommended.length > 0 && anchor && (
          <ProductRail
            id="recommended"
            title="Recommended for you"
            subtitle={`Based on your interest in ${titleCase(anchor.data.product.name)}`}
            products={recommended}
          />
        )}

        <ProductRail
          id="pain"
          title="Pain & fever relief"
          subtitle={CATALOGUE_ONLY ? "Compare brands by salt and strength" : "Compare brands by salt, strength and price"}
          seeAllTo="/category/pain-relief"
          products={pain.data?.data}
          loading={pain.isLoading}
        />

        <ProductRail
          id="diabetes"
          title="Diabetes care"
          subtitle="Everyday treatments, shown with the manufacturer's own pack"
          seeAllTo="/category/diabetes-care"
          products={diabetes.data?.data}
          loading={diabetes.isLoading}
        />

        {!CATALOGUE_ONLY && <PrescriptionBand />}

        <ProductRail
          id="skin"
          title="Skin care"
          subtitle="Creams, gels and treatments"
          seeAllTo="/category/skin-care"
          products={skin.data?.data}
          loading={skin.isLoading}
        />

        <ProductRail
          id="essentials"
          title="Everyday essentials"
          subtitle={CATALOGUE_ONLY ? "Health products that do not need a prescription" : "Health products you can order without a prescription"}
          seeAllTo="/products?rx=otc"
          products={essentials.data ? rankEssentials(essentials.data.data).slice(0, 12) : undefined}
          loading={essentials.isLoading}
        />

        {MARKETPLACE && <HowItWorks />}

        {CATALOGUE_ONLY && <MakerGrid />}

        {wishlist.slugs.length > 0 && (
          <ProductRail
            id="wishlist"
            title="From your wishlist"
            subtitle="Live prices and stock for items you saved"
            seeAllTo="/wishlist"
            products={saved.products}
            loading={saved.loading && saved.products.length === 0}
          />
        )}

        <SeasonalCollection />

        {/* The guides open help articles; hidden while the site has no ordering at all. */}
        {(!CATALOGUE_ONLY || LIMITED_ORDERING) && <HealthGuides />}

        {QUOTES_ONLY && <WhyUs />}

        {CATALOGUE_ONLY ? <CatalogueFAQ /> : <FAQ />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- hero

function Hero() {
  const navigate = useNavigate();
  const history = useSearchHistory();
  const { eta, area, pin } = useDeliveryEstimate();
  const quick = history.items.length > 0 ? history.items.slice(0, 4) : SEARCH_SUGGESTIONS.slice(0, 5);

  return (
    <section className="relative border-b border-ink-200 bg-white">
      {/* Calm, light backdrop: a faint grid fading out, no stock photo and no
          big colour field. The clip sits here so search results can overflow. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(23,37,33,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(23,37,33,0.045)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_70%_80%_at_20%_0%,#000_40%,transparent_100%)]" />
        <div className="absolute -right-32 -top-40 h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(closest-side,rgba(87,162,135,0.14),transparent)]" />
      </div>

      <div className="page relative grid items-center gap-8 py-8 sm:py-12 lg:grid-cols-[1.3fr_1fr] lg:gap-16 lg:py-16">
        {/* min-w-0: the side-scrolling chip row must not widen the grid column. */}
        <div className="min-w-0">
          <p className="eyebrow flex items-center gap-2">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden />
            {QUOTES_ONLY ? "Medicine sourcing for licensed businesses" : MARKETPLACE ? "Connecting medicine buyers and suppliers" : CATALOGUE_ONLY ? "Medicine information catalogue" : <>Online pharmacy &amp; health store</>}
          </p>
          <h1 className="mt-4 text-[2rem] font-bold leading-[1.08] tracking-[-0.025em] text-ink-900 [text-wrap:balance] sm:text-[2.75rem] lg:text-[3.4rem]">
            {QUOTES_ONLY ? (
              <>
                Source medicines from India,
                <span className="block text-brand-700">with a quote you control.</span>
              </>
            ) : MARKETPLACE ? (
              <>
                Medicine quotes,
                <span className="block text-brand-700">in one list.</span>
              </>
            ) : CATALOGUE_ONLY ? (
              <>
                Know your medicine.
                <span className="block text-brand-700">Brand by brand.</span>
              </>
            ) : (
              <>
                Genuine medicines.
                <span className="block text-brand-700">Honest prices.</span>
              </>
            )}
          </h1>
          <p className="mt-5 hidden max-w-xl text-lg leading-relaxed text-ink-600 sm:block">
            {CATALOGUE_ONLY
              ? QUOTES_ONLY
                ? "Search more than 3,000 medicines marketed in India by brand or composition, build one list and receive a quotation from a licensed supplier. Outside India, for licensed businesses only, subject to local regulations. Buyers in India are welcome too."
                : LIMITED_ORDERING
                ? "Browse more than 3,000 medicines and health products. Add what you need to a quote list and get price and stock on WhatsApp."
                : "Search by brand or salt, see pack and composition details, and compare brands that share an active ingredient. Information only: we do not sell or ship medicines."
              : "Search by brand or salt, compare every brand with the same composition, and see MRP next to our price. Prescription items are checked by a pharmacist before they ship."}
          </p>

          <div className="mt-6 max-w-2xl sm:mt-8">
            {/* Desktop: the hero owns the search (the header copy hides while
                this is visible). Phones and tablets use the header search. */}
            <div id="hero-search" className="hidden lg:block">
              <SearchBox variant="hero" />
            </div>
            <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 lg:mx-0 lg:mt-3.5 lg:flex-wrap lg:px-0">
              <span className="shrink-0 text-sm text-ink-500">{history.items.length > 0 ? "Search again:" : "Popular:"}</span>
              {quick.map((s) => (
                <button
                  key={s}
                  onClick={() => navigate(`/products?q=${encodeURIComponent(s)}`)}
                  className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border border-ink-200 bg-white px-3 text-[13px] font-medium text-ink-700 transition-colors hover:border-brand-300 hover:text-brand-800"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {MARKETPLACE && (
            // Shares one row on phones, whatever the font measures.
            <div className="mt-6 flex flex-wrap gap-3">
              {QUOTES_ONLY ? (
                <Link to="/business-enquiry" className="btn btn-lg btn-primary flex-1 px-3 sm:flex-none sm:px-6">
                  <Building2 size={18} aria-hidden /> Start a business enquiry
                </Link>
              ) : null}
              <Link to="/products" className={`btn btn-lg flex-1 px-3 sm:flex-none sm:px-6 ${QUOTES_ONLY ? "btn-secondary" : "btn-primary"}`}>
                <ClipboardList size={18} aria-hidden /> {QUOTES_ONLY ? "Browse the catalogue" : "Browse medicines"}
              </Link>
              {!QUOTES_ONLY && (
                <a href="#how-it-works" className="btn btn-lg btn-secondary flex-1 px-3 sm:flex-none sm:px-6">
                  How it works
                </a>
              )}
            </div>
          )}

          {/* Phones: the prescription path as one tappable row, above the fold. */}
          {!CATALOGUE_ONLY && (
          <Link
            to="/upload-prescription"
            className="mt-5 flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-3.5 lg:hidden"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
              <FileUp size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink-900">Have a prescription?</span>
              <span className="block text-xs text-ink-600">Upload it once. A pharmacist reviews it before dispatch.</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-brand-700" />
          </Link>
          )}

          <ul className="mt-7 grid max-w-2xl grid-cols-2 gap-x-6 gap-y-3 border-t border-ink-200 pt-5 text-[13px] text-ink-700 sm:mt-9 sm:grid-cols-4 sm:text-sm">
            {QUOTES_ONLY ? (
              <>
                <HeroPoint icon={Globe2}>For licensed businesses</HeroPoint>
                <HeroPoint icon={ClipboardCheck}>Licensed suppliers quote</HeroPoint>
                <HeroPoint icon={FlaskConical}>Search by composition</HeroPoint>
                <HeroPoint icon={Lock}>Nothing charged here</HeroPoint>
              </>
            ) : LIMITED_ORDERING ? (
              <>
                <HeroPoint icon={MessageCircle}>Quotes on WhatsApp</HeroPoint>
                <HeroPoint icon={BadgeIndianRupee}>Pay after confirmation</HeroPoint>
                <HeroPoint icon={Truck}>{eta ? `${area?.city || pin}: ${eta}` : "Delivery time by PIN"}</HeroPoint>
                <HeroPoint icon={Lock}>No account needed</HeroPoint>
              </>
            ) : CATALOGUE_ONLY ? (
              <>
                <HeroPoint icon={FlaskConical}>Search by salt</HeroPoint>
                <HeroPoint icon={ClipboardCheck}>Pack details shown</HeroPoint>
                <HeroPoint icon={MessageCircle}>Ask us anything</HeroPoint>
                <HeroPoint icon={Lock}>Private &amp; secure</HeroPoint>
              </>
            ) : (
              <>
            <HeroPoint icon={ClipboardCheck}>Pharmacist-checked Rx</HeroPoint>
            <HeroPoint icon={BadgeIndianRupee}>Price vs MRP shown</HeroPoint>
            <HeroPoint icon={Truck}>{eta ? `${area?.city || pin}: ${eta}` : "Delivery time by PIN"}</HeroPoint>
            <HeroPoint icon={Lock}>Private &amp; secure</HeroPoint>
              </>
            )}
          </ul>
        </div>

        <div className="hidden lg:block">
          <PackShowcase />
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { icon: ShoppingCart, title: "Add to cart", body: "Choose your items and check out as a guest with your address and PIN code." },
    { icon: MessageCircle, title: "Confirm on WhatsApp", body: "WhatsApp opens with your order written out. Send it, and we confirm price and stock." },
    { icon: PackageCheck, title: "Pay, then we deliver", body: "Agree payment with us after confirmation and follow your order on the Track order page." },
  ];
  const quoteSteps = [
    { icon: ClipboardList, title: "Add to quote", body: "Tap Add to quote on every medicine you need, then set the quantities." },
    { icon: MessageCircle, title: "Send your list", body: "Enter your business details. WhatsApp opens with the full list written out." },
    QUOTES_ONLY
      ? { icon: PackageCheck, title: "Get your price", body: "A licensed supplier replies with price, stock and delivery time. You deal with them directly: they invoice and deliver." }
      : { icon: PackageCheck, title: "Get your price", body: "We reply with price, stock and delivery time, and you decide." },
  ];
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-40 rounded-3xl border border-ink-200 bg-white p-6 sm:p-10">
      <p className="eyebrow">How it works</p>
      <h2 id="how-title" className="mt-2 font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.75rem]">
        From a list of medicines to a quote
      </h2>
      <HowSteps title={QUOTES_ONLY ? "Ask licensed suppliers for a quote" : "Medicines: ask for a quote"} steps={quoteSteps} />
      {LIMITED_ORDERING && <HowSteps title="Health products: order online" steps={steps} />}
    </section>
  );
}

function HowSteps({ title, steps }: { title: string; steps: { icon: typeof ShoppingCart; title: string; body: string }[] }) {
  return (
    <div className="mt-6">
      <h3 className="font-sans text-sm font-medium text-ink-500">{title}</h3>
      <ol className="mt-4 grid gap-6 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-ink-200">
        {steps.map(({ icon: Icon, title: step, body }, i) => (
          <li key={step} className="flex gap-4 sm:flex-col sm:gap-3 sm:px-6 sm:first:pl-0 sm:last:pr-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon size={20} aria-hidden />
            </span>
            <span>
              <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-ink-500 tabular">Step {i + 1}</span>
              <span className="mt-1 block font-semibold text-ink-900">{step}</span>
              <span className="mt-1 block text-sm leading-relaxed text-ink-600">{body}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function HeroPoint({ icon: Icon, children }: { icon: React.ComponentType<{ size?: number; className?: string }>; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <Icon size={17} className="shrink-0 text-brand-600" />
      <span className="font-medium leading-tight">{children}</span>
    </li>
  );
}

// A window onto the real catalogue: live products whose pack photo was
// approved, so the first screen shows what the store actually sells. They are
// picked for sharp photos; one that is delisted or loses its photo drops out,
// and with none left the card falls back to the prescription path alone.
const SHOWCASE = ["celeheal-200mg-486", "azelax-cream-20gm-243", "cetriheal-tab-523", "citicoheal-500mg-554", "uriheal-100mg-3034", "torseheal-10mg-2939"];

function PackShowcase() {
  const picks = useProductsBySlug(SHOWCASE);
  const items = picks.products.filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/")).slice(0, 4);
  const isLoading = picks.loading;
  return (
    <div className="rounded-3xl border border-ink-200 bg-ink-50 p-4 text-ink-900 shadow-[0_30px_60px_-30px_rgba(23,37,33,0.25)]">
      {(isLoading || items.length > 0) && (
        <>
          <div className="flex items-baseline justify-between gap-3 px-1">
            <p className="text-sm font-semibold text-ink-900">Real packs, from the manufacturer</p>
            <Link to="/products" className="text-xs font-semibold text-brand-700 hover:text-brand-800">
              Browse
            </Link>
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-3">
            {isLoading &&
              Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="skeleton aspect-square rounded-2xl" />
              ))}
            {items.map((p) => (
              <li key={p.id}>
                <Link
                  to={`/products/${p.slug}`}
                  className="group block rounded-2xl border border-ink-200 bg-white p-2 transition-[box-shadow,border-color] hover:border-ink-300 hover:shadow-cardHover"
                >
                  <span className="block aspect-[5/4] overflow-hidden rounded-xl bg-ink-100">
                    <ProductImage src={productImage(p)} alt={titleCase(p.name)} pad="p-3" eager />
                  </span>
                  <span className="mt-1.5 flex items-baseline justify-between gap-2 px-1 pb-0.5">
                    <span className="truncate text-[13px] font-semibold text-ink-900">{titleCase(p.name)}</span>
                    {!CATALOGUE_ONLY && <span className="shrink-0 text-[13px] font-bold text-ink-900 tabular">{usdUnit(p.pricePaise)}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {!CATALOGUE_ONLY && (
      <Link
        to="/upload-prescription"
        className={`flex items-center gap-3 rounded-2xl bg-brand-900 p-3.5 text-white transition-colors hover:bg-brand-800 ${
          isLoading || items.length > 0 ? "mt-4" : ""
        }`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
          <FileUp size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Have a prescription?</span>
          <span className="block text-xs text-brand-100">Upload once. A pharmacist reviews it before dispatch.</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-brand-200" />
      </Link>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- categories

function CategoryGrid({ categories, loading }: { categories: Category[] | undefined; loading: boolean }) {
  return (
    <section aria-labelledby="cats-title">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 id="cats-title" className="section-title">
            Browse by category
          </h2>
          <p className="section-sub">Every product with its composition, form and maker</p>
        </div>
        <Link to="/categories" className="text-sm font-semibold text-brand-700 hover:text-brand-800 whitespace-nowrap">
          All categories
        </Link>
      </div>
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:px-0 xl:grid-cols-7">
        {loading &&
          Array.from({ length: 7 }).map((_, i) => (
            <li key={i} className="w-[8.5rem] shrink-0 sm:w-auto">
              <div className="skeleton h-[8.5rem] rounded-2xl" />
            </li>
          ))}
        {(categories ?? []).map((c) => {
          const look = categoryLook(c.slug);
          const Icon = look.icon;
          return (
            <li key={c.id} className="w-[8.5rem] shrink-0 snap-start sm:w-auto">
              <Link
                to={categoryPath(c.slug)}
                className="group flex h-full flex-col rounded-2xl border border-ink-200 bg-white p-4 transition-[box-shadow,border-color] duration-200 hover:border-ink-300 hover:shadow-cardHover"
              >
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${look.tile} ${look.icon_fg} transition-colors group-hover:bg-brand-50`}>
                  <Icon size={22} strokeWidth={1.75} />
                </span>
                <span className="mt-4 text-[15px] font-semibold leading-snug text-ink-900">{c.name}</span>
                <span className="mt-1 hidden text-xs leading-snug text-ink-600 sm:block">{look.blurb}</span>
                <span className="mt-auto flex items-center gap-1 pt-3 text-xs font-medium text-ink-500 tabular group-hover:text-brand-700">
                  {c.productCount.toLocaleString("en-IN")} products <ArrowRight size={13} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- enquiry journeys

// Where the buyer is decides the journey: a licensed business abroad, or a
// buyer in India. Each starts the quote form with the country chosen.
function EnquiryJourneys() {
  const audiences = [
    { icon: Store, type: "Pharmacy", title: "Pharmacies", body: "Find brands and alternatives by composition, then ask for one quotation for the whole list." },
    { icon: Boxes, type: "Distributor or wholesaler", title: "Distributors & wholesalers", body: "Send quantities per line; the supplier quotes price and availability line by line." },
    { icon: Globe2, type: "Importer", title: "Importers", body: "Check your country's import rules first; the supplier may ask for your licence before quoting." },
    { icon: Hospital, type: "Hospital or clinic", title: "Hospitals & healthcare businesses", body: "Ask for named products by brand or composition, with your own notes for the supplier." },
  ];
  return (
    <section id="enquire" aria-labelledby="enquire-title" className="scroll-mt-40">
      <div className="max-w-3xl">
        <p className="eyebrow">Business enquiries</p>
        <h2 id="enquire-title" className="mt-2 font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[2rem]">
          Built for licensed healthcare businesses
        </h2>
        <p className="mt-3 leading-relaxed text-ink-600">{INTERNATIONAL_RULE}</p>
      </div>

      <h3 className="mt-8 font-sans text-sm font-semibold tracking-normal text-ink-900">Who we work with</h3>
      <ul className="mt-3 grid gap-px overflow-hidden rounded-2xl border border-ink-200 bg-ink-200 sm:grid-cols-2 lg:grid-cols-4">
        {audiences.map(({ icon: Icon, type, title, body }) => (
          <li key={type} className="bg-white">
            <Link to={`/quote?type=${encodeURIComponent(type)}`} className="group flex h-full flex-col p-5 transition-colors hover:bg-ink-50">
              <Icon size={20} className="text-brand-700" aria-hidden />
              <span className="mt-3 font-semibold text-ink-900">{title}</span>
              <span className="mt-1 text-sm leading-relaxed text-ink-600">{body}</span>
              <span className="mt-auto flex items-center gap-1 pt-4 text-sm font-semibold text-brand-700">
                Start enquiry <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <h3 className="mt-10 font-sans text-sm font-semibold tracking-normal text-ink-900">Where is your business?</h3>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {ENQUIRY_MARKETS.map((m) => (
          <li key={m.code}>
            <JourneyCard
              to={m.path}
              title={m.name}
              body={m.code === "US" ? "Licensed businesses only. Read how US import rules apply first." : "Licensed businesses only: pharmacies, distributors, importers"}
              code={m.code}
            />
          </li>
        ))}
        <li>
          <JourneyCard to="/business-enquiry" title="Other markets" body="Licensed businesses, subject to local regulations" />
        </li>
        <li>
          <JourneyCard to="/quote?country=IN" title="India" body="Pharmacies, businesses and individual buyers" code="IN" />
        </li>
      </ul>
      <p className="mt-4 max-w-4xl text-sm leading-relaxed text-ink-500">{IMPORT_NOTE}</p>
    </section>
  );
}

function JourneyCard({ to, title, body, code }: { to: string; title: string; body: string; code?: string }) {
  return (
    <Link to={to} className="group flex h-full flex-col rounded-2xl border border-ink-200 bg-white p-4 transition-[box-shadow,border-color] hover:border-ink-300 hover:shadow-cardHover">
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold text-ink-900">{title}</span>
        <span className="rounded-md bg-ink-100 px-1.5 py-0.5 text-xs font-semibold text-ink-600 tabular" aria-hidden>
          {code ?? <Globe2 size={13} />}
        </span>
      </span>
      <span className="mt-1.5 text-sm leading-snug text-ink-600">{body}</span>
      <span className="mt-auto flex items-center gap-1 pt-3 text-sm font-semibold text-brand-700">
        {to.startsWith("/quote") || to.startsWith("/business-enquiry") ? "Start enquiry" : "How it works there"} <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------- manufacturers

// The companies behind the most products in the catalogue, by live count.
// Names only: no logos are shown until we hold the right to use them.
function MakerGrid() {
  const { data, isLoading } = useQuery({
    queryKey: ["manufacturers"],
    queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"),
    staleTime: 10 * 60_000,
  });
  const makers = (data?.data ?? []).slice(0, 12);
  if (!isLoading && makers.length === 0) return null;
  return (
    <section aria-labelledby="makers-title">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 id="makers-title" className="section-title">
            Manufacturers in the catalogue
          </h2>
          <p className="section-sub">Browse every product listed under a company</p>
        </div>
        <Link to="/manufacturers" className="whitespace-nowrap text-sm font-semibold text-brand-700 hover:text-brand-800">
          All manufacturers
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ink-200 bg-ink-200 sm:grid-cols-3 lg:grid-cols-4">
        {isLoading &&
          Array.from({ length: 8 }).map((_, i) => (
            <li key={i} className="bg-white p-4">
              <div className="skeleton h-4 w-2/3" />
              <div className="skeleton mt-2 h-3 w-1/3" />
            </li>
          ))}
        {makers.map((m) => (
          <li key={m.slug} className="bg-white">
            <Link to={makerPath(m.slug)} className="group flex h-full items-center justify-between gap-3 p-4 transition-colors hover:bg-ink-50">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-ink-900">{m.name}</span>
                <span className="mt-0.5 block text-xs text-ink-500 tabular">{m.products.toLocaleString("en-IN")} products</span>
              </span>
              <ArrowRight size={16} className="shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- why us

// What the site actually does, in plain words. Every line is true of the
// product today; nothing here is a certification, a count or a guarantee.
function WhyUs() {
  const points = [
    { icon: FlaskConical, title: "Composition first", body: "Every listing shows the active ingredient, form and maker, so you can compare brands of the same medicine side by side." },
    { icon: ClipboardCheck, title: "Pack photos, labelled honestly", body: "Where we hold the manufacturer's pack photo, we show it. Where we don't, you see a drawing that says it is one." },
    { icon: Lock, title: "An enquiry, not an order", body: "Nothing is bought or charged on this site. A supplier replies with the actual price and availability, and you decide." },
    { icon: ShieldCheck, title: "Clear about what we check", body: "Our Trust & safety page says what is checked, what isn't, and how to report a concern." },
  ];
  return (
    <section aria-labelledby="why-title" className="grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
      <div>
        <p className="eyebrow">Why {BRAND_NAME}</p>
        <h2 id="why-title" className="mt-2 font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.75rem]">
          Medicine information you can check, then a quote you control
        </h2>
        <Link to="/trust" className="btn btn-secondary mt-6">
          Read Trust &amp; safety <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
      <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {points.map(({ icon: Icon, title, body }) => (
          <li key={title} className="border-t border-ink-200 pt-5">
            <Icon size={20} className="text-brand-700" aria-hidden />
            <h3 className="mt-3 font-sans text-base font-semibold tracking-normal text-ink-900">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- prescription band

function PrescriptionBand() {
  return (
    <section className="overflow-hidden rounded-4xl bg-brand-900 text-white">
      <div className="grid gap-8 p-7 sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-12">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-brand-300">Prescription medicines</p>
          <h2 className="mt-3 text-2xl font-bold leading-tight sm:text-3xl">
            Every prescription order is reviewed by a pharmacist before dispatch
          </h2>
          <p className="mt-3 max-w-lg leading-relaxed text-brand-100">
            Items marked <strong className="text-white">Rx</strong> need a valid prescription. Upload it once and a pharmacist
            verifies it before an order containing those items is confirmed. Payment is only requested after the review is
            complete.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/upload-prescription" className="btn btn-lg bg-white text-brand-800 hover:bg-brand-50">
              <FileUp size={18} /> Upload prescription
            </Link>
            <Link to="/products?rx=rx" className="btn btn-lg border border-white/30 text-white hover:bg-white/10">
              Browse Rx medicines
            </Link>
          </div>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {[
            [ClipboardCheck, "Checked, not just stored", "Doctor details and validity are reviewed and logged on your order."],
            [Lock, "Private by default", "Only you and our pharmacist reviewers can open your uploads."],
            [FlaskConical, "Compare by salt", "See every brand with the same composition before you choose."],
            [MessageCircle, "Questions? Ask us", "Order updates and support in one WhatsApp thread."],
          ].map(([Icon, title, body]) => {
            const I = Icon as typeof Lock;
            return (
              <li key={title as string} className="rounded-2xl bg-white/[0.07] p-4 ring-1 ring-inset ring-white/10">
                <I size={20} className="text-brand-300" />
                <p className="mt-3 font-semibold">{title as string}</p>
                <p className="mt-1 text-sm leading-relaxed text-brand-100">{body as string}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- seasonal

function SeasonalCollection() {
  // Curated entry points into real catalogue searches/categories for the
  // current season (winter in most of India from November).
  const items = [
    { title: "Cough, cold & flu", body: "Relief for seasonal sniffles", to: "/category/cold-immunity", icon: Thermometer, tone: "bg-ink-100 text-brand-700" },
    { title: "Immunity boosters", body: "Vitamin C, zinc & multivitamins", to: "/products?q=vitamin%20c", icon: ShieldCheck, tone: "bg-ink-100 text-brand-700" },
    { title: "Dry winter skin", body: "Moisturisers & skin repair", to: "/category/skin-care", icon: PackageCheck, tone: "bg-ink-100 text-brand-700" },
  ];
  return (
    <section aria-labelledby="season-title">
      <h2 id="season-title" className="section-title">
        Winter wellness
      </h2>
      <p className="section-sub">Seasonal picks for the colder months</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3 sm:gap-4">
        {items.map(({ title, body, to, icon: Icon, tone }) => (
          <Link
            key={title}
            to={to}
            className="group flex items-center gap-4 rounded-2xl border border-ink-200/80 bg-white p-5 transition-shadow hover:shadow-cardHover"
          >
            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
              <Icon size={26} strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink-900">{title}</span>
              <span className="block text-sm text-ink-500">{body}</span>
            </span>
            <ArrowRight size={18} className="shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" />
          </Link>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- guides

function HealthGuides() {
  const guides = [
    { to: "/help/generics", tag: "Medicine basics", title: "Branded vs generic: what's the difference?", body: "What a salt is, and what to check before changing brand." },
    { to: "/help/storage", tag: "Medicine safety", title: "How to store medicines at home", body: "Heat, humidity and light: simple rules that keep medicines effective." },
    LIMITED_ORDERING
      ? { to: "/help/delivery", tag: "Ordering", title: "Delivery: how it works", body: "Where we deliver, what it costs and when the clock starts." }
      : { to: "/help/prescriptions", tag: "Ordering", title: "What makes a prescription valid?", body: "The details a pharmacist checks before dispensing Rx medicines." },
  ];
  return (
    <section aria-labelledby="guides-title">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 id="guides-title" className="section-title">
            Health guides
          </h2>
          <p className="section-sub">Short, practical reads. Always follow your doctor's advice.</p>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {guides.map((g) => (
          <Link key={g.to} to={g.to} className="group flex flex-col rounded-2xl border border-ink-200/80 bg-white p-6 transition-shadow hover:shadow-cardHover">
            <span className="text-xs font-semibold uppercase tracking-wide text-brand-700">{g.tag}</span>
            <span className="mt-2 font-display text-lg font-bold leading-snug text-ink-900">{g.title}</span>
            <span className="mt-2 text-sm leading-relaxed text-ink-600">{g.body}</span>
            <span className="mt-4 flex items-center gap-1 text-sm font-semibold text-brand-700">
              Read guide <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- FAQ

function CatalogueFAQ() {
  const faqs = [
    ...(QUOTES_ONLY
      ? [
          ["Does OneTrueDose sell medicines?", "No. OneTrueDose connects buyers with licensed suppliers. We do not sell, stock or deliver medicines and take no payments. The supplier sets the price, issues the invoice and delivers."],
          ["How do I get a price for a medicine?", "Tap Add to quote on every product you need, set the quantities, enter your details and send. WhatsApp opens with your list and a licensed supplier replies with price, stock and delivery time. For prescription medicines the supplier may ask for a valid prescription or drug licence."],
          ["How do I pay?", "Directly to the supplier, on the terms you agree with them. Never share card details, PINs or one-time codes on WhatsApp."],
        ]
      : [
    LIMITED_ORDERING
      ? ["What can I order on OneTrueDose?", RX_ORDERING ? "Anything with an Add to cart button, for delivery to the PIN codes we serve in India. Prescription medicines need a valid prescription, which our pharmacist checks before you pay." : "Anything with an Add to cart button, for delivery to the PIN codes we serve in India. For other products, add them to your quote list."]
      : ["Can I buy medicines on OneTrueDose?", "Not at the moment. OneTrueDose is a product information catalogue: we do not sell, dispense, prescribe or ship medicines, and we take no payments."],
        ]),
    ...(LIMITED_ORDERING
      ? [
          ["How do I get a price for a medicine?", "Tap Add to quote on every product you need, set the quantities, enter your business details and send. WhatsApp opens with your list and we reply with price, stock and delivery time. Prescription medicines are quoted only to pharmacies, distributors and hospitals with a drug licence."],
          ["How do I pay?", "Place your order, then send us the WhatsApp message we prepare for you. We confirm stock and agree payment with you there. No payment is taken on this website."],
        ]
      : []),
    QUOTES_ONLY
      ? ["Who can send an enquiry?", INTERNATIONAL_RULE + " " + IMPORT_NOTE]
      : null,
    ["Are these products approved in my country?", QUOTES_ONLY
      ? "Do not assume so. Medicines listed here are marketed in India. Being listed does not mean a medicine is approved or can be supplied in your country."
      : "Do not assume so. Products listed are not represented as approved or available in the United States, the United Kingdom, Australia or anywhere else. Always use a pharmacy licensed where you live."],
    ["How do I compare brands of the same medicine?", "Search by the salt name (for example \"atorvastatin\"), or open any product to see other brands with the same composition."],
    ["How can I ask a question?", "Use the enquiry form. Tell us which product you are asking about and our team will reply by email."],
  ];
  return (
    <section aria-labelledby="faq-title" className="grid gap-8 lg:grid-cols-[1fr_2fr]">
      <div>
        <h2 id="faq-title" className="section-title">
          Questions, answered
        </h2>
        <Link to="/enquiry" className="btn btn-secondary mt-5">
          Make an enquiry
        </Link>
      </div>
      <div className="divide-y divide-ink-200 rounded-2xl border border-ink-200/80 bg-white">
        {faqs.filter((f): f is string[] => !!f).map(([q, a]) => (
          <details key={q} className="group px-5 py-1 sm:px-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium text-ink-900 [&::-webkit-details-marker]:hidden">
              {q}
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-500 transition-transform group-open:rotate-45" aria-hidden>
                +
              </span>
            </summary>
            <p className="-mt-1 pb-4 leading-relaxed text-ink-600">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function FAQ() {
  const faqs = [
    ["Do I need a prescription for every medicine?", "Only for items marked Rx. Those are held for pharmacist review before dispatch; everyday health products ship without one."],
    ["How long does delivery take?", "It depends on your PIN code. Set your location at the top of the page to see the delivery window, fee and cash-on-delivery availability for your area."],
    ["How do I compare brands of the same medicine?", "Search by the salt name (for example \"atorvastatin\"), or open any product and see the brands that share its composition, with prices side by side."],
    ["Can I track my order?", "Yes. Use the order reference from your confirmation or WhatsApp message on the Track an order page, or see all orders in your account."],
    ["Is my prescription data private?", "Uploaded prescriptions are only visible to you and our pharmacist reviewers. Access is checked on every request."],
  ];
  return (
    <section aria-labelledby="faq-title" className="grid gap-8 lg:grid-cols-[1fr_2fr]">
      <div>
        <h2 id="faq-title" className="section-title">
          Questions, answered
        </h2>
        <p className="section-sub">More in our help pages on delivery, returns and payments.</p>
        <Link to="/help/delivery" className="btn btn-secondary mt-5">
          Visit help centre
        </Link>
      </div>
      <div className="divide-y divide-ink-200 rounded-2xl border border-ink-200/80 bg-white">
        {faqs.map(([q, a]) => (
          <details key={q} className="group px-5 py-1 sm:px-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium text-ink-900 [&::-webkit-details-marker]:hidden">
              {q}
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-500 transition-transform group-open:rotate-45" aria-hidden>
                +
              </span>
            </summary>
            <p className="-mt-1 pb-4 leading-relaxed text-ink-600">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
