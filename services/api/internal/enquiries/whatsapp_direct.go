package enquiries

import (
	"fmt"
	"strings"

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
// Prescription medicines are quoted only to pharmacies, distributors and
// hospitals: the buyer says which they are and gives a drug licence number,
// which goes into the message for the supplier to check. Controlled medicines
// are not quoted at all.

type whatsappReq struct {
	Slug          string `json:"slug" binding:"required,max=200"`
	BuyerType     string `json:"buyerType" binding:"max=20"`
	LicenceNumber string `json:"licenceNumber" binding:"max=80"`
	Website       string `json:"website"` // honeypot, as in publicReq
}

// whatsappMessage is the text the buyer sends; the reference lets the
// supplier and staff match the chat to the stored enquiry. buyer is empty
// for products that need no licence.
func whatsappMessage(product, buyer, ref string) string {
	msg := fmt.Sprintf("Hello, I am interested in %s. Please share availability, minimum order quantity and quotation.", product)
	if buyer != "" {
		msg += "\n" + buyer + "."
	}
	return msg + fmt.Sprintf(" (Ref %s)", ref)
}

// checkWhatsAppBuyer applies the quote form's rule to a prescription
// medicine: a licensed business, with a plausible licence number. It returns
// the line that introduces the buyer in the message.
func checkWhatsAppBuyer(req *whatsappReq) (string, error) {
	buyer, ok := buyerTypes[req.BuyerType]
	if !ok || !buyer.rx {
		return "", httpx.ErrForbidden.WithMessage("Prescription medicines are quoted only to pharmacies, distributors and hospitals with a drug licence.")
	}
	req.LicenceNumber = singleLine(req.LicenceNumber)
	if !licencePattern.MatchString(req.LicenceNumber) || !strings.ContainsAny(req.LicenceNumber, "0123456789") {
		return "", httpx.ErrValidation.WithFields(map[string]string{"licenceNumber": "Enter your drug licence number. It is needed for prescription medicines."})
	}
	return fmt.Sprintf("I am a %s, drug licence no. %s", strings.ToLower(buyer.label), req.LicenceNumber), nil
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
	buyer := ""
	if p.Rx {
		if buyer, err = checkWhatsAppBuyer(&req); err != nil {
			httpx.Fail(c, err)
			return
		}
	}

	ref := idgen.QuoteReference()
	note := "WhatsApp enquiry " + ref + "\nThe buyer tapped Enquire on WhatsApp; their name and number are in the WhatsApp chat."
	if buyer != "" {
		note += "\n" + buyer + ".\nCheck this licence before you quote prescription medicines."
	}
	if _, err := h.repo.pool.Exec(c.Request.Context(), `
		INSERT INTO enquiries (business_id, channel, products_discussed, intent, message)
		VALUES ($1, 'OTHER', $2, 'whatsapp enquiry', $3)`,
		businessID, []string{p.Name}, note); err != nil {
		httpx.Fail(c, fmt.Errorf("store whatsapp enquiry: %w", err))
		return
	}
	httpx.Created(c, gin.H{"reference": ref, "whatsappLink": whatsapp.Link(h.waNumber, whatsappMessage(p.Name, buyer, ref))})
}
