package integration_test

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/enquiries"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// One tap on "Enquire on WhatsApp" stores an enquiry with a reference and
// returns a wa.me link with the ready message, prescription medicines
// included, controlled ones too (flagged for staff). Add to quote asks for a
// drug licence number and an Indian address for controlled medicines.
func TestDirectWhatsAppEnquiry(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := enquiries.NewHandlers(enquiryRepo).WithWhatsApp("919800000001", "OneTrueDose")
	h.RegisterPublic(r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo)))

	sfx := randomSuffix()
	insertProduct(t, "WA Syrup "+sfx, "WA-OTC-"+sfx, "wa-syrup-"+sfx, 1000, 1200, false)
	insertProduct(t, "WA Rx "+sfx, "WA-RX-"+sfx, "wa-rx-"+sfx, 1000, 1200, true)
	ctrl := insertProduct(t, "WA Ctrl "+sfx, "WA-CT-"+sfx, "wa-ctrl-"+sfx, 1000, 1200, true)
	if _, err := pool.Exec(context.Background(), `UPDATE products SET is_controlled_substance = TRUE WHERE id = $1`, ctrl); err != nil {
		t.Fatal(err)
	}

	code, body := call(t, r, http.MethodPost, "/api/v1/enquiries/whatsapp", map[string]any{"slug": "wa-syrup-" + sfx})
	if code != http.StatusCreated {
		t.Fatalf("otc: %d %v", code, body)
	}
	data := body["data"].(map[string]any)
	ref, link := data["reference"].(string), data["whatsappLink"].(string)
	if !strings.HasPrefix(ref, "QR-") || !strings.HasPrefix(link, "https://wa.me/919800000001?text=") {
		t.Fatalf("bad reply: %v", data)
	}
	u, _ := url.Parse(link)
	text := u.Query().Get("text")
	if !strings.Contains(text, "I am interested in WA Syrup "+sfx) || !strings.Contains(text, "minimum order quantity") || !strings.Contains(text, ref) {
		t.Fatalf("message: %q", text)
	}
	var stored int
	if err := pool.QueryRow(context.Background(), `
		SELECT count(*) FROM enquiries WHERE business_id = $1 AND intent = 'whatsapp enquiry'
		   AND message LIKE '%' || $2 || '%' AND $3 = ANY(products_discussed)`,
		tenancy.DefaultBusinessID, ref, "WA Syrup "+sfx).Scan(&stored); err != nil || stored != 1 {
		t.Fatalf("enquiry not stored: %d %v", stored, err)
	}

	// Prescription medicine: same one-tap flow; the supplier checks on WhatsApp.
	code, body = call(t, r, http.MethodPost, "/api/v1/enquiries/whatsapp", map[string]any{"slug": "wa-rx-" + sfx})
	if code != http.StatusCreated {
		t.Fatalf("prescription medicine: %d %v", code, body)
	}
	rxData := body["data"].(map[string]any)
	ru, _ := url.Parse(rxData["whatsappLink"].(string))
	if rt := ru.Query().Get("text"); !strings.Contains(rt, "I am interested in WA Rx "+sfx) || !strings.Contains(rt, rxData["reference"].(string)) {
		t.Fatalf("prescription message: %q", rt)
	}
	// Controlled medicine: same one-tap flow; the stored enquiry flags it.
	if code, body := call(t, r, http.MethodPost, "/api/v1/enquiries/whatsapp", map[string]any{"slug": "wa-ctrl-" + sfx}); code != http.StatusCreated {
		t.Errorf("controlled medicine: %d %v, want 201", code, body)
	}
	var flagged int
	_ = pool.QueryRow(context.Background(), `SELECT count(*) FROM enquiries WHERE $1 = ANY(products_discussed) AND message LIKE '%Controlled medicine: check%'`, "WA Ctrl "+sfx).Scan(&flagged)
	if flagged != 1 {
		t.Errorf("controlled WhatsApp enquiry not flagged for staff: %d", flagged)
	}
	if code, _ := call(t, r, http.MethodPost, "/api/v1/enquiries/whatsapp", map[string]any{"slug": "no-such-" + sfx}); code != http.StatusUnprocessableEntity {
		t.Errorf("unknown product: %d, want 422", code)
	}

	// Add to quote works for controlled medicines too, but only from India
	// with a drug licence number.
	quote := func(country, licence string) (int, map[string]any) {
		return call(t, r, http.MethodPost, "/api/v1/enquiries/quote", map[string]any{
			"name": "Ctrl Test " + sfx, "email": "ctrl@example.com", "mobile": "9876543210", "countryCode": country,
			"licenceNumber": licence, "items": []map[string]any{{"slug": "wa-ctrl-" + sfx, "qty": 10}}})
	}
	if code, body := quote("IN", ""); code != http.StatusUnprocessableEntity {
		t.Errorf("controlled quote without licence: %d %v, want 422", code, body)
	}
	if code, body := quote("GB", "GB-12345"); code != http.StatusForbidden {
		t.Errorf("controlled quote from abroad: %d %v, want 403", code, body)
	}
	code, body = quote("IN", "MH-20B-12345")
	if code != http.StatusCreated {
		t.Fatalf("controlled quote with licence: %d %v", code, body)
	}
	cu, _ := url.Parse(body["data"].(map[string]any)["whatsappLink"].(string))
	if ct := cu.Query().Get("text"); !strings.Contains(ct, "WA Ctrl "+sfx) || !strings.Contains(ct, "Drug licence no.: MH-20B-12345") {
		t.Errorf("controlled quote message: %q", ct)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `DELETE FROM enquiries WHERE contact_name = $1`, "Ctrl Test "+sfx)
	})
}
