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
