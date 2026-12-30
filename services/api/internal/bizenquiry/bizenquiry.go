// Package bizenquiry stores business (B2B) enquiries from licensed companies
// and lets staff check them before any quotation.
//
// A company is checked before it is quoted: new → verifying → verified (or
// rejected) → quoted → closed. "quoted" needs a completed check; the database
// enforces the same rule (migration 30). Nothing here claims that a product
// may be supplied to the buyer's country: that is for the supplier and the
// buyer's own regulator.
package bizenquiry

import (
	"context"
	"errors"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
)

var (
	ErrNotFound   = errors.New("not found")
	ErrTransition = errors.New("status change not allowed")
)

// BuyerTypes are the kinds of business that can enquire.
var BuyerTypes = []string{"wholesaler", "distributor", "importer", "pharmacy", "hospital", "procurement", "other"}

// Statuses in workflow order.
var Statuses = []string{"new", "verifying", "verified", "rejected", "quoted", "closed"}

// next lists the statuses each status may move to. Closing is always allowed;
// "quoted" only after "verified".
var next = map[string][]string{
	"new":       {"verifying", "rejected", "closed"},
	"verifying": {"verified", "rejected", "closed"},
	"verified":  {"quoted", "rejected", "closed"},
	"rejected":  {"verifying", "closed"},
	"quoted":    {"closed"},
	"closed":    {"verifying"},
}

// CanMove reports whether a status change is allowed. Staying put is allowed
// (to save notes).
func CanMove(from, to string) bool {
	if from == to {
		return true
	}
	for _, s := range next[from] {
		if s == to {
			return true
		}
	}
	return false
}

// Input is what a buyer submits. A contact, a country and the medicines are
// enough; the company's own details are optional and staff ask for them before
// a quotation.
type Input struct {
	CompanyName         string `json:"companyName" binding:"omitempty,min=2,max=200"`
	RegistrationCountry string `json:"registrationCountry" binding:"omitempty,len=2,alpha"`
	RegistrationNumber  string `json:"registrationNumber" binding:"omitempty,min=2,max=80"`
	LicenceDetails      string `json:"licenceDetails" binding:"omitempty,min=2,max=500"`
	BuyerType           string `json:"buyerType" binding:"omitempty,oneof=wholesaler distributor importer pharmacy hospital procurement other"`
	ContactName         string `json:"contactName" binding:"required,min=1,max=120"`
	Email               string `json:"email" binding:"required,email,max=254"`
	Phone               string `json:"phone" binding:"required,min=7,max=24"`
	Products            string `json:"products" binding:"required,min=2,max=2000"`
	Quantities          string `json:"quantities" binding:"max=1000"`
	DestinationMarket   string `json:"destinationMarket" binding:"required,len=2,alpha"`
	Message             string `json:"message" binding:"max=2000"`
	// Website is a honeypot: people never see or fill it.
	Website string `json:"website"`
}

var phoneChars = regexp.MustCompile(`[^0-9+]`)

// NormalPhone keeps digits and a leading +: "+44 20 7946 0000" → "+442079460000".
// It returns "" when the result isn't 7 to 15 digits.
func NormalPhone(s string) string {
	p := phoneChars.ReplaceAllString(strings.TrimSpace(s), "")
	plus := strings.HasPrefix(p, "+")
	p = strings.ReplaceAll(p, "+", "")
	if len(p) < 7 || len(p) > 15 {
		return ""
	}
	if plus {
		return "+" + p
	}
	return p
}

// Enquiry is a stored enquiry as staff see it.
type Enquiry struct {
	ID                  string     `json:"id"`
	Reference           string     `json:"reference"`
	CompanyName         string     `json:"companyName"`
	RegistrationCountry string     `json:"registrationCountry"`
	RegistrationNumber  string     `json:"registrationNumber"`
	LicenceDetails      string     `json:"licenceDetails"`
	BuyerType           string     `json:"buyerType"`
	ContactName         string     `json:"contactName"`
	Email               string     `json:"email"`
	Phone               string     `json:"phone"`
	Products            string     `json:"products"`
	Quantities          string     `json:"quantities"`
	DestinationMarket   string     `json:"destinationMarket"`
	Message             string     `json:"message"`
	Status              string     `json:"status"`
	VerifiedAt          *time.Time `json:"verifiedAt"`
	StaffNotes          string     `json:"staffNotes"`
	CreatedAt           time.Time  `json:"createdAt"`
	UpdatedAt           time.Time  `json:"updatedAt"`
}

// Update is a staff change.
type Update struct {
	Status     string `json:"status" binding:"required,oneof=new verifying verified rejected quoted closed"`
	StaffNotes string `json:"staffNotes" binding:"max=2000"`
}

type Repo struct{ db *db.Pool }

func NewRepo(pool *db.Pool) *Repo { return &Repo{db: pool} }

// Create stores an enquiry and returns its reference. The caller has
// validated the input; phone must already be normalised.
func (r *Repo) Create(ctx context.Context, businessID string, in Input, phone string) (string, error) {
	ref := idgen.BusinessEnquiryReference()
	_, err := r.db.Exec(ctx, `
		INSERT INTO business_enquiries (business_id, reference, company_name, registration_country, registration_number,
		       licence_details, buyer_type, contact_name, contact_email, contact_phone, products, quantities,
		       destination_market, message)
		VALUES ($1, $2, nullif($3, ''), nullif($4, ''), nullif($5, ''), nullif($6, ''), nullif($7, ''), $8, $9, $10, $11,
		        nullif($12, ''), $13, nullif($14, ''))`,
		businessID, ref, strings.TrimSpace(in.CompanyName), strings.ToUpper(in.RegistrationCountry),
		strings.TrimSpace(in.RegistrationNumber), strings.TrimSpace(in.LicenceDetails), in.BuyerType,
		strings.TrimSpace(in.ContactName), strings.TrimSpace(in.Email), phone, strings.TrimSpace(in.Products),
		strings.TrimSpace(in.Quantities), strings.ToUpper(in.DestinationMarket), strings.TrimSpace(in.Message))
	return ref, err
}

