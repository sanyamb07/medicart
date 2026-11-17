package privacy

import (
	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
)

type Handlers struct{ svc *Service }

func NewHandlers(svc *Service) *Handlers { return &Handlers{svc: svc} }

// Register mounts the signed-in customer's privacy controls.
func (h *Handlers) Register(r gin.IRouter) {
	g := r.Group("/me/privacy", httpx.RequireAuth())
	g.GET("/consents", h.consents)
	g.PUT("/consents/:purpose", h.setConsent)
	g.GET("/export", h.export)
	g.POST("/deletion-request", h.requestDeletion)
}

// RegisterPlatformAdmin mounts request handling for the platform admin.
func (h *Handlers) RegisterPlatformAdmin(r gin.IRouter) {
	r.GET("/privacy/requests", h.listRequests)
	r.POST("/privacy/requests/:id/complete", h.complete)
}

func (h *Handlers) consents(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	cs, err := h.svc.Consents(c.Request.Context(), p.UserID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, gin.H{"policyVersion": PolicyVersion, "consents": cs})
}

type consentReq struct {
	Granted *bool  `json:"granted" binding:"required"`
	Source  string `json:"source"`
}

func (h *Handlers) setConsent(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	var req consentReq
	if err := httpx.Bind(c, &req); err != nil {
		httpx.Fail(c, err)
		return
	}
	source := "account"
	if req.Source == "banner" || req.Source == "checkout" {
		source = req.Source
	}
	if err := h.svc.SetConsent(c.Request.Context(), p.UserID, c.Param("purpose"), *req.Granted, source); err != nil {
		httpx.Fail(c, err)
		return
	}
	h.consents(c)
}

func (h *Handlers) export(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	data, err := h.svc.Export(c.Request.Context(), p.UserID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	c.Header("Content-Disposition", `attachment; filename="onetruedose-my-data.json"`)
	c.Header("Cache-Control", "no-store")
	c.JSON(200, data)
}

func (h *Handlers) requestDeletion(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	r, err := h.svc.RequestDeletion(c.Request.Context(), p.UserID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.Created(c, r)
}

func (h *Handlers) listRequests(c *gin.Context) {
	rs, err := h.svc.ListRequests(c.Request.Context(), c.Query("status"))
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, rs)
}

func (h *Handlers) complete(c *gin.Context) {
	p, ok := httpx.MustPrincipal(c)
	if !ok {
		return
	}
	r, err := h.svc.CompleteDeletion(c.Request.Context(), p.UserID, c.Param("id"))
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, r)
}
