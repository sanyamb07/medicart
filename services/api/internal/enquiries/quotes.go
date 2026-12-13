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
// is taken. Prescription products are quoted to licensed businesses only, and
// controlled substances are not quoted through the site at all.

// buyerTypes are the buyers a quote can be requested by. The value says
// whether that buyer may ask for prescription products (with a licence).
var buyerTypes = map[string]struct {
	label string
	rx    bool
}{
	"PHARMACY":    {"Pharmacy / chemist", true},
	"DISTRIBUTOR": {"Distributor / wholesaler", true},
	"HOSPITAL":    {"Hospital / clinic", true},
	"BUSINESS":    {"Other business", false},
	"INDIVIDUAL":  {"Individual", false},
}

// licencePattern is a plausibility check only; staff verify the licence.
var licencePattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9/ .,()_-]{4,79}$`)

const maxQuoteItems = 50

type QuoteItem struct {
	Slug string `json:"slug" binding:"required,max=200"`
	Qty  int    `json:"qty" binding:"min=1,max=1000000"`
}

type quoteReq struct {
	BuyerType     string      `json:"buyerType" binding:"required"`
	Name          string      `json:"name" binding:"required,max=120"`
	BusinessName  string      `json:"businessName" binding:"max=160"`
	Mobile        string      `json:"mobile" binding:"required,max=20"`
	Email         string      `json:"email" binding:"omitempty,email,max=254"`
	City          string      `json:"city" binding:"required,max=100"`
	LicenceNumber string      `json:"licenceNumber" binding:"max=80"`
	Note          string      `json:"note" binding:"max=500"`
	Items         []QuoteItem `json:"items" binding:"required,min=1,max=50,dive"`
	Website       string      `json:"website"` // honeypot, as in publicReq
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

// checkQuote applies who-may-ask-for-what.
func checkQuote(req *quoteReq, lines []quoteLine) error {
	buyer, ok := buyerTypes[req.BuyerType]
	if !ok {
		return httpx.ErrValidation.WithFields(map[string]string{"buyerType": "Choose what kind of buyer you are."})
	}
	if req.BuyerType != "INDIVIDUAL" && req.BusinessName == "" {
		return httpx.ErrValidation.WithFields(map[string]string{"businessName": "Enter your business name."})
	}
	needsLicence := false
	for _, l := range lines {
		if l.Controlled {
			return httpx.ErrForbidden.WithMessage(l.Name + " is a controlled medicine and cannot be quoted through the website.")
		}
		needsLicence = needsLicence || l.Rx
	}
	if !needsLicence {
		return nil
	}
	if !buyer.rx {
		return httpx.ErrForbidden.WithMessage("Prescription medicines are quoted only to pharmacies, distributors and hospitals with a drug licence.")
	}
	if !licencePattern.MatchString(req.LicenceNumber) || !strings.ContainsAny(req.LicenceNumber, "0123456789") {
		return httpx.ErrValidation.WithFields(map[string]string{"licenceNumber": "Enter your drug licence number. It is needed for prescription medicines."})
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
	for _, f := range []*string{&req.Name, &req.BusinessName, &req.City, &req.LicenceNumber, &req.Note} {
		*f = singleLine(*f)
	}
	mobile := auth.NormaliseMobile(req.Mobile)
	if len(mobile) != 10 {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"mobile": "Enter a 10-digit mobile number."}))
		return
	}
	if req.Name == "" || req.City == "" {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("Enter your name and city."))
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

	ref := idgen.QuoteReference()
	products := make([]string, len(lines))
	var list strings.Builder
	for i, l := range lines {
		products[i] = fmt.Sprintf("%s x %d", l.Name, l.Qty)
		fmt.Fprintf(&list, "- %s\n", products[i])
	}
	var who strings.Builder
	fmt.Fprintf(&who, "Buyer: %s (%s)\n", req.Name, buyerTypes[req.BuyerType].label)
	for _, f := range [][2]string{{"Business", req.BusinessName}, {"City", req.City}, {"Drug licence no.", req.LicenceNumber}, {"Note", req.Note}} {
		if f[1] != "" {
			fmt.Fprintf(&who, "%s: %s\n", f[0], f[1])
		}
	}
	message := "Quote request " + ref + "\n" + who.String()
	if req.LicenceNumber != "" {
		message += "Check this licence before you quote prescription medicines."
	}
	if _, err := h.repo.pool.Exec(c.Request.Context(), `
		INSERT INTO enquiries (business_id, channel, products_discussed, intent, contact_name, contact_email, contact_mobile, message)
		VALUES ($1, 'WEB_FORM', $2, 'quote request', $3, NULLIF($4, ''), $5, $6)`,
		businessID, products, req.Name, strings.TrimSpace(req.Email), mobile, strings.TrimSpace(message)); err != nil {
		httpx.Fail(c, fmt.Errorf("store quote request: %w", err))
		return
	}
	if h.mailer.Enabled() && len(h.notifyTo) > 0 {
		h.mailer.SendAsync(notifications.Message{To: h.notifyTo, ReplyTo: strings.TrimSpace(req.Email),
			Subject: "New quote request " + ref,
			Body:    message + "\nMobile: " + mobile + "\n\n" + list.String() + "\n" + h.siteURL + "/admin/enquiries\n"})
	}
	link := ""
	if h.waNumber != "" {
		link = whatsapp.Link(h.waNumber, fmt.Sprintf("Hi %s, please send me a quote for request %s:\n%s\n%s\nPlease share price, stock and delivery time.",
			h.brand, ref, list.String(), who.String()))
	}
	httpx.Created(c, gin.H{"reference": ref, "whatsappLink": link})
}
