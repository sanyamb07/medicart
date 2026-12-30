package integration_test

import (
	"context"
	"net/http"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/bizenquiry"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

func bizEnquiryRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := bizenquiry.NewHandlers(bizenquiry.NewRepo(pool), "https://example.test", nil)
	h.RegisterPublic(r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo)))
	h.RegisterAdmin(r.Group("/admin", func(c *gin.Context) { httpx.SetBusinessID(c, tenancy.DefaultBusinessID) }))
	return r
}

func validBizEnquiry() map[string]any {
	return map[string]any{
		"companyName": "Example Wholesale Ltd", "registrationCountry": "gb", "registrationNumber": "01234567",
		"licenceDetails": "WDA(H) 12345 (test)", "buyerType": "wholesaler", "contactName": "Test Buyer",
		"email": "buyer@example.test", "phone": "+44 20 7946 0000", "products": "Metformin 500 mg tablets",
		"quantities": "10,000 tablets", "destinationMarket": "GB", "message": "",
	}
}

func TestBusinessEnquiryWorkflow(t *testing.T) {
	r := bizEnquiryRouter()
	ctx := context.Background()

	// A contact, a country and the medicines are required.
	for _, f := range []string{"contactName", "email", "phone", "products", "destinationMarket"} {
		in := validBizEnquiry()
		delete(in, f)
		if code, b := call(t, r, http.MethodPost, "/api/v1/business-enquiries", in); code != http.StatusUnprocessableEntity {
			t.Errorf("without %s: %d %v", f, code, b)
		}
	}
	bad := validBizEnquiry()
	bad["phone"] = "123"
	if code, _ := call(t, r, http.MethodPost, "/api/v1/business-enquiries", bad); code != http.StatusUnprocessableEntity {
		t.Errorf("short phone accepted: %d", code)
	}
	bad = validBizEnquiry()
	bad["buyerType"] = "individual"
	if code, _ := call(t, r, http.MethodPost, "/api/v1/business-enquiries", bad); code != http.StatusUnprocessableEntity {
		t.Errorf("individual buyer accepted: %d", code)
	}

	// They are also enough: what was not given is stored as NULL and listed as "".
	code, b := call(t, r, http.MethodPost, "/api/v1/business-enquiries", map[string]any{
		"contactName": "Short Form", "email": "short@example.test", "phone": "+254700000000",
		"products": "Metformin 500 mg tablets", "destinationMarket": "KE", "companyName": "", "buyerType": "", "quantities": ""})
	if code != http.StatusCreated {
		t.Fatalf("short enquiry: %d %v", code, b)
	}
	short := data(b)["reference"]
	var empty int
	_ = pool.QueryRow(ctx, `SELECT num_nulls(company_name, registration_country, registration_number, licence_details, buyer_type, quantities)
		FROM business_enquiries WHERE reference = $1`, short).Scan(&empty)
	if empty != 6 {
		t.Errorf("short enquiry: %d of 6 optional details are NULL", empty)
	}
	code, b = call(t, r, http.MethodGet, "/admin/business-enquiries", nil)
	listed := false
	for _, e := range b["data"].([]any) {
		m := e.(map[string]any)
		listed = listed || (m["reference"] == short && m["companyName"] == "" && m["buyerType"] == "")
	}
	if code != http.StatusOK || !listed {
		t.Errorf("short enquiry not in the staff list: %d", code)
	}

	// The honeypot stores nothing.
	var before int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM business_enquiries`).Scan(&before)
	hp := validBizEnquiry()
	hp["website"] = "http://spam.test"
	if code, b := call(t, r, http.MethodPost, "/api/v1/business-enquiries", hp); code != http.StatusCreated || data(b)["reference"] != "BE-RECEIVED" {
		t.Errorf("honeypot: %d %v", code, b)
	}
	var after int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM business_enquiries`).Scan(&after)
	if after != before {
		t.Errorf("honeypot stored a row")
	}

	// A complete enquiry is stored, normalised.
	code, b = call(t, r, http.MethodPost, "/api/v1/business-enquiries", validBizEnquiry())
	if code != http.StatusCreated {
		t.Fatalf("create: %d %v", code, b)
	}
	ref, _ := data(b)["reference"].(string)
	var id, country, phone, status string
	if err := pool.QueryRow(ctx, `SELECT id::text, registration_country, contact_phone, status FROM business_enquiries WHERE reference = $1`, ref).
		Scan(&id, &country, &phone, &status); err != nil {
		t.Fatalf("stored row for %s: %v", ref, err)
	}
	if country != "GB" || phone != "+442079460000" || status != "new" {
		t.Errorf("stored %s %s %s", country, phone, status)
	}

	// Staff see it.
	code, b = call(t, r, http.MethodGet, "/admin/business-enquiries?status=new", nil)
	list, _ := b["data"].([]any)
	found := false
	for _, e := range list {
		found = found || e.(map[string]any)["reference"] == ref
	}
	if code != http.StatusOK || !found {
		t.Fatalf("admin list: %d, found=%v", code, found)
	}

	// No quotation before verification.
	put := func(s string) int {
		code, _ := call(t, r, http.MethodPut, "/admin/business-enquiries/"+id, map[string]any{"status": s, "staffNotes": "checked register"})
		return code
	}
	if c := put("quoted"); c != http.StatusConflict {
		t.Errorf("quoted before verified: %d", c)
	}
	for _, s := range []string{"verifying", "verified", "quoted", "closed"} {
		if c := put(s); c != http.StatusNoContent {
			t.Fatalf("to %s: %d", s, c)
		}
	}
	var verified bool
	_ = pool.QueryRow(ctx, `SELECT verified_at IS NOT NULL FROM business_enquiries WHERE id::text = $1`, id).Scan(&verified)
	if !verified {
		t.Errorf("verified_at not kept")
	}
	if c := put("new"); c != http.StatusConflict {
		t.Errorf("closed → new allowed: %d", c)
	}
	// The database refuses a quote without a check, whatever the code does.
	if _, err := pool.Exec(ctx, `UPDATE business_enquiries SET status = 'quoted', verified_at = NULL WHERE id::text = $1`, id); err == nil {
		t.Errorf("database accepted quoted without verified_at")
	}
	if c := put("verifying"); c != http.StatusNoContent { // reopen clears the check
		t.Errorf("reopen: %d", c)
	}
	if code, _ := call(t, r, http.MethodPut, "/admin/business-enquiries/00000000-0000-0000-0000-000000000000",
		map[string]any{"status": "closed"}); code != http.StatusNotFound {
		t.Errorf("unknown id: %d", code)
	}
}

