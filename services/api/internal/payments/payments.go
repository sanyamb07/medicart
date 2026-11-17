// Package payments implements a provider-agnostic payment flow.
//
// Drivers:
//   - "mock": a sandbox simulator with genuine HMAC signature verification
//     and idempotent webhook processing, but no bank behind it. Every
//     response and audit record says so (is_test_mode). Refused in
//     production by config.Validate.
//   - "razorpay": the live adapter for India (razorpay.go). Implemented
//     against Razorpay's documented API and tested against a local server
//     that implements it; it has not yet been run against Razorpay itself,
//     which needs merchant credentials (see docs/PAYMENTS.md).
//
// Every provider's events go through applyEvent, so state changes,
// idempotency and amount checks are identical across providers.
//
// Non-negotiable rules this package enforces:
//   - The amount charged is always read from the order row in the database,
//     never from the client.
//   - An order becomes PAID only from a verified provider signal processed
//     here, never from a frontend redirect.
//   - A webhook delivery is idempotent: the provider's event id is unique
//     (payment_events.provider_event_id), so a redelivered webhook is
//     detected and ignored rather than reprocessed.
package payments

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/sanyam/medicart/services/api/internal/affiliate"
	"github.com/sanyam/medicart/services/api/internal/audit"
	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/orders"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
)

var (
	ErrInvalidSignature = errors.New("payments: invalid webhook signature")
	ErrAttemptNotFound  = errors.New("payments: attempt not found")
)

// Attempt is the client-facing view of a payment attempt.
type Attempt struct {
	ID              string `json:"id"`
	OrderID         string `json:"orderId"`
	Provider        string `json:"provider"`
	IsTestMode      bool   `json:"isTestMode"`
	AmountPaise     int64  `json:"amountPaise"`
	Currency        string `json:"currency"`
	Status          string `json:"status"`
	ProviderOrderID string `json:"providerOrderId"`
	PaymentURL      string `json:"paymentUrl"`
	// Checkout is set for Razorpay: the browser opens Razorpay Checkout
	// with it instead of navigating to PaymentURL.
	Checkout *RazorpayCheckout `json:"checkout,omitempty"`
}

type Service struct {
	pool          *db.Pool
	rec           *audit.Recorder
	driver        string // only "mock" is functional; see package doc
	webhookSecret []byte
	callbackBase  string
	affiliateSvc  *affiliate.Service
	rzp           *Razorpay
}

// NewService builds the payment service. webhookSecret signs/verifies mock
// webhook payloads — derived from SESSION_SECRET so there is no extra secret
// to manage for a sandbox that has no real money behind it. affiliateSvc may
// be nil in tests that don't exercise the affiliate program.
func NewService(pool *db.Pool, rec *audit.Recorder, driver string, webhookSecret []byte, callbackBase string, affiliateSvc *affiliate.Service) *Service {
	return &Service{pool: pool, rec: rec, driver: driver, webhookSecret: webhookSecret, callbackBase: callbackBase, affiliateSvc: affiliateSvc}
}

