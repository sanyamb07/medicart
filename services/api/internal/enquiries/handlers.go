package enquiries

import (
	"fmt"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/malware"
	"github.com/sanyam/medicart/services/api/internal/notifications"
	"github.com/sanyam/medicart/services/api/internal/storage"
)

type Handlers struct {
	repo     *Repo
	mailer   *notifications.Mailer
	notifyTo []string
	siteURL  string
	waNumber string
	brand    string
	// Other ways to send a quote list (see WithQuoteContacts).
	quoteEmail string
	smsNumber  string
	// Prescription attachments (see WithAttachments).
	store     storage.Store
	scanner   malware.Scanner
	maxUpload int64
	urlTTL    time.Duration
}

func NewHandlers(repo *Repo) *Handlers { return &Handlers{repo: repo} }

// WithEmailAlerts makes every website enquiry also email the given
// addresses (best-effort, after the enquiry is safely stored).
func (h *Handlers) WithEmailAlerts(m *notifications.Mailer, to []string, siteURL string) *Handlers {
	h.mailer, h.notifyTo, h.siteURL = m, to, strings.TrimRight(siteURL, "/")
	return h
}

// Register mounts the business admin's "Enquiries" (AI leads) screen — the
// caller must already require an ADMIN/ORDER_MANAGER/CUSTOMER_SUPPORT role
// at the resolved business.
func (h *Handlers) Register(r gin.IRouter) {
	r.GET("/enquiries", h.list)
	r.PUT("/enquiries/:id", h.update)
	r.GET("/enquiries/:id/events", h.events)
	r.GET("/enquiries-insights", h.insights)
	r.GET("/enquiries/:id/attachments", h.listAttachments)
}

// RegisterPublic mounts the website enquiry form endpoint. The caller wraps
// it in a per-IP rate limit.
func (h *Handlers) RegisterPublic(r gin.IRouter) {
	r.POST("/enquiries", h.createPublic)
	r.POST("/enquiries/quote", h.createQuote)
	r.POST("/enquiries/whatsapp", h.createWhatsApp)
	r.POST("/enquiries/price-request", h.createPriceRequest)
	r.POST("/enquiries/attachments", h.uploadAttachment)
	r.DELETE("/enquiries/attachments/:token", h.deleteAttachment)
}

type publicReq struct {
	Name        string `json:"name" binding:"required,min=1,max=120"`
	Email       string `json:"email" binding:"required,email,max=254"`
	Phone       string `json:"phone" binding:"max=20"`
	CountryCode string `json:"countryCode" binding:"omitempty,len=2,alpha"`
	ProductSlug string `json:"productSlug" binding:"max=200"`
	Message     string `json:"message" binding:"required,min=5,max=2000"`
	// Website is a honeypot: hidden from people, filled in by naive bots.
	Website string `json:"website"`
}

func (h *Handlers) createPublic(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var req publicReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	if req.Website != "" {
		// Pretend success so the bot learns nothing; store nothing.
		httpx.Created(c, gin.H{"received": true})
		return
	}
	in := PublicInput{
		Name:        singleLine(req.Name),
		Email:       strings.TrimSpace(req.Email),
		Phone:       singleLine(req.Phone),
		CountryCode: strings.ToUpper(req.CountryCode),
		ProductSlug: req.ProductSlug,
		Message:     strings.TrimSpace(stripControls(req.Message, true)),
	}
	if in.Name == "" {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"name": "Enter your name."}))
		return
	}
	_, productName, err := h.repo.CreatePublic(c.Request.Context(), businessID, in)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	// Stored first, alerted second: a mail failure can never lose a lead.
	if h.mailer.Enabled() && len(h.notifyTo) > 0 {
		h.mailer.SendAsync(enquiryEmail(h.notifyTo, h.siteURL, in, productName))
	}
	httpx.Created(c, gin.H{"received": true})
}

