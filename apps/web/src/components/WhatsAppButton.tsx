import { useMutation } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import type { Product } from "../types";
import { api, ApiError, type Envelope } from "../lib/api";
import { track } from "../lib/analytics";
import { titleCase } from "../lib/categories";
import { canWhatsApp } from "../lib/whatsapp";
import { useToast } from "./Toast";

// One tap → WhatsApp with "Hello, I am interested in <product>…" written
// out. The API stores the tap as an enquiry with a reference and builds the
// link, so it can point at the right supplier. Not offered for prescription
// medicines (the quote form asks for a drug licence) or controlled ones.

export default function WhatsAppButton({
  product,
  className = "btn-sm w-full",
  iconOnly = false,
  label = "Enquire on WhatsApp",
}: {
  product: Product;
  className?: string;
  iconOnly?: boolean;
  label?: string;
}) {
  const toast = useToast();
  const name = titleCase(product.name);
  const open = useMutation({
    mutationFn: () =>
      api.post<Envelope<{ reference: string; whatsappLink: string }>>("/api/v1/enquiries/whatsapp", { slug: product.slug }),
    onSuccess: (res) => {
      track("whatsapp_enquiry", { productId: product.id });
      if (res.data.whatsappLink) window.location.assign(res.data.whatsappLink);
    },
    onError: (err) =>
      toast({ tone: "error", title: err instanceof ApiError ? err.message : "Could not open WhatsApp. Please try Add to quote." }),
  });
  if (!canWhatsApp(product)) return null;
  return (
    <button
      type="button"
      onClick={() => open.mutate()}
      disabled={open.isPending}
      className={`btn bg-[#1fa855] text-white hover:bg-[#178a45] disabled:opacity-70 ${className}`}
      aria-label={`Enquire about ${name} on WhatsApp`}
      title={iconOnly ? "Enquire on WhatsApp" : undefined}
    >
      <MessageCircle size={iconOnly ? 17 : 15} aria-hidden />
      {!iconOnly && (open.isPending ? "Opening…" : label)}
    </button>
  );
}
