import { useEffect, useMemo, useState } from "react";
import { MakerTile, MakerTileSkeleton } from "../components/MakerTile";
import { track } from "../lib/analytics";
import { categoryPath, makerPath } from "../lib/paths";
import { productImage } from "../lib/illustration";
import { absoluteUrl, useSeo } from "../lib/seo";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  FileText,
  Search,
  User,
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
  Pill,
  ShoppingCart,
  Thermometer,
  Truck,
} from "lucide-react";
import { api, type Envelope } from "../lib/api";
import type { Category, MakerSummary, Product } from "../types";
import { marketerShort, rankEssentials } from "../lib/catalog";
import ProductRail, { useProductsBySlug } from "../components/ProductRail";
import SearchBox from "../components/SearchBox";
import QuoteButton from "../components/QuoteButton";
import { categoryLook, SEARCH_SUGGESTIONS, titleCase } from "../lib/categories";
import { useQuoteList } from "../lib/quote";
import { useSentEnquiries } from "../lib/sentEnquiries";
import { homeSafe } from "../lib/homeShowcase";
import { clearRecentlyViewed, useRecentlyViewed, useSearchHistory, useWishlist } from "../lib/prefs";
import { useDeliveryEstimate } from "../hooks/useDelivery";
import { useAuth } from "../hooks/useAuth";
import { ProductImage } from "../components/product/bits";
import { usdUnit } from "../lib/usdPrice";
import { CATALOGUE_ONLY, IMPORT_NOTE, INTERNATIONAL_RULE, LIMITED_ORDERING, MARKETPLACE, QUOTES_ONLY, RX_ORDERING, RX_TAG, SHOW_RX_LABEL } from "../lib/features";
import { BRAND_NAME, CONTACT_EMAIL } from "../lib/brand";
import { OPEN_SUPPORT, askAssistant, useSupportConfig } from "../lib/support";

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

  const hero = useHeroChoice();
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
  if (QUOTES_ONLY && hero === "arch") {
    // Full-width colour bands (owner, 1 Jan 2027: whole-page colour rhythm
    // like the Amazon Pharmacy reference); no two neighbours share a tone.
    const showResume = quoteLines.length > 0 || pastEnquiries.length > 0;
    const showRecent = returning && recent.products.length >= 3;
    return (
      <div>
        <ArchTop />
        <ArchBenefits />
        {(showResume || showRecent) && (
          <Band tone="bg-white" tight>
            <div className="space-y-6">
              {showResume && <ResumeQuote count={quoteLines.length} sent={pastEnquiries.length} />}
              {showRecent && (
                <ProductRail
                  id="recent"
                  title="Recently viewed"
                  subtitle="On this device"
                  products={recent.products}
                  loading={false}
                  action={
                    <button onClick={clearRecentlyViewed} className="text-sm font-medium text-ink-500 hover:text-ink-800">
                      Clear
                    </button>
                  }
                />
              )}
            </div>
          </Band>
        )}
        <ArchPaths product={packList.slice(12, 24).find((p) => homeSafe(p) && /tab|cap/i.test(`${p.name} ${p.dosageForm ?? ""}`))} />
        <Band tone="bg-white"><ArchCategories categories={categories?.data} loading={loadingCats} /></Band>
        <Band tone="bg-canvas"><ArchPackRail products={packList.slice(0, 12)} loading={packs.isLoading} /></Band>
        <ArchOneEnquiry />
        <Band tone="border-b border-[#E7E3DB] bg-[#FAF8F3]"><ArchWhy /></Band>
        <Band tone={STONE_LIGHT}><AssistantBand /></Band>
        <ArchTalk />
        <Band tone="bg-white"><CatalogueFAQ /></Band>
        <ArchClosing />
      </div>
    );
  }

  if (QUOTES_ONLY) {
    return (
      <div>
        {/* Search-first (owner, 31 Dec 2026): a short top with the search, then
            categories and real products, so medicines are on the first screen.
            Existing wording only; nothing about licences on the home page. */}
        <HomeTop hero={hero} categories={categories?.data} picks={packList.slice(-3)} />
        <BenefitStrip />
        <div className="page space-y-12 py-10 sm:space-y-20 sm:py-14">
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
          {hero !== "p3" && <CategoryTiles categories={categories?.data} loading={loadingCats} />}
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
    <section aria-labelledby="talk-title" className="grid gap-8 overflow-hidden rounded-4xl border border-ink-200 bg-white p-6 sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
      <div>
        <p className="eyebrow">Talk to us</p>
        <h2 id="talk-title" className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[2rem]">Prefer to talk it through with a person?</h2>
        <p className="mt-3 max-w-lg leading-relaxed text-ink-600">
          Not sure which product you need, how to put a list together, or what happens after you send it? Write to the OneTrueDose team on WhatsApp or by email. Your message comes to us, not to the assistant.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => open("human")} className="flex items-center gap-3 rounded-2xl bg-brand-700 p-4 text-left text-white transition-colors hover:bg-brand-800">
          <MessageCircle size={20} className="shrink-0" aria-hidden />
          <span>
            <span className="block text-sm font-semibold">Message the team</span>
            <span className="block text-xs text-brand-100">WhatsApp or email</span>
          </span>
        </button>
        {CONTACT_EMAIL && (
          <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-3 rounded-2xl border border-ink-200 p-4 text-left transition-colors hover:border-brand-300 hover:bg-brand-50">
            <Mail size={20} className="shrink-0 text-brand-700" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink-900">Email us</span>
              <span className="block truncate text-xs text-ink-500">{CONTACT_EMAIL}</span>
            </span>
          </a>
        )}
      </div>
    </section>
  );
}

// ================================================================ OneTrueDose home
// Visual sections for the quotes site. Every product, photo, maker, guide and
// assistant prompt shown comes from the live catalogue or the site itself;
// nothing here is a price, stock level, rating or approval.

const HERO_PACKS = ["celeheal-200mg-486", "cetriheal-tab-523", "citicoheal-500mg-554", "azelax-cream-20gm-243", "uriheal-100mg-3034", "torseheal-10mg-2939"];

// The Emerald Arch home (owner approved 1 Jan 2027) is the home page. The
// older hero studies stay reachable by ?hero= on the local dev server only, so
// a production build can never show a prototype.
function useHeroChoice() {
  const [hero, setHero] = useState("arch");
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const q = new URLSearchParams(window.location.search).get("hero");
    if (q && ["p1", "p2", "p3", "a", "b", "c", "d", "e", "f", "g", "h", "arch"].includes(q)) setHero(q);
    else if (q === "none") setHero("p2");
  }, []);
  return hero;
}

function HeroChips() {
  const navigate = useNavigate();
  const history = useSearchHistory();
  const quick = history.items.length > 0 ? history.items.slice(0, 5) : SEARCH_SUGGESTIONS.slice(0, 5);
  return (
    <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
      <span className="shrink-0 text-sm text-ink-500">{history.items.length > 0 ? "Search again:" : "Popular:"}</span>
      {quick.map((q) => (
        <button
          key={q}
          onClick={() => navigate(`/products?q=${encodeURIComponent(q)}`)}
          className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-ink-200 bg-white/90 px-3.5 text-[13px] font-medium text-ink-700 transition-colors hover:border-brand-300 hover:text-brand-800"
        >
          {q}
        </button>
      ))}
    </div>
  );
}

