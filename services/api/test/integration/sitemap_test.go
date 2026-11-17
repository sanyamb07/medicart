package integration_test

import (
	"context"
	"strings"
	"testing"

	"github.com/sanyam/medicart/services/api/internal/seo"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

func TestSitemapListsOnlySellableProducts(t *testing.T) {
	ctx := context.Background()
	sellable := "sm-ok-" + randomSuffix()
	insertProduct(t, "Sitemap OK", "T-SM1-"+randomSuffix(), sellable, 1000, 1200, false)
	inactive := "sm-off-" + randomSuffix()
	id := insertProduct(t, "Sitemap Off", "T-SM2-"+randomSuffix(), inactive, 1000, 1200, false)
	_, _ = pool.Exec(ctx, `UPDATE products SET is_active = FALSE WHERE id = $1`, id)
	ineligible := "sm-inel-" + randomSuffix()
	id2 := insertProduct(t, "Sitemap Inel", "T-SM3-"+randomSuffix(), ineligible, 1000, 1200, false)
	_, _ = pool.Exec(ctx, `UPDATE product_market_listings SET status = 'NOT_ELIGIBLE', eligibility_basis = 'x' WHERE product_id = $1`, id2)

	b, err := seo.Build(ctx, pool, "https://example.test/", tenancy.DefaultBusinessID)
	if err != nil {
		t.Fatal(err)
	}
	s := string(b)
	if !strings.HasPrefix(s, "<?xml") || !strings.Contains(s, "<loc>https://example.test/products/"+sellable+"</loc>") {
		t.Fatalf("sellable product missing:\n%.500s", s)
	}
	for _, bad := range []string{inactive, ineligible, "/cart", "/account", "/admin", "/checkout"} {
		if strings.Contains(s, bad) {
			t.Errorf("sitemap contains %q", bad)
		}
	}
}
