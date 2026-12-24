package catalog

import (
	"context"
	"fmt"
	"time"
)

// VocabularyRow is what a listed product adds to the words a buyer may say.
type VocabularyRow struct {
	Name, Generic, Strength, Maker, MakerSlug string
}

// Version changes whenever a product is added, edited or removed (a few
// milliseconds to read).
func (r *Repo) Version(ctx context.Context) (string, error) {
	var n int64
	var latest *time.Time
	if err := r.pool.QueryRow(ctx, `SELECT count(*), max(updated_at) FROM products`).Scan(&n, &latest); err != nil {
		return "", fmt.Errorf("catalogue version: %w", err)
	}
	return fmt.Sprint(n, latest), nil
}

// Vocabulary returns the names of every product a storefront lists. The
// speech matcher (internal/medai) builds its word list from it, so a new
// product is understood without anyone adding its name anywhere.
func (r *Repo) Vocabulary(ctx context.Context, businessID string) ([]VocabularyRow, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT DISTINCT p.name, coalesce(p.generic_name, ''), coalesce(p.strength, ''), coalesce(m.name, ''), coalesce(m.slug, '')
		  FROM storefront_listings l
		  JOIN products p ON p.id = l.product_id
		  LEFT JOIN product_makers m ON m.product_id = p.id
		 WHERE l.business_id = $1`, businessID)
	if err != nil {
		return nil, fmt.Errorf("vocabulary: %w", err)
	}
	defer rows.Close()
	var out []VocabularyRow
	for rows.Next() {
		var v VocabularyRow
		if err := rows.Scan(&v.Name, &v.Generic, &v.Strength, &v.Maker, &v.MakerSlug); err != nil {
			return nil, fmt.Errorf("vocabulary: %w", err)
		}
		out = append(out, v)
	}
	return out, rows.Err()
}
