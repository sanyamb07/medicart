package integration_test

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/enquiries"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// A quote list may hold medicines not in the catalogue; they are stored and
// passed on as written. Staff then move the enquiry through the quote
// workflow: each step is time-stamped, a sale is recorded only when set,
// and every status change is logged with who made it.
func TestEnquiryOutcomes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := enquiries.NewHandlers(enquiryRepo).WithWhatsApp("919800000001", "OneTrueDose")
	api := r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo))
	h.RegisterPublic(api)
	admin := api.Group("/admin", func(c *gin.Context) { c.Set(httpx.CtxUserID, staffUserID); c.Next() })
	h.Register(admin)

	sfx := randomSuffix()
	insertProduct(t, "OUT Tab "+sfx, "OUT-"+sfx, "out-tab-"+sfx, 1000, 1200, false)
	quote := func(body map[string]any) (int, map[string]any) {
		base := map[string]any{"name": "Out Buyer " + sfx, "email": "out" + sfx + "@example.com", "mobile": "+44 7700 900123", "countryCode": "GB", "channel": "whatsapp"}
		for k, v := range body {
			base[k] = v
		}
		return call(t, r, http.MethodPost, "/api/v1/enquiries/quote", base)
	}

	// An empty list is refused; a list of by-name requests alone is fine.
	if code, b := quote(map[string]any{"items": []any{}}); code != http.StatusUnprocessableEntity {
		t.Fatalf("empty list: %d %v", code, b)
	}
	code, b := quote(map[string]any{
		"items":    []any{map[string]any{"slug": "out-tab-" + sfx, "qty": 20}},
		"requests": []any{map[string]any{"text": "Crocin " + sfx, "qty": 2}, map[string]any{"text": "  ", "qty": 1}},
		"source":   "ai_voice",
	})
	if code != http.StatusCreated {
		t.Fatalf("quote: %d %v", code, b)
	}
	ref := b["data"].(map[string]any)["reference"].(string)

	// The admin list finds it by reference, source and country.
	code, b = call(t, r, http.MethodGet, "/api/v1/admin/enquiries?q="+ref+"&source=ai_voice&country=GB", nil)
	rows, _ := b["data"].([]any)
	if code != http.StatusOK || len(rows) != 1 {
		t.Fatalf("list by reference: %d %v", code, b)
	}
	row := rows[0].(map[string]any)
	id := row["id"].(string)
	req, _ := row["requestedItems"].([]any)
	if row["status"] != "NEW" || row["inputSource"] != "ai_voice" || len(req) != 1 || req[0] != "Crocin "+sfx+" x 2" {
		t.Fatalf("stored enquiry: %v", row)
	}
	if code, b = call(t, r, http.MethodGet, "/api/v1/admin/enquiries?q="+ref+"&source=search", nil); len(b["data"].([]any)) != 0 {
		t.Fatalf("source filter let it through: %v", b)
	}

	update := func(body map[string]any) (int, map[string]any) {
		code, b := call(t, r, http.MethodPut, "/api/v1/admin/enquiries/"+id, body)
		d, _ := b["data"].(map[string]any)
		return code, d
	}
	// Bad input is refused.
	for _, bad := range []map[string]any{{"status": "CONVERTED"}, {"status": "QUOTE_SENT", "quoteAmount": 10}, {"status": "QUOTE_SENT", "quoteAmount": -1, "quoteCurrency": "GBP"}} {
		if code, _ := update(bad); code != http.StatusUnprocessableEntity {
			t.Errorf("update %v: %d, want 422", bad, code)
		}
	}
	// Quote sent: reviewed and quoted are stamped; not a sale.
	code, d := update(map[string]any{"status": "QUOTE_SENT", "quoteAmount": 120.5, "quoteCurrency": "gbp"})
	if code != http.StatusOK || d["reviewedAt"] == nil || d["quotedAt"] == nil || d["wonAt"] != nil || d["closedAt"] != nil ||
		d["quoteAmount"] != 120.5 || d["quoteCurrency"] != "GBP" {
		t.Fatalf("quote sent: %d %v", code, d)
	}
	quotedAt := d["quotedAt"]
	// Won: a sale, closed; the quote time is kept.
	code, d = update(map[string]any{"status": "WON", "quoteAmount": 120.5, "quoteCurrency": "GBP"})
	if code != http.StatusOK || d["wonAt"] == nil || d["closedAt"] == nil || d["quotedAt"] != quotedAt {
		t.Fatalf("won: %d %v", code, d)
	}
	// Lost with a reason: no longer a sale.
	code, d = update(map[string]any{"status": "LOST", "lostReason": "Price too high"})
	if code != http.StatusOK || d["wonAt"] != nil || d["closedAt"] == nil || d["lostReason"] != "Price too high" || d["quoteAmount"] != nil {
		t.Fatalf("lost: %d %v", code, d)
	}
	// Back to review: open again, quote and reason cleared.
	code, d = update(map[string]any{"status": "UNDER_REVIEW", "lostReason": "ignored"})
	if code != http.StatusOK || d["closedAt"] != nil || d["quotedAt"] != nil || d["lostReason"] != nil || d["reviewedAt"] == nil {
		t.Fatalf("reopened: %d %v", code, d)
	}

	// Every change is in the history, with who made it.
	code, b = call(t, r, http.MethodGet, "/api/v1/admin/enquiries/"+id+"/events", nil)
	evs, _ := b["data"].([]any)
	want := [][2]any{{"NEW", "QUOTE_SENT"}, {"QUOTE_SENT", "WON"}, {"WON", "LOST"}, {"LOST", "UNDER_REVIEW"}}
	if code != http.StatusOK || len(evs) != len(want) {
		t.Fatalf("events: %d %v", code, b)
	}
	for i, w := range want {
		e := evs[i].(map[string]any)
		if e["fromStatus"] != w[0] || e["toStatus"] != w[1] || e["changedBy"] != "teststaff@example.com" {
			t.Errorf("event %d = %v, want %v by teststaff", i, e, w)
		}
	}

	// Someone else's (or no) enquiry: not found.
	if code, _ := update(map[string]any{"status": "WON"}); code != http.StatusOK {
		t.Fatalf("sanity: %d", code)
	}
	if code, _ := call(t, r, http.MethodPut, "/api/v1/admin/enquiries/00000000-0000-0000-0000-000000000000", map[string]any{"status": "WON"}); code != http.StatusNotFound {
		t.Errorf("unknown enquiry: %d, want 404", code)
	}
	// Insights count the enquiry without exposing who sent it.
	code, b = call(t, r, http.MethodGet, "/api/v1/admin/enquiries-insights", nil)
	in, _ := b["data"].(map[string]any)
	if code != http.StatusOK || in["total"].(float64) < 1 {
		t.Fatalf("insights: %d %v", code, b)
	}
	foundUnmet := false
	for _, u := range in["unmet"].([]any) {
		d := u.(map[string]any)
		if d["name"] == "CROCIN "+strings.ToUpper(sfx) && d["qty"] == 2.0 && d["enquiries"] == 1.0 {
			foundUnmet = true
		}
	}
	if !foundUnmet {
		t.Errorf("unmet demand lacks Crocin x2: %v", in["unmet"])
	}
	if f := in["funnel"].(map[string]any); f["won"].(float64) < 1 || f["quoteSent"].(float64) < 1 {
		t.Errorf("funnel: %v", f)
	}
	if strings.Contains(fmt.Sprint(in), "out"+sfx+"@example.com") || strings.Contains(fmt.Sprint(in), "Out Buyer") {
		t.Error("insights expose contact details")
	}
	if code, _ := call(t, r, http.MethodGet, "/api/v1/admin/enquiries-insights?from=2026-12-31&to=2026-01-01", nil); code != http.StatusUnprocessableEntity {
		t.Errorf("reversed period: %d, want 422", code)
	}

	var events int
	if err := pool.QueryRow(context.Background(), `SELECT count(*) FROM enquiry_status_events WHERE enquiry_id = $1`, id).Scan(&events); err != nil || events != 5 {
		t.Errorf("events stored = %d (%v), want 5", events, err)
	}
}
