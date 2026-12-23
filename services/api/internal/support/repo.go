package support

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
)

type Repo struct{ db *db.Pool }

func NewRepo(pool *db.Pool) *Repo { return &Repo{db: pool} }

var ErrNotFound = errors.New("not found")

const articleCols = `id::text, coalesce(slug, ''), category, question, answer, keywords, coalesce(quick_action, ''), related,
	sort_order, is_active, needs_business_input, to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`

func scanArticle(row pgx.Row) (Article, error) {
	var a Article
	err := row.Scan(&a.ID, &a.Slug, &a.Category, &a.Question, &a.Answer, &a.Keywords, &a.QuickAction, &a.Related,
		&a.Position, &a.Active, &a.NeedsBusinessInput, &a.UpdatedAt)
	if a.Related == nil {
		a.Related = []string{}
	}
	return a, err
}

// EnsureDefaults adds any default article the storefront doesn't have yet.
// Articles staff have edited or switched off are left alone.
func (r *Repo) EnsureDefaults(ctx context.Context, businessID string) error {
	for _, a := range Defaults {
		_, err := r.db.Exec(ctx, `
			INSERT INTO faqs (business_id, slug, category, question, answer, keywords, quick_action, related, sort_order,
			                  is_active, needs_business_input, is_ai_approved)
			SELECT $1, $2, $3, $4, $5, $6, nullif($7, ''), $8, $9, TRUE, $10, TRUE
			WHERE NOT EXISTS (SELECT 1 FROM faqs WHERE business_id = $1 AND slug = $2)`,
			businessID, a.Slug, a.Category, a.Question, a.Answer, a.Keywords, a.QuickAction, a.Related, a.Position, a.NeedsBusinessInput)
		if err != nil {
			return err
		}
		for _, old := range previousAnswers[a.Slug] {
			if _, err := r.db.Exec(ctx, `UPDATE faqs SET answer = $3, updated_at = now()
				WHERE business_id = $1 AND slug = $2 AND answer = $4`, businessID, a.Slug, a.Answer, old); err != nil {
				return err
			}
		}
		for _, old := range previousKeywords[a.Slug] {
			if _, err := r.db.Exec(ctx, `UPDATE faqs SET keywords = $3, updated_at = now()
				WHERE business_id = $1 AND slug = $2 AND keywords = $4`, businessID, a.Slug, a.Keywords, old); err != nil {
				return err
			}
		}
	}
	return nil
}

