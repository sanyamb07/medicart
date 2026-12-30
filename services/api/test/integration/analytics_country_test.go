package integration_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/analytics"
)

// A counted visit keeps the visitor's country from the CDN and nothing else
// about where they are; the browser can't set it.
func TestAnalyticsVisitorCountry(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	analytics.NewHandlers(analytics.NewService(pool)).Register(r)

	for anon, tc := range map[string]struct{ header, want string }{
		"country-us": {"US", "US"}, "country-unknown": {"XX", ""}, "country-none": {"", ""},
	} {
		body := `{"anonId":"` + anon + `","events":[{"event":"product_viewed","properties":{"productId":"p1","visitorCountry":"FR"}}]}`
		req := httptest.NewRequest(http.MethodPost, "/analytics/events", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("CF-Connecting-IP", "192.0.2.77")
		if tc.header != "" {
			req.Header.Set("CF-IPCountry", tc.header)
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("%s: %d %s", anon, w.Code, w.Body)
		}
		var country, props string
		if err := pool.QueryRow(context.Background(), `SELECT coalesce(properties->>'visitorCountry', ''), properties::text
			FROM analytics_events WHERE anon_id = $1`, anon).Scan(&country, &props); err != nil {
			t.Fatal(err)
		}
		if country != tc.want || strings.Contains(props, "192.0.2.77") || !strings.Contains(props, "p1") {
			t.Errorf("%s: country %q (want %q), stored %s", anon, country, tc.want, props)
		}
	}
}
