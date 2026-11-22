package httpx

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func cacheRouter(orderingEnabled bool) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(CORS([]string{"https://onetruedose.com"}), NoStoreByDefault(),
		CatalogueOnly(orderingEnabled, []string{"/api/v1/cart", "/api/v1/auth/otp"}))
	pub := r.Group("/api/v1", PublicCache(time.Minute, 5*time.Minute, 10*time.Minute))
	pub.GET("/products", func(c *gin.Context) { OK(c, []string{"a"}) })
	pub.GET("/products/:slug", func(c *gin.Context) { Fail(c, ErrNotFound) })
	pub.GET("/boom", func(c *gin.Context) { Fail(c, errors.New("db down")) })
	r.GET("/api/v1/me", func(c *gin.Context) { OK(c, "private") })
	r.GET("/api/v1/cart", func(c *gin.Context) { OK(c, "cart") })
	r.POST("/api/v1/auth/otp/start", func(c *gin.Context) { OK(c, "otp") })
	r.POST("/api/v1/staff/login", func(c *gin.Context) { OK(c, "staff") })
	return r
}

func do(r *gin.Engine, method, path string, hdr map[string]string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestPublicCacheOnlyOnSuccessfulPublicReads(t *testing.T) {
	r := cacheRouter(true)
	public := "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
	for _, tc := range []struct {
		name, method, path string
		hdr                map[string]string
		want               string
	}{
		{"public list", "GET", "/api/v1/products", nil, public},
		{"public 404 is not cached", "GET", "/api/v1/products/nope", nil, "no-store"},
		{"public 500 is not cached", "GET", "/api/v1/boom", nil, "no-store"},
		{"private route", "GET", "/api/v1/me", nil, "no-store"},
		{"other storefront via header only", "GET", "/api/v1/products", map[string]string{"X-Business-Slug": "greenleaf"}, "no-store"},
		{"other storefront in cache key", "GET", "/api/v1/products?b=greenleaf", map[string]string{"X-Business-Slug": "greenleaf"}, public},
		{"mismatched key and header", "GET", "/api/v1/products?b=greenleaf", map[string]string{"X-Business-Slug": "other"}, "no-store"},
	} {
		w := do(r, tc.method, tc.path, tc.hdr)
		if got := w.Header().Get("Cache-Control"); got != tc.want {
			t.Errorf("%s: Cache-Control = %q, want %q", tc.name, got, tc.want)
		}
	}
}

// A cached response must carry the CORS headers for the real site whatever
// Origin (or none) the request that filled the cache had.
func TestSingleOriginCORSAlwaysEmitted(t *testing.T) {
	r := cacheRouter(true)
	for _, origin := range []string{"", "https://onetruedose.com", "https://evil.example"} {
		w := do(r, "GET", "/api/v1/products", map[string]string{"Origin": origin})
		if got := w.Header().Get("Access-Control-Allow-Origin"); got != "https://onetruedose.com" {
			t.Errorf("origin %q: ACAO = %q", origin, got)
		}
	}
}

func TestCatalogueOnlyBlocksTransactionalRoutes(t *testing.T) {
	r := cacheRouter(false)
	for _, tc := range []struct{ method, path string }{
		{"GET", "/api/v1/cart"},
		{"POST", "/api/v1/auth/otp/start"},
	} {
		if w := do(r, tc.method, tc.path, nil); w.Code != http.StatusForbidden {
			t.Errorf("%s %s: status %d, want 403", tc.method, tc.path, w.Code)
		}
	}
	for _, tc := range []struct{ method, path string }{
		{"GET", "/api/v1/products"},
		{"POST", "/api/v1/staff/login"},
	} {
		if w := do(r, tc.method, tc.path, nil); w.Code != http.StatusOK {
			t.Errorf("%s %s: status %d, want 200", tc.method, tc.path, w.Code)
		}
	}
	// With ordering enabled nothing is blocked.
	if w := do(cacheRouter(true), "GET", "/api/v1/cart", nil); w.Code != http.StatusOK {
		t.Errorf("ordering on: cart status %d", w.Code)
	}
}
