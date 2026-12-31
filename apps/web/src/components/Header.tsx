import { categoryPath } from "../lib/paths";
import { useQuoteList, useQuoteRequests } from "../lib/quote";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, ChevronLeft, ChevronRight, ClipboardCheck, FileUp, Heart, ClipboardList, LifeBuoy, Package, ShoppingCart, User, ShoppingBag, Sparkles, Search } from "lucide-react";
import { OPEN_SUPPORT } from "../lib/support";
import { isCounterHome } from "../lib/homeVariant";
import { AI_NAME, useAiEnabled } from "../lib/ai";
import { CAN_ORDER, CATALOGUE_ONLY, LIMITED_ORDERING, QUOTES_ONLY } from "../lib/features";
import { api, type Envelope } from "../lib/api";
import type { Category } from "../types";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useWishlist } from "../lib/prefs";
import { useSentEnquiries } from "../lib/sentEnquiries";
import { categoryLook } from "../lib/categories";
import SearchBox from "./SearchBox";
import PinSelector from "./PinSelector";
import Logo from "./Logo";
import { useMarket } from "../hooks/useMarket";

/** Whether a sideways strip has more to show on either side. */
function useScrollEdges(ref: React.RefObject<HTMLElement | null>, deps: unknown) {
  const [edge, setEdge] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [ref, deps]);
  return edge;
}

