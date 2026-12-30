package enquiries

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/jackc/pgx/v5"
	"github.com/sanyam/medicart/services/api/internal/auth"
	"github.com/sanyam/medicart/services/api/internal/catalog"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/medai"

	"github.com/sanyam/medicart/services/api/internal/db"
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
	// What the buyer wrote or said for this item (AI helper), how it became
	// this product, and earlier versions they corrected. Method: "exact"
	// (brand and strength as written; checked again here), "selected" (the
	// buyer chose it from possible matches) or empty (added from a product
	// page or search).
	AsWritten string   `json:"asWritten" binding:"max=200"`
	Method    string   `json:"method" binding:"omitempty,oneof=exact selected"`
	History   []string `json:"history" binding:"max=5,dive,max=200"`
}

// RequestedItem is a medicine the buyer asked for by name that is not in the
// catalogue (or not in the strength asked for). It is passed on as written
// for the supplier to check by hand, never matched to a product here.
type RequestedItem struct {
	Text      string   `json:"text" binding:"required,max=120"`
	Qty       int      `json:"qty" binding:"min=1,max=100000"`
	AsWritten string   `json:"asWritten" binding:"max=200"`
	History   []string `json:"history" binding:"max=5,dive,max=200"`
}

// itemDetail is stored per medicine (enquiries.item_details) so staff see
// what the buyer meant, not only what the list ended up holding.
type itemDetail struct {
	Kind      string   `json:"kind"` // catalogue | as_written
	Product   string   `json:"product,omitempty"`
	Slug      string   `json:"slug,omitempty"`
	Text      string   `json:"text,omitempty"` // as_written: the request as sent
	Qty       int      `json:"qty"`
	AsWritten string   `json:"asWritten,omitempty"`
	Method    string   `json:"method"` // exact | selected | product_page | as_written
	History   []string `json:"history,omitempty"`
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
	Items       []QuoteItem `json:"items" binding:"max=50,dive"`
	// Medicines not found in the catalogue; a list may hold only these.
	Requests []RequestedItem `json:"requests" binding:"max=20,dive"`
	// How the list was built: search (default), ai_text, ai_voice, ai_photo.
	Source  string `json:"source" binding:"omitempty,oneof=search ai_text ai_voice ai_photo"`
	Website string `json:"website"` // honeypot, as in publicReq
	// How the buyer chose to send the list: whatsapp (default), email or sms
	// (iMessage on an iPhone). Recorded with the request.
	Channel string `json:"channel" binding:"omitempty,oneof=whatsapp email sms"`
	// Anything else the buyer wants the supplier to know.
	Notes string `json:"notes" binding:"max=1000"`
	// What the buyer typed or said before it became a list (AI helper).
	OriginalInput string `json:"originalInput" binding:"max=2000"`
	// Tokens of prescription files uploaded with POST /enquiries/attachments.
	Attachments []string `json:"attachments" binding:"max=3,dive,max=128"`
	// A retry with the same key returns the first enquiry instead of a duplicate.
	IdempotencyKey string `json:"idempotencyKey" binding:"omitempty,min=16,max=64"`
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
	Item       QuoteItem
	Product    *catalog.Product
}

