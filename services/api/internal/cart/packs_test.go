package cart

import "testing"

func TestFitQty(t *testing.T) {
	for _, c := range []struct{ qty, step, max, want int }{
		{1, 10, 5000, 10}, {10, 10, 5000, 10}, {11, 10, 5000, 20}, {100, 10, 5000, 100},
		{9999, 10, 5000, 5000}, {3, 1, 10, 3}, {50, 1, 10, 10}, {25, 10, 25, 20},
	} {
		if got := fitQty(c.qty, c.step, c.max); got != c.want {
			t.Errorf("fitQty(%d,%d,%d) = %d, want %d", c.qty, c.step, c.max, got, c.want)
		}
	}
	tab, syr := "TABLET", "SYRUP"
	if PackStep(&tab) != 10 || PackStep(&syr) != 1 || PackStep(nil) != 1 {
		t.Fatal("PackStep")
	}
}
