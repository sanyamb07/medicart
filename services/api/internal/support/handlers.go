package support

import (
	"errors"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/notifications"
)

type Handlers struct {
	repo  *Repo
	facts Facts
	// enabled: SUPPORT_CHAT_ENABLED. Off: the public endpoints say so and the
	// site hides the chat.
	enabled bool
	log     *slog.Logger

	mailer   *notifications.Mailer
	notifyTo []string

	mu     sync.Mutex
	seeded map[string]time.Time
}

func NewHandlers(repo *Repo, facts Facts, enabled bool, log *slog.Logger) *Handlers {
	return &Handlers{repo: repo, facts: facts, enabled: enabled, log: log, seeded: map[string]time.Time{}}
}

// WithEmailAlerts e-mails staff when someone asks for a person or sends a
// report (only when outgoing mail is configured).
func (h *Handlers) WithEmailAlerts(m *notifications.Mailer, to []string) *Handlers {
	h.mailer, h.notifyTo = m, to
	return h
}

func (h *Handlers) alerts() bool { return h.mailer != nil && h.mailer.Enabled() && len(h.notifyTo) > 0 }

// articles loads the storefront's knowledge base, adding missing defaults
// at most once an hour.
func (h *Handlers) articles(c *gin.Context, businessID string, activeOnly bool) ([]Article, error) {
	h.mu.Lock()
	due := time.Since(h.seeded[businessID]) > time.Hour
	if due {
		h.seeded[businessID] = time.Now()
	}
	h.mu.Unlock()
	if due {
		if err := h.repo.EnsureDefaults(c.Request.Context(), businessID); err != nil {
			h.mu.Lock()
			delete(h.seeded, businessID)
			h.mu.Unlock()
			return nil, err
		}
	}
	return h.repo.Articles(c.Request.Context(), businessID, activeOnly)
}

// RegisterConfig: the assistant's settings (welcome, quick actions,
// channels), the same for every visitor and loaded on every page. It is not
// counted against the per-IP chat limit: an office of buyers sharing one
// address would otherwise lose the assistant button after ~120 page views
// an hour. Browsers cache it for five minutes (see config).
func (h *Handlers) RegisterConfig(r gin.IRouter) {
	r.GET("/support/config", h.config)
}

// RegisterPublic: the chat, requests and status check. The caller wraps
// them in a per-IP limit.
func (h *Handlers) RegisterPublic(r gin.IRouter, strict gin.HandlerFunc) {
	r.POST("/support/chat", h.chat)
	r.POST("/support/events", h.event)
	r.POST("/support/requests", strict, h.createRequest)
	r.POST("/support/enquiry-status", strict, h.status)
}

// RegisterAdmin: knowledge base, requests, corrections and insights.
func (h *Handlers) RegisterAdmin(r gin.IRouter) {
	r.GET("/support/articles", h.listArticles)
	r.POST("/support/articles", h.createArticle)
	r.PUT("/support/articles/:id", h.updateArticle)
	r.GET("/support/requests", h.listRequests)
	r.PUT("/support/requests/:id", h.updateRequest)
	r.GET("/support/corrections", h.listCorrections)
	r.POST("/support/corrections", h.saveCorrection)
	r.PUT("/support/corrections/:id", h.saveCorrection)
	r.GET("/support/insights", h.insights)
}

type configResp struct {
	Enabled      bool      `json:"enabled"`
	Welcome      string    `json:"welcome"`
	QuickActions []string  `json:"quickActions"`
	Channels     []Channel `json:"channels"`
	Categories   []string  `json:"categories"`
	ReportTypes  []string  `json:"reportTypes"`
	// StaffAlerts: whether staff get an e-mail when someone asks for a person.
	StaffAlerts bool `json:"staffAlerts"`
}

func (h *Handlers) config(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	resp := configResp{Enabled: h.enabled, Welcome: Welcome, Channels: h.facts.Channels(), QuickActions: []string{},
		Categories: Categories, ReportTypes: ReportTypes, StaffAlerts: h.alerts()}
	if h.enabled {
		as, err := h.articles(c, businessID, true)
		if err != nil {
			httpx.Fail(c, err)
			return
		}
		resp.QuickActions = quickActions(as, h.facts)
	}
	c.Header("Cache-Control", "public, max-age=300")
	httpx.OK(c, resp)
}

type chatReq struct {
	Message string `json:"message" binding:"max=500"`
	Last    string `json:"last" binding:"max=60"`
	Session string `json:"session" binding:"max=64"`
	// Quick: the message is a quick-action button.
	Quick bool `json:"quick"`
}