// quoteLines looks the items up in this storefront, in the order given.
func (r *Repo) quoteLines(ctx context.Context, businessID string, items []QuoteItem) ([]quoteLine, error) {
	qty := map[string]int{}
	first := map[string]QuoteItem{}
	slugs := []string{}
	for _, it := range items {
		if _, seen := qty[it.Slug]; !seen {
			slugs = append(slugs, it.Slug)
			first[it.Slug] = it
		}
		qty[it.Slug] = it.Qty
	}
	rows, err := r.pool.Query(ctx, `
		SELECT p.slug, p.name, bp.requires_prescription, p.is_controlled_substance,
		       p.strength, p.dosage_form, p.generic_name, b.name
		  FROM storefront_listings bp JOIN products p ON p.id = bp.product_id
		  LEFT JOIN brands b ON b.id = p.brand_id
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
		p := &catalog.Product{}
		if err := rows.Scan(&slug, &l.Name, &l.Rx, &l.Controlled, &p.Strength, &p.DosageForm, &p.GenericName, &p.BrandName); err != nil {
			return nil, err
		}
		p.Name, p.Slug = l.Name, slug
		l.Qty, l.Item, l.Product = qty[slug], first[slug], p
		out = append(out, l)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(out) != len(slugs) {
		return nil, httpx.ErrValidation.WithMessage("A product in your list is no longer listed. Please refresh the page and try again.")
	}
	// The page ticks a product for the buyer only when it is exactly what
	// they wrote; check that here too, so no client can send a guess as a
	// match.
	for _, l := range out {
		if l.Item.Method == "exact" && !medai.ExactFor(l.Item.AsWritten, l.Product) {
			return nil, httpx.ErrValidation.WithMessage(fmt.Sprintf(
				"“%s” isn't an exact match for %s. Go back to your list and choose the product you mean.",
				singleLine(l.Item.AsWritten), l.Name))
		}
	}
	return out, nil
}

func cleanHistory(h []string) []string {
	out := []string{}
	for _, x := range h {
		if x = singleLine(x); x != "" {
			out = append(out, x)
		}
	}
	return out
}

// details builds item_details and says, per catalogue line, what the buyer
// wrote when it differs from the product name (for the supplier's message).
func details(lines []quoteLine, reqs []RequestedItem) []itemDetail {
	out := []itemDetail{}
	for _, l := range lines {
		m := l.Item.Method
		if m == "" {
			m = "product_page"
		}
		out = append(out, itemDetail{Kind: "catalogue", Product: l.Name, Slug: l.Product.Slug, Qty: l.Qty,
			AsWritten: singleLine(l.Item.AsWritten), Method: m, History: cleanHistory(l.Item.History)})
	}
	seen := map[string]bool{}
	for _, r := range reqs {
		t := singleLine(r.Text)
		if t == "" || seen[strings.ToLower(t)] {
			continue
		}
		seen[strings.ToLower(t)] = true
		out = append(out, itemDetail{Kind: "as_written", Text: t, Qty: max(r.Qty, 1),
			AsWritten: singleLine(r.AsWritten), Method: "as_written", History: cleanHistory(r.History)})
	}
	return out
}

// writtenAs: the buyer's words, when they don't already name the product
// ("zudna 100" chosen as ZUDENA 100MG; "para" chosen as PARA 500MG is fine).
func writtenAs(l quoteLine) string {
	w := singleLine(l.Item.AsWritten)
	if w == "" || l.Item.Method != "selected" {
		return ""
	}
	first := strings.Fields(strings.ToLower(w))
	if len(first) > 0 && strings.HasPrefix(strings.ToLower(l.Name), first[0]+" ") {
		return ""
	}
	return w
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
	requested := cleanRequests(req.Requests)
	if len(req.Items) == 0 && len(requested) == 0 {
		httpx.Fail(c, httpx.ErrValidation.WithMessage("Add at least one medicine to your list."))
		return
	}
	if req.Source == "" {
		req.Source = "search"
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
		if w := writtenAs(l); w != "" {
			fmt.Fprintf(&list, "- %s (buyer wrote “%s”)\n", products[i], w)
		} else {
			fmt.Fprintf(&list, "- %s\n", products[i])
		}
	}
	itemJSON, err := json.Marshal(details(lines, req.Requests))
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	if len(requested) > 0 {
		if len(lines) > 0 {
			list.WriteString("\n")
		}
		list.WriteString("Also requested (not in the catalogue, please check):\n")
		for _, r := range requested {
			fmt.Fprintf(&list, "- %s\n", r)
		}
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
	if notes := singleLine(req.Notes); notes != "" {
		fmt.Fprintf(&list, "\nNotes: %s\n", notes)
		message += "Notes: " + notes + "\n"
	}
	if n := len(req.Attachments); n > 0 {
		line := fmt.Sprintf("Prescription: %d %s attached to this request.\n", n, map[bool]string{true: "file", false: "files"}[n == 1])
		list.WriteString("\n" + line)
		message += line
	}
	// Stored (with its attachments) before any link is handed out, so the
	// request survives even if WhatsApp never opens. A retry with the same
	// idempotency key gets the first enquiry's reference back.
	ctx := c.Request.Context()
	duplicate := false
	err = h.repo.pool.InTx(ctx, func(q db.Querier) error {
		var id string
		err := q.QueryRow(ctx, `
			INSERT INTO enquiries (business_id, channel, products_discussed, requested_items, intent, contact_name, contact_email,
			                       contact_mobile, message, country_code, quote_reference, input_source, idempotency_key, original_input,
			                       item_details)
			VALUES ($1, 'WEB_FORM', $2, $3, 'quote request', $4, NULLIF($5, ''), $6, $7, $8, $9, $10, NULLIF($11, ''), NULLIF($12, ''), $13)
			ON CONFLICT (business_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
			RETURNING id::text`,
			businessID, products, requested, req.Name, req.Email, mobile, strings.TrimSpace(message), req.CountryCode, ref, req.Source,
			req.IdempotencyKey, strings.TrimSpace(req.OriginalInput), itemJSON).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			duplicate = true
			return q.QueryRow(ctx, `SELECT quote_reference FROM enquiries WHERE business_id = $1 AND idempotency_key = $2`,
				businessID, req.IdempotencyKey).Scan(&ref)
		}
		if err != nil {
			return err
		}
		_, err = linkAttachments(ctx, q, businessID, id, req.Attachments)
		return err
	})
	if err != nil {
		httpx.Fail(c, fmt.Errorf("store quote request: %w", err))
		return
	}
	if !duplicate && h.mailer.Enabled() && len(h.notifyTo) > 0 {
		h.mailer.SendAsync(notifications.Message{To: h.notifyTo, ReplyTo: strings.TrimSpace(req.Email),
			Subject: "New quote request " + ref,
			Body:    message + "\n\n" + list.String() + "\n" + h.siteURL + "/admin/enquiries\n"})
	}
	text := fmt.Sprintf("Hi %s, please send me a quote for request %s:\n%s\n%s\nPlease share price, stock and delivery time.",
		h.brand, ref, list.String(), who.String())
	link := ""
	if h.waNumber != "" {
		link = whatsapp.Link(h.waNumber, whatsappMessage(h.brand, req.Name, ref)) // reference only; email and text carry the list
	}
	sms := h.smsNumber
	if sms == "" {
		sms = h.waNumber
	}
	httpx.Created(c, gin.H{"reference": ref, "whatsappLink": link,
		"emailLink": mailtoLink(h.quoteEmail, "Quote request "+ref, text), "smsLink": smsLink(sms, text)})
}

// cleanRequests keeps each requested name on one line, drops blanks and
// repeats, and formats it as "Name x qty".
func cleanRequests(in []RequestedItem) []string {
	out := []string{}
	seen := map[string]bool{}
	for _, r := range in {
		t := singleLine(r.Text)
		if t == "" || seen[strings.ToLower(t)] {
			continue
		}
		seen[strings.ToLower(t)] = true
		out = append(out, fmt.Sprintf("%s x %d", t, max(r.Qty, 1)))
	}
	return out
}
