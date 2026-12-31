import { lazy, Suspense, useEffect, type ComponentType } from "react";
import { useMarket } from "./hooks/useMarket";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { hydrationDone, reloadForNewDeploy } from "./lib/hydration";
import { CATALOGUE_ONLY, LIMITED_ORDERING, QUOTES_ONLY } from "./lib/features";
import { captureReferralFromURL } from "./lib/affiliateRef";
import { gaPageView } from "./lib/ga";
import { TRUST_TOPIC_SLUGS } from "./lib/trust";
import { GUIDE_SLUGS } from "./lib/guides";
import Header from "./components/Header";
import Footer from "./components/Footer";
import DemoBanner from "./components/DemoBanner";
import CountrySuggestion from "./components/CountrySuggestion";
import AIChatWidget from "./components/AIChatWidget";
import MobileNav from "./components/MobileNav";
import NotFound from "./components/NotFound";
// Every page is its own chunk: a visit downloads only the page it opens.
// Prerendered pages preload theirs (scripts/prerender.mjs) and main.tsx
// fetches the other browse pages once the first one is done.
// A page the visitor opens whose file is gone after a deploy: reload once for
// the new site (only here, where someone is waiting for the page; files
// fetched ahead in the background may fail quietly).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the same bound React.lazy uses
function page<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy<T>(() => load().catch((e: unknown) => (reloadForNewDeploy() ? new Promise<never>(() => {}) : Promise.reject(e))));
}
const Home = page(() => import("./pages/Home"));
const ProductListing = page(() => import("./pages/ProductListing"));
const ProductDetail = page(() => import("./pages/ProductDetail"));
const Compare = page(() => import("./pages/Compare"));
const Privacy = page(() => import("./pages/Privacy"));
const AiHelper = page(() => import("./pages/AiHelper"));
const About = page(() => import("./pages/About"));
const Cart = page(() => import("./pages/Cart"));
const Quote = page(() => import("./pages/Quote"));
const Trust = page(() => import("./pages/Trust"));
const CountryPage = page(() => import("./pages/CountryPage"));
const BusinessEnquiry = page(() => import("./pages/BusinessEnquiry"));
const Sourcing = page(() => import("./pages/Sourcing"));
const TrustTopic = page(() => import("./pages/TrustTopic"));
const Guide = page(() => import("./pages/Guide"));
const EnquiryStatus = page(() => import("./pages/EnquiryStatus"));
const SupportChat = page(() => import("./components/support/SupportChat"));
const Enquiry = page(() => import("./pages/Enquiry"));
const Checkout = page(() => import("./pages/Checkout"));
const OrderConfirmation = page(() => import("./pages/OrderConfirmation"));
const OrderTracking = page(() => import("./pages/OrderTracking"));
const Login = page(() => import("./pages/Login"));
const MockCheckout = page(() => import("./pages/MockCheckout"));
const Account = page(() => import("./pages/Account"));
const Businesses = page(() => import("./pages/Businesses"));
const Ingredients = page(() => import("./pages/Ingredients"));
const Ingredient = page(() => import("./pages/Ingredient"));
const Manufacturers = page(() => import("./pages/Manufacturers"));
const Wishlist = page(() => import("./pages/Wishlist"));
const Categories = page(() => import("./pages/Categories"));
const UploadPrescription = page(() => import("./pages/UploadPrescription"));
const Help = page(() => import("./pages/Help"));
const AdminLogin = page(() => import("./pages/admin/AdminLogin"));
const AdminOrders = page(() => import("./pages/admin/AdminOrders"));
const AdminOrderDetail = page(() => import("./pages/admin/AdminOrderDetail"));
const AdminPrescriptions = page(() => import("./pages/admin/AdminPrescriptions"));
const AdminCatalog = page(() => import("./pages/admin/AdminCatalog"));
const AdminCatalogBatches = page(() => import("./pages/admin/AdminCatalogBatches"));
const AdminCustomers = page(() => import("./pages/admin/AdminCustomers"));
const AdminEnquiries = page(() => import("./pages/admin/AdminEnquiries"));
const AdminInsights = page(() => import("./pages/admin/AdminInsights"));
const AdminSupport = page(() => import("./pages/admin/AdminSupport"));
const AdminBusinessEnquiries = page(() => import("./pages/admin/AdminBusinessEnquiries"));
const AdminWhatsApp = page(() => import("./pages/admin/AdminWhatsApp"));
const PlatformLogin = page(() => import("./pages/platform/PlatformLogin"));
const PlatformBusinesses = page(() => import("./pages/platform/PlatformBusinesses"));
const PlatformProducts = page(() => import("./pages/platform/PlatformProducts"));
const PlatformProductForm = page(() => import("./pages/platform/PlatformProductForm"));
const PlatformAffiliates = page(() => import("./pages/platform/PlatformAffiliates"));
const PlatformPhotos = page(() => import("./pages/platform/PlatformPhotos"));
const PlatformMedicines = page(() => import("./pages/platform/PlatformMedicines"));
const AffiliateLogin = page(() => import("./pages/AffiliateLogin"));
const AffiliateApply = page(() => import("./pages/AffiliateApply"));
const AffiliateDashboard = page(() => import("./pages/AffiliateDashboard"));

