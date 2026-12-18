package enquiries

import (
	"fmt"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/platform/idgen"
	"github.com/sanyam/medicart/services/api/internal/whatsapp"
)

// Direct WhatsApp enquiry: one tap on a product opens WhatsApp with a ready
// message, with no form. The tap is stored as an enquiry with a reference
// (contact details arrive in the chat itself), so staff see it and a later
// review can be tied to it. The server builds the link, so the number it goes
// to can later be the supplier's own.
//
// Prescription medicines are not offered this way: they go through the quote
// form, which asks for the buyer's drug licence. Controlled medicines are not
// quoted at all.

type whatsappReq struct {
	Slug    string `json:"slug" binding:"required,max=200"`
	Website string `json:"website"` // honeypot, as in publicReq
}

// whatsappMessage is the text the buyer sends; the reference lets the
// supplier and staff match the chat to the stored enquiry.
func whatsappMessage(product, ref string) string {
	return fmt.Sprintf("Hello, I am interested in %s. Please share availability, minimum order quantity and quotation. (Ref %s)", product, ref)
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
	lines, err := h.repo.quoteLines(c.Request.Context(), businessID, []QuoteItem{{Slug: req.Slug, Qty: 1}})
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	p := lines[0]
	if p.Controlled {
		httpx.Fail(c, httpx.ErrForbidden.WithMessage(p.Name+" is a controlled medicine and cannot be quoted through the website."))
		return
	}
	if p.Rx {
		httpx.Fail(c, httpx.ErrValidation.WithMessage(p.Name+" is a prescription medicine. Use Add to quote and enter your drug licence number."))
		return
	}

	ref := idgen.QuoteReference()
	if _, err := h.repo.pool.Exec(c.Request.Context(), `
		INSERT INTO enquiries (business_id, channel, products_discussed, intent, message)
		VALUES ($1, 'OTHER', $2, 'whatsapp enquiry', $3)`,
		businessID, []string{p.Name},
		"WhatsApp enquiry "+ref+"\nThe buyer tapped Enquire on WhatsApp; their name and number are in the WhatsApp chat."); err != nil {
		httpx.Fail(c, fmt.Errorf("store whatsapp enquiry: %w", err))
		return
	}
	httpx.Created(c, gin.H{"reference": ref, "whatsappLink": whatsapp.Link(h.waNumber, whatsappMessage(p.Name, ref))})
}
