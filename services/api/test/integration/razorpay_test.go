package integration_test

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/payments"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

const (
	rzpKeyID     = "rzp_test_integration"
	rzpKeySecret = "test_key_secret"
	rzpHookSec   = "test_webhook_secret"
)

// fakeRazorpay implements the Razorpay endpoints the adapter uses, with
// HTTP basic auth, as documented at https://razorpay.com/docs/api/.
type fakeRazorpay struct {
	mu       sync.Mutex
	orders   map[string]map[string]any
	payments map[string]map[string]any
	refunds  []map[string]any
	n        int
}

func (f *fakeRazorpay) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if u, p, ok := r.BasicAuth(); !ok || u != rzpKeyID || p != rzpKeySecret {
		w.WriteHeader(401)
		w.Write([]byte(`{"error":{"code":"BAD_REQUEST_ERROR","description":"Authentication failed"}}`))
		return
	}
	var body map[string]any
	_ = json.NewDecoder(r.Body).Decode(&body)
	f.n++
	switch {
	case r.Method == "POST" && r.URL.Path == "/v1/orders":
		id := "order_" + randomSuffix() + itoa(f.n)
		o := map[string]any{"id": id, "amount": body["amount"], "currency": body["currency"], "receipt": body["receipt"], "status": "created"}
		f.orders[id] = o
		json.NewEncoder(w).Encode(o)
	case r.Method == "GET" && strings.HasPrefix(r.URL.Path, "/v1/payments/"):
		p, ok := f.payments[strings.TrimPrefix(r.URL.Path, "/v1/payments/")]
		if !ok {
			w.WriteHeader(404)
			w.Write([]byte(`{"error":{"code":"BAD_REQUEST_ERROR","description":"not found"}}`))
			return
		}
		json.NewEncoder(w).Encode(p)
	case r.Method == "POST" && strings.HasSuffix(r.URL.Path, "/refund"):
		rf := map[string]any{"id": "rfnd_" + randomSuffix() + itoa(f.n), "payment_id": strings.Split(r.URL.Path, "/")[3], "amount": body["amount"], "currency": "INR", "status": "pending"}
		f.refunds = append(f.refunds, rf)
		json.NewEncoder(w).Encode(rf)
	default:
		w.WriteHeader(404)
	}
}

func (f *fakeRazorpay) pay(orderID, paymentID string, amount int64, currency, status string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.payments[paymentID] = map[string]any{"id": paymentID, "order_id": orderID, "amount": amount, "currency": currency, "status": status, "method": "upi"}
}

func sign(secret, msg string) string {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(msg))
	return hex.EncodeToString(m.Sum(nil))
}

func razorpayService(t *testing.T) (*payments.Service, *fakeRazorpay) {
	t.Helper()
	fake := &fakeRazorpay{orders: map[string]map[string]any{}, payments: map[string]map[string]any{}}
	srv := httptest.NewServer(fake)
	t.Cleanup(srv.Close)
	svc := payments.NewService(pool, rec, "razorpay", testWebhookSecret, "http://localhost:5173", nil)
	svc.SetRazorpay(&payments.Razorpay{KeyID: rzpKeyID, KeySecret: rzpKeySecret, WebhookSecret: rzpHookSec, BaseURL: srv.URL})
	return svc, fake
}

func orderStatus(t *testing.T, id string) string {
	var s string
	if err := pool.QueryRow(context.Background(), `SELECT status FROM orders WHERE id = $1`, id).Scan(&s); err != nil {
		t.Fatal(err)
	}
	return s
}

