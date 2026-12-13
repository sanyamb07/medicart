package cart

import "strings"

// PackStep is the pill multiple a product is sold in: tablets and capsules
// go in strips of 10 (and boxes of 100); everything else is sold singly.
// Mirrors apps/web/src/lib/bulk.ts.
func PackStep(dosageForm *string) int {
	if dosageForm != nil {
		switch strings.ToUpper(*dosageForm) {
		case "TABLET", "CAPSULE":
			return 10
		}
	}
	return 1
}

// fitQty rounds qty up to a whole number of packs, then down to the largest
// whole-pack amount within max (never below one pack).
func fitQty(qty, step, max int) int {
	if step > 1 {
		qty = (qty + step - 1) / step * step
		if capped := max / step * step; capped >= step && qty > capped {
			qty = capped
		}
	}
	if qty > max && step == 1 {
		qty = max
	}
	return qty
}
