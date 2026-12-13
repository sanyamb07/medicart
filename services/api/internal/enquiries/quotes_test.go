package enquiries

import "testing"

func TestCheckQuote(t *testing.T) {
	otc, rx, ctl := quoteLine{Name: "A"}, quoteLine{Name: "B", Rx: true}, quoteLine{Name: "C", Rx: true, Controlled: true}
	for name, c := range map[string]struct {
		buyer, business, licence string
		lines                    []quoteLine
		ok                       bool
	}{
		"individual, no prescription item": {"INDIVIDUAL", "", "", []quoteLine{otc}, true},
		"individual, prescription item":    {"INDIVIDUAL", "", "KA-20B-1234", []quoteLine{otc, rx}, false},
		"other business, prescription":     {"BUSINESS", "X", "KA-20B-1234", []quoteLine{rx}, false},
		"pharmacy with licence":            {"PHARMACY", "X", "20B/21B-KA-1234", []quoteLine{otc, rx}, true},
		"pharmacy without licence":         {"PHARMACY", "X", "", []quoteLine{rx}, false},
		"licence without digits":           {"PHARMACY", "X", "applied for", []quoteLine{rx}, false},
		"pharmacy without business name":   {"PHARMACY", "", "KA-20B-1234", []quoteLine{rx}, false},
		"controlled medicine":              {"HOSPITAL", "X", "KA-20B-1234", []quoteLine{ctl}, false},
		"unknown buyer":                    {"ROBOT", "X", "KA-20B-1234", []quoteLine{otc}, false},
	} {
		err := checkQuote(&quoteReq{BuyerType: c.buyer, BusinessName: c.business, LicenceNumber: c.licence}, c.lines)
		if (err == nil) != c.ok {
			t.Errorf("%s: err = %v, want ok=%v", name, err, c.ok)
		}
	}
}
