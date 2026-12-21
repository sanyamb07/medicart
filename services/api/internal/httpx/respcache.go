package httpx

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/sync/singleflight"
)

// ResponseCache keeps finished JSON bodies of public catalogue reads in
// process memory for a short time. Cloudflare's edge already absorbs repeat
// requests, but each edge location misses on its own, and a miss used to cost
// a scan of the whole catalogue; here the first miss pays and the rest share
// its answer. Identical requests that arrive together run the query once.
//
// Only for responses that are the same for every visitor: the key must hold
// everything the answer depends on, the storefront included. Errors are never
// kept. One process, one cache: with several API instances each has its own,
// which only means a little more work, never a wrong answer for longer.
type ResponseCache struct {
	ttl      time.Duration
	maxBytes int

	mu      sync.Mutex
	entries map[string]cachedBody
	bytes   int
	flight  singleflight.Group
}

type cachedBody struct {
	body    []byte
	etag    string
	expires time.Time
}

// loadTimeout bounds a shared load, which no longer ends with the request
// that started it.
const loadTimeout = 15 * time.Second

func NewResponseCache(ttl time.Duration, maxBytes int) *ResponseCache {
	return &ResponseCache{ttl: ttl, maxBytes: maxBytes, entries: map[string]cachedBody{}}
}

// Serve answers from the cache, or from load on a miss. A nil cache always
// loads, so handlers work the same without one (tests, tools).
func (rc *ResponseCache) Serve(c *gin.Context, key string, load func(context.Context) (any, *Meta, error)) {
	b, err := rc.body(c.Request.Context(), key, load)
	if err != nil {
		Fail(c, err)
		return
	}
	applyPublicCache(c)
	c.Header("ETag", b.etag)
	if etagMatches(c.GetHeader("If-None-Match"), b.etag) {
		c.Status(http.StatusNotModified)
		return
	}
	c.Data(http.StatusOK, "application/json; charset=utf-8", b.body)
}

func (rc *ResponseCache) body(ctx context.Context, key string, load func(context.Context) (any, *Meta, error)) (cachedBody, error) {
	if rc == nil {
		return render(ctx, load)
	}
	rc.mu.Lock()
	b, ok := rc.entries[key]
	rc.mu.Unlock()
	if ok && time.Now().Before(b.expires) {
		return b, nil
	}
	v, err, _ := rc.flight.Do(key, func() (any, error) {
		// Others may be waiting for this answer: a visitor who closes the tab
		// must not cancel it for them.
		shared, cancel := context.WithTimeout(context.WithoutCancel(ctx), loadTimeout)
		defer cancel()
		b, err := render(shared, load)
		if err == nil {
			b.expires = time.Now().Add(rc.ttl)
			rc.store(key, b)
		}
		return b, err
	})
	if err != nil {
		return cachedBody{}, err
	}
	return v.(cachedBody), nil
}

func (rc *ResponseCache) store(key string, b cachedBody) {
	size := len(key) + len(b.body)
	if size > rc.maxBytes/8 {
		return
	}
	rc.mu.Lock()
	defer rc.mu.Unlock()
	rc.drop(key)
	if rc.bytes+size > rc.maxBytes {
		now := time.Now()
		for k, e := range rc.entries {
			if now.After(e.expires) {
				rc.drop(k)
			}
		}
		// Still full of fresh entries: any of them can go, they are cheap to rebuild.
		for k := range rc.entries {
			if rc.bytes+size <= rc.maxBytes {
				break
			}
			rc.drop(k)
		}
	}
	rc.entries[key] = b
	rc.bytes += size
}

func (rc *ResponseCache) drop(key string) {
	if e, ok := rc.entries[key]; ok {
		rc.bytes -= len(key) + len(e.body)
		delete(rc.entries, key)
	}
}

func render(ctx context.Context, load func(context.Context) (any, *Meta, error)) (cachedBody, error) {
	data, meta, err := load(ctx)
	if err != nil {
		return cachedBody{}, err
	}
	body, err := json.Marshal(Envelope{Data: data, Meta: meta})
	if err != nil {
		return cachedBody{}, err
	}
	sum := sha256.Sum256(body)
	return cachedBody{body: body, etag: `"` + hex.EncodeToString(sum[:12]) + `"`}, nil
}

// etagMatches compares weakly: Cloudflare turns the tag into W/"…" when it
// compresses the response.
func etagMatches(header, etag string) bool {
	for _, t := range strings.Split(header, ",") {
		if t = strings.TrimSpace(t); t == "*" || strings.TrimPrefix(t, "W/") == etag {
			return true
		}
	}
	return false
}
