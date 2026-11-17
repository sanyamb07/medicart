// Package privacy implements consent records and data-subject requests
// (export and deletion) for customers.
//
// Deletion is anonymisation, not row removal: orders and prescriptions are
// pharmacy and tax records that must be kept for a legally defined period,
// so they are retained (and the request records that they were). Everything
// else that identifies the person — login identity, name, saved addresses,
// sessions, consents, chat transcripts — is erased. Retention periods per
// market still need legal confirmation; no automatic purge job exists yet.
package privacy

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/sanyam/medicart/services/api/internal/audit"
	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// PolicyVersion is recorded with every consent change.
const PolicyVersion = "2026-11-17"

var Purposes = []string{"MARKETING", "WHATSAPP", "ANALYTICS"}

type Service struct {
	pool *db.Pool
	rec  *audit.Recorder
}

func NewService(pool *db.Pool, rec *audit.Recorder) *Service { return &Service{pool: pool, rec: rec} }

type Consent struct {
	Purpose   string     `json:"purpose"`
	Granted   bool       `json:"granted"`
	UpdatedAt *time.Time `json:"updatedAt"`
}

// Consents returns the current state per purpose (not granted until a
// grant is recorded).
func (s *Service) Consents(ctx context.Context, userID string) ([]Consent, error) {
	out := []Consent{}
	for _, p := range Purposes {
		c := Consent{Purpose: p}
		err := s.pool.QueryRow(ctx, `SELECT granted, created_at FROM consent_events WHERE user_id = $1 AND purpose = $2
			ORDER BY created_at DESC, id DESC LIMIT 1`, userID, p).Scan(&c.Granted, &c.UpdatedAt)
		if err != nil && !db.IsNoRows(err) {
			return nil, err
		}
		out = append(out, c)
	}
	return out, nil
}

// SetConsent records a change and keeps the profile flags in sync.
func (s *Service) SetConsent(ctx context.Context, userID, purpose string, granted bool, source string) error {
	valid := false
	for _, p := range Purposes {
		valid = valid || p == purpose
	}
	if !valid {
		return httpx.ErrValidation.WithMessage("Unknown consent purpose.")
	}
	return s.pool.InTx(ctx, func(q db.Querier) error {
		if _, err := q.Exec(ctx, `INSERT INTO consent_events (user_id, purpose, granted, policy_version, source) VALUES ($1,$2,$3,$4,$5)`,
			userID, purpose, granted, PolicyVersion, source); err != nil {
			return err
		}
		switch purpose {
		case "MARKETING":
			_, err := q.Exec(ctx, `UPDATE customer_profiles SET marketing_opt_in = $2 WHERE user_id = $1`, userID, granted)
			return err
		case "WHATSAPP":
			_, err := q.Exec(ctx, `UPDATE customer_profiles SET whatsapp_opt_in = $2 WHERE user_id = $1`, userID, granted)
			return err
		}
		return nil
	})
}

