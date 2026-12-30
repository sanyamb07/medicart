package catalog

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// businessProductColumns mirrors productColumns but reads price, MRP,
// prescription status and featured flag from storefront_listings (aliased
// bp) — the database view that is the single definition of "sellable": the
// business listed it, the product is active, the business's market is LIVE
// and the product is ELIGIBLE there (migration 000014). Prices are minor
// units of the business's market currency (paise for India).
const businessProductColumns = `
	p.id::text, p.sku, p.slug, p.name,
	b.name, b.slug, b.manufacturer,
	p.generic_name, p.strength, p.dosage_form, p.pack_size,
	p.description, p.key_uses, p.storage_info, p.manufacturer_info,
	bp.mrp_minor, bp.price_minor, bp.requires_prescription,
	p.max_qty_per_order,
	p.is_demo_data, bp.is_featured, p.is_active, p.is_controlled_substance,
	COALESCE((
		SELECT SUM(ib.qty_on_hand - ib.qty_reserved)
		  FROM inventory_batches ib
		 WHERE ib.product_id = p.id AND ib.business_id = bp.business_id
		   AND ib.is_blocked = FALSE AND ib.expiry_date > CURRENT_DATE
	), 0) AS available_qty,
	(SELECT pi.storage_key FROM customer_product_images pi
	  WHERE pi.product_id = p.id ORDER BY pi.display_order LIMIT 1) AS image_key
`

