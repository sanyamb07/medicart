// Shared types mirroring the Go API's JSON shapes. Kept hand-written and
// colocated in the frontend app rather than in packages/shared-types for
// this iteration — see docs/IMPLEMENTATION_PLAN.md.

export interface ProductPhoto {
  url: string;
  type: "FRONT" | "BACK" | "SIDE" | "CONTENTS" | "OTHER";
  width: number | null;
  height: number | null;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  /** ?slugs= lookups only: the slug asked for, when the product was renamed since. */
  renamedFrom?: string;
  name: string;
  brandName: string | null;
  brandSlug: string | null;
  manufacturer: string | null;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  packSize: string | null;
  description: string | null;
  keyUses: string | null;
  storageInfo: string | null;
  manufacturerInfo: string | null;
  mrpPaise: number;
  pricePaise: number;
  discountPercent: number;
  requiresPrescription: boolean;
  maxQtyPerOrder: number;
  /** False when this storefront does not sell the product online. */
  orderable?: boolean;
  /** Can go on a quote list (every product). */
  quotable?: boolean;
  /** Controlled medicine: quoted only to licensed buyers in India. */
  controlled?: boolean;
  isDemoData: boolean;
  isFeatured: boolean;
  inStock: boolean;
  availableQty: number;
  /** Approved pictures of the real pack, main one first (product page only). */
  photos?: ProductPhoto[];
  imageUrl: string | null;
  isActive: boolean;
  ingredients?: { name: string; strength: string | null }[];
  categories?: { id: string; name: string; slug: string }[];
  /** How the page appears in search (detail responses only). */
  seo?: { indexable: boolean; canonicalSlug: string; title: string | null; description: string | null };
  /** Marketing company; slug is empty when it has no page of its own. */
  maker?: { name: string; slug: string };
}

/** Products of one dosage form matching a listing (GET /product-facets). */
export interface FormCount {
  code: string;
  name: string;
  count: number;
}

export interface MakerSummary {
  name: string;
  slug: string;
  products: number;
}

/** Category or manufacturer page: figures counted from its listings. */
export interface GroupSummary {
  name: string;
  slug: string;
  description: string | null;
  products: number;
  prescription: number;
  forms: { name: string; count: number }[];
  generics: { name: string; count: number }[];
}

export interface Batch {
  id: string;
  productId: string;
  batchNumber: string;
  expiryDate: string;
  qtyReceived: number;
  qtyOnHand: number;
  qtyReserved: number;
  qtyAvailable: number;
  isBlocked: boolean;
  blockedReason: string | null;
  isExpired: boolean;
  receivedAt: string;
}

export interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  icon: string | null;
  sortOrder: number;
  productCount: number;
}

export interface CartLine {
  productId: string;
  productSlug: string;
  productName: string;
  productSku: string;
  brandName: string | null;
  imageUrl: string | null;
  packSize: string | null;
  dosageForm?: string | null;
  /** Bought in multiples of this many units (10 for tablets/capsules). */
  packStep?: number;
  qty: number;
  unitMrpPaise: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  requiresPrescription: boolean;
  availableQty: number;
  maxQtyPerOrder: number;
  exceeded: boolean;
  isActive: boolean;
}

export interface CartSummary {
  cartId: string;
  lines: CartLine[];
  subtotalPaise: number;
  itemCount: number;
  requiresPrescription: boolean;
  hasIssues: boolean;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  brandName: string | null;
  strength: string | null;
  dosageForm: string | null;
  packSize: string | null;
  qty: number;
  unitMrpPaise: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  requiresPrescription: boolean;
}

export interface StatusEvent {
  fromStatus: string | null;
  toStatus: string;
  reason: string | null;
  actorType: string;
  createdAt: string;
}

export interface PaymentSummary {
  status: string;
  amountPaise: number;
  isTestMode: boolean;
  paymentUrl: string | null;
  method: string | null;
}