// Export assembles everything held about a customer, as JSON-ready data.
// Prescription files themselves are not embedded (they are viewable through
// the existing signed-URL endpoint); their metadata is.
func (s *Service) Export(ctx context.Context, userID string) (map[string]any, error) {
	q := func(sql string, args ...any) ([]map[string]any, error) {
		rows, err := s.pool.Query(ctx, `SELECT COALESCE(jsonb_agg(t), '[]'::jsonb) FROM (`+sql+`) t`, args...)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		var raw []byte
		if rows.Next() {
			if err := rows.Scan(&raw); err != nil {
				return nil, err
			}
		}
		var out []map[string]any
		return out, json.Unmarshal(raw, &out)
	}
	sections := map[string]string{
		"account": `SELECT u.id, u.mobile, u.email, u.full_name, u.created_at, u.last_login_at,
		                   cp.marketing_opt_in, cp.whatsapp_opt_in
		              FROM users u LEFT JOIN customer_profiles cp ON cp.user_id = u.id WHERE u.id = $1`,
		"addresses": `SELECT a.label, a.recipient_name, a.mobile, a.line1, a.line2, a.landmark, a.city, a.state, a.pin_code, a.created_at
		                FROM addresses a JOIN customer_profiles cp ON cp.id = a.customer_id
		               WHERE cp.user_id = $1 AND NOT a.is_deleted`,
		"orders": `SELECT o.reference, o.status, o.placed_at, o.currency, o.subtotal_paise, o.delivery_fee_paise, o.total_paise,
		                  o.recipient_name, o.contact_mobile, o.contact_email, o.address_line1, o.address_line2, o.city, o.state, o.pin_code,
		                  (SELECT jsonb_agg(jsonb_build_object('product', i.product_name, 'qty', i.qty, 'unitPrice', i.unit_price_paise))
		                     FROM order_items i WHERE i.order_id = o.id) AS items
		             FROM orders o JOIN customer_profiles cp ON cp.id = o.customer_id WHERE cp.user_id = $1 ORDER BY o.placed_at`,
		"prescriptions": `SELECT p.id, p.status, p.original_name, p.content_type, p.size_bytes, p.doctor_name, p.issued_on, p.valid_until, p.uploaded_at
		                    FROM prescriptions p JOIN customer_profiles cp ON cp.id = p.customer_id WHERE cp.user_id = $1`,
		"consentHistory": `SELECT purpose, granted, policy_version, source, created_at FROM consent_events WHERE user_id = $1 ORDER BY created_at`,
		"dataRequests":   `SELECT kind, status, requested_at, completed_at FROM data_requests WHERE user_id = $1 ORDER BY requested_at`,
	}
	out := map[string]any{"generatedAt": time.Now().UTC(), "policyVersion": PolicyVersion}
	for name, sql := range sections {
		rows, err := q(sql, userID)
		if err != nil {
			return nil, fmt.Errorf("export %s: %w", name, err)
		}
		out[name] = rows
	}
	s.rec.Record(ctx, audit.Entry{ActorID: &userID, Action: "privacy.export", EntityType: "user", EntityID: userID})
	return out, nil
}

type Request struct {
	ID          string     `json:"id"`
	UserID      string     `json:"userId"`
	Kind        string     `json:"kind"`
	Status      string     `json:"status"`
	Notes       *string    `json:"notes"`
	RequestedAt time.Time  `json:"requestedAt"`
	CompletedAt *time.Time `json:"completedAt"`
}

// RequestDeletion opens a deletion request (one open request at a time).
func (s *Service) RequestDeletion(ctx context.Context, userID string) (*Request, error) {
	var r Request
	err := s.pool.QueryRow(ctx, `INSERT INTO data_requests (user_id, kind) VALUES ($1, 'DELETE')
		RETURNING id::text, user_id::text, kind, status, notes, requested_at, completed_at`, userID).
		Scan(&r.ID, &r.UserID, &r.Kind, &r.Status, &r.Notes, &r.RequestedAt, &r.CompletedAt)
	if db.IsUniqueViolation(err) {
		return nil, httpx.ErrConflict.WithMessage("You already have a deletion request in progress.")
	}
	if err != nil {
		return nil, err
	}
	s.rec.Record(ctx, audit.Entry{ActorID: &userID, Action: "privacy.deletion_requested", EntityType: "data_request", EntityID: r.ID})
	return &r, nil
}

