package integration_test

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/audit"
	"github.com/sanyam/medicart/services/api/internal/httpx"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
	"github.com/sanyam/medicart/services/api/internal/wacontacts"
)

// waRouter mounts the staff routes behind the real role check, signed in as
// userID ("" for nobody).
func waRouter(userID string) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	g := r.Group("/admin", func(c *gin.Context) {
		httpx.SetBusinessID(c, tenancy.DefaultBusinessID)
		if userID != "" {
			httpx.SetPrincipal(c, &httpx.Principal{UserID: userID})
		}
	}, tenancy.RequireBusinessRole(bizRepo, httpx.RoleAdmin))
	wacontacts.NewHandlers(wacontacts.NewRepo(pool, audit.New(pool))).RegisterAdmin(g)
	return r
}

func waUser(t *testing.T, role string) string {
	t.Helper()
	ctx := context.Background()
	var id string
	if err := pool.QueryRow(ctx, `INSERT INTO users (email, full_name) VALUES ($1, 'Asha Staff') RETURNING id::text`,
		fmt.Sprintf("wa-%d@example.test", time.Now().UnixNano())).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if role != "" {
		if err := bizRepo.GrantStaff(ctx, tenancy.DefaultBusinessID, id, role, nil); err != nil {
			t.Fatal(err)
		}
	}
	return id
}

func TestWhatsAppContactsAreForAdministratorsOnly(t *testing.T) {
	for name, user := range map[string]string{"nobody": "", "customer": waUser(t, ""), "stock keeper": waUser(t, httpx.RoleInventoryManager),
		"support": waUser(t, httpx.RoleCustomerSupport), "order manager": waUser(t, httpx.RoleOrderManager)} {
		r := waRouter(user)
		for _, path := range []string{"", "/team", "/report"} {
			if code, b := call(t, r, http.MethodGet, "/admin/whatsapp-contacts"+path, nil); code != http.StatusUnauthorized && code != http.StatusForbidden {
				t.Errorf("%s reads %q: %d %v", name, path, code, b)
			}
		}
		for method, path := range map[string]string{http.MethodPost: "", http.MethodPut: "/00000000-0000-0000-0000-000000000000"} {
			if code, b := call(t, r, method, "/admin/whatsapp-contacts"+path, map[string]any{}); code != http.StatusUnauthorized && code != http.StatusForbidden {
				t.Errorf("%s writes with %s: %d %v", name, method, code, b)
			}
		}
	}
	if code, b := call(t, waRouter(waUser(t, httpx.RoleAdmin)), http.MethodGet, "/admin/whatsapp-contacts", nil); code != http.StatusOK {
		t.Errorf("administrator: %d %v", code, b)
	}
}

