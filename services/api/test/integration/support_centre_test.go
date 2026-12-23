package integration_test

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/enquiries"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/support"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

func supportRouter(enabled bool) (*gin.Engine, *support.Repo) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	repo := support.NewRepo(pool)
	h := support.NewHandlers(repo, support.Facts{Brand: "OneTrueDose", WhatsApp: "919800000001", Email: "quotes@example.com"}, enabled, nil)
	api := r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo))
	h.RegisterConfig(api)
	h.RegisterPublic(api, func(c *gin.Context) {})
	admin := r.Group("/admin", func(c *gin.Context) { httpx.SetBusinessID(c, tenancy.DefaultBusinessID) })
	h.RegisterAdmin(admin)
	enquiries.NewHandlers(enquiryRepo).WithWhatsApp("919800000001", "OneTrueDose").RegisterPublic(api)
	return r, repo
}

func data(b map[string]any) map[string]any { d, _ := b["data"].(map[string]any); return d }

func TestSupportChatAnswersFromTheKnowledgeBase(t *testing.T) {
	r, _ := supportRouter(true)
	ctx := context.Background()

	code, b := call(t, r, http.MethodGet, "/api/v1/support/config", nil)
	if code != http.StatusOK || data(b)["enabled"] != true {
		t.Fatalf("config: %d %v", code, b)
	}
	if qa := data(b)["quickActions"].([]any); len(qa) != 11 {
		t.Errorf("quick actions = %d, want 11", len(qa))
	}
	if ch := data(b)["channels"].([]any); len(ch) != 3 {
		t.Errorf("channels = %v", ch)
	}

	var before int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM enquiries`).Scan(&before)
	ask := func(msg string) map[string]any {
		code, b := call(t, r, http.MethodPost, "/api/v1/support/chat", map[string]any{"message": msg, "session": "test-session"})
		if code != http.StatusOK {
			t.Fatalf("chat %q: %d %v", msg, code, b)
		}
		return data(b)
	}
	if a := ask("How does OneTrueDose work?"); a["article"] != "how-it-works" || !strings.Contains(a["text"].(string), "six steps") {
		t.Errorf("how it works: %v", a)
	}
	// A medicine name in the support chat adds nothing anywhere.
	if a := ask("Glycomet 500 mg 2 strips"); a["action"] != "find_medicines" {
		t.Errorf("medicine in chat: %v", a)
	}
	if a := ask("what is the airspeed of a swallow"); a["text"] != support.Unknown || a["answered"] != false {
		t.Errorf("unknown: %v", a)
	}
	var after int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM enquiries`).Scan(&after)
	if after != before {
		t.Errorf("support chat created %d enquiries", after-before)
	}

	// Staff edit an answer: the chat uses the new text; switched off, it's gone.
	code, b = call(t, r, http.MethodGet, "/admin/support/articles", nil)
	if code != http.StatusOK {
		t.Fatalf("articles: %d %v", code, b)
	}
	var returns map[string]any
	for _, a := range data(b)["articles"].([]any) {
		if m := a.(map[string]any); m["slug"] == "returns" {
			returns = m
		}
	}
	if returns == nil || returns["needsBusinessInput"] != true {
		t.Fatalf("returns article: %v", returns)
	}
	edit := map[string]any{"category": "policy", "question": returns["question"], "keywords": returns["keywords"],
		"answer": "Returns are accepted within 7 days for unopened packs (test policy).", "position": 73, "active": true, "needsBusinessInput": false}
	if code, b := call(t, r, http.MethodPut, "/admin/support/articles/"+returns["id"].(string), edit); code != http.StatusOK {
		t.Fatalf("edit: %d %v", code, b)
	}
	if a := ask("what is your return policy"); !strings.Contains(a["text"].(string), "test policy") || a["answered"] != true {
		t.Errorf("edited answer not used: %v", a)
	}
	edit["active"] = false
	call(t, r, http.MethodPut, "/admin/support/articles/"+returns["id"].(string), edit)
	if a := ask("what is your return policy"); strings.Contains(a["text"].(string), "test policy") {
		t.Errorf("inactive answer used: %v", a)
	}
	// Restore the default for other runs.
	edit["active"], edit["needsBusinessInput"] = true, true
	edit["answer"] = support.Defaults[0].Answer
	for _, d := range support.Defaults {
		if d.Slug == "returns" {
			edit["answer"] = d.Answer
		}
	}
	call(t, r, http.MethodPut, "/admin/support/articles/"+returns["id"].(string), edit)

	// The unanswered question is counted, without contact details.
	ask("my email is someone@example.com, what about customs duty")
	code, b = call(t, r, http.MethodGet, "/admin/support/insights", nil)
	if code != http.StatusOK {
		t.Fatalf("insights: %d %v", code, b)
	}
	s := data(b)["support"].(map[string]any)
	if s["unanswered"].(float64) < 1 || s["redirected"].(float64) < 1 {
		t.Errorf("insights: %v", s)
	}
	for _, u := range s["unknown"].([]any) {
		if strings.Contains(u.(map[string]any)["key"].(string), "@") {
			t.Errorf("stored an email address: %v", u)
		}
	}
}

