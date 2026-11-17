package markets

import "testing"

func TestRegionFromAcceptLanguage(t *testing.T) {
	for in, want := range map[string]string{
		"en-GB,en;q=0.9": "GB",
		"en-us":          "US",
		"ar-AE;q=1":      "AE",
		"zh-Hant-TW,zh":  "TW",
		"en":             "",
		"":               "",
		"*":              "",
		"en_IN":          "IN",
	} {
		if got := regionFromAcceptLanguage(in); got != want {
			t.Errorf("%q → %q, want %q", in, got, want)
		}
	}
}