// ListForBusiness is the storefront listing, scoped to one business's own
// catalog selection and pricing. A product this business never listed, or
// has unlisted, never appears here regardless of the master product's own
// is_active flag.
func (r *Repo) ListForBusiness(ctx context.Context, businessID string, f ListFilter) ([]*Product, int, error) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.PageSize < 1 || f.PageSize > 100 {
		f.PageSize = 20
	}
	if r.quotesOnly {
		// Prices are not shown, so they must not order or filter results either.
		f.MinPaise, f.MaxPaise = 0, 0
		if strings.HasPrefix(f.Sort, "price") {
			f.Sort = "relevance"
		}
		if f.OrderableOnly {
			return []*Product{}, 0, nil
		}
	}

	var (
		where   = []string{"bp.business_id = $1"}
		args    = []any{businessID}
		argN    = 1
		addArg  = func(v any) string { argN++; args = append(args, v); return fmt.Sprintf("$%d", argN) }
		with    = ""
		hits    = ""
		rankSel = "0::float8"
		orderBy = hasPhotoSQL + " DESC, bp.is_featured DESC, p.created_at DESC"
	)
	if f.WithPhoto {
		where = append(where, hasPhotoSQL)
	}
	if f.OrderableOnly && r.policy != nil {
		where = append(where, r.policy.SQL("bp.requires_prescription", addArg))
	}

	q := strings.TrimSpace(f.Query)
	if q != "" {
		// Words naming a dosage form ("tablets", "syp") match almost every
		// product, so a misspelt name plus "tablets" listed unrelated
		// tablets. They are left out of matching when other words remain,
		// and instead lift products of that form.
		mq, form := splitFormWords(q)
		ph := addArg(mq)
		// Whole-name similarity (%) misses a one-letter typo in a long name
		// ("viamin" vs "Vitamin C 500mg Tablets" = 0.19), so word-level
		// similarity (<<%, pg_trgm strict_word_similarity >= 0.5, served by
		// the trigram index) also matches; unrelated words score <= 0.15.
		//
		// Matching runs first and on its own, so all five conditions are
		// answered from the full-text and trigram indexes (~1 ms). Inside the
		// joins below, or with coalesce() around an indexed column, Postgres
		// tests every product instead (~35 ms).
		//
		// A name still being typed ("gly", "glyc") matches the start of a
		// word in the product name once it has three characters, and ranks
		// first (products_name_lower_prefix_idx serves the name-start case).
		pfx := "NULL::text"
		if len([]rune(q)) >= 3 {
			pfx = addArg(likeEscape(strings.ToLower(q)))
		}
		// A strength typed with the name ("pan 40", "amoxicillin 500") lifts
		// the products of that strength above the name's other strengths.
		// It only reorders matches; it never adds one.
		str := "NULL::text"
		if n := queryStrength(q); n != "" {
			str = addArg(n)
		}
		// TABLET is the import default and wrong for some liquids and
		// injections, so it never lifts results; other forms were set on
		// purpose.
		frm := "NULL::text"
		if form != "" && form != "TABLET" {
			frm = addArg(form)
		}
		with = strings.ReplaceAll(strings.ReplaceAll(`WITH hits AS MATERIALIZED (
			SELECT p.id,
			       ts_rank(p.search_vector, websearch_to_tsquery('simple', $q)) +
			       GREATEST(similarity(p.name, $q), similarity(coalesce(p.generic_name,''), $q),
			                strict_word_similarity($q, p.name), strict_word_similarity($q, coalesce(p.generic_name,''))) +
			       CASE WHEN p.name ILIKE $p || '%' THEN 0.5 WHEN p.name ILIKE '% ' || $p || '%' THEN 0.25 ELSE 0 END +
			       CASE WHEN $s::text IS NOT NULL AND (coalesce(p.strength,'') || ' ' || p.name) ~ ('(^|[^0-9.])' || $s || '([^0-9.]|$)') THEN 0.4 ELSE 0 END +
			       CASE WHEN $f::text IS NOT NULL AND upper(coalesce(p.dosage_form,'')) = $f THEN 0.3 ELSE 0 END AS rank
			  FROM products p
			 WHERE p.search_vector @@ websearch_to_tsquery('simple', $q)
			    OR p.name % $q OR p.generic_name % $q OR $q <<% p.name OR $q <<% p.generic_name
			    OR p.name ILIKE $p || '%' OR p.name ILIKE '% ' || $p || '%')`, "$q", ph), "$p", pfx)
		with = strings.ReplaceAll(strings.ReplaceAll(with, "$s", str), "$f", frm)
		hits = "JOIN hits ON hits.id = p.id"
		rankSel = "hits.rank::float8"
		if f.Sort == "" || f.Sort == "relevance" {
			orderBy = "rank DESC, " + hasPhotoSQL + " DESC, bp.is_featured DESC"
		}
	}
	if len(f.Slugs) > 0 {
		ph := addArg(f.Slugs)
		where = append(where, fmt.Sprintf("p.slug = ANY(%s::text[])", ph))
		orderBy = fmt.Sprintf("array_position(%s::text[], p.slug)", ph)
	}
	if f.CategorySlug != "" {
		ph := addArg(f.CategorySlug)
		where = append(where, fmt.Sprintf(
			`p.id IN (SELECT pc.product_id FROM product_categories pc
			           JOIN categories c ON c.id = pc.category_id WHERE c.slug = %s)`, ph))
	}
	if f.BrandSlug != "" {
		ph := addArg(f.BrandSlug)
		where = append(where, fmt.Sprintf("b.slug = %s", ph))
	}
	if f.MakerSlug != "" {
		where = append(where, fmt.Sprintf("p.id IN (SELECT product_id FROM product_makers WHERE slug = %s)", addArg(f.MakerSlug)))
	}
	if f.RxOnly != nil {
		where = append(where, fmt.Sprintf("bp.requires_prescription = %s", addArg(*f.RxOnly)))
	}
	priceExpr := "bp.price_minor"
	if f.MinPaise > 0 {
		where = append(where, fmt.Sprintf("%s >= %s", priceExpr, addArg(f.MinPaise)))
	}
	if f.MaxPaise > 0 {
		where = append(where, fmt.Sprintf("%s <= %s", priceExpr, addArg(f.MaxPaise)))
	}

	switch f.Sort {
	case "price_asc":
		orderBy = priceExpr + " ASC"
	case "price_desc":
		orderBy = priceExpr + " DESC"
	case "name_asc":
		orderBy = "p.name ASC"
	case "newest":
		orderBy = "p.created_at DESC"
	}

	// Imports share one created_at, so without a unique last key a product can
	// appear on two pages of a listing and another on none.
	orderBy += ", p.id"

	if f.Form != "" && f.countForms == nil {
		where = append(where, fmt.Sprintf("p.dosage_form = %s", addArg(f.Form)))
	}
	whereSQL := strings.Join(where, " AND ")

	from := fmt.Sprintf(`
		  FROM storefront_listings bp
		  JOIN products p ON p.id = bp.product_id
		  LEFT JOIN brands b ON b.id = p.brand_id
		  %s
		 WHERE %s`, hits, whereSQL)
	filterArgs := args

	if f.countForms != nil {
		rows, err := r.pool.Query(ctx, with+`
			SELECT x.code, coalesce(df.label, x.code), x.n
			  FROM (SELECT p.dosage_form AS code, count(*) AS n `+from+` GROUP BY 1) x
			  LEFT JOIN dosage_forms df ON df.code = x.code
			 WHERE x.code IS NOT NULL
			 ORDER BY x.n DESC, 2`, args...)
		if err != nil {
			return nil, 0, fmt.Errorf("count dosage forms: %w", err)
		}
		defer rows.Close()
		for rows.Next() {
			var fc FormCount
			if err := rows.Scan(&fc.Code, &fc.Name, &fc.Count); err != nil {
				return nil, 0, err
			}
			*f.countForms = append(*f.countForms, fc)
		}
		return nil, 0, rows.Err()
	}

	// The inner query picks the page and counts all matches in one pass; the
	// outer one reads the wide columns for just those rows.
	limitPH := addArg(f.PageSize)
	offsetPH := addArg((f.Page - 1) * f.PageSize)
	listSQL := fmt.Sprintf(`%s
		SELECT %s, bp.total, bp.rank AS rank
		  FROM (SELECT bp.business_id, bp.product_id, bp.mrp_minor, bp.price_minor, bp.requires_prescription,
		               bp.is_featured, count(*) OVER () AS total, %s AS rank
		        %s
		         ORDER BY %s
		         LIMIT %s OFFSET %s) bp
		  JOIN products p ON p.id = bp.product_id
		  LEFT JOIN brands b ON b.id = p.brand_id
		 ORDER BY %s`, with, businessProductColumns, rankSel, from, orderBy, limitPH, offsetPH, orderBy)

	rows, err := r.pool.Query(ctx, listSQL, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("list business products: %w", err)
	}
	defer rows.Close()

	var total int
	out := make([]*Product, 0, f.PageSize)
	for rows.Next() {
		var rank float64
		p, err := scanProduct(rows, &total, &rank)
		if err != nil {
			return nil, 0, err
		}
		r.markOrderable(p)
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	// Past the last page there is no row to carry the total.
	if len(out) == 0 && f.Page > 1 {
		if err := r.pool.QueryRow(ctx, with+" SELECT count(*) "+from, filterArgs...).Scan(&total); err != nil {
			return nil, 0, fmt.Errorf("count business products: %w", err)
		}
	}
	return out, total, nil
}

