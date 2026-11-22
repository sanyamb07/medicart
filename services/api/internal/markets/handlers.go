package markets

import (
	"os"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/httpx"
)

type Handlers struct{ repo *Repo }

func NewHandlers(repo *Repo) *Handlers { return &Handlers{repo: repo} }

// Register mounts the public market list (country selector data). The list
// and the storefront payload are the same for every visitor and take the
// shared-cache middleware; /markets/suggest reads the visitor's country and
// language, so it must never be cached and does not.
func (h *Handlers) Register(r gin.IRouter, publicCache gin.HandlerFunc) {
	r.GET("/markets", publicCache, h.listLive)
	r.GET("/markets/suggest", h.suggest)
	r.GET("/storefront", publicCache, h.storefront)
}

// RegisterPlatformAdmin mounts market and eligibility management; the group
// must already require a platform admin.
func (h *Handlers) RegisterPlatformAdmin(r gin.IRouter) {
	r.GET("/markets", h.listAll)
	r.GET("/products/:id/markets", h.productListings)
	r.PUT("/products/:id/markets/:code", h.setListing)
}

func (h *Handlers) listLive(c *gin.Context) {
	ms, err := h.repo.ListLive(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, ms)
}

func (h *Handlers) listAll(c *gin.Context) {
	ms, err := h.repo.ListAll(c.Request.Context())
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, ms)
}

func (h *Handlers) productListings(c *gin.Context) {
	ls, err := h.repo.ProductListings(c.Request.Context(), c.Param("id"))
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, ls)
}

func (h *Handlers) setListing(c *gin.Context) {
	p := httpx.CurrentPrincipal(c)
	if p == nil {
		httpx.Fail(c, httpx.ErrUnauthorized)
		return
	}
	var in ListingInput
	if err := httpx.Bind(c, &in); err != nil {
		httpx.Fail(c, err)
		return
	}
	l, err := h.repo.SetListing(c.Request.Context(), p.UserID, c.Param("id"), c.Param("code"), in)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, l)
}

func (h *Handlers) storefront(c *gin.Context) {
	businessID, ok := httpx.MustBusinessID(c)
	if !ok {
		return
	}
	s, err := h.repo.StorefrontFor(c.Request.Context(), businessID)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, s)
}

// suggest reads the CDN's country header only when TRUST_CDN_COUNTRY_HEADER
// is true (i.e. the API is reachable only through Cloudflare, so a client
// cannot forge it), otherwise the region of the browser's first
// Accept-Language tag. Either way it is only a suggestion.
func (h *Handlers) suggest(c *gin.Context) {
	code, source := "", "none"
	if os.Getenv("TRUST_CDN_COUNTRY_HEADER") == "true" {
		if v := c.GetHeader("CF-IPCountry"); v != "" {
			code, source = v, "cdn"
		}
	}
	if code == "" {
		if region := regionFromAcceptLanguage(c.GetHeader("Accept-Language")); region != "" {
			code, source = region, "browser"
		}
	}
	s, err := h.repo.Suggest(c.Request.Context(), code, source)
	if err != nil {
		httpx.Fail(c, err)
		return
	}
	httpx.OK(c, s)
}

// regionFromAcceptLanguage returns "GB" for "en-GB,en;q=0.9", or "".
func regionFromAcceptLanguage(h string) string {
	first := strings.TrimSpace(strings.Split(h, ",")[0])
	first = strings.Split(first, ";")[0]
	parts := strings.FieldsFunc(first, func(r rune) bool { return r == '-' || r == '_' })
	for _, p := range parts[min(1, len(parts)):] {
		if len(p) == 2 {
			return strings.ToUpper(p)
		}
	}
	return ""
}