export default function Header() {
  const { t } = useMarket();
  const { user } = useAuth();
  const { cart } = useCart();
  const wishlist = useWishlist();
  const location = useLocation();
  const itemCount = cart?.itemCount ?? 0;
  const [bump, setBump] = useState(false);
  const [prevCount, setPrevCount] = useState(itemCount);

  // Animate the cart badge when the count goes up — confirms an add from
  // anywhere on the page without a modal.
  if (itemCount !== prevCount) {
    if (itemCount > prevCount) setBump(true);
    setPrevCount(itemCount);
  }


  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Envelope<Category[]>>("/api/v1/categories"),
    staleTime: 5 * 60_000,
  });
  const sent = useSentEnquiries();
  const catRef = useRef<HTMLUListElement>(null);
  const catEdge = useScrollEdges(catRef, categories);

  // Exactly one search box is mounted (desktop row or mobile row) so focus,
  // the "/" shortcut and screen readers never meet a hidden duplicate.
  // null = not known yet (prerendered HTML): both search boxes are there and
  // the md: classes show the right one until JavaScript keeps just that one.
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // Publish the header's live height so sticky sub-bars (e.g. listing
  // toolbar) sit right under it at every breakpoint and scroll state.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    // Not pinned (a phone held sideways, see the class below): nothing sits under it.
    const set = () =>
      document.documentElement.style.setProperty("--header-h", getComputedStyle(el).position === "sticky" ? `${el.offsetHeight}px` : "0px");
    const ro = new ResizeObserver(set);
    ro.observe(el);
    window.addEventListener("resize", set);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", set);
    };
  }, []);

  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    // Hysteresis: the mobile PIN row collapses at 80px and returns near the
    // top, so the height change can't bounce the threshold back and forth.
    const onScroll = () => setScrolled((was) => (was ? window.scrollY > 4 : window.scrollY > 80));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Checkout is a focused flow: keep the brand and a way back, drop the
  // shopping chrome so nothing competes with finishing the order.
  const focused = location.pathname === "/checkout";

  // On the home page the hero carries the big search box. While it is on
  // screen the header's copy stays out of the way, so the page never shows
  // two search bars at once; it appears as soon as the hero scrolls away.
  // Design preview ?home=g: phones get the hero's own search, so the header
  // row is not drawn on the home page (decided up front: no layout shift).
  const phoneHeroSearch = location.pathname === "/" && isCounterHome();
  const [heroSearchVisible, setHeroSearchVisible] = useState(phoneHeroSearch);
  useEffect(() => {
    if (location.pathname !== "/" || typeof IntersectionObserver === "undefined") {
      setHeroSearchVisible(false);
      return;
    }
    if (!phoneHeroSearch) {
      // Default home page: unchanged behaviour (one look, at mount).
      const el = document.getElementById("hero-search");
      if (!el) { setHeroSearchVisible(false); return; }
      const one = new IntersectionObserver(([e]) => setHeroSearchVisible(e.isIntersecting && e.boundingClientRect.width > 0), { rootMargin: "-72px 0px 0px 0px" });
      one.observe(el);
      return () => one.disconnect();
    }
    // Preview ?home=g: the home page loads after the header, so wait for its search boxes
    // (desktop #hero-search, phones and tablets #hero-search-m).
    let io: IntersectionObserver | undefined;
    let tries = 0;
    const seen = new Map<Element, boolean>();
    const attach = () => {
      const els = ["hero-search", "hero-search-m"].map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
      if (!els.length) {
        if (tries++ < 50) timer = window.setTimeout(attach, 200);
        else setHeroSearchVisible(false);
        return;
      }
      io = new IntersectionObserver((entries) => {
        for (const e of entries) seen.set(e.target, e.isIntersecting && e.boundingClientRect.width > 0);
        setHeroSearchVisible([...seen.values()].some(Boolean));
      }, { rootMargin: "-72px 0px 0px 0px" });
      els.forEach((e) => io!.observe(e));
    };
    let timer = window.setTimeout(attach, 0);
    return () => { window.clearTimeout(timer); io?.disconnect(); };
  }, [location.pathname, phoneHeroSearch]);
  const phoneHeroVisible = heroSearchVisible;
  const quoteCount = useQuoteList().length + useQuoteRequests().length;
  const aiEnabled = useAiEnabled();
  const firstName = user?.fullName?.split(" ")[0];

  return (
    <header
      ref={headerRef}
      // A phone held sideways is too short for a pinned header: it scrolls away.
      className={`sticky top-0 z-40 [@media(max-height:480px)_and_(orientation:landscape)]:static border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/90 transition-shadow ${
        scrolled ? "border-ink-200 shadow-[0_4px_16px_-10px_rgba(23,37,33,0.18)]" : "border-ink-200"
      }`}
    >
      <div className="page">
        <div className="flex h-16 items-center gap-2 sm:gap-4 lg:h-[4.5rem]">
          <Logo />

          {!focused && (
            <>
              {CAN_ORDER && (
                <div className="hidden lg:block shrink-0">
                  <PinSelector />
                </div>
              )}

              {isDesktop !== false && (
                <div
                  className={`hidden flex-1 md:block max-w-2xl transition-[opacity,transform] duration-200 ${
                    heroSearchVisible ? "pointer-events-none -translate-y-1 opacity-0" : "opacity-100"
                  }`}
                  aria-hidden={heroSearchVisible || undefined}
                  inert={heroSearchVisible || undefined}
                >
                  <SearchBox />
                </div>
              )}

              <nav aria-label={t("nav.accountAndCart")} className="ml-auto flex items-center gap-0.5 sm:gap-1">
                {phoneHeroSearch && (
                  // Takes its place from the start (no shift); shows once the hero search scrolls away.
                  <button
                    type="button"
                    aria-label="Search medicines"
                    aria-hidden={phoneHeroVisible || undefined}
                    tabIndex={phoneHeroVisible ? -1 : undefined}
                    onClick={() => {
                      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                      // The hero holds a phone and a wider search box; CSS shows one. Focus that one.
                      setTimeout(() => [...document.querySelectorAll<HTMLInputElement>("#hero-search-m input")].find((i) => i.offsetParent !== null)?.focus(), 350);
                    }}
                    className={`icon-btn text-ink-800 transition-opacity md:hidden ${phoneHeroVisible ? "pointer-events-none opacity-0" : "opacity-100"}`}
                  >
                    <Search size={19} aria-hidden />
                  </button>
                )}
                {aiEnabled && (
                  <Link to="/ai" className="icon-btn sm:w-auto sm:gap-1.5 sm:px-2.5 sm:text-sm sm:font-medium text-brand-700" aria-label={AI_NAME} title={AI_NAME}>
                    <Sparkles size={18} aria-hidden /> <span className="hidden sm:inline">{AI_NAME}</span>
                  </Link>
                )}
                {CATALOGUE_ONLY ? (
                  <>
                  <Link
                    to="/quote"
                    className="relative order-last inline-flex h-10 items-center gap-2 rounded-xl px-2 min-[360px]:ml-1 min-[360px]:px-2.5 text-ink-800 hover:bg-ink-100 sm:bg-brand-600 sm:px-3.5 sm:text-white sm:hover:bg-brand-700"
                    aria-label={`Quote list, ${quoteCount} products`}
                  >
                    <ClipboardList size={18} aria-hidden />
                    <span className="hidden text-sm font-semibold sm:inline">Quote list</span>
                    {quoteCount > 0 && (
                      <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white tabular ring-2 ring-white sm:static sm:bg-white sm:text-brand-800 sm:ring-0">
                        {quoteCount}
                      </span>
                    )}
                  </Link>
                  {CAN_ORDER && (
                    <Link to="/track" className="icon-btn xl:w-auto xl:gap-1.5 xl:px-2.5 xl:text-sm xl:font-medium" aria-label={t("nav.trackOrder")} title={t("nav.trackOrder")}>
                      <Package size={19} aria-hidden /> <span className="hidden xl:inline">Track order</span>
                    </Link>
                  )}
                  </>
                ) : (
                  <>
                <Link
                  to="/upload-prescription"
                  className="hidden xl:inline-flex btn btn-sm btn-soft mr-1"
                >
                  <FileUp size={16} aria-hidden /> {t("nav.uploadRx")}
                </Link>
                <Link to="/track" className="hidden lg:inline-flex icon-btn w-auto px-2.5 gap-1.5 text-sm font-medium" title={t("nav.trackOrder")}>
                  <Package size={19} aria-hidden /> <span className="hidden xl:inline">{t("nav.orders")}</span>
                  <span className="sr-only xl:hidden">{t("nav.trackOrder")}</span>
                </Link>
                <Link
                  to={user ? "/account" : "/login"}
                  className="hidden md:inline-flex icon-btn w-auto px-2.5 gap-1.5 text-sm font-medium"
                >
                  <User size={19} aria-hidden />
                  <span className="hidden lg:inline max-w-[7rem] truncate">{user ? firstName ?? t("nav.account") : t("nav.signIn")}</span>
                  <span className="sr-only lg:hidden">{user ? "Your account" : "Sign in"}</span>
                </Link>
                  </>
                )}
                {QUOTES_ONLY && sent.length > 0 && (
                  // Returning buyers: earlier enquiries one click away, only once
                  // there are some on this device.
                  <Link to="/enquiry-status" className="hidden lg:inline-flex icon-btn w-auto gap-1.5 px-2.5 text-sm font-medium" title="Your enquiries">
                    <ClipboardCheck size={19} aria-hidden /> <span className="hidden xl:inline">Your enquiries</span>
                    <span className="sr-only xl:hidden">Your enquiries</span>
                  </Link>
                )}
                <Link to="/wishlist" className="icon-btn relative" aria-label={QUOTES_ONLY ? `Saved, ${wishlist.slugs.length} products` : `Wishlist, ${wishlist.slugs.length} items`}>
                  <Heart size={20} aria-hidden />
                  {wishlist.slugs.length > 0 && (
                    <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-brand-600 ring-2 ring-white" aria-hidden />
                  )}
                </Link>
                {CAN_ORDER && (
                <Link
                  to="/cart"
                  className="relative inline-flex h-10 items-center gap-2 rounded-xl px-2.5 text-ink-800 hover:bg-ink-100 sm:bg-ink-900 sm:px-3.5 sm:text-white sm:hover:bg-ink-800"
                  aria-label={`Cart, ${itemCount} items`}
                >
                  <ShoppingCart size={19} aria-hidden />
                  <span className="hidden sm:inline text-sm font-semibold">{t("nav.cart")}</span>
                  {itemCount > 0 && (
                    <span
                      onAnimationEnd={() => setBump(false)}
                      className={`absolute -right-1 -top-1 sm:static inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 text-xs font-bold text-white tabular ${
                        bump ? "animate-bump" : ""
                      }`}
                    >
                      {itemCount}
                    </span>
                  )}
                </Link>
                )}
              </nav>
            </>
          )}

          {focused && (
            <p className="ml-auto flex items-center gap-1.5 text-sm text-ink-500">
              <span className="hidden sm:inline">Secure checkout</span>
              <Link to="/cart" className="font-semibold text-brand-700 hover:underline">
                Back to cart
              </Link>
            </p>
          )}
        </div>

        {!focused && (
          <>
            {/* Mobile / tablet: search gets its own full-width row. */}
            {!isDesktop && !phoneHeroSearch && (
              <div className="pb-3 md:hidden">
                <SearchBox />
                {/* Collapses once the page scrolls so the sticky header stays slim. */}
                {!scrolled && CAN_ORDER && (
                  <div className="mt-2.5">
                    <PinSelector compact />
                  </div>
                )}
              </div>
            )}
            {CAN_ORDER && !LIMITED_ORDERING && (
              <div className="hidden md:flex lg:hidden pb-2.5">
                <PinSelector compact />
              </div>
            )}

            <div className="hidden md:flex -mb-px items-center gap-2">
            <nav aria-label={CATALOGUE_ONLY ? "Browse by category" : "Shop by category"} className="relative min-w-0 flex-1">
              <ul
                ref={catRef}
                className={`no-scrollbar flex items-center gap-1 overflow-x-auto scroll-smooth ${catEdge.right ? "pr-10" : ""}`}
                style={{
                  maskImage: `linear-gradient(to right, ${catEdge.left ? "transparent, #000 2.5rem" : "#000"}, ${catEdge.right ? "#000 calc(100% - 3rem), transparent" : "#000"})`,
                }}
              >
                {LIMITED_ORDERING && (
                  <li>
                    <Link
                      to="/products?order=1"
                      className={`mr-1.5 flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                        location.pathname === "/products" && new URLSearchParams(location.search).get("order") === "1"
                          ? "bg-brand-600 text-white"
                          : "bg-brand-50 text-brand-800 hover:bg-brand-100"
                      }`}
                    >
                      <ShoppingBag size={15} aria-hidden /> Order online
                    </Link>
                  </li>
                )}
                <li>
                  <NavLink
                    to="/products"
                    end
                    className={({ isActive }) => navClass(isActive && !location.search)}
                  >
                    All products
                  </NavLink>
                </li>
                {(categories?.data ?? []).map((c) => {
                  const Icon = categoryLook(c.slug).icon;
                  const active = location.pathname === categoryPath(c.slug);
                  return (
                    <li key={c.id}>
                      <Link to={categoryPath(c.slug)} className={navClass(active)}>
                        <Icon size={15} className="hidden" aria-hidden />
                        {c.name}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {/* With a mouse a sideways strip has no visible way to scroll;
                  these appear only when there are more categories that way. */}
              {(["left", "right"] as const).map((side) =>
                catEdge[side] ? (
                  <button
                    key={side}
                    type="button"
                    tabIndex={-1}
                    aria-hidden
                    onClick={() => catRef.current?.scrollBy({ left: (side === "left" ? -1 : 1) * catRef.current.clientWidth * 0.7 })}
                    className={`absolute top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-ink-200 bg-white text-ink-600 shadow-sm hover:text-ink-900 ${side === "left" ? "left-0" : "right-0"}`}
                  >
                    {side === "left" ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
                  </button>
                ) : null,
              )}
            </nav>
            {CATALOGUE_ONLY && (
              <nav aria-label="About and help" className="shrink-0">
                <ul className="flex items-center gap-1 border-l border-ink-200 pl-2">
                  {QUOTES_ONLY && (
                    <li>
                      <Link to="/business-enquiry" className={`${navClass(false)} font-semibold !text-brand-700`}>
                        <Building2 size={15} aria-hidden /> Business enquiry
                      </Link>
                    </li>
                  )}
                  <li className={QUOTES_ONLY ? "hidden xl:block" : undefined}>
                    <NavLink to="/manufacturers" className={({ isActive }) => navClass(isActive)}>
                      Manufacturers
                    </NavLink>
                  </li>
                  {QUOTES_ONLY && (
                    <li className="hidden lg:block">
                      <NavLink to="/trust" className={({ isActive }) => navClass(isActive)}>
                        Trust &amp; safety
                      </NavLink>
                    </li>
                  )}
                  <li>
                    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SUPPORT))} className={navClass(false)}>
                      <LifeBuoy size={15} className="text-ink-400" aria-hidden /> Help
                    </button>
                  </li>
                </ul>
              </nav>
            )}
            </div>
          </>
        )}
      </div>
    </header>
  );
}

function navClass(active: boolean) {
  return `flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-sm font-medium transition-colors ${
    active ? "border-brand-600 text-brand-800" : "border-transparent text-ink-600 hover:text-ink-900"
  }`;
}

function useMediaQuery(query: string) {
  return useSyncExternalStore<boolean | null>(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => null,
  );
}