// GetBySlugForBusiness loads one product as this business sells it — 404s
// when the business never listed it, even if the master product exists and
// is active (another business's catalog is invisible from here).
func (r *Repo) GetBySlugForBusiness(ctx context.Context, businessID, slug string) (*Product, error) {
	sql := fmt.Sprintf(`
		SELECT %s
		  FROM storefront_listings bp
		  JOIN products p ON p.id = bp.product_id
		  LEFT JOIN brands b ON b.id = p.brand_id
		 WHERE p.slug = $2 AND bp.business_id = $1`, businessProductColumns)
	p, err := scanProduct(r.pool.QueryRow(ctx, sql, businessID, slug))
	if err != nil {
		return nil, err
	}
	r.markOrderable(p)
	if err := r.attachImages(ctx, p); err != nil {
		return nil, err
	}
	if err := r.attachIngredients(ctx, p); err != nil {
		return nil, err
	}
	if err := r.attachCategories(ctx, p); err != nil {
		return nil, err
	}
	if err := r.attachSEO(ctx, businessID, p); err != nil {
		return nil, err
	}
	return p, nil
}

// GetByIDForBusiness is GetBySlugForBusiness's id-keyed twin, used by
// cart/order pricing so a line is always re-priced from this business's own
// business_products row, never the master product directly.
func (r *Repo) GetByIDForBusiness(ctx context.Context, businessID, productID string) (*Product, error) {
	sql := fmt.Sprintf(`
		SELECT %s
		  FROM storefront_listings bp
		  JOIN products p ON p.id = bp.product_id
		  LEFT JOIN brands b ON b.id = p.brand_id
		 WHERE p.id = $2 AND bp.business_id = $1`, businessProductColumns)
	return scanProduct(r.pool.QueryRow(ctx, sql, businessID, productID))
}

