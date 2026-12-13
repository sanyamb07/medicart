package orderpolicy

import "testing"

func TestPolicy(t *testing.T) {
	if p := New(nil); p != nil || !p.Allows("ANY", true) {
		t.Fatal("an empty list must place no restriction")
	}
	p := New([]string{"DEV-1", "RX-1"})
	for _, c := range []struct {
		sku  string
		rx   bool
		want bool
	}{{"DEV-1", false, true}, {"OTHER", false, false}, {"RX-1", true, false}} {
		if got := p.Allows(c.sku, c.rx); got != c.want {
			t.Errorf("Allows(%s, rx=%v) = %v", c.sku, c.rx, got)
		}
	}
}