func (h *Handlers) chat(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	if !h.enabled {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	var req chatReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	as, err := h.articles(c, businessID, true)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	reply := Answer(as, h.facts, req.Message, req.Last)
	if strings.TrimSpace(req.Message) != "" {
		kind := reply.Kind
		if req.Quick && kind == "answered" {
			h.repo.LogEvent(c.Request.Context(), businessID, req.Session, "quick_action", reply.Article, "")
		}
		query := ""
		if kind == "unanswered" || kind == "answered" {
			query = req.Message
		}
		h.repo.LogEvent(c.Request.Context(), businessID, req.Session, kind, reply.Article, query)
	}
	httpx.OK(c, reply)
}

type eventReq struct {
	Kind    string `json:"kind" binding:"required,oneof=escalated"`
	Session string `json:"session" binding:"max=64"`
}

// event: things the page did without asking the server (opening a
// channel to talk to a person).
func (h *Handlers) event(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var req eventReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	h.repo.LogEvent(c.Request.Context(), businessID, req.Session, req.Kind, "", "")
	httpx.NoContent(c)
}

func (h *Handlers) createRequest(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var req RequestInput
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	if req.Website != "" {
		httpx.Created(c, gin.H{"reference": "SR-RECEIVED"})
		return
	}
	if strings.TrimSpace(req.Email) == "" && len(digits(req.Phone)) < 7 {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"email": "Enter an email address or a phone number so the team can reply."}))
		return
	}
	ref, err := h.repo.CreateRequest(c.Request.Context(), businessID, req)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	kind := "escalated"
	if req.Kind == "report" {
		kind = "report"
	}
	h.repo.LogEvent(c.Request.Context(), businessID, "", kind, "", "")
	if h.alerts() {
		subject := "Support request " + ref
		if req.Kind == "report" {
			subject = "Report " + ref + ": " + ReportLabel[req.ReportType]
		}
		h.mailer.SendAsync(notifications.Message{To: h.notifyTo, ReplyTo: strings.TrimSpace(req.Email), Subject: subject,
			Body: req.Message + "\n\n" + h.facts.SiteURL + "/admin/support\n"})
	}
	httpx.Created(c, gin.H{"reference": ref, "staffAlerted": h.alerts()})
}

type statusReq struct {
	Reference string `json:"reference" binding:"required,min=4,max=40"`
	Contact   string `json:"contact" binding:"required,min=5,max=254"`
}

func (h *Handlers) status(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var req statusReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	h.repo.LogEvent(c.Request.Context(), businessID, "", "status_check", "track", "")
	s, err := h.repo.EnquiryStatus(c.Request.Context(), businessID, req.Reference, req.Contact)
	if errors.Is(err, ErrNotFound) {
		httpx.Fail(c, httpx.ErrNotFound.WithFields(map[string]string{
			"reference": "We couldn't find an enquiry with that reference and contact detail. Check both and try again."}))
		return
	}
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, s)
}

// ---------------------------------------------------------------- admin

func userID(c *gin.Context) string {
	if p := httpx.CurrentPrincipal(c); p != nil {
		return p.UserID
	}
	return ""
}

func (h *Handlers) listArticles(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	as, err := h.articles(c, businessID, false)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, gin.H{"articles": as, "facts": h.facts.Channels()})
}

func (h *Handlers) createArticle(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var in ArticleInput
	if err := httpx.Bind(c, &in); err != nil {
		httpx.Fail(c, err)
		return
	}
	a, err := h.repo.CreateArticle(c.Request.Context(), businessID, userID(c), in)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.Created(c, a)
}

func (h *Handlers) updateArticle(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var in ArticleInput
	if err := httpx.Bind(c, &in); err != nil {
		httpx.Fail(c, err)
		return
	}
	a, err := h.repo.UpdateArticle(c.Request.Context(), businessID, c.Param("id"), userID(c), in)
	if errors.Is(err, ErrNotFound) {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, a)
}

func (h *Handlers) listRequests(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	kind, status := c.Query("kind"), c.Query("status")
	if kind != "" && kind != "help" && kind != "report" {
		kind = ""
	}
	if len(status) > 20 {
		status = ""
	}
	rs, err := h.repo.ListRequests(c.Request.Context(), businessID, kind, status)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, rs)
}

func (h *Handlers) updateRequest(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var in RequestUpdate
	if err := httpx.Bind(c, &in); err != nil {
		httpx.Fail(c, err)
		return
	}
	err := h.repo.UpdateRequest(c.Request.Context(), businessID, c.Param("id"), userID(c), in)
	if errors.Is(err, ErrNotFound) {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.NoContent(c)
}

func (h *Handlers) listCorrections(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	cs, err := h.repo.Corrections(c.Request.Context(), businessID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, cs)
}

func (h *Handlers) saveCorrection(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var in CorrectionInput
	if err := httpx.Bind(c, &in); err != nil {
		httpx.Fail(c, err)
		return
	}
	err := h.repo.SaveCorrection(c.Request.Context(), businessID, c.Param("id"), userID(c), in)
	if errors.Is(err, ErrNotFound) {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.NoContent(c)
}

func (h *Handlers) insights(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	to := time.Now().AddDate(0, 0, 1).Truncate(24 * time.Hour)
	from := to.AddDate(0, 0, -30)
	if v := c.Query("from"); v != "" {
		t, err := time.Parse("2006-01-02", v)
		if err != nil {
			httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"from": "Use a date like 2026-12-31."}))
			return
		}
		from = t
	}
	if v := c.Query("to"); v != "" {
		t, err := time.Parse("2006-01-02", v)
		if err != nil {
			httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"to": "Use a date like 2026-12-31."}))
			return
		}
		to = t.AddDate(0, 0, 1)
	}
	if !from.Before(to) || to.Sub(from) > 3*366*24*time.Hour {
		httpx.Fail(c, httpx.ErrValidation.WithFields(map[string]string{"from": "Choose a period of up to three years, ending after it starts."}))
		return
	}
	in, err := h.repo.Insights(c.Request.Context(), businessID, from, to)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, in)
}