func TestRazorpayCheckoutVerificationMarksPaidOnlyWhenProven(t *testing.T) {
	ctx := context.Background()
	svc, fake := razorpayService(t)
	order := buildCheckoutOrder(t, "98765"+randomDigits(5), 2)

	att, err := svc.CreateAttempt(ctx, order.ID)
	if err != nil {
		t.Fatalf("create attempt: %v", err)
	}
	if att.Checkout == nil || att.Checkout.KeyID != rzpKeyID || att.Checkout.Amount != order.TotalPaise || att.Currency != "INR" || !att.IsTestMode {
		t.Fatalf("checkout params: %+v", att)
	}
	rzpOrder := att.ProviderOrderID
	if fake.orders[rzpOrder]["amount"] != float64(order.TotalPaise) || fake.orders[rzpOrder]["receipt"] != order.Reference {
		t.Fatalf("razorpay order: %v", fake.orders[rzpOrder])
	}

	// A forged signature is rejected outright.
	if _, err := svc.VerifyRazorpayCheckout(ctx, rzpOrder, "pay_X1", "deadbeef"); !errors.Is(err, payments.ErrInvalidSignature) {
		t.Fatalf("forged signature: %v", err)
	}
	// A validly signed payment for the WRONG amount never pays the order.
	fake.pay(rzpOrder, "pay_short", order.TotalPaise-100, "INR", "captured")
	if paid, err := svc.VerifyRazorpayCheckout(ctx, rzpOrder, "pay_short", sign(rzpKeySecret, rzpOrder+"|pay_short")); err != nil || paid {
		t.Fatalf("short payment: paid=%v err=%v", paid, err)
	}
	if s := orderStatus(t, order.ID); s != "PAYMENT_PENDING" {
		t.Fatalf("order after short payment = %s", s)
	}
	// Authorised but not captured: not paid yet.
	fake.pay(rzpOrder, "pay_auth", order.TotalPaise, "INR", "authorized")
	if paid, _ := svc.VerifyRazorpayCheckout(ctx, rzpOrder, "pay_auth", sign(rzpKeySecret, rzpOrder+"|pay_auth")); paid {
		t.Fatal("authorized-only payment marked paid")
	}
	// Captured, correct amount and currency: paid.
	fake.pay(rzpOrder, "pay_ok", order.TotalPaise, "INR", "captured")
	paid, err := svc.VerifyRazorpayCheckout(ctx, rzpOrder, "pay_ok", sign(rzpKeySecret, rzpOrder+"|pay_ok"))
	if err != nil || !paid || orderStatus(t, order.ID) != "PAID" {
		t.Fatalf("captured payment: paid=%v err=%v status=%s", paid, err, orderStatus(t, order.ID))
	}

	// The later webhook for the same payment is a no-op; a duplicate
	// delivery is detected; a bad signature is refused.
	hook := []byte(`{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_ok","order_id":"` + rzpOrder + `","amount":` + itoa(int(order.TotalPaise)) + `,"currency":"INR","status":"captured","method":"upi"}}}}`)
	if _, err := svc.HandleRazorpayWebhook(ctx, hook, "bad", "evt_1"); !errors.Is(err, payments.ErrInvalidSignature) {
		t.Fatalf("bad webhook signature: %v", err)
	}
	if dup, err := svc.HandleRazorpayWebhook(ctx, hook, sign(rzpHookSec, string(hook)), "evt_1"); err != nil || dup {
		t.Fatalf("webhook: dup=%v err=%v", dup, err)
	}
	if dup, err := svc.HandleRazorpayWebhook(ctx, hook, sign(rzpHookSec, string(hook)), "evt_1"); err != nil || !dup {
		t.Fatalf("redelivery: dup=%v err=%v", dup, err)
	}

	// Refunds: partial, over-refund refused, then the rest; settled by webhook.
	if _, err := svc.RefundOrder(ctx, staffUserID, tenancy.DefaultBusinessID, order.ID, 1000, "damaged strip"); err != nil {
		t.Fatalf("partial refund: %v", err)
	}
	if s := orderStatus(t, order.ID); s != "PAID" {
		t.Fatalf("partial refund changed order status to %s", s)
	}
	_, err = svc.RefundOrder(ctx, staffUserID, tenancy.DefaultBusinessID, order.ID, order.TotalPaise, "too much")
	var ae *httpx.APIError
	if !errors.As(err, &ae) || ae.Code != "validation_failed" {
		t.Fatalf("over-refund: %v", err)
	}
	if _, err := svc.RefundOrder(ctx, staffUserID, "00000000-0000-0000-0000-00000000dead", order.ID, 1, "other tenant"); err == nil {
		t.Fatal("refund from another business accepted")
	}
	rest, err := svc.RefundOrder(ctx, staffUserID, tenancy.DefaultBusinessID, order.ID, order.TotalPaise-1000, "customer cancelled")
	if err != nil || rest.Status != "PROCESSING" || orderStatus(t, order.ID) != "REFUND_PENDING" {
		t.Fatalf("full refund: %+v %v status=%s", rest, err, orderStatus(t, order.ID))
	}
	for i, rf := range fake.refunds {
		body := []byte(`{"event":"refund.processed","payload":{"refund":{"entity":{"id":"` + rf["id"].(string) + `","payment_id":"pay_ok","amount":` + itoa(int(rf["amount"].(float64))) + `,"currency":"INR","status":"processed"}}}}`)
		if _, err := svc.HandleRazorpayWebhook(ctx, body, sign(rzpHookSec, string(body)), "evt_rf_"+itoa(i)); err != nil {
			t.Fatalf("refund webhook: %v", err)
		}
	}
	if s := orderStatus(t, order.ID); s != "REFUNDED" {
		t.Fatalf("order after refunds processed = %s, want REFUNDED", s)
	}
	rs, _ := svc.ListRefunds(ctx, tenancy.DefaultBusinessID, order.ID)
	if len(rs) != 2 || rs[0].Status != "COMPLETED" || rs[1].Status != "COMPLETED" {
		t.Fatalf("refunds = %+v", rs)
	}
}