// Hero-visual exploration (preview only, not the default; 31 Dec 2026).
// ?hero=none is the image-free shelf; a–e reserve the slot a generated image
// would fill, shown here as CSS material studies in the site's own colours;
// f ("signature") is an emerald arch niche holding real catalogue packs.
const STUDY: Record<string, string> = {
  // emerald editorial: ivory stone, emerald panel, raking light
  a: "bg-[linear-gradient(115deg,rgba(255,255,255,0.55)_0%,transparent_38%),linear-gradient(90deg,#efe9df_0%,#e6ddcf_58%,#0f4c3b_58%,#0b3d30_100%)]",
  // collection: plain white cartons on stone, in soft rows
  b: "bg-[radial-gradient(ellipse_at_70%_80%,rgba(0,0,0,0.10),transparent_55%),linear-gradient(180deg,#f4efe6_0%,#e9e1d4_70%,#d9cfbf_100%)]",
  // architecture: ivory wall, emerald arch, diagonal sun
  c: "bg-[linear-gradient(125deg,rgba(255,255,255,0.6)_0%,transparent_30%,transparent_55%,rgba(255,255,255,0.35)_70%,transparent_80%),linear-gradient(180deg,#f1ebe1,#e7dfd2)]",
  // scientific luxury: deep emerald, glass highlights
  d: "bg-[radial-gradient(circle_at_68%_42%,rgba(255,255,255,0.28)_0,rgba(255,255,255,0.06)_16%,transparent_17%),radial-gradient(circle_at_82%_62%,rgba(255,255,255,0.18)_0,transparent_11%),linear-gradient(160deg,#0f4c3b_0%,#0a2f26_100%)]",
  // human expertise: warm walnut and ivory interior, out of focus
  e: "bg-[radial-gradient(ellipse_at_72%_45%,rgba(120,84,52,0.35),transparent_45%),radial-gradient(ellipse_at_88%_70%,rgba(15,76,59,0.35),transparent_40%),linear-gradient(180deg,#f2ece2,#e4d9c8)]",
};