func TestBusinessEnquirySummary(t *testing.T) {
	r := bizEnquiryRouter()
	ctx := context.Background()
	in := validBizEnquiry()
	in["destinationMarket"] = "AU"
	for i := 0; i < 2; i++ {
		if code, b := call(t, r, http.MethodPost, "/api/v1/business-enquiries", in); code != http.StatusCreated {
			t.Fatalf("create: %d %v", code, b)
		}
	}
	var id string
	_ = pool.QueryRow(ctx, `SELECT id::text FROM business_enquiries WHERE destination_market = 'AU' ORDER BY created_at DESC LIMIT 1`).Scan(&id)
	for _, s := range []string{"verifying", "verified"} {
		if code, _ := call(t, r, http.MethodPut, "/admin/business-enquiries/"+id, map[string]any{"status": s}); code != http.StatusNoContent {
			t.Fatalf("to %s: %d", s, code)
		}
	}
	_, _ = pool.Exec(ctx, `INSERT INTO analytics_events (event_name, anon_id, properties) VALUES
		('business_enquiry_started', 'a', '{"country":"AU"}'), ('business_enquiry_submitted', 'a', '{"country":"AU"}')`)
	code, b := call(t, r, http.MethodGet, "/admin/business-enquiries/summary?days=7", nil)
	d := data(b)
	if code != http.StatusOK || d["days"] != float64(7) {
		t.Fatalf("summary: %d %v", code, b)
	}
	var au map[string]any
	for _, m := range d["byMarket"].([]any) {
		if m.(map[string]any)["market"] == "AU" {
			au = m.(map[string]any)
		}
	}
	if au == nil || au["total"].(float64) < 2 || au["qualified"].(float64) < 1 {
		t.Errorf("AU market: %v", au)
	}
	if d["qualified"].(float64) < 1 || d["formStarted"].(float64) < 1 || d["formSubmitted"].(float64) < 1 {
		t.Errorf("summary counts: %v", d)
	}
}
