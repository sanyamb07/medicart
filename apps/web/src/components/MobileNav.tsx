import { NavLink, useLocation } from "react-router-dom";
import { FileUp, Heart, ClipboardList, Home, LayoutGrid, ShoppingBag, ShoppingCart, User } from "lucide-react";
import { CATALOGUE_ONLY, LIMITED_ORDERING } from "../lib/features";
import { useCart } from "../hooks/useCart";
import { useAuth } from "../hooks/useAuth";
import { useQuoteList, useQuoteRequests } from "../lib/quote";
import { useMarket } from "../hooks/useMarket";

// Thumb-reach navigation for phones. Hidden on pages that render their own
// sticky action bar (product detail, cart, checkout) so two bars never stack.
const PAGES_WITH_ACTION_BAR = [/^\/products\/[^/]+$/, /^\/cart$/, /^\/checkout$/];

export default function MobileNav() {
  const { cart } = useCart();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { t } = useMarket();
  const quoteCount = useQuoteList().length + useQuoteRequests().length;
  if (PAGES_WITH_ACTION_BAR.some((r) => r.test(pathname))) return null;
  const count = cart?.itemCount ?? 0;

  const items: { to: string; label: string; icon: typeof Home; end?: boolean; badge?: number }[] = CATALOGUE_ONLY
    ? [
        { to: "/", label: t("nav.home"), icon: Home, end: true },
        { to: "/categories", label: t("nav.categories"), icon: LayoutGrid },
        LIMITED_ORDERING
          ? { to: "/products?order=1", label: "Order", icon: ShoppingBag }
          : { to: "/products", label: "Products", icon: LayoutGrid },
        ...(LIMITED_ORDERING
          ? [{ to: "/cart", label: t("nav.cart"), icon: ShoppingCart, badge: count }]
          : [{ to: "/wishlist", label: "Saved", icon: Heart }]),
        { to: "/quote", label: "Quote", icon: ClipboardList, badge: quoteCount },
      ]
    : [
    { to: "/", label: t("nav.home"), icon: Home, end: true },
    { to: "/categories", label: t("nav.categories"), icon: LayoutGrid },
    { to: "/upload-prescription", label: t("nav.uploadRx"), icon: FileUp },
    { to: user ? "/account" : "/login", label: user ? t("nav.account") : t("nav.signIn"), icon: User },
    { to: "/cart", label: t("nav.cart"), icon: ShoppingCart, badge: count },
      ];

  return (
    <nav
      aria-label={t("nav.primary")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white/95 backdrop-blur shadow-bar pb-safe md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map(({ to, label, icon: Icon, end, badge }) => (
          <li key={label}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${
                  isActive ? "text-brand-700" : "text-ink-500"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-brand-600" aria-hidden />}
                  <span className="relative">
                    <Icon size={22} strokeWidth={isActive ? 2.25 : 1.75} aria-hidden />
                    {!!badge && (
                      <span className="absolute -right-2.5 -top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white tabular">
                        {badge}
                      </span>
                    )}
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
