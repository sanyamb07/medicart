package catalog

import (
	"context"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// Handlers wires the catalogue repo to HTTP.
type Handlers struct {
	repo  *Repo
	cache *httpx.ResponseCache
}

func NewHandlers(repo *Repo) *Handlers { return &Handlers{repo: repo} }

// WithCache keeps finished public responses in memory for a short time.
// Staff screens never read through it.
func (h *Handlers) WithCache(rc *httpx.ResponseCache) *Handlers {
	h.cache = rc
	return h
}

const (
	maxQueryRunes = 120 // longer than any product name
	maxSlugs      = 100
)

// Register mounts the public catalogue routes.
func (h *Handlers) Register(r gin.IRouter) {
	r.GET("/products", h.listProducts)
	r.GET("/product-facets", h.productFacets)
	r.GET("/products/:slug", h.getProduct)
	r.GET("/categories", h.listCategories)
	r.GET("/brands", h.listBrands)
	r.GET("/search/suggest", h.suggest)
	r.GET("/categories/:slug", h.groupSummary("category", h.repo.CategorySummary))
	r.GET("/manufacturers", h.listMakers)
	r.GET("/manufacturers/:slug", h.groupSummary("maker", h.repo.MakerSummary))
}

// formCode accepts a dosage form code (TABLET, EYE_DROPS); anything else is ignored.
var formCode = regexp.MustCompile(`^[A-Z][A-Z_]{0,31}$`)

// productFacets answers which dosage forms the current listing contains, with
// counts, so the filter offers only forms that return products.
func (h *Handlers) productFacets(c *gin.Context) {
	f := ListFilter{
		Query:        strings.ToLower(strings.TrimSpace(c.Query("q"))),
		CategorySlug: c.Query("category"),
		BrandSlug:    c.Query("brand"),
		MakerSlug:    c.Query("manufacturer"),
		WithPhoto:    c.Query("photo") == "1",
	}
	if q := []rune(f.Query); len(q) > maxQueryRunes {
		f.Query = string(q[:maxQueryRunes])
	}
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	h.cache.Serve(c, fmt.Sprintf("facets|%s|%#v", businessID, f), func(ctx context.Context) (any, *httpx.Meta, error) {
		forms, err := h.repo.FormCounts(ctx, businessID, f)
		if err != nil {
			return nil, nil, err
		}
		return gin.H{"forms": forms}, nil, nil
	})
}

func (h *Handlers) listProducts(c *gin.Context) {
	f := ListFilter{
		// Search ignores case, so "Dolo" and "dolo" share one answer.
		Query:         strings.ToLower(strings.TrimSpace(c.Query("q"))),
		CategorySlug:  c.Query("category"),
		BrandSlug:     c.Query("brand"),
		MakerSlug:     c.Query("manufacturer"),
		WithPhoto:     c.Query("photo") == "1",
		Form:          formCodeOf(c.Query("form")),
		OrderableOnly: c.Query("orderable") == "true",
		Sort:          c.Query("sort"),
		Page:          httpx.QueryInt(c, "page", 1, 1, 10000),
		PageSize:      httpx.QueryInt(c, "pageSize", 20, 1, 100),
	}
	if v := c.Query("minPrice"); v != "" {
		if n, err := strconv.ParseInt(v, 10, 64); err == nil {
			f.MinPaise = n * 100
		}
	}
	if v := c.Query("maxPrice"); v != "" {
		if n, err := strconv.ParseInt(v, 10, 64); err == nil {
			f.MaxPaise = n * 100
		}
	}
	if v := c.Query("rxOnly"); v != "" {
		b := v == "true"
		f.RxOnly = &b
	}

	if q := []rune(f.Query); len(q) > maxQueryRunes {
		f.Query = string(q[:maxQueryRunes])
	}
	if v := c.Query("slugs"); v != "" {
		f.Slugs = strings.Split(v, ",")
		f.Slugs = f.Slugs[:min(len(f.Slugs), maxSlugs)]
		f.Page, f.PageSize = 1, maxSlugs
	}

	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	// The key is the parsed filter, not the URL: unknown parameters cannot
	// fill the cache with copies of one answer.
	rx := "any"
	if f.RxOnly != nil {
		rx = strconv.FormatBool(*f.RxOnly)
	}
	k := f
	k.RxOnly = nil
	h.cache.Serve(c, fmt.Sprintf("list|%s|%s|%#v", businessID, rx, k), func(ctx context.Context) (any, *httpx.Meta, error) {
		products, total, err := h.repo.ListForBusiness(ctx, businessID, f)
		if err != nil {
			return nil, nil, err
		}
		if len(f.Slugs) > 0 {
			if products, total, err = h.withRenamed(ctx, businessID, f, products, total); err != nil {
				return nil, nil, err
			}
		}
		return cards(products), httpx.NewMeta(f.Page, f.PageSize, total), nil
	})
}

// withRenamed finds remembered slugs (wishlist, recently viewed) whose
// product has since been renamed, the way a product page does. It costs a
// query only when something asked for was not found.
func (h *Handlers) withRenamed(ctx context.Context, businessID string, f ListFilter, found []*Product, total int) ([]*Product, int, error) {
	have := make(map[string]bool, len(found))
	for _, p := range found {
		have[p.Slug] = true
	}
	var missing []string
	for _, s := range f.Slugs {
		if !have[s] {
			missing = append(missing, s)
		}
	}
	if len(missing) == 0 {
		return found, total, nil
	}
	renamed, err := h.repo.CurrentSlugs(ctx, missing)
	if err != nil || len(renamed) == 0 {
		return found, total, err
	}
	asked := map[string]string{} // current slug → the slug that was asked for
	slugs := make([]string, len(f.Slugs))
	for i, s := range f.Slugs {
		slugs[i] = s
		if cur, ok := renamed[s]; ok && !have[s] {
			slugs[i] = cur
			if _, dup := asked[cur]; !dup {
				asked[cur] = s
			}
		}
	}
	f.Slugs = slugs
	products, total, err := h.repo.ListForBusiness(ctx, businessID, f)
	if err != nil {
		return nil, 0, err
	}
	for _, p := range products {
		if old, ok := asked[p.Slug]; ok {
			p.RenamedFrom = &old
		}
	}
	return products, total, nil
}

// cards leaves out the long texts only the product page shows: they were
// about half of every listing.
func cards(ps []*Product) []*Product {
	for _, p := range ps {
		p.Description, p.KeyUses, p.StorageInfo = nil, nil, nil
	}
	return ps
}

func (h *Handlers) getProduct(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	slug := c.Param("slug")
	h.cache.Serve(c, "product|"+businessID+"|"+slug, func(ctx context.Context) (any, *httpx.Meta, error) {
		p, err := h.repo.GetBySlugForBusiness(ctx, businessID, slug)
		if db.IsNoRows(err) {
			// A renamed product still answers to its old slug; the client sees
			// the current one in the response and corrects the URL.
			if cur, lookupErr := h.repo.CurrentSlug(ctx, slug); lookupErr == nil && cur != "" {
				p, err = h.repo.GetBySlugForBusiness(ctx, businessID, cur)
			}
		}
		if db.IsNoRows(err) {
			return nil, nil, httpx.ErrNotFound.WithMessage("We could not find that product.")
		}
		if err != nil {
			return nil, nil, err
		}
		related, err := h.repo.RelatedProductsForBusiness(ctx, businessID, p.ID, 6)
		if err != nil {
			return nil, nil, err
		}
		return gin.H{"product": p, "related": cards(related)}, nil, nil
	})
}

func (h *Handlers) listCategories(c *gin.Context) {
	h.cache.Serve(c, "categories", func(ctx context.Context) (any, *httpx.Meta, error) {
		cats, err := h.repo.ListCategories(ctx)
		return cats, nil, err
	})
}

func (h *Handlers) listBrands(c *gin.Context) {
	h.cache.Serve(c, "brands", func(ctx context.Context) (any, *httpx.Meta, error) {
		brands, err := h.repo.ListBrands(ctx)
		return brands, nil, err
	})
}

func formCodeOf(v string) string {
	if v = strings.ToUpper(strings.TrimSpace(v)); formCode.MatchString(v) {
		return v
	}
	return ""
}
