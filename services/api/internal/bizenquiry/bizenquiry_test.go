package bizenquiry

import "testing"

func TestCanMove(t *testing.T) {
	cases := []struct {
		from, to string
		ok       bool
	}{
		{"new", "verifying", true},
		{"new", "quoted", false}, // never quoted without a check
		{"verifying", "quoted", false},
		{"rejected", "quoted", false},
		{"verifying", "verified", true},
		{"verified", "quoted", true},
		{"quoted", "closed", true},
		{"quoted", "new", false},
		{"closed", "verifying", true},
		{"new", "new", true},
	}
	for _, c := range cases {
		if got := CanMove(c.from, c.to); got != c.ok {
			t.Errorf("CanMove(%s, %s) = %v, want %v", c.from, c.to, got, c.ok)
		}
	}
}

func TestNormalPhone(t *testing.T) {
	for in, want := range map[string]string{
		"+44 20 7946 0000":  "+442079460000",
		"(02) 9374 4000":    "0293744000",
		"+1-202-555-0143":   "+12025550143",
		"12345":             "",
		"+1234567890123456": "",
	} {
		if got := NormalPhone(in); got != want {
			t.Errorf("NormalPhone(%q) = %q, want %q", in, got, want)
		}
	}
}