func TestRazorpayWebhookCapturesAndHTTPRoutes(t *testing.T) {
	ctx := context.Background()
	svc, _ := razorpayService(t)
	order := buildCheckoutOrder(t, "98765"+randomDigits(5), 1)
	att, err := svc.CreateAttempt(ctx, order.ID)
	if err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	r := gin.New()
	payments.NewHandlers(svc, orderSvc).Register(r)

	post := func(body []byte, sig, id string) int {
		req := httptest.NewRequest("POST", "/payments/webhook/razorpay", bytes.NewReader(body))
		req.Header.Set("X-Razorpay-Signature", sig)
		req.Header.Set("X-Razorpay-Event-Id", id)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w.Code
	}
	// Wrong currency in a correctly signed webhook: recorded, not paid.
	bad := []byte(`{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_w1","order_id":"` + att.ProviderOrderID + `","amount":` + itoa(int(order.TotalPaise)) + `,"currency":"USD","status":"captured"}}}}`)
	if c := post(bad, sign(rzpHookSec, string(bad)), "evt_w1"); c != 200 || orderStatus(t, order.ID) != "PAYMENT_PENDING" {
		t.Fatalf("wrong currency: %d %s", c, orderStatus(t, order.ID))
	}
	var perr string
	_ = pool.QueryRow(ctx, `SELECT processing_error FROM payment_events WHERE provider = 'razorpay' AND provider_event_id = 'evt_w1'`).Scan(&perr)
	if !strings.Contains(perr, "amount mismatch") {
		t.Fatalf("mismatch not recorded: %q", perr)
	}
	good := []byte(`{"event":"order.paid","payload":{"payment":{"entity":{"id":"pay_w2","order_id":"` + att.ProviderOrderID + `","amount":` + itoa(int(order.TotalPaise)) + `,"currency":"INR","status":"captured"}}}}`)
	if c := post(good, "nope", "evt_w2"); c != 401 {
		t.Fatalf("unsigned webhook = %d", c)
	}
	if c := post(good, sign(rzpHookSec, string(good)), "evt_w2"); c != 200 || orderStatus(t, order.ID) != "PAID" {
		t.Fatalf("order.paid: %d %s", c, orderStatus(t, order.ID))
	}
	// Unhandled event types are acknowledged so Razorpay stops retrying.
	other := []byte(`{"event":"payment.dispute.created","payload":{}}`)
	if c := post(other, sign(rzpHookSec, string(other)), "evt_w3"); c != 200 {
		t.Fatalf("unhandled event = %d", c)
	}
}

func TestRazorpayAuthFailureLeavesOrderUntouched(t *testing.T) {
	ctx := context.Background()
	svc, _ := razorpayService(t)
	svc.SetRazorpay(&payments.Razorpay{KeyID: rzpKeyID, KeySecret: "wrong", WebhookSecret: rzpHookSec, BaseURL: "http://127.0.0.1:1"})
	order := buildCheckoutOrder(t, "98765"+randomDigits(5), 1)
	if _, err := svc.CreateAttempt(ctx, order.ID); err == nil {
		t.Fatal("attempt created without reaching Razorpay")
	}
	if s := orderStatus(t, order.ID); s != "AWAITING_PAYMENT" {
		t.Fatalf("order status changed to %s", s)
	}
}