function HeroVisual({ hero, picks }: { hero: string; picks: Product[] }) {
  if (hero === "f") {
    return (
      <div aria-hidden className="relative h-full min-h-[17rem] overflow-hidden rounded-[1.75rem] bg-[linear-gradient(180deg,#f3eee5,#e9e1d4)]">
        {/* the arch: deep emerald niche with a stone ledge */}
        <div className="absolute bottom-[22%] left-1/2 top-[7%] w-[48%] -translate-x-1/2 rounded-t-[999px] bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.035)_0_1px,transparent_1px_22px),repeating-linear-gradient(90deg,rgba(255,255,255,0.035)_0_1px,transparent_1px_22px),radial-gradient(ellipse_at_40%_15%,#1a6b53_0%,#0f4c3b_50%,#0a3227_100%)] shadow-[inset_0_14px_28px_rgba(0,0,0,0.3),inset_10px_0_24px_rgba(0,0,0,0.18)]" />
        <div className="absolute inset-x-[16%] bottom-[18%] h-[5%] rounded-sm bg-[linear-gradient(180deg,#f4eee4,#e2d8c8)] shadow-[0_10px_18px_-8px_rgba(0,0,0,0.35)]" />
        <div className="absolute left-1/2 bottom-[23%] flex w-[44%] -translate-x-1/2 items-end justify-center gap-[5%]">
          {picks.slice(0, 3).map((p, i) => (
            <div key={p.id} className={`relative ${i === 1 ? "w-[36%]" : "w-[29%]"}`}>
              <div className="aspect-[4/5] overflow-hidden rounded-lg bg-white shadow-[0_14px_22px_-12px_rgba(0,0,0,0.6)]">
                <ProductImage src={productImage(p)} alt="" pad="p-2" />
              </div>
            </div>
          ))}
        </div>
        {/* soft window light across the wall */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgba(255,255,255,0.35)_0%,transparent_35%)]" />
      </div>
    );
  }
  if (hero === "h") {
    // trial photograph (gpt-image-2.6-sunburst, 1536x864 medium, $0.0289): empty
    // niche; ledge top at 82.8% of the height, niche centred at 60.5%. Real packs
    // are placed on the ledge by the page.
    return (
      <div aria-hidden className="relative aspect-[16/9] w-full overflow-hidden rounded-[1.75rem] bg-[#d3bca3]">
        <img src="/img/hero-99/dose-arch-trial-1536.webp" srcSet="/img/hero-99/dose-arch-trial-960.webp 960w, /img/hero-99/dose-arch-trial-1536.webp 1536w" sizes="(min-width: 1024px) 45vw, 1px" alt="" width={1536} height={864} fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute bottom-[17.2%] left-[60.5%] flex w-[37%] -translate-x-1/2 items-end justify-center gap-[3.5%]">
          {picks.slice(0, 3).map((p, i) => (
            <div key={p.id} className={i === 1 ? "w-[35%]" : "w-[29%]"}>
              <div className="aspect-[4/5] overflow-hidden rounded-[6px] bg-white shadow-[0_10px_14px_-8px_rgba(20,12,4,0.55),0_2px_3px_rgba(20,12,4,0.25)]">
                <ProductImage src={productImage(p)} alt="" pad="p-1.5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (hero === "g") {
    return (
      <div aria-hidden className="relative h-full min-h-[17rem] overflow-hidden rounded-[1.75rem] bg-[linear-gradient(120deg,rgba(255,255,255,0.10)_0%,transparent_40%),radial-gradient(ellipse_at_30%_20%,#185f4a_0%,#0f4c3b_55%,#0a3227_100%)]">
        <div className="absolute inset-x-0 bottom-[24%] h-[6%] bg-[linear-gradient(180deg,#f3ede3,#dcd1c0)] shadow-[0_16px_26px_-10px_rgba(0,0,0,0.5)]" />
        <div className="absolute inset-x-[10%] bottom-[30%] flex items-end justify-between">
          {picks.slice(0, 3).map((p) => (
            <div key={p.id} className="w-[26%]">
              <div className="aspect-[4/5] overflow-hidden rounded-lg bg-white shadow-[0_14px_22px_-12px_rgba(0,0,0,0.6)]"><ProductImage src={productImage(p)} alt="" pad="p-2" /></div>
            </div>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,transparent_55%,rgba(255,255,255,0.08)_65%,transparent_75%)]" />
      </div>
    );
  }
  return (
    <div aria-hidden className={`relative h-full min-h-[17rem] overflow-hidden rounded-[1.75rem] ${STUDY[hero]}`}>
      {hero === "b" && (
        <div className="absolute inset-x-[16%] bottom-[18%] flex items-end gap-3">
          {[64, 88, 72, 96, 60].map((h, i) => <span key={i} style={{ height: `${h}%` }} className="block h-24 flex-1 rounded-md bg-[#fbf8f3] shadow-[8px_10px_18px_-8px_rgba(0,0,0,0.35)]" />)}
        </div>
      )}
      {hero === "c" && <div className="absolute bottom-0 right-[14%] top-[14%] w-[34%] rounded-t-[999px] bg-[linear-gradient(180deg,#14614b,#0b3d30)] shadow-[inset_0_8px_24px_rgba(0,0,0,0.25)]" />}
    </div>
  );
}

function ShelfVisualTop({ hero, picks }: { hero: string; picks: Product[] }) {
  const shelf = useProductsBySlug(HERO_PACKS);
  const packs = shelf.products.filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p)).slice(0, 6);
  return (
    <section className="border-b border-ink-200/70 bg-white">
      <div className="page py-4 sm:py-8 lg:py-9">
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
          <div className="min-w-0 self-center">
            <h1 className="text-[1.5rem] font-bold leading-[1.1] tracking-[-0.025em] text-ink-900 sm:text-[2.25rem] lg:text-[2.75rem]">
              Medicine quotes, <span className="text-brand-700">in one list.</span>
            </h1>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-600 sm:text-base">
              Find the medicines you need, add them to one list, and send a single enquiry for all of them.
            </p>
            <div id="hero-search" className="mt-5 hidden lg:block"><SearchBox variant="hero" /></div>
            <div className="mt-3"><HeroChips /></div>
            <div className="lg:hidden"><HeroActions /></div>
          </div>
          <div className="hidden lg:block">{((hero !== "f" && hero !== "g" && hero !== "h") || picks.length >= 3) && <HeroVisual hero={hero} picks={picks} />}</div>
        </div>
        <ul className="no-scrollbar -mx-4 mt-5 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mt-7 lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0">
          {(packs.length ? packs : Array.from({ length: 6 }, () => null)).map((p, i) => (
            <li key={p?.id ?? i} className="w-[40%] shrink-0 snap-start sm:w-[28%] lg:w-auto">
              {p ? <PackMini p={p} eager={i < 3} /> : <span className="skeleton block aspect-[3/4] rounded-2xl" />}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// Home top: ?hero=p1|p2|p3 compares the three no-photo approaches locally;
// p2 (search + a shelf of real packs) is the recommended default.
function HomeTop({ hero, categories, picks }: { hero: string; categories: Category[] | undefined; picks: Product[] }) {
  if (/^[a-h]$/.test(hero)) return <ShelfVisualTop hero={hero} picks={picks} />;
  if (hero === "p1") return <SearchTop />;
  if (hero === "p3") return <CategoryTop categories={categories} />;
  return <ShelfTop />;
}

// Three no-photo approaches (owner, 31 Dec 2026: minimal, product-first, no
// photography showcase). p1 = search + three real packs (SearchTop),
// p2 = search + a shelf of real packs, p3 = search + category shortcuts on a
// faint blister-pack pattern. Existing wording and catalogue data only.
function PackMini({ p, eager = false, compact = false }: { p: Product; eager?: boolean; compact?: boolean }) {
  return (
    <div className="flex h-full flex-col rounded-2xl bg-white p-2.5 shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-ink-200/80">
      <Link to={`/products/${p.slug}`} className={`relative block overflow-hidden rounded-xl bg-ink-50 ${compact ? "aspect-square lg:aspect-[5/4]" : "aspect-square"}`}>
        <ProductImage src={productImage(p)} alt={`${titleCase(p.name)} pack`} pad="p-3" eager={eager} />
        {p.requiresPrescription && (
          <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 text-xs font-semibold text-rx-700 ring-1 ring-inset ring-rx-200" title="Prescription required">
            <FileText size={12} aria-hidden /> {SHOW_RX_LABEL ? "Rx" : RX_TAG}
          </span>
        )}
      </Link>
      {(p.brandName ?? marketerShort(p.manufacturerInfo)) && (
        <p className="mt-2 truncate text-xs text-ink-500">{p.brandName ?? marketerShort(p.manufacturerInfo)}</p>
      )}
      <Link to={`/products/${p.slug}`} className="mt-0.5 block truncate text-[13px] font-semibold text-ink-900 hover:text-brand-700">{titleCase(p.name)}</Link>
      <p className="truncate text-xs text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</p>
      <div className="mt-auto pt-2"><QuoteButton product={p} className="btn-sm w-full" /></div>
    </div>
  );
}

function HeroActions() {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-4 sm:flex">
      <Link to="/products" className="btn btn-primary h-auto min-h-11 whitespace-normal px-3 py-2 text-center text-[13px] leading-tight sm:px-5 sm:text-sm">
        <ClipboardList size={17} aria-hidden /> Browse the catalogue
      </Link>
      <Link to="/business-enquiry" className="btn btn-secondary h-auto min-h-11 whitespace-normal px-3 py-2 text-center text-[13px] leading-tight sm:px-5 sm:text-sm">
        <Building2 size={17} aria-hidden /> Start a business enquiry
      </Link>
    </div>
  );
}

function ShelfTop() {
  const picks = useProductsBySlug(HERO_PACKS);
  const packs = picks.products.filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p)).slice(0, 6);
  return (
    <section className="border-b border-ink-200/70 bg-white">
      <div className="page py-4 sm:py-8 lg:py-10">
        <div className="mx-auto max-w-3xl lg:text-center">
          <h1 className="text-[1.5rem] font-bold leading-[1.1] tracking-[-0.025em] text-ink-900 sm:text-[2.25rem] lg:text-[2.625rem]">
            Medicine quotes, <span className="text-brand-700">in one list.</span>
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-600 sm:text-base">
            Find the medicines you need, add them to one list, and send a single enquiry for all of them.
          </p>
          <div id="hero-search" className="mt-5 hidden lg:block"><SearchBox variant="hero" /></div>
          <div className="mt-3 lg:flex lg:justify-center"><HeroChips /></div>
          <div className="lg:hidden"><HeroActions /></div>
        </div>
        <ul className="no-scrollbar -mx-4 mt-5 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mt-7 lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0">
          {(packs.length ? packs : Array.from({ length: 6 }, () => null)).map((p, i) => (
            <li key={p?.id ?? i} className="w-[40%] shrink-0 snap-start sm:w-[28%] lg:w-auto">
              {p ? <PackMini p={p} eager={i < 3} /> : <span className="skeleton block aspect-[3/4] rounded-2xl" />}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CategoryTop({ categories }: { categories: Category[] | undefined }) {
  const list = (categories ?? []).filter((c) => (c.productCount ?? 0) > 0).slice(0, 8);
  return (
    <section className="border-b border-ink-200/70 bg-[linear-gradient(180deg,rgb(var(--c-brand-50))_0%,#fff_100%)]">
      <div className="page grid grid-cols-1 items-center gap-5 py-4 sm:py-8 lg:grid-cols-[1fr_1.05fr] lg:gap-12 lg:py-12">
        <div className="min-w-0">
          <h1 className="text-[1.5rem] font-bold leading-[1.1] tracking-[-0.025em] text-ink-900 sm:text-[2.25rem] lg:text-[2.75rem]">
            Medicine quotes, <span className="text-brand-700">in one list.</span>
          </h1>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-600 sm:text-base">
            Find the medicines you need, add them to one list, and send a single enquiry for all of them.
          </p>
          <div id="hero-search" className="mt-5 hidden lg:block"><SearchBox variant="hero" /></div>
          <div className="mt-3"><HeroChips /></div>
          <HeroActions />
        </div>
        <div className="relative min-w-0">
          {/* faint blister-pack pattern: decoration only */}
          <div aria-hidden className="absolute -inset-3 hidden rounded-[2rem] bg-[radial-gradient(circle,rgb(var(--c-brand-700)/0.07)_10px,transparent_11px)] bg-[length:34px_34px] lg:block" />
          <ul className="no-scrollbar relative -mx-4 flex gap-2.5 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-3 lg:overflow-visible lg:px-0">
            {list.length === 0 && Array.from({ length: 8 }).map((_, i) => <li key={i} className="skeleton h-14 w-36 shrink-0 rounded-2xl lg:h-[4.5rem] lg:w-auto" />)}
            {list.map((c) => (
              <li key={c.slug} className="shrink-0">
                <Link to={categoryPath(c.slug)} className="group flex h-12 items-center justify-between gap-3 rounded-full bg-white px-4 ring-1 ring-ink-200/80 transition-shadow hover:shadow-cardHover lg:h-[4.5rem] lg:rounded-2xl lg:px-5">
                  <span className="min-w-0">
                    <span className="block whitespace-nowrap text-sm font-semibold text-ink-900 lg:text-[15px]">{c.name}</span>
                    <span className="hidden text-xs text-ink-500 tabular lg:block">{c.productCount} products</span>
                  </span>
                  <ArrowRight size={16} aria-hidden className="hidden shrink-0 text-brand-700 transition-transform group-hover:translate-x-0.5 lg:block" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

// Search-first top: the existing heading, the search and the existing
// "Popular"/"Search again" chips; three real catalogue packs beside it on
// wide screens, each with its own Add to quote. No photo, no new words.
function SearchTop() {
  const navigate = useNavigate();
  const history = useSearchHistory();
  const quick = history.items.length > 0 ? history.items.slice(0, 5) : SEARCH_SUGGESTIONS.slice(0, 5);
  const picks = useProductsBySlug(HERO_PACKS);
  const packs = picks.products.filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p)).slice(0, 3);
  return (
    <section className="border-b border-ink-200/70 bg-[linear-gradient(180deg,rgb(var(--c-brand-50))_0%,#fff_100%)]">
      <div className="page grid items-center gap-6 py-4 sm:py-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:py-10">
        <div className="min-w-0">
          <h1 className="text-[1.5rem] font-bold leading-[1.1] tracking-[-0.025em] text-ink-900 sm:text-[2.25rem] lg:text-[2.75rem]">
            Medicine quotes, <span className="text-brand-700">in one list.</span>
          </h1>
          <div id="hero-search" className="mt-5 hidden max-w-2xl lg:block">
            <SearchBox variant="hero" />
          </div>
          <div className="no-scrollbar -mx-4 mt-2.5 flex items-center gap-2 overflow-x-auto px-4 lg:mx-0 lg:mt-3 lg:flex-wrap lg:px-0">
            <span className="shrink-0 text-sm text-ink-500">{history.items.length > 0 ? "Search again:" : "Popular:"}</span>
            {quick.map((q) => (
              <button
                key={q}
                onClick={() => navigate(`/products?q=${encodeURIComponent(q)}`)}
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-ink-200 bg-white px-3.5 text-[13px] font-medium text-ink-700 transition-colors hover:border-brand-300 hover:text-brand-800"
              >
                {q}
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-4 sm:flex">
            <Link to="/products" className="btn btn-primary h-auto min-h-11 whitespace-normal px-3 py-2 text-center text-[13px] leading-tight sm:px-5 sm:text-sm">
              <ClipboardList size={17} aria-hidden /> Browse the catalogue
            </Link>
            <Link to="/business-enquiry" className="btn btn-secondary h-auto min-h-11 whitespace-normal px-3 py-2 text-center text-[13px] leading-tight sm:px-5 sm:text-sm">
              <Building2 size={17} aria-hidden /> Start a business enquiry
            </Link>
          </div>
        </div>
        <ul className="hidden grid-cols-3 gap-3 lg:grid">
          {(packs.length ? packs : [null, null, null]).map((p, i) => (
            <li key={p?.id ?? i} className="flex flex-col rounded-2xl bg-white p-2.5 shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-ink-200/80">
              {p ? (
                <>
                  <Link to={`/products/${p.slug}`} className="block aspect-square overflow-hidden rounded-xl bg-ink-50">
                    <ProductImage src={productImage(p)} alt={`${titleCase(p.name)} pack`} pad="p-3" eager />
                  </Link>
                  <Link to={`/products/${p.slug}`} className="mt-2 block truncate text-[13px] font-semibold text-ink-900 hover:text-brand-700">{titleCase(p.name)}</Link>
                  <p className="truncate text-xs text-ink-500">{p.genericName ? titleCase(p.genericName) : "\u00a0"}</p>
                  <QuoteButton product={p} className="btn-sm mt-2 w-full" />
                </>
              ) : (
                <span className="skeleton block aspect-[3/4] rounded-xl" />
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}


// Two ways in, one brand: people looking for a medicine, and businesses
// buying for a pharmacy or distributor. Who may enquire is stated plainly.
// Three real packs, fanned, for the individuals' card (same query as the hero, so cached).
function PackCluster() {
  const picks = useProductsBySlug(HERO_PACKS);
  const items = picks.products.filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/")).slice(3, 6);
  if (items.length < 3) return null;
  const pos = ["right-28 top-10 -rotate-6", "right-14 top-4 rotate-3 z-10", "right-6 top-16 rotate-[10deg]"];
  return (
    <div aria-hidden className="pointer-events-none absolute right-0 top-0 hidden h-44 w-72 sm:block">
      {items.map((p, i) => (
        <span key={p.id} className={`absolute h-24 w-24 overflow-hidden rounded-2xl bg-white p-1.5 shadow-[0_16px_30px_-18px_rgba(23,37,33,0.45)] ${pos[i]}`}>
          <ProductImage src={productImage(p)} alt="" pad="p-1" />
        </span>
      ))}
    </div>
  );
}

function TwoPaths() {
  return (
    <section aria-label="Choose how you use OneTrueDose" className="grid gap-4 lg:grid-cols-2">
      <div className="relative flex flex-col overflow-hidden rounded-4xl bg-accent-50 p-6 sm:p-9">
        <PackCluster />
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-sm"><User size={22} aria-hidden /></span>
        <h2 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.75rem]">Looking for a medicine?</h2>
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
      <div className="relative flex flex-col overflow-hidden rounded-4xl bg-brand-900 p-6 text-white sm:p-9">
        <svg aria-hidden viewBox="0 0 36 36" className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 text-white/[0.06]">
          <path d="M26.93 14.75A9.5 9.5 0 1 1 19.65 8.64" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-accent-300 ring-1 ring-white/15"><Building2 size={22} aria-hidden /></span>
        <h2 className="mt-5 font-display text-2xl font-bold tracking-tight sm:text-[1.75rem]">Buying for a business?</h2>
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
      <ul className="page grid grid-cols-2 gap-x-4 gap-y-5 py-6 lg:grid-cols-4 lg:py-7">
        {items.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <Icon size={19} aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink-900">{title}</span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-500 sm:text-[13px]">{body}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const TILE_TINTS = ["bg-brand-50", "bg-accent-50", "bg-[#eef1f6]", "bg-[#f6eeee]", "bg-[#eef4ea]", "bg-ink-100", "bg-[#f3eef6]", "bg-brand-100/60"];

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
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
        {loading && Array.from({ length: 8 }).map((_, i) => <li key={i} className="skeleton h-32 w-40 shrink-0 rounded-3xl sm:h-48 sm:w-auto" />)}
        {list.map((c, i) => <CategoryTile key={c.slug} category={c} tint={TILE_TINTS[i % TILE_TINTS.length]} />)}
        {!loading && list.length % 4 !== 0 && (
          <li className={`w-40 shrink-0 snap-start sm:w-auto ${list.length % 2 ? "" : "sm:col-span-2 lg:col-span-1"}`}>
            <Link to="/products" className="group flex h-32 flex-col justify-between rounded-3xl bg-brand-700 p-4 text-white transition-colors hover:bg-brand-800 sm:h-48 sm:p-5">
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
    <li className="w-40 shrink-0 snap-start sm:w-auto">
      <Link to={categoryPath(category.slug)} className={`group relative flex h-32 flex-col overflow-hidden rounded-3xl p-4 transition-shadow hover:shadow-cardHover sm:h-48 sm:p-5 ${tint}`}>
        <span className="relative z-10 font-display text-base font-bold leading-tight text-ink-900 sm:text-lg">{titleCase(category.name)}</span>
        <span className="relative z-10 mt-1 text-xs text-ink-600 tabular">{category.productCount} products</span>
        <span className="relative z-10 mt-auto inline-flex items-center gap-1 text-xs font-semibold text-brand-800">
          Browse <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
        {p && (
          <span className="absolute -bottom-3 -right-3 h-16 w-16 overflow-hidden rounded-full bg-white p-1.5 shadow-sm transition-transform duration-300 group-hover:scale-105 sm:h-32 sm:w-32 sm:p-3">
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
                <ProductImage src={productImage(p)} alt="" pad="p-2" />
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
        <h2 id="ai-title" className="mt-3 font-display text-[1.75rem] font-bold leading-tight tracking-tight sm:text-[2.25rem]">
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
        {/* A labelled group, rendered only once it has questions: an empty or
            role-less container would announce nothing useful. */}
        {quick.length > 0 && (
          <div role="group" className="mt-4 flex flex-wrap gap-2" aria-label="Suggested questions">
            {quick.map((q) => (
              <button key={q} type="button" onClick={() => askAssistant(q)} className="rounded-full border border-brand-200 bg-white px-3.5 py-2 text-left text-[13px] font-medium text-brand-800 transition-colors hover:border-brand-400 hover:bg-brand-50">
                {q}
              </button>
            ))}
          </div>
        )}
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
const WHY_POINTS = [
  { icon: FlaskConical, title: "Composition first", body: "Every listing shows the active ingredient, form and maker, so you can compare brands of the same medicine side by side." },
  { icon: ClipboardCheck, title: "Pack photos, labelled honestly", body: "Where we hold the manufacturer's pack photo, we show it. Where we don't, you see a drawing that says it is one." },
  { icon: Lock, title: "An enquiry, not an order", body: "Nothing is bought or charged on this site. A supplier replies with the actual price and availability, and you decide." },
  { icon: ShieldCheck, title: "Clear about what we check", body: "Our Trust & safety page says what is checked, what isn't, and how to report a concern." },
];

function WhyUs() {
  const points = WHY_POINTS;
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

// ================================================================ Direction 2: Emerald Arch (local preview, ?hero=arch)
// Owner approved 1 Jan 2027. "Buying for a business?" band removed at the owner's request (1 Jan 2027). Original 907636e wording only. Pack photos appear
// only inside real product cards (licence unconfirmed); the arch, ledge and
// closing band are drawn here. The three people photos are illustrative
// (generated 1 Jan 2027, approved trial) and carry no caption or claim.

const SAGE = "bg-[#E8F0EA]";
const STONE_LIGHT = "bg-[#F1EEE8]";
const MINT = "bg-[#DCEAE3]";

function QuoteListCard({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`rounded-2xl bg-white p-4 shadow-[0_30px_60px_-30px_rgba(10,50,39,0.55)] ring-1 ring-black/5 ${className}`}>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold text-ink-900"><ClipboardList size={16} className="text-brand-700" /> Quote list</span>
        <span className="rounded-md bg-ink-100 px-1.5 py-0.5 text-xs font-medium text-ink-600">Example</span>
      </div>
      {/* Three real, active catalogue products (owner request, 1 Jan 2027);
          the card stays marked "Example". */}
      <ul className="mt-3 space-y-2.5">
        {[
          { name: "Azee 500mg", generic: "Azithromycin", qty: 10 },
          { name: "Lipidator 10mg", generic: "Atorvastatin", qty: 5 },
          { name: "Pantosec 40mg", generic: "Pantoprazole", qty: 20 },
        ].map((m) => (
          <li key={m.name} className="flex items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"><Pill size={15} /></span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-semibold text-ink-900">{m.name}</span>
              <span className="block truncate text-xs text-ink-500">{m.generic}</span>
            </span>
            <span className="rounded-md bg-ink-100 px-2 py-1 text-xs font-semibold tabular text-ink-700">× {m.qty}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-center gap-2 border-t border-ink-100 pt-3 text-xs font-semibold text-brand-800">
        <ClipboardCheck size={15} /> The supplier sends the quotation
      </p>
    </div>
  );
}

function Band({ tone, children, tight = false, label }: { tone: string; children: React.ReactNode; tight?: boolean; label?: string }) {
  return (
    <section aria-label={label} className={tone}>
      <div className={`page ${tight ? "py-6 sm:py-8" : "py-12 sm:py-16 lg:py-20"}`}>{children}</div>
    </section>
  );
}

function ArchPaths({ product }: { product?: Product }) {
  return (
    <>
      <section aria-label="Looking for a medicine?" className="bg-[#E8F0EA]">
        <div className="page grid items-center gap-10 py-12 sm:py-16 md:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:py-20">
          {/* Photo P9 ("The Caretaker", 1 Jan 2027, owner approved: a daughter
              embracing her father at home; P5 stays in public/img) framed the way
              the reference frames people: a rounded
              photo breaking out of one emerald block, with a real catalogue
              card floating over its corner (working Add to quote, no new
              wording). */}
          <div className="relative mx-auto w-full max-w-[19rem] pb-8 pr-8 md:max-w-[26rem]">
            <div aria-hidden className="absolute bottom-0 right-0 top-10 left-10 rounded-[1.75rem] bg-brand-700" />
            <div className="relative overflow-hidden rounded-[1.75rem] shadow-[0_30px_60px_-30px_rgba(10,50,39,0.55)]">
              <img src="/img/otd-premium/p9-800.webp" srcSet="/img/otd-premium/p9-480.webp 480w, /img/otd-premium/p9-800.webp 800w" sizes="(min-width: 768px) 416px, 304px" alt="" width={800} height={1000} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover object-top" />
            </div>
            {product && (
              <div className="absolute -bottom-2 -right-2 hidden w-[44%] rotate-[3deg] shadow-[0_24px_40px_-22px_rgba(10,50,39,0.6)] sm:block">
                <PackMini p={product} />
              </div>
            )}
          </div>
          <div>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-700 ring-1 ring-ink-200"><User size={20} aria-hidden /></span>
            <h2 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[2.5rem] sm:leading-tight">Looking for a medicine?</h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-700 sm:text-base">
              Search by brand or salt, see the composition, and compare brands that contain the same medicine. Buyers in India can send an enquiry; prescription medicines need a valid prescription.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link to="/products" className="btn btn-lg btn-primary"><Search size={18} aria-hidden /> Explore products</Link>
              <Link to="/guides/reading-a-medicine-listing" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-800 hover:underline">
                How to read a listing <ArrowRight size={15} aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function ArchTalk() {
  const open = (view?: string) => window.dispatchEvent(new CustomEvent(OPEN_SUPPORT, { detail: view }));
  return (
    <section aria-labelledby="talk-title" className={SAGE}>
     <div className="page grid items-center gap-8 py-12 sm:py-16 md:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:py-20">
      <div className="mx-auto w-full max-w-[17rem] md:max-w-[24rem]">
        <div className={`overflow-hidden rounded-t-full ${MINT} ring-8 ring-white/70`}>
          <img src="/img/otd-premium/s2-800.webp" srcSet="/img/otd-premium/s2-480.webp 480w, /img/otd-premium/s2-800.webp 800w" sizes="(min-width: 768px) 384px, 272px" alt="" width={800} height={1000} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover object-top" />
        </div>
      </div>
      <div>
        <p className="eyebrow">Talk to us</p>
        <h2 id="talk-title" className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[2.5rem] sm:leading-tight">Prefer to talk it through with a person?</h2>
        <p className="mt-3 max-w-lg leading-relaxed text-ink-700">
          Not sure which product you need, how to put a list together, or what happens after you send it? Write to the OneTrueDose team on WhatsApp or by email. Your message comes to us, not to the assistant.
        </p>
        <div className="mt-7 grid max-w-lg gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => open("human")} className="flex items-center gap-3 rounded-2xl bg-brand-700 p-4 text-left text-white transition-colors hover:bg-brand-800">
            <MessageCircle size={20} className="shrink-0" aria-hidden />
            <span>
              <span className="block text-sm font-semibold">Message the team</span>
              <span className="block text-xs text-brand-100">WhatsApp or email</span>
            </span>
          </button>
          {CONTACT_EMAIL && (
            <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-ink-200 transition-colors hover:ring-brand-300">
              <Mail size={20} className="shrink-0 text-brand-700" aria-hidden />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink-900">Email us</span>
                <span className="block truncate text-xs text-ink-500">{CONTACT_EMAIL}</span>
              </span>
            </a>
          )}
        </div>
      </div>
     </div>
    </section>
  );
}

const BLANK_GIF = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

// minWidth: the image is only fetched at or above that viewport width (the
// layout hides it below), so phones never download desktop-only photos.
function ArchImg({ name, widths, sizes, alt = "", eager = false, className = "", minWidth, tablet }: { name: string; widths: number[]; sizes: string; alt?: string; eager?: boolean; className?: string; minWidth?: number; tablet?: { name: string; widths: number[]; maxWidth: number } }) {
  const max = widths[widths.length - 1];
  const srcSet = widths.map((w) => `/img/otd-premium/${name}-${w}.webp ${w}w`).join(", ");
  const img = (
    <img
      src={minWidth ? BLANK_GIF : `/img/otd-premium/${name}-${max}.webp`}
      srcSet={minWidth ? undefined : srcSet}
      sizes={minWidth ? undefined : sizes}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      className={className}
    />
  );
  if (!minWidth) return img;
  return (
    <picture>
      {/* Optional art-directed version for tablets (minWidth to tablet.maxWidth). */}
      {tablet && <source media={`(min-width: ${minWidth}px) and (max-width: ${tablet.maxWidth}px)`} srcSet={tablet.widths.map((w) => `/img/otd-premium/${tablet.name}-${w}.webp ${w}w`).join(", ")} sizes={sizes} type="image/webp" />}
      <source media={`(min-width: ${minWidth}px)`} srcSet={srcSet} sizes={sizes} type="image/webp" />
      {img}
    </picture>
  );
}

function ArchTop() {
  const picks = useProductsBySlug(HERO_PACKS);
  const packs = picks.products.filter((p) => p.imageUrl && !p.imageUrl.startsWith("/img/") && homeSafe(p)).slice(0, 6);
  // Hero fit variants for the owner's comparison (local preview only):
  //   fit=0  the earlier Emerald Disc integration (tall band)
  //   fit=a  "Compact band": shorter band, tighter padding
  //   fit=b  "Continuous band" (default): compact band whose colour flows
  //          into the top of the product shelf, with slightly shorter cards.
  // Variant B (owner approved 1 Jan 2027) is the default; fit=0|a remain for
  // comparison on the local dev server only.
  const fitParam = import.meta.env.DEV && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("fit") : null;
  const fit = fitParam === "a" || fitParam === "0" ? fitParam : "b";
  const heroBox = {
    "0": "min-h-[19rem] lg:min-h-[33rem] xl:min-h-[36rem]",
    a: "min-h-[19rem] lg:min-h-[27rem] xl:min-h-[28rem]",
    b: "min-h-[19rem] lg:min-h-[25rem] xl:min-h-[26rem]",
  }[fit];
  const textPad = fit === "0" ? "lg:py-20" : "lg:py-12";
  const h1Size = fit === "0" ? "lg:text-[3.4rem] xl:text-[4.1rem] 2xl:text-[4.4rem]" : "lg:text-[3.1rem] xl:text-[3.6rem] 2xl:text-[3.9rem]";
  const band = "bg-[#DCEAE3]"; // pale greens standardised 1 Jan 2027: hero + One enquiry
  return (
    <>
      {/* Hero: pale band, bold headline and search on the left, the Emerald
          Disc still life (H2, owner approved 1 Jan 2027) bleeding off the right
          edge. Its background is transparent, so it has no visible edge.
          Tablets and up only; phones never fetch it. */}
      <section className={`relative overflow-x-clip ${fit === "b" ? "pb-[2.75rem] md:pb-[3.25rem] lg:pb-[4.5rem]" : "border-b border-ink-200/60"} ${band} min-[1680px]:mx-auto min-[1680px]:max-w-[1600px] min-[1680px]:rounded-b-[2rem] min-[1680px]:border-b-0`}>
        {/* Drawn as a CSS background in a media query (index.css,
            .arch-disc): a <picture> in prerendered HTML is read by the
            browser's early scanner at a 980px default width on phones, which
            fetched this desktop file there. Backgrounds load only when the
            rule applies to a shown element. */}
        <div aria-hidden className="arch-disc pointer-events-none absolute bottom-0 right-0 hidden h-full max-w-[56%] md:block min-[1680px]:rounded-br-[2rem]" />
        <div className="page relative md:grid md:grid-cols-2 md:items-stretch md:gap-6">
          <div className={`max-w-2xl pb-4 pt-3 sm:py-9 md:self-center ${textPad}`}>
            {/* Phones: the same Emerald Disc, composed for a narrow screen —
                headline beside a smaller disc that bleeds off the right edge,
                text and actions full width below. Small files (13–22 KB);
                tablets and desktops never fetch them. */}
            <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 md:block">
              <h1 className={`text-[1.625rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink-900 min-[400px]:text-[1.875rem] sm:text-[2.5rem] ${h1Size}`}>
                Medicine quotes, <span className="whitespace-nowrap text-brand-700">in one list.</span>
              </h1>
              <picture className="-mr-4 block w-[clamp(8.5rem,42vw,13.5rem)] md:hidden">
                <source media="(max-width: 767px)" srcSet="/img/otd-premium/h3-360.webp 360w, /img/otd-premium/h3-520.webp 520w" sizes="42vw" type="image/webp" />
                <img src={BLANK_GIF} alt="" width={360} height={311} fetchPriority="high" decoding="async" className="pointer-events-none block h-auto w-full" />
              </picture>
            </div>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-700 sm:mt-3 sm:text-base lg:mt-4 lg:text-lg">
              Find the medicines you need, add them to one list, and send a single enquiry for all of them.
            </p>
            <div id="hero-search" className="mt-6 hidden lg:block"><SearchBox variant="hero" /></div>
            <div className="mt-3"><HeroChips /></div>
            <div className="md:hidden"><HeroActions /></div>
            {/* Tablet: one clear action plus a quiet link (existing wording). */}
            <div className="mt-5 hidden flex-wrap items-center gap-x-5 gap-y-3 md:flex lg:hidden">
              <Link to="/products" className="btn btn-primary"><ClipboardList size={17} aria-hidden /> Browse the catalogue</Link>
              <Link to="/business-enquiry" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-800 hover:underline">
                <Building2 size={16} aria-hidden /> Start a business enquiry
              </Link>
            </div>
          </div>
          <div aria-hidden className={`hidden md:block ${heroBox}`} />
        </div>
      </section>
      <section id="hero-shelf" className={`relative border-b border-ink-200/70 ${fit === "b" ? "-mt-[2.75rem] bg-[linear-gradient(to_bottom,transparent_0,transparent_2.75rem,#ffffff_2.75rem)] md:-mt-[3.25rem] md:bg-[linear-gradient(to_bottom,transparent_0,transparent_3.25rem,#ffffff_3.25rem)] lg:-mt-[4.5rem] lg:bg-[linear-gradient(to_bottom,transparent_0,transparent_4.5rem,#ffffff_4.5rem)]" : "bg-white"}`}>
        <div className={`page ${fit === "0" ? "py-4 sm:py-8" : fit === "a" ? "py-4 sm:py-6" : "pb-5 pt-0 sm:pb-7"}`}>
          <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0">
            {(packs.length ? packs : Array.from({ length: 6 }, () => null)).map((p, i) => (
              <li key={p?.id ?? i} className="w-[40%] shrink-0 snap-start sm:w-[28%] lg:w-auto">
                {p ? <PackMini p={p} eager={i < 3} compact={fit === "b"} /> : <span className="skeleton block aspect-[3/4] rounded-2xl" />}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

function ArchBenefits() {
  const items = [
    { title: "Search by composition", body: "Every brand with the same salt, side by side" },
    { title: "One list, one enquiry", body: "Every product and quantity together" },
    { title: "Suppliers quote", body: "Price, stock and delivery in their quotation" },
    { title: "Nothing charged here", body: "You deal with the supplier directly" },
  ];
  return (
    <section aria-label="How OneTrueDose works" className="bg-canvas">
      <ol className="page grid grid-cols-2 gap-x-4 gap-y-8 py-10 lg:grid-cols-4 lg:gap-x-8 lg:py-16">
        {items.map(({ title, body }, i) => (
          <li key={title} className="text-center">
            <img src={`/img/otd-premium/s1-step${i + 1}-600.webp`} alt="" width={600} height={338} loading="lazy" decoding="async" className="mx-auto aspect-[16/9] w-full max-w-[17rem] object-contain" />
            <span className="mt-3 block text-xs font-semibold tabular text-accent-700">0{i + 1}</span>
            <span className="block font-display text-[15px] font-bold text-ink-900 lg:text-lg">{title}</span>
            <span className="mx-auto mt-1 block max-w-[15rem] text-xs leading-snug text-ink-500 sm:text-sm">{body}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Category thumbnails (GPT Image 2.6 Sunburst still lifes, 1 Jan 2027; no
// packaging or text). A category without an entry simply shows no picture.
const CATEGORY_THUMBS = new Set(["antibiotics", "cold-immunity", "diabetes-care", "digestive-care", "pain-relief", "skin-care", "vitamins-supplements"]);

function ArchCategories({ categories, loading }: { categories: Category[] | undefined; loading: boolean }) {
  const list = (categories ?? []).filter((c) => (c.productCount ?? 0) > 0).slice(0, 8);
  const filler = list.length % 2;
  return (
    <section aria-labelledby="cats-title">
      <div className="flex flex-col">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 id="cats-title" className="section-title">Shop the catalogue by category</h2>
            <p className="section-sub">Every product with its composition, form and maker</p>
          </div>
          <Link to="/categories" className="tap whitespace-nowrap text-sm font-semibold text-brand-700 hover:text-brand-800">All categories</Link>
        </div>
        <ul className="grid flex-1 grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ink-200 bg-ink-200 lg:grid-cols-4">
          {loading && Array.from({ length: 8 }).map((_, i) => <li key={i} className="skeleton h-20 bg-white" />)}
          {list.map((c) => (
            <li key={c.slug} className="bg-white">
              <Link to={categoryPath(c.slug)} className="group relative flex h-full items-end justify-between gap-3 p-4 transition-colors hover:bg-brand-50 lg:p-6">
                <span className="flex min-w-0 flex-1 flex-col gap-2.5 lg:gap-3">
                {CATEGORY_THUMBS.has(c.slug) && (
                  <img
                    src={`/img/categories-v1/${c.slug}-192.webp`}
                    srcSet={`/img/categories-v1/${c.slug}-96.webp 96w, /img/categories-v1/${c.slug}-192.webp 192w`}
                    sizes="(min-width: 1024px) 64px, 48px"
                    width={192}
                    height={192}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-black/5 lg:h-16 lg:w-16"
                  />
                )}
                <span className="min-w-0">
                  <span className="line-clamp-2 block font-display font-bold leading-snug text-ink-900 sm:text-[17px]">{titleCase(c.name)}</span>
                  <span className="text-xs text-ink-500 tabular">{c.productCount} products</span>
                </span>
                </span>
                {/* Phones: the arrow sits beside the picture so a long name gets the full tile width. */}
                <ArrowRight size={17} className="absolute right-4 top-4 shrink-0 text-brand-700 transition-transform group-hover:translate-x-0.5 sm:static" aria-hidden />
              </Link>
            </li>
          ))}
          {!loading && filler > 0 && (
            <li className="bg-brand-700">
              <Link to="/products" className="group flex h-full items-center justify-between gap-3 p-4 text-white transition-colors hover:bg-brand-800 lg:p-6">
                <span className="min-w-0">
                  <span className="block font-display font-bold sm:text-[17px]">All products</span>
                  <span className="text-xs text-brand-100">Browse the catalogue</span>
                </span>
                <ArrowRight size={17} className="shrink-0" aria-hidden />
              </Link>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

function ArchPackRail({ products, loading }: { products: Product[]; loading: boolean }) {
  return (
    <section>
      <ProductRail
        id="packs"
        title="Know the pack when you see it"
        subtitle="Medicines shown with the manufacturer's own pack photo, A to Z by ingredient"
        seeAllTo="/products?photo=1"
        products={products}
        loading={loading}
      />
    </section>
  );
}

function ArchOneEnquiry() {
  const points = [
    "Find products by brand or composition, and compare makers",
    "Put every product and quantity on one enquiry list",
    "Send the list with your business details, by email or WhatsApp",
    "The supplier replies with price, stock and delivery time",
    "You agree price, terms and delivery with the supplier directly",
  ];
  return (
    <section aria-labelledby="biz-title" className={MINT}>
     <div className="page grid gap-8 py-12 sm:py-16 md:grid-cols-2 md:items-center lg:gap-14 lg:py-20">
      <div className="relative hidden min-h-[26rem] overflow-hidden rounded-[1.75rem] bg-brand-800 md:block">
        <ArchImg minWidth={768} name="q1b" widths={[640, 1200]} tablet={{ name: "q1tb", widths: [480, 960], maxWidth: 1279 }} sizes="(min-width: 768px) 45vw, 100vw" className="absolute inset-0 h-full w-full object-cover object-right-top xl:object-right" />
        <QuoteListCard className="absolute bottom-6 left-6 w-[62%] max-w-[19rem]" />
      </div>
      <div className="flex flex-col justify-center">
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
        <div className="mt-7"><Link to="/business-enquiry" className="btn btn-lg btn-primary"><Building2 size={18} aria-hidden /> Start a business enquiry</Link></div>
      </div>
     </div>
    </section>
  );
}

// In place of "Explore by manufacturer" (removed from the home page at the
// owner's request, 1 Jan 2027; /manufacturers and product pages keep maker
// links): the original "Why OneTrueDose" section, word for word, on an ivory
// band and led by photo W2 ("The Reading Table", 1 Jan 2027).
function ArchWhy() {
  return (
    <section aria-labelledby="why-title" className="grid items-center gap-6 sm:gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
      <div className="overflow-hidden rounded-[1.75rem] bg-[#E7E3DB] shadow-[0_24px_48px_-28px_rgba(15,76,59,0.35)] ring-1 ring-[#E7E3DB]">
        <img
          src="/img/otd-premium/w2-960.webp"
          srcSet="/img/otd-premium/w2-640.webp 640w, /img/otd-premium/w2-960.webp 960w, /img/otd-premium/w2-1536.webp 1536w"
          sizes="(min-width: 1280px) 620px, (min-width: 1024px) 48vw, 92vw"
          alt=""
          width={960}
          height={640}
          loading="lazy"
          decoding="async"
          className="aspect-[2/1] w-full object-cover object-[72%_62%] lg:aspect-[4/3.4]"
        />
      </div>
      <div>
        <p className="eyebrow">Why {BRAND_NAME}</p>
        <h2 id="why-title" className="mt-2 font-display text-2xl font-bold tracking-tight text-ink-900 sm:text-[2rem] sm:leading-tight">
          Medicine information you can check, then a quote you control
        </h2>
        {/* Phones: compact rows with hairline dividers; from 640px: cards. */}
        <ul className="mt-5 grid border-b border-[#E7E3DB] sm:mt-7 sm:gap-3 sm:border-0 sm:grid-cols-2">
          {WHY_POINTS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="border-t border-[#E7E3DB] py-3.5 sm:rounded-2xl sm:border sm:bg-white sm:p-5">
              <div className="flex items-center gap-2.5 sm:block">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-[#C6A46C]/70 sm:h-9 sm:w-9 sm:bg-[#FAF8F3]" aria-hidden>
                  <Icon size={16} />
                </span>
                <h3 className="font-sans text-base font-semibold tracking-normal text-ink-900 sm:mt-3">{title}</h3>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600 sm:mt-1">{body}</p>
            </li>
          ))}
        </ul>
        <Link to="/trust" className="btn btn-secondary mt-5 sm:mt-7">
          Read Trust &amp; safety <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </section>
  );
}

function ArchClosing() {
  return (
    <section aria-labelledby="close-title" className="relative z-10 -mb-16 bg-brand-800 text-white">
      <ArchImg minWidth={768} name="c1" widths={[960, 1536]} sizes="100vw" className="pointer-events-none absolute inset-0 hidden h-full w-full object-cover object-[80%_50%] md:block" />
      <div className="page relative py-14 sm:py-20 lg:py-24">
      <div className="max-w-xl text-center md:text-left">
        <h2 id="close-title" className="font-display text-[1.75rem] font-bold tracking-tight sm:text-[2.5rem]">Ready when you are</h2>
        <p className="mt-3 max-w-lg text-brand-100 md:mx-0">Find the medicines you need, add them to one list, and send a single enquiry for all of them.</p>
        <div className="mt-7 hidden text-left sm:block"><SearchBox variant="hero" /></div>
        <div className="mt-5 grid gap-3 text-left sm:grid-cols-2">
          <Link to="/products" className="group flex items-center gap-3 rounded-2xl bg-white p-4 text-ink-900 transition-shadow hover:shadow-cardHover">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Search size={20} aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-ink-500">Looking for a medicine?</span>
              <span className="block font-semibold">Explore products</span>
            </span>
            <ArrowRight size={18} className="text-brand-700" aria-hidden />
          </Link>
          <Link to="/business-enquiry" className="group flex items-center gap-3 rounded-2xl bg-brand-900/70 p-4 ring-1 ring-white/20 backdrop-blur-sm transition-colors hover:bg-brand-900/85">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10"><Building2 size={20} aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-brand-100">Buying for a business?</span>
              <span className="block font-semibold">Start a business enquiry</span>
            </span>
            <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
      </div>
      </div>
    </section>
  );
}
