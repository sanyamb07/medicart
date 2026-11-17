package integration_test

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha1"
	"encoding/base32"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	authpkg "github.com/sanyam/medicart/services/api/internal/auth"
	"github.com/sanyam/medicart/services/api/internal/httpx"
)

// totpNow computes the current code independently of the auth package, the
// way an authenticator app would from the base32 secret.
func totpAt(t *testing.T, secretB32 string, at time.Time) string {
	t.Helper()
	key, err := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(secretB32)
	if err != nil {
		t.Fatal(err)
	}
	var msg [8]byte
	binary.BigEndian.PutUint64(msg[:], uint64(at.Unix()/30))
	m := hmac.New(sha1.New, key)
	m.Write(msg[:])
	s := m.Sum(nil)
	o := s[len(s)-1] & 0x0f
	return fmt.Sprintf("%06d", (binary.BigEndian.Uint32(s[o:o+4])&0x7fffffff)%1_000_000)
}

type mfaHarness struct {
	r       *gin.Engine
	cookies []*http.Cookie
}

func (h *mfaHarness) do(t *testing.T, method, path string, body any) (int, map[string]any) {
	t.Helper()
	b, _ := json.Marshal(body)
	req := httptest.NewRequest(method, path, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	for _, c := range h.cookies {
		req.AddCookie(c)
	}
	w := httptest.NewRecorder()
	h.r.ServeHTTP(w, req)
	for _, c := range w.Result().Cookies() {
		if c.MaxAge >= 0 {
			h.cookies = append(h.cookies, c)
		}
	}
	var out map[string]any
	_ = json.Unmarshal(w.Body.Bytes(), &out)
	return w.Code, out
}

func newMFAHarness(t *testing.T, required bool) (*mfaHarness, string, string) {
	t.Helper()
	svc := authpkg.NewService(pool, time.Hour, true)
	if err := svc.ConfigureMFA(bytes.Repeat([]byte{7}, 32), required); err != nil {
		t.Fatal(err)
	}
	email := "mfa-" + randomSuffix() + "@example.test"
	password := "correct horse battery"
	hash, err := authpkg.HashPassword(password)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(context.Background(), `INSERT INTO users (email, password_hash, is_active) VALUES ($1, $2, TRUE)`, email, hash); err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := authpkg.NewHandlers(svc, "", false)
	h.Register(r)
	h.RegisterStaffMFA(r.Group("/staff", authpkg.SessionMiddleware(svc, authpkg.StaffCookieName), httpx.RequireAuth()))
	return &mfaHarness{r: r}, email, password
}

func TestStaffMFARequiredEnrollmentThenVerify(t *testing.T) {
	h, email, password := newMFAHarness(t, true)

	// 1. Password alone does not sign in: enrollment is required.
	code, body := h.do(t, "POST", "/staff/login", map[string]any{"email": email, "password": password})
	d := body["data"].(map[string]any)
	if code != 200 || d["mfaEnrollmentRequired"] != true || d["challengeToken"] == "" || len(h.cookies) != 0 {
		t.Fatalf("login: %d %v cookies=%d", code, body, len(h.cookies))
	}
	challenge := d["challengeToken"].(string)
	if c, _ := h.do(t, "GET", "/staff/mfa", nil); c != 401 {
		t.Fatalf("no session expected before second factor, got %d", c)
	}

	// 2. Enrollment: secret, then a wrong code, then the right one.
	_, body = h.do(t, "POST", "/staff/login/mfa/enroll/start", map[string]any{"challengeToken": challenge})
	secret := body["data"].(map[string]any)["secret"].(string)
	if uri := body["data"].(map[string]any)["otpauthUri"].(string); !strings.HasPrefix(uri, "otpauth://totp/OneTrueDose") {
		t.Fatalf("uri %q", uri)
	}
	if c, _ := h.do(t, "POST", "/staff/login/mfa/enroll/finish", map[string]any{"challengeToken": challenge, "code": "000000"}); c != 401 {
		t.Fatalf("wrong enrollment code accepted: %d", c)
	}
	c, body := h.do(t, "POST", "/staff/login/mfa/enroll/finish", map[string]any{"challengeToken": challenge, "code": totpAt(t, secret, time.Now())})
	if c != 200 {
		t.Fatalf("enroll finish: %d %v", c, body)
	}
	recovery := body["data"].(map[string]any)["recoveryCodes"].([]any)
	if len(recovery) != 8 || len(h.cookies) == 0 {
		t.Fatalf("recovery codes %v, cookies %d", recovery, len(h.cookies))
	}
	if c, body := h.do(t, "GET", "/staff/mfa", nil); c != 200 || body["data"].(map[string]any)["enabled"] != true {
		t.Fatalf("status: %d %v", c, body)
	}
	// The challenge is single-use.
	if c, _ := h.do(t, "POST", "/staff/login/mfa/enroll/finish", map[string]any{"challengeToken": challenge, "code": totpAt(t, secret, time.Now())}); c != 401 {
		t.Fatalf("reused enrollment challenge: %d", c)
	}
	// MFA cannot be turned off when it is mandatory.
	if c, _ := h.do(t, "POST", "/staff/mfa/disable", map[string]any{"code": totpAt(t, secret, time.Now().Add(30*time.Second))}); c != 403 {
		t.Fatalf("disable while required: %d", c)
	}

	// 3. Next sign-in asks for a code.
	h.cookies = nil
	_, body = h.do(t, "POST", "/staff/login", map[string]any{"email": email, "password": password})
	d = body["data"].(map[string]any)
	if d["mfaRequired"] != true || len(h.cookies) != 0 {
		t.Fatalf("second login: %v", body)
	}
	challenge = d["challengeToken"].(string)
	// The code used at enrollment cannot be replayed.
	if c, _ := h.do(t, "POST", "/staff/login/mfa", map[string]any{"challengeToken": challenge, "code": totpAt(t, secret, time.Now())}); c != 401 {
		t.Fatalf("replayed TOTP accepted: %d", c)
	}
	// A recovery code works exactly once.
	if c, body := h.do(t, "POST", "/staff/login/mfa", map[string]any{"challengeToken": challenge, "code": recovery[0]}); c != 200 {
		t.Fatalf("recovery code: %d %v", c, body)
	}
	h.cookies = nil
	_, body = h.do(t, "POST", "/staff/login", map[string]any{"email": email, "password": password})
	challenge = body["data"].(map[string]any)["challengeToken"].(string)
	if c, _ := h.do(t, "POST", "/staff/login/mfa", map[string]any{"challengeToken": challenge, "code": recovery[0]}); c != 401 {
		t.Fatalf("recovery code reused: %d", c)
	}
	// Five wrong attempts lock the challenge, even for a then-correct code.
	for i := 0; i < 4; i++ {
		h.do(t, "POST", "/staff/login/mfa", map[string]any{"challengeToken": challenge, "code": "111111"})
	}
	if c, _ := h.do(t, "POST", "/staff/login/mfa", map[string]any{"challengeToken": challenge, "code": recovery[1]}); c != 401 {
		t.Fatalf("locked challenge accepted a valid code: %d", c)
	}
	var fails int
	_ = pool.QueryRow(context.Background(), `SELECT count(*) FROM audit_logs a JOIN users u ON u.id::text = a.entity_id WHERE u.email = $1 AND a.action = 'auth.mfa_code_rejected'`, email).Scan(&fails)
	if fails < 5 {
		t.Errorf("rejected codes audited = %d, want >= 5", fails)
	}
	// The secret is not stored in plain text.
	var sealed []byte
	_ = pool.QueryRow(context.Background(), `SELECT m.secret_enc FROM staff_mfa m JOIN users u ON u.id = m.user_id WHERE u.email = $1`, email).Scan(&sealed)
	raw, _ := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(secret)
	if len(sealed) == 0 || bytes.Contains(sealed, raw) {
		t.Fatal("TOTP secret stored unencrypted")
	}
}

func TestStaffWithoutMFASignsInDirectlyWhenOptional(t *testing.T) {
	h, email, password := newMFAHarness(t, false)
	code, body := h.do(t, "POST", "/staff/login", map[string]any{"email": email, "password": password})
	if code != 200 || body["data"].(map[string]any)["email"] != email || len(h.cookies) == 0 {
		t.Fatalf("optional-MFA login changed: %d %v", code, body)
	}
	// Opt in while signed in, then it is enforced at the next sign-in.
	_, body = h.do(t, "POST", "/staff/mfa/setup", nil)
	secret := body["data"].(map[string]any)["secret"].(string)
	if c, body := h.do(t, "POST", "/staff/mfa/enable", map[string]any{"code": totpAt(t, secret, time.Now())}); c != 200 {
		t.Fatalf("enable: %d %v", c, body)
	}
	h.cookies = nil
	_, body = h.do(t, "POST", "/staff/login", map[string]any{"email": email, "password": password})
	if body["data"].(map[string]any)["mfaRequired"] != true || len(h.cookies) != 0 {
		t.Fatalf("opted-in user signed in without a code: %v", body)
	}
}
