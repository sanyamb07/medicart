package usdprice

import "testing"

func TestPillCents(t *testing.T) {
	for _, c := range []struct{ paise, want int64 }{
		{50, 10}, {100, 10}, {200, 10}, {201, 15}, {400, 15}, {500, 20}, {600, 20},
		{800, 25}, {1000, 25}, {1200, 30}, {1500, 35}, {1800, 40}, {2100, 45},
		{2400, 50}, {2500, 50}, {3000, 60}, {5000, 100}, {17200, 344},
	} {
		if got := PillCents(c.paise); got != c.want {
			t.Errorf("PillCents(%d) = %d, want %d", c.paise, got, c.want)
		}
	}
}

func TestOrderCents(t *testing.T) {
	// 10 × ₹2 (= $0.10 each) + 1 × ₹172 ($3.44) + ₹40 delivery ($0.80)
	got := OrderCents([]Line{{10, 200}, {1, 17200}}, 4000, 0)
	if got != 100+344+80 {
		t.Fatalf("OrderCents = %d", got)
	}
	if Format(got) != "$5.24" {
		t.Fatalf("Format = %s", Format(got))
	}
}
