package integration_test

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/enquiries"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// The short box on a medicine page: one contact, a country and permission.
func TestPriceRequest(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	enquiries.NewHandlers(enquiryRepo).RegisterPublic(r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo)))
	sfx := randomSuffix()
	name, slug := "Price Syrup "+sfx, "price-syrup-"+sfx
	insertProduct(t, name, "PR-"+sfx, slug, 1000, 1200, false)

	send := func(slug, contact, country string, consent bool, website string) (int, map[string]any) {
		return call(t, r, http.MethodPost, "/api/v1/enquiries/price-request", map[string]any{
			"slug": slug, "contact": contact, "countryCode": country, "consent": consent, "website": website})
	}
	count := func() (n int) {
		if err := pool.QueryRow(context.Background(), `SELECT count(*) FROM enquiries WHERE $1 = ANY(products_discussed)`, name).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	mail := "buyer-" + strings.ToLower(sfx) + "@example.com"
	for _, bad := range []struct {
		slug, contact, country string
		consent                bool
	}{
		{slug, mail, "IT", false},
		{slug, "", "IT", true},
		{slug, "someone", "IT", true},
		{slug, "a@b", "IT", true},
		{slug, "Eve <eve@example.com>", "IT", true},
		{slug, "a@example.com, b@example.com", "IT", true},
		{slug, "07700 900123", "GB", true},
		{slug, "12345", "IN", true},
		{slug, mail, "", true},
		{"no-such-product-" + sfx, mail, "IT", true},
	} {
		if code, b := send(bad.slug, bad.contact, bad.country, bad.consent, ""); code != http.StatusUnprocessableEntity {
			t.Errorf("%+v: %d %v, want 422", bad, code, b)
		}
	}
	if code, _ := send(slug, mail, "IT", true, "http://spam.example"); code != http.StatusCreated {
		t.Errorf("honeypot: %d", code)
	}
	if n := count(); n != 0 {
		t.Fatalf("%d enquiries stored from refused requests", n)
	}

	for _, ok := range []struct{ contact, country, email, mobile, noted string }{
		{mail, "it", mail, "", "licensed business"},
		{"+44 7700 900123", "GB", "", "447700900123", "licensed business"},
		{"98765 43210", "IN", "", "9876543210", "no marketing"},
	} {
		code, b := send(slug, ok.contact, ok.country, true, "")
		if code != http.StatusCreated {
			t.Fatalf("%s: %d %v", ok.contact, code, b)
		}
		ref := b["data"].(map[string]any)["reference"].(string)
		var email, mobile, country, channel, message string
		if err := pool.QueryRow(context.Background(), `SELECT coalesce(contact_email::text, ''), coalesce(contact_mobile, ''), country_code, channel, message
			FROM enquiries WHERE quote_reference = $1 AND intent = 'price request'`, ref).Scan(&email, &mobile, &country, &channel, &message); err != nil {
			t.Fatal(err)
		}
		if email != ok.email || mobile != ok.mobile || country != strings.ToUpper(ok.country) || channel != "WEB_FORM" || !strings.Contains(message, ok.noted) {
			t.Errorf("%s stored as %q %q %q %q %q", ok.contact, email, mobile, country, channel, message)
		}
	}
}