// singleLine removes every control character (including CR/LF) from a
// short field such as a name; stripControls keeps newlines/tabs for the
// free-text message.
func singleLine(s string) string { return strings.TrimSpace(stripControls(s, false)) }

func stripControls(s string, keepNewlines bool) string {
	return strings.Map(func(r rune) rune {
		if keepNewlines && (r == '\n' || r == '\t') {
			return r
		}
		if r < 0x20 || r == 0x7f || (r >= 0x80 && r < 0xa0) {
			if keepNewlines {
				return -1
			}
			return ' '
		}
		return r
	}, s)
}

func enquiryEmail(to []string, siteURL string, in PublicInput, productName string) notifications.Message {
	subject := "New enquiry from " + in.Name
	if productName != "" {
		subject = "New enquiry: " + productName
	}
	or := func(v string) string {
		if v == "" {
			return "-"
		}
		return v
	}
	body := fmt.Sprintf(`A visitor sent an enquiry on the website.

Name:     %s
Email:    %s
Phone:    %s
Country:  %s
Product:  %s

Message:
%s

Reply to this email to answer them directly, and update the enquiry's
status in the admin screen:
%s/admin/enquiries

(Automatic alert. The enquiry is stored whether or not this email arrives.)
`, in.Name, in.Email, or(in.Phone), or(in.CountryCode), or(productName), in.Message, siteURL)
	return notifications.Message{To: to, ReplyTo: in.Email, Subject: subject, Body: body}
}

func (h *Handlers) list(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	f := Filter{Status: c.Query("status"), Country: c.Query("country"), Source: c.Query("source"), Query: c.Query("q")}
	for _, d := range []struct {
		key  string
		dst  **time.Time
		days int
	}{{"from", &f.From, 0}, {"to", &f.To, 1}} { // "to" is inclusive of that day
		if v := c.Query(d.key); v != "" {
			t, err := time.Parse("2006-01-02", v)
			if err != nil {
				httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{d.key: "Use a date like 2026-12-31."}))
				return
			}
			t = t.AddDate(0, 0, d.days)
			*d.dst = &t
		}
	}
	rows, err := h.repo.List(c.Request.Context(), businessID, f)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, rows)
}

func (h *Handlers) events(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	evs, err := h.repo.Events(c.Request.Context(), businessID, c.Param("id"))
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, evs)
}

type updateReq struct {
	Status        string   `json:"status" binding:"required"`
	Notes         *string  `json:"notes" binding:"omitempty,max=4000"`
	FollowUpAt    *string  `json:"followUpAt"` // RFC3339, optional
	QuoteAmount   *float64 `json:"quoteAmount"`
	QuoteCurrency *string  `json:"quoteCurrency"`
	LostReason    *string  `json:"lostReason"`
}

func (h *Handlers) update(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var req updateReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	var followUp *time.Time
	if req.FollowUpAt != nil && *req.FollowUpAt != "" {
		t, err := time.Parse(time.RFC3339, *req.FollowUpAt)
		if err != nil {
			httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"followUpAt": "Use an RFC3339 timestamp."}))
			return
		}
		followUp = &t
	}
	in := UpdateInput{Status: req.Status, Notes: blankNil(req.Notes), FollowUpAt: followUp,
		QuoteAmount: req.QuoteAmount, QuoteCurrency: blankNil(req.QuoteCurrency), LostReason: blankNil(req.LostReason)}
	if in.QuoteCurrency != nil {
		up := strings.ToUpper(*in.QuoteCurrency)
		in.QuoteCurrency = &up
	}
	if p := httpx.CurrentPrincipal(c); p != nil {
		in.ChangedBy = p.UserID
	}
	row, err := h.repo.Update(c.Request.Context(), businessID, c.Param("id"), in)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, row)
}

func blankNil(s *string) *string {
	if s == nil || strings.TrimSpace(*s) == "" {
		return nil
	}
	t := strings.TrimSpace(*s)
	return &t
}
