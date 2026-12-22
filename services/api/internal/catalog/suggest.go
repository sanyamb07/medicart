package catalog

import (
	"context"
	"fmt"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// Suggestion is a "did you mean" product: a listed product whose name is
// spelled like what was typed. It is only a suggestion for the buyer to
// choose; nothing is ever swapped in automatically.
type Suggestion struct {
	Name string `json:"name"`
	Slug string `json:"slug"`
}

// SuggestNames returns up to limit listed products whose brand name is
// spelled close to q ("zudna" -> Zudena). Only names are compared, never
// compositions, so a different medicine with a similar ingredient name is not
// offered.
func (r *Repo) SuggestNames(ctx context.Context, businessID, q string, limit int) ([]Suggestion, error) {
	q = strings.ToLower(strings.TrimSpace(q))
	if len([]rune(q)) < 3 || strings.Fields(q) == nil {
		return []Suggestion{}, nil
	}
	// The brand word (first word of the name) must start with the same
	// letter and be spelled close: "zudna" -> Zudena, but "crocin" is not
	// Nitrocin and "dolo" is not Dolokind.
	word := strings.Fields(q)[0]
	rows, err := r.pool.Query(ctx, `
		SELECT name, slug FROM (
		  SELECT p.name, p.slug, similarity(split_part(lower(p.name), ' ', 1), $2) AS s
		    FROM storefront_listings bp JOIN products p ON p.id = bp.product_id
		   WHERE bp.business_id = $1 AND left(lower(p.name), 1) = left($2, 1)) c
		 WHERE s >= 0.4
		 ORDER BY s DESC, length(name)
		 LIMIT $3`, businessID, word, limit)
	if err != nil {
		return nil, fmt.Errorf("suggest names: %w", err)
	}
	defer rows.Close()
	out := []Suggestion{}
	for rows.Next() {
		var s Suggestion
		if err := rows.Scan(&s.Name, &s.Slug); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// suggest serves GET /search/suggest?q=: "did you mean" names for a search
// that found nothing.
func (h *Handlers) suggest(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	q := strings.ToLower(strings.TrimSpace(c.Query("q")))
	if r := []rune(q); len(r) > maxQueryRunes {
		q = string(r[:maxQueryRunes])
	}
	h.cache.Serve(c, "suggest|"+businessID+"|"+q, func(ctx context.Context) (any, *httpx.Meta, error) {
		s, err := h.repo.SuggestNames(ctx, businessID, q, 3)
		return s, nil, err
	})
}
