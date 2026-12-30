package integration_test

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/enquiries"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/storage"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// A buyer attaches a prescription before sending: it is type-checked,
// scanned and stored privately; sending links it to the enquiry; staff get a
// short-lived signed link; nobody else can reach it. Sending the same request
// twice (same idempotency key) gives one enquiry.
func TestEnquiryAttachmentsAndDuplicateSends(t *testing.T) {
	gin.SetMode(gin.TestMode)
	store, err := storage.NewLocal(t.TempDir(), "http://localhost:8080/files", testWebhookSecret)
	if err != nil {
		t.Fatal(err)
	}
	r := gin.New()
	h := enquiries.NewHandlers(enquiryRepo).WithWhatsApp("919800000001", "OneTrueDose").
		WithAttachments(store, testScanner, 1<<20, 10*time.Minute)
	api := r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo))
	h.RegisterPublic(api)
	h.Register(api.Group("/admin", func(c *gin.Context) { c.Set(httpx.CtxUserID, staffUserID); c.Next() }))

	upload := func(name, ctype string, data []byte) (int, map[string]any) {
		var buf bytes.Buffer
		mw := multipart.NewWriter(&buf)
		hdr := textproto.MIMEHeader{}
		hdr.Set("Content-Disposition", `form-data; name="file"; filename="`+name+`"`)
		hdr.Set("Content-Type", ctype)
		pw, _ := mw.CreatePart(hdr)
		_, _ = pw.Write(data)
		_ = mw.Close()
		req := httptest.NewRequest(http.MethodPost, "/api/v1/enquiries/attachments", &buf)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		var out map[string]any
		_ = json.Unmarshal(w.Body.Bytes(), &out)
		return w.Code, out
	}
	png := []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR prescription photo")

	// Refused: wrong real type, too big, malware.
	if code, _ := upload("rx.png", "image/png", []byte("MZ this is an exe pretending")); code != http.StatusUnprocessableEntity {
		t.Errorf("fake png: %d, want 422", code)
	}
	if code, _ := upload("rx.png", "image/png", append(png, make([]byte, 2<<20)...)); code != http.StatusUnprocessableEntity {
		t.Errorf("oversized: %d, want 422", code)
	}
	eicar := append(append([]byte{}, png...), []byte(`X5O!P%@AP[4\PZX54(P^)7CC)7}$`+`EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*`)...)
	if code, _ := upload("rx.png", "image/png", eicar); code != http.StatusUnprocessableEntity {
		t.Errorf("infected: %d, want 422", code)
	}

	code, b := upload("my rx.png", "image/png", png)
	if code != http.StatusCreated {
		t.Fatalf("upload: %d %v", code, b)
	}
	token := b["data"].(map[string]any)["token"].(string)
	// The buyer can remove an unsent upload; the token then no longer works.
	code, b = upload("other.png", "image/png", png)
	removed := b["data"].(map[string]any)["token"].(string)
	if code, _ := call(t, r, http.MethodDelete, "/api/v1/enquiries/attachments/"+removed, nil); code != http.StatusNoContent {
		t.Errorf("delete: %d", code)
	}

	sfx := randomSuffix()
	insertProduct(t, "ATT Tab "+sfx, "ATT-"+sfx, "att-tab-"+sfx, 1000, 1200, false)
	body := map[string]any{
		"name": "Att Buyer", "email": "att" + sfx + "@example.com", "mobile": "+44 7700 900123", "countryCode": "GB", "channel": "whatsapp",
		"items": []any{map[string]any{"slug": "att-tab-" + sfx, "qty": 10}}, "requests": []any{map[string]any{"text": "Crocin", "qty": 3}},
		"notes": "Please deliver before Friday", "originalInput": "att tab and crocin three strips", "source": "ai_voice",
		"attachments": []any{token}, "idempotencyKey": "key-" + sfx + "-0123456789",
	}
	// A removed upload can't be attached.
	bad := map[string]any{}
	for k, v := range body {
		bad[k] = v
	}
	bad["attachments"], bad["idempotencyKey"] = []any{removed}, "key-bad-"+sfx+"-0123456789"
	if code, b := call(t, r, http.MethodPost, "/api/v1/enquiries/quote", bad); code != http.StatusUnprocessableEntity {
		t.Fatalf("removed attachment accepted: %d %v", code, b)
	}

	code, b = call(t, r, http.MethodPost, "/api/v1/enquiries/quote", body)
	if code != http.StatusCreated {
		t.Fatalf("quote: %d %v", code, b)
	}
	d := b["data"].(map[string]any)
	ref, link := d["reference"].(string), d["whatsappLink"].(string)
	// WhatsApp gets the reference only; email and text carry the whole request.
	if !strings.Contains(link, ref) {
		t.Errorf("WhatsApp text lacks the reference: %s", link)
	}
	for _, private := range []string{"ATT", "Crocin", "Prescription", "Friday", "att" + sfx, "7700"} {
		if strings.Contains(link, private) {
			t.Errorf("WhatsApp text carries %q: %s", private, link)
		}
	}
	for _, k := range []string{"emailLink", "smsLink"} {
		l, _ := d[k].(string)
		if l == "" {
			continue // channel not configured in this test
		}
		for _, want := range []string{"ATT%20Tab", "Crocin", "Prescription%3A%201%20file", "before%20Friday"} {
			if !strings.Contains(l, want) {
				t.Errorf("%s lacks %q: %s", k, want, l)
			}
		}
	}
	// Same request again (double tap / retry): same reference, one enquiry.
	code, b = call(t, r, http.MethodPost, "/api/v1/enquiries/quote", body)
	if code != http.StatusCreated || b["data"].(map[string]any)["reference"] != ref {
		t.Fatalf("retry: %d %v, want reference %s", code, b, ref)
	}
	var n int
	var original string
	if err := pool.QueryRow(context.Background(), `SELECT count(*), max(original_input) FROM enquiries WHERE quote_reference = $1`, ref).Scan(&n, &original); err != nil || n != 1 {
		t.Fatalf("enquiries with %s = %d (%v), want 1", ref, n, err)
	}
	if original != "att tab and crocin three strips" {
		t.Errorf("original input = %q", original)
	}
	// The token was used: it can't be attached to another enquiry.
	other := map[string]any{}
	for k, v := range body {
		other[k] = v
	}
	other["idempotencyKey"] = "key-other-" + sfx + "-0123456789"
	if code, _ := call(t, r, http.MethodPost, "/api/v1/enquiries/quote", other); code != http.StatusUnprocessableEntity {
		t.Errorf("reused token: %d, want 422", code)
	}

	// Staff see the file through a signed, expiring link to a private key.
	var id string
	if err := pool.QueryRow(context.Background(), `SELECT id::text FROM enquiries WHERE quote_reference = $1`, ref).Scan(&id); err != nil {
		t.Fatal(err)
	}
	code, b = call(t, r, http.MethodGet, "/api/v1/admin/enquiries/"+id+"/attachments", nil)
	atts, _ := b["data"].([]any)
	if code != http.StatusOK || len(atts) != 1 {
		t.Fatalf("attachments: %d %v", code, b)
	}
	a := atts[0].(map[string]any)
	if a["name"] != "my rx.png" || a["contentType"] != "image/png" || !strings.Contains(a["url"].(string), "/files/private/enquiry-attachments/") ||
		!strings.Contains(a["url"].(string), "signature=") || !strings.Contains(a["url"].(string), "expires=") {
		t.Errorf("attachment: %v", a)
	}
	var key string
	_ = pool.QueryRow(context.Background(), `SELECT storage_key FROM enquiry_attachments WHERE enquiry_id = $1`, id).Scan(&key)
	if !storage.IsPrivateKey(key) {
		t.Errorf("stored under a public key: %s", key)
	}
	if _, err := store.PublicURL(key); err == nil {
		t.Error("a public URL exists for a prescription")
	}

	// Old unsent uploads are purged; sent ones stay.
	code, b = upload("stale.png", "image/png", png)
	if code != http.StatusCreated {
		t.Fatalf("stale upload: %d", code)
	}
	if _, err := pool.Exec(context.Background(), `UPDATE enquiry_attachments SET created_at = now() - interval '2 days' WHERE enquiry_id IS NULL`); err != nil {
		t.Fatal(err)
	}
	h.PurgeUnlinkedAttachments(context.Background())
	var unlinked, linked int
	_ = pool.QueryRow(context.Background(), `SELECT count(*) FILTER (WHERE enquiry_id IS NULL), count(*) FILTER (WHERE enquiry_id = $1) FROM enquiry_attachments`, id).Scan(&unlinked, &linked)
	if unlinked != 0 || linked != 1 {
		t.Errorf("after purge: unlinked=%d linked=%d, want 0 and 1", unlinked, linked)
	}
}
