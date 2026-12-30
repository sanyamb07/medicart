package integration_test

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/sanyam/medicart/services/api/internal/enquiries"
	"github.com/sanyam/medicart/services/api/internal/medai"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// letterSuffix turns randomSuffix's digits into letters, so a test brand is
// one word of letters ("Qzbcd") like a real brand.
func letterSuffix() string {
	var b strings.Builder
	for _, r := range randomSuffix() {
		if r >= '0' && r <= '9' {
			b.WriteRune('a' + (r - '0'))
		}
	}
	return b.String()
}

func setStrengthForm(t *testing.T, id, strength, form, generic string) {
	t.Helper()
	if _, err := pool.Exec(context.Background(),
		`UPDATE products SET strength = $2, dosage_form = $3, generic_name = NULLIF($4, '') WHERE id = $1`, id, strength, form, generic); err != nil {
		t.Fatal(err)
	}
}

// The matching engine on the real database: a possible match is never a
// selection, strengths and forms are never swapped, a short prefix selects
// nothing.
func TestMedicineMatchingNeverAssumes(t *testing.T) {
	ctx := context.Background()
	brand := "Qz" + letterSuffix()
	low := strings.ToLower(brand)
	p650 := insertProduct(t, strings.ToUpper(brand)+" 650MG", "MT650-"+low, "mt-650-"+low, 1000, 1200, false)
	setStrengthForm(t, p650, "650MG", "TABLET", "Qzalamol")
	p500 := insertProduct(t, strings.ToUpper(brand)+" 500MG", "MT500-"+low, "mt-500-"+low, 1000, 1200, false)
	setStrengthForm(t, p500, "500MG", "TABLET", "Qzalamol")

	svc := medai.NewService(medai.Config{MinLetters: 3, TypoSimilarity: 0.4}, catalogRepo, nil)
	biz := tenancy.DefaultBusinessID
	ask := func(text string) medai.AnswerItem {
		t.Helper()
		a, err := svc.Ask(ctx, biz, text, nil)
		if err != nil {
			t.Fatalf("%q: %v", text, err)
		}
		if len(a.Items) != 1 {
			t.Fatalf("%q: %d items", text, len(a.Items))
		}
		return a.Items[0]
	}
	names := func(it medai.AnswerItem) []string {
		out := []string{}
		for _, p := range it.Products {
			out = append(out, p.Name)
		}
		return out
	}

	cases := []struct {
		in, confirm string
		products    int
	}{
		{low, medai.ConfirmChoose, 2},                                          // brand only: which strength? never assumed
		{low + " 650", medai.ConfirmExact, 1},                                  // brand + strength, one product: exact
		{low + " 650 mg", medai.ConfirmExact, 1},                               //
		{low + " 40", medai.ConfirmNone, 0},                                    // not in this strength: no other strength offered
		{low + " 650 syrup", medai.ConfirmNone, 0},                             // not in this form: the tablet is not offered
		{low[:4], medai.ConfirmChoose, 2},                                      // a name still being typed: possible matches only
		{"qz", medai.ConfirmIncomplete, 0},                                     // too short: nothing searched
		{"Mujhe " + brand + " 650 ke do strip chahiye", medai.ConfirmExact, 1}, // Hinglish, same rules
	}
	for _, c := range cases {
		it := ask(c.in)
		if it.Confirm != c.confirm || len(it.Products) != c.products {
			t.Errorf("%q: confirm=%s products=%v (%s), want %s with %d", c.in, it.Confirm, names(it), it.Unclear, c.confirm, c.products)
		}
		if it.Confirm != medai.ConfirmExact {
			for _, m := range it.Matches {
				if m.Confidence >= 1 {
					t.Errorf("%q: confidence 1 without an exact match", c.in)
				}
			}
		}
		if len(it.Matches) != len(it.Products) {
			t.Errorf("%q: %d matches for %d products", c.in, len(it.Matches), len(it.Products))
		}
		for i, m := range it.Matches {
			if m.ProductID != it.Products[i].ID || m.Method == "" {
				t.Errorf("%q: match %d has no catalogue id or method: %+v", c.in, i, m)
			}
		}
	}
	if it := ask(low + " 650"); it.Products[0].ID != p650 {
		t.Errorf("exact match is the wrong product: %v", names(it))
	}

	// Typing suggestions: the same rules, nothing chosen.
	cs, err := svc.Candidates(ctx, biz, low[:4])
	if err != nil || cs.State != medai.ConfirmChoose || len(cs.Items) != 2 {
		t.Errorf("candidates %q: %+v %v", low[:4], cs, err)
	}
	if cs, _ := svc.Candidates(ctx, biz, "qz"); cs.State != medai.ConfirmIncomplete || len(cs.Items) != 0 {
		t.Errorf("candidates qz: %+v", cs)
	}
}