// Sits inside the page's Suspense boundary: React attaches a boundary's
// content in one go, so this effect runs only once the page is attached,
// however slow the device is (window "load" can fire before that).
function HydrationDone() {
  useEffect(() => {
    hydrationDone();
  }, []);
  return null;
}

export default function App() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith("/admin");
  const isPlatform = location.pathname.startsWith("/platform");
  const isAffiliate = location.pathname.startsWith("/affiliate");
  // Checkout and payment stay focused: no footer links or chat bubble to
  // pull people away mid-order.
  const isFocused = location.pathname === "/checkout" || location.pathname.startsWith("/pay/");
  // On phones the floating chat bubble covers product cards and sticky buy
  // bars, so there it only shows on pages without those (help, account,
  // tracking). Desktop always has it.
  const chatOnPhones = ["/account", "/track"].includes(location.pathname) || location.pathname.startsWith("/help");

  useEffect(() => {
    captureReferralFromURL();
  }, []);

  useEffect(() => {
    // After the page has set its own title.
    const t = setTimeout(() => gaPageView(location.pathname), 0);
    return () => clearTimeout(t);
  }, [location.pathname]);

  // New page → start at the top (but keep in-page #anchors working).
  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0 });
  }, [location.pathname, location.hash]);

  if (isPlatform) {
    return (
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/platform" element={<PlatformLogin />} />
        <Route path="/platform/businesses" element={<PlatformBusinesses />} />
        <Route path="/platform/affiliates" element={<PlatformAffiliates />} />
        <Route path="/platform/photos" element={<PlatformPhotos />} />
        <Route path="/platform/medicines" element={<PlatformMedicines />} />
        <Route path="/platform/products" element={<PlatformProducts />} />
        <Route path="/platform/products/new" element={<PlatformProductForm />} />
        <Route path="/platform/products/:id" element={<PlatformProductForm />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    );
  }

  if (isAffiliate && CATALOGUE_ONLY) {
    return <Navigate to="/" replace />;
  }

  if (isAffiliate) {
    return (
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/affiliate" element={<AffiliateLogin />} />
        <Route path="/affiliate/apply" element={<AffiliateApply />} />
        <Route path="/affiliate/dashboard" element={<AffiliateDashboard />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SkipLink />
      {!isAdmin && <DemoBanner />}
      {/* Store-switch suggestions only make sense when there are stores to switch to. */}
      {!isAdmin && !CATALOGUE_ONLY && <CountrySuggestion />}
      <Header />
      <main id="main" className="flex-1">
        <Suspense fallback={<RouteFallback />}>
      <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/products" element={<ProductListing />} />
          <Route path="/products/:slug" element={<ProductDetail />} />
          {["/products/page/:page", "/category/:category", "/category/:category/page/:page", "/manufacturer/:maker", "/manufacturer/:maker/page/:page"].map(
            (path) => <Route key={path} path={path} element={<ProductListing />} />,
          )}
          <Route path="/manufacturers" element={<Manufacturers />} />
          <Route path="/about" element={<About />} />
          <Route path="/enquiry" element={<Enquiry />} />
          <Route path="/quote" element={<Quote />} />
          <Route path="/ai" element={<AiHelper />} />
          {QUOTES_ONLY && (
            <>
              <Route path="/trust" element={<Trust />} />
              {["/us", "/uk", "/au"].map((path) => (
                <Route key={path} path={path} element={<CountryPage />} />
              ))}
              <Route path="/ingredients" element={<Ingredients />} />
              <Route path="/ingredients/:slug" element={<Ingredient />} />
              <Route path="/enquiry-status" element={<EnquiryStatus />} />
              <Route path="/business-enquiry" element={<BusinessEnquiry />} />
              {["/pharmaceutical-suppliers-india", "/source-generic-medicines-india", "/wholesale-medicine-procurement"].map((path) => (
                <Route key={path} path={path} element={<Sourcing />} />
              ))}
              {["/guides", ...GUIDE_SLUGS.map((s) => `/guides/${s}`)].map((path) => (
                <Route key={path} path={path} element={<Guide />} />
              ))}
              {TRUST_TOPIC_SLUGS.map((slug) => (
                <Route key={slug} path={`/trust/${slug}`} element={<TrustTopic slug={slug} />} />
              ))}
            </>
          )}
          {CATALOGUE_ONLY ? (
            <>
              {/* Catalogue-only: shopping and customer-account pages lead to the enquiry form. */}
              {[...(LIMITED_ORDERING ? [] : ["/cart", "/checkout", "/orders/:reference/confirmation", "/track"]), "/login", "/account",
                "/businesses", "/upload-prescription", ...(LIMITED_ORDERING ? [] : ["/help/:topic"]), "/pay/mock/:providerOrderId"].map((path) => (
                <Route key={path} path={path} element={<Navigate to="/enquiry" replace />} />
              ))}
              {LIMITED_ORDERING && (
                <>
                  <Route path="/cart" element={<Cart />} />
                  <Route path="/checkout" element={<Checkout />} />
                  <Route path="/orders/:reference/confirmation" element={<OrderConfirmation />} />
                  <Route path="/track" element={<OrderTracking />} />
                  <Route path="/help/:topic" element={<Help />} />
                </>
              )}
              <Route path="/compare" element={<Compare />} />
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/categories" element={<Categories />} />
              <Route path="/privacy" element={<Privacy />} />
            </>
          ) : (
            <>
          <Route path="/compare" element={<Compare />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/orders/:reference/confirmation" element={<OrderConfirmation />} />
          <Route path="/track" element={<OrderTracking />} />
          <Route path="/login" element={<Login />} />
          <Route path="/account" element={<Account />} />
          <Route path="/businesses" element={<Businesses />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/upload-prescription" element={<UploadPrescription />} />
          <Route path="/help/:topic" element={<Help />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/pay/mock/:providerOrderId" element={<MockCheckout />} />
            </>
          )}

          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/orders" element={<AdminOrders />} />
          <Route path="/admin/orders/:id" element={<AdminOrderDetail />} />
          <Route path="/admin/prescriptions" element={<AdminPrescriptions />} />
          <Route path="/admin/catalog" element={<AdminCatalog />} />
          <Route path="/admin/catalog/:productId/batches" element={<AdminCatalogBatches />} />
          <Route path="/admin/customers" element={<AdminCustomers />} />
          <Route path="/admin/enquiries" element={<AdminEnquiries />} />
          <Route path="/admin/insights" element={<AdminInsights />} />
          <Route path="/admin/support" element={<AdminSupport />} />
          <Route path="/admin/business-enquiries" element={<AdminBusinessEnquiries />} />
          <Route path="/admin/whatsapp" element={<AdminWhatsApp />} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      <HydrationDone />
      </Suspense>
      </main>
      {!isFocused && <Footer />}
      {!isAdmin && !isFocused && !CATALOGUE_ONLY && (
        <div className={chatOnPhones ? undefined : "hidden md:block"}>
          <AIChatWidget />
        </div>
      )}
      {!isAdmin && !isFocused && QUOTES_ONLY && (
        <Suspense fallback={null}>
          <SupportChat />
        </Suspense>
      )}
      {!isAdmin && <MobileNav />}
    </div>
  );
}

// Staff, platform and affiliate screens are code-split so shoppers never
// download them; this is what briefly shows while one loads.
function RouteFallback() {
  return (
    // A full screen tall, so the footer never shows (and then jumps) while a page loads.
    <div className="page min-h-[calc(100svh-4rem)] py-16" aria-busy="true">
      <div className="skeleton h-8 w-48" />
      <div className="skeleton mt-6 h-64 rounded-2xl" />
    </div>
  );
}

// First stop for keyboard users, ahead of the banner and the header.
function SkipLink() {
  const { t } = useMarket();
  return (
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[60] btn btn-primary">
      {t("a11y.skipToContent")}
    </a>
  );
}
