import { useEffect, useMemo } from "react";
import { MakerTile, MakerTileSkeleton } from "../components/MakerTile";
import { track } from "../lib/analytics";
import { categoryPath, makerPath } from "../lib/paths";
import { productImage } from "../lib/illustration";
import { absoluteUrl, useSeo } from "../lib/seo";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Search,
  User,
  FileText,
  BadgeIndianRupee,
  Building2,
  Globe2,
  ChevronRight,
  ClipboardCheck,
  FileUp,
  FlaskConical,
  Lock,
  Mail,
  MessageCircle,
  Sparkles,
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
import { useQuoteList } from "../lib/quote";
import { useSentEnquiries } from "../lib/sentEnquiries";
import { homeSafe } from "../lib/homeShowcase";
import { Photo } from "../components/Photo";
import { clearRecentlyViewed, useRecentlyViewed, useSearchHistory, useWishlist } from "../lib/prefs";
import { useDeliveryEstimate } from "../hooks/useDelivery";
import { useAuth } from "../hooks/useAuth";
import { ProductImage } from "../components/product/bits";
import { usdUnit } from "../lib/usdPrice";
import { CATALOGUE_ONLY, IMPORT_NOTE, INTERNATIONAL_RULE, LIMITED_ORDERING, MARKETPLACE, QUOTES_ONLY, RX_ORDERING } from "../lib/features";
import { BRAND_NAME, CONTACT_EMAIL } from "../lib/brand";
import { OPEN_SUPPORT, askAssistant, useSupportConfig } from "../lib/support";
import { Concept1Editorial, Concept2Cinematic, Concept3CatalogueWall, Concept4Minimal, Concept5BoldType, Concept6People, Concept7Discovery, Concept8PackField } from "../components/heroes/HeroConcepts";
import CatalogueWallHero from "../components/heroes/CatalogueWallHero";
import DirectionIndex from "./home-directions/DirectionIndex";
import DirectionWall from "./home-directions/DirectionWall";
import DirectionAtelier from "./home-directions/DirectionAtelier";
import DirectionPharmacy from "./home-directions/DirectionPharmacy";
import DirectionCounter from "./home-directions/DirectionCounter";
import { HeroBento, HeroCatalogueWall, HeroCinematic, HeroDemo, HeroEditorial, HeroPanorama } from "../components/heroes/NewHeroes";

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
  const packs = useProducts("packs", "photo=1&sort=name_asc&pageSize=48", QUOTES_ONLY);
  // One product per active ingredient, so the row shows range rather than
  // five strengths of one brand. Alphabetical: no ranking is implied.
  const packList = useMemo(() => {
    const seen = new Set<string>();
    return (packs.data?.data ?? []).filter(homeSafe).filter((p) => {
      const k = (p.genericName ?? p.name).toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 16);
  }, [packs.data]);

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
  const quoteLines = useQuoteList();
  const pastEnquiries = useSentEnquiries();
  useEffect(() => track("home_viewed"), []);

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
    // Design review only (dev server): ?home=a|b|c shows a full-homepage direction.
    const direction = (import.meta.env.DEV || import.meta.env.VITE_DESIGN_PREVIEW === "1") && typeof document !== "undefined" ? document.documentElement.dataset.home : undefined;
    if (direction === "a") return <DirectionIndex />;
    if (direction === "b") return <DirectionWall />;
    if (direction === "c") return <DirectionAtelier />;
    if (direction === "d") return <DirectionPharmacy />;
    if (direction === "e") return <DirectionPharmacy palette="a" />;
    if (direction === "f") return <DirectionPharmacy palette="home-f" />;
    if (direction === "g") return <DirectionCounter />;
    return (
      <div>
        <OtdHero />
        <BenefitStrip />
        <div className="page space-y-16 py-12 sm:space-y-24 sm:py-16">
          {/* Returning buyers pick up where they left off (this device only). */}
          {(returning || quoteLines.length > 0 || pastEnquiries.length > 0) && (
            <div className="space-y-6">
              <ResumeQuote count={quoteLines.length} sent={pastEnquiries.length} />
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
            </div>
          )}
          <TwoPaths />
          <CategoryTiles categories={categories?.data} loading={loadingCats} />
          <ProductRail
            id="packs"
            title="Know the pack when you see it"
            subtitle="Medicines shown with the manufacturer's own pack photo, A to Z by ingredient"
            seeAllTo="/products?photo=1"
            products={packList.slice(0, 12)}
            loading={packs.isLoading}
          />
          <BusinessBanner products={packList.slice(12)} />
          <MakerShowcase />
          <AssistantBand />
          <QualityGuides />
          <TalkToUs />
          <CatalogueFAQ />
          <ClosingBand />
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

// ---------------------------------------------------------------- resume

/** The saved quote list, one tap from home; with none, the enquiries sent
 *  from this device. Nothing shows when there are neither. */
function ResumeQuote({ count, sent }: { count: number; sent: number }) {
  if (count === 0 && sent === 0) return null;
  if (count === 0)
    return (
      <Link
        to="/enquiry-status"
        className="flex items-center gap-3 rounded-2xl border border-ink-200 bg-white p-4 transition-colors hover:border-brand-300 sm:p-5"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
          <ClipboardList size={20} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink-900">
            {sent} {sent === 1 ? "enquiry" : "enquiries"} sent from this device
          </span>
          <span className="block text-sm text-ink-600">Check the status, or send the same list again.</span>
        </span>
        <span className="hidden shrink-0 text-sm font-semibold text-brand-700 sm:inline">Your enquiries</span>
        <ChevronRight size={18} className="shrink-0 text-brand-700" aria-hidden />
      </Link>
    );
  return (
    <Link
      to="/quote"
      className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 transition-colors hover:border-brand-300 sm:p-5"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
        <ClipboardList size={20} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink-900">
          Your quote list has {count} {count === 1 ? "medicine" : "medicines"}
        </span>
        <span className="block text-sm text-ink-600">Saved on this device. Review the quantities and send it when ready.</span>
      </span>
      <span className="hidden shrink-0 text-sm font-semibold text-brand-700 sm:inline">Review and send</span>
      <ChevronRight size={18} className="shrink-0 text-brand-700" aria-hidden />
    </Link>
  );
}

// ---------------------------------------------------------------- hero

function Hero() {
  const navigate = useNavigate();
  const history = useSearchHistory();
  const { eta, area, pin } = useDeliveryEstimate();
  const quick = history.items.length > 0 ? history.items.slice(0, 4) : SEARCH_SUGGESTIONS.slice(0, 5);

  return (
    <section className={`relative border-b border-ink-200 ${QUOTES_ONLY ? "bg-canvas" : "bg-white"}`}>
      {/* Calm, light backdrop: a faint grid fading out, no stock photo and no
          big colour field. The clip sits here so search results can overflow. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {QUOTES_ONLY ? (
          // OneTrueDose: the open ring of the logo, drawn once and very faint.
          <svg viewBox="0 0 36 36" className="absolute -right-40 -top-24 h-[44rem] w-[44rem] text-brand-700/[0.07] max-lg:-right-72 max-lg:-top-56 max-lg:h-[28rem] max-lg:w-[28rem]">
            <path d="M26.93 14.75A9.5 9.5 0 1 1 19.65 8.64" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
            {/* The dose only where it sits clear of the text (wide screens). */}
            <circle cx="18" cy="18" r="3.4" className="fill-accent-400/40 max-lg:hidden" />
          </svg>
        ) : (
          <>
            <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(23,37,33,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(23,37,33,0.045)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_70%_80%_at_20%_0%,#000_40%,transparent_100%)]" />
            <div className="absolute -right-32 -top-40 h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(closest-side,rgba(87,162,135,0.14),transparent)]" />
          </>
        )}
      </div>

      <div className="page relative grid items-center gap-8 py-8 sm:py-12 lg:grid-cols-[1.3fr_1fr] lg:gap-16 lg:py-16">
        {/* min-w-0: the side-scrolling chip row must not widen the grid column. */}
        <div className="min-w-0">
          <p className="eyebrow">
            {QUOTES_ONLY ? "Medicine sourcing for licensed businesses" : MARKETPLACE ? "Connecting medicine buyers and suppliers" : CATALOGUE_ONLY ? "Medicine information catalogue" : <>Online pharmacy &amp; health store</>}
          </p>
          <h1 className="mt-4 text-[2rem] font-bold leading-[1.08] tracking-[-0.025em] text-ink-900 [text-wrap:balance] sm:text-[2.75rem] lg:text-[3.4rem]">
            {MARKETPLACE ? (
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
                ? "Search more than 3,000 medicines marketed in India by brand or composition, put them on one list, and receive a quotation from a licensed supplier."
                : LIMITED_ORDERING
                ? "Browse more than 3,000 medicines and health products. Add what you need to a quote list and get price and stock on WhatsApp."
                : "Search by brand or salt, see pack and composition details, and compare brands that share an active ingredient. Information only: we do not sell or ship medicines."
              : "Search by brand or salt, compare every brand with the same composition, and see MRP next to our price. Prescription items are checked by a pharmacist before they ship."}
          </p>

          <div className={`mt-6 sm:mt-8 ${dark ? "max-w-xl" : "max-w-2xl"}`}>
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

          {QUOTES_ONLY && (
            <p className="mt-5 max-w-xl text-[13px] leading-relaxed text-ink-500 sm:text-sm">
              Outside India, for licensed businesses only, subject to local regulations. Buyers in India are welcome too.
            </p>
          )}

          {!QUOTES_ONLY && (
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
          )}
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
    { icon: MessageCircle, title: "Send your list", body: "Enter your business details and send. Your list is saved with a reference you can quote on WhatsApp." },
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
              <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-accent-700 tabular">Step {i + 1}</span>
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
            <Link to="/products" className="tap text-xs font-semibold text-brand-700 hover:text-brand-800">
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
                    <ProductImage src={productImage(p)} alt="" pad="p-3" eager />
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

// A real business with real people: the ways to reach the team, plainly
// separated from the automatic assistant. No reply times are promised.
function TalkToUs() {
  const open = (view?: string) => window.dispatchEvent(new CustomEvent(OPEN_SUPPORT, { detail: view }));
  return (
    <section aria-labelledby="talk-title" className="grid gap-6 overflow-hidden rounded-4xl bg-brand-50 p-3 sm:p-4 lg:grid-cols-[22rem_1fr] lg:items-center lg:gap-10">
      <div className="aspect-[16/10] overflow-hidden rounded-[1.6rem] bg-brand-100 lg:aspect-square">
        <Photo name="support" alt="A smiling man reading a message on his phone" sizes="(min-width: 1024px) 22rem, 92vw" />
      </div>
      <div className="grid gap-6 px-3 pb-4 sm:px-5 lg:py-6 lg:pr-10 xl:grid-cols-[1.15fr_1fr] xl:items-center">
      <div>
        <p className="eyebrow">Talk to us</p>
        <h2 id="talk-title" className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-900 [text-wrap:balance] sm:text-[2rem]">Prefer to talk it through with a person?</h2>
        <p className="mt-3 max-w-lg leading-relaxed text-ink-600">
          Not sure which product you need, how to put a list together, or what happens after you send it? Write to the OneTrueDose team on WhatsApp or by email. Your message comes to us, not to the assistant.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
        <button type="button" onClick={() => open("human")} className="flex items-center gap-3 rounded-2xl bg-brand-700 p-4 text-left text-white transition-colors hover:bg-brand-800">
          <MessageCircle size={20} className="shrink-0" aria-hidden />
          <span>
            <span className="block text-sm font-semibold">Message the team</span>
            <span className="block text-xs text-brand-100">WhatsApp or email</span>
          </span>
        </button>
        {CONTACT_EMAIL && (
          <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-3 rounded-2xl border border-ink-200 bg-white p-4 text-left transition-colors hover:border-brand-300">
            <Mail size={20} className="shrink-0 text-brand-700" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink-900">Email us</span>
              <span className="block truncate text-xs text-ink-500">{CONTACT_EMAIL}</span>
            </span>
          </a>
        )}
      </div>
      </div>
    </section>
  );
}

// ================================================================ OneTrueDose home
// Visual sections for the quotes site. Every product, photo, maker, guide and
// assistant prompt shown comes from the live catalogue or the site itself;
// nothing here is a price, stock level, rating or approval.

const HERO_PACKS = ["cetriheal-tab-523", "citicoheal-500mg-554", "celeheal-200mg-486", "azelax-cream-20gm-243", "uriheal-100mg-3034", "torseheal-10mg-2939"];

// The hero: a full-width photograph (a customer reading a label at a counter)
// behind the headline, softened on the left only as far as the text needs.
// Concept A of three compared in docs/design/onetruedose-design-strategy.md.
// Design review only: five hero concepts, chosen with ?hero=1..5 on the dev
// server (see main.tsx). Builds render the default.
function OtdHero() {
  const v = import.meta.env.DEV && typeof document !== "undefined" ? document.documentElement.dataset.hero : undefined;
  if (v === "1") return <HeroCare />;
  if (v === "2") return <HeroEveryday />;
  if (v === "3") return <HeroField />;
  if (v === "4") return <HeroCatalogue />;
  if (v === "5") return <HeroSearchFirst />;
  if (v === "6") return <HeroFieldPeople />;
  if (v === "7") return <HeroFieldPeople photo={FIELD_PHOTOS.hp7} />;
  if (v === "8") return <HeroFieldPeople photo={FIELD_PHOTOS.hp8} />;
  if (v === "9") return <HeroFieldPeople photo={FIELD_PHOTOS.hp9} />;
  if (v === "10") return <HeroFieldPeople photo={FIELD_PHOTOS.hp10} />;
  if (v === "a") return <HeroCounterA />;
  if (v === "n1") return <HeroCinematic />;
  if (v === "n2") return <HeroCatalogueWall />;
  if (v === "n3") return <HeroEditorial />;
  if (v === "n4") return <HeroBento />;
  if (v === "n5") return <HeroPanorama />;
  if (v === "n6") return <HeroDemo />;
  if (v === "concept-1") return <Concept1Editorial />;
  if (v === "concept-2") return <Concept2Cinematic />;
  if (v === "concept-3") return <Concept3CatalogueWall />;
  if (v === "concept-4") return <Concept4Minimal />;
  if (v === "concept-5") return <Concept5BoldType />;
  if (v === "concept-6") return <Concept6People />;
  if (v === "concept-7") return <Concept7Discovery />;
  if (v === "concept-8") return <Concept8PackField />;
  if (v === "catalogue-wall") return <CatalogueWallHero />;
  return <HeroFieldPeople photo={FIELD_PHOTOS.hp8} />;
}

function HeroCounterA() {
  return (
    <section className="relative isolate overflow-hidden bg-canvas">
      <div className="page grid pb-8 pt-8 sm:pt-12 lg:min-h-[38rem] lg:grid-cols-[minmax(0,38rem)_1fr] lg:items-center lg:py-20">
        <HeroCopy />
      </div>
      <div className="mx-4 mb-10 aspect-[4/3] overflow-hidden rounded-3xl sm:mx-6 sm:aspect-[16/9] lg:absolute lg:inset-0 lg:-z-10 lg:m-0 lg:aspect-auto lg:rounded-none">
        <HeroPicture desk="hero-counter" deskWidths={[1200, 1600, 2400]} deskSizes="100vw" mob="hero-counter-m" alt="A woman reading the label on a medicine bottle at a pharmacy counter" className="lg:object-[70%_35%]" />
        <div aria-hidden className="absolute inset-0 hidden bg-[linear-gradient(90deg,rgb(var(--c-canvas))_0%,rgb(var(--c-canvas)/0.96)_30%,rgb(var(--c-canvas)/0.7)_44%,rgb(var(--c-canvas)/0)_60%)] lg:block" />
      </div>
    </section>
  );
}

// 1. Pharmacy care: a bright pharmacy photograph across the whole width, the
// copy on a white panel over the shelves.
function HeroCare() {
  return (
    <section className="relative isolate overflow-hidden bg-canvas">
      <div className="page relative pb-6 pt-6 sm:pt-10 lg:flex lg:min-h-[40rem] lg:items-center lg:py-16">
        <div className="lg:max-w-[37rem] lg:rounded-[2rem] lg:bg-white/95 lg:p-10 lg:shadow-[0_40px_80px_-40px_rgba(16,40,48,0.45)] lg:ring-1 lg:ring-ink-200/60">
          <HeroCopy />
        </div>
      </div>
      <div className="mx-4 mb-10 aspect-[4/3] overflow-hidden rounded-3xl sm:mx-6 sm:aspect-[16/9] lg:absolute lg:inset-0 lg:-z-10 lg:m-0 lg:aspect-auto lg:rounded-none">
        <HeroPicture desk="hc1" deskWidths={[1200, 1600, 2400]} deskSizes="100vw" mob="hc1-m" alt="A pharmacist showing a customer a medicine pack in a bright pharmacy" className="lg:object-[78%_30%]" />
      </div>
    </section>
  );
}

// 2. Everyday life: copy beside a tall rounded photograph of people at home,
// with the example quote list resting on its corner.
function HeroEveryday() {
  return (
    <section className="bg-canvas">
      <div className="page grid gap-8 pb-10 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-center lg:gap-16 lg:py-16 xl:grid-cols-[minmax(0,1fr)_34rem]">
        <HeroCopy />
        <div className="relative">
          <div className="aspect-[4/3] overflow-hidden rounded-[2rem] lg:aspect-[4/5]">
            <HeroPicture desk="hc2" deskWidths={[480, 800, 1200]} deskSizes="34rem" mob="hc2-m" alt="An older couple at their kitchen table, looking at a phone together and smiling" />
          </div>
          <div className="absolute -bottom-6 -left-12 hidden w-72 lg:block">
            <QuoteListExample />
          </div>
        </div>
      </div>
    </section>
  );
}

// 3. Colour field: the brand colour as a deep band, white headline, and a
// product still life in an arch.
function HeroField() {
  return (
    <section className="relative isolate overflow-hidden bg-brand-900 text-white">
      <div aria-hidden className="absolute -right-40 -top-40 -z-10 h-[34rem] w-[34rem] rounded-full bg-brand-700/60" />
      <div className="page grid gap-8 pb-10 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-center lg:gap-16 lg:py-16 xl:grid-cols-[minmax(0,1fr)_30rem]">
        <HeroCopy tone="dark" />
        <div className="aspect-[4/3] overflow-hidden rounded-[2rem] lg:aspect-[4/5] lg:rounded-t-full">
          <HeroPicture desk="hc3" deskWidths={[480, 800, 1200]} deskSizes="30rem" mob="hc3-m" alt="Medicine bottles on a white table, one clear bottle of amber syrup in focus" />
        </div>
      </div>
    </section>
  );
}

// 6. Selected direction: the colour field of 3, the people of 2 and the real
// packs of 4. Deep brand band, white headline, a photograph of people ordering
// at home in an arch, and the example quote list resting on it.
const FIELD_PHOTOS = {
  hc2: { name: "hc2", alt: "An older couple at their kitchen table, looking at a phone together and smiling", pos: "lg:object-[45%_50%]" },
  hp7: { name: "hp7", alt: "An older woman in a green blouse smiling as she uses her phone", pos: "" },
  hp8: { name: "hp8", alt: "A smiling woman in a pink shirt using her phone at a table", pos: "" },
  hp9: { name: "hp9", alt: "A woman at home smiling at her phone", pos: "" },
  hp10: { name: "hp10", alt: "An older couple sitting together, the woman looking at her phone", pos: "" },
};

function HeroFieldPeople({ photo = FIELD_PHOTOS.hc2 }: { photo?: { name: string; alt: string; pos: string } }) {
  return (
    <section className="relative isolate overflow-hidden bg-brand-900 text-white">
      <div aria-hidden className="absolute -right-48 -top-56 -z-10 h-[40rem] w-[40rem] rounded-full bg-brand-700/45" />
      <div aria-hidden className="absolute -bottom-40 left-[38%] -z-10 hidden h-80 w-80 rounded-full bg-brand-800/70 lg:block" />
      <div className="page grid gap-8 pb-10 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-center lg:gap-12 lg:py-16 xl:grid-cols-[minmax(0,1fr)_29rem] xl:gap-16 xl:pb-20">
        <HeroCopy tone="dark" />
        <div className="relative">
          <div className="aspect-[4/3] overflow-hidden rounded-[2rem] ring-1 ring-white/10 lg:aspect-[4/5] lg:rounded-t-full">
            <HeroPicture desk={photo.name} deskWidths={[480, 800, 1200]} deskSizes="29rem" mob={`${photo.name}-m`} alt={photo.alt} className={photo.pos} />
          </div>
          <div className="absolute -bottom-12 -left-12 hidden w-72 text-ink-900 xl:block">
            <QuoteListExample />
          </div>
        </div>
      </div>
    </section>
  );
}

// 4. Catalogue stage: no stock photograph. Real manufacturer pack photos from
// the catalogue on a soft circle.
function HeroCatalogue() {
  const picks = useProductsBySlug(HERO_PACKS);
  const packs = picks.products
    .filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p))
    .sort((a, b) => HERO_PACKS.indexOf(a.slug) - HERO_PACKS.indexOf(b.slug))
    .slice(0, 4);
  const spots = ["left-[2%] top-[6%] -rotate-3", "right-[0%] top-[0%] rotate-2", "left-[8%] bottom-[4%] rotate-2", "right-[4%] bottom-[10%] -rotate-2"];
  return (
    <section className="relative isolate overflow-hidden bg-canvas">
      <div className="page grid gap-8 pb-10 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_32rem] lg:items-center lg:gap-12 lg:py-16 xl:grid-cols-[minmax(0,1fr)_36rem]">
        <HeroCopy />
        <div className="relative mx-auto aspect-square w-full max-w-[26rem] lg:max-w-none">
          <div aria-hidden className="absolute inset-[6%] rounded-full bg-[radial-gradient(circle_at_35%_30%,rgb(var(--c-brand-100)),rgb(var(--c-brand-200)/0.75)_60%,rgb(var(--c-brand-300)/0.55))]" />
          <div aria-hidden className="absolute inset-[22%] rounded-full border-2 border-dashed border-white/70" />
          {packs.map((p, i) => (
            <Link key={p.id} to={`/products/${p.slug}`} className={`absolute w-[44%] rounded-2xl bg-white p-2 shadow-[0_24px_48px_-24px_rgba(16,40,48,0.45)] ring-1 ring-ink-200/70 transition-transform motion-safe:hover:-translate-y-1 ${spots[i]}`}>
              <span className="block aspect-[4/3] overflow-hidden rounded-xl bg-white">
                <ProductImage src={productImage(p)} alt="" pad="p-1" />
              </span>
              <span className="mt-1.5 block truncate px-1 text-[12px] font-semibold text-ink-900">{titleCase(p.name)}</span>
              {p.genericName && <span className="block truncate px-1 pb-0.5 text-[11px] text-ink-500">{titleCase(p.genericName)}</span>}
            </Link>
          ))}
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-brand-800 shadow">From the catalogue</span>
        </div>
      </div>
    </section>
  );
}

// 5. Search first: a centred headline and search, then a wide photograph band.
function HeroSearchFirst() {
  return (
    <section className="bg-canvas">
      <div className="page pb-8 pt-8 text-center sm:pt-14 lg:pb-10">
        <div className="mx-auto max-w-3xl [&_.eyebrow]:justify-center [&_.flex-wrap]:justify-center [&_p]:mx-auto lg:[&_.no-scrollbar]:justify-center">
          <HeroCopy />
        </div>
      </div>
      <div className="page pb-10">
        <div className="aspect-[4/3] overflow-hidden rounded-[2rem] sm:aspect-[16/7] lg:aspect-[16/5]">
          <HeroPicture desk="hc5" deskWidths={[1200, 1600, 2400]} deskSizes="92vw" mob="hc5-m" alt="Amber glass medicine bottles on a white shelf in a bright room" className="object-[50%_60%]" />
        </div>
      </div>
    </section>
  );
}

// Headline, search, quick searches and the two actions.
function HeroCopy({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  const navigate = useNavigate();
  const history = useSearchHistory();
  const quick = history.items.length > 0 ? history.items.slice(0, 4) : SEARCH_SUGGESTIONS.slice(0, 4);
  return (
    <div className="min-w-0 motion-safe:animate-[otd-rise_.7s_cubic-bezier(.2,.7,.2,1)_both]">
      <p className={`eyebrow ${dark ? "!text-brand-200" : ""}`}>Medicine sourcing for licensed businesses</p>
      <h1 className={`mt-4 text-[2.25rem] font-bold leading-[1.04] tracking-[-0.03em] [text-wrap:balance] sm:text-[3rem] lg:text-[4rem] ${dark ? "text-white" : "text-ink-900"}`}>
        Medicine quotes,
        <span className={`block ${dark ? "text-brand-200" : "text-brand-700"}`}>in one list.</span>
      </h1>
      <p className={`mt-5 max-w-xl text-base leading-relaxed sm:text-lg ${dark ? "text-white/85" : "text-ink-600"}`}>
        Search more than 3,000 medicines marketed in India by brand or composition, put them on one list, and receive a quotation from a licensed supplier.
      </p>
      <div className="mt-6 max-w-2xl sm:mt-8">
        <div id="hero-search" className="hidden lg:block">
          <SearchBox variant="hero" />
        </div>
        <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 lg:mx-0 lg:mt-3.5 lg:flex-wrap lg:px-0">
          <span className={`shrink-0 text-sm ${dark ? "text-white/75" : "text-ink-500"}`}>{history.items.length > 0 ? "Search again:" : "Popular:"}</span>
          {quick.map((q) => (
            <button
              key={q}
              onClick={() => navigate(`/products?q=${encodeURIComponent(q)}`)}
              className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors ${dark ? "border-white/25 bg-white/10 text-white hover:bg-white/20" : "border-ink-200 bg-white/80 text-ink-700 hover:border-brand-300 hover:text-brand-800"}`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/business-enquiry" className="btn btn-lg btn-primary flex-1 px-3 shadow-[0_10px_24px_-12px_rgba(15,76,59,0.6)] sm:flex-none sm:px-6">
          <Building2 size={18} aria-hidden /> Start a business enquiry
        </Link>
        <Link to="/products" className={`btn btn-lg flex-1 px-3 sm:flex-none sm:px-6 ${dark ? "border border-white/40 bg-transparent text-white hover:bg-white/10" : "btn-secondary"}`}>
          <ClipboardList size={18} aria-hidden /> Browse the catalogue
        </Link>
      </div>
      <p className={`mt-5 max-w-xl text-[13px] leading-relaxed ${dark ? "text-white/75" : "text-ink-500"}`}>
        Outside India, for licensed businesses only, subject to local regulations. Buyers in India are welcome too.
      </p>
    </div>
  );
}

// One photo, two crops: a wide one for large screens, a 4:3 one for phones and
// tablets. A single <picture>, so each screen downloads only its own file.
function HeroPicture({ desk, deskWidths, deskSizes, mob, alt, className = "" }: { desk: string; deskWidths: number[]; deskSizes: string; mob: string; alt: string; className?: string }) {
  const set = (name: string, ws: number[]) => ws.map((w) => `/img/photos/${name}-${w}.webp ${w}w`).join(", ");
  return (
    <picture>
      <source media="(min-width: 1024px)" srcSet={set(desk, deskWidths)} sizes={deskSizes} />
      <img
        src={`/img/photos/${mob}-800.webp`}
        srcSet={set(mob, [480, 800, 1200])}
        sizes="92vw"
        width={800}
        height={600}
        alt={alt}
        fetchPriority="high"
        decoding="async"
        className={`h-full w-full object-cover ${className}`}
      />
    </picture>
  );
}

// An example quote list made of real manufacturer pack photos: shows what the
// site does before anyone reads a word. Clearly tagged "Example".
function QuoteListExample() {
  const picks = useProductsBySlug(HERO_PACKS);
  const list = picks.products
    .filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p))
    .sort((a, b) => HERO_PACKS.indexOf(a.slug) - HERO_PACKS.indexOf(b.slug))
    .slice(0, 3);
  const qty = ["20 boxes", "50 boxes", "10 boxes"];
  return (
    <div className="rounded-3xl border border-ink-200 bg-white shadow-[0_30px_60px_-34px_rgba(23,37,33,0.4)]">
      <div className="flex items-center justify-between gap-2 border-b border-ink-100 px-4 py-2.5">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
          <ClipboardList size={15} className="text-brand-700" aria-hidden /> Quote list
        </p>
        <span className="rounded-full bg-accent-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-accent-800">Example</span>
      </div>
      <ul className="divide-y divide-ink-100 px-1.5">
        {list.length === 0 && Array.from({ length: 3 }).map((_, i) => <li key={i} className="px-2.5 py-2"><span className="skeleton block h-10 rounded-lg" /></li>)}
        {list.map((p, i) => (
          <li key={p.id}>
            <Link to={`/products/${p.slug}`} className="flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-ink-50">
              <span className="block h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-ink-50">
                <ProductImage src={productImage(p)} alt="" pad="p-0.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-ink-800">{titleCase(p.name)}</span>
                {p.genericName && <span className="block truncate text-[11px] text-ink-500">{titleCase(p.genericName)}</span>}
              </span>
              <span className="shrink-0 text-xs text-ink-500 tabular">{qty[i]}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-1.5 border-t border-ink-100 px-4 py-2.5 text-xs font-medium text-brand-800">
        <PackageCheck size={14} aria-hidden /> The supplier sends the quotation
      </p>
    </div>
  );
}

// Two ways in, one brand: people looking for a medicine, and businesses
// buying for a pharmacy or distributor. Who may enquire is stated plainly.
function TwoPaths() {
  return (
    <section aria-label="Choose how you use OneTrueDose" className="grid gap-4 lg:grid-cols-2">
      <div className="group relative flex flex-col overflow-hidden rounded-4xl bg-sage p-3 sm:p-4">
        <div className="relative aspect-[16/9] overflow-hidden rounded-[1.6rem] bg-brand-100">
          <Photo name="individuals" alt="A woman at her kitchen table reading the label on a medicine box" sizes="(min-width: 1024px) 34rem, 92vw" className="transition-transform duration-700 motion-safe:group-hover:scale-[1.03]" />
          <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink-900 shadow-sm"><User size={14} className="text-brand-700" aria-hidden /> For individuals</span>
        </div>
        <div className="flex flex-1 flex-col px-3 pb-3 pt-6 sm:px-5 sm:pb-5">
        <h2 className=" font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.75rem]">Looking for a medicine?</h2>
        <p className="mt-3 max-w-md leading-relaxed text-ink-600">
          Search by brand or salt, see the composition, and compare brands that contain the same medicine. Buyers in India can send an enquiry; prescription medicines need a valid prescription.
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-7">
          <Link to="/products" className="btn btn-lg btn-primary"><Search size={18} aria-hidden /> Explore products</Link>
          <Link to="/guides/reading-a-medicine-listing" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-800 hover:underline">
            How to read a listing <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
        </div>
      </div>
      <div className="group relative flex flex-col overflow-hidden rounded-4xl bg-brand-900 p-3 text-white sm:p-4">
        <div className="relative aspect-[16/9] overflow-hidden rounded-[1.6rem] bg-brand-800">
          <Photo name="business" alt="A man taking a medicine box from a shelf of stock" sizes="(min-width: 1024px) 34rem, 92vw" className="object-[60%_30%] transition-transform duration-700 motion-safe:group-hover:scale-[1.03]" />
          <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink-900 shadow-sm"><Building2 size={14} className="text-brand-700" aria-hidden /> For businesses</span>
        </div>
        <div className="flex flex-1 flex-col px-3 pb-3 pt-6 sm:px-5 sm:pb-5">
        <h2 className=" font-display text-2xl font-bold tracking-tight sm:text-[1.75rem]">Buying for a business?</h2>
        <p className="mt-3 max-w-md leading-relaxed text-brand-100">
          For pharmacies, distributors, wholesalers and procurement teams, in India and abroad. Explore makers, build one list for your whole order and request a quotation.
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-7">
          <Link to="/business-enquiry" className="btn btn-lg bg-white text-brand-900 hover:bg-brand-50"><Building2 size={18} aria-hidden /> Start a business enquiry</Link>
          <Link to="/manufacturers" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-200 hover:underline">
            Browse manufacturers <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
        </div>
      </div>
    </section>
  );
}

function BenefitStrip() {
  const items = [
    { icon: FlaskConical, title: "Search by composition", body: "Every brand with the same salt, side by side" },
    { icon: ClipboardList, title: "One list, one enquiry", body: "Every product and quantity together" },
    { icon: ClipboardCheck, title: "Suppliers quote", body: "Price, stock and delivery in their quotation" },
    { icon: Lock, title: "Nothing charged here", body: "You deal with the supplier directly" },
  ];
  return (
    <section aria-label="How OneTrueDose works" className="border-y border-ink-200 bg-white">
      <div className="page grid items-center gap-8 py-6 md:grid-cols-[20rem_1fr] md:py-10 xl:grid-cols-1 xl:py-9">
        {/* On large screens the hero already shows this example. */}
        <div className="hidden md:block xl:hidden">
          <QuoteListExample />
        </div>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-5 md:gap-x-8 md:gap-y-8 xl:grid-cols-4">
          {items.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <Icon size={19} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink-900 md:text-base">{title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-ink-500 sm:text-[13px] md:text-sm">{body}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// Palette surfaces only: teal, sage, warm ivory and neutral grey, in turn.
const TILE_TINTS = ["bg-brand-50", "bg-sage", "bg-accent-50", "bg-ink-100", "bg-sage", "bg-brand-50", "bg-ink-100", "bg-accent-50"];

function CategoryTiles({ categories, loading }: { categories: Category[] | undefined; loading: boolean }) {
  const list = (categories ?? []).filter((c) => (c.productCount ?? 0) > 0).slice(0, 8);
  return (
    <section aria-labelledby="cats-title">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 id="cats-title" className="section-title">Shop the catalogue by category</h2>
          <p className="section-sub">Every product with its composition, form and maker</p>
        </div>
        <Link to="/categories" className="tap whitespace-nowrap text-sm font-semibold text-brand-700 hover:text-brand-800">All categories</Link>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {loading && Array.from({ length: 8 }).map((_, i) => <li key={i} className="skeleton h-40 rounded-3xl sm:h-48" />)}
        {list.map((c, i) => <CategoryTile key={c.slug} category={c} tint={TILE_TINTS[i % TILE_TINTS.length]} />)}
        {!loading && list.length % 4 !== 0 && (
          <li className={list.length % 2 ? "" : "col-span-2 lg:col-span-1"}>
            <Link to="/products" className="group flex h-40 flex-col justify-between rounded-3xl bg-brand-700 p-4 text-white transition-colors hover:bg-brand-800 sm:h-48 sm:p-5">
              <span className="font-display text-base font-bold leading-tight sm:text-lg">All products</span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-100">
                Browse the catalogue <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

function CategoryTile({ category, tint }: { category: Category; tint: string }) {
  const { data } = useQuery({
    queryKey: ["cat-photo", category.slug],
    queryFn: () => api.get<Envelope<Product[]>>(`/api/v1/products?category=${encodeURIComponent(category.slug)}&photo=1&sort=name_asc&pageSize=8`),
    staleTime: 10 * 60_000,
  });
  const p = data?.data?.find(homeSafe);
  return (
    <li>
      <Link to={categoryPath(category.slug)} className={`group relative flex h-40 flex-col overflow-hidden rounded-3xl p-4 transition-shadow hover:shadow-cardHover sm:h-48 sm:p-5 ${tint}`}>
        <span className="relative z-10 font-display text-base font-bold leading-tight text-ink-900 sm:text-lg">{titleCase(category.name)}</span>
        <span className="relative z-10 mt-1 text-xs text-ink-600 tabular">{category.productCount} products</span>
        <span className="relative z-10 mt-auto inline-flex items-center gap-1 text-xs font-semibold text-brand-800">
          Browse <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
        {p && (
          <span className="absolute -bottom-3 -right-3 h-24 w-24 overflow-hidden rounded-full bg-white p-2 shadow-sm transition-transform duration-300 group-hover:scale-105 sm:h-32 sm:w-32 sm:p-3">
            <ProductImage src={productImage(p)} alt="" pad="p-1" />
          </span>
        )}
      </Link>
    </li>
  );
}

function BusinessBanner({ products }: { products: Product[] | undefined }) {
  // Packs after the ones in the row above, so none repeats.
  const packs = (products ?? []).filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/")).slice(0, 4);
  const points = [
    "Find products by brand or composition, and compare makers",
    "Put every product and quantity on one enquiry list",
    "Send the list with your business details, by email or WhatsApp",
    "The supplier replies with price, stock and delivery time",
    "You agree price, terms and delivery with the supplier directly",
  ];
  return (
    <section aria-labelledby="biz-title" className="grid overflow-hidden rounded-4xl bg-accent-50 lg:grid-cols-2">
      <div className="relative order-last px-6 pb-6 sm:px-10 sm:pb-10 lg:order-first lg:min-h-[16rem] lg:p-10">
        <ul aria-hidden className="grid h-full grid-cols-4 gap-2 sm:gap-4 lg:grid-cols-2">
          {packs.map((p, i) => (
            <li key={p.id} className={`overflow-hidden rounded-2xl bg-white p-1.5 shadow-[0_20px_40px_-24px_rgba(23,37,33,0.35)] sm:p-2 ${i % 2 ? "lg:translate-y-4 lg:rotate-[2deg]" : "lg:-rotate-[2deg]"}`}>
              <span className="block aspect-[4/3] overflow-hidden rounded-xl bg-ink-50">
                <ProductImage src={productImage(p)} alt="" pad="p-1" className="scale-[1.35]" />
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col justify-center p-6 sm:p-10 lg:pl-4">
        <p className="eyebrow">For pharmacies, distributors and importers</p>
        <h2 id="biz-title" className="mt-3 font-display text-[1.75rem] font-bold leading-tight tracking-tight text-ink-900 sm:text-[2.25rem]">
          One enquiry for your whole order
        </h2>
        <ol className="mt-5 space-y-3">
          {points.map((t, i) => (
            <li key={t} className="flex gap-3 text-[15px] leading-relaxed text-ink-700">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white tabular">{i + 1}</span> {t}
            </li>
          ))}
        </ol>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link to="/business-enquiry" className="btn btn-lg btn-primary">
            <Building2 size={18} aria-hidden /> Start a business enquiry
          </Link>
          <Link to="/guides/sourcing-checklist-for-licensed-buyers" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-800 hover:underline">
            Sourcing checklist <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

// The assistant, introduced with its own welcome and suggested questions
// (read from the live settings); a question opens the chat and asks it.
function AssistantBand() {
  const cfg = useSupportConfig();
  if (cfg.data && !cfg.data.enabled) return null;
  const welcome = (cfg.data?.welcome ?? "").split("\n")[0];
  const quick = (cfg.data?.quickActions ?? []).filter((q) => q !== "Talk to a human" && q !== "Ask about symptoms").slice(0, 4);
  return (
    <section aria-labelledby="ai-title" className="grid items-center gap-8 overflow-hidden rounded-4xl bg-brand-900 p-6 text-white sm:p-10 lg:grid-cols-2 lg:gap-14">
      <div>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-accent-300">
          <Sparkles size={15} aria-hidden /> OneTrueDose AI
        </p>
        <h2 id="ai-title" className="mt-3 font-display text-[1.75rem] font-bold leading-tight tracking-tight sm:text-[2.25rem] [text-wrap:balance]">
          Not sure where to start? Just ask.
        </h2>
        <p className="mt-4 max-w-md leading-relaxed text-brand-100">
          Describe the medicine you're looking for by brand or salt, ask how a quotation works, or check on an enquiry you've sent. Type or speak in English, Hindi or Hinglish.
        </p>
        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SUPPORT))} className="btn btn-lg mt-7 bg-white text-brand-900 hover:bg-brand-50">
          <Sparkles size={18} aria-hidden /> Ask OneTrueDose AI
        </button>
        <p className="mt-4 text-xs text-brand-200">An automatic assistant, not a person, a doctor or a pharmacist.</p>
      </div>
      <div className="rounded-3xl bg-white p-4 text-ink-900 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.5)] sm:p-5">
        <div className="flex items-center gap-2.5 border-b border-ink-100 pb-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-700 text-white"><Sparkles size={17} aria-hidden /></span>
          <span>
            <span className="block text-sm font-semibold">OneTrueDose AI</span>
            <span className="block text-xs text-ink-500">Automatic assistant</span>
          </span>
        </div>
        <p className="mt-4 rounded-2xl rounded-tl-md bg-ink-50 px-4 py-3 text-sm leading-relaxed text-ink-700">
          {welcome || "Hello! I'm the OneTrueDose assistant."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Suggested questions">
          {quick.map((q) => (
            <button key={q} type="button" onClick={() => askAssistant(q)} className="rounded-full border border-brand-200 bg-white px-3.5 py-2 text-left text-[13px] font-medium text-brand-800 transition-colors hover:border-brand-400 hover:bg-brand-50">
              {q}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// Manufacturers, each shown with one of its own pack photos from the catalogue.
function MakerShowcase() {
  const { data, isLoading } = useQuery({
    queryKey: ["manufacturers"],
    queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"),
    staleTime: 10 * 60_000,
  });
  const makers = (data?.data ?? []).slice(0, 8);
  if (!isLoading && makers.length === 0) return null;
  return (
    <section aria-labelledby="makers-title">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 id="makers-title" className="section-title">Explore by manufacturer</h2>
          <p className="section-sub">See every product a company has in the catalogue</p>
        </div>
        <Link to="/manufacturers" className="tap whitespace-nowrap text-sm font-semibold text-brand-700 hover:text-brand-800">All manufacturers</Link>
      </div>
      <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-4">
        {isLoading && Array.from({ length: 4 }).map((_, i) => <li key={i} className="skeleton h-56 w-60 shrink-0 rounded-3xl sm:w-auto" />)}
        {makers.map((m) => <MakerCard key={m.slug} maker={m} />)}
      </ul>
    </section>
  );
}

function MakerCard({ maker }: { maker: MakerSummary }) {
  const { data } = useQuery({
    queryKey: ["maker-photo", maker.slug],
    queryFn: () => api.get<Envelope<Product[]>>(`/api/v1/products?manufacturer=${encodeURIComponent(maker.slug)}&photo=1&sort=name_asc&pageSize=8`),
    staleTime: 10 * 60_000,
  });
  const p = data?.data?.find(homeSafe);
  return (
    <li className="w-60 shrink-0 snap-start sm:w-auto">
      <Link to={makerPath(maker.slug)} className="group flex h-full flex-col overflow-hidden rounded-3xl border border-ink-200 bg-white transition-[border-color,box-shadow] hover:border-brand-300 hover:shadow-cardHover">
        <span className="relative block aspect-[16/10] overflow-hidden bg-ink-50">
          {p ? (
            <ProductImage src={productImage(p)} alt="" pad="p-5" />
          ) : (
            // No pack photo yet: the maker's monogram on the brand tint.
            <span className="flex h-full items-center justify-center bg-brand-50" aria-hidden>
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white font-display text-xl font-bold text-brand-700 shadow-sm ring-1 ring-brand-100">
                {maker.name.slice(0, 2).toUpperCase()}
              </span>
            </span>
          )}
        </span>
        <span className="flex flex-1 items-end justify-between gap-3 p-4">
          <span className="min-w-0">
            <span className="block truncate font-semibold text-ink-900 group-hover:text-brand-800">{maker.name}</span>
            <span className="block text-xs text-ink-500 tabular">{maker.products} products</span>
          </span>
          <ArrowRight size={17} className="shrink-0 text-brand-700 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

function QualityGuides() {
  const cards = [
    { icon: FileText, title: "Read a medicine listing", body: "What each part of a product page tells you, and what it doesn't.", to: "/guides/reading-a-medicine-listing" },
    { icon: FlaskConical, title: "Certificate of Analysis", body: "How to read a CoA from a supplier, line by line.", to: "/guides/read-certificate-of-analysis-medicines" },
    { icon: ClipboardCheck, title: "Documents to request", body: "Which papers to ask an Indian supplier for.", to: "/guides/documents-to-request-indian-pharmaceutical-supplier" },
    { icon: ShieldCheck, title: "What we check", body: "What OneTrueDose verifies, what it doesn't, and how to report a concern.", to: "/trust" },
  ];
  return (
    <section aria-labelledby="quality-title">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 id="quality-title" className="section-title">Quality, in plain words</h2>
          <p className="section-sub">Guides for checking a medicine and a supplier before you buy</p>
        </div>
        <Link to="/guides" className="tap whitespace-nowrap text-sm font-semibold text-brand-700 hover:text-brand-800">All guides</Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {cards.map(({ icon: Icon, title, body, to }) => (
          <li key={title}>
            <Link to={to} className="group flex h-full flex-col rounded-3xl border border-ink-200 bg-white p-5 transition-[border-color,box-shadow] hover:border-brand-300 hover:shadow-cardHover">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Icon size={20} aria-hidden /></span>
              <span className="mt-4 font-semibold text-ink-900 group-hover:text-brand-800">{title}</span>
              <span className="mt-1 text-sm leading-relaxed text-ink-600">{body}</span>
              <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-brand-700">
                Read <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ClosingBand() {
  return (
    <section aria-labelledby="close-title" className="relative overflow-hidden rounded-4xl bg-brand-50 px-6 py-10 text-center sm:px-10 sm:py-14">
      <svg aria-hidden viewBox="0 0 36 36" className="pointer-events-none absolute -right-16 -top-16 hidden h-72 w-72 text-brand-700/[0.08] sm:block">
        <path d="M26.93 14.75A9.5 9.5 0 1 1 19.65 8.64" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      </svg>
      <h2 id="close-title" className="font-display text-[1.75rem] font-bold tracking-tight text-ink-900 sm:text-[2.25rem]">Ready when you are</h2>
      <p className="mx-auto mt-3 max-w-lg text-ink-600">Find the medicines you need, add them to one list, and send a single enquiry for all of them.</p>
      <div className="mx-auto mt-8 grid max-w-2xl gap-3 text-left sm:grid-cols-2">
        <Link to="/products" className="group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 transition-shadow hover:shadow-cardHover">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Search size={20} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-ink-500">Looking for a medicine?</span>
            <span className="block font-semibold text-ink-900">Explore products</span>
          </span>
          <ArrowRight size={18} className="text-brand-700 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
        <Link to="/business-enquiry" className="group flex items-center gap-3 rounded-2xl bg-brand-700 p-4 text-white shadow-sm transition-colors hover:bg-brand-800">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10"><Building2 size={20} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-brand-100">Buying for a business?</span>
            <span className="block font-semibold">Start a business enquiry</span>
          </span>
          <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>
    </section>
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
        <Link to="/categories" className="tap text-sm font-semibold text-brand-700 hover:text-brand-800 whitespace-nowrap">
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

// ---------------------------------------------------------------- manufacturers

// The companies behind the most products in the catalogue, by live count.
// Names only: no logos are shown until we hold the right to use them.
function MakerGrid() {
  const { data, isLoading } = useQuery({
    queryKey: ["manufacturers"],
    queryFn: () => api.get<Envelope<MakerSummary[]>>("/api/v1/manufacturers"),
    staleTime: 10 * 60_000,
  });
  const makers = (data?.data ?? []).slice(0, 8);
  if (!isLoading && makers.length === 0) return null;
  return (
    <section aria-labelledby="makers-title">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 id="makers-title" className="section-title">
            Browse by manufacturer
          </h2>
          <p className="section-sub">Every product listed under a company</p>
        </div>
        <Link to="/manufacturers" className="tap whitespace-nowrap text-sm font-semibold text-brand-700 hover:text-brand-800">
          All manufacturers
        </Link>
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading && Array.from({ length: 8 }).map((_, i) => <li key={i}><MakerTileSkeleton /></li>)}
        {makers.map((m, i) => (
          // Phones show four; the rest are one tap away under All manufacturers.
          <li key={m.slug} className={i >= 4 ? "hidden sm:block" : undefined}>
            <MakerTile maker={m} />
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
          ["How do I get a price for a medicine?", "Tap Add to quote on every product you need, set the quantities, enter your details and send. Your list is saved with a reference, and a licensed supplier replies with price, stock and delivery time. For prescription medicines the supplier may ask for a valid prescription or drug licence."],
          ["How do I pay?", "Directly to the supplier, on the terms you agree with them. Never share card details, PINs or one-time codes on WhatsApp."],
        ]
      : [
    LIMITED_ORDERING
      ? ["What can I order on OneTrueDose?", RX_ORDERING ? "Anything with an Add to cart button, for delivery to the PIN codes we serve in India. Prescription medicines need a valid prescription, which our pharmacist checks before you pay." : "Anything with an Add to cart button, for delivery to the PIN codes we serve in India. For other products, add them to your quote list."]
      : ["Can I buy medicines on OneTrueDose?", "Not at the moment. OneTrueDose is a product information catalogue: we do not sell, dispense, prescribe or ship medicines, and we take no payments."],
        ]),
    ...(LIMITED_ORDERING
      ? [
          ["How do I get a price for a medicine?", "Tap Add to quote on every product you need, set the quantities, enter your business details and send. Your list is saved with a reference, and we reply with price, stock and delivery time. Prescription medicines are quoted only to pharmacies, distributors and hospitals with a drug licence."],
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
