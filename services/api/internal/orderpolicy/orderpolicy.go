// Package orderpolicy decides which products may be ordered online when a
// storefront opens ordering for part of its catalogue only
// (ORDERING_ALLOWED_SKUS). It is enforced in the cart, so nothing outside the
// list can reach checkout whatever the client sends; the catalogue exposes
// the same answer as `orderable` for the UI.
package orderpolicy

// Policy is an allow-list of SKUs. A nil Policy places no restriction.
// Prescription products are never allowed by a Policy, even when listed.
type Policy struct{ skus map[string]bool }

// New returns nil (no restriction) for an empty list.
func New(skus []string) *Policy {
	if len(skus) == 0 {
		return nil
	}
	m := make(map[string]bool, len(skus))
	for _, s := range skus {
		m[s] = true
	}
	return &Policy{skus: m}
}

// Allows reports whether a product may be ordered online.
func (p *Policy) Allows(sku string, requiresRx bool) bool {
	if p == nil {
		return true
	}
	return !requiresRx && p.skus[sku]
}

// SKUs lists the allowed SKUs (nil when unrestricted).
func (p *Policy) SKUs() []string {
	if p == nil {
		return nil
	}
	out := make([]string, 0, len(p.skus))
	for s := range p.skus {
		out = append(out, s)
	}
	return out
}
