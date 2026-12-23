package catalog

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// SEO tells the storefront how a product page should appear in search. It
// comes from the seo_products view (migration 000022), which the sitemap
// reads too, so a page's robots tag and the sitemap cannot disagree.
type SEO struct {
	Indexable     bool   `json:"indexable"`
	CanonicalSlug string `json:"canonicalSlug"`
	// Set only when staff edited them; otherwise the site writes its own.
	Title       *string `json:"title"`
	Description *string `json:"description"`
}

// MakerRef is the company that markets a product. Slug is empty when the
// company has too few products here for a page of its own.
type MakerRef struct {
	Name string `json:"name"`
	Slug string `json:"slug"`
}

// MinMakerProducts is how many listed products a company needs before it gets
// its own page; below that the page would only repeat the product page.
const MinMakerProducts = 3

type seoStatus struct {
	status, canonical string
	maker             *MakerRef
}

// seoSnapshot keeps seo_products and product_makers in memory: the view ranks the whole
// catalogue (~100 ms), far too slow to run for every product request.
type seoSnapshot struct {
	mu         sync.Mutex
	byID       map[string]snapshotEntry // business id → rows
	refreshing map[string]bool
}

type snapshotEntry struct {
	at   time.Time
	rows map[string]seoStatus // slug → status
}

const seoSnapshotTTL = time.Minute

// seoStatusOf answers from the snapshot. An old snapshot is still used while
// one goroutine reads the new one, so no visitor waits for it; only the first
// request after a start, or a product added since, has to.
func (r *Repo) seoStatusOf(ctx context.Context, businessID, slug string) (seoStatus, error) {
	r.seo.mu.Lock()
	e := r.seo.byID[businessID]
	st, found := e.rows[slug]
	if found && time.Since(e.at) >= seoSnapshotTTL && !r.seo.refreshing[businessID] {
		if r.seo.refreshing == nil {
			r.seo.refreshing = map[string]bool{}
		}
		r.seo.refreshing[businessID] = true
		go func() {
			bg, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
			defer cancel()
			// On failure the old rows stay in use and the next request retries.
			_, _ = r.loadSEOSnapshot(bg, businessID)
			r.seo.mu.Lock()
			delete(r.seo.refreshing, businessID)
			r.seo.mu.Unlock()
		}()
	}
	r.seo.mu.Unlock()
	if found {
		return st, nil
	}
	rows, err := r.loadSEOSnapshot(ctx, businessID)
	return rows[slug], err
}

func (r *Repo) loadSEOSnapshot(ctx context.Context, businessID string) (map[string]seoStatus, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT s.slug, s.index_status, s.canonical_slug, m.name, m.slug,
		       count(*) OVER (PARTITION BY m.slug) >= $2
		  FROM seo_products s LEFT JOIN product_makers m ON m.product_id = s.product_id
		 WHERE s.business_id = $1`, businessID, MinMakerProducts)
	if err != nil {
		return nil, fmt.Errorf("seo status: %w", err)
	}
	defer rows.Close()
	m := map[string]seoStatus{}
	for rows.Next() {
		var s string
		var st seoStatus
		var name, maker *string
		var hasPage bool
		if err := rows.Scan(&s, &st.status, &st.canonical, &name, &maker, &hasPage); err != nil {
			return nil, err
		}
		if name != nil && maker != nil {
			st.maker = &MakerRef{Name: *name}
			if hasPage {
				st.maker.Slug = *maker
			}
		}
		m[s] = st
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	r.seo.mu.Lock()
	defer r.seo.mu.Unlock()
	if r.seo.byID == nil {
		r.seo.byID = map[string]snapshotEntry{}
	}
	r.seo.byID[businessID] = snapshotEntry{at: time.Now(), rows: m}
	return m, nil
}

func (r *Repo) attachSEO(ctx context.Context, businessID string, p *Product) error {
	st, err := r.seoStatusOf(ctx, businessID, p.Slug)
	if err != nil {
		return err
	}
	seo := &SEO{Indexable: st.status == "index" || st.status == "duplicate", CanonicalSlug: st.canonical}
	if seo.CanonicalSlug == "" {
		seo.CanonicalSlug = p.Slug
	}
	err = r.pool.QueryRow(ctx, `
		SELECT NULLIF(trim(seo_title), ''), NULLIF(trim(meta_description), '')
		  FROM product_enrichment WHERE product_id = $1 AND edited_at IS NOT NULL`, p.ID).
		Scan(&seo.Title, &seo.Description)
	if err != nil && !db.IsNoRows(err) {
		return fmt.Errorf("seo overrides: %w", err)
	}
	p.SEO, p.Maker = seo, st.maker
	return nil
}

// CurrentSlug resolves a slug the product used to have, "" when unknown.
func (r *Repo) CurrentSlug(ctx context.Context, old string) (string, error) {
	var slug string
	err := r.pool.QueryRow(ctx, `
		SELECT p.slug FROM product_slug_history h JOIN products p ON p.id = h.product_id
		 WHERE h.old_slug = $1`, old).Scan(&slug)
	if db.IsNoRows(err) {
		return "", nil
	}
	return slug, err
}

// CurrentSlugs resolves several old slugs at once: old slug → current slug.
// Slugs that were never renamed are left out.
func (r *Repo) CurrentSlugs(ctx context.Context, old []string) (map[string]string, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT h.old_slug, p.slug FROM product_slug_history h JOIN products p ON p.id = h.product_id
		 WHERE h.old_slug = ANY($1::text[])`, old)
	if err != nil {
		return nil, fmt.Errorf("current slugs: %w", err)
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var o, cur string
		if err := rows.Scan(&o, &cur); err != nil {
			return nil, fmt.Errorf("current slugs: %w", err)
		}
		out[o] = cur
	}
	return out, rows.Err()
}