// The server checks what the page claims: an item sent as an exact match must
// be exactly what the buyer wrote; every item's story is stored.
func TestQuoteItemsKeepTheBuyersIntent(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := enquiries.NewHandlers(enquiryRepo).WithWhatsApp("919800000001", "OneTrueDose")
	api := r.Group("/api/v1", tenancy.ResolveStorefrontBusiness(bizRepo))
	h.RegisterPublic(api)

	brand := "Qx" + letterSuffix()
	low := strings.ToLower(brand)
	id := insertProduct(t, strings.ToUpper(brand)+" 650MG", "QI650-"+low, "qi-650-"+low, 1000, 1200, false)
	setStrengthForm(t, id, "650MG", "TABLET", "")
	slug := "qi-650-" + low

	send := func(items []any, requests []any) (int, map[string]any) {
		return call(t, r, http.MethodPost, "/api/v1/enquiries/quote", map[string]any{
			"name": "Intent Buyer", "email": "intent-" + low + "@example.com", "mobile": "+61 412 345 678", "countryCode": "AU",
			"items": items, "requests": requests,
		})
	}
	item := func(asWritten, method string) []any {
		return []any{map[string]any{"slug": slug, "qty": 20, "asWritten": asWritten, "method": method}}
	}

	// A guess can't be sent as an exact match.
	for _, w := range []string{low, low + " 500", low[:3], "something else 650"} {
		if code, b := send(item(w, "exact"), nil); code != http.StatusUnprocessableEntity {
			t.Errorf("exact claim for %q: %d %v, want 422", w, code, b)
		}
	}
	if code, _ := send(item(low+" 650", "guess"), nil); code != http.StatusUnprocessableEntity {
		t.Errorf("unknown method accepted")
	}

	// Exact, as the page sends it: accepted and recorded.
	code, b := send(item(low+" 650", "exact"), []any{map[string]any{"text": "Dolo 650", "qty": 2, "asWritten": "dolo 650 ke do strip", "history": []string{"dolo 500"}}})
	if code != http.StatusCreated {
		t.Fatalf("exact: %d %v", code, b)
	}
	ref := b["data"].(map[string]any)["reference"].(string)
	var raw []byte
	if err := pool.QueryRow(context.Background(), `SELECT item_details FROM enquiries WHERE quote_reference = $1`, ref).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var details []map[string]any
	_ = json.Unmarshal(raw, &details)
	if len(details) != 2 || details[0]["method"] != "exact" || details[0]["asWritten"] != low+" 650" ||
		details[1]["kind"] != "as_written" || details[1]["text"] != "Dolo 650" || details[1]["asWritten"] != "dolo 650 ke do strip" {
		t.Errorf("item details: %s", raw)
	}
	if h, _ := details[1]["history"].([]any); len(h) != 1 || h[0] != "dolo 500" {
		t.Errorf("correction history lost: %s", raw)
	}

	// Chosen by the buyer from a misspelling: allowed, and the supplier sees
	// what they wrote.
	code, b = send(item("qxspelt wrong", "selected"), nil)
	if code != http.StatusCreated {
		t.Fatalf("selected: %d %v", code, b)
	}
	if link := b["data"].(map[string]any)["smsLink"].(string); !strings.Contains(link, "qxspelt") {
		t.Errorf("supplier message lacks the buyer's words: %s", link)
	}
	if link := b["data"].(map[string]any)["whatsappLink"].(string); strings.Contains(link, "qxspelt") {
		t.Errorf("WhatsApp message carries the buyer's words: %s", link)
	}

	// From a product page (no method): recorded as such.
	code, b = send([]any{map[string]any{"slug": slug, "qty": 10}}, nil)
	if code != http.StatusCreated {
		t.Fatalf("product page: %d %v", code, b)
	}
	ref = b["data"].(map[string]any)["reference"].(string)
	if err := pool.QueryRow(context.Background(), `SELECT item_details FROM enquiries WHERE quote_reference = $1`, ref).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	details = nil
	_ = json.Unmarshal(raw, &details)
	if len(details) != 1 || details[0]["method"] != "product_page" {
		t.Errorf("product page item: %s", raw)
	}
}
