package enquiries

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/auth"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/notifications"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
	"github.com/sanyam/medicart/services/api/internal/whatsapp"
)

// Quote requests: a buyer lists several products and the seller answers with
// price and stock. Nothing is sold here, no price is promised and no payment
// is taken. Every product can be quoted; controlled substances only to buyers
// in India who give a drug licence number.

const maxQuoteItems = 50

type QuoteItem struct {
	Slug string `json:"slug" binding:"required,max=200"`
	Qty  int    `json:"qty" binding:"min=1,max=1000000"`
}

// The form asks only what is needed to reach the buyer on WhatsApp: name,
// email, phone and country, and an optional address. The supplier asks for a
// prescription or drug licence on WhatsApp where the medicine needs one.
type quoteReq struct {
	Name        string `json:"name" binding:"required,max=120"`
	Email       string `json:"email" binding:"required,email,max=254"`
	Mobile      string `json:"mobile" binding:"required,max=24"`
	CountryCode string `json:"countryCode" binding:"required,len=2,alpha"`
	Address     string `json:"address" binding:"max=300"`
	// Asked for only when the list has a controlled medicine.
	LicenceNumber string      `json:"licenceNumber" binding:"max=80"`
	Items         []QuoteItem `json:"items" binding:"required,min=1,max=50,dive"`
	Website       string      `json:"website"` // honeypot, as in publicReq
}

// quotePhone returns the number to store (digits) and to show (+ and
// country code). Indian numbers may be typed as 10 digits; others must
// include their country code.
func quotePhone(country, raw string) (store, show string, ok bool) {
	if country == "IN" {
		m := auth.NormaliseMobile(raw)
		return m, "+91 " + m, len(m) == 10
	}
	var d strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			d.WriteRune(r)
		}
	}
	s := strings.TrimLeft(d.String(), "0")
	return s, "+" + s, len(s) >= 7 && len(s) <= 15
}

type quoteLine struct {
	Name       string
	Qty        int
	Rx         bool
	Controlled bool
}

