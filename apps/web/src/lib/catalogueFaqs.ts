// The catalogue FAQ, one list for both home pages (classic and the counter
// home), so the published answers stay word for word the same. Moved here
// unchanged from pages/Home.tsx.
import { IMPORT_NOTE, INTERNATIONAL_RULE, LIMITED_ORDERING, QUOTES_ONLY, RX_ORDERING } from "./features";

export function catalogueFaqs(): [string, string][] {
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
  return faqs.filter((f): f is string[] => !!f) as [string, string][];
}
