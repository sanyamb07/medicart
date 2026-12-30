package enquiries

import (
	"fmt"
	"net/mail"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/notifications"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
)

// "Get price and availability" on a medicine page: one email address or phone
// number, a country and permission to reply. It is stored like every other
// enquiry, with a reference, so staff answer it from the same screen.

type priceReq struct {
	Slug        string `json:"slug" binding:"required,max=200"`
	Contact     string `json:"contact" binding:"required,max=254"`
	CountryCode string `json:"countryCode" binding:"required,len=2,alpha"`
	Consent     bool   `json:"consent"`
	Website     string `json:"website"` // honeypot, as in publicReq
}

// priceContact reads the one contact field: anything with an @ is an email
// address, the rest a phone number (as quotePhone stores it).
func priceContact(country, raw string) (email, mobile, show string, err error) {
	raw = singleLine(raw)
	if strings.Contains(raw, "@") {
		a, perr := mail.ParseAddress(raw)
		if perr != nil || a.Address != raw || !strings.Contains(raw[strings.LastIndex(raw, "@"):], ".") {
			return "", "", "", httpx.ErrValidation.WithFields(map[string]string{"contact": "Check the email address, for example name@company.com."})
		}
		return raw, "", raw, nil
	}
	store, show, ok := quotePhone(country, raw)
	if !ok {
		msg := "Enter an email address, or a phone number with its country code, for example +44 7700 900123."
		if country == "IN" {
			msg = "Enter an email address or a 10-digit mobile number."
		}
		return "", "", "", httpx.ErrValidation.WithFields(map[string]string{"contact": msg})
	}
	return "", store, show, nil
}

func (h *Handlers) createPriceRequest(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var req priceReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	if req.Website != "" {
		httpx.Created(c, gin.H{"reference": "QR-RECEIVED"})
		return
	}
	if !req.Consent {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"consent": "Tick the box so we may reply to you."}))
		return
	}
	country := strings.ToUpper(req.CountryCode)
	email, mobile, show, err := priceContact(country, req.Contact)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	lines, err := h.repo.quoteLines(c.Request.Context(), businessID, []QuoteItem{{Slug: req.Slug, Qty: 1}})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	p := lines[0]
	ref := idgen.QuoteReference()
	note := "Price and availability request " + ref + "\nContact: " + show + "\nCountry: " + country +
		"\nAgreed to: a reply by email or phone about this request only (no marketing)."
	if country != "IN" {
		note += "\nOutside India: confirm this is a licensed business before you quote."
	}
	if p.Controlled {
		note += "\nControlled medicine: check the buyer's drug licence before you quote."
	}
	if _, err := h.repo.pool.Exec(c.Request.Context(), `
		INSERT INTO enquiries (business_id, channel, products_discussed, intent, message, contact_email, contact_mobile, country_code, quote_reference)
		VALUES ($1, 'WEB_FORM', $2, 'price request', $3, NULLIF($4, ''), NULLIF($5, ''), $6, $7)`,
		businessID, []string{p.Name}, note, email, mobile, country, ref); err != nil {
		httpx.Fail(c, fmt.Errorf("store price request: %w", err))
		return
	}
	// Stored first, alerted second: a mail failure can never lose a lead.
	if h.mailer.Enabled() && len(h.notifyTo) > 0 {
		h.mailer.SendAsync(notifications.Message{To: h.notifyTo, ReplyTo: email, Subject: "New price request " + ref,
			Body: note + "\n\n- " + p.Name + "\n\n" + h.siteURL + "/admin/enquiries\n"})
	}
	httpx.Created(c, gin.H{"reference": ref})
}
