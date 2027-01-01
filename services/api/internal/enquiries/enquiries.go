// Package enquiries records AI chat sessions and the leads they generate, so
// a business never silently loses a customer who showed interest in the chat
// widget but didn't place an order. It is deliberately independent of
// internal/assistant: the assistant decides *when* interest was shown, this
// package decides *how* that's stored and surfaced to a business.
package enquiries

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

type Row struct {
	ID                string     `json:"id"`
	CustomerID        *string    `json:"customerId"`
	Mobile            *string    `json:"mobile"`
	FullName          *string    `json:"fullName"`
	Channel           string     `json:"channel"`
	ProductsDiscussed []string   `json:"productsDiscussed"`
	SearchQueries     []string   `json:"searchQueries"`
	Intent            *string    `json:"intent"`
	Status            string     `json:"status"`
	ContactName       *string    `json:"contactName"`
	ContactMobile     *string    `json:"contactMobile"`
	ContactEmail      *string    `json:"contactEmail"`
	Message           *string    `json:"message"`
	CountryCode       *string    `json:"countryCode"`
	FollowUpAt        *time.Time `json:"followUpAt"`
	Notes             *string    `json:"notes"`
	CreatedAt         time.Time  `json:"createdAt"`
	UpdatedAt         time.Time  `json:"updatedAt"`
	// The quote workflow (migration 25).
	QuoteReference *string    `json:"quoteReference"`
	RequestedItems []string   `json:"requestedItems"` // asked for by name, not in the catalogue
	InputSource    *string    `json:"inputSource"`    // search | ai_text | ai_voice | ai_photo
	QuoteAmount    *float64   `json:"quoteAmount"`
	QuoteCurrency  *string    `json:"quoteCurrency"`
	LostReason     *string    `json:"lostReason"`
	ReviewedAt     *time.Time `json:"reviewedAt"`
	QuotedAt       *time.Time `json:"quotedAt"`
	WonAt          *time.Time `json:"wonAt"`
	ClosedAt       *time.Time `json:"closedAt"`
	// What the buyer typed or said, before it became a list (AI helper).
	OriginalInput *string `json:"originalInput"`
	// Prescription files attached (open them via /enquiries/:id/attachments).
	AttachmentCount int `json:"attachmentCount"`
	// How each medicine was chosen (see itemDetail in quotes.go); null for
	// enquiries sent before this was recorded.
	ItemDetails json.RawMessage `json:"itemDetails"`
}

type Repo struct{ pool *db.Pool }

func NewRepo(pool *db.Pool) *Repo { return &Repo{pool: pool} }

// StartOrContinueSession returns an open chat_session for this customer at
// this business, reusing one created within the last 30 minutes (the same
// conversation) or starting a new one.
func (r *Repo) StartOrContinueSession(ctx context.Context, businessID, customerID string) (string, error) {
	var sessionID string
	err := r.pool.QueryRow(ctx, `
		SELECT id::text FROM chat_sessions
		 WHERE business_id = $1 AND customer_id = $2 AND created_at > now() - INTERVAL '30 minutes'
		 ORDER BY created_at DESC LIMIT 1`, businessID, customerID).Scan(&sessionID)
	if err == nil {
		return sessionID, nil
	}
	if !db.IsNoRows(err) {
		return "", fmt.Errorf("find chat session: %w", err)
	}
	err = r.pool.QueryRow(ctx, `
		INSERT INTO chat_sessions (business_id, customer_id, provider)
		VALUES ($1, $2, 'mock')
		RETURNING id::text`, businessID, customerID).Scan(&sessionID)
	if err != nil {
		return "", fmt.Errorf("create chat session: %w", err)
	}
	return sessionID, nil
}

// LogMessage appends one turn to a session's transcript and bumps its
// message count.
func (r *Repo) LogMessage(ctx context.Context, sessionID, role, content string) error {
	if _, err := r.pool.Exec(ctx,
		`INSERT INTO chat_messages (session_id, role, content) VALUES ($1, $2, $3)`,
		sessionID, role, content); err != nil {
		return fmt.Errorf("log chat message: %w", err)
	}
	if _, err := r.pool.Exec(ctx,
		`UPDATE chat_sessions SET message_count = message_count + 1 WHERE id = $1`, sessionID); err != nil {
		return fmt.Errorf("bump chat session: %w", err)
	}
	return nil
}