// quoteLines looks the items up in this storefront, in the order given.
func (r *Repo) quoteLines(ctx context.Context, businessID string, items []QuoteItem) ([]quoteLine, error) {
	qty := map[string]int{}
	slugs := []string{}
	for _, it := range items {
		if _, seen := qty[it.Slug]; !seen {
			slugs = append(slugs, it.Slug)
		}
		qty[it.Slug] = it.Qty
	}
	rows, err := r.pool.Query(ctx, `
		SELECT p.slug, p.name, bp.requires_prescription, p.is_controlled_substance
		  FROM storefront_listings bp JOIN products p ON p.id = bp.product_id
		 WHERE bp.business_id = $1 AND p.slug = ANY($2)
		 ORDER BY array_position($2::text[], p.slug)`, businessID, slugs)
	if err != nil {
		return nil, fmt.Errorf("quote products: %w", err)
	}
	defer rows.Close()
	var out []quoteLine
	for rows.Next() {
		var slug string
		var l quoteLine
		if err := rows.Scan(&slug, &l.Name, &l.Rx, &l.Controlled); err != nil {
			return nil, err
		}
		l.Qty = qty[slug]
		out = append(out, l)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(out) != len(slugs) {
		return nil, httpx.ErrValidation.WithMessage("A product in your list is no longer listed. Please refresh the page and try again.")
	}
	return out, nil
}

// licencePattern is a plausibility check only; the supplier verifies it.
var licencePattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9/ .,()_-]{4,79}$`)

// checkQuote applies who-may-ask-for-what: a list with a controlled medicine
// is quoted only to a buyer in India who gives a drug licence number.
func checkQuote(req *quoteReq, lines []quoteLine) error {
	for _, l := range lines {
		if !l.Controlled {
			continue
		}
		if req.CountryCode != "IN" {
			return httpx.ErrForbidden.WithMessage(l.Name + " is a controlled medicine and is quoted only to licensed buyers in India.")
		}
		if !licencePattern.MatchString(req.LicenceNumber) || !strings.ContainsAny(req.LicenceNumber, "0123456789") {
			return httpx.ErrValidation.WithFields(map[string]string{"licenceNumber": "Enter your drug licence number, for example 20B/21B-KA-1234."})
		}
	}
	return nil
}

// WithWhatsApp sets the number and brand for the quote handoff message.
func (h *Handlers) WithWhatsApp(number, brand string) *Handlers {
	h.waNumber, h.brand = number, brand
	return h
}

func (h *Handlers) createQuote(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var req quoteReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	if req.Website != "" {
		httpx.Created(c, gin.H{"reference": "", "whatsappLink": ""})
		return
	}
	for _, f := range []*string{&req.Name, &req.Address, &req.LicenceNumber} {
		*f = singleLine(*f)
	}
	req.Email = strings.TrimSpace(req.Email)
	req.CountryCode = strings.ToUpper(req.CountryCode)
	mobile, phone, okPhone := quotePhone(req.CountryCode, req.Mobile)
	if !okPhone {
		msg := "Enter your phone number with its country code, for example +44 7700 900123."
		if req.CountryCode == "IN" {
			msg = "Enter a 10-digit mobile number."
		}
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"mobile": msg}))
		return
	}
	if req.Name == "" {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"name": "Enter your name."}))
		return
	}
	lines, err := h.repo.quoteLines(c.Request.Context(), businessID, req.Items)
	if err == nil {
		err = checkQuote(&req, lines)
	}
	if err != nil {
		httpx.Fail(c, err)
		return
	}

	controlled := false
	for _, l := range lines {
		controlled = controlled || l.Controlled
	}
	if !controlled {
		req.LicenceNumber = ""
	}
	ref := idgen.QuoteReference()
	products := make([]string, len(lines))
	var list strings.Builder
	for i, l := range lines {
		products[i] = fmt.Sprintf("%s x %d", l.Name, l.Qty)
		fmt.Fprintf(&list, "- %s\n", products[i])
	}
	var who strings.Builder
	for _, f := range [][2]string{{"Name", req.Name}, {"Phone", phone}, {"Email", req.Email}, {"Country", req.CountryCode},
		{"Address", req.Address}, {"Drug licence no.", req.LicenceNumber}} {
		if f[1] != "" {
			fmt.Fprintf(&who, "%s: %s\n", f[0], f[1])
		}
	}
	message := "Quote request " + ref + "\n" + who.String()
	if controlled {
		message += "Controlled medicine: check this licence before you quote.\n"
	}
	if _, err := h.repo.pool.Exec(c.Request.Context(), `
		INSERT INTO enquiries (business_id, channel, products_discussed, intent, contact_name, contact_email, contact_mobile, message, country_code)
		VALUES ($1, 'WEB_FORM', $2, 'quote request', $3, NULLIF($4, ''), $5, $6, $7)`,
		businessID, products, req.Name, req.Email, mobile, strings.TrimSpace(message), req.CountryCode); err != nil {
		httpx.Fail(c, fmt.Errorf("store quote request: %w", err))
		return
	}
	if h.mailer.Enabled() && len(h.notifyTo) > 0 {
		h.mailer.SendAsync(notifications.Message{To: h.notifyTo, ReplyTo: strings.TrimSpace(req.Email),
			Subject: "New quote request " + ref,
			Body:    message + "\n\n" + list.String() + "\n" + h.siteURL + "/admin/enquiries\n"})
	}
	link := ""
	if h.waNumber != "" {
		link = whatsapp.Link(h.waNumber, fmt.Sprintf("Hi %s, please send me a quote for request %s:\n%s\n%s\nPlease share price, stock and delivery time.",
			h.brand, ref, list.String(), who.String()))
	}
	httpx.Created(c, gin.H{"reference": ref, "whatsappLink": link})
}
