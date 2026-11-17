// Package seo serves the XML sitemap.
//
// The sitemap lists exactly what the default storefront can sell
// (storefront_listings), so it can never advertise a product that is
// ineligible, inactive or unlisted. Private pages are excluded (they are
// also noindex and disallowed in robots.txt).
package seo

import (
	"context"
	"encoding/xml"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/db"
)

type urlEntry struct {
	Loc     string `xml:"loc"`
	LastMod string `xml:"lastmod,omitempty"`
}

type urlSet struct {
	XMLName xml.Name   `xml:"urlset"`
	Xmlns   string     `xml:"xmlns,attr"`
	URLs    []urlEntry `xml:"url"`
}

// maxURLs is the sitemap protocol's per-file limit.
const maxURLs = 50000

// Build returns the sitemap for businessID's storefront.
func Build(ctx context.Context, pool *db.Pool, siteURL, businessID string) ([]byte, error) {
	site := strings.TrimRight(siteURL, "/")
	set := urlSet{Xmlns: "http://www.sitemaps.org/schemas/sitemap/0.9"}
	for _, p := range []string{"/", "/products", "/categories"} {
		set.URLs = append(set.URLs, urlEntry{Loc: site + p})
	}
	cats, err := pool.Query(ctx, `
		SELECT DISTINCT c.slug FROM categories c
		  JOIN product_categories pc ON pc.category_id = c.id
		  JOIN storefront_listings sl ON sl.product_id = pc.product_id AND sl.business_id = $1
		 WHERE c.is_active ORDER BY c.slug`, businessID)
	if err != nil {
		return nil, fmt.Errorf("sitemap categories: %w", err)
	}
	for cats.Next() {
		var slug string
		if err := cats.Scan(&slug); err != nil {
			cats.Close()
			return nil, err
		}
		set.URLs = append(set.URLs, urlEntry{Loc: site + "/products?category=" + slug})
	}
	cats.Close()

	rows, err := pool.Query(ctx, `
		SELECT p.slug, p.updated_at FROM storefront_listings sl JOIN products p ON p.id = sl.product_id
		 WHERE sl.business_id = $1 ORDER BY p.slug LIMIT $2`, businessID, maxURLs-len(set.URLs))
	if err != nil {
		return nil, fmt.Errorf("sitemap products: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var slug string
		var updated time.Time
		if err := rows.Scan(&slug, &updated); err != nil {
			return nil, err
		}
		set.URLs = append(set.URLs, urlEntry{Loc: site + "/products/" + slug, LastMod: updated.UTC().Format("2006-01-02")})
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	out, err := xml.MarshalIndent(set, "", " ")
	if err != nil {
		return nil, err
	}
	return append([]byte(xml.Header), out...), nil
}

// Handler serves /sitemap.xml.
func Handler(pool *db.Pool, siteURL, businessID string) gin.HandlerFunc {
	return func(c *gin.Context) {
		b, err := Build(c.Request.Context(), pool, siteURL, businessID)
		if err != nil {
			c.Status(http.StatusInternalServerError)
			return
		}
		c.Header("Cache-Control", "public, max-age=3600")
		c.Data(http.StatusOK, "application/xml; charset=utf-8", b)
	}
}
