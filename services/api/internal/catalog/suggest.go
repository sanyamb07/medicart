package catalog

import (
	"context"
	"fmt"
	"sort"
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
	return r.SuggestNamesMin(ctx, businessID, q, limit, 0.4)
}

// SuggestNamesMin is SuggestNames with the spelling-similarity floor given
// (MATCH_TYPO_SIMILARITY); below 0.3 unrelated names start to appear.
func (r *Repo) SuggestNamesMin(ctx context.Context, businessID, q string, limit int, minSim float64) ([]Suggestion, error) {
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
		 WHERE s >= $4
		 ORDER BY s DESC, length(name)
		 LIMIT $3`, businessID, word, limit, minSim)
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

// ProductsByPrefix returns listed products with a name word that starts with
// prefix ("gly" -> Glycomet 250/500, "zud" -> Zudena 100/200), first word
// first, then shortest name. Possible matches for a name still being typed:
// the caller must never choose one for the buyer.
func (r *Repo) ProductsByPrefix(ctx context.Context, businessID, prefix string, limit int) ([]*Product, error) {
	prefix = strings.ToLower(strings.TrimSpace(prefix))
	if prefix == "" || strings.ContainsAny(prefix, `%_\`) {
		return []*Product{}, nil
	}
	rows, err := r.pool.Query(ctx, `
		SELECT p.slug FROM storefront_listings bp JOIN products p ON p.id = bp.product_id
		 WHERE bp.business_id = $1
		   AND (p.name ILIKE $2 || '%' OR p.name ILIKE '% ' || $2 || '%')
		 ORDER BY (p.name ILIKE $2 || '%') DESC, length(p.name), p.name
		 LIMIT $3`, businessID, prefix, limit)
	if err != nil {
		return nil, fmt.Errorf("products by prefix: %w", err)
	}
	slugs := []string{}
	for rows.Next() {
		var s string
		if err := rows.Scan(&s); err != nil {
			rows.Close()
			return nil, err
		}
		slugs = append(slugs, s)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(slugs) == 0 {
		return []*Product{}, nil
	}
	ps, _, err := r.ListForBusiness(ctx, businessID, ListFilter{Slugs: slugs, Page: 1, PageSize: len(slugs)})
	if err != nil {
		return nil, err
	}
	order := map[string]int{}
	for i, s := range slugs {
		order[s] = i
	}
	sort.SliceStable(ps, func(i, j int) bool { return order[ps[i].Slug] < order[ps[j].Slug] })
	return ps, nil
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
