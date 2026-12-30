// Package wacontacts is the staff record of WhatsApp conversations that need
// following up: who wrote, from where, what happens next and who does it.
//
// Staff enter each contact by hand, because the WhatsApp Business app does not
// pass chats to other systems. The conversation is never stored. A person, not
// this package, verifies a company and prepares a quotation; the package (and
// migration 32) only refuse a quotation step before the check.
package wacontacts

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/sanyam/medicart/services/api/internal/audit"
	"github.com/sanyam/medicart/services/api/internal/db"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
)

// Statuses in working order.
var Statuses = []string{"NEW", "ACKNOWLEDGED", "UNDER_REVIEW", "VERIFICATION_PENDING", "VERIFIED",
	"QUOTATION_PENDING", "QUOTATION_SENT", "FOLLOW_UP", "COMPLETED", "CLOSED"}

var (
	businessOnly = []string{"VERIFICATION_PENDING", "VERIFIED", "QUOTATION_PENDING", "QUOTATION_SENT"}
	quotation    = []string{"QUOTATION_PENDING", "QUOTATION_SENT"}
	// Steps that mean writing to the person; closed to anyone who opted out.
	contacting  = []string{"QUOTATION_PENDING", "QUOTATION_SENT", "FOLLOW_UP"}
	beforeCheck = []string{"NEW", "ACKNOWLEDGED", "UNDER_REVIEW", "VERIFICATION_PENDING"}
)

// Input is a new contact, or the edited version of one.
type Input struct {
	Category         string     `json:"category" binding:"required,oneof=business individual"`
	CompanyName      string     `json:"companyName" binding:"max=200"`
	ContactName      string     `json:"contactName" binding:"required,max=120"`
	Phone            string     `json:"phone" binding:"required,max=24"`
	Email            string     `json:"email" binding:"omitempty,email,max=254"`
	Country          string     `json:"country" binding:"required,len=2,alpha"`
	Source           string     `json:"source" binding:"required,oneof=website instagram youtube linkedin qr_code search referral other unknown"`
	EnquiryReference string     `json:"enquiryReference" binding:"max=11"`
	Status           string     `json:"status" binding:"required,oneof=NEW ACKNOWLEDGED UNDER_REVIEW VERIFICATION_PENDING VERIFIED QUOTATION_PENDING QUOTATION_SENT FOLLOW_UP COMPLETED CLOSED"`
	AssignedTo       string     `json:"assignedTo" binding:"omitempty,uuid"`
	NextAction       string     `json:"nextAction" binding:"max=300"`
	NextActionOn     string     `json:"nextActionOn" binding:"omitempty,datetime=2006-01-02"`
	Notes            string     `json:"notes" binding:"max=2000"`
	ReceivedAt       time.Time  `json:"receivedAt" binding:"required"`
	RepliedAt        *time.Time `json:"repliedAt"`
	OptedOut         bool       `json:"optedOut"`
}

// Contact is a stored contact as staff see it.
type Contact struct {
	ID               string     `json:"id"`
	Reference        string     `json:"reference"`
	Category         string     `json:"category"`
	CompanyName      string     `json:"companyName"`
	ContactName      string     `json:"contactName"`
	Phone            string     `json:"phone"`
	Email            string     `json:"email"`
	Country          string     `json:"country"`
	Source           string     `json:"source"`
	EnquiryReference string     `json:"enquiryReference"`
	Status           string     `json:"status"`
	AssignedTo       string     `json:"assignedTo"`
	AssignedName     string     `json:"assignedName"`
	NextAction       string     `json:"nextAction"`
	NextActionOn     string     `json:"nextActionOn"`
	Notes            string     `json:"notes"`
	ReceivedAt       time.Time  `json:"receivedAt"`
	RepliedAt        *time.Time `json:"repliedAt"`
	VerifiedAt       *time.Time `json:"verifiedAt"`
	QuotedAt         *time.Time `json:"quotedAt"`
	CompletedAt      *time.Time `json:"completedAt"`
	OptedOutAt       *time.Time `json:"optedOutAt"`
	UpdatedAt        time.Time  `json:"updatedAt"`
}

