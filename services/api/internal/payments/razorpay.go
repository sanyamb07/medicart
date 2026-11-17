package payments

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// Razorpay is a client for Razorpay's REST API (https://razorpay.com/docs/api/):
//
//	POST /v1/orders                 create an order the customer pays
//	GET  /v1/payments/{id}          confirm a payment's status and amount
//	POST /v1/payments/{id}/refund   full or partial refund
//
// plus the two HMAC-SHA256 signatures Razorpay defines: the Checkout
// signature over "order_id|payment_id" (key secret) and the webhook
// signature over the raw body (webhook secret).
//
// It has been exercised against a local server that implements those
// endpoints and signatures as documented, not against Razorpay itself:
// that needs merchant credentials (see docs/PAYMENTS.md).
type Razorpay struct {
	KeyID         string
	KeySecret     string
	WebhookSecret string
	BaseURL       string // default https://api.razorpay.com
	HTTP          *http.Client
}

func (r *Razorpay) base() string {
	if r.BaseURL != "" {
		return strings.TrimRight(r.BaseURL, "/")
	}
	return "https://api.razorpay.com"
}

func (r *Razorpay) client() *http.Client {
	if r.HTTP != nil {
		return r.HTTP
	}
	return &http.Client{Timeout: 15 * time.Second}
}

// TestMode reports whether these are sandbox keys (rzp_test_…).
func (r *Razorpay) TestMode() bool { return strings.HasPrefix(r.KeyID, "rzp_test_") }

type rzpError struct {
	Error struct {
		Code        string `json:"code"`
		Description string `json:"description"`
	} `json:"error"`
}

func (r *Razorpay) do(ctx context.Context, method, path string, body any, out any) error {
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, r.base()+path, rd)
	if err != nil {
		return err
	}
	req.SetBasicAuth(r.KeyID, r.KeySecret)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := r.client().Do(req)
	if err != nil {
		return fmt.Errorf("razorpay %s %s: %w", method, path, err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode >= 300 {
		var e rzpError
		_ = json.Unmarshal(raw, &e)
		return fmt.Errorf("razorpay %s %s: HTTP %d %s %s", method, path, resp.StatusCode, e.Error.Code, e.Error.Description)
	}
	return json.Unmarshal(raw, out)
}

type rzpOrder struct {
	ID       string `json:"id"`
	Amount   int64  `json:"amount"`
	Currency string `json:"currency"`
	Receipt  string `json:"receipt"`
	Status   string `json:"status"`
}

// CreateOrder creates the Razorpay order for an amount in minor units.
func (r *Razorpay) CreateOrder(ctx context.Context, amount int64, currency, receipt string, notes map[string]string) (*rzpOrder, error) {
	var o rzpOrder
	err := r.do(ctx, http.MethodPost, "/v1/orders", map[string]any{
		"amount": amount, "currency": currency, "receipt": receipt, "notes": notes,
	}, &o)
	if err != nil {
		return nil, err
	}
	if o.ID == "" || o.Amount != amount || !strings.EqualFold(o.Currency, currency) {
		return nil, fmt.Errorf("razorpay order response does not match request: %+v", o)
	}
	return &o, nil
}

type rzpPayment struct {
	ID               string `json:"id"`
	OrderID          string `json:"order_id"`
	Amount           int64  `json:"amount"`
	Currency         string `json:"currency"`
	Status           string `json:"status"` // created|authorized|captured|refunded|failed
	Method           string `json:"method"`
	ErrorCode        string `json:"error_code"`
	ErrorDescription string `json:"error_description"`
}

func (r *Razorpay) FetchPayment(ctx context.Context, paymentID string) (*rzpPayment, error) {
	var p rzpPayment
	if err := r.do(ctx, http.MethodGet, "/v1/payments/"+paymentID, nil, &p); err != nil {
		return nil, err
	}
	return &p, nil
}

type rzpRefund struct {
	ID        string `json:"id"`
	PaymentID string `json:"payment_id"`
	Amount    int64  `json:"amount"`
	Currency  string `json:"currency"`
	Status    string `json:"status"` // pending|processed|failed
}

// Refund refunds amount (minor units) of a captured payment.
func (r *Razorpay) Refund(ctx context.Context, paymentID string, amount int64, receipt string) (*rzpRefund, error) {
	var rf rzpRefund
	if err := r.do(ctx, http.MethodPost, "/v1/payments/"+paymentID+"/refund", map[string]any{
		"amount": amount, "receipt": receipt, "speed": "normal",
	}, &rf); err != nil {
		return nil, err
	}
	return &rf, nil
}

func hmacHex(secret, msg string) string {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(msg))
	return hex.EncodeToString(m.Sum(nil))
}

// VerifyCheckoutSignature checks the signature Razorpay Checkout returns to
// the browser after payment: HMAC_SHA256(order_id + "|" + payment_id, key_secret).
func (r *Razorpay) VerifyCheckoutSignature(orderID, paymentID, signature string) bool {
	return hmac.Equal([]byte(hmacHex(r.KeySecret, orderID+"|"+paymentID)), []byte(signature))
}

// VerifyWebhook checks X-Razorpay-Signature over the exact raw body.
func (r *Razorpay) VerifyWebhook(raw []byte, signature string) bool {
	if r.WebhookSecret == "" {
		return false
	}
	return hmac.Equal([]byte(hmacHex(r.WebhookSecret, string(raw))), []byte(signature))
}

// rzpWebhook is the subset of Razorpay's webhook body we act on.
type rzpWebhook struct {
	Event   string `json:"event"`
	Payload struct {
		Payment struct {
			Entity rzpPayment `json:"entity"`
		} `json:"payment"`
		Refund struct {
			Entity rzpRefund `json:"entity"`
		} `json:"refund"`
	} `json:"payload"`
}