// MarkEscalated records that a session was handed off (a clinical question,
// or anything the assistant refused to answer) — the business admin's
// enquiries screen can filter to these.
func (r *Repo) MarkEscalated(ctx context.Context, sessionID string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE chat_sessions SET escalated_at = now() WHERE id = $1 AND escalated_at IS NULL`, sessionID)
	if err != nil {
		return fmt.Errorf("mark escalated: %w", err)
	}
	return nil
}

// RecordIntent upserts the open enquiry for a chat session — creating it the
// first time the session shows product/price/purchase intent, and appending
// to it on subsequent turns in the same session, so one conversation yields
// one lead rather than one per message.
func (r *Repo) RecordIntent(ctx context.Context, businessID, customerID, sessionID, intent string, products, queries []string) error {
	var existing string
	err := r.pool.QueryRow(ctx,
		`SELECT id::text FROM enquiries WHERE chat_session_id = $1`, sessionID).Scan(&existing)
	if err == nil {
		_, err := r.pool.Exec(ctx, `
			UPDATE enquiries SET
				products_discussed = (SELECT array_agg(DISTINCT v) FROM unnest(products_discussed || $2::text[]) AS v),
				search_queries = (SELECT array_agg(DISTINCT v) FROM unnest(search_queries || $3::text[]) AS v),
				intent = $4
			 WHERE id = $1`, existing, products, queries, intent)
		if err != nil {
			return fmt.Errorf("update enquiry: %w", err)
		}
		return nil
	}
	if !db.IsNoRows(err) {
		return fmt.Errorf("find enquiry: %w", err)
	}

	var contactName, contactMobile *string
	_ = r.pool.QueryRow(ctx, `
		SELECT u.full_name, u.mobile FROM customer_profiles cp JOIN users u ON u.id = cp.user_id
		 WHERE cp.id = $1`, customerID).Scan(&contactName, &contactMobile)

	_, err = r.pool.Exec(ctx, `
		INSERT INTO enquiries (business_id, customer_id, chat_session_id, channel, products_discussed, search_queries, intent, contact_name, contact_mobile)
		VALUES ($1, $2, $3, 'AI_CHAT', $4, $5, $6, $7, $8)`,
		businessID, customerID, sessionID, products, queries, intent, contactName, contactMobile)
	if err != nil {
		return fmt.Errorf("create enquiry: %w", err)
	}
	return nil
}

// PublicInput is one submission of the website enquiry form.
type PublicInput struct {
	Name        string
	Email       string
	Phone       string
	CountryCode string
	ProductSlug string
	Message     string
}

// CreatePublic stores a website-form enquiry for the storefront's business.
// A product slug is recorded only if it names a real product, so the admin
// screen never shows a visitor-invented product name as if it were ours.
// A withdrawn (inactive) product is refused, like on every other enquiry route.
// It returns the new enquiry's id and the resolved product name ("" if none).
func (r *Repo) CreatePublic(ctx context.Context, businessID string, in PublicInput) (string, string, error) {
	products := []string{}
	if in.ProductSlug != "" {
		var name string
		var active bool
		err := r.pool.QueryRow(ctx, `SELECT name, is_active FROM products WHERE slug = $1`, in.ProductSlug).Scan(&name, &active)
		if err == nil && !active {
			return "", "", httpx.ErrValidation.WithMessage("This product is no longer listed, so we can't take an enquiry for it.")
		}
		if err == nil {
			products = append(products, name)
		} else if !db.IsNoRows(err) {
			return "", "", fmt.Errorf("look up enquiry product: %w", err)
		}
	}
	var id string
	err := r.pool.QueryRow(ctx, `
		INSERT INTO enquiries (business_id, channel, products_discussed, intent, contact_name, contact_email, contact_mobile, message, country_code)
		VALUES ($1, 'WEB_FORM', $2, 'website enquiry', $3, $4, NULLIF($5, ''), $6, NULLIF($7, ''))
		RETURNING id::text`,
		businessID, products, in.Name, in.Email, in.Phone, in.Message, in.CountryCode).Scan(&id)
	if err != nil {
		return "", "", fmt.Errorf("create web enquiry: %w", err)
	}
	productName := ""
	if len(products) > 0 {
		productName = products[0]
	}
	return id, productName, nil
}

// ---------------------------------------------------------------- business admin

var rowColumns = `
	e.id::text, e.customer_id::text, u.mobile, u.full_name, e.channel, e.products_discussed, e.search_queries,
	e.intent, e.status, e.contact_name, e.contact_mobile, e.contact_email, e.message, e.country_code, e.follow_up_at, e.notes,
	e.created_at, e.updated_at,
	e.quote_reference, e.requested_items, e.input_source, e.quote_amount::float8, e.quote_currency, e.lost_reason,
	e.reviewed_at, e.quoted_at, e.won_at, e.closed_at,
	e.original_input, (SELECT count(*) FROM enquiry_attachments a WHERE a.enquiry_id = e.id)::int, e.item_details`

func scanRow(row interface{ Scan(...any) error }) (*Row, error) {
	var r Row
	if err := row.Scan(&r.ID, &r.CustomerID, &r.Mobile, &r.FullName, &r.Channel, &r.ProductsDiscussed, &r.SearchQueries,
		&r.Intent, &r.Status, &r.ContactName, &r.ContactMobile, &r.ContactEmail, &r.Message, &r.CountryCode, &r.FollowUpAt, &r.Notes,
		&r.CreatedAt, &r.UpdatedAt,
		&r.QuoteReference, &r.RequestedItems, &r.InputSource, &r.QuoteAmount, &r.QuoteCurrency, &r.LostReason,
		&r.ReviewedAt, &r.QuotedAt, &r.WonAt, &r.ClosedAt,
		&r.OriginalInput, &r.AttachmentCount, &r.ItemDetails); err != nil {
		return nil, err
	}
	return &r, nil
}

// Filter narrows the admin list. Every field is optional.
type Filter struct {
	Status  string
	Country string
	Source  string // an input_source, or a channel (WEB_FORM, OTHER, AI_CHAT)
	Query   string // name, phone, email, reference, product or requested item
	From    *time.Time
	To      *time.Time // exclusive
}

// List returns a business's enquiries, newest first.
func (r *Repo) List(ctx context.Context, businessID string, f Filter) ([]*Row, error) {
	where := []string{"e.business_id = $1"}
	args := []any{businessID}
	add := func(cond string, v any) {
		args = append(args, v)
		where = append(where, strings.ReplaceAll(cond, "$?", fmt.Sprintf("$%d", len(args))))
	}
	if f.Status != "" {
		add("e.status = $?", f.Status)
	}
	if f.Country != "" {
		add("e.country_code = $?", strings.ToUpper(f.Country))
	}
	if f.Source != "" {
		add("(e.input_source = $? OR e.channel = $?)", f.Source)
	}
	if f.From != nil {
		add("e.created_at >= $?", *f.From)
	}
	if f.To != nil {
		add("e.created_at < $?", *f.To)
	}
	if q := strings.TrimSpace(f.Query); q != "" {
		add(`(e.contact_name ILIKE $? OR e.contact_mobile ILIKE $? OR e.contact_email::text ILIKE $?
		      OR e.quote_reference ILIKE $? OR e.message ILIKE $?
		      OR array_to_string(e.products_discussed, ' ') ILIKE $? OR array_to_string(e.requested_items, ' ') ILIKE $?)`,
			"%"+escapeLike(q)+"%")
	}
	rows, err := r.pool.Query(ctx, fmt.Sprintf(`
		SELECT %s
		  FROM enquiries e
		  LEFT JOIN customer_profiles cp ON cp.id = e.customer_id
		  LEFT JOIN users u ON u.id = cp.user_id
		 WHERE %s
		 ORDER BY e.created_at DESC
		 LIMIT 2000`, rowColumns, strings.Join(where, " AND ")), args...)
	if err != nil {
		return nil, fmt.Errorf("list enquiries: %w", err)
	}
	defer rows.Close()
	out := []*Row{}
	for rows.Next() {
		row, err := scanRow(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(s)
}

// Statuses, in workflow order. A sale (WON) is set only by a person.
var Statuses = []string{"NEW", "UNDER_REVIEW", "QUOTE_PREPARED", "QUOTE_SENT", "WON", "LOST", "NO_RESPONSE", "CANCELLED"}

func validStatus(s string) bool {
	for _, x := range Statuses {
		if x == s {
			return true
		}
	}
	return false
}

// UpdateInput is a business's edit to one enquiry. Nil pointers clear the
// field; the form always sends the whole record.
type UpdateInput struct {
	Status        string
	Notes         *string
	FollowUpAt    *time.Time
	QuoteAmount   *float64
	QuoteCurrency *string
	LostReason    *string
	ChangedBy     string // user id, for the audit log
}

// Update sets one of a business's own enquiries' status and outcome, stamps
// when each step first happened, and logs a status change.
func (r *Repo) Update(ctx context.Context, businessID, enquiryID string, in UpdateInput) (*Row, error) {
	if !validStatus(in.Status) {
		return nil, httpx.ErrValidation.WithFields(map[string]string{"status": "Invalid enquiry status."})
	}
	if in.QuoteAmount != nil && (*in.QuoteAmount < 0 || *in.QuoteAmount > 1e10) {
		return nil, httpx.ErrValidation.WithFields(map[string]string{"quoteAmount": "Enter an amount of 0 or more."})
	}
	if in.QuoteAmount != nil && (in.QuoteCurrency == nil || !currencyRe.MatchString(*in.QuoteCurrency)) {
		return nil, httpx.ErrValidation.WithFields(map[string]string{"quoteCurrency": "Choose the quote's currency."})
	}
	if in.QuoteAmount == nil {
		in.QuoteCurrency = nil
	}
	if in.Status != "LOST" {
		in.LostReason = nil
	}
	if in.LostReason != nil && len(*in.LostReason) > 300 {
		return nil, httpx.ErrValidation.WithFields(map[string]string{"lostReason": "Keep the reason under 300 characters."})
	}
	var changedBy *string
	if in.ChangedBy != "" {
		changedBy = &in.ChangedBy
	}
	err := r.pool.InTx(ctx, func(q db.Querier) error {
		var from string
		if err := q.QueryRow(ctx, `SELECT status FROM enquiries WHERE id = $1 AND business_id = $2 FOR UPDATE`,
			enquiryID, businessID).Scan(&from); err != nil {
			if db.IsNoRows(err) {
				return httpx.ErrNotFound
			}
			return fmt.Errorf("lock enquiry: %w", err)
		}
		if _, err := q.Exec(ctx, `
			UPDATE enquiries SET status = $2, notes = $3, follow_up_at = $4,
			       quote_amount = $5, quote_currency = $6, lost_reason = $7,
			       reviewed_at = COALESCE(reviewed_at, CASE WHEN $2 <> 'NEW' THEN now() END),
			       quoted_at   = CASE WHEN $2 IN ('QUOTE_SENT', 'WON', 'LOST', 'NO_RESPONSE', 'CANCELLED') THEN quoted_at
			                          ELSE NULL END,
			       won_at      = CASE WHEN $2 = 'WON' THEN COALESCE(won_at, now()) END,
			       closed_at   = CASE WHEN $2 IN ('WON', 'LOST', 'NO_RESPONSE', 'CANCELLED') THEN COALESCE(closed_at, now()) END
			 WHERE id = $1`,
			enquiryID, in.Status, in.Notes, in.FollowUpAt, in.QuoteAmount, in.QuoteCurrency, in.LostReason); err != nil {
			return fmt.Errorf("update enquiry: %w", err)
		}
		// The quote counts as sent the first time the status says so (or
		// jumps past it); going back before QUOTE_SENT clears it above.
		if in.Status == "QUOTE_SENT" || in.Status == "WON" {
			if _, err := q.Exec(ctx, `UPDATE enquiries SET quoted_at = COALESCE(quoted_at, now()) WHERE id = $1`, enquiryID); err != nil {
				return fmt.Errorf("stamp quote: %w", err)
			}
		}
		if from != in.Status {
			if _, err := q.Exec(ctx, `
				INSERT INTO enquiry_status_events (enquiry_id, from_status, to_status, changed_by) VALUES ($1, $2, $3, $4)`,
				enquiryID, from, in.Status, changedBy); err != nil {
				return fmt.Errorf("log status change: %w", err)
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return r.Get(ctx, businessID, enquiryID)
}

var currencyRe = regexp.MustCompile(`^[A-Z]{3}$`)

// Get returns one of a business's enquiries.
func (r *Repo) Get(ctx context.Context, businessID, enquiryID string) (*Row, error) {
	row, err := scanRow(r.pool.QueryRow(ctx, fmt.Sprintf(`
		SELECT %s FROM enquiries e
		  LEFT JOIN customer_profiles cp ON cp.id = e.customer_id
		  LEFT JOIN users u ON u.id = cp.user_id
		 WHERE e.id = $1 AND e.business_id = $2`, rowColumns), enquiryID, businessID))
	if db.IsNoRows(err) {
		return nil, httpx.ErrNotFound
	}
	return row, err
}

// StatusEvent is one entry of an enquiry's status history.
type StatusEvent struct {
	FromStatus *string   `json:"fromStatus"`
	ToStatus   string    `json:"toStatus"`
	ChangedBy  *string   `json:"changedBy"` // the staff member's name or email
	CreatedAt  time.Time `json:"createdAt"`
}

// Events returns an enquiry's status history, oldest first.
func (r *Repo) Events(ctx context.Context, businessID, enquiryID string) ([]StatusEvent, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT ev.from_status, ev.to_status, COALESCE(u.full_name, u.email::text), ev.created_at
		  FROM enquiry_status_events ev
		  JOIN enquiries e ON e.id = ev.enquiry_id AND e.business_id = $2
		  LEFT JOIN users u ON u.id = ev.changed_by
		 WHERE ev.enquiry_id = $1
		 ORDER BY ev.created_at`, enquiryID, businessID)
	if err != nil {
		return nil, fmt.Errorf("enquiry events: %w", err)
	}
	defer rows.Close()
	out := []StatusEvent{}
	for rows.Next() {
		var e StatusEvent
		if err := rows.Scan(&e.FromStatus, &e.ToStatus, &e.ChangedBy, &e.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}
