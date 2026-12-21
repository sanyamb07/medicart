package httpx

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func respCacheRouter(rc *ResponseCache, load func(context.Context) (any, *Meta, error)) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(NoStoreByDefault())
	r.GET("/x/:key", PublicCache(time.Minute, time.Minute, time.Minute), func(c *gin.Context) { rc.Serve(c, c.Param("key"), load) })
	return r
}

func get(r http.Handler, path, inm string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, path, nil)
	if inm != "" {
		req.Header.Set("If-None-Match", inm)
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestResponseCacheLoadsOncePerKeyAndExpires(t *testing.T) {
	var calls atomic.Int32
	r := respCacheRouter(NewResponseCache(50*time.Millisecond, 1<<20), func(context.Context) (any, *Meta, error) {
		time.Sleep(5 * time.Millisecond)
		return calls.Add(1), NewMeta(1, 10, 1), nil
	})
	var wg sync.WaitGroup
	for range 20 {
		wg.Add(1)
		go func() { defer wg.Done(); get(r, "/x/a", "") }()
	}
	wg.Wait()
	if n := calls.Load(); n != 1 {
		t.Fatalf("20 identical requests ran the query %d times, want 1", n)
	}
	get(r, "/x/b", "")
	if n := calls.Load(); n != 2 {
		t.Fatalf("a different key must load on its own (loads: %d)", n)
	}
	time.Sleep(60 * time.Millisecond)
	if w := get(r, "/x/a", ""); w.Body.String() != `{"data":3,"meta":{"page":1,"pageSize":10,"totalItems":1,"totalPages":1}}` {
		t.Fatalf("expired entry still served: %s", w.Body)
	}
}

func TestResponseCacheETagAndErrors(t *testing.T) {
	fail := false
	r := respCacheRouter(NewResponseCache(time.Nanosecond, 1<<20), func(context.Context) (any, *Meta, error) {
		if fail {
			return nil, nil, errors.New("database away")
		}
		return "same", nil, nil
	})
	w := get(r, "/x/a", "")
	tag := w.Header().Get("ETag")
	if tag == "" || w.Header().Get("Cache-Control") != "public, max-age=60, s-maxage=60, stale-while-revalidate=60" {
		t.Fatalf("headers: %v", w.Header())
	}
	if w := get(r, "/x/a", "W/"+tag); w.Code != http.StatusNotModified || w.Body.Len() != 0 {
		t.Fatalf("matching tag: %d %q", w.Code, w.Body)
	}
	fail = true
	if w := get(r, "/x/a", tag); w.Code != http.StatusInternalServerError || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("an error must be reported and never cached: %d %v", w.Code, w.Header())
	}
}

func TestResponseCacheStaysWithinItsLimit(t *testing.T) {
	rc := NewResponseCache(time.Minute, 4000)
	r := respCacheRouter(rc, func(context.Context) (any, *Meta, error) { return fmt.Sprintf("%0300d", 7), nil, nil })
	for i := range 100 {
		get(r, fmt.Sprintf("/x/%d", i), "")
	}
	sum := 0
	for k, e := range rc.entries {
		sum += len(k) + len(e.body)
	}
	if rc.bytes != sum || sum > 4000 || len(rc.entries) < 5 {
		t.Fatalf("%d entries, %d bytes tracked, %d real", len(rc.entries), rc.bytes, sum)
	}
}