func (r *Repo) Articles(ctx context.Context, businessID string, activeOnly bool) ([]Article, error) {
	rows, err := r.db.Query(ctx, `SELECT `+articleCols+` FROM faqs
		WHERE business_id = $1 AND (is_active OR NOT $2) ORDER BY sort_order, question`, businessID, activeOnly)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Article{}
	for rows.Next() {
		a, err := scanArticle(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

type ArticleInput struct {
	Slug               string   `json:"slug" binding:"omitempty,max=60"`
	Category           string   `json:"category" binding:"required,max=40"`
	Question           string   `json:"question" binding:"required,min=3,max=300"`
	Answer             string   `json:"answer" binding:"required,min=3,max=4000"`
	Keywords           string   `json:"keywords" binding:"max=1500"`
	QuickAction        string   `json:"quickAction" binding:"max=80"`
	Related            []string `json:"related" binding:"max=6,dive,max=60"`
	Position           int      `json:"position" binding:"min=0,max=10000"`
	Active             bool     `json:"active"`
	NeedsBusinessInput bool     `json:"needsBusinessInput"`
}

var slugRe = regexp.MustCompile(`^[a-z0-9-]{2,60}$`)

func slugify(s string) string {
	s = strings.ToLower(s)
	s = regexp.MustCompile(`[^a-z0-9]+`).ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	if len(s) > 50 {
		s = strings.Trim(s[:50], "-")
	}
	if len(s) < 2 {
		s = "article"
	}
	return s
}

func (r *Repo) CreateArticle(ctx context.Context, businessID, userID string, in ArticleInput) (Article, error) {
	slug := in.Slug
	if !slugRe.MatchString(slug) {
		slug = slugify(in.Question) + "-" + strings.ToLower(idgen.Token()[:4])
	}
	return scanArticle(r.db.QueryRow(ctx, `
		INSERT INTO faqs (business_id, slug, category, question, answer, keywords, quick_action, related, sort_order,
		                  is_active, needs_business_input, is_ai_approved, updated_by)
		VALUES ($1, $2, $3, $4, $5, $6, nullif($7, ''), $8, $9, $10, $11, TRUE, nullif($12, '')::uuid)
		RETURNING `+articleCols,
		businessID, slug, in.Category, in.Question, in.Answer, in.Keywords, in.QuickAction, clean(in.Related), in.Position,
		in.Active, in.NeedsBusinessInput, userID))
}

func (r *Repo) UpdateArticle(ctx context.Context, businessID, id, userID string, in ArticleInput) (Article, error) {
	a, err := scanArticle(r.db.QueryRow(ctx, `
		UPDATE faqs SET category = $3, question = $4, answer = $5, keywords = $6, quick_action = nullif($7, ''),
		       related = $8, sort_order = $9, is_active = $10, needs_business_input = $11, updated_by = nullif($12, '')::uuid
		WHERE business_id = $1 AND id::text = $2
		RETURNING `+articleCols,
		businessID, id, in.Category, in.Question, in.Answer, in.Keywords, in.QuickAction, clean(in.Related), in.Position,
		in.Active, in.NeedsBusinessInput, userID))
	if errors.Is(err, pgx.ErrNoRows) {
		return a, ErrNotFound
	}
	return a, err
}

func clean(xs []string) []string {
	out := []string{}
	for _, x := range xs {
		if x = strings.TrimSpace(x); slugRe.MatchString(x) {
			out = append(out, x)
		}
	}
	return out
}

// ---------------------------------------------------------------- requests

var Categories = []string{"MEDICINE_ENQUIRY", "QUOTATION", "PRODUCT_INFORMATION", "SUPPLIER_CONCERN", "PAYMENT_QUESTION",
	"DELIVERY_QUESTION", "PRESCRIPTION_UPLOAD", "PRIVACY_CONCERN", "TECHNICAL_ISSUE", "AUTHENTICITY_REPORT", "OTHER"}

var ReportTypes = []string{"suspicious_packaging", "incorrect_information", "damaged_packaging", "suspected_counterfeit",
	"incorrect_quotation", "other"}

type RequestInput struct {
	Kind             string `json:"kind" binding:"required,oneof=help report"`
	Category         string `json:"category" binding:"omitempty,oneof=MEDICINE_ENQUIRY QUOTATION PRODUCT_INFORMATION SUPPLIER_CONCERN PAYMENT_QUESTION DELIVERY_QUESTION PRESCRIPTION_UPLOAD PRIVACY_CONCERN TECHNICAL_ISSUE AUTHENTICITY_REPORT OTHER"`
	ReportType       string `json:"reportType" binding:"omitempty,oneof=suspicious_packaging incorrect_information damaged_packaging suspected_counterfeit incorrect_quotation other"`
	Name             string `json:"name" binding:"required,min=1,max=120"`
	Email            string `json:"email" binding:"omitempty,email,max=254"`
	Phone            string `json:"phone" binding:"max=20"`
	PreferredChannel string `json:"preferredChannel" binding:"omitempty,oneof=whatsapp email sms"`
	Message          string `json:"message" binding:"required,min=5,max=2000"`
	EnquiryReference string `json:"enquiryReference" binding:"max=40"`
	ProductSlug      string `json:"productSlug" binding:"max=200"`
	Summary          string `json:"summary" binding:"max=4000"`
	// Website is a honeypot.
	Website string `json:"website"`
}

type Request struct {
	ID               string    `json:"id"`
	Reference        string    `json:"reference"`
	Kind             string    `json:"kind"`
	Category         string    `json:"category"`
	ReportType       *string   `json:"reportType"`
	Subject          string    `json:"subject"`
	Message          string    `json:"message"`
	Name             *string   `json:"name"`
	Mobile           *string   `json:"mobile"`
	Email            *string   `json:"email"`
	EnquiryReference *string   `json:"enquiryReference"`
	ProductSlug      *string   `json:"productSlug"`
	Summary          *string   `json:"summary"`
	Status           string    `json:"status"`
	StaffNotes       *string   `json:"staffNotes"`
	Resolution       *string   `json:"resolution"`
	CreatedAt        time.Time `json:"createdAt"`
	UpdatedAt        time.Time `json:"updatedAt"`
}

var ReportLabel = map[string]string{
	"suspicious_packaging": "Suspicious packaging", "incorrect_information": "Incorrect product information",
	"damaged_packaging": "Damaged packaging", "suspected_counterfeit": "Suspected counterfeit",
	"incorrect_quotation": "Incorrect quotation", "other": "Other concern",
}

func (r *Repo) CreateRequest(ctx context.Context, businessID string, in RequestInput) (string, error) {
	ref := idgen.SupportReference()
	category, subject := in.Category, "Help request"
	if category == "" {
		category = "OTHER"
	}
	var reportType *string
	if in.Kind == "report" {
		category = "AUTHENTICITY_REPORT"
		t := in.ReportType
		if t == "" {
			t = "other"
		}
		reportType, subject = &t, ReportLabel[t]
	} else if l, ok := categoryLabel[category]; ok {
		subject = l
	}
	if in.PreferredChannel != "" {
		subject += " · reply by " + map[string]string{"whatsapp": "WhatsApp", "email": "email", "sms": "text message"}[in.PreferredChannel]
	}
	_, err := r.db.Exec(ctx, `
		INSERT INTO support_requests (business_id, reference, kind, category, report_type, subject, message, contact_name,
		       contact_mobile, contact_email, enquiry_reference, product_slug, conversation_summary, escalated_from_ai)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, nullif($9, ''), nullif($10, ''), nullif($11, ''), nullif($12, ''), nullif($13, ''), $14)`,
		businessID, ref, in.Kind, category, reportType, subject, strings.TrimSpace(in.Message), strings.TrimSpace(in.Name),
		digits(in.Phone), strings.TrimSpace(in.Email), strings.ToUpper(strings.TrimSpace(in.EnquiryReference)),
		strings.TrimSpace(in.ProductSlug), strings.TrimSpace(in.Summary), strings.TrimSpace(in.Summary) != "")
	return ref, err
}

var categoryLabel = map[string]string{
	"MEDICINE_ENQUIRY": "Medicine enquiry", "QUOTATION": "Quotation", "PRODUCT_INFORMATION": "Product information",
	"SUPPLIER_CONCERN": "Supplier concern", "PAYMENT_QUESTION": "Payment question", "DELIVERY_QUESTION": "Delivery question",
	"PRESCRIPTION_UPLOAD": "Prescription upload", "PRIVACY_CONCERN": "Privacy concern", "TECHNICAL_ISSUE": "Technical issue",
	"AUTHENTICITY_REPORT": "Report", "OTHER": "Other",
}

func digits(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	if b.Len() > 15 {
		return b.String()[:15]
	}
	return b.String()
}

func (r *Repo) ListRequests(ctx context.Context, businessID, kind, status string) ([]Request, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id::text, reference, kind, category, report_type, subject, message, contact_name, contact_mobile,
		       contact_email::text, enquiry_reference, product_slug, conversation_summary, status, staff_notes, resolution,
		       created_at, updated_at
		FROM support_requests
		WHERE business_id = $1 AND ($2 = '' OR kind = $2) AND ($3 = '' OR status = $3)
		ORDER BY (status IN ('RESOLVED', 'CLOSED')), created_at DESC LIMIT 300`, businessID, kind, status)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Request{}
	for rows.Next() {
		var q Request
		if err := rows.Scan(&q.ID, &q.Reference, &q.Kind, &q.Category, &q.ReportType, &q.Subject, &q.Message, &q.Name,
			&q.Mobile, &q.Email, &q.EnquiryReference, &q.ProductSlug, &q.Summary, &q.Status, &q.StaffNotes, &q.Resolution,
			&q.CreatedAt, &q.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, q)
	}
	return out, rows.Err()
}

type RequestUpdate struct {
	Status     string `json:"status" binding:"required,oneof=OPEN IN_PROGRESS AWAITING_CUSTOMER RESOLVED CLOSED"`
	StaffNotes string `json:"staffNotes" binding:"max=2000"`
	Resolution string `json:"resolution" binding:"max=2000"`
}

func (r *Repo) UpdateRequest(ctx context.Context, businessID, id, userID string, in RequestUpdate) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE support_requests SET status = $3, staff_notes = nullif($4, ''), resolution = nullif($5, ''),
		       assigned_to = coalesce(assigned_to, nullif($6, '')::uuid),
		       resolved_at = CASE WHEN $3 IN ('RESOLVED', 'CLOSED') THEN coalesce(resolved_at, now()) ELSE NULL END
		WHERE business_id = $1 AND id::text = $2`,
		businessID, id, in.Status, strings.TrimSpace(in.StaffNotes), strings.TrimSpace(in.Resolution), userID)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

// ---------------------------------------------------------------- status check

// Status is what a buyer may see about their own enquiry.
type Status struct {
	Reference  string    `json:"reference"`
	Stage      string    `json:"stage"` // received | reviewing | quotation_sent | closed
	Label      string    `json:"label"`
	Detail     string    `json:"detail"`
	Items      int       `json:"items"`
	ReceivedAt time.Time `json:"receivedAt"`
	UpdatedAt  time.Time `json:"updatedAt"`
}

func stageFor(status string) (string, string, string) {
	switch status {
	case "NEW":
		return "received", "Received", "Your enquiry has been received and is waiting for the supplier to review it."
	case "UNDER_REVIEW", "QUOTE_PREPARED":
		return "reviewing", "Being reviewed", "The supplier is checking the medicines you asked for."
	case "QUOTE_SENT":
		return "quotation_sent", "Quotation sent", "A quotation has been sent on the channel you used (WhatsApp, email or text message). Please check there."
	case "WON":
		return "closed", "Closed", "This enquiry is closed: you went ahead with the supplier."
	}
	return "closed", "Closed", "This enquiry is closed. If you still need these medicines, send a new enquiry or talk to our team."
}

// EnquiryStatus answers only when the email or phone number matches the
// enquiry's own, and gives the same "not found" otherwise.
func (r *Repo) EnquiryStatus(ctx context.Context, businessID, reference, contact string) (*Status, error) {
	reference = strings.ToUpper(strings.TrimSpace(reference))
	contact = strings.TrimSpace(contact)
	email, phone := "", ""
	if strings.Contains(contact, "@") {
		email = strings.ToLower(contact)
	} else if d := digits(contact); len(d) >= 8 {
		phone = d[len(d)-8:]
	}
	if email == "" && phone == "" {
		return nil, ErrNotFound
	}
	var s Status
	var status string
	err := r.db.QueryRow(ctx, `
		SELECT quote_reference, status, coalesce(jsonb_array_length(item_details), cardinality(products_discussed) + cardinality(requested_items)), created_at, updated_at FROM enquiries
		WHERE business_id = $1 AND quote_reference = $2
		  AND (($3 <> '' AND lower(contact_email) = $3)
		    OR ($4 <> '' AND right(regexp_replace(coalesce(contact_mobile, ''), '\D', '', 'g'), 8) = $4))`,
		businessID, reference, email, phone).Scan(&s.Reference, &status, &s.Items, &s.ReceivedAt, &s.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	s.Stage, s.Label, s.Detail = stageFor(status)
	return &s, nil
}

// ---------------------------------------------------------------- events

func (r *Repo) LogEvent(ctx context.Context, businessID, session, kind, article, query string) {
	if len(session) > 64 {
		session = session[:64]
	}
	_, _ = r.db.Exec(ctx, `INSERT INTO support_events (business_id, session_id, kind, article, query)
		VALUES ($1, nullif($2, ''), $3, nullif($4, ''), nullif($5, ''))`, businessID, session, kind, article, Scrub(query))
}

// LogMatch records how one medicine name was matched (no contact details:
// the text is a medicine name, scrubbed anyway).
func (r *Repo) LogMatch(ctx context.Context, businessID, source, query, confirm, method string, products int) {
	if source != "voice" && source != "photo" {
		source = "text"
	}
	q := Scrub(query)
	if q == "" {
		return
	}
	_, _ = r.db.Exec(ctx, `INSERT INTO match_events (business_id, source, query, confirm, method, products)
		VALUES ($1, $2, $3, $4, nullif($5, ''), $6)`, businessID, source, q, confirm, method, products)
}

// Sweep removes usage events older than 180 days.
func (r *Repo) Sweep(ctx context.Context) error {
	if _, err := r.db.Exec(ctx, `DELETE FROM support_events WHERE created_at < now() - interval '180 days'`); err != nil {
		return err
	}
	_, err := r.db.Exec(ctx, `DELETE FROM match_events WHERE created_at < now() - interval '180 days'`)
	return err
}

// ---------------------------------------------------------------- corrections

type Correction struct {
	ID        string    `json:"id"`
	Query     string    `json:"query"`
	Expected  string    `json:"expected"`
	Note      *string   `json:"note"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type CorrectionInput struct {
	Query    string `json:"query" binding:"required,min=1,max=200"`
	Expected string `json:"expected" binding:"required,min=1,max=300"`
	Note     string `json:"note" binding:"max=1000"`
	Status   string `json:"status" binding:"omitempty,oneof=open fixed wont_fix"`
}

func (r *Repo) Corrections(ctx context.Context, businessID string) ([]Correction, error) {
	rows, err := r.db.Query(ctx, `SELECT id::text, query, expected, note, status, created_at, updated_at
		FROM match_corrections WHERE business_id = $1 ORDER BY status = 'open' DESC, created_at DESC LIMIT 300`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Correction{}
	for rows.Next() {
		var c Correction
		if err := rows.Scan(&c.ID, &c.Query, &c.Expected, &c.Note, &c.Status, &c.CreatedAt, &c.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (r *Repo) SaveCorrection(ctx context.Context, businessID, id, userID string, in CorrectionInput) error {
	if in.Status == "" {
		in.Status = "open"
	}
	if id == "" {
		_, err := r.db.Exec(ctx, `INSERT INTO match_corrections (business_id, query, expected, note, status, created_by)
			VALUES ($1, $2, $3, nullif($4, ''), $5, nullif($6, '')::uuid)`,
			businessID, strings.TrimSpace(in.Query), strings.TrimSpace(in.Expected), strings.TrimSpace(in.Note), in.Status, userID)
		return err
	}
	tag, err := r.db.Exec(ctx, `UPDATE match_corrections SET query = $3, expected = $4, note = nullif($5, ''), status = $6,
		updated_at = now() WHERE business_id = $1 AND id::text = $2`,
		businessID, id, strings.TrimSpace(in.Query), strings.TrimSpace(in.Expected), strings.TrimSpace(in.Note), in.Status)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}
