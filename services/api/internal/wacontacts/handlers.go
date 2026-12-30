package wacontacts

import (
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/bizenquiry"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

type Handlers struct{ repo *Repo }

func NewHandlers(repo *Repo) *Handlers { return &Handlers{repo: repo} }

// RegisterAdmin mounts the routes. The caller has checked that the user is an administrator.
func (h *Handlers) RegisterAdmin(r gin.IRouter) {
	r.GET("/whatsapp-contacts", h.list)
	r.POST("/whatsapp-contacts", h.save)
	r.PUT("/whatsapp-contacts/:id", h.save)
	r.GET("/whatsapp-contacts/team", h.team)
	r.GET("/whatsapp-contacts/report", h.report)
}

func answer[T any](c *gin.Context, v T, err error) {
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, v)
}

func (h *Handlers) list(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	status, category := c.Query("status"), c.Query("category")
	if status != "" && !slices.Contains(Statuses, status) {
		status = ""
	}
	if category != "business" && category != "individual" {
		category = ""
	}
	out, err := h.repo.List(c.Request.Context(), businessID, status, category)
	answer(c, out, err)
}

func (h *Handlers) team(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	out, err := h.repo.Team(c.Request.Context(), businessID)
	answer(c, out, err)
}

var enquiryRef = regexp.MustCompile(`^((QR|BE|SR)-[A-Z0-9]{8})?$`)

func (h *Handlers) save(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	var in Input
	if err := httpx.Bind(c, &in); err != nil {
		httpx.Fail(c, err)
		return
	}
	phone := bizenquiry.NormalPhone(in.Phone)
	if phone == "" {
		httpx.Fail(c, refuse("phone", "Enter the WhatsApp number with country code, 7 to 15 digits."))
		return
	}
	if !enquiryRef.MatchString(strings.ToUpper(strings.TrimSpace(in.EnquiryReference))) {
		httpx.Fail(c, refuse("enquiryReference", "A reference looks like QR-, BE- or SR- and 8 characters."))
		return
	}
	userID := ""
	if p := httpx.CurrentPrincipal(c); p != nil {
		userID = p.UserID
	}
	out, err := h.repo.Save(c.Request.Context(), businessID, c.Param("id"), userID, in, phone)
	if err == nil && c.Param("id") == "" {
		httpx.Created(c, out)
		return
	}
	answer(c, out, err)
}

func (h *Handlers) report(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	month, err := time.Parse("2006-01", c.Query("month"))
	if err != nil {
		now := time.Now().UTC()
		month = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	out, err := h.repo.Report(c.Request.Context(), businessID, month)
	answer(c, out, err)
}
