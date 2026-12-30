package bizenquiry

import (
	"errors"
	"log/slog"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/notifications"
)

type Handlers struct {
	repo     *Repo
	log      *slog.Logger
	siteURL  string
	mailer   *notifications.Mailer
	notifyTo []string
}

func NewHandlers(repo *Repo, siteURL string, log *slog.Logger) *Handlers {
	return &Handlers{repo: repo, siteURL: siteURL, log: log}
}

// WithEmailAlerts tells staff by e-mail about each new enquiry (reference and
// company only; the details stay in the admin area).
func (h *Handlers) WithEmailAlerts(m *notifications.Mailer, to []string) *Handlers {
	h.mailer, h.notifyTo = m, to
	return h
}

func (h *Handlers) alerts() bool { return h.mailer != nil && h.mailer.Enabled() && len(h.notifyTo) > 0 }

// RegisterPublic: submit an enquiry. The caller wraps it in a per-IP limit.
func (h *Handlers) RegisterPublic(r gin.IRouter) {
	r.POST("/business-enquiries", h.create)
}

// RegisterAdmin: list and update.
func (h *Handlers) RegisterAdmin(r gin.IRouter) {
	r.GET("/business-enquiries", h.list)
	r.PUT("/business-enquiries/:id", h.update)
	r.GET("/business-enquiries/summary", h.summary)
}

func (h *Handlers) summary(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	days := 30
	switch c.Query("days") {
	case "7":
		days = 7
	case "90":
		days = 90
	}
	s, err := h.repo.Summarise(c.Request.Context(), businessID, days)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, s)
}

func (h *Handlers) create(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var in Input
	if err := httpx.Bind(c, &in); err != nil {
		httpx.Fail(c, err)
		return
	}
	if in.Website != "" { // honeypot: answer as if stored
		httpx.Created(c, gin.H{"reference": "BE-RECEIVED"})
		return
	}
	phone := NormalPhone(in.Phone)
	if phone == "" {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{
			"phone": "Enter a phone number with country code, 7 to 15 digits."}))
		return
	}
	ref, err := h.repo.Create(c.Request.Context(), businessID, in, phone)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	if h.alerts() {
		subject := "Business enquiry " + ref
		if company := strings.TrimSpace(in.CompanyName); company != "" {
			subject += ": " + company
		}
		h.mailer.SendAsync(notifications.Message{To: h.notifyTo, ReplyTo: strings.TrimSpace(in.Email),
			Subject: subject,
			Body:    "A new business enquiry is waiting for verification.\n\n" + h.siteURL + "/admin/business-enquiries\n"})
	}
	httpx.Created(c, gin.H{"reference": ref})
}

func (h *Handlers) list(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	status := c.Query("status")
	valid := status == ""
	for _, s := range Statuses {
		valid = valid || s == status
	}
	if !valid {
		status = ""
	}
	es, err := h.repo.List(c.Request.Context(), businessID, status)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, es)
}

func (h *Handlers) update(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var in Update
	if err := httpx.Bind(c, &in); err != nil {
		httpx.Fail(c, err)
		return
	}
	userID := ""
	if p := httpx.CurrentPrincipal(c); p != nil {
		userID = p.UserID
	}
	err := h.repo.Update(c.Request.Context(), businessID, c.Param("id"), userID, in)
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.ErrNotFound)
	case errors.Is(err, ErrTransition):
		httpx.Fail(c, httpx.ErrConflict.WithFields(map[string]string{
			"status": "That status change isn't allowed. A company must be verified before it is quoted."}))
	case err != nil:
		httpx.Fail(c, err)
	default:
		httpx.NoContent(c)
	}
}
