package httpx

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestOwnSiteWrites(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(OwnSiteWrites([]string{"https://shop.example/"}))
	r.Any("/x", func(c *gin.Context) { c.Status(http.StatusOK) })
	for _, tc := range []struct {
		method, origin string
		want           int
	}{
		{"POST", "https://shop.example", 200}, {"PUT", "", 200}, {"GET", "https://evil.example", 200},
		{"POST", "https://evil.example", 403}, {"PUT", "https://shop.example.evil.example", 403}, {"POST", "null", 403},
	} {
		req := httptest.NewRequest(tc.method, "/x", nil)
		if tc.origin != "" {
			req.Header.Set("Origin", tc.origin)
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != tc.want {
			t.Errorf("%s from %q: %d, want %d", tc.method, tc.origin, w.Code, tc.want)
		}
	}
}
