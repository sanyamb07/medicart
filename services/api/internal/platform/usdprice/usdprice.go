// Package usdprice converts the rupee cost stored on every product into the
// US-dollar price shown to customers. It mirrors apps/web/src/lib/usdPrice.ts
// (keep the two in step; usdprice_test.go pins the same examples).
//
// Rule: up to ₹2 → $0.10, ₹2–4 → $0.15, ₹4–6 → $0.20, ₹6–10 → $0.25,
// ₹10–14 → $0.30, ₹14–17 → $0.35, ₹17–20 → $0.40, ₹20–23 → $0.45,
// ₹23–25 → $0.50, above ₹25 → rupees ÷ 50. A band's upper bound belongs to
// it. Delivery fees and tax (not per-unit prices) use the flat ÷50 rate.
// Amounts stored and charged by the server stay in rupees.
package usdprice

import "fmt"

var bands = [...]struct{ maxPaise, cents int64 }{
	{200, 10}, {400, 15}, {600, 20}, {1000, 25}, {1400, 30},
	{1700, 35}, {2000, 40}, {2300, 45}, {2500, 50},
}

// PillCents is the US-cent price of one unit costing paise.
func PillCents(paise int64) int64 {
	if paise <= 0 {
		return 0
	}
	for _, b := range bands {
		if paise <= b.maxPaise {
			return b.cents
		}
	}
	return (paise + 25) / 50 // round half up
}

// FlatCents converts a non-unit amount at ₹50 = $1.
func FlatCents(paise int64) int64 {
	if paise <= 0 {
		return 0
	}
	return (paise + 25) / 50
}

// Line is one priced order line.
type Line struct {
	Qty       int64
	UnitPaise int64
}

// OrderCents is items + delivery + tax, in US cents.
func OrderCents(lines []Line, deliveryPaise, taxPaise int64) int64 {
	var t int64
	for _, l := range lines {
		t += PillCents(l.UnitPaise) * l.Qty
	}
	return t + FlatCents(deliveryPaise) + FlatCents(taxPaise)
}

// Format renders cents as "$3.44".
func Format(cents int64) string { return fmt.Sprintf("$%d.%02d", cents/100, cents%100) }