const columns = `c.id::text, c.reference, c.category, c.company_name, c.contact_name, c.contact_phone, c.contact_email, c.country,
	c.source, c.enquiry_reference, c.status, coalesce(c.assigned_to::text, ''), coalesce(u.full_name, u.email::text, ''), c.next_action,
	coalesce(c.next_action_on::text, ''), c.notes, c.received_at, c.replied_at, c.verified_at, c.quoted_at, c.completed_at, c.opted_out_at, c.updated_at`

type Repo struct {
	db  *db.Pool
	rec *audit.Recorder
}

func NewRepo(pool *db.Pool, rec *audit.Recorder) *Repo { return &Repo{db: pool, rec: rec} }

func refuse(field, why string) error {
	return httpx.ErrValidation.WithFields(map[string]string{field: why})
}

// check applies the rules that need more than one field. verified says the
// company check was already completed.
func check(in Input, verified bool, now time.Time) error {
	switch {
	case in.ContactName == "":
		return refuse("contactName", "Enter the person's name.")
	case in.Category == "business" && len([]rune(in.CompanyName)) < 2:
		return refuse("companyName", "Enter the company name.")
	case in.ReceivedAt.After(now.Add(5 * time.Minute)):
		return refuse("receivedAt", "This time is in the future.")
	case in.RepliedAt != nil && in.RepliedAt.Before(in.ReceivedAt):
		return refuse("repliedAt", "The reply can't be earlier than the message.")
	case in.RepliedAt != nil && in.RepliedAt.After(now.Add(5*time.Minute)):
		return refuse("repliedAt", "This time is in the future.")
	case in.Category != "business" && slices.Contains(businessOnly, in.Status):
		return refuse("status", "Company checks and quotations are only for business contacts.")
	case in.Status == "VERIFIED" && in.Notes == "":
		return refuse("notes", "Write what was checked, and where.")
	case slices.Contains(quotation, in.Status) && !verified:
		return refuse("status", "Mark the company Verified before a quotation.")
	}
	return nil
}

