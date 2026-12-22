package enquiries

import (
	"context"
	"fmt"
	"net/url"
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
// in India.

const maxQuoteItems = 50

type QuoteItem struct {
	Slug string `json:"slug" binding:"required,max=200"`
	Qty  int    `json:"qty" binding:"min=1,max=1000000"`
}

// The form asks only what is needed to reach the buyer on WhatsApp: name,
// email, phone and country, and an optional address. The supplier asks for a
// prescription or drug licence on WhatsApp where the medicine needs one.
type quoteReq struct {
	Name        string      `json:"name" binding:"required,max=120"`
	Email       string      `json:"email" binding:"required,email,max=254"`
	Mobile      string      `json:"mobile" binding:"required,max=24"`
	CountryCode string      `json:"countryCode" binding:"required,len=2,alpha"`
	Address     string      `json:"address" binding:"max=300"`
	Items       []QuoteItem `json:"items" binding:"required,min=1,max=50,dive"`
	Website     string      `json:"website"` // honeypot, as in publicReq
	// How the buyer chose to send the list: whatsapp (default), email or sms
	// (iMessage on an iPhone). Recorded with the request.
	Channel string `json:"channel" binding:"omitempty,oneof=whatsapp email sms"`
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
	raw = strings.TrimSpace(raw)
	hasCode := strings.HasPrefix(raw, "+") || strings.HasPrefix(raw, "00")
	return s, "+" + s, hasCode && len(s) >= 7 && len(s) <= 15
}

func errPhone(country string) error {
	msg := "Enter your phone number with its country code, for example +44 7700 900123."
	if country == "IN" {
		msg = "Enter a 10-digit mobile number."
	}
	return httpx.ErrValidation.WithFields(map[string]string{"mobile": msg})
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

// checkQuote applies who-may-ask-for-what: a list with a controlled medicine
// is quoted only to a buyer in India. The form does not ask for a drug licence
// number; the supplier checks the licence on WhatsApp before quoting.
func checkQuote(req *quoteReq, lines []quoteLine) error {
	for _, l := range lines {
		if !l.Controlled {
			continue
		}
		if req.CountryCode != "IN" {
			return httpx.ErrForbidden.WithMessage(l.Name + " is a controlled medicine and is quoted only to licensed buyers in India.")
		}
	}
	return nil
}

// WithWhatsApp sets the number and brand for the quote handoff message.
func (h *Handlers) WithWhatsApp(number, brand string) *Handlers {
	h.waNumber, h.brand = number, brand
	return h
}

// WithQuoteContacts sets where a buyer may send the list instead of WhatsApp:
// a public email address (mailto) and a number for text messages / iMessage
// (sms:). An empty email gives no email link; an empty sms number falls back
// to the WhatsApp number.
func (h *Handlers) WithQuoteContacts(email, smsNumber string) *Handlers {
	h.quoteEmail, h.smsNumber = strings.TrimSpace(email), smsNumber
	return h
}

// escapeURI encodes for mailto: and sms: bodies, where "+" is not a space.
func escapeURI(s string) string { return strings.ReplaceAll(url.QueryEscape(s), "+", "%20") }

func mailtoLink(to, subject, body string) string {
	if to == "" {
		return ""
	}
	return "mailto:" + to + "?subject=" + escapeURI(subject) + "&body=" + escapeURI(body)
}

// smsLink works on iPhone (opens iMessage) and Android: "?&body=" is the
// form both accept.
func smsLink(number, body string) string {
	if number == "" {
		return ""
	}
	return "sms:+" + number + "?&body=" + escapeURI(body)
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
		httpx.Created(c, gin.H{"reference": "", "whatsappLink": "", "emailLink": "", "smsLink": ""})
		return
	}
	if req.Channel == "" {
		req.Channel = "whatsapp"
	}
	for _, f := range []*string{&req.Name, &req.Address} {
		*f = singleLine(*f)
	}
	req.Email = strings.TrimSpace(req.Email)
	req.CountryCode = strings.ToUpper(req.CountryCode)
	mobile, phone, okPhone := quotePhone(req.CountryCode, req.Mobile)
	if !okPhone {
		httpx.Fail(c, errPhone(req.CountryCode))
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
	ref := idgen.QuoteReference()
	products := make([]string, len(lines))
	var list strings.Builder
	for i, l := range lines {
		products[i] = fmt.Sprintf("%s x %d", l.Name, l.Qty)
		fmt.Fprintf(&list, "- %s\n", products[i])
	}
	var who strings.Builder
	for _, f := range [][2]string{{"Name", req.Name}, {"Phone", phone}, {"Email", req.Email}, {"Country", req.CountryCode},
		{"Address", req.Address}} {
		if f[1] != "" {
			fmt.Fprintf(&who, "%s: %s\n", f[0], f[1])
		}
	}
	message := "Quote request " + ref + "\n" + who.String() + "Sent by: " + map[string]string{
		"whatsapp": "WhatsApp", "email": "Email", "sms": "Text message"}[req.Channel] + "\n"
	if controlled {
		message += "Controlled medicine: check the buyer's drug licence before you quote.\n"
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
	text := fmt.Sprintf("Hi %s, please send me a quote for request %s:\n%s\n%s\nPlease share price, stock and delivery time.",
		h.brand, ref, list.String(), who.String())
	link := ""
	if h.waNumber != "" {
		link = whatsapp.Link(h.waNumber, text)
	}
	sms := h.smsNumber
	if sms == "" {
		sms = h.waNumber
	}
	httpx.Created(c, gin.H{"reference": ref, "whatsappLink": link,
		"emailLink": mailtoLink(h.quoteEmail, "Quote request "+ref, text), "smsLink": smsLink(sms, text)})
}