export interface Order {
  id: string;
  reference: string;
  status: string;
  recipientName: string;
  contactMobile: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pinCode: string;
  deliveryNotes: string | null;
  subtotalPaise: number;
  discountPaise: number;
  deliveryFeePaise: number;
  taxPaise: number;
  totalPaise: number;
  requiresPrescription: boolean;
  whatsappHandoffAt: string | null;
  whatsappConfirmedAt: string | null;
  cancelledReason?: string | null;
  placedAt: string;
  items: OrderItem[];
  history?: StatusEvent[];
  payment?: PaymentSummary | null;
  /** The prescription attached to this order, once uploaded. */
  prescription?: { id: string; status: "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "EXPIRED"; note: string | null } | null;
}

export interface OrderListItem {
  id: string;
  reference: string;
  status: string;
  recipientName: string;
  contactMobile: string;
  totalPaise: number;
  /** Dollar total shown to the customer (customer order list only). */
  totalUsdCents?: number;
  itemCount: number;
  placedAt: string;
}

export interface ServiceabilityArea {
  pinCode: string;
  city: string;
  state: string;
  isServiceable: boolean;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  codAvailable: boolean;
  deliveryFeePaise: number;
  /** Item subtotal from which delivery is free (same rule the order uses). */
  freeAbovePaise?: number;
}

export interface Prescription {
  id: string;
  customerId: string;
  originalName: string | null;
  contentType: string;
  sizeBytes: number;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "EXPIRED";
  doctorName: string | null;
  doctorRegNo: string | null;
  issuedOn: string | null;
  validUntil: string | null;
  uploadedAt: string;
  /** What it was uploaded for (pharmacist queue only). */
  order?: { reference: string; recipientName: string; items: string[] };
}

export const PRESCRIPTION_STATUS_LABELS: Record<Prescription["status"], string> = {
  PENDING_REVIEW: "Awaiting pharmacist review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  EXPIRED: "Expired",
};

export const STATUS_LABELS: Record<string, string> = {
  CREATED: "Created",
  AWAITING_CUSTOMER_CONFIRMATION: "Awaiting your WhatsApp confirmation",
  AWAITING_PRESCRIPTION_REVIEW: "Prescription under review",
  AWAITING_PAYMENT: "Confirmed — awaiting payment",
  PAYMENT_PENDING: "Payment in progress",
  PAID: "Payment received",
  PROCESSING: "Being prepared",
  READY_FOR_DISPATCH: "Ready for dispatch",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUND_PENDING: "Refund in progress",
  REFUNDED: "Refunded",
};

// ---------------------------------------------------------------- multi-tenant

export interface Business {
  id: string;
  slug: string;
  name: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED";
  logoUrl: string | null;
  tagline: string | null;
  supportWhatsapp: string | null;
  licenseStatus: "UNVERIFIED" | "SUBMITTED" | "VERIFIED";
  createdAt: string;
}

export interface BusinessCatalogRow {
  productId: string;
  sku: string;
  name: string;
  brandName: string | null;
  mrpPaise: number;
  masterPricePaise: number;
  isListed: boolean;
  pricePaise: number | null;
  isVisible: boolean;
  isFeatured: boolean;
  minOrderQty: number;
  requiresPrescription: boolean;
}

export type LeadStatus = "NEW" | "CONTACTED" | "INTERESTED" | "AWAITING_RESPONSE" | "CONVERTED" | "LOST";

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  INTERESTED: "Interested",
  AWAITING_RESPONSE: "Awaiting response",
  CONVERTED: "Converted",
  LOST: "Lost",
};

export interface CrmCustomer {
  id: string;
  customerId: string;
  mobile: string | null;
  fullName: string | null;
  leadStatus: LeadStatus;
  notes: string | null;
  orderCount: number;
  lifetimeValuePaise: number;
  firstSeenAt: string;
  lastOrderAt: string | null;
}

export interface Enquiry {
  id: string;
  customerId: string | null;
  mobile: string | null;
  fullName: string | null;
  channel: string;
  productsDiscussed: string[];
  searchQueries: string[];
  intent: string | null;
  status: EnquiryStatus;
  contactName: string | null;
  contactMobile: string | null;
  contactEmail: string | null;
  message: string | null;
  countryCode: string | null;
  followUpAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  quoteReference: string | null;
  /** Asked for by name, not in the catalogue ("Crocin x 1"). */
  requestedItems: string[];
  inputSource: "search" | "ai_text" | "ai_voice" | "ai_photo" | null;
  quoteAmount: number | null;
  quoteCurrency: string | null;
  lostReason: string | null;
  reviewedAt: string | null;
  quotedAt: string | null;
  wonAt: string | null;
  closedAt: string | null;
  originalInput: string | null;
  attachmentCount: number;
  /** How each medicine was chosen (null for enquiries before this was recorded). */
  itemDetails: EnquiryItemDetail[] | null;
}

/** An enquiry's step from request to sale (API: enquiries.Statuses). */
export type EnquiryStatus = "NEW" | "UNDER_REVIEW" | "QUOTE_PREPARED" | "QUOTE_SENT" | "WON" | "LOST" | "NO_RESPONSE" | "CANCELLED";

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  NEW: "New",
  UNDER_REVIEW: "Under review",
  QUOTE_PREPARED: "Quote prepared",
  QUOTE_SENT: "Quote sent",
  WON: "Won (sale)",
  LOST: "Lost",
  NO_RESPONSE: "No response",
  CANCELLED: "Cancelled",
};

export type AffiliateStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED";

export interface Affiliate {
  id: string;
  code: string;
  fullName: string;
  email: string;
  phone: string | null;
  payoutDetails?: string | null;
  status: AffiliateStatus;
  rejectedReason?: string | null;
  createdAt: string;
  approvedAt: string | null;
}

