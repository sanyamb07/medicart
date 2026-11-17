package integration_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/orders"
	"github.com/sanyam/medicart/services/api/internal/privacy"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

func privacyRouter(t *testing.T, userID, customerID string) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := privacy.NewHandlers(privacy.NewService(pool, rec))
	h.Register(r.Group("", func(c *gin.Context) {
		if userID != "" {
			httpx.SetPrincipal(c, &httpx.Principal{UserID: userID, CustomerID: customerID, Roles: []string{"CUSTOMER"}})
		}
	}))
	h.RegisterPlatformAdmin(r.Group("/platform", func(c *gin.Context) {
		httpx.SetPrincipal(c, &httpx.Principal{UserID: staffUserID, Roles: []string{httpx.RolePlatformSuperAdmin}})
	}))
	return r
}

func userOfCustomer(t *testing.T, customerID string) string {
	var u string
	if err := pool.QueryRow(context.Background(), `SELECT user_id::text FROM customer_profiles WHERE id = $1`, customerID).Scan(&u); err != nil {
		t.Fatal(err)
	}
	return u
}

func TestConsentAndExport(t *testing.T) {
	ctx := context.Background()
	mobile := "98765" + randomDigits(5)
	order := buildCheckoutOrder(t, mobile, 1) // creates the customer by mobile
	var customerID string
	_ = pool.QueryRow(ctx, `SELECT customer_id::text FROM orders WHERE id = $1`, order.ID).Scan(&customerID)
	userID := userOfCustomer(t, customerID)
	other := insertCustomer(t, "98765"+randomDigits(5))
	r := privacyRouter(t, userID, customerID)

	if c, _ := call(t, privacyRouter(t, "", ""), http.MethodGet, "/me/privacy/consents", nil); c != 401 {
		t.Fatalf("anonymous consents = %d", c)
	}
	_, body := call(t, r, http.MethodGet, "/me/privacy/consents", nil)
	for _, it := range body["data"].(map[string]any)["consents"].([]any) {
		if it.(map[string]any)["granted"] != false {
			t.Fatalf("consent granted by default: %v", it)
		}
	}
	if c, _ := call(t, r, http.MethodPut, "/me/privacy/consents/MARKETING", map[string]any{"granted": true}); c != 200 {
		t.Fatalf("grant: %d", c)
	}
	if c, _ := call(t, r, http.MethodPut, "/me/privacy/consents/MARKETING", map[string]any{"granted": false}); c != 200 {
		t.Fatalf("withdraw: %d", c)
	}
	if c, _ := call(t, r, http.MethodPut, "/me/privacy/consents/SELL_MY_DATA", map[string]any{"granted": true}); c != 422 {
		t.Fatalf("unknown purpose = %d", c)
	}
	var optIn bool
	var history int
	_ = pool.QueryRow(ctx, `SELECT marketing_opt_in FROM customer_profiles WHERE id = $1`, customerID).Scan(&optIn)
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM consent_events WHERE user_id = $1 AND purpose = 'MARKETING'`, userID).Scan(&history)
	if optIn || history != 2 {
		t.Fatalf("profile flag %v, history %d; want false, 2", optIn, history)
	}

	req, _ := http.NewRequest(http.MethodGet, "/me/privacy/export", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	var exp map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &exp); err != nil || w.Code != 200 {
		t.Fatalf("export: %d %v", w.Code, err)
	}
	if !strings.Contains(w.Header().Get("Content-Disposition"), "attachment") {
		t.Error("export not served as a download")
	}
	ords := exp["orders"].([]any)
	if len(ords) != 1 || ords[0].(map[string]any)["reference"] != order.Reference {
		t.Fatalf("export orders = %v", ords)
	}
	if len(exp["consentHistory"].([]any)) != 2 {
		t.Fatalf("export consent history = %v", exp["consentHistory"])
	}
	if strings.Contains(w.Body.String(), other) {
		t.Fatal("export contains another customer's data")
	}
}

func TestDeletionAnonymisesButRetainsLegalRecords(t *testing.T) {
	ctx := context.Background()
	mobile := "98765" + randomDigits(5)
	order := buildCheckoutOrder(t, mobile, 1)
	var customerID string
	_ = pool.QueryRow(ctx, `SELECT customer_id::text FROM orders WHERE id = $1`, order.ID).Scan(&customerID)
	userID := userOfCustomer(t, customerID)
	if _, err := pool.Exec(ctx, `INSERT INTO addresses (customer_id, recipient_name, mobile, line1, city, state, pin_code) VALUES ($1,'A','9876500009','1','Mumbai','MH','400001')`, customerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 day')`, userID, "h"+randomSuffix()); err != nil {
		t.Fatal(err)
	}
	r := privacyRouter(t, userID, customerID)

	c, body := call(t, r, http.MethodPost, "/me/privacy/deletion-request", nil)
	if c != 201 {
		t.Fatalf("request: %d %v", c, body)
	}
	reqID := body["data"].(map[string]any)["id"].(string)
	if c, _ := call(t, r, http.MethodPost, "/me/privacy/deletion-request", nil); c != 409 {
		t.Fatalf("duplicate open request = %d", c)
	}
	c, body = call(t, r, http.MethodPost, "/platform/privacy/requests/"+reqID+"/complete", nil)
	if c != 200 || !strings.Contains(body["data"].(map[string]any)["notes"].(string), "1 order(s)") {
		t.Fatalf("complete: %d %v", c, body)
	}
	var m, name *string
	var active bool
	var anon *string
	_ = pool.QueryRow(ctx, `SELECT mobile, full_name, is_active, anonymised_at::text FROM users WHERE id = $1`, userID).Scan(&m, &name, &active, &anon)
	if m != nil || name != nil || active || anon == nil {
		t.Fatalf("user not anonymised: mobile=%v name=%v active=%v", m, name, active)
	}
	var addrs, sessions, ordersLeft int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM addresses WHERE customer_id = $1`, customerID).Scan(&addrs)
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM sessions WHERE user_id = $1`, userID).Scan(&sessions)
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM orders WHERE id = $1`, order.ID).Scan(&ordersLeft)
	if addrs != 0 || sessions != 0 || ordersLeft != 1 {
		t.Fatalf("addresses %d sessions %d orders %d; want 0, 0, 1 (retained)", addrs, sessions, ordersLeft)
	}
	if c, _ := call(t, r, http.MethodPost, "/platform/privacy/requests/"+reqID+"/complete", nil); c != 409 {
		t.Fatalf("completing twice = %d", c)
	}
	// The same mobile can sign up again as a brand-new person.
	if _, err := orderSvc.Create(ctx, orders.CreateInput{CartID: newCartWith(t), BusinessID: tenancy.DefaultBusinessID, RecipientName: "New", ContactMobile: mobile,
		AddressLine1: "1", City: "Mumbai", State: "MH", PINCode: "400001"}); err != nil {
		t.Fatalf("re-registration with the erased mobile: %v", err)
	}
}

func TestDeletionRefusedForStaffAccounts(t *testing.T) {
	r := privacyRouter(t, staffUserID, "")
	c, body := call(t, r, http.MethodPost, "/me/privacy/deletion-request", nil)
	if c != 201 {
		t.Fatalf("request: %d %v", c, body)
	}
	id := body["data"].(map[string]any)["id"].(string)
	if c, _ := call(t, r, http.MethodPost, "/platform/privacy/requests/"+id+"/complete", nil); c != 409 {
		t.Fatalf("staff account erased: %d", c)
	}
}

func newCartWith(t *testing.T) string {
	t.Helper()
	id := insertProduct(t, "Erase Test", "T-ER-"+randomSuffix(), "erase-"+randomSuffix(), 1000, 1200, false)
	insertBatch(t, id, 5, 365)
	cartID := newCart(t)
	if err := cartSvc.AddItem(context.Background(), cartID, id, 1); err != nil {
		t.Fatal(err)
	}
	return cartID
}
