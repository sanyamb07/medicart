import { trackContactLink } from "../lib/visit";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, type Envelope } from "../lib/api";
import type { Category } from "../types";
import Logo from "./Logo";
import CountrySelector from "./CountrySelector";
import { useMarket } from "../hooks/useMarket";
import { CATALOGUE_NOTICE_LONG, CATALOGUE_ONLY, ENQUIRY_MARKETS, LIMITED_ORDERING, PHARMACIST, PHARMACY_LICENCE, QUOTES_ONLY, RX_ORDERING } from "../lib/features";
import { BRAND_NAME, CONTACT_EMAIL } from "../lib/brand";
import { categoryPath } from "../lib/paths";

export default function Footer() {
  const { t } = useMarket();
  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Envelope<Category[]>>("/api/v1/categories"),
    staleTime: 5 * 60_000,
  });

  return (
    <footer
      data-site-footer
      className={`mt-16 pb-20 text-ink-300 md:pb-0 ${QUOTES_ONLY ? "border-t-2 border-accent-400 bg-brand-950" : "bg-ink-900"}`}
    >
      <div className={`page grid grid-cols-2 gap-8 py-12 text-sm sm:grid-cols-4 ${QUOTES_ONLY ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}>
        <div className="col-span-2 sm:col-span-4 lg:col-span-2 max-w-sm">
          <Logo tone="light" />
          <p className="mt-4 leading-relaxed text-ink-300">
            {QUOTES_ONLY
              ? "A sourcing platform for licensed pharmacies, distributors, importers and healthcare businesses: search medicines marketed in India by brand or composition and request a quotation from a licensed supplier."
              : CATALOGUE_ONLY
              ? "Search medicines by brand or salt, see pack and composition details, and compare brands that share an active ingredient."
              : t("footer.about")}
          </p>
          {RX_ORDERING && (
            <p className="mt-4 text-xs leading-relaxed text-ink-300">
              Drug licence: {PHARMACY_LICENCE}
              <br />
              Registered pharmacist: {PHARMACIST}
            </p>
          )}
          <p className="mt-4 rounded-xl border border-white/10 px-3 py-2 text-xs leading-relaxed text-ink-300">
            {CATALOGUE_ONLY ? CATALOGUE_NOTICE_LONG : t("footer.demo")}
          </p>
        </div>
        {/* A catalogue to search and enquire from, not a shop: "Browse" (MediKart keeps "Shop"). */}
        <FooterCol title={CATALOGUE_ONLY ? "Browse" : t("footer.shop")}>
          {(categories?.data ?? []).slice(0, 6).map((c) => (
            <FooterLink key={c.id} to={categoryPath(c.slug)}>
              {c.name}
            </FooterLink>
          ))}
          <FooterLink to="/products">{t("footer.allProducts")}</FooterLink>
          <FooterLink to="/manufacturers">Manufacturers</FooterLink>
          {QUOTES_ONLY && <FooterLink to="/ingredients">Active ingredients</FooterLink>}
        </FooterCol>
        {QUOTES_ONLY && (
          <FooterCol title="Enquire from">
            <FooterLink to="/business-enquiry">Business enquiry form</FooterLink>
            <FooterLink to="/pharmaceutical-suppliers-india">Suppliers in India</FooterLink>
            <FooterLink to="/source-generic-medicines-india">Generic medicines</FooterLink>
            <FooterLink to="/wholesale-medicine-procurement">Wholesale procurement</FooterLink>
            {ENQUIRY_MARKETS.map((m) => (
              <FooterLink key={m.code} to={m.path}>
                {m.name}
              </FooterLink>
            ))}
            <FooterLink to="/business-enquiry">Other markets</FooterLink>
            <FooterLink to="/quote?country=IN">India</FooterLink>
          </FooterCol>
        )}
        {CATALOGUE_ONLY ? (
          <FooterCol title="Contact">
            <FooterLink to="/enquiry">Make an enquiry</FooterLink>
            {QUOTES_ONLY && CONTACT_EMAIL && (
              <li>
                <a href={`mailto:${CONTACT_EMAIL}`} onClick={() => trackContactLink("email")} className="tap-inline break-all text-ink-300 transition-colors hover:text-white">
                  {CONTACT_EMAIL}
                </a>
              </li>
            )}
            {LIMITED_ORDERING && <FooterLink to="/products?order=1">Order online</FooterLink>}
            {LIMITED_ORDERING && <FooterLink to="/track">{t("nav.trackOrder")}</FooterLink>}
            {QUOTES_ONLY && <FooterLink to="/enquiry-status">Your enquiries</FooterLink>}
            <FooterLink to="/wishlist">{QUOTES_ONLY ? "Saved" : t("nav.wishlist")}</FooterLink>
          </FooterCol>
        ) : (
        <FooterCol title={t("footer.yourOrders")}>
          <FooterLink to="/account">{t("footer.accountOrders")}</FooterLink>
          <FooterLink to="/track">{t("nav.trackOrder")}</FooterLink>
          <FooterLink to="/upload-prescription">{t("footer.uploadPrescription")}</FooterLink>
          <FooterLink to="/wishlist">{t("nav.wishlist")}</FooterLink>
          <FooterLink to="/cart">{t("nav.cart")}</FooterLink>
        </FooterCol>
        )}
        <FooterCol title={t("footer.help")}>
          {!CATALOGUE_ONLY && (
            <>
              <FooterLink to="/help/delivery">{t("footer.delivery")}</FooterLink>
              <FooterLink to="/help/returns">{t("footer.returns")}</FooterLink>
              <FooterLink to="/help/prescriptions">{t("footer.prescriptions")}</FooterLink>
              <FooterLink to="/help/payments">{t("footer.payments")}</FooterLink>
            </>
          )}
          {LIMITED_ORDERING && (
            <>
              <FooterLink to="/help/delivery">{t("footer.delivery")}</FooterLink>
              <FooterLink to="/help/returns">{t("footer.returns")}</FooterLink>
              <FooterLink to="/help/payments">{t("footer.payments")}</FooterLink>
              {RX_ORDERING && <FooterLink to="/help/prescriptions">{t("footer.prescriptions")}</FooterLink>}
              <FooterLink to="/help/generics">Health guides</FooterLink>
            </>
          )}
          <FooterLink to="/about">About {BRAND_NAME}</FooterLink>
          {QUOTES_ONLY && (
            <>
              <FooterLink to="/guides">Buyer guides</FooterLink>
              <FooterLink to="/trust">Trust &amp; safety</FooterLink>
              <FooterLink to="/enquiry-status">Check enquiry status</FooterLink>
              <FooterLink to="/trust#report">Report a concern</FooterLink>
            </>
          )}
          <FooterLink to="/privacy">{t("footer.privacy")}</FooterLink>
          {!CATALOGUE_ONLY && <FooterLink to="/businesses">{t("footer.storefronts")}</FooterLink>}
          <FooterLink to="/admin">{t("footer.staffLogin")}</FooterLink>
        </FooterCol>
      </div>
      <div className="border-t border-white/10">
        <div className="page flex flex-col gap-2 py-5 text-xs text-ink-300 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <p>
              {CATALOGUE_ONLY
                ? `© ${new Date().getFullYear()} ${BRAND_NAME}`
                : t("footer.copyright", { year: new Date().getFullYear() })}
            </p>
            {/* The quotes site has no prices or delivery markets to choose. */}
            {!QUOTES_ONLY && <CountrySelector tone="light" />}
          </div>
          <p>{t("footer.medicalDisclaimer")}</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-3 font-sans text-sm font-semibold text-white">{title}</h2>
      <ul className="space-y-2.5">{children}</ul>
    </div>
  );
}

function FooterLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <li>
      <Link to={to} className="tap-inline text-ink-300 transition-colors hover:text-white">
        {children}
      </Link>
    </li>
  );
}