// ---------------------------------------------------------------- category and maker pages

// Count is a label with the number of products behind it.
type Count struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// GroupSummary describes a category or maker page with figures counted from
// the catalogue. The page introduction is written from these, so it is
// specific to the page and never claims more than the listings show.
type GroupSummary struct {
	Name         string  `json:"name"`
	Slug         string  `json:"slug"`
	Description  *string `json:"description"`
	Products     int     `json:"products"`
	Prescription int     `json:"prescription"`
	Forms        []Count `json:"forms"`
	Generics     []Count `json:"generics"`
}

// MakerSummary is one row of the manufacturer directory.
type MakerSummary struct {
	Name     string `json:"name"`
	Slug     string `json:"slug"`
	Products int    `json:"products"`
}

// ListMakers returns the companies that have a page of their own.
func (r *Repo) ListMakers(ctx context.Context, businessID string) ([]MakerSummary, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT min(m.name), m.slug, count(*) FROM product_makers m
		  JOIN storefront_listings sl ON sl.product_id = m.product_id AND sl.business_id = $1
		 GROUP BY m.slug HAVING count(*) >= $2 ORDER BY count(*) DESC, m.slug`, businessID, MinMakerProducts)
	if err != nil {
		return nil, fmt.Errorf("list makers: %w", err)
	}
	defer rows.Close()
	out := []MakerSummary{}
	for rows.Next() {
		var m MakerSummary
		if err := rows.Scan(&m.Name, &m.Slug, &m.Products); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

const (
	categoryMembers = `SELECT pc.product_id FROM product_categories pc JOIN categories c ON c.id = pc.category_id WHERE c.slug = $2 AND c.is_active`
	makerMembers    = `SELECT unnest($2::uuid[])`
)

// makerIndex keeps product_makers in memory. The view works the company out
// of each product's "Marketed by" text with regular expressions, so every
// query on it reads the whole catalogue (80-200 ms on production, four of
// them per maker page: 1.4 s median, 23 December 2026). The index is read in
// one query and read again whenever products change (a count and the latest
// updated_at, about 5 ms), so pages never show older data than before.
type makerIndex struct {
	mu      sync.Mutex
	version string
	bySlug  map[string]makerProducts
}

type makerProducts struct {
	ids, names []string // product id and its maker name, in step
}

func (r *Repo) makerProductsOf(ctx context.Context, slug string) (makerProducts, error) {
	var n int64
	var latest *time.Time
	if err := r.pool.QueryRow(ctx, `SELECT count(*), max(updated_at) FROM products`).Scan(&n, &latest); err != nil {
		return makerProducts{}, fmt.Errorf("maker index version: %w", err)
	}
	version := fmt.Sprint(n, latest)
	r.makers.mu.Lock()
	defer r.makers.mu.Unlock()
	if r.makers.bySlug == nil || r.makers.version != version {
		rows, err := r.pool.Query(ctx, `SELECT product_id::text, name, slug FROM product_makers`)
		if err != nil {
			return makerProducts{}, fmt.Errorf("maker index: %w", err)
		}
		defer rows.Close()
		m := map[string]makerProducts{}
		for rows.Next() {
			var id, name, s string
			if err := rows.Scan(&id, &name, &s); err != nil {
				return makerProducts{}, err
			}
			e := m[s]
			e.ids, e.names = append(e.ids, id), append(e.names, name)
			m[s] = e
		}
		if err := rows.Err(); err != nil {
			return makerProducts{}, err
		}
		r.makers.bySlug, r.makers.version = m, version
	}
	return r.makers.bySlug[slug], nil
}

// CategorySummary returns nil when the category does not exist.
func (r *Repo) CategorySummary(ctx context.Context, businessID, slug string) (*GroupSummary, error) {
	g := &GroupSummary{Slug: slug}
	err := r.pool.QueryRow(ctx,
		`SELECT name, description FROM categories WHERE slug = $1 AND is_active`, slug).Scan(&g.Name, &g.Description)
	if db.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("category: %w", err)
	}
	return g, r.fillSummary(ctx, businessID, categoryMembers, slug, g)
}

// MakerSummary returns nil when the company has no page: the same rule and
// name as ListMakers, worked out for this one company.
func (r *Repo) MakerSummary(ctx context.Context, businessID, slug string) (*GroupSummary, error) {
	m, err := r.makerProductsOf(ctx, slug)
	if err != nil || len(m.ids) == 0 {
		return nil, err
	}
	var name *string
	var listed int
	err = r.pool.QueryRow(ctx, `
		SELECT min(t.name), count(*) FROM unnest($2::uuid[], $3::text[]) AS t(id, name)
		  JOIN storefront_listings sl ON sl.product_id = t.id AND sl.business_id = $1`,
		businessID, m.ids, m.names).Scan(&name, &listed)
	if err != nil {
		return nil, fmt.Errorf("maker: %w", err)
	}
	if name == nil || listed < MinMakerProducts {
		return nil, nil
	}
	g := &GroupSummary{Name: *name, Slug: slug}
	return g, r.fillSummary(ctx, businessID, makerMembers, m.ids, g)
}

// fillSummary counts the products that members ($2 = arg) selects.
func (r *Repo) fillSummary(ctx context.Context, businessID, members string, arg any, g *GroupSummary) error {
	err := r.pool.QueryRow(ctx, `
		SELECT count(*), count(*) FILTER (WHERE sl.requires_prescription)
		  FROM storefront_listings sl WHERE sl.business_id = $1 AND sl.product_id IN (`+members+`)`,
		businessID, arg).Scan(&g.Products, &g.Prescription)
	if err != nil {
		return fmt.Errorf("group totals: %w", err)
	}
	// Controlled medicines are listed but not named in page introductions.
	counts := func(expr string) ([]Count, error) {
		rows, err := r.pool.Query(ctx, `
			SELECT min(`+expr+`), count(*) FROM storefront_listings sl
			  JOIN products p ON p.id = sl.product_id AND NOT p.is_controlled_substance
			  LEFT JOIN dosage_forms df ON df.code = p.dosage_form
			 WHERE sl.business_id = $1 AND `+expr+` IS NOT NULL AND sl.product_id IN (`+members+`)
			 GROUP BY lower(`+expr+`) ORDER BY count(*) DESC, 1 LIMIT 6`, businessID, arg)
		if err != nil {
			return nil, fmt.Errorf("group counts: %w", err)
		}
		defer rows.Close()
		out := []Count{}
		for rows.Next() {
			var c Count
			if err := rows.Scan(&c.Name, &c.Count); err != nil {
				return nil, err
			}
			out = append(out, c)
		}
		return out, rows.Err()
	}
	if g.Forms, err = counts("df.label"); err != nil {
		return err
	}
	g.Generics, err = counts("NULLIF(trim(p.generic_name), '')")
	return err
}

func (h *Handlers) listMakers(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	h.cache.Serve(c, "makers|"+businessID, func(ctx context.Context) (any, *httpx.Meta, error) {
		makers, err := h.repo.ListMakers(ctx, businessID)
		return makers, nil, err
	})
}

func (h *Handlers) groupSummary(kind string, load func(context.Context, string, string) (*GroupSummary, error)) gin.HandlerFunc {
	return func(c *gin.Context) {
		businessID, ok := httpx.MustBusinessID(c)
		if !ok {
			return
		}
		slug := c.Param("slug")
		h.cache.Serve(c, kind+"|"+businessID+"|"+slug, func(ctx context.Context) (any, *httpx.Meta, error) {
			g, err := load(ctx, businessID, slug)
			if err == nil && g == nil {
				err = httpx.ErrNotFound.WithMessage("We could not find that page.")
			}
			return g, nil, err
		})
	}
}
