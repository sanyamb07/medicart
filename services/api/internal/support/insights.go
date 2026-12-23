package support

import (
	"context"
	"time"
)

type Count struct {
	Key   string `json:"key"`
	Count int    `json:"count"`
}

// Insights: support, accuracy and trust figures for one period.
type Insights struct {
	Support struct {
		Questions   int     `json:"questions"`
		Answered    int     `json:"answered"`
		Unanswered  int     `json:"unanswered"`
		Escalated   int     `json:"escalated"`
		Redirected  int     `json:"redirected"` // medicine names sent to the finder
		Clinical    int     `json:"clinical"`
		Health      int     `json:"health"`    // symptom conversations (general information only)
		Emergency   int     `json:"emergency"` // told to get emergency help
		ProductInfo int     `json:"productInfo"`
		TopArticles []Count `json:"topArticles"`
		Unknown     []Count `json:"unknown"` // questions with no confirmed answer
		Requests    []Count `json:"requests"`
		Open        int     `json:"open"`
	} `json:"support"`
	Accuracy struct {
		Names       int     `json:"names"`
		ByConfirm   []Count `json:"byConfirm"`
		BySource    []Count `json:"bySource"`
		NotFound    []Count `json:"notFound"`
		Incomplete  []Count `json:"incomplete"`
		Corrections int     `json:"corrections"` // open, staff-reviewed
	} `json:"accuracy"`
	Trust struct {
		Reports     []Count `json:"reports"`
		Open        int     `json:"open"`
		StatusCheck int     `json:"statusChecks"`
	} `json:"trust"`
}

func (r *Repo) counts(ctx context.Context, sql string, args ...any) ([]Count, error) {
	rows, err := r.db.Query(ctx, sql, args...)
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

func (r *Repo) Insights(ctx context.Context, businessID string, from, to time.Time) (*Insights, error) {
	in := &Insights{}
	s := &in.Support
	err := r.db.QueryRow(ctx, `
		SELECT count(*) FILTER (WHERE kind IN ('answered', 'unanswered', 'escalated', 'status_check', 'medicine_redirect', 'clinical', 'health', 'emergency', 'product_info')),
		       count(*) FILTER (WHERE kind = 'answered'), count(*) FILTER (WHERE kind = 'unanswered'),
		       count(*) FILTER (WHERE kind = 'escalated'), count(*) FILTER (WHERE kind = 'medicine_redirect'),
		       count(*) FILTER (WHERE kind = 'clinical'), count(*) FILTER (WHERE kind = 'status_check'),
		       count(*) FILTER (WHERE kind = 'health'), count(*) FILTER (WHERE kind = 'emergency'), count(*) FILTER (WHERE kind = 'product_info')
		FROM support_events WHERE business_id = $1 AND created_at >= $2 AND created_at < $3`,
		businessID, from, to).Scan(&s.Questions, &s.Answered, &s.Unanswered, &s.Escalated, &s.Redirected, &s.Clinical, &in.Trust.StatusCheck,
		&s.Health, &s.Emergency, &s.ProductInfo)
	if err != nil {
		return nil, err
	}
	steps := []struct {
		dst *[]Count
		sql string
	}{
		{&s.TopArticles, `SELECT article, count(*) FROM support_events WHERE business_id = $1 AND created_at >= $2 AND created_at < $3
			AND article IS NOT NULL AND kind IN ('answered', 'unanswered', 'escalated', 'status_check') GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`},
		{&s.Unknown, `SELECT lower(query), count(*) FROM support_events WHERE business_id = $1 AND created_at >= $2 AND created_at < $3
			AND kind = 'unanswered' AND query IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 15`},
		{&s.Requests, `SELECT category, count(*) FROM support_requests WHERE business_id = $1 AND created_at >= $2 AND created_at < $3
			AND kind = 'help' GROUP BY 1 ORDER BY 2 DESC`},
		{&in.Accuracy.ByConfirm, `SELECT confirm, count(*) FROM match_events WHERE business_id = $1 AND created_at >= $2 AND created_at < $3
			GROUP BY 1 ORDER BY 2 DESC`},
		{&in.Accuracy.BySource, `SELECT source, count(*) FROM match_events WHERE business_id = $1 AND created_at >= $2 AND created_at < $3
			GROUP BY 1 ORDER BY 2 DESC`},
		{&in.Accuracy.NotFound, `SELECT lower(query), count(*) FROM match_events WHERE business_id = $1 AND created_at >= $2 AND created_at < $3
			AND confirm = 'none' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 15`},
		{&in.Accuracy.Incomplete, `SELECT lower(query), count(*) FROM match_events WHERE business_id = $1 AND created_at >= $2 AND created_at < $3
			AND confirm = 'incomplete' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`},
		{&in.Trust.Reports, `SELECT coalesce(report_type, 'other'), count(*) FROM support_requests WHERE business_id = $1
			AND created_at >= $2 AND created_at < $3 AND kind = 'report' GROUP BY 1 ORDER BY 2 DESC`},
	}
	for _, st := range steps {
		if *st.dst, err = r.counts(ctx, st.sql, businessID, from, to); err != nil {
			return nil, err
		}
	}
	for _, c := range in.Accuracy.ByConfirm {
		in.Accuracy.Names += c.Count
	}
	err = r.db.QueryRow(ctx, `
		SELECT count(*) FILTER (WHERE kind = 'help' AND status NOT IN ('RESOLVED', 'CLOSED')),
		       count(*) FILTER (WHERE kind = 'report' AND status NOT IN ('RESOLVED', 'CLOSED')),
		       (SELECT count(*) FROM match_corrections WHERE business_id = $1 AND status = 'open')
		FROM support_requests WHERE business_id = $1`, businessID).Scan(&s.Open, &in.Trust.Open, &in.Accuracy.Corrections)
	return in, err
}
