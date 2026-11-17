package payments

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/sanyam/medicart/services/api/internal/audit"
	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/orders"
)

// RazorpayCheckout is what the browser needs to open Razorpay Checkout.
// The key id is public by design; the secret never leaves the server.
type RazorpayCheckout struct {
	KeyID    string `json:"keyId"`
	OrderID  string `json:"orderId"`
	Amount   int64  `json:"amount"`
	Currency string `json:"currency"`
	Name     string `json:"name"`
}

// SetRazorpay configures the live adapter (PAYMENT_DRIVER=razorpay).
func (s *Service) SetRazorpay(r *Razorpay) { s.rzp = r }

func (s *Service) createRazorpayAttempt(ctx context.Context, orderID string) (*Attempt, error) {
	if s.rzp == nil {
		return nil, httpx.ErrUnavailable.WithMessage("Online payment is temporarily unavailable.")
	}
	// Read first, create the Razorpay order outside any lock, then re-check
	// under lock that nothing changed before recording the attempt.
	var status, reference, currency string
	var total int64
	if err := s.pool.QueryRow(ctx, `SELECT status, total_paise, reference, currency FROM orders WHERE id = $1`, orderID).
		Scan(&status, &total, &reference, &currency); err != nil {
		if db.IsNoRows(err) {
			return nil, orders.ErrOrderNotFound
		}
		return nil, err
	}
	if !orders.CanTransition(status, orders.StatusPaymentPending) {
		return nil, httpx.ErrInvalidTransition.WithMessage(fmt.Sprintf("Cannot start payment from status %s.", status))
	}
	ro, err := s.rzp.CreateOrder(ctx, total, currency, reference, map[string]string{"order_id": orderID})
	if err != nil {
		return nil, httpx.ErrUnavailable.WithMessage("We couldn't reach the payment provider. Please try again.").WithInternal(err)
	}

	var att Attempt
	err = s.pool.InTx(ctx, func(q db.Querier) error {
		var status2, currency2 string
		var total2 int64
		if err := q.QueryRow(ctx, `SELECT status, total_paise, currency FROM orders WHERE id = $1 FOR UPDATE`, orderID).
			Scan(&status2, &total2, &currency2); err != nil {
			return err
		}
		if status2 != status || total2 != total || currency2 != currency {
			return httpx.ErrConflict.WithMessage("This order changed while starting payment. Please try again.")
		}
		var attemptID string
		if err := q.QueryRow(ctx, `
			INSERT INTO payment_attempts (order_id, provider, is_test_mode, amount_paise, currency, status, provider_order_id, expires_at)
			VALUES ($1, 'razorpay', $2, $3, $4, 'CREATED', $5, now() + INTERVAL '30 minutes')
			RETURNING id::text`, orderID, s.rzp.TestMode(), total, currency, ro.ID).Scan(&attemptID); err != nil {
			return fmt.Errorf("insert payment attempt: %w", err)
		}
		if _, err := q.Exec(ctx, `UPDATE orders SET status = $2 WHERE id = $1`, orderID, orders.StatusPaymentPending); err != nil {
			return err
		}
		if err := orders.InsertHistoryPublic(ctx, q, orderID, status, orders.StatusPaymentPending, "payment started (razorpay)", "system", nil); err != nil {
			return err
		}
		att = Attempt{
			ID: attemptID, OrderID: orderID, Provider: "razorpay", IsTestMode: s.rzp.TestMode(),
			AmountPaise: total, Currency: currency, Status: "CREATED", ProviderOrderID: ro.ID,
			Checkout: &RazorpayCheckout{KeyID: s.rzp.KeyID, OrderID: ro.ID, Amount: total, Currency: currency, Name: "OneTrueDose"},
		}
		return s.rec.RecordTx(ctx, q, audit.Entry{
			Action: audit.ActionPaymentCreated, EntityType: "payment_attempt", EntityID: attemptID,
			Metadata: map[string]any{"order_id": orderID, "amount_minor": total, "currency": currency, "provider": "razorpay", "is_test_mode": s.rzp.TestMode()},
		})
	})
	if err != nil {
		return nil, err
	}
	return &att, nil
}

