# Payments

## Drivers

| Driver | Where | Status |
|---|---|---|
| `mock` | Development only | Sandbox simulator; refused in production by `config.Validate` |
| `razorpay` | India (INR) | Implemented and tested against a local server that implements Razorpay's documented API. **Not yet run against Razorpay itself**: that needs a merchant account |
| Stripe / Adyen | Other markets | **Not implemented.** No non-India market is live, and healthcare merchant eligibility must be confirmed with each provider per country first |

## How a Razorpay payment works

1. **Start.** The customer presses *Pay*, which calls `POST /api/v1/orders/:reference/pay`. The server reads the amount and currency from the order row (never from the client) and creates a Razorpay order (`POST /v1/orders`). It then records a `payment_attempts` row and returns the Checkout parameters (public key id, Razorpay order id, amount, currency).
2. **Pay.** The browser opens Razorpay Checkout. On success it posts the signed result to `POST /api/v1/payments/razorpay/verify`.
3. **Verify.** The server checks `HMAC_SHA256(order_id|payment_id, key_secret)`. It then **re-fetches the payment from Razorpay** and marks the order PAID only if the payment is `captured`, belongs to that Razorpay order, and matches the exact amount and currency.
4. **Webhook.** `POST /api/v1/payments/webhook/razorpay` checks `X-Razorpay-Signature` over the raw body and de-duplicates on `X-Razorpay-Event-Id`. It applies `payment.captured`, `order.paid`, `payment.failed`, `refund.processed` and `refund.failed`. Other events are acknowledged and ignored.
5. **Refunds.** Admins and order managers use `POST /api/v1/admin/orders/:id/refunds {amountMinor, reason}`. Partial refunds are allowed. Refunds are capped at the amount paid, with the attempt row locked so concurrent refunds can't exceed it. A full refund moves the order to `REFUND_PENDING`, then to `REFUNDED` once Razorpay confirms.

A payment whose amount or currency doesn't match is never applied. The mismatch is stored in `payment_events.processing_error` and audit-logged.

## Before going live with Razorpay

1. Get a Razorpay merchant account. Razorpay must approve the business category: online pharmacy is a regulated category and needs the pharmacy licence documents.
2. Test mode:
   - Set `PAYMENT_DRIVER=razorpay`, `RAZORPAY_KEY_ID=rzp_test_…`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`.
   - In the Razorpay dashboard, add a webhook to `https://api.onetruedose.com/api/v1/payments/webhook/razorpay` with the events listed above.
3. Run an end-to-end test-mode payment, a failed payment and a partial refund, using Razorpay's test cards and UPI ids. Confirm that each one updates the order.
4. Only then switch to `rzp_live_…` keys.

The Content Security Policy (if one is added) must allow `https://checkout.razorpay.com` (script) and `https://api.razorpay.com` (frame).
