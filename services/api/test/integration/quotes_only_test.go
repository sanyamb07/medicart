package integration_test

import (
	"context"
	"net/http"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/catalog"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/orderpolicy"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// With ordering off (FEATURE_ORDERING_ENABLED=false) the storefront is a
// quote marketplace: products carry no price, discount or stock, none is
// orderable even if it is on ORDERING_ALLOWED_SKUS, and prices cannot be used
// to sort or filter the listing.
func TestQuotesOnlyHidesSellingDetails(t *testing.T) {
	ctx := context.Background()
	const sku = "QO-LISTED-1"
	id := insertProduct(t, "Quote Only Tablet", sku, "quote-only-tablet", 1000, 1200, false)
	insertBatch(t, id, 5, 400)

	repo := catalog.NewRepo(pool)
	repo.SetOrderPolicy(orderpolicy.New([]string{sku}))

	// Ordering on: the product is sold, so it has a price and stock.
	p, err := repo.GetBySlugForBusiness(ctx, tenancy.DefaultBusinessID, "quote-only-tablet")
	if err != nil {
		t.Fatal(err)
	}
	if !p.Orderable || p.PricePaise == 0 || p.AvailableQty == 0 {
		t.Fatalf("ordering on: want orderable with price and stock, got %+v", p)
	}

	repo.SetQuotesOnly(true)
	p, err = repo.GetBySlugForBusiness(ctx, tenancy.DefaultBusinessID, "quote-only-tablet")
	if err != nil {
		t.Fatal(err)
	}
	if p.Orderable || p.PricePaise != 0 || p.MRPPaise != 0 || p.DiscountPercent != 0 ||
		p.InStock || p.AvailableQty != 0 || p.MaxQtyPerOrder != 0 {
		t.Fatalf("quotes only: selling details leaked: %+v", p)
	}
	if !p.Quotable {
		t.Fatal("quotes only: product must still be quotable")
	}

	list, _, err := repo.ListForBusiness(ctx, tenancy.DefaultBusinessID, catalog.ListFilter{Query: "Quote Only Tablet", Sort: "price_desc", MinPaise: 1})
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, lp := range list {
		if lp.PricePaise != 0 || lp.MRPPaise != 0 || lp.Orderable || lp.InStock {
			t.Fatalf("quotes only: listing leaked selling details: %+v", lp)
		}
		found = found || lp.ID == id
	}
	if !found {
		t.Fatal("quotes only: price filter must be ignored, product missing from listing")
	}

	orderable, total, err := repo.ListForBusiness(ctx, tenancy.DefaultBusinessID, catalog.ListFilter{OrderableOnly: true})
	if err != nil || len(orderable) != 0 || total != 0 {
		t.Fatalf("quotes only: orderable listing must be empty, got %d (%d) %v", len(orderable), total, err)
	}
}

// Wishlist and recently viewed ask for many products at once: they come back
// in the order asked for, unknown addresses are left out, and a page past the
// end still reports how many products matched.
func TestListBySlugsAndTotals(t *testing.T) {
	ctx := context.Background()
	insertProduct(t, "Batch Alpha Tablet", "BATCH-A", "batch-alpha-tablet", 1000, 1200, false)
	insertProduct(t, "Batch Beta Tablet", "BATCH-B", "batch-beta-tablet", 1000, 1200, false)
	repo := catalog.NewRepo(pool)

	list, total, err := repo.ListForBusiness(ctx, tenancy.DefaultBusinessID,
		catalog.ListFilter{Slugs: []string{"batch-beta-tablet", "no-such-product", "batch-alpha-tablet"}, PageSize: 100})
	if err != nil {
		t.Fatal(err)
	}
	if total != 2 || len(list) != 2 || list[0].Slug != "batch-beta-tablet" || list[1].Slug != "batch-alpha-tablet" {
		t.Fatalf("got %d of %d: %+v", len(list), total, list)
	}

	list, total, err = repo.ListForBusiness(ctx, tenancy.DefaultBusinessID, catalog.ListFilter{Query: "batch alpha", Page: 50})
	if err != nil || len(list) != 0 || total < 1 {
		t.Fatalf("past the last page: %d rows, total %d, %v", len(list), total, err)
	}
}

// A wishlist remembers slugs; a product renamed since must still come back,
// in its place, saying which slug was asked for so the browser can update it.
func TestListBySlugsFollowsRenames(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	g := r.Group("/", func(c *gin.Context) { httpx.SetBusinessID(c, tenancy.DefaultBusinessID) })
	catalog.NewHandlers(catalogRepo).Register(g)
	x := randomSuffix()
	insertProduct(t, "Slug Kept "+x, "T-SK-"+x, "kept-"+x, 1000, 1200, false)
	moved := insertProduct(t, "Slug Moved "+x, "T-SM-"+x, "was-"+x, 1000, 1200, false)
	exec(t, `UPDATE products SET slug = $2 WHERE id = $1`, moved, "now-"+x)

	code, body := call(t, r, http.MethodGet, "/products?slugs=was-"+x+",nothing-"+x+",kept-"+x, nil)
	if code != 200 {
		t.Fatalf("status %d: %v", code, body)
	}
	list := body["data"].([]any)
	if len(list) != 2 {
		t.Fatalf("want the renamed and the kept product, got %v", list)
	}
	first, second := list[0].(map[string]any), list[1].(map[string]any)
	if first["slug"] != "now-"+x || first["renamedFrom"] != "was-"+x {
		t.Errorf("renamed product: slug %v, renamedFrom %v", first["slug"], first["renamedFrom"])
	}
	if second["slug"] != "kept-"+x || second["renamedFrom"] != nil {
		t.Errorf("kept product: slug %v, renamedFrom %v", second["slug"], second["renamedFrom"])
	}
	// Asking with the current slug needs no lookup and carries no renamedFrom.
	_, body = call(t, r, http.MethodGet, "/products?slugs=now-"+x, nil)
	if l := body["data"].([]any); len(l) != 1 || l[0].(map[string]any)["renamedFrom"] != nil {
		t.Errorf("current slug: %v", l)
	}
}
