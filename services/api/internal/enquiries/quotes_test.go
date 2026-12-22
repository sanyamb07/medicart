package enquiries

import (
	"strings"
	"testing"
)

func TestCheckQuote(t *testing.T) {
	otc, rx, ctl := quoteLine{Name: "A"}, quoteLine{Name: "B", Rx: true}, quoteLine{Name: "C", Rx: true, Controlled: true}
	for name, c := range map[string]struct {
		country string
		lines   []quoteLine
		ok      bool
	}{
		"prescription, abroad": {"GB", []quoteLine{otc, rx}, true},
		"controlled, India":    {"IN", []quoteLine{rx, ctl}, true},
		"controlled, abroad":   {"AE", []quoteLine{ctl}, false},
	} {
		err := checkQuote(&quoteReq{CountryCode: c.country}, c.lines)
		if (err == nil) != c.ok {
			t.Errorf("%s: err = %v, want ok=%v", name, err, c.ok)
		}
	}
}

func TestQuotePhone(t *testing.T) {
	for _, c := range []struct {
		country, raw, store, show string
		ok                        bool
	}{
		{"IN", "98765 43210", "9876543210", "+91 9876543210", true},
		{"IN", "+91 98765 43210", "9876543210", "+91 9876543210", true},
		{"IN", "12345", "12345", "+91 12345", false},
		{"GB", "+44 7700 900123", "447700900123", "+447700900123", true},
		{"AE", "00971 50 123 4567", "971501234567", "+971501234567", true},
		{"US", "12", "12", "+12", false},
	} {
		store, show, ok := quotePhone(c.country, c.raw)
		if ok != c.ok || (ok && (store != c.store || show != c.show)) {
			t.Errorf("%s %q: got %q %q %v", c.country, c.raw, store, show, ok)
		}
	}
}

func TestQuoteContactLinks(t *testing.T) {
	body := "Hi, quote Q-1:\n- Paracetamol 500 mg x 2 & more"
	m := mailtoLink("quotes@example.com", "Quote request Q-1", body)
	if !strings.HasPrefix(m, "mailto:quotes@example.com?subject=Quote%20request%20Q-1&body=") || strings.Contains(m, "+") ||
		!strings.Contains(m, "%0A") || !strings.Contains(m, "%26") {
		t.Fatalf("mailto: %s", m)
	}
	s := smsLink("919800000001", body)
	if !strings.HasPrefix(s, "sms:+919800000001?&body=Hi%2C%20quote") || strings.Contains(strings.TrimPrefix(s, "sms:+"), "+") {
		t.Fatalf("sms: %s", s)
	}
	if mailtoLink("", "a", "b") != "" || smsLink("", "b") != "" {
		t.Fatal("empty contact must give no link")
	}
}

func TestCleanRequests(t *testing.T) {
	got := cleanRequests([]RequestedItem{{Text: " Crocin ", Qty: 2}, {Text: "crocin", Qty: 1}, {Text: "  ", Qty: 1}, {Text: "Pan\n40", Qty: 0}})
	want := []string{"Crocin x 2", "Pan 40 x 1"}
	if len(got) != len(want) {
		t.Fatalf("got %q, want %q", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("got %q, want %q", got, want)
		}
	}
}
