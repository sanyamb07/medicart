package integration_test

import (
	"context"
	"encoding/xml"
	"strings"
	"testing"

	"github.com/sanyam/medicart/services/api/internal/catalog"
	"github.com/sanyam/medicart/services/api/internal/seo"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

func loadURLs(t *testing.T) *seo.URLs {
	t.Helper()
	u, err := seo.Load(context.Background(), pool, "https://example.test/", tenancy.DefaultBusinessID)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func exec(t *testing.T, sql string, args ...any) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), sql, args...); err != nil {
		t.Fatal(err)
	}
}

func TestSitemapListsOnlyIndexableProducts(t *testing.T) {
	sellable := "sm-ok-" + randomSuffix()
	insertProduct(t, "Sitemap OK "+sellable, "T-SM1-"+randomSuffix(), sellable, 1000, 1200, false)
	inactive := "sm-off-" + randomSuffix()
	exec(t, `UPDATE products SET is_active = FALSE WHERE id = $1`,
		insertProduct(t, "Sitemap Off", "T-SM2-"+randomSuffix(), inactive, 1000, 1200, false))
	ineligible := "sm-inel-" + randomSuffix()
	exec(t, `UPDATE product_market_listings SET status = 'NOT_ELIGIBLE', eligibility_basis = 'x' WHERE product_id = $1`,
		insertProduct(t, "Sitemap Inel", "T-SM3-"+randomSuffix(), ineligible, 1000, 1200, false))
	controlled := "sm-ctrl-" + randomSuffix()
	exec(t, `UPDATE products SET is_controlled_substance = TRUE WHERE id = $1`,
		insertProduct(t, "Sitemap Controlled", "T-SM4-"+randomSuffix(), controlled, 1000, 1200, true))
	demo := "sm-demo-" + randomSuffix()
	insertProduct(t, "Sitemap Demo", "MC-SM5-"+randomSuffix(), demo, 1000, 1200, false)
	unit := "sm-unit-" + randomSuffix()
	exec(t, `UPDATE products SET generic_name = 'Levothyroxine', strength = '100MG' WHERE id = $1`,
		insertProduct(t, "Sitemap Unit", "T-SM6-"+randomSuffix(), unit, 1000, 1200, true))
	// The same product listed twice: only the first SKU is in the sitemap.
	dup := randomSuffix()
	insertProduct(t, "Sitemap Dup "+dup, "T-SM7-A"+dup, "sm-dup-a-"+dup, 1000, 1200, false)
	insertProduct(t, "SITEMAP DUP  "+dup, "T-SM7-B"+dup, "sm-dup-b-"+dup, 1000, 1200, false)

	u := loadURLs(t)
	idx, err := u.Index()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(idx), "<loc>https://example.test/sitemaps/products-1.xml</loc>") {
		t.Fatalf("index does not list the product sitemap:\n%s", idx)
	}
	var all strings.Builder
	for _, name := range u.Sitemaps {
		b, err := u.Sitemap(name)
		if err != nil || b == nil {
			t.Fatalf("%s: listed in the index but not served (%v)", name, err)
		}
		if err := xml.Unmarshal(b, new(struct{ XMLName xml.Name })); err != nil {
			t.Fatalf("%s is not valid XML: %v", name, err)
		}
		all.Write(b)
	}
	s := all.String()
	for _, want := range []string{sellable, "sm-dup-a-" + dup} {
		if !strings.Contains(s, "<loc>https://example.test/products/"+want+"</loc>") {
			t.Errorf("%s missing from the sitemap", want)
		}
	}
	for _, bad := range []string{inactive, ineligible, controlled, demo, unit, "sm-dup-b-" + dup, "/cart", "/account", "/admin", "/checkout", "?"} {
		if strings.Contains(strings.ReplaceAll(s, xml.Header, ""), bad) {
			t.Errorf("sitemap contains %q", bad)
		}
	}
	for _, name := range []string{"products-0.xml", "products-99.xml", "products-01.xml", "nope.xml"} {
		if b, _ := u.Sitemap(name); b != nil {
			t.Errorf("%s should not exist", name)
		}
	}
}

func TestProductSEOMatchesSitemap(t *testing.T) {
	ctx := context.Background()
	dup := randomSuffix()
	insertProduct(t, "Seo Dup "+dup, "T-SD-A"+dup, "seo-a-"+dup, 1000, 1200, false)
	second := insertProduct(t, "Seo Dup "+dup, "T-SD-B"+dup, "seo-b-"+dup, 1000, 1200, false)
	p, err := catalogRepo.GetBySlugForBusiness(ctx, tenancy.DefaultBusinessID, "seo-b-"+dup)
	if err != nil {
		t.Fatal(err)
	}
	if !p.SEO.Indexable || p.SEO.CanonicalSlug != "seo-a-"+dup || p.SEO.Title != nil {
		t.Errorf("duplicate: got %+v", *p.SEO)
	}
	// Staff wording is used only once somebody has edited it.
	exec(t, `INSERT INTO product_enrichment (product_id, seo_title, edited_at) VALUES ($1, 'Edited title', now())
	         ON CONFLICT (product_id) DO UPDATE SET seo_title = 'Edited title', edited_at = now()`, second)
	if p, err = catalogRepo.GetBySlugForBusiness(ctx, tenancy.DefaultBusinessID, "seo-b-"+dup); err != nil {
		t.Fatal(err)
	}
	if p.SEO.Title == nil || *p.SEO.Title != "Edited title" {
		t.Errorf("edited title not used: %+v", *p.SEO)
	}
}

