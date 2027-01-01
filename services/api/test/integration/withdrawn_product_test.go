package integration_test

import (
	"context"
	"net/http"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/catalog"
	"github.com/sanyam/medicart/services/api/internal/enquiries"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// A withdrawn product (is_active = FALSE) keeps its record but is refused by
// every enquiry route and is not in the public catalogue. Its neighbours and
// general enquiries carry on, and switching it back on restores it.
func TestWithdrawnProductCannotBeSeenOrRequested(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ctx := context.Background()
	r := gin.New()
	h := enquiries.NewHandlers(enquiryRepo).WithWhatsApp("919800000001", "OneTrueDose")
	h.RegisterPublic(r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo)))

	sfx := randomSuffix()
	gone, kept := "wd-gone-"+sfx, "wd-kept-"+sfx
	goneID := insertProduct(t, "WD Gone "+sfx, "WD-G-"+sfx, gone, 1000, 1200, true)
	insertProduct(t, "WD Kept "+sfx, "WD-K-"+sfx, kept, 1000, 1200, true)
	contact := "WD Buyer " + sfx
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `DELETE FROM enquiries WHERE contact_name = $1 OR $2 = ANY(products_discussed) OR $3 = ANY(products_discussed)`,
			contact, "WD Gone "+sfx, "WD Kept "+sfx)
	})

	routes := map[string]func(slug string) int{
		"enquiry form": func(s string) int {
			c, _ := call(t, r, http.MethodPost, "/api/v1/enquiries", map[string]any{"name": contact, "email": "wd@example.com", "productSlug": s, "message": "Please quote."})
			return c
		},
		"quote": func(s string) int {
			c, _ := call(t, r, http.MethodPost, "/api/v1/enquiries/quote", map[string]any{"name": contact, "email": "wd@example.com", "mobile": "9876543210", "countryCode": "IN",
				"items": []map[string]any{{"slug": s, "qty": 1}}})
			return c
		},
		"whatsapp": func(s string) int {
			c, _ := call(t, r, http.MethodPost, "/api/v1/enquiries/whatsapp", map[string]any{"slug": s, "name": contact, "countryCode": "IN", "mobile": "9876543210"})
			return c
		},
		"price request": func(s string) int {
			c, _ := call(t, r, http.MethodPost, "/api/v1/enquiries/price-request", map[string]any{"slug": s, "contact": "wd@example.com", "countryCode": "IN", "consent": true})
			return c
		},
	}
	expect := func(slug string, want int) {
		t.Helper()
		for name, send := range routes {
			if got := send(slug); got != want {
				t.Errorf("%s for %s: %d, want %d", name, slug, got, want)
			}
		}
	}
	listed := func() int {
		t.Helper()
		items, _, err := catalogRepo.List(ctx, catalog.ListFilter{Query: "WD Gone " + sfx, Page: 1, PageSize: 20})
		if err != nil {
			t.Fatal(err)
		}
		n := 0
		for _, p := range items {
			if p.Slug == gone {
				n++
			}
		}
		return n
	}

	expect(gone, http.StatusCreated)
	if listed() != 1 {
		t.Fatal("product should be listed before it is withdrawn")
	}
	if err := catalogRepo.AdminSetActive(ctx, goneID, false); err != nil {
		t.Fatal(err)
	}
	var before int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM enquiries WHERE $1 = ANY(products_discussed)`, "WD Gone "+sfx).Scan(&before)
	expect(gone, http.StatusUnprocessableEntity)
	var after int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM enquiries WHERE $1 = ANY(products_discussed)`, "WD Gone "+sfx).Scan(&after)
	if after != before {
		t.Errorf("a refused enquiry was stored: %d, want %d", after, before)
	}
	if listed() != 0 {
		t.Error("withdrawn product is still in the public list")
	}
	if _, err := catalogRepo.GetBySlug(ctx, gone); err == nil {
		t.Error("withdrawn product page data is still served")
	}
	if _, err := catalogRepo.GetByIDAdmin(ctx, goneID); err != nil {
		t.Errorf("staff must still see the record: %v", err)
	}
	expect(kept, http.StatusCreated)
	if c, _ := call(t, r, http.MethodPost, "/api/v1/enquiries", map[string]any{"name": contact, "email": "wd@example.com", "message": "General question."}); c != http.StatusCreated {
		t.Errorf("general enquiry: %d", c)
	}
	if err := catalogRepo.AdminSetActive(ctx, goneID, true); err != nil {
		t.Fatal(err)
	}
	expect(gone, http.StatusCreated)
}
