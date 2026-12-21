package enquiries

import "testing"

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