func (s *Service) ListRequests(ctx context.Context, status string) ([]Request, error) {
	rows, err := s.pool.Query(ctx, `SELECT id::text, user_id::text, kind, status, notes, requested_at, completed_at
		FROM data_requests WHERE ($1 = '' OR status = $1) ORDER BY requested_at`, status)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Request{}
	for rows.Next() {
		var r Request
		if err := rows.Scan(&r.ID, &r.UserID, &r.Kind, &r.Status, &r.Notes, &r.RequestedAt, &r.CompletedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// CompleteDeletion anonymises the account in one transaction and records
// what was erased and what was retained.
func (s *Service) CompleteDeletion(ctx context.Context, staffID, requestID string) (*Request, error) {
	var out Request
	err := s.pool.InTx(ctx, func(q db.Querier) error {
		var userID, kind, status string
		err := q.QueryRow(ctx, `SELECT user_id::text, kind, status FROM data_requests WHERE id = $1 FOR UPDATE`, requestID).Scan(&userID, &kind, &status)
		if db.IsNoRows(err) {
			return httpx.ErrNotFound
		}
		if err != nil {
			return err
		}
		if kind != "DELETE" || status != "PENDING" {
			return httpx.ErrConflict.WithMessage("This request is not an open deletion request.")
		}
		var staffRole bool
		if err := q.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM business_staff WHERE user_id = $1)
			     OR EXISTS(SELECT 1 FROM platform_admins WHERE user_id = $1)
			     OR EXISTS(SELECT 1 FROM user_roles WHERE user_id = $1 AND role_code <> 'CUSTOMER')
			     OR EXISTS(SELECT 1 FROM users WHERE id = $1 AND password_hash IS NOT NULL)`,
			userID).Scan(&staffRole); err != nil {
			return err
		}
		if staffRole {
			return httpx.ErrConflict.WithMessage("This account also has staff access; remove that first.")
		}
		var orders, prescriptions int
		_ = q.QueryRow(ctx, `SELECT count(*) FROM orders o JOIN customer_profiles cp ON cp.id = o.customer_id WHERE cp.user_id = $1`, userID).Scan(&orders)
		_ = q.QueryRow(ctx, `SELECT count(*) FROM prescriptions p JOIN customer_profiles cp ON cp.id = p.customer_id WHERE cp.user_id = $1`, userID).Scan(&prescriptions)

		steps := []string{
			`DELETE FROM sessions WHERE user_id = $1`,
			`UPDATE customer_profiles SET default_address_id = NULL, marketing_opt_in = FALSE, whatsapp_opt_in = FALSE WHERE user_id = $1`,
			`DELETE FROM addresses WHERE customer_id IN (SELECT id FROM customer_profiles WHERE user_id = $1)`,
			`DELETE FROM chat_sessions WHERE customer_id IN (SELECT id FROM customer_profiles WHERE user_id = $1)`,
			`DELETE FROM consent_events WHERE user_id = $1`,
			`UPDATE users SET mobile = NULL, email = 'erased-' || id::text || '@invalid', full_name = NULL, password_hash = NULL,
			        is_active = FALSE, anonymised_at = now() WHERE id = $1`,
		}
		for _, sql := range steps {
			if _, err := q.Exec(ctx, sql, userID); err != nil {
				return fmt.Errorf("erase: %w", err)
			}
		}
		notes := fmt.Sprintf("Erased: login identity, name, saved addresses, sessions, consents, chat transcripts. "+
			"Retained under legal record-keeping: %d order(s), %d prescription record(s).", orders, prescriptions)
		if err := q.QueryRow(ctx, `UPDATE data_requests SET status = 'COMPLETED', completed_at = now(), handled_by = $2, notes = $3 WHERE id = $1
			RETURNING id::text, user_id::text, kind, status, notes, requested_at, completed_at`, requestID, staffID, notes).
			Scan(&out.ID, &out.UserID, &out.Kind, &out.Status, &out.Notes, &out.RequestedAt, &out.CompletedAt); err != nil {
			return err
		}
		return s.rec.RecordTx(ctx, q, audit.Entry{ActorID: &staffID, Action: "privacy.deletion_completed", EntityType: "user", EntityID: userID,
			Metadata: map[string]any{"request_id": requestID, "orders_retained": orders, "prescriptions_retained": prescriptions}})
	})
	if err != nil {
		return nil, err
	}
	return &out, nil
}
