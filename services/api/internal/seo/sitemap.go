// Package seo serves the XML sitemaps and the list of public URLs.
//
// Both read the seo_products view (migration 000022): only products the
// default storefront lists, minus controlled medicines, duplicates, test rows
// and listings held for a data check. The site build downloads these sitemaps
// and publishes them on the storefront's own domain, next to the pages it
// prerenders from /api/v1/seo/urls, so a sitemap never lists a page that was
// not built.
package seo

import (
	"context"
	"encoding/xml"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/catalog"
	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

const (
	xmlns      = "http://www.sitemaps.org/schemas/sitemap/0.9"
	xmlnsImage = "http://www.google.com/schemas/sitemap-image/1.1"
	// MaxURLs per file. The protocol allows 50,000; smaller files make Search
	// Console's per-sitemap coverage figures useful.
	MaxURLs = 10000
)

type image struct {
	Loc string `xml:"image:loc"`
}

type urlEntry struct {
	Loc     string  `xml:"loc"`
	LastMod string  `xml:"lastmod,omitempty"`
	Images  []image `xml:"image:image,omitempty"`
}

type urlSet struct {
	XMLName    xml.Name   `xml:"urlset"`
	Xmlns      string     `xml:"xmlns,attr"`
	XmlnsImage string     `xml:"xmlns:image,attr,omitempty"`
	URLs       []urlEntry `xml:"url"`
}

type indexEntry struct {
	Loc     string `xml:"loc"`
	LastMod string `xml:"lastmod,omitempty"`
}

type sitemapIndex struct {
	XMLName  xml.Name     `xml:"sitemapindex"`
	Xmlns    string       `xml:"xmlns,attr"`
	Sitemaps []indexEntry `xml:"sitemap"`
}

// ProductURL is one product page the storefront serves.
type ProductURL struct {
	Slug          string   `json:"slug"`
	Status        string   `json:"status"` // seo_products.index_status
	CanonicalSlug string   `json:"canonicalSlug"`
	LastMod       string   `json:"lastmod"`
	GenericName   *string  `json:"genericName"`
	Photos        []string `json:"-"`
}

// GroupURL is a category or manufacturer page.
type GroupURL struct {
	Slug     string `json:"slug"`
	Products int    `json:"products"`
	LastMod  string `json:"lastmod"`
}

// Redirect is a renamed product.
type Redirect struct {
	From string `json:"from"`
	To   string `json:"to"`
}

// URLs lists every public catalogue page.
type URLs struct {
	SiteURL       string       `json:"siteUrl"`
	Sitemaps      []string     `json:"sitemaps"`
	Products      []ProductURL `json:"products"`
	Categories    []GroupURL   `json:"categories"`
	Manufacturers []GroupURL   `json:"manufacturers"`
	Redirects     []Redirect   `json:"redirects"`
	// Pages: fixed pages this storefront has beyond the shared ones
	// (OneTrueDose's /trust), listed in pages.xml.
	Pages []string `json:"pages"`
}

// Load reads the URL list for businessID's storefront.
func Load(ctx context.Context, pool *db.Pool, siteURL, businessID string) (*URLs, error) {
	u := &URLs{SiteURL: strings.TrimRight(siteURL, "/"), Products: []ProductURL{}, Categories: []GroupURL{},
		Manufacturers: []GroupURL{}, Redirects: []Redirect{}, Pages: []string{}}

	rows, err := pool.Query(ctx, `
		SELECT s.slug, s.index_status, s.canonical_slug, s.updated_at,
		       (SELECT generic_name FROM products p WHERE p.id = s.product_id),
		       ARRAY(SELECT storage_key FROM customer_product_images i
		         WHERE i.product_id = s.product_id AND i.display_order < 1000000 AND i.storage_key LIKE 'http%'
		         ORDER BY i.display_order)
		  FROM seo_products s WHERE s.business_id = $1 ORDER BY s.slug`, businessID)
	if err != nil {
		return nil, fmt.Errorf("seo products: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var p ProductURL
		var updated time.Time
		if err := rows.Scan(&p.Slug, &p.Status, &p.CanonicalSlug, &updated, &p.GenericName, &p.Photos); err != nil {
			return nil, err
		}
		p.LastMod = day(updated)
		u.Products = append(u.Products, p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	groups := func(sql string, args ...any) ([]GroupURL, error) {
		rows, err := pool.Query(ctx, sql, args...)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []GroupURL{}
		for rows.Next() {
			var g GroupURL
			var updated time.Time
			if err := rows.Scan(&g.Slug, &g.Products, &updated); err != nil {
				return nil, err
			}
			g.LastMod = day(updated)
			out = append(out, g)
		}
		return out, rows.Err()
	}
	if u.Categories, err = groups(`
		SELECT c.slug, count(*), max(p.updated_at) FROM categories c
		  JOIN product_categories pc ON pc.category_id = c.id
		  JOIN storefront_listings sl ON sl.product_id = pc.product_id AND sl.business_id = $1
		  JOIN products p ON p.id = pc.product_id
		 WHERE c.is_active GROUP BY c.slug ORDER BY c.slug`, businessID); err != nil {
		return nil, fmt.Errorf("seo categories: %w", err)
	}
	if u.Manufacturers, err = groups(`
		SELECT m.slug, count(*), max(p.updated_at) FROM product_makers m
		  JOIN storefront_listings sl ON sl.product_id = m.product_id AND sl.business_id = $1
		  JOIN products p ON p.id = m.product_id
		 GROUP BY m.slug HAVING count(*) >= $2 ORDER BY m.slug`, businessID, catalog.MinMakerProducts); err != nil {
		return nil, fmt.Errorf("seo manufacturers: %w", err)
	}

	red, err := pool.Query(ctx, `
		SELECT h.old_slug, p.slug FROM product_slug_history h
		  JOIN storefront_listings sl ON sl.product_id = h.product_id AND sl.business_id = $1
		  JOIN products p ON p.id = h.product_id
		 WHERE NOT EXISTS (SELECT 1 FROM products cur WHERE cur.slug = h.old_slug)
		 ORDER BY h.old_slug`, businessID)
	if err != nil {
		return nil, fmt.Errorf("seo redirects: %w", err)
	}
	defer red.Close()
	for red.Next() {
		var r Redirect
		if err := red.Scan(&r.From, &r.To); err != nil {
			return nil, err
		}
		u.Redirects = append(u.Redirects, r)
	}
	if err := red.Err(); err != nil {
		return nil, err
	}

	u.Sitemaps = []string{"pages.xml", "categories.xml"}
	if len(u.Manufacturers) > 0 {
		u.Sitemaps = append(u.Sitemaps, "manufacturers.xml")
	}
	for i := 0; i < len(u.indexable()); i += MaxURLs {
		u.Sitemaps = append(u.Sitemaps, fmt.Sprintf("products-%d.xml", i/MaxURLs+1))
	}
	return u, nil
}

func day(t time.Time) string { return t.UTC().Format("2006-01-02") }

func (u *URLs) indexable() []ProductURL {
	out := make([]ProductURL, 0, len(u.Products))
	for _, p := range u.Products {
		if p.Status == "index" {
			out = append(out, p)
		}
	}
	return out
}

// Index renders the sitemap index.
func (u *URLs) Index() ([]byte, error) {
	idx := sitemapIndex{Xmlns: xmlns}
	for _, name := range u.Sitemaps {
		idx.Sitemaps = append(idx.Sitemaps, indexEntry{Loc: u.SiteURL + "/sitemaps/" + name})
	}
	return render(idx)
}

// Sitemap renders one file of the index; nil when there is no such file.
func (u *URLs) Sitemap(name string) ([]byte, error) {
	set := urlSet{Xmlns: xmlns}
	switch {
	case name == "pages.xml":
		// No lastmod: nothing records when these pages last changed.
		pages := []string{"/", "/products", "/categories", "/about", "/enquiry"}
		if len(u.Manufacturers) > 0 {
			pages = append(pages, "/manufacturers")
		}
		pages = append(pages, u.Pages...)
		for _, p := range pages {
			set.URLs = append(set.URLs, urlEntry{Loc: u.SiteURL + p})
		}
	case name == "categories.xml":
		for _, g := range u.Categories {
			set.URLs = append(set.URLs, urlEntry{Loc: u.SiteURL + "/category/" + g.Slug, LastMod: g.LastMod})
		}
	case name == "manufacturers.xml" && len(u.Manufacturers) > 0:
		for _, g := range u.Manufacturers {
			set.URLs = append(set.URLs, urlEntry{Loc: u.SiteURL + "/manufacturer/" + g.Slug, LastMod: g.LastMod})
		}
	case strings.HasPrefix(name, "products-"):
		n, err := strconv.Atoi(strings.TrimSuffix(strings.TrimPrefix(name, "products-"), ".xml"))
		ps := u.indexable()
		if err != nil || n < 1 || n > (len(ps)+MaxURLs-1)/MaxURLs || name != fmt.Sprintf("products-%d.xml", n) {
			return nil, nil
		}
		set.XmlnsImage = xmlnsImage
		for _, p := range ps[(n-1)*MaxURLs : min(n*MaxURLs, len(ps))] {
			e := urlEntry{Loc: u.SiteURL + "/products/" + p.Slug, LastMod: p.LastMod}
			for _, ph := range p.Photos {
				e.Images = append(e.Images, image{Loc: ph})
			}
			set.URLs = append(set.URLs, e)
		}
	default:
		return nil, nil
	}
	return render(set)
}

func render(v any) ([]byte, error) {
	out, err := xml.MarshalIndent(v, "", " ")
	if err != nil {
		return nil, err
	}
	return append([]byte(xml.Header), out...), nil
}

// Handlers serves the sitemaps and the URL list.
type Handlers struct {
	pool                *db.Pool
	siteURL, businessID string
	pages               []string
}

// WithPages adds storefront-specific fixed pages to the sitemap.
func (h *Handlers) WithPages(paths ...string) *Handlers {
	h.pages = append(h.pages, paths...)
	return h
}

func NewHandlers(pool *db.Pool, siteURL, businessID string) *Handlers {
	return &Handlers{pool: pool, siteURL: siteURL, businessID: businessID}
}

// Register mounts the public routes on the root router.
func (h *Handlers) Register(r gin.IRouter) {
	index := h.xml(func(u *URLs, _ string) ([]byte, error) { return u.Index() })
	file := h.xml(func(u *URLs, name string) ([]byte, error) { return u.Sitemap(name) })
	for _, m := range []string{http.MethodGet, http.MethodHead} {
		r.Handle(m, "/sitemap.xml", index)
		r.Handle(m, "/sitemaps/:file", file)
	}
	r.GET("/api/v1/seo/urls", func(c *gin.Context) {
		u, err := Load(c.Request.Context(), h.pool, h.siteURL, h.businessID)
		if u != nil {
			u.Pages = append([]string{}, h.pages...)
		}
		if err != nil {
			httpx.Fail(c, err)
			return
		}
		httpx.OK(c, u)
	})
}

func (h *Handlers) xml(build func(*URLs, string) ([]byte, error)) gin.HandlerFunc {
	return func(c *gin.Context) {
		u, err := Load(c.Request.Context(), h.pool, h.siteURL, h.businessID)
		if u != nil {
			u.Pages = append([]string{}, h.pages...)
		}
		if err != nil {
			httpx.Fail(c, err)
			return
		}
		b, err := build(u, c.Param("file"))
		if err != nil {
			httpx.Fail(c, err)
			return
		}
		if b == nil {
			c.Status(http.StatusNotFound)
			return
		}
		c.Header("Cache-Control", "public, max-age=3600")
		c.Data(http.StatusOK, "application/xml; charset=utf-8", b)
	}
}