// CreateAttempt starts a payment for an order that is AWAITING_PAYMENT,
// moving it to PAYMENT_PENDING. The amount is read from the order row inside
// the same transaction that locks it — never supplied by the caller.
func (s *Service) CreateAttempt(ctx context.Context, orderID string) (*Attempt, error) {
	switch s.driver {
	case "mock":
	case "razorpay":
		return s.createRazorpayAttempt(ctx, orderID)
	default:
		return nil, httpx.ErrUnavailable.WithMessage(
			"The configured payment provider is not available in this deployment.")
	}

	var att Attempt
	err := s.pool.InTx(ctx, func(q db.Querier) error {
		var status string
		var totalPaise int64
		var reference, currency string
		if err := q.QueryRow(ctx,
			`SELECT status, total_paise, reference, currency FROM orders WHERE id = $1 FOR UPDATE`, orderID).
			Scan(&status, &totalPaise, &reference, &currency); err != nil {
			if db.IsNoRows(err) {
				return orders.ErrOrderNotFound
			}
			return fmt.Errorf("lock order: %w", err)
		}
		if !orders.CanTransition(status, orders.StatusPaymentPending) {
			return httpx.ErrInvalidTransition.WithMessage(
				fmt.Sprintf("Cannot start payment from status %s.", status))
		}

		providerOrderID := "mock_order_" + idgen.Token()[:16]
		paymentURL := fmt.Sprintf("%s/pay/mock/%s", s.callbackBase, providerOrderID)

		var attemptID string
		if err := q.QueryRow(ctx, `
			INSERT INTO payment_attempts
				(order_id, provider, is_test_mode, amount_paise, currency, status, provider_order_id, payment_url, expires_at)
			VALUES ($1, 'mock', TRUE, $2, $5, 'CREATED', $3, $4, now() + INTERVAL '30 minutes')
			RETURNING id::text`,
			orderID, totalPaise, providerOrderID, paymentURL, currency).Scan(&attemptID); err != nil {
			return fmt.Errorf("insert payment attempt: %w", err)
		}

		if _, err := q.Exec(ctx, `UPDATE orders SET status = $2 WHERE id = $1`,
			orderID, orders.StatusPaymentPending); err != nil {
			return fmt.Errorf("update order status: %w", err)
		}
		if err := orders.InsertHistoryPublic(ctx, q, orderID, status, orders.StatusPaymentPending,
			"payment attempt created (sandbox)", "system", nil); err != nil {
			return err
		}
		if err := s.rec.RecordTx(ctx, q, audit.Entry{
			Action: audit.ActionPaymentCreated, EntityType: "payment_attempt", EntityID: attemptID,
			Metadata: map[string]any{"order_id": orderID, "amount_paise": totalPaise, "is_test_mode": true},
		}); err != nil {
			return err
		}

		att = Attempt{
			ID: attemptID, OrderID: orderID, Provider: "mock", IsTestMode: true,
			AmountPaise: totalPaise, Currency: currency, Status: "CREATED", ProviderOrderID: providerOrderID, PaymentURL: paymentURL,
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &att, nil
}

// WebhookPayload is the mock gateway's event shape — modelled loosely on
// Razorpay's payment.captured/payment.failed events so swapping in a real
// adapter later changes the signature-verification function, not this shape.
type WebhookPayload struct {
	EventID           string `json:"eventId"`
	EventType         string `json:"eventType"` // "payment.captured" | "payment.failed"
	ProviderOrderID   string `json:"providerOrderId"`
	ProviderPaymentID string `json:"providerPaymentId"`
	Method            string `json:"method"`
	FailureReason     string `json:"failureReason,omitempty"`
}

// SignWebhook computes the HMAC-SHA256 signature of a raw request body, the
// same way a real gateway signs its webhook deliveries. Exposed so the admin
// "simulate payment" endpoint and tests can produce a validly signed request
// through the exact same path a real webhook delivery would take.
func (s *Service) SignWebhook(rawBody []byte) string {
	m := hmac.New(sha256.New, s.webhookSecret)
	m.Write(rawBody)
	return hex.EncodeToString(m.Sum(nil))
}

// event is a provider-neutral payment event.
type event struct {
	EventID           string
	EventType         string // "payment.captured" | "payment.failed"
	ProviderOrderID   string
	ProviderPaymentID string
	Method            string
	FailureReason     string
	// Amount/Currency, when the provider reports them, must match the attempt.
	Amount   *int64
	Currency string
}

func historyNote(provider, what string) string {
	if provider == "mock" {
		return what + " (sandbox webhook)"
	}
	return what + " (" + provider + ")"
}

// HandleWebhook verifies the sandbox signature and applies the event
// idempotently. Returns (alreadyProcessed=true, nil) for a duplicate delivery
// without reapplying any side effect.
func (s *Service) HandleWebhook(ctx context.Context, rawBody []byte, signature string) (alreadyProcessed bool, err error) {
	expected := s.SignWebhook(rawBody)
	// Constant-time compare: a timing side channel here would let an attacker
	// forge a valid signature byte by byte.
	if !hmac.Equal([]byte(expected), []byte(signature)) {
		return false, ErrInvalidSignature
	}
	var p WebhookPayload
	if err := json.Unmarshal(rawBody, &p); err != nil {
		return false, httpx.ErrBadRequest.WithMessage("Malformed webhook payload.").WithInternal(err)
	}
	return s.applyEvent(ctx, "mock", event{
		EventID: p.EventID, EventType: p.EventType, ProviderOrderID: p.ProviderOrderID,
		ProviderPaymentID: p.ProviderPaymentID, Method: p.Method, FailureReason: p.FailureReason,
	}, rawBody)
}

// applyEvent is the single place a payment event changes state, for every
// provider: recorded once (UNIQUE provider event id), matched to the
// attempt by provider order id, amount-checked, then applied.
func (s *Service) applyEvent(ctx context.Context, provider string, payload event, rawBody []byte) (alreadyProcessed bool, err error) {
	if payload.EventID == "" || payload.ProviderOrderID == "" {
		return false, httpx.ErrBadRequest.WithMessage("Webhook payload is missing required fields.")
	}
	// Captured outside the transaction so the affiliate commission is
	// confirmed only after the payment transaction has committed.
	var paidOrderID string
	err = s.pool.InTx(ctx, func(q db.Querier) error {
		// The UNIQUE(provider, provider_event_id) constraint is the actual
		// idempotency guarantee; ON CONFLICT DO NOTHING turns a redelivery
		// into a harmless no-op row instead of a duplicate side effect.
		tag, err := q.Exec(ctx, `
			INSERT INTO payment_events (provider, provider_event_id, event_type, signature_verified, payload)
			VALUES ($4, $1, $2, TRUE, $3)
			ON CONFLICT (provider, provider_event_id) DO NOTHING`,
			payload.EventID, payload.EventType, rawBody, provider)
		if err != nil {
			return fmt.Errorf("record payment event: %w", err)
		}
		if tag.RowsAffected() == 0 {
			alreadyProcessed = true
			return nil
		}

		var attemptID, orderID, attemptStatus string
		var orderStatus, attemptCurrency string
		var attemptAmount int64
		if err := q.QueryRow(ctx, `
			SELECT pa.id::text, pa.order_id::text, pa.status, o.status, pa.amount_paise, pa.currency
			  FROM payment_attempts pa JOIN orders o ON o.id = pa.order_id
			 WHERE pa.provider = $2 AND pa.provider_order_id = $1
			   FOR UPDATE OF pa, o`, payload.ProviderOrderID, provider).
			Scan(&attemptID, &orderID, &attemptStatus, &orderStatus, &attemptAmount, &attemptCurrency); err != nil {
			if db.IsNoRows(err) {
				return ErrAttemptNotFound
			}
			return fmt.Errorf("load attempt: %w", err)
		}

		// A terminal attempt ignores further events instead of erroring —
		// Razorpay and others redeliver after the handler already settled it.
		if attemptStatus == "SUCCEEDED" || attemptStatus == "FAILED" {
			return nil
		}

		switch payload.EventType {
		case "payment.captured":
			// A provider that reports the amount must report exactly what
			// this attempt asked for, in the same currency. Anything else is
			// never treated as payment of this order.
			if payload.Amount != nil && (*payload.Amount != attemptAmount || !strings.EqualFold(payload.Currency, attemptCurrency)) {
				_, err := q.Exec(ctx, `UPDATE payment_events SET processing_error = $3 WHERE provider = $1 AND provider_event_id = $2`,
					provider, payload.EventID, fmt.Sprintf("amount mismatch: got %d %s, attempt %d %s", *payload.Amount, payload.Currency, attemptAmount, attemptCurrency))
				if err != nil {
					return err
				}
				return s.rec.RecordTx(ctx, q, audit.Entry{
					Action: audit.ActionPaymentFailed, EntityType: "payment_attempt", EntityID: attemptID,
					Metadata: map[string]any{"order_id": orderID, "reason": "amount_mismatch", "provider_payment_id": payload.ProviderPaymentID},
				})
			}
			if _, err := q.Exec(ctx, `
				UPDATE payment_attempts
				   SET status = 'SUCCEEDED', provider_payment_id = $2, method = $3, succeeded_at = now()
				 WHERE id = $1`, attemptID, payload.ProviderPaymentID, nullIfEmpty(payload.Method)); err != nil {
				return fmt.Errorf("update attempt: %w", err)
			}
			if orders.CanTransition(orderStatus, orders.StatusPaid) {
				if _, err := q.Exec(ctx, `UPDATE orders SET status = $2 WHERE id = $1`, orderID, orders.StatusPaid); err != nil {
					return fmt.Errorf("update order: %w", err)
				}
				if err := orders.InsertHistoryPublic(ctx, q, orderID, orderStatus, orders.StatusPaid,
					historyNote(provider, "payment verified"), "payment_webhook", nil); err != nil {
					return err
				}
				paidOrderID = orderID
			}
			return s.rec.RecordTx(ctx, q, audit.Entry{
				Action: audit.ActionPaymentSucceeded, EntityType: "payment_attempt", EntityID: attemptID,
				Metadata: map[string]any{"order_id": orderID, "provider_payment_id": payload.ProviderPaymentID},
			})

		case "payment.failed":
			if _, err := q.Exec(ctx, `
				UPDATE payment_attempts SET status = 'FAILED', failure_reason = $2 WHERE id = $1`,
				attemptID, nullIfEmpty(payload.FailureReason)); err != nil {
				return fmt.Errorf("update attempt: %w", err)
			}
			if orders.CanTransition(orderStatus, orders.StatusAwaitingPayment) {
				if _, err := q.Exec(ctx, `UPDATE orders SET status = $2 WHERE id = $1`, orderID, orders.StatusAwaitingPayment); err != nil {
					return fmt.Errorf("update order: %w", err)
				}
				if err := orders.InsertHistoryPublic(ctx, q, orderID, orderStatus, orders.StatusAwaitingPayment,
					historyNote(provider, "payment failed")+": "+payload.FailureReason, "payment_webhook", nil); err != nil {
					return err
				}
			}
			return s.rec.RecordTx(ctx, q, audit.Entry{
				Action: audit.ActionPaymentFailed, EntityType: "payment_attempt", EntityID: attemptID,
				Metadata: map[string]any{"order_id": orderID, "reason": payload.FailureReason},
			})

		default:
			return httpx.ErrBadRequest.WithMessage("Unknown event type: " + payload.EventType)
		}
	})
	if err != nil {
		return false, err
	}
	if paidOrderID != "" && s.affiliateSvc != nil {
		// Best-effort: a failure here must never turn a successfully
		// processed payment webhook into an error response to the gateway
		// (which would cause a pointless redelivery). Commission bookkeeping
		// is secondary to the payment itself actually settling.
		_ = s.affiliateSvc.ConfirmForOrder(ctx, paidOrderID)
	}
	return alreadyProcessed, nil
}

// SimulateFor is used by the admin "simulate payment" action: it builds and
// signs a webhook payload exactly as a real delivery would arrive, then runs
// it through HandleWebhook — the same code path, so there is no separate
// "fake success" shortcut that bypasses signature/idempotency logic.
func (s *Service) SimulateFor(ctx context.Context, providerOrderID string, succeed bool, failureReason string) error {
	return s.CompleteMock(ctx, providerOrderID, "upi", succeed, failureReason)
}

// CompleteMock is what the customer-facing mock checkout page calls when the
// shopper picks a payment method and clicks "Pay": it builds the same event a
// real gateway would send after the customer completes payment on the
// gateway's own hosted page, signs it, and runs it through HandleWebhook —
// there is no separate "pretend it succeeded" code path.
func (s *Service) CompleteMock(ctx context.Context, providerOrderID, method string, succeed bool, failureReason string) error {
	payload := WebhookPayload{
		EventID:           "mock_evt_" + idgen.Token()[:20],
		ProviderOrderID:   providerOrderID,
		ProviderPaymentID: "mock_pay_" + idgen.Token()[:16],
		Method:            method,
	}
	if succeed {
		payload.EventType = "payment.captured"
	} else {
		payload.EventType = "payment.failed"
		payload.FailureReason = failureReason
		if payload.FailureReason == "" {
			payload.FailureReason = "Simulated failure (sandbox)"
		}
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal simulated payload: %w", err)
	}
	sig := s.SignWebhook(raw)
	_, err = s.HandleWebhook(ctx, raw, sig)
	return err
}

// GetByProviderOrderID looks up an attempt by its provider order id — the
// token embedded in the mock checkout page's URL. Knowing this unguessable
// token (128 bits of CSPRNG output) is the access boundary for the mock
// checkout page, the same way knowing a hosted gateway's session id is.
func (s *Service) GetByProviderOrderID(ctx context.Context, providerOrderID string) (*Attempt, string, error) {
	var a Attempt
	var reference string
	err := s.pool.QueryRow(ctx, `
		SELECT pa.id::text, pa.order_id::text, pa.provider, pa.is_test_mode, pa.amount_paise, pa.status,
		       COALESCE(pa.provider_order_id, ''), COALESCE(pa.payment_url, ''), o.reference
		  FROM payment_attempts pa JOIN orders o ON o.id = pa.order_id
		 WHERE pa.provider = 'mock' AND pa.provider_order_id = $1`, providerOrderID).
		Scan(&a.ID, &a.OrderID, &a.Provider, &a.IsTestMode, &a.AmountPaise, &a.Status,
			&a.ProviderOrderID, &a.PaymentURL, &reference)
	if db.IsNoRows(err) {
		return nil, "", ErrAttemptNotFound
	}
	if err != nil {
		return nil, "", fmt.Errorf("load attempt: %w", err)
	}
	return &a, reference, nil
}

// GetByOrderID returns the latest payment attempt for an order, if any.
func (s *Service) GetByOrderID(ctx context.Context, orderID string) (*Attempt, error) {
	var a Attempt
	err := s.pool.QueryRow(ctx, `
		SELECT id::text, order_id::text, provider, is_test_mode, amount_paise, status,
		       COALESCE(provider_order_id, ''), COALESCE(payment_url, '')
		  FROM payment_attempts WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1`, orderID).
		Scan(&a.ID, &a.OrderID, &a.Provider, &a.IsTestMode, &a.AmountPaise, &a.Status,
			&a.ProviderOrderID, &a.PaymentURL)
	if db.IsNoRows(err) {
		return nil, ErrAttemptNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("load attempt: %w", err)
	}
	return &a, nil
}

func nullIfEmpty(s string) any {
	if s == "" {
		return nil
	}
	return s
}