// Save stores a new contact (id "") or changes one, with its audit entry.
func (r *Repo) Save(ctx context.Context, businessID, id, userID string, in Input, phone string) (Contact, error) {
	for _, s := range []*string{&in.CompanyName, &in.ContactName, &in.Email, &in.NextAction, &in.Notes} {
		*s = strings.TrimSpace(*s)
	}
	in.Country, in.EnquiryReference = strings.ToUpper(in.Country), strings.ToUpper(strings.TrimSpace(in.EnquiryReference))
	if in.Category == "individual" {
		in.CompanyName = ""
	}
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return Contact{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // no-op after commit

	from, verified := "", false
	if id != "" {
		var category string
		err := tx.QueryRow(ctx, `SELECT status, verified_at IS NOT NULL, category FROM whatsapp_contacts WHERE business_id = $1 AND id::text = $2 FOR UPDATE`,
			businessID, id).Scan(&from, &verified, &category)
		if db.IsNoRows(err) {
			return Contact{}, httpx.ErrNotFound
		}
		if err != nil {
			return Contact{}, err
		}
		verified = verified && category == in.Category
	}
	if err := check(in, verified, time.Now()); err != nil {
		return Contact{}, err
	}
	// An opt-out can always be recorded; no new step that means writing to the
	// person can follow it, and a second record can't hide it.
	if in.OptedOut && in.Status != from && slices.Contains(contacting, in.Status) {
		return Contact{}, refuse("status", "This person asked not to be messaged.")
	}
	if !in.OptedOut {
		var other string
		err := tx.QueryRow(ctx, `SELECT reference FROM whatsapp_contacts WHERE business_id = $1 AND ltrim(contact_phone, '+0') = ltrim($2, '+0')
			AND opted_out_at IS NOT NULL AND id::text <> $3 LIMIT 1`, businessID, phone, id).Scan(&other)
		if err == nil {
			return Contact{}, refuse("phone", "This number asked not to be messaged. See "+other+".")
		}
		if !db.IsNoRows(err) {
			return Contact{}, err
		}
	}
	if in.AssignedTo != "" {
		var staff bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM business_staff WHERE business_id = $1 AND user_id::text = $2 AND is_active)`, businessID, in.AssignedTo).Scan(&staff); err != nil {
			return Contact{}, err
		}
		if !staff {
			return Contact{}, refuse("assignedTo", "Choose a member of your team.")
		}
	}
	action := audit.ActionWhatsAppContactChanged
	if id == "" {
		action = audit.ActionWhatsAppContactAdded
		if err := tx.QueryRow(ctx, `INSERT INTO whatsapp_contacts (business_id, reference, category, company_name, contact_name, contact_phone, country, source, received_at, created_by)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, nullif($10, '')::uuid) RETURNING id::text`,
			businessID, idgen.WhatsAppContactReference(), in.Category, in.CompanyName, in.ContactName, phone, in.Country, in.Source, in.ReceivedAt, userID).Scan(&id); err != nil {
			return Contact{}, err
		}
	}
	// The dates of the steps follow the status: a contact sent back before the
	// company check needs a new check.
	if _, err := tx.Exec(ctx, `UPDATE whatsapp_contacts SET category = $3, company_name = $4, contact_name = $5, contact_phone = $6, contact_email = $7,
			country = $8, source = $9, enquiry_reference = $10, status = $11, assigned_to = nullif($12, '')::uuid, next_action = $13,
			next_action_on = nullif($14, '')::date, notes = $15, received_at = $16, replied_at = $17,
			opted_out_at = CASE WHEN $18 THEN coalesce(opted_out_at, now()) END,
			verified_at = CASE WHEN $3 = 'individual' OR $11 = ANY($19) THEN NULL WHEN $11 = 'VERIFIED' THEN coalesce(verified_at, now()) ELSE verified_at END,
			quoted_at = CASE WHEN $3 = 'individual' OR $11 = ANY($19) THEN NULL WHEN $11 = 'QUOTATION_SENT' THEN coalesce(quoted_at, now()) ELSE quoted_at END,
			completed_at = CASE WHEN $11 = 'COMPLETED' THEN coalesce(completed_at, now()) END,
			updated_at = now()
		WHERE business_id = $1 AND id::text = $2`,
		businessID, id, in.Category, in.CompanyName, in.ContactName, phone, in.Email, in.Country, in.Source, in.EnquiryReference, in.Status,
		in.AssignedTo, in.NextAction, in.NextActionOn, in.Notes, in.ReceivedAt, in.RepliedAt, in.OptedOut, beforeCheck); err != nil {
		return Contact{}, err
	}
	// Codes only in the audit log: no name, number or note.
	var actor *string
	if userID != "" {
		actor = &userID
	}
	if err := r.rec.RecordTx(ctx, tx, audit.Entry{ActorID: actor, ActorRole: "staff", Action: action, EntityType: "whatsapp_contact", EntityID: id,
		Metadata: map[string]any{"from": from, "to": in.Status, "category": in.Category, "optedOut": in.OptedOut}}); err != nil {
		return Contact{}, err
	}
	rows, err := tx.Query(ctx, `SELECT `+columns+` FROM whatsapp_contacts c LEFT JOIN users u ON u.id = c.assigned_to WHERE c.id::text = $1`, id)
	if err != nil {
		return Contact{}, err
	}
	out, err := pgx.CollectExactlyOneRow(rows, pgx.RowToStructByPos[Contact])
	if err != nil {
		return Contact{}, err
	}
	return out, tx.Commit(ctx)
}

// List returns the newest 200 contacts, optionally of one status or category.
func (r *Repo) List(ctx context.Context, businessID, status, category string) ([]Contact, error) {
	rows, err := r.db.Query(ctx, `SELECT `+columns+` FROM whatsapp_contacts c LEFT JOIN users u ON u.id = c.assigned_to
		WHERE c.business_id = $1 AND ($2 = '' OR c.status = $2) AND ($3 = '' OR c.category = $3)
		ORDER BY c.received_at DESC LIMIT 200`, businessID, status, category)
	if err != nil {
		return nil, err
	}
	return pgx.AppendRows([]Contact{}, rows, pgx.RowToStructByPos[Contact])
}

// Person is someone a contact can be assigned to.
type Person struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

func (r *Repo) Team(ctx context.Context, businessID string) ([]Person, error) {
	rows, err := r.db.Query(ctx, `SELECT DISTINCT u.id::text, coalesce(u.full_name, u.email::text, 'Staff') FROM business_staff s
		JOIN users u ON u.id = s.user_id WHERE s.business_id = $1 AND s.is_active ORDER BY 2`, businessID)
	if err != nil {
		return nil, err
	}
	return pgx.AppendRows([]Person{}, rows, pgx.RowToStructByPos[Person])
}

// Count is one line of a report table.
type Count struct {
	Key string `json:"key"`
	N   int    `json:"n"`
}

// Report is one calendar month (UTC): totals only, never a person.
type Report struct {
	Month      string `json:"month"`
	Total      int    `json:"total"`
	Business   int    `json:"business"`
	Individual int    `json:"individual"`
	Replied    int    `json:"replied"`
	Verified   int    `json:"verified"`
	Quoted     int    `json:"quoted"`
	Completed  int    `json:"completed"`
	OptedOut   int    `json:"optedOut"`
	// MedianReplyMinutes is null until something was answered.
	MedianReplyMinutes *float64 `json:"medianReplyMinutes"`
	BySource           []Count  `json:"bySource"`
	ByCountry          []Count  `json:"byCountry"`
	ByStatus           []Count  `json:"byStatus"`
	// Taps on the site's WhatsApp links, by kind of visitor. Only visitors who
	// allow statistics are counted, and a tap is not a sent message.
	Clicks []Count `json:"clicks"`
}

func (r *Repo) Report(ctx context.Context, businessID string, month time.Time) (Report, error) {
	end := month.AddDate(0, 1, 0)
	out := Report{Month: month.Format("2006-01")}
	if err := r.db.QueryRow(ctx, `SELECT count(*)::int, (count(*) FILTER (WHERE category = 'business'))::int, (count(*) FILTER (WHERE category = 'individual'))::int,
			count(replied_at)::int, count(verified_at)::int, count(quoted_at)::int, count(completed_at)::int, count(opted_out_at)::int,
			(percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM replied_at - received_at) / 60) FILTER (WHERE replied_at IS NOT NULL))::float8
		FROM whatsapp_contacts WHERE business_id = $1 AND received_at >= $2 AND received_at < $3`, businessID, month, end).
		Scan(&out.Total, &out.Business, &out.Individual, &out.Replied, &out.Verified, &out.Quoted, &out.Completed, &out.OptedOut, &out.MedianReplyMinutes); err != nil {
		return out, err
	}
	for _, t := range []struct {
		column string
		into   *[]Count
	}{{"source", &out.BySource}, {"country", &out.ByCountry}, {"status", &out.ByStatus}} {
		rows, err := r.db.Query(ctx, `SELECT `+t.column+`, count(*)::int FROM whatsapp_contacts
			WHERE business_id = $1 AND received_at >= $2 AND received_at < $3 GROUP BY 1 ORDER BY 2 DESC, 1`, businessID, month, end)
		if err != nil {
			return out, err
		}
		if *t.into, err = pgx.AppendRows([]Count{}, rows, pgx.RowToStructByPos[Count]); err != nil {
			return out, err
		}
	}
	rows, err := r.db.Query(ctx, `SELECT CASE WHEN event_name = 'whatsapp_enquiry' THEN 'product'
			WHEN properties->>'audience' IN ('business', 'individual') THEN properties->>'audience' ELSE 'general' END, count(*)::int
		FROM analytics_events WHERE created_at >= $1 AND created_at < $2
		  AND (event_name = 'whatsapp_enquiry' OR (event_name = 'contact_link_opened' AND properties->>'kind' = 'whatsapp'))
		GROUP BY 1 ORDER BY 2 DESC, 1`, month, end)
	if err != nil {
		return out, err
	}
	out.Clicks, err = pgx.AppendRows([]Count{}, rows, pgx.RowToStructByPos[Count])
	return out, err
}