// VerifyRazorpayCheckout handles the browser's post-payment callback. The
// Checkout signature proves the ids came from Razorpay; the payment is then
// fetched from Razorpay's API and must be captured, for this order, for the
// exact amount and currency, before the order is marked paid.
func (s *Service) VerifyRazorpayCheckout(ctx context.Context, rzpOrderID, rzpPaymentID, signature string) (paid bool, err error) {
	if s.rzp == nil {
		return false, httpx.ErrUnavailable
	}
	if !s.rzp.VerifyCheckoutSignature(rzpOrderID, rzpPaymentID, signature) {
		return false, ErrInvalidSignature
	}
	p, err := s.rzp.FetchPayment(ctx, rzpPaymentID)
	if err != nil {
		return false, httpx.ErrUnavailable.WithMessage("We couldn't confirm the payment yet. It will update automatically.").WithInternal(err)
	}
	if p.OrderID != rzpOrderID {
		return false, ErrInvalidSignature
	}
	switch p.Status {
	case "captured":
		amt := p.Amount
		_, err := s.applyEvent(ctx, "razorpay", event{
			EventID: "checkout:" + p.ID, EventType: "payment.captured", ProviderOrderID: p.OrderID,
			ProviderPaymentID: p.ID, Method: p.Method, Amount: &amt, Currency: p.Currency,
		}, mustJSON(p))
		if err != nil {
			return false, err
		}
		return s.isPaid(ctx, rzpOrderID)
	case "failed":
		_, err := s.applyEvent(ctx, "razorpay", event{
			EventID: "checkout:" + p.ID, EventType: "payment.failed", ProviderOrderID: p.OrderID,
			ProviderPaymentID: p.ID, FailureReason: p.ErrorDescription,
		}, mustJSON(p))
		return false, err
	default:
		// "authorized" (not yet captured) or "created": the webhook settles it.
		return false, nil
	}
}

func (s *Service) isPaid(ctx context.Context, rzpOrderID string) (bool, error) {
	var st string
	err := s.pool.QueryRow(ctx, `SELECT status FROM payment_attempts WHERE provider = 'razorpay' AND provider_order_id = $1`, rzpOrderID).Scan(&st)
	return st == "SUCCEEDED", err
}

// HandleRazorpayWebhook verifies X-Razorpay-Signature and applies payment and
// refund events idempotently (keyed by X-Razorpay-Event-Id).
func (s *Service) HandleRazorpayWebhook(ctx context.Context, raw []byte, signature, eventID string) (bool, error) {
	if s.rzp == nil {
		return false, httpx.ErrUnavailable
	}
	if !s.rzp.VerifyWebhook(raw, signature) {
		return false, ErrInvalidSignature
	}
	var w rzpWebhook
	if err := json.Unmarshal(raw, &w); err != nil {
		return false, httpx.ErrBadRequest.WithMessage("Malformed webhook payload.").WithInternal(err)
	}
	if eventID == "" {
		sum := sha256.Sum256(raw)
		eventID = "body:" + hex.EncodeToString(sum[:])
	}
	pay := w.Payload.Payment.Entity
	switch w.Event {
	case "payment.captured", "order.paid":
		amt := pay.Amount
		return s.applyEvent(ctx, "razorpay", event{
			EventID: eventID, EventType: "payment.captured", ProviderOrderID: pay.OrderID,
			ProviderPaymentID: pay.ID, Method: pay.Method, Amount: &amt, Currency: pay.Currency,
		}, raw)
	case "payment.failed":
		return s.applyEvent(ctx, "razorpay", event{
			EventID: eventID, EventType: "payment.failed", ProviderOrderID: pay.OrderID,
			ProviderPaymentID: pay.ID, FailureReason: pay.ErrorDescription,
		}, raw)
	case "refund.processed", "refund.failed":
		return s.applyRefundEvent(ctx, eventID, w.Event, w.Payload.Refund.Entity, raw)
	default:
		// Acknowledge events we don't act on so Razorpay stops retrying.
		return true, nil
	}
}

// ---------------------------------------------------------------- refunds

type Refund struct {
	ID               string  `json:"id"`
	OrderID          string  `json:"orderId"`
	AmountMinor      int64   `json:"amountMinor"`
	Currency         string  `json:"currency"`
	Reason           string  `json:"reason"`
	Status           string  `json:"status"`
	ProviderRefundID *string `json:"providerRefundId"`
}

