// Package orderpolicy decides which products may be ordered online when a
// storefront opens ordering for part of its catalogue only
// (ORDERING_ALLOWED_SKUS). It is enforced in the cart, so nothing outside the
// list can reach checkout whatever the client sends; the catalogue exposes
// the same answer as `orderable` for the UI.
package orderpolicy

import "fmt"

// Policy is an allow-list of SKUs. A nil Policy places no restriction.
// Prescription products need their own list (WithRx): being on the general
// list never makes one orderable.
type Policy struct{ skus, rx map[string]bool }

func set(skus []string) map[string]bool {
	m := make(map[string]bool, len(skus))
	for _, s := range skus {
		m[s] = true
	}
	return m
}

// New returns nil (no restriction) for an empty list.
func New(skus []string) *Policy {
	if len(skus) == 0 {
		return nil
	}
	return &Policy{skus: set(skus)}
}

// WithRx adds the prescription products cleared for online sale. Call it only
// when prescription sales are switched on.
func (p *Policy) WithRx(skus []string) *Policy {
	if p != nil {
		p.rx = set(skus)
	}
	return p
}

// Allows reports whether a product may be ordered online.
func (p *Policy) Allows(sku string, requiresRx bool) bool {
	if p == nil {
		return true
	}
	if requiresRx {
		return p.rx[sku]
	}
	return p.skus[sku]
}

// SQL returns the same rule as Allows as a condition on products p, where
// rxColumn is the query's requires-prescription column and addArg binds a
// value and returns its placeholder. Only for a non-nil Policy.
func (p *Policy) SQL(rxColumn string, addArg func(any) string) string {
	return fmt.Sprintf("CASE WHEN %s THEN p.sku = ANY(%s) ELSE p.sku = ANY(%s) END",
		rxColumn, addArg(keys(p.rx)), addArg(keys(p.skus)))
}

func keys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for s := range m {
		out = append(out, s)
	}
	return out
}