func TestWhatsAppContactWorkflow(t *testing.T) {
	ctx := context.Background()
	staff, outsider := waUser(t, httpx.RoleAdmin), waUser(t, "")
	r := waRouter(staff)
	// A month nothing else in the suite uses.
	got := time.Date(2024, 2, 10, 9, 0, 0, 0, time.UTC)
	in := func(change map[string]any) map[string]any {
		m := map[string]any{"category": "business", "companyName": "Example Wholesale Ltd", "contactName": "Test Buyer", "phone": "+44 20 7946 0000",
			"country": "gb", "source": "instagram", "status": "NEW", "receivedAt": got.Format(time.RFC3339), "assignedTo": staff}
		for k, v := range change {
			m[k] = v
		}
		return m
	}
	for name, bad := range map[string]map[string]any{
		"no company": {"companyName": " "}, "short number": {"phone": "123"}, "country name": {"country": "France"}, "unknown source": {"source": "tv"},
		"bad reference": {"enquiryReference": "1234"}, "future message": {"receivedAt": time.Now().Add(time.Hour).Format(time.RFC3339)},
		"reply before message":  {"repliedAt": got.Add(-time.Minute).Format(time.RFC3339)},
		"quotation first":       {"status": "QUOTATION_SENT"},
		"check without a note":  {"status": "VERIFIED"},
		"check on a person":     {"category": "individual", "status": "VERIFICATION_PENDING"},
		"assigned to a visitor": {"assignedTo": outsider},
	} {
		if code, b := call(t, r, http.MethodPost, "/admin/whatsapp-contacts", in(bad)); code != http.StatusUnprocessableEntity {
			t.Errorf("%s accepted: %d %v", name, code, b)
		}
	}
	code, b := call(t, r, http.MethodPost, "/admin/whatsapp-contacts", in(map[string]any{"enquiryReference": "be-abcd2345"}))
	c := data(b)
	if code != http.StatusCreated || c["phone"] != "+442079460000" || c["country"] != "GB" || c["enquiryReference"] != "BE-ABCD2345" || c["assignedName"] != "Asha Staff" {
		t.Fatalf("create: %d %v", code, b)
	}
	path := "/admin/whatsapp-contacts/" + c["id"].(string)
	put := func(change map[string]any) (int, map[string]any) {
		code, b := call(t, r, http.MethodPut, path, in(change))
		return code, data(b)
	}
	if code, _ := put(map[string]any{"status": "QUOTATION_PENDING"}); code != http.StatusUnprocessableEntity {
		t.Errorf("quotation before the check: %d", code)
	}
	reply := got.Add(30 * time.Minute).Format(time.RFC3339)
	if code, c := put(map[string]any{"status": "VERIFIED", "notes": "Licence seen on the regulator's register", "repliedAt": reply}); code != http.StatusOK || c["verifiedAt"] == nil {
		t.Fatalf("verified: %d %v", code, c)
	}
	if code, c := put(map[string]any{"status": "QUOTATION_SENT", "repliedAt": reply}); code != http.StatusOK || c["quotedAt"] == nil {
		t.Fatalf("quoted: %d %v", code, c)
	}
	// The person asks not to be messaged; it is kept until staff undo it.
	if code, c := put(map[string]any{"status": "COMPLETED", "repliedAt": reply, "optedOut": true}); code != http.StatusOK || c["optedOutAt"] == nil || c["completedAt"] == nil {
		t.Fatalf("completed: %d %v", code, c)
	}

	// After that, no step that means writing to them, and no second record that hides it.
	if code, _ := put(map[string]any{"status": "FOLLOW_UP", "optedOut": true}); code != http.StatusUnprocessableEntity {
		t.Errorf("follow-up after opting out: %d", code)
	}
	if code, b := call(t, r, http.MethodPost, "/admin/whatsapp-contacts", in(map[string]any{"phone": "0044 20 7946 0000"})); code != http.StatusUnprocessableEntity {
		t.Errorf("second record for a number that opted out: %d %v", code, b)
	}

	// The report has totals and nothing about the person.
	code, b = call(t, r, http.MethodGet, "/admin/whatsapp-contacts/report?month=2024-02", nil)
	rep := data(b)
	if code != http.StatusOK || rep["total"] != 1.0 || rep["business"] != 1.0 || rep["verified"] != 1.0 || rep["quoted"] != 1.0 || rep["optedOut"] != 1.0 || rep["medianReplyMinutes"] != 30.0 {
		t.Errorf("report: %d %v", code, rep)
	}
	if code, b := call(t, r, http.MethodGet, "/admin/whatsapp-contacts/report?month=2024-01", nil); code != http.StatusOK || data(b)["total"] != 0.0 || data(b)["medianReplyMinutes"] != nil {
		t.Errorf("empty month: %d %v", code, b)
	}

	// Sent back before the check: a new check is needed.
	if code, c := put(map[string]any{"status": "UNDER_REVIEW"}); code != http.StatusOK || c["verifiedAt"] != nil || c["quotedAt"] != nil || c["optedOutAt"] != nil {
		t.Errorf("sent back: %d %v", code, c)
	}
	if code, _ := put(map[string]any{"status": "QUOTATION_SENT"}); code != http.StatusUnprocessableEntity {
		t.Errorf("old check reused: %d", code)
	}

	// Each change is in the audit log, by whom, without personal details.
	var n, personal int
	if err := pool.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE metadata::text ~* 'Test Buyer|7946|Example Wholesale')
		FROM audit_logs WHERE entity_type = 'whatsapp_contact' AND entity_id = $1 AND actor_id::text = $2`, c["id"], staff).Scan(&n, &personal); err != nil {
		t.Fatal(err)
	}
	if n != 5 || personal != 0 {
		t.Errorf("audit entries: %d, with personal details: %d", n, personal)
	}
	if code, _ := call(t, r, http.MethodPut, "/admin/whatsapp-contacts/00000000-0000-0000-0000-000000000000", in(nil)); code != http.StatusNotFound {
		t.Errorf("unknown contact: %d", code)
	}
}

func TestWhatsAppReportCountsTaps(t *testing.T) {
	ctx := context.Background()
	month := time.Date(2024, 3, 5, 0, 0, 0, 0, time.UTC)
	for _, e := range [][2]string{{"contact_link_opened", `{"kind":"whatsapp","audience":"business"}`}, {"contact_link_opened", `{"kind":"whatsapp"}`},
		{"contact_link_opened", `{"kind":"email","audience":"business"}`}, {"whatsapp_enquiry", `{}`}} {
		if _, err := pool.Exec(ctx, `INSERT INTO analytics_events (event_name, properties, created_at) VALUES ($1, $2, $3)`, e[0], e[1], month); err != nil {
			t.Fatal(err)
		}
	}
	rep, err := wacontacts.NewRepo(pool, audit.New(pool)).Report(ctx, tenancy.DefaultBusinessID, time.Date(2024, 3, 1, 0, 0, 0, 0, time.UTC))
	want := map[string]int{"business": 1, "general": 1, "product": 1}
	if err != nil || len(rep.Clicks) != len(want) {
		t.Fatalf("clicks: %v %v", rep.Clicks, err)
	}
	for _, c := range rep.Clicks {
		if want[c.Key] != c.N {
			t.Errorf("clicks %s: %d, want %d", c.Key, c.N, want[c.Key])
		}
	}
}