func TestSlugChangeRedirects(t *testing.T) {
	ctx := context.Background()
	x := randomSuffix()
	id := insertProduct(t, "Renamed "+x, "T-RN-"+x, "old-"+x, 1000, 1200, false)
	exec(t, `UPDATE products SET slug = $2 WHERE id = $1`, id, "mid-"+x)
	exec(t, `UPDATE products SET slug = $2 WHERE id = $1`, id, "new-"+x)
	for _, old := range []string{"old-" + x, "mid-" + x} {
		if got, err := catalogRepo.CurrentSlug(ctx, old); err != nil || got != "new-"+x {
			t.Errorf("CurrentSlug(%s) = %q, %v", old, got, err)
		}
	}
	found := map[string]string{}
	for _, r := range loadURLs(t).Redirects {
		found[r.From] = r.To
	}
	if found["old-"+x] != "new-"+x || found["mid-"+x] != "new-"+x {
		t.Errorf("redirects must go straight to the current slug: %v", found)
	}
	// Taking the first slug back must not leave it redirecting to itself.
	exec(t, `UPDATE products SET slug = $2 WHERE id = $1`, id, "old-"+x)
	if got, _ := catalogRepo.CurrentSlug(ctx, "old-"+x); got != "" {
		t.Errorf("a live slug still redirects to %q", got)
	}
}

func TestManufacturerPages(t *testing.T) {
	ctx := context.Background()
	x := randomSuffix()
	maker := "Zeta" + x + " Labs"
	slug := "zeta" + strings.ToLower(x) + "-labs"
	add := func(n string) string {
		id := insertProduct(t, "Maker "+n+x, "T-MK"+n+x, "mk-"+n+"-"+x, 1000, 1200, false)
		exec(t, `UPDATE products SET manufacturer_info = $2, dosage_form = 'TABLET', generic_name = 'Testamol' WHERE id = $1`,
			id, "Marketed by "+maker+" Pvt. Ltd.; manufactured by Other Co")
		return id
	}
	for i := 1; i < catalog.MinMakerProducts; i++ {
		add(string(rune('a' + i)))
	}
	if g, err := catalogRepo.MakerSummary(ctx, tenancy.DefaultBusinessID, slug); err != nil || g != nil {
		t.Fatalf("too few products must not make a page: %+v %v", g, err)
	}
	last := add("z")
	g, err := catalogRepo.MakerSummary(ctx, tenancy.DefaultBusinessID, slug)
	if err != nil || g == nil {
		t.Fatalf("no page for %s: %v", slug, err)
	}
	if g.Name != maker || g.Products != catalog.MinMakerProducts || len(g.Generics) != 1 {
		t.Errorf("summary: %+v", g)
	}
	list, total, err := catalogRepo.ListForBusiness(ctx, tenancy.DefaultBusinessID, catalog.ListFilter{MakerSlug: slug})
	if err != nil || total != catalog.MinMakerProducts || len(list) != total {
		t.Errorf("listing: %d of %d, %v", len(list), total, err)
	}
	// The page agrees with the manufacturer directory.
	makers, err := catalogRepo.ListMakers(ctx, tenancy.DefaultBusinessID)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, m := range makers {
		if m.Slug == slug {
			found = true
			if m.Name != g.Name || m.Products != g.Products {
				t.Errorf("directory %+v, page %+v", m, g)
			}
		}
	}
	if !found {
		t.Errorf("%s missing from the directory", slug)
	}
	// A product moved to another company leaves the page at once.
	exec(t, `UPDATE products SET manufacturer_info = 'Marketed by Other Co' WHERE id = $1`, last)
	if g, err := catalogRepo.MakerSummary(ctx, tenancy.DefaultBusinessID, slug); err != nil || g != nil {
		t.Errorf("page kept after a product moved away: %+v %v", g, err)
	}
}

// Every product must be on exactly one page of the listing, or crawlers miss it.
func TestListingPagesCoverEveryProductOnce(t *testing.T) {
	ctx := context.Background()
	seen := map[string]int{}
	total := 1
	for page := 1; (page-1)*7 < total; page++ {
		ps, n, err := catalogRepo.ListForBusiness(ctx, tenancy.DefaultBusinessID, catalog.ListFilter{Page: page, PageSize: 7})
		if err != nil {
			t.Fatal(err)
		}
		total = n
		for _, p := range ps {
			seen[p.ID]++
		}
	}
	if len(seen) != total {
		t.Errorf("%d distinct products over all pages, want %d", len(seen), total)
	}
}
