// Razorpay Checkout (https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/).
// The browser only opens the provider's own payment window and forwards
// what it returns to our server; the server verifies the signature and
// re-fetches the payment from Razorpay before an order is ever marked paid.

export interface RazorpayCheckoutParams {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  name: string;
}

export interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
  on(event: "payment.failed", cb: (resp: { error?: { description?: string } }) => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Could not load the payment window. Check your connection and try again."));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Opens Razorpay Checkout. Resolves with the signed result, or null if the customer closed it. */
export async function openRazorpayCheckout(
  p: RazorpayCheckoutParams,
  prefill: { contact?: string; name?: string },
  description: string,
): Promise<RazorpaySuccess | null> {
  await loadScript();
  const Rzp = window.Razorpay;
  if (!Rzp) throw new Error("The payment window is unavailable.");
  return new Promise((resolve, reject) => {
    const rzp = new Rzp({
      key: p.keyId,
      order_id: p.orderId,
      amount: p.amount,
      currency: p.currency,
      name: p.name,
      description,
      prefill,
      handler: (resp: RazorpaySuccess) => resolve(resp),
      modal: { ondismiss: () => resolve(null) },
    });
    rzp.on("payment.failed", (resp) => reject(new Error(resp.error?.description ?? "Payment failed.")));
    rzp.open();
  });
}
