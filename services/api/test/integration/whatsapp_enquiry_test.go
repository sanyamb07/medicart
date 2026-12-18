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
// returns a wa.me link with the ready message. Prescription medicines need a
// licensed buyer and licence number; controlled medicines are not quoted.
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

	// Prescription medicine: a licensed business with a licence number only.
	rx := "/api/v1/enquiries/whatsapp"
	if code, body := call(t, r, http.MethodPost, rx, map[string]any{"slug": "wa-rx-" + sfx}); code != http.StatusForbidden {
		t.Errorf("prescription, no buyer: %d %v, want 403", code, body)
	}
	if code, body := call(t, r, http.MethodPost, rx, map[string]any{"slug": "wa-rx-" + sfx, "buyerType": "INDIVIDUAL", "licenceNumber": "MH-20B-12345"}); code != http.StatusForbidden {
		t.Errorf("prescription, individual: %d %v, want 403", code, body)
	}
	if code, body := call(t, r, http.MethodPost, rx, map[string]any{"slug": "wa-rx-" + sfx, "buyerType": "PHARMACY", "licenceNumber": "abc"}); code != http.StatusUnprocessableEntity {
		t.Errorf("prescription, bad licence: %d %v, want 422", code, body)
	}
	code, body = call(t, r, http.MethodPost, rx, map[string]any{"slug": "wa-rx-" + sfx, "buyerType": "PHARMACY", "licenceNumber": "MH-20B-12345"})
	if code != http.StatusCreated {
		t.Fatalf("prescription, licensed pharmacy: %d %v", code, body)
	}
	rxData := body["data"].(map[string]any)
	ru, _ := url.Parse(rxData["whatsappLink"].(string))
	if rt := ru.Query().Get("text"); !strings.Contains(rt, "I am a pharmacy / chemist, drug licence no. MH-20B-12345") || !strings.Contains(rt, rxData["reference"].(string)) {
		t.Fatalf("prescription message: %q", rt)
	}
	var note string
	if err := pool.QueryRow(context.Background(), `SELECT message FROM enquiries WHERE message LIKE '%' || $1 || '%'`, rxData["reference"]).Scan(&note); err != nil ||
		!strings.Contains(note, "MH-20B-12345") || !strings.Contains(note, "Check this licence") {
		t.Fatalf("prescription enquiry note: %q %v", note, err)
	}
	if code, body := call(t, r, http.MethodPost, "/api/v1/enquiries/whatsapp", map[string]any{"slug": "wa-ctrl-" + sfx}); code != http.StatusForbidden {
		t.Errorf("controlled medicine: %d %v, want 403", code, body)
	}
	if code, _ := call(t, r, http.MethodPost, "/api/v1/enquiries/whatsapp", map[string]any{"slug": "no-such-" + sfx}); code != http.StatusUnprocessableEntity {
		t.Errorf("unknown product: %d, want 422", code)
	}
}