func TestSupportChatSwitchedOff(t *testing.T) {
	r, _ := supportRouter(false)
	if code, b := call(t, r, http.MethodGet, "/api/v1/support/config", nil); code != http.StatusOK || data(b)["enabled"] != false {
		t.Errorf("config: %d %v", code, b)
	}
	if code, _ := call(t, r, http.MethodPost, "/api/v1/support/chat", map[string]any{"message": "hello"}); code != http.StatusNotFound {
		t.Errorf("chat while off: %d", code)
	}
}

func TestHumanRequestsReportsAndStatus(t *testing.T) {
	r, _ := supportRouter(true)
	low := strings.ToLower(letterSuffix())

	// Talk to a human: needs a way to reply.
	if code, _ := call(t, r, http.MethodPost, "/api/v1/support/requests", map[string]any{
		"kind": "help", "category": "QUOTATION", "name": "A", "message": "Where is my quotation?"}); code != http.StatusUnprocessableEntity {
		t.Errorf("request without contact: %d", code)
	}
	code, b := call(t, r, http.MethodPost, "/api/v1/support/requests", map[string]any{
		"kind": "help", "category": "QUOTATION", "name": "Help " + low, "email": "help-" + low + "@example.com",
		"preferredChannel": "email", "message": "Where is my quotation?", "summary": "Customer asked: how do I track my enquiry?"})
	if code != http.StatusCreated || !strings.HasPrefix(data(b)["reference"].(string), "SR-") {
		t.Fatalf("help request: %d %v", code, b)
	}
	code, b = call(t, r, http.MethodPost, "/api/v1/support/requests", map[string]any{
		"kind": "report", "reportType": "suspected_counterfeit", "name": "Rep " + low, "phone": "+44 7700 900123",
		"message": "The hologram on the pack looks wrong.", "productSlug": "some-product"})
	if code != http.StatusCreated {
		t.Fatalf("report: %d %v", code, b)
	}
	// Staff see both and move the report along.
	code, b = call(t, r, http.MethodGet, "/admin/support/requests?kind=report", nil)
	if code != http.StatusOK {
		t.Fatalf("list: %d %v", code, b)
	}
	var reportID string
	for _, q := range b["data"].([]any) {
		m := q.(map[string]any)
		if m["name"] == "Rep "+low {
			reportID = m["id"].(string)
			if m["category"] != "AUTHENTICITY_REPORT" || m["reportType"] != "suspected_counterfeit" || m["subject"] != "Suspected counterfeit" {
				t.Errorf("report stored as %v", m)
			}
		}
	}
	if reportID == "" {
		t.Fatal("report not listed")
	}
	if code, b := call(t, r, http.MethodPut, "/admin/support/requests/"+reportID, map[string]any{
		"status": "RESOLVED", "staffNotes": "Asked supplier for batch details", "resolution": "Supplier confirmed batch"}); code != http.StatusNoContent {
		t.Errorf("update: %d %v", code, b)
	}

	// Enquiry status: only with the matching email or phone number.
	email := "status-" + low + "@example.com"
	code, b = call(t, r, http.MethodPost, "/api/v1/enquiries/quote", map[string]any{
		"name": "Status Buyer", "email": email, "mobile": "+61 412 345 678", "countryCode": "AU",
		"requests": []any{map[string]any{"text": "Dolo 650", "qty": 2}}})
	if code != http.StatusCreated {
		t.Fatalf("quote: %d %v", code, b)
	}
	ref := data(b)["reference"].(string)
	check := func(reference, contact string) (int, map[string]any) {
		return call(t, r, http.MethodPost, "/api/v1/support/enquiry-status", map[string]any{"reference": reference, "contact": contact})
	}
	for _, c := range []string{"someone-else@example.com", "+61 400 000 000", "12345"} {
		if code, _ := check(ref, c); code == http.StatusOK {
			t.Errorf("status shown for contact %q", c)
		}
	}
	for _, c := range []string{strings.ToUpper(email), "0412 345 678", "+61412345678"} {
		code, b := check(strings.ToLower(ref), c)
		if code != http.StatusOK || data(b)["stage"] != "received" || data(b)["items"].(float64) != 1 {
			t.Errorf("status with %q: %d %v", c, code, b)
		}
	}
}

func TestMatchCorrectionsAreReviewedNotApplied(t *testing.T) {
	r, repo := supportRouter(true)
	repo.LogMatch(context.Background(), tenancy.DefaultBusinessID, "voice", "dolo 650", "none", "", 0)
	if code, b := call(t, r, http.MethodPost, "/admin/support/corrections", map[string]any{
		"query": "dolo 650", "expected": "Should suggest paracetamol 650 products as possible matches"}); code != http.StatusNoContent {
		t.Fatalf("correction: %d %v", code, b)
	}
	code, b := call(t, r, http.MethodGet, "/admin/support/insights", nil)
	if code != http.StatusOK {
		t.Fatal(code)
	}
	acc := data(b)["accuracy"].(map[string]any)
	if acc["names"].(float64) < 1 || acc["corrections"].(float64) < 1 {
		t.Errorf("accuracy: %v", acc)
	}
}
