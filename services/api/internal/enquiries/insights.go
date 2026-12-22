package enquiries

import (
	"context"
	"fmt"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// Insights summarises a business's enquiries over a period: what buyers ask
// for (and what the catalogue lacks), where they come from, how far each
// enquiry got and how quickly staff replied. Counts only: no contact details.
type Insights struct {
	From         time.Time        `json:"from"`
	To           time.Time        `json:"to"` // exclusive
	Total        int              `json:"total"`
	ByStatus     map[string]int   `json:"byStatus"`
	Funnel       Funnel           `json:"funnel"`
	ByCountry    []Count          `json:"byCountry"`
	BySource     []Count          `json:"bySource"`
	ByDay        []Count          `json:"byDay"`
	TopProducts  []Demand         `json:"topProducts"`
	Unmet        []Demand         `json:"unmet"`
	LostReasons  []Count          `json:"lostReasons"`
	WonValue     []CurrencyAmount `json:"wonValue"`
	QuotedValue  []CurrencyAmount `json:"quotedValue"`
	ReviewHours  *Hours           `json:"reviewHours"` // received → first reviewed
	QuoteHours   *Hours           `json:"quoteHours"`  // received → quote sent
	OpenOverdue  int              `json:"openOverdue"` // still NEW after 24 hours
	RepeatBuyers int              `json:"repeatBuyers"`
}

type Funnel struct {
	Received   int `json:"received"`
	Reviewed   int `json:"reviewed"`
	QuoteSent  int `json:"quoteSent"`
	Won        int `json:"won"`
	Lost       int `json:"lost"`
	NoResponse int `json:"noResponse"`
	Cancelled  int `json:"cancelled"`
	Open       int `json:"open"`
}

type Count struct {
	Key   string `json:"key"`
	Count int    `json:"count"`
}

// Demand is one medicine: how many enquiries named it and the quantity asked.
type Demand struct {
	Name      string `json:"name"`
	Enquiries int    `json:"enquiries"`
	Qty       int    `json:"qty"`
}

type CurrencyAmount struct {
	Currency string  `json:"currency"`
	Amount   float64 `json:"amount"`
	Count    int     `json:"count"`
}

type Hours struct {
	Median float64 `json:"median"`
	Count  int     `json:"count"`
}

// Items are stored as "NAME x QTY" (quantity optional); these split them.
const (
	itemName = `upper(trim(regexp_replace(item, '\s+x\s+[0-9]+\s*$', '', 'i')))`
	itemQty  = `coalesce((regexp_match(item, '\s+x\s+([0-9]+)\s*$', 'i'))[1]::int, 1)`
)

func (r *Repo) Insights(ctx context.Context, businessID string, from, to time.Time) (*Insights, error) {
	in := &Insights{From: from, To: to, ByStatus: map[string]int{}}
	scope := `business_id = $1 AND created_at >= $2 AND created_at < $3`
	args := []any{businessID, from, to}

	rows, err := r.pool.Query(ctx, `SELECT status, count(*) FROM enquiries WHERE `+scope+` GROUP BY 1`, args...)
	if err != nil {
		return nil, fmt.Errorf("insights status: %w", err)
	}
	for rows.Next() {
		var s string
		var n int
		if err := rows.Scan(&s, &n); err != nil {
			rows.Close()
			return nil, err
		}
		in.ByStatus[s] = n
		in.Total += n
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	f := &in.Funnel
	f.Received = in.Total
	f.Won, f.Lost, f.NoResponse, f.Cancelled = in.ByStatus["WON"], in.ByStatus["LOST"], in.ByStatus["NO_RESPONSE"], in.ByStatus["CANCELLED"]
	f.Open = in.Total - f.Won - f.Lost - f.NoResponse - f.Cancelled
	var reviewMed, quoteMed *float64
	var reviewN, quoteN int
	if err := r.pool.QueryRow(ctx, `
		SELECT count(*) FILTER (WHERE reviewed_at IS NOT NULL OR status <> 'NEW'),
		       count(*) FILTER (WHERE quoted_at IS NOT NULL OR status IN ('QUOTE_SENT','WON')),
		       count(*) FILTER (WHERE status = 'NEW' AND created_at < now() - interval '24 hours'),
		       percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM reviewed_at - created_at) / 3600)
		         FILTER (WHERE reviewed_at IS NOT NULL),
		       count(*) FILTER (WHERE reviewed_at IS NOT NULL),
		       percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM quoted_at - created_at) / 3600)
		         FILTER (WHERE quoted_at IS NOT NULL),
		       count(*) FILTER (WHERE quoted_at IS NOT NULL)
		  FROM enquiries WHERE `+scope, args...).Scan(&f.Reviewed, &f.QuoteSent, &in.OpenOverdue,
		&reviewMed, &reviewN, &quoteMed, &quoteN); err != nil {
		return nil, fmt.Errorf("insights funnel: %w", err)
	}
	in.ReviewHours, in.QuoteHours = hours(reviewMed, reviewN), hours(quoteMed, quoteN)

	counts := func(sql string, limit int) ([]Count, error) {
		rows, err := r.pool.Query(ctx, fmt.Sprintf(sql, scope)+fmt.Sprintf(" LIMIT %d", limit), args...)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []Count{}
		for rows.Next() {
			var c Count
			if err := rows.Scan(&c.Key, &c.Count); err != nil {
				return nil, err
			}
			out = append(out, c)
		}
		return out, rows.Err()
	}
	if in.ByCountry, err = counts(`SELECT coalesce(country_code, '—'), count(*) FROM enquiries WHERE %s GROUP BY 1 ORDER BY 2 DESC, 1`, 20); err != nil {
		return nil, fmt.Errorf("insights country: %w", err)
	}
	if in.BySource, err = counts(`SELECT coalesce(input_source, channel), count(*) FROM enquiries WHERE %s GROUP BY 1 ORDER BY 2 DESC, 1`, 20); err != nil {
		return nil, fmt.Errorf("insights source: %w", err)
	}
	if in.ByDay, err = counts(`SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'), count(*) FROM enquiries WHERE %s GROUP BY 1 ORDER BY 1`, 400); err != nil {
		return nil, fmt.Errorf("insights days: %w", err)
	}
	if in.LostReasons, err = counts(`SELECT coalesce(nullif(trim(lost_reason), ''), 'No reason given'), count(*) FROM enquiries WHERE %s AND status = 'LOST' GROUP BY 1 ORDER BY 2 DESC, 1`, 20); err != nil {
		return nil, fmt.Errorf("insights lost: %w", err)
	}
	if err := r.pool.QueryRow(ctx, `
		SELECT count(*) FROM (
		  SELECT 1 FROM enquiries WHERE `+scope+` AND coalesce(contact_mobile, contact_email::text) IS NOT NULL
		   GROUP BY coalesce(contact_mobile, lower(contact_email::text)) HAVING count(*) > 1) t`, args...).Scan(&in.RepeatBuyers); err != nil {
		return nil, fmt.Errorf("insights repeat: %w", err)
	}

	demand := func(col string) ([]Demand, error) {
		rows, err := r.pool.Query(ctx, fmt.Sprintf(`
			SELECT name, count(DISTINCT id), sum(qty)::int FROM (
			  SELECT e.id, %s AS name, %s AS qty
			    FROM enquiries e, unnest(e.%s) AS item
			   WHERE e.%s) t
			 WHERE name <> '' GROUP BY 1 ORDER BY 2 DESC, 3 DESC, 1 LIMIT 25`, itemName, itemQty, col,
			"business_id = $1 AND e.created_at >= $2 AND e.created_at < $3"), args...)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []Demand{}
		for rows.Next() {
			var d Demand
			if err := rows.Scan(&d.Name, &d.Enquiries, &d.Qty); err != nil {
				return nil, err
			}
			out = append(out, d)
		}
		return out, rows.Err()
	}
	if in.TopProducts, err = demand("products_discussed"); err != nil {
		return nil, fmt.Errorf("insights products: %w", err)
	}
	if in.Unmet, err = demand("requested_items"); err != nil {
		return nil, fmt.Errorf("insights unmet: %w", err)
	}

	value := func(cond string) ([]CurrencyAmount, error) {
		rows, err := r.pool.Query(ctx, `
			SELECT quote_currency, sum(quote_amount)::float8, count(*) FROM enquiries
			 WHERE `+scope+` AND quote_amount IS NOT NULL AND quote_currency IS NOT NULL AND `+cond+`
			 GROUP BY 1 ORDER BY 2 DESC`, args...)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []CurrencyAmount{}
		for rows.Next() {
			var v CurrencyAmount
			if err := rows.Scan(&v.Currency, &v.Amount, &v.Count); err != nil {
				return nil, err
			}
			out = append(out, v)
		}
		return out, rows.Err()
	}
	if in.WonValue, err = value(`status = 'WON'`); err != nil {
		return nil, fmt.Errorf("insights won: %w", err)
	}
	if in.QuotedValue, err = value(`quoted_at IS NOT NULL`); err != nil {
		return nil, fmt.Errorf("insights quoted: %w", err)
	}
	return in, nil
}

func hours(median *float64, n int) *Hours {
	if median == nil || n == 0 {
		return nil
	}
	return &Hours{Median: *median, Count: n}
}

func (h *Handlers) insights(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	to := time.Now().AddDate(0, 0, 1).Truncate(24 * time.Hour)
	from := to.AddDate(0, 0, -30)
	for _, d := range []struct {
		key  string
		dst  *time.Time
		days int
	}{{"from", &from, 0}, {"to", &to, 1}} {
		if v := c.Query(d.key); v != "" {
			t, err := time.Parse("2006-01-02", v)
			if err != nil {
				httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{d.key: "Use a date like 2026-12-31."}))
				return
			}
			*d.dst = t.AddDate(0, 0, d.days)
		}
	}
	if !from.Before(to) || to.Sub(from) > 3*366*24*time.Hour {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"from": "Choose a period of up to three years, ending after it starts."}))
		return
	}
	in, err := h.repo.Insights(c.Request.Context(), businessID, from, to)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, in)
}
