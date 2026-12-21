package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"

	"github.com/sanyam/medicart/services/api/internal/db"
)

// runMCAT replaces the whole MCAT mapping in one transaction. Products are
// not changed: the mapping only decides which photos to look for first.
func runMCAT(ctx context.Context, pool *db.Pool, path string, dry bool) error {
	raw, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	var items []struct {
		Name string   `json:"name"`
		Rank string   `json:"rank"`
		SKUs []string `json:"skus"`
	}
	if err := json.Unmarshal(raw, &items); err != nil {
		return err
	}
	if len(items) == 0 {
		return fmt.Errorf("%s has no MCATs; refusing to clear the mapping", path)
	}
	if dry {
		logf("would_replace_mcats", "", "mcats", len(items))
		return nil
	}
	links := int64(0)
	err = pool.InTx(ctx, func(q db.Querier) error {
		if _, err := q.Exec(ctx, `DELETE FROM mcats`); err != nil {
			return err
		}
		for _, m := range items {
			var id string
			if err := q.QueryRow(ctx, `INSERT INTO mcats (name, rank) VALUES ($1, $2) RETURNING id::text`, m.Name, m.Rank).Scan(&id); err != nil {
				return fmt.Errorf("%s: %w", m.Name, err)
			}
			tag, err := q.Exec(ctx, `INSERT INTO product_mcats (mcat_id, product_id) SELECT $1, id FROM products WHERE sku = ANY($2)`, id, nonNil(m.SKUs))
			if err != nil {
				return err
			}
			links += tag.RowsAffected()
		}
		return nil
	})
	if err == nil {
		logf("mcats_done", "", "mcats", len(items), "links", links)
	}
	return err
}
