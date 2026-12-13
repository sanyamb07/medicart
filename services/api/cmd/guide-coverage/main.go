// Command guide-coverage reports how many active products have a medicine
// guide (internal/enrichment/guides) and which ingredients still need one.
package main

import (
	"context"
	"fmt"
	"os"
	"sort"

	"github.com/jackc/pgx/v5"

	"github.com/sanyam/medicart/services/api/internal/enrichment"
)

func fail(err error) {
	fmt.Fprintln(os.Stderr, err)
	os.Exit(1)
}

func main() {
	ctx := context.Background()
	c, err := pgx.Connect(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		fail(err)
	}
	defer c.Close(ctx)
	rows, err := c.Query(ctx, `SELECT p.sku, p.name, COALESCE(p.generic_name,''), COALESCE(p.dosage_form,''), COALESCE(e.hold_generated_text, FALSE),
		COALESCE(e.regulatory_group,'') FROM products p LEFT JOIN product_enrichment e ON e.product_id = p.id WHERE p.is_active ORDER BY p.sku`)
	if err != nil {
		fail(err)
	}
	var full, partial, none, held int
	missing := map[string]int{}
	for rows.Next() {
		var sku, name, generic, form, group string
		var hold bool
		if err := rows.Scan(&sku, &name, &generic, &form, &hold, &group); err != nil {
			fail(err)
		}
		g := enrichment.BuildGuide(name, generic, form, group == "veterinary")
		switch {
		case hold:
			held++
		case g == nil:
			none++
			missing["(none) "+name+" | "+generic+" | "+form]++
		case len(g.NotCovered) > 0:
			partial++
			for _, k := range g.NotCovered {
				missing[k+" | "+form]++
			}
		default:
			full++
		}
	}
	if err := rows.Err(); err != nil {
		fail(err)
	}
	fmt.Printf("full %d, partial %d, none %d, on hold %d\n", full, partial, none, held)
	keys := make([]string, 0, len(missing))
	for k := range missing {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		fmt.Printf("%4d %s\n", missing[k], k)
	}
}