// RelatedProductsForBusiness returns other products sharing a category with
// productID that this business can actually sell (storefront_listings), at
// this business's own price. The product page uses this so a related item
// can never surface a product that is ineligible in the business's market.
// Products of the same dosage form come first, then the list starts just
// after this product and wraps round, so every product in a category is
// linked from others instead of the same few being linked from all.
func (r *Repo) RelatedProductsForBusiness(ctx context.Context, businessID, productID string, limit int) ([]*Product, error) {
	if limit <= 0 || limit > 20 {
		limit = 6
	}
	sql := fmt.Sprintf(`
		SELECT %s, 0 AS rank
		  FROM storefront_listings bp
		  JOIN products p ON p.id = bp.product_id
		  LEFT JOIN brands b ON b.id = p.brand_id
		 WHERE bp.business_id = $1 AND p.id <> $2::uuid
		   AND p.id IN (
		       SELECT pc2.product_id FROM product_categories pc2
		        WHERE pc2.category_id IN (
		            SELECT category_id FROM product_categories WHERE product_id = $2::uuid
		        ) AND pc2.product_id <> $2::uuid
		   )
		 ORDER BY (p.dosage_form IS NOT DISTINCT FROM (SELECT dosage_form FROM products WHERE id = $2::uuid)) DESC,
		          (p.id > $2::uuid) DESC, p.id
		 LIMIT $3`, businessProductColumns)
	rows, err := r.pool.Query(ctx, sql, businessID, productID, limit)
	if err != nil {
		return nil, fmt.Errorf("related products: %w", err)
	}
	defer rows.Close()
	out := make([]*Product, 0, limit)
	for rows.Next() {
		var rank float64
		p, err := scanProduct(rows, &rank)
		if err != nil {
			return nil, err
		}
		r.markOrderable(p)
		out = append(out, p)
	}
	return out, rows.Err()
}

// ---------------------------------------------------------------- business catalog management

// CatalogRow is one master product plus this business's selection state —
// the shape the "pick what to sell" admin screen renders, in one query
// rather than the admin fetching the master catalog and the selection
// separately.
type CatalogRow struct {
	ProductID   string  `json:"productId"`
	SKU         string  `json:"sku"`
	Name        string  `json:"name"`
	BrandName   *string `json:"brandName"`
	MRPPaise    int64   `json:"mrpPaise"`
	MasterPrice int64   `json:"masterPricePaise"`
	IsListed    bool    `json:"isListed"`
	PricePaise  *int64  `json:"pricePaise"` // null = uses master price
	IsVisible   bool    `json:"isVisible"`
	IsFeatured  bool    `json:"isFeatured"`
	MinOrderQty int     `json:"minOrderQty"`
	RequiresRx  bool    `json:"requiresPrescription"`
}

// ListCatalogForBusiness returns every active master product with this
// business's selection state (unselected products show IsListed = false and
// null pricing fields), so the admin screen can toggle any master product on
// without a separate "browse master catalog" step.
func (r *Repo) ListCatalogForBusiness(ctx context.Context, businessID string, query string) ([]*CatalogRow, error) {
	where := "p.is_active = TRUE"
	args := []any{businessID}
	if q := strings.TrimSpace(query); q != "" {
		where += " AND (p.name ILIKE $2 OR p.sku ILIKE $2)"
		args = append(args, "%"+q+"%")
	}
	rows, err := r.pool.Query(ctx, fmt.Sprintf(`
		SELECT p.id::text, p.sku, p.name, b.name, p.mrp_paise, p.price_paise, p.requires_prescription,
		       COALESCE(bp.is_listed, FALSE), bp.price_paise, COALESCE(bp.is_visible, TRUE),
		       COALESCE(bp.is_featured, FALSE), COALESCE(bp.min_order_qty, 1)
		  FROM products p
		  LEFT JOIN brands b ON b.id = p.brand_id
		  LEFT JOIN business_products bp ON bp.product_id = p.id AND bp.business_id = $1
		 WHERE %s
		 ORDER BY bp.is_listed DESC NULLS LAST, p.name`, where), args...)
	if err != nil {
		return nil, fmt.Errorf("list catalog for business: %w", err)
	}
	defer rows.Close()

	out := []*CatalogRow{}
	for rows.Next() {
		var row CatalogRow
		if err := rows.Scan(&row.ProductID, &row.SKU, &row.Name, &row.BrandName, &row.MRPPaise, &row.MasterPrice,
			&row.RequiresRx, &row.IsListed, &row.PricePaise, &row.IsVisible, &row.IsFeatured, &row.MinOrderQty); err != nil {
			return nil, err
		}
		out = append(out, &row)
	}
	return out, rows.Err()
}

// ListingInput is a business's decision about one master product.
type ListingInput struct {
	IsListed    bool
	PricePaise  *int64 // nil = use the master product's price
	IsVisible   bool
	IsFeatured  bool
	MinOrderQty int
}

