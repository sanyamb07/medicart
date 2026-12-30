package enquiries

import (
	"fmt"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/notifications"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
	"github.com/sanyam/medicart/services/api/internal/whatsapp"
)

// Direct WhatsApp enquiry: the buyer gives a name and phone number, then
// WhatsApp opens with a ready message. It is stored as an enquiry with a
// reference, so staff see who wants what even if the message is never sent,
// and the product is looked up there, never written in the WhatsApp message,
// and a later review can be tied to it. The server builds the link, so the
// number it goes to can later be the supplier's own.
//
// Every quotable medicine works the same way, prescription ones included:
// the supplier asks for a prescription or drug licence on WhatsApp where the
// medicine needs one. Controlled medicines work the same way; the stored
// enquiry flags them so staff check the buyer's licence in the chat.

type whatsappReq struct {
	Slug        string `json:"slug" binding:"required,max=200"`
	Name        string `json:"name" binding:"required,max=120"`
	Mobile      string `json:"mobile" binding:"required,max=24"`
	CountryCode string `json:"countryCode" binding:"required,len=2,alpha"`
	Website     string `json:"website"` // honeypot, as in publicReq
}

// whatsappMessage is the text the buyer sends, for one product or a whole
// list: a name and the reference staff look up, nothing else. WhatsApp's
// business policy does not allow dealing in medicines there, so no medicine
// name, quantity, note or prescription detail may be added to it.
func whatsappMessage(brand, name, ref string) string {
	return fmt.Sprintf("Hello %s, my name is %s. I have sent an enquiry on your website. My reference is %s. Please tell me the next step.", brand, name, ref)
}

func (h *Handlers) createWhatsApp(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var req whatsappReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	if req.Website != "" {
		httpx.Created(c, gin.H{"reference": "", "whatsappLink": ""})
		return
	}
	if h.waNumber == "" {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("WhatsApp enquiries are not available right now. Please use Add to quote."))
		return
	}
	req.Name = singleLine(req.Name)
	req.CountryCode = strings.ToUpper(req.CountryCode)
	if req.Name == "" {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"name": "Enter your name."}))
		return
	}
	mobile, phone, okPhone := quotePhone(req.CountryCode, req.Mobile)
	if !okPhone {
		httpx.Fail(c, errPhone(req.CountryCode))
		return
	}
	lines, err := h.repo.quoteLines(c.Request.Context(), businessID, []QuoteItem{{Slug: req.Slug, Qty: 1}})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	p := lines[0]
	ref := idgen.QuoteReference()
	note := "WhatsApp enquiry " + ref + "\nName: " + req.Name + "\nPhone: " + phone + "\nCountry: " + req.CountryCode
	if p.Controlled {
		note += "\nControlled medicine: check the buyer's drug licence before you quote."
	}
	if _, err := h.repo.pool.Exec(c.Request.Context(), `
		INSERT INTO enquiries (business_id, channel, products_discussed, intent, message, contact_name, contact_mobile, country_code, quote_reference, input_source)
		VALUES ($1, 'OTHER', $2, 'whatsapp enquiry', $3, $4, $5, $6, $7, 'search')`,
		businessID, []string{p.Name}, note, req.Name, mobile, req.CountryCode, ref); err != nil {
		httpx.Fail(c, fmt.Errorf("store whatsapp enquiry: %w", err))
		return
	}
	if h.mailer.Enabled() && len(h.notifyTo) > 0 {
		h.mailer.SendAsync(notifications.Message{To: h.notifyTo, Subject: "New WhatsApp enquiry " + ref,
			Body: note + "\n\n- " + p.Name + "\n\n" + h.siteURL + "/admin/enquiries\n"})
	}
	httpx.Created(c, gin.H{"reference": ref, "whatsappLink": whatsapp.Link(h.waNumber, whatsappMessage(h.brand, req.Name, ref))})
}