const columns = `id::text, reference, coalesce(company_name, ''), coalesce(registration_country, ''),
	coalesce(registration_number, ''), coalesce(licence_details, ''), coalesce(buyer_type, ''),
	contact_name, contact_email::text, contact_phone, products, coalesce(quantities, ''), destination_market, coalesce(message, ''),
	status, verified_at, coalesce(staff_notes, ''), created_at, updated_at`

// List returns the newest 200 enquiries, optionally with one status.
func (r *Repo) List(ctx context.Context, businessID, status string) ([]Enquiry, error) {
	rows, err := r.db.Query(ctx, `SELECT `+columns+` FROM business_enquiries
		WHERE business_id = $1 AND ($2 = '' OR status = $2) ORDER BY created_at DESC LIMIT 200`, businessID, status)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Enquiry{}
	for rows.Next() {
		var e Enquiry
		if err := rows.Scan(&e.ID, &e.Reference, &e.CompanyName, &e.RegistrationCountry, &e.RegistrationNumber,
			&e.LicenceDetails, &e.BuyerType, &e.ContactName, &e.Email, &e.Phone, &e.Products, &e.Quantities,
			&e.DestinationMarket, &e.Message, &e.Status, &e.VerifiedAt, &e.StaffNotes, &e.CreatedAt, &e.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

// Update changes the status and notes, if the workflow allows the change.
func (r *Repo) Update(ctx context.Context, businessID, id, userID string, in Update) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // no-op after commit
	var current string
	if err := tx.QueryRow(ctx, `SELECT status FROM business_enquiries WHERE business_id = $1 AND id::text = $2 FOR UPDATE`,
		businessID, id).Scan(&current); err != nil {
		if db.IsNoRows(err) {
			return ErrNotFound
		}
		return err
	}
	if !CanMove(current, in.Status) {
		return ErrTransition
	}
	if _, err := tx.Exec(ctx, `
		UPDATE business_enquiries SET status = $3, staff_notes = nullif($4, ''), updated_at = now(),
		       handled_by = coalesce(nullif($5, '')::uuid, handled_by),
		       verified_at = CASE WHEN $3 = 'verified' THEN coalesce(verified_at, now())
		                          WHEN $3 IN ('new', 'verifying', 'rejected') THEN NULL ELSE verified_at END
		WHERE business_id = $1 AND id::text = $2`,
		businessID, id, in.Status, strings.TrimSpace(in.StaffNotes), userID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// Summary is the staff report: enquiries in a period by status and by
// destination market, and how many reached "verified" (qualified leads).
type Summary struct {
	Days      int            `json:"days"`
	Total     int            `json:"total"`
	Qualified int            `json:"qualified"`
	ByStatus  map[string]int `json:"byStatus"`
	ByMarket  []MarketCount  `json:"byMarket"`
	// Funnel from the anonymous event log (consenting visitors only).
	CountryPageViews int `json:"countryPageViews"`
	FormStarted      int `json:"formStarted"`
	FormSubmitted    int `json:"formSubmitted"`
}

type MarketCount struct {
	Market    string `json:"market"`
	Total     int    `json:"total"`
	Qualified int    `json:"qualified"`
}

// Summarise reports the last `days` days for one storefront. The event
// counts are site-wide (the event log has no storefront).
func (r *Repo) Summarise(ctx context.Context, businessID string, days int) (Summary, error) {
	s := Summary{Days: days, ByStatus: map[string]int{}, ByMarket: []MarketCount{}}
	rows, err := r.db.Query(ctx, `
		SELECT destination_market, status, count(*)::int, count(verified_at)::int FROM business_enquiries
		WHERE business_id = $1 AND created_at > now() - make_interval(days => $2)
		GROUP BY 1, 2`, businessID, days)
	if err != nil {
		return s, err
	}
	byMarket := map[string]*MarketCount{}
	for rows.Next() {
		var market, status string
		var n, verified int
		if err := rows.Scan(&market, &status, &n, &verified); err != nil {
			rows.Close()
			return s, err
		}
		s.Total += n
		s.Qualified += verified
		s.ByStatus[status] += n
		m := byMarket[market]
		if m == nil {
			m = &MarketCount{Market: market}
			byMarket[market] = m
		}
		m.Total += n
		m.Qualified += verified
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return s, err
	}
	for _, m := range byMarket {
		s.ByMarket = append(s.ByMarket, *m)
	}
	sort.Slice(s.ByMarket, func(i, j int) bool {
		if s.ByMarket[i].Total != s.ByMarket[j].Total {
			return s.ByMarket[i].Total > s.ByMarket[j].Total
		}
		return s.ByMarket[i].Market < s.ByMarket[j].Market
	})
	err = r.db.QueryRow(ctx, `
		SELECT count(*) FILTER (WHERE event_name = 'country_page_viewed')::int,
		       count(*) FILTER (WHERE event_name = 'business_enquiry_started')::int,
		       count(*) FILTER (WHERE event_name = 'business_enquiry_submitted')::int
		FROM analytics_events
		WHERE created_at > now() - make_interval(days => $1)
		  AND event_name IN ('country_page_viewed', 'business_enquiry_started', 'business_enquiry_submitted')`, days).
		Scan(&s.CountryPageViews, &s.FormStarted, &s.FormSubmitted)
	return s, err
}