// SetListing creates or updates a business's business_products row for a
// master product — the only way a business's catalog or pricing changes,
// and it never touches the master product row.
func (r *Repo) SetListing(ctx context.Context, businessID, productID string, in ListingInput) error {
	if in.PricePaise != nil && *in.PricePaise <= 0 {
		return httpx.ErrValidation.WithFields(map[string]string{"pricePaise": "Price must be greater than zero."})
	}
	if in.MinOrderQty < 1 {
		in.MinOrderQty = 1
	}
	var exists bool
	if err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM products WHERE id = $1)`, productID).Scan(&exists); err != nil {
		return fmt.Errorf("check product exists: %w", err)
	}
	if !exists {
		return httpx.ErrNotFound.WithMessage("Unknown product.")
	}
	_, err := r.pool.Exec(ctx, `
		INSERT INTO business_products (business_id, product_id, is_listed, price_paise, is_visible, is_featured, min_order_qty)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (business_id, product_id) DO UPDATE SET
			is_listed = EXCLUDED.is_listed, price_paise = EXCLUDED.price_paise,
			is_visible = EXCLUDED.is_visible, is_featured = EXCLUDED.is_featured,
			min_order_qty = EXCLUDED.min_order_qty`,
		businessID, productID, in.IsListed, in.PricePaise, in.IsVisible, in.IsFeatured, in.MinOrderQty)
	if err != nil {
		return fmt.Errorf("set business listing: %w", err)
	}
	return nil
}

// likeEscape makes s safe as a LIKE pattern prefix (backslash is the default
// escape character).
// formWords maps words that name a dosage form to the catalogue's form.
var formWords = map[string]string{
	"tab": "TABLET", "tabs": "TABLET", "tablet": "TABLET", "tablets": "TABLET", "tab.": "TABLET",
	"cap": "CAPSULE", "caps": "CAPSULE", "capsule": "CAPSULE", "capsules": "CAPSULE",
	"syp": "SYRUP", "syrup": "SYRUP", "syrups": "SYRUP",
	"inj": "INJECTION", "injection": "INJECTION", "injections": "INJECTION",
	"cream": "CREAM", "creams": "CREAM", "oint": "OINTMENT", "ointment": "OINTMENT",
	"gel": "GEL", "drop": "DROPS", "drops": "DROPS",
}

// splitFormWords returns the query without dosage-form words, and the form
// they name ("zzqxv tablets" -> "zzqxv", "TABLET"). A query made only of
// such words is kept whole, so "tablets" alone still searches.
func splitFormWords(q string) (match, form string) {
	var keep []string
	for _, w := range strings.Fields(q) {
		if f, ok := formWords[strings.ToLower(w)]; ok {
			if form == "" {
				form = f
			}
			continue
		}
		keep = append(keep, w)
	}
	if len(keep) == 0 {
		return q, ""
	}
	return strings.Join(keep, " "), form
}

// queryStrength is the strength typed after a name: the first number that
// stands as its own word after the first word ("pan 40", "amoxicillin
// 500mg", "vitamin d3 60000" -> "40", "500", "60000"), or one glued to a
// word of three or more letters ("pan40" -> "40"). "" when there is none.
func queryStrength(q string) string {
	words := strings.Fields(strings.ToLower(q))
	for i, w := range words {
		if i == 0 {
			continue
		}
		if m := strengthWordRe.FindStringSubmatch(w); m != nil {
			return m[1]
		}
	}
	for _, w := range words {
		if m := gluedStrengthRe.FindStringSubmatch(w); m != nil {
			return m[1]
		}
	}
	return ""
}

var (
	strengthWordRe  = regexp.MustCompile(`^([0-9]{1,6}(?:\.[0-9]+)?)(?:mg|mcg|g|ml|iu|%)?$`)
	gluedStrengthRe = regexp.MustCompile(`^[a-z]{3,}([0-9]{1,6}(?:\.[0-9]+)?)(?:mg|mcg|g|ml|iu)?$`)
)

func likeEscape(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// FormCounts counts the products matching f in each dosage form, as if no
// form were chosen, so a filter can offer only forms that have results.
func (r *Repo) FormCounts(ctx context.Context, businessID string, f ListFilter) ([]FormCount, error) {
	out := []FormCount{}
	f.Form, f.countForms, f.Page, f.Sort = "", &out, 1, ""
	if _, _, err := r.ListForBusiness(ctx, businessID, f); err != nil {
		return nil, err
	}
	return out, nil
}
