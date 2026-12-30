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

// "Enquire on WhatsApp" needs a name and phone number, stores them as an
// enquiry with a reference and returns a wa.me link with the ready message, prescription medicines
// included, controlled ones too (flagged for staff). Add to quote asks for a
// an Indian address for controlled medicines.
func TestDirectWhatsAppEnquiry(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := enquiries.NewHandlers(enquiryRepo).WithWhatsApp("919800000001", "OneTrueDose").WithQuoteContacts("quotes@example.com", "")
	h.RegisterPublic(r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo)))

	sfx := randomSuffix()
	insertProduct(t, "WA Syrup "+sfx, "WA-OTC-"+sfx, "wa-syrup-"+sfx, 1000, 1200, false)
	insertProduct(t, "WA Rx "+sfx, "WA-RX-"+sfx, "wa-rx-"+sfx, 1000, 1200, true)
	ctrl := insertProduct(t, "WA Ctrl "+sfx, "WA-CT-"+sfx, "wa-ctrl-"+sfx, 1000, 1200, true)
	if _, err := pool.Exec(context.Background(), `UPDATE products SET is_controlled_substance = TRUE WHERE id = $1`, ctrl); err != nil {
		t.Fatal(err)
	}

	enquire := func(slug, name, country, mobile string) (int, map[string]any) {
		return call(t, r, http.MethodPost, "/api/v1/enquiries/whatsapp", map[string]any{"slug": slug, "name": name, "countryCode": country, "mobile": mobile})
	}
	// Nobody is stored without a name and a usable number.
	for _, bad := range [][3]string{{"", "IN", "9876543210"}, {"  ", "IN", "9876543210"}, {"A", "IN", ""}, {"A", "IN", "12345"}, {"A", "", "9876543210"}, {"A", "GB", "07700 900123"}} {
		if code, _ := enquire("wa-syrup-"+sfx, bad[0], bad[1], bad[2]); code != http.StatusUnprocessableEntity {
			t.Errorf("incomplete details %v: %d, want 422", bad, code)
		}
	}
	code, body := enquire("wa-syrup-"+sfx, "Asha Buyer", "IN", "98765 43210")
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
	// The message is the name and the reference, never the product.
	if text != "Hello OneTrueDose, my name is Asha Buyer. I have sent an enquiry on your website. My reference is "+ref+". Please tell me the next step." {
		t.Fatalf("message: %q", text)
	}
	var stored int
	if err := pool.QueryRow(context.Background(), `
		SELECT count(*) FROM enquiries WHERE business_id = $1 AND intent = 'whatsapp enquiry'
		   AND message LIKE '%' || $2 || '%' AND $3 = ANY(products_discussed)`,
		tenancy.DefaultBusinessID, ref, "WA Syrup "+sfx).Scan(&stored); err != nil || stored != 1 {
		t.Fatalf("enquiry not stored: %d %v", stored, err)
	}

	if !strings.Contains(text, "my name is Asha Buyer") {
		t.Errorf("message does not say who is asking: %q", text)
	}
	if code, body := enquire("wa-syrup-"+sfx, "Ben Buyer", "gb", "+44 7700 900123"); code != http.StatusCreated {
		t.Fatalf("UK buyer: %d %v", code, body)
	}
	for _, want := range [][3]string{{"Asha Buyer", "9876543210", "IN"}, {"Ben Buyer", "447700900123", "GB"}} {
		var n int
		if err := pool.QueryRow(context.Background(), `SELECT count(*) FROM enquiries WHERE contact_name = $1 AND contact_mobile = $2 AND country_code = $3 AND $4 = ANY(products_discussed)`,
			want[0], want[1], want[2], "WA Syrup "+sfx).Scan(&n); err != nil || n != 1 {
			t.Errorf("contact %v stored %d times (%v)", want, n, err)
		}
	}

	// Prescription medicine: same flow; the supplier checks on WhatsApp.
	code, body = enquire("wa-rx-"+sfx, "Asha Buyer", "IN", "98765 43210")
	if code != http.StatusCreated {
		t.Fatalf("prescription medicine: %d %v", code, body)
	}
	rxData := body["data"].(map[string]any)
	ru, _ := url.Parse(rxData["whatsappLink"].(string))
	if rt := ru.Query().Get("text"); strings.Contains(rt, "WA Rx") || !strings.Contains(rt, rxData["reference"].(string)) {
		t.Fatalf("prescription message: %q", rt)
	}
	// Controlled medicine: same flow; the stored enquiry flags it.
	if code, body := enquire("wa-ctrl-"+sfx, "Asha Buyer", "IN", "98765 43210"); code != http.StatusCreated {
		t.Errorf("controlled medicine: %d %v, want 201", code, body)
	}
	var flagged int
	_ = pool.QueryRow(context.Background(), `SELECT count(*) FROM enquiries WHERE $1 = ANY(products_discussed) AND message LIKE '%Controlled medicine: check%'`, "WA Ctrl "+sfx).Scan(&flagged)
	if flagged != 1 {
		t.Errorf("controlled WhatsApp enquiry not flagged for staff: %d", flagged)
	}
	if code, _ := enquire("no-such-"+sfx, "Asha Buyer", "IN", "98765 43210"); code != http.StatusUnprocessableEntity {
		t.Errorf("unknown product: %d, want 422", code)
	}

	// Add to quote works for controlled medicines too, but only from India;
	// no licence number is asked for.
	quote := func(country string) (int, map[string]any) {
		mobile := "9876543210"
		if country != "IN" {
			mobile = "+447700900123"
		}
		return call(t, r, http.MethodPost, "/api/v1/enquiries/quote", map[string]any{
			"name": "Ctrl Test " + sfx, "email": "ctrl@example.com", "mobile": mobile, "countryCode": country,
			"items": []map[string]any{{"slug": "wa-ctrl-" + sfx, "qty": 10}}})
	}
	if code, body := quote("GB"); code != http.StatusForbidden {
		t.Errorf("controlled quote from abroad: %d %v, want 403", code, body)
	}
	code, body = quote("IN")
	if code != http.StatusCreated {
		t.Fatalf("controlled quote from India: %d %v", code, body)
	}
	cu, _ := url.Parse(body["data"].(map[string]any)["whatsappLink"].(string))
	if ct := cu.Query().Get("text"); strings.Contains(ct, "WA Ctrl") || !strings.Contains(ct, body["data"].(map[string]any)["reference"].(string)) {
		t.Errorf("controlled quote message: %q", ct)
	}
	// The same list can go by email or text message (iMessage); the text
	// number falls back to the WhatsApp number.
	links := body["data"].(map[string]any)
	if em, _ := links["emailLink"].(string); !strings.HasPrefix(em, "mailto:quotes@example.com?subject=Quote%20request%20") ||
		!strings.Contains(em, "WA%20Ctrl%20") {
		t.Errorf("email link: %q", em)
	}
	if sm, _ := links["smsLink"].(string); !strings.HasPrefix(sm, "sms:+919800000001?&body=") || !strings.Contains(sm, "WA%20Ctrl%20") {
		t.Errorf("text message link: %q", sm)
	}
	code, body = call(t, r, http.MethodPost, "/api/v1/enquiries/quote", map[string]any{
		"name": "Ctrl Test " + sfx, "email": "ctrl@example.com", "mobile": "9876543210", "countryCode": "IN", "channel": "fax",
		"items": []map[string]any{{"slug": "wa-ctrl-" + sfx, "qty": 1}}})
	if code != http.StatusUnprocessableEntity && code != http.StatusBadRequest {
		t.Errorf("unknown channel: %d %v, want 4xx", code, body)
	}
	var viaWA int
	_ = pool.QueryRow(context.Background(), `SELECT count(*) FROM enquiries WHERE contact_name = $1 AND message LIKE '%Sent by: WhatsApp%'`,
		"Ctrl Test "+sfx).Scan(&viaWA)
	if viaWA != 1 {
		t.Errorf("channel not recorded on the request: %d", viaWA)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `DELETE FROM enquiries WHERE contact_name = $1`, "Ctrl Test "+sfx)
	})
}
