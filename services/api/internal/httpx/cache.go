package httpx

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// Edge caching for the public catalogue.
//
// Every API response defaults to `Cache-Control: no-store` (NoStoreByDefault),
// so nothing personal — a cart, a session read, an admin list — can ever be
// kept by Cloudflare or a browser. Routes that are safe to share between all
// visitors opt in with PublicCache, and only their *successful* responses
// (OK / List) are marked public: an error written through Fail keeps no-store,
// so a transient 500 or a 404 is never pinned at the edge.
//
// Why this matters: the origin is a single VPS. Cloudflare can serve a cached
// catalogue page from an edge in Sydney or London in a few milliseconds,
// instead of a ~150–300 ms round trip to the origin on every request.

const publicCacheKey = "httpx.publicCache"

// storefrontHeader mirrors tenancy.StorefrontBusinessHeader (httpx cannot
// import tenancy without a cycle).
const storefrontHeader = "X-Business-Slug"

// NoStoreByDefault marks every response uncacheable unless a later handler
// explicitly sets something else (the /files route sets its own long-lived
// header for immutable product images).
func NoStoreByDefault() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		c.Next()
	}
}

// PublicCache opts a route group into shared caching: browsers may reuse a
// response for browserTTL, Cloudflare for edgeTTL, and either may serve a
// stale copy for staleTTL while it revalidates.
//
// A request that names a non-default storefront in X-Business-Slug is only
// cacheable if the same slug is also in the `b` query parameter. Cloudflare's
// cache key is the URL, not the headers, so without this one storefront's
// catalogue could be served to another. The web client adds `b` itself.
func PublicCache(browserTTL, edgeTTL, staleTTL time.Duration) gin.HandlerFunc {
	value := fmt.Sprintf("public, max-age=%d, s-maxage=%d, stale-while-revalidate=%d",
		int(browserTTL.Seconds()), int(edgeTTL.Seconds()), int(staleTTL.Seconds()))
	return func(c *gin.Context) {
		if c.Request.Method == http.MethodGet || c.Request.Method == http.MethodHead {
			if slug := c.GetHeader(storefrontHeader); slug == "" || c.Query("b") == slug {
				c.Set(publicCacheKey, value)
			}
		}
		c.Next()
	}
}

// applyPublicCache is called by the success writers (OK, List).
func applyPublicCache(c *gin.Context) {
	if v, ok := c.Get(publicCacheKey); ok {
		c.Header("Cache-Control", v.(string))
	}
}

// CatalogueOnly refuses every transactional route while online ordering is
// switched off (FEATURE_ORDERING_ENABLED=false): carts, checkout, orders,
// payments, prescription uploads, customer OTP sign-up/sign-in and affiliate
// applications. It matches on the registered route pattern, so a new route
// under one of these prefixes is blocked automatically. Staff/admin and
// platform routes are not affected.
func CatalogueOnly(orderingEnabled bool, blockedPrefixes []string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if orderingEnabled {
			c.Next()
			return
		}
		path := c.FullPath()
		for _, p := range blockedPrefixes {
			if path == p || strings.HasPrefix(path, p+"/") {
				Fail(c, ErrOrderingDisabled)
				return
			}
		}
		c.Next()
	}
}
