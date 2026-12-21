package enrichment

import (
	"context"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// Photo coverage for the platform admin: how many approved genuine photos
// each MCAT's products have, and which products still need them. Only active
// products count; illustrations never count as photos.

const photoCountsSQL = `
	photo_counts AS (
	  SELECT p.id, count(i.id) FILTER (WHERE i.verification_status = 'VERIFIED') AS n,
	         count(i.id) FILTER (WHERE i.verification_status = 'PENDING') AS pending,
	         count(i.id) FILTER (WHERE i.verification_status = 'REJECTED') AS rejected
	    FROM products p LEFT JOIN product_images i ON i.product_id = p.id AND NOT i.is_placeholder
	   WHERE p.is_active GROUP BY p.id)`

type Coverage struct {
	Name    string `json:"name"`
	Rank    string `json:"rank"`
	Total   int    `json:"total"`
	Four    int    `json:"four"` // four or more
	Three   int    `json:"three"`
	Two     int    `json:"two"`
	One     int    `json:"one"`
	None    int    `json:"none"`
	Pending int    `json:"pending"`  // products with a photo awaiting review
	Reject  int    `json:"rejected"` // products with a rejected photo
	Photos  int    `json:"photos"`   // approved photos
}

// photoBatch is one publishing run of at most MaxBatch photos.
type photoBatch struct {
	Number      int        `json:"number"`
	Photos      int        `json:"photos"`
	Products    int        `json:"products"`
	Live        int        `json:"live"` // still on the site
	PublishedAt *time.Time `json:"publishedAt"`
}

const coverageCols = `count(c.id), count(c.id) FILTER (WHERE c.n >= 4), count(c.id) FILTER (WHERE c.n = 3),
	count(c.id) FILTER (WHERE c.n = 2), count(c.id) FILTER (WHERE c.n = 1), count(c.id) FILTER (WHERE c.n = 0),
	count(c.id) FILTER (WHERE c.pending > 0), count(c.id) FILTER (WHERE c.rejected > 0), COALESCE(sum(c.n), 0)::int`

func coverage(ctx context.Context, q db.Querier, sql string) ([]Coverage, error) {
	rows, err := q.Query(ctx, sql)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Coverage{}
	for rows.Next() {
		var c Coverage
		if err := rows.Scan(&c.Name, &c.Rank, &c.Total, &c.Four, &c.Three, &c.Two, &c.One, &c.None, &c.Pending, &c.Reject, &c.Photos); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (h *Handlers) photoCoverage(c *gin.Context) {
	ctx := c.Request.Context()
	mcats, err := coverage(ctx, h.svc.pool, `WITH `+photoCountsSQL+`
		SELECT m.name, m.rank, `+coverageCols+`
		  FROM mcats m LEFT JOIN product_mcats pm ON pm.mcat_id = m.id LEFT JOIN photo_counts c ON c.id = pm.product_id
		 GROUP BY m.id ORDER BY m.rank = '-VE', m.rank, count(c.id) DESC, m.name`)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	// A product counts once here, under the best rank it has.
	totals, err := coverage(ctx, h.svc.pool, `WITH `+photoCountsSQL+`,
		best AS (SELECT pm.product_id, min(m.rank) FILTER (WHERE m.rank <> '-VE') AS rank
		           FROM product_mcats pm JOIN mcats m ON m.id = pm.mcat_id GROUP BY 1)
		SELECT CASE WHEN GROUPING(COALESCE(b.rank, 'none')) = 1 THEN 'All products' ELSE 'Rank' END,
		       COALESCE(COALESCE(b.rank, 'none'), 'all'), `+coverageCols+`
		  FROM photo_counts c LEFT JOIN best b ON b.product_id = c.id
		 GROUP BY ROLLUP (COALESCE(b.rank, 'none')) ORDER BY 2`)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	batches := []photoBatch{}
	rows, err := h.svc.pool.Query(ctx, `
		SELECT publish_batch, count(*), count(DISTINCT product_id), count(*) FILTER (WHERE verification_status = 'VERIFIED'), min(verified_at)
		  FROM product_images WHERE publish_batch IS NOT NULL GROUP BY 1 ORDER BY 1 DESC`)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	defer rows.Close()
	for rows.Next() {
		var b photoBatch
		if err := rows.Scan(&b.Number, &b.Photos, &b.Products, &b.Live, &b.PublishedAt); err != nil {
			httpx.Fail(c, err)
			return
		}
		batches = append(batches, b)
	}
	if err := rows.Err(); err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, gin.H{"mcats": mcats, "totals": totals, "batches": batches})
}

type photoProduct struct {
	ID      string `json:"id"`
	SKU     string `json:"sku"`
	Name    string `json:"name"`
	Generic string `json:"genericName"`
	Maker   string `json:"maker"`
	Photos  int    `json:"photos"`
	Pending int    `json:"pending"`
}

// photoProducts lists products for photo work: ?q=, ?mcat=, ?rank=A|B|C,
// ?photos=none|some|partial|complete|pending|rejected. Best rank first, then fewest photos.
func (h *Handlers) photoProducts(c *gin.Context) {
	page := httpx.QueryInt(c, "page", 1, 1, 100000)
	const size = 50
	rows, err := h.svc.pool.Query(c.Request.Context(), `WITH `+photoCountsSQL+`
		SELECT p.id::text, p.sku, p.name, COALESCE(p.generic_name, ''), COALESCE(e.manufacturer_name, e.marketer_name, ''), c.n, c.pending,
		       count(*) OVER ()
		  FROM photo_counts c JOIN products p ON p.id = c.id LEFT JOIN product_enrichment e ON e.product_id = p.id
		  LEFT JOIN LATERAL (SELECT min(m.rank) FILTER (WHERE m.rank <> '-VE') AS rank, array_agg(m.name) AS names
		                       FROM product_mcats pm JOIN mcats m ON m.id = pm.mcat_id WHERE pm.product_id = p.id) b ON TRUE
		 WHERE ($1 = '' OR $1 = ANY(b.names)) AND ($2 = '' OR b.rank = $2)
		   AND ($6 = '' OR strpos(lower(p.name || ' ' || COALESCE(p.generic_name, '') || ' ' || p.sku), lower($6)) > 0)
		   AND CASE $3 WHEN 'none' THEN c.n = 0 WHEN 'some' THEN c.n > 0 WHEN 'partial' THEN c.n BETWEEN 1 AND 2
		         WHEN 'complete' THEN c.n >= 3 WHEN 'rejected' THEN c.rejected > 0 WHEN 'pending' THEN c.pending > 0 ELSE TRUE END
		 ORDER BY b.rank NULLS LAST, c.n, p.name LIMIT $4 OFFSET $5`,
		c.Query("mcat"), c.Query("rank"), c.Query("photos"), size, (page-1)*size, strings.TrimSpace(c.Query("q")))
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	defer rows.Close()
	out, total := []photoProduct{}, 0
	for rows.Next() {
		var p photoProduct
		if err := rows.Scan(&p.ID, &p.SKU, &p.Name, &p.Generic, &p.Maker, &p.Photos, &p.Pending, &total); err != nil {
			httpx.Fail(c, err)
			return
		}
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, gin.H{"items": out, "total": total, "page": page, "pageSize": size})
}

type orderReq struct {
	ImageIDs []string `json:"imageIds" binding:"required,min=1,max=20,dive,uuid"`
}

// orderPhotos sets the gallery order; the first photo is the main one. The
// list must name exactly the product's approved photos, so a stale screen
// cannot drop or add one.
func (h *Handlers) orderPhotos(c *gin.Context) {
	var req orderReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	ctx := c.Request.Context()
	err := h.svc.pool.InTx(ctx, func(q db.Querier) error {
		var same bool
		if err := q.QueryRow(ctx, `
			SELECT COALESCE(array_agg(id::text ORDER BY id::text), '{}') = (SELECT array_agg(x ORDER BY x) FROM unnest($2::text[]) x)
			  FROM product_images WHERE product_id = $1 AND NOT is_placeholder AND verification_status = 'VERIFIED'`,
			c.Param("id"), req.ImageIDs).Scan(&same); err != nil {
			return err
		}
		if !same {
			return httpx.ErrValidation.WithMessage("The photos changed since this page was opened. Reload and try again.")
		}
		_, err := q.Exec(ctx, `UPDATE product_images i SET sort_order = o.n - 1 FROM unnest($2::uuid[]) WITH ORDINALITY o(id, n)
			WHERE i.id = o.id AND i.product_id = $1`, c.Param("id"), req.ImageIDs)
		return err
	})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, gin.H{"ok": true})
}