// RefundOrder refunds part or all of an order's successful payment. The
// attempt row is locked for the whole operation, so concurrent requests
// cannot together refund more than was paid.
func (s *Service) RefundOrder(ctx context.Context, actorID, businessID, orderID string, amount int64, reason string) (*Refund, error) {
	reason = strings.TrimSpace(reason)
	if amount <= 0 || reason == "" {
		return nil, httpx.ErrValidation.WithMessage("Enter a positive amount and a reason.")
	}
	var out Refund
	err := s.pool.InTx(ctx, func(q db.Querier) error {
		var attemptID, provider, paymentID, currency, orderStatus string
		var paid int64
		err := q.QueryRow(ctx, `
			SELECT pa.id::text, pa.provider, pa.provider_payment_id, pa.amount_paise, pa.currency, o.status
			  FROM payment_attempts pa JOIN orders o ON o.id = pa.order_id
			 WHERE pa.order_id = $1 AND o.business_id = $2 AND pa.status = 'SUCCEEDED'
			 ORDER BY pa.succeeded_at DESC LIMIT 1
			   FOR UPDATE OF pa, o`, orderID, businessID).Scan(&attemptID, &provider, &paymentID, &paid, &currency, &orderStatus)
		if db.IsNoRows(err) {
			return httpx.ErrConflict.WithMessage("This order has no successful payment to refund.")
		}
		if err != nil {
			return err
		}
		var already int64
		if err := q.QueryRow(ctx, `SELECT COALESCE(SUM(amount_paise), 0) FROM refunds WHERE payment_attempt_id = $1 AND status <> 'FAILED'`,
			attemptID).Scan(&already); err != nil {
			return err
		}
		if already+amount > paid {
			return httpx.ErrValidation.WithMessage(fmt.Sprintf("Only %d (minor units) remains refundable.", paid-already))
		}

		status, providerRefundID := "COMPLETED", ""
		switch provider {
		case "razorpay":
			if s.rzp == nil {
				return httpx.ErrUnavailable
			}
			rf, err := s.rzp.Refund(ctx, paymentID, amount, orderID)
			if err != nil {
				return httpx.ErrUnavailable.WithMessage("The payment provider did not accept the refund. Nothing was changed.").WithInternal(err)
			}
			providerRefundID = rf.ID
			if rf.Status != "processed" {
				status = "PROCESSING"
			}
		case "mock":
			providerRefundID = "mock_rfnd_" + attemptID[:8] + fmt.Sprint(already)
		default:
			return httpx.ErrUnavailable
		}

		if err := q.QueryRow(ctx, `
			INSERT INTO refunds (order_id, payment_attempt_id, amount_paise, currency, reason, status, provider_refund_id, initiated_by, completed_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $6 = 'COMPLETED' THEN now() END)
			RETURNING id::text`, orderID, attemptID, amount, currency, reason, status, providerRefundID, actorID).Scan(&out.ID); err != nil {
			return fmt.Errorf("insert refund: %w", err)
		}
		out = Refund{ID: out.ID, OrderID: orderID, AmountMinor: amount, Currency: currency, Reason: reason, Status: status, ProviderRefundID: &providerRefundID}

		// A full refund moves the order to REFUND_PENDING (and REFUNDED once
		// the provider confirms); a partial refund is recorded in history only.
		full := already+amount == paid
		if full && orders.CanTransition(orderStatus, orders.StatusRefundPending) {
			if _, err := q.Exec(ctx, `UPDATE orders SET status = $2 WHERE id = $1`, orderID, orders.StatusRefundPending); err != nil {
				return err
			}
			if err := orders.InsertHistoryPublic(ctx, q, orderID, orderStatus, orders.StatusRefundPending, "full refund initiated: "+reason, "staff", &actorID); err != nil {
				return err
			}
			orderStatus = orders.StatusRefundPending
		} else if !full {
			if err := orders.InsertHistoryPublic(ctx, q, orderID, orderStatus, orderStatus, fmt.Sprintf("partial refund of %d initiated: %s", amount, reason), "staff", &actorID); err != nil {
				return err
			}
		}
		if status == "COMPLETED" && full {
			if err := markRefunded(ctx, q, orderID, orderStatus); err != nil {
				return err
			}
		}
		return s.rec.RecordTx(ctx, q, audit.Entry{
			ActorID: &actorID, Action: audit.ActionRefundInitiated, EntityType: "order", EntityID: orderID,
			Metadata: map[string]any{"refund_id": out.ID, "amount_minor": amount, "currency": currency, "provider": provider, "full": full},
		})
	})
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func markRefunded(ctx context.Context, q db.Querier, orderID, fromStatus string) error {
	if !orders.CanTransition(fromStatus, orders.StatusRefunded) {
		return nil
	}
	if _, err := q.Exec(ctx, `UPDATE orders SET status = $2 WHERE id = $1`, orderID, orders.StatusRefunded); err != nil {
		return err
	}
	return orders.InsertHistoryPublic(ctx, q, orderID, fromStatus, orders.StatusRefunded, "refund completed", "payment_webhook", nil)
}

// applyRefundEvent settles a refund from Razorpay's refund.* webhook.
func (s *Service) applyRefundEvent(ctx context.Context, eventID, kind string, rf rzpRefund, raw []byte) (bool, error) {
	already := false
	err := s.pool.InTx(ctx, func(q db.Querier) error {
		tag, err := q.Exec(ctx, `INSERT INTO payment_events (provider, provider_event_id, event_type, signature_verified, payload)
			VALUES ('razorpay', $1, $2, TRUE, $3) ON CONFLICT (provider, provider_event_id) DO NOTHING`, eventID, kind, raw)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			already = true
			return nil
		}
		var refundID, orderID, status, orderStatus string
		var attemptID string
		err = q.QueryRow(ctx, `SELECT r.id::text, r.order_id::text, r.status, o.status, r.payment_attempt_id::text
			FROM refunds r JOIN orders o ON o.id = r.order_id WHERE r.provider_refund_id = $1 FOR UPDATE OF r, o`, rf.ID).
			Scan(&refundID, &orderID, &status, &orderStatus, &attemptID)
		if db.IsNoRows(err) {
			return nil // not a refund we initiated; recorded, nothing to do
		}
		if err != nil || status == "COMPLETED" || status == "FAILED" {
			return err
		}
		if kind == "refund.failed" {
			_, err := q.Exec(ctx, `UPDATE refunds SET status = 'FAILED' WHERE id = $1`, refundID)
			return err
		}
		if _, err := q.Exec(ctx, `UPDATE refunds SET status = 'COMPLETED', completed_at = now() WHERE id = $1`, refundID); err != nil {
			return err
		}
		var paid, refunded int64
		if err := q.QueryRow(ctx, `SELECT pa.amount_paise, COALESCE((SELECT SUM(amount_paise) FROM refunds WHERE payment_attempt_id = pa.id AND status = 'COMPLETED'), 0)
			FROM payment_attempts pa WHERE pa.id = $1`, attemptID).Scan(&paid, &refunded); err != nil {
			return err
		}
		if refunded == paid {
			if err := markRefunded(ctx, q, orderID, orderStatus); err != nil {
				return err
			}
		}
		return s.rec.RecordTx(ctx, q, audit.Entry{Action: audit.ActionRefundCompleted, EntityType: "order", EntityID: orderID,
			Metadata: map[string]any{"refund_id": refundID, "provider_refund_id": rf.ID}})
	})
	return already, err
}

// ListRefunds returns an order's refunds for its own business.
func (s *Service) ListRefunds(ctx context.Context, businessID, orderID string) ([]Refund, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT r.id::text, r.order_id::text, r.amount_paise, r.currency, r.reason, r.status, r.provider_refund_id
		  FROM refunds r JOIN orders o ON o.id = r.order_id
		 WHERE r.order_id = $1 AND o.business_id = $2 ORDER BY r.created_at`, orderID, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Refund{}
	for rows.Next() {
		var r Refund
		if err := rows.Scan(&r.ID, &r.OrderID, &r.AmountMinor, &r.Currency, &r.Reason, &r.Status, &r.ProviderRefundID); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func mustJSON(v any) []byte {
	b, _ := json.Marshal(v)
	return b
}
