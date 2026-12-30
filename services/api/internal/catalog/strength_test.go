package catalog

import "testing"

func TestQueryStrength(t *testing.T) {
	for q, want := range map[string]string{
		"pan 40":             "40",
		"amoxicillin 500mg":  "500",
		"Atorvastatin 10 mg": "10",
		"azithromycin":       "",
		"500":                "",
		"vitamin d3 60000":   "60000",
		"pan40":              "40",
		"metformin 0.5":      "0.5",
	} {
		if got := queryStrength(q); got != want {
			t.Errorf("queryStrength(%q) = %q, want %q", q, got, want)
		}
	}
}

func TestSplitFormWords(t *testing.T) {
	for q, want := range map[string][2]string{
		"zzqxv tablets":   {"zzqxv", "TABLET"},
		"crocin syp":      {"crocin", "SYRUP"},
		"pan 40 tab":      {"pan 40", "TABLET"},
		"tablets":         {"tablets", ""},
		"azithromycin":    {"azithromycin", ""},
		"Betnovate Cream": {"Betnovate", "CREAM"},
	} {
		m, f := splitFormWords(q)
		if m != want[0] || f != want[1] {
			t.Errorf("splitFormWords(%q) = %q, %q; want %q, %q", q, m, f, want[0], want[1])
		}
	}
}