export type ReferralStatus = "PENDING" | "CONFIRMED" | "VOID" | "PAID";

export interface Referral {
  id: string;
  orderId: string;
  orderReference: string;
  codeUsed: string;
  eligibleSubtotalPaise: number;
  commissionRateBps: number;
  commissionPaise: number;
  status: ReferralStatus;
  createdAt: string;
  confirmedAt: string | null;
  paidAt: string | null;
}

export interface AdminReferral extends Referral {
  affiliateId: string;
  affiliateCode: string;
  affiliateName: string;
}

export interface AffiliateSettings {
  commissionRateBps: number;
  updatedAt: string;
}

export type EnrichmentStatus =
  | "pending" | "processing" | "partially_completed" | "completed" | "needs_manual_review" | "failed";

export interface GuideInteraction {
  with: string;
  severity: "severe" | "moderate" | "minor";
  text: string;
}

// General information composed by the API from our own ingredient guides.
// It holds no dosage and has not been reviewed by a pharmacist.
export interface MedicineGuide {
  intro: string[];
  uses: { title: string; text: string }[];
  sideEffects: string[];
  howToUse: string;
  howItWorks: { ingredient: string; text: string }[];
  safety: {
    topic: "alcohol" | "pregnancy" | "breastfeeding" | "driving" | "kidney" | "liver";
    level: "safe" | "caution" | "consult" | "unsafe";
    text: string;
  }[];
  warnings: string[];
  tips: string[];
  interactions: GuideInteraction[];
  lifestyle: GuideInteraction[];
  notCovered: string[];
}

export interface MedicineInfo {
  guide?: MedicineGuide | null;
  productId: string;
  name: string;
  genericName: string | null;
  status: EnrichmentStatus;
  therapeuticCategory: string | null;
  shortDescription: string | null;
  description: string | null;
  uses: string | null;
  mechanismOfAction: string | null;
  precautions: string | null;
  sideEffects: string | null;
  warnings: string | null;
  contraindications: string | null;
  storageInfo: string | null;
  manufacturer: string | null;
  seoTitle: string | null;
  metaDescription: string | null;
  infoSource: string | null;
  infoSourceUrl: string | null;
  imageUrl: string | null;
  imageStatus: "placeholder" | "needs_review" | "verified";
  imageSource: string | null;
  missingFields: string[];
  unmatchedIngredients: string[];
  lastVerifiedAt: string | null;
  lastError?: string | null;
  // Provenance of the image under review (admin) or the shown image (public).
  imageVerification: "PENDING" | "VERIFIED" | "REJECTED" | null;
  imageSourceUrl: string | null;
  imageSourcePageUrl: string | null;
  imagePackText?: string | null;
  verificationStatus: VerificationStatus;
  reviewReasons: string[];
  regulatoryGroup?: string | null;
  manufacturerSourceUrl: string | null;
  officialProductUrl: string | null;
  strength: string | null;
  dosageForm: string | null;
  marketer: string | null;
  manufacturerName: string | null;
  manufacturerEvidence?: string | null;
  imageResearchStatus: ImageResearchStatus;
  imageResearchNote?: string | null;
  catalogueCleanup?: string | null;
  imageId?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  imageFormat?: string | null;
  imageQaStatus?: "QA_PASSED" | "QA_FAILED" | "MANUAL_VERIFICATION_REQUIRED" | null;
  imageQaNotes?: string | null;
  imageSourceType?: string | null;
  imageOriginalUrl?: string | null;
  imageReviewAction?: string | null;
}

export type ImageResearchStatus =
  | "NOT_FOUND"
  | "RESEARCH_PENDING"
  | "IMAGE_FOUND"
  | "QA_PENDING"
  | "QA_PASSED"
  | "PHARMACIST_REVIEW_PENDING"
  | "APPROVED"
  | "REJECTED"
  | "MANUAL_VERIFICATION_REQUIRED";

export interface ImageCandidate {
  id: string;
  url: string;
  originalUrl: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  sourcePageUrl: string | null;
  sourceType: string | null;
  width: number | null;
  height: number | null;
  format: string | null;
  qaStatus: string | null;
  qaNotes: string | null;
  packText: string | null;
  imageType: ProductPhoto["type"];
  licenseStatus: "UNCONFIRMED" | "PERMISSION_GRANTED" | "LICENSED" | "OWN_PHOTO";
  verificationStatus: "PENDING" | "VERIFIED" | "REJECTED";
  reviewAction: string | null;
  notes: string | null;
  createdAt: string;
}

export type VerificationStatus = "VERIFIED" | "PARTIALLY_VERIFIED" | "NEEDS_REVIEW";

export interface EnquiryItemDetail {
  kind: "catalogue" | "as_written";
  product?: string;
  slug?: string;
  text?: string;
  qty: number;
  asWritten?: string;
  method: "exact" | "selected" | "product_page" | "as_written";
  history?: string[];
}
