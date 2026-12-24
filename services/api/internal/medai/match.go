package medai

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"unicode"

	"github.com/sanyam/medicart/services/api/internal/catalog"
)

// The matching engine. Every item the buyer writes or says ends in one of
// four states, and only the first may be ticked for them:
//
//	exact       brand + strength written, exactly one listed product has that
//	            brand as its first word and that strength (and the form, if
//	            one was written), and the name is a brand, not a salt name.
//	            "Zudena 100" -> ZUDENA 100MG. The buyer still reviews it.
//	choose      catalogue products that may be meant; the buyer picks one or
//	            keeps their own words. "Pan" -> PAN 80MG (no strength given),
//	            "Glycomet 500" -> 500MG and 500MG SR, "gly" -> Glycomet...
//	incomplete  too short to look up ("az"): nothing is searched or chosen.
//	none        not in the catalogue (or not in that strength or form): kept
//	            exactly as written for the supplier, never swapped.
//
// Products come only from catalogue queries; the AI reader returns names, and
// a product it names that the catalogue doesn't hold is never shown. A high
// similarity score is never enough to choose: Dolo 650 is not Dolo 500, a
// tablet is not a syrup.

// Match methods, strongest first, with the confidence reported for each.
const (
	MethodBrandStrength       = "brand_strength"       // brand and strength as written
	MethodBrand               = "brand"                // brand only: strength not given
	MethodCompositionStrength = "composition_strength" // salt name and strength
	MethodComposition         = "composition"          // salt name only
	MethodPrefix              = "prefix"               // a name still being typed ("gly")
	MethodSound               = "sounds_like"          // voice only: a listed name that sounds like the words heard
	MethodSpelling            = "spelling"             // spelled close ("zudna" -> Zudena)
)

var methodConfidence = map[string]float64{
	MethodBrandStrength: 0.9, MethodBrand: 0.7, MethodCompositionStrength: 0.7,
	MethodComposition: 0.6, MethodPrefix: 0.4, MethodSpelling: 0.3,
}

// Confirm states.
const (
	ConfirmExact      = "exact"
	ConfirmChoose     = "choose"
	ConfirmIncomplete = "incomplete"
	ConfirmNone       = "none"
)

// ProductMatch says how one catalogue product was found.
type ProductMatch struct {
	ProductID  string  `json:"productId"`
	Slug       string  `json:"slug"`
	Method     string  `json:"method"`
	Confidence float64 `json:"confidence"` // 1 only for the one exact match
}

type matchOut struct {
	match    string // brand | composition | possible | none (what the page has always read)
	method   string
	confirm  string
	products []*catalog.Product
	unclear  string
}

func (s *Service) minLetters() int {
	if s.cfg.MinLetters > 0 {
		return s.cfg.MinLetters
	}
	return 3
}

func (s *Service) typoSimilarity() float64 {
	if s.cfg.TypoSimilarity > 0 {
		return s.cfg.TypoSimilarity
	}
	return 0.4
}

func letters(s string) int {
	n := 0
	for _, r := range s {
		if unicode.IsLetter(r) {
			n++
		}
	}
	return n
}

// formFamily groups dosage forms that are the same thing for a buyer.
func formFamily(f string) string {
	f = norm(f)
	switch {
	case f == "":
		return ""
	case strings.Contains(f, "tab"):
		return "tablet"
	case strings.Contains(f, "cap"):
		return "capsule"
	case strings.Contains(f, "syrup"), strings.Contains(f, "suspension"), strings.Contains(f, "liquid"), strings.Contains(f, "solution"), strings.Contains(f, "elixir"):
		return "liquid"
	case strings.Contains(f, "inj"), strings.Contains(f, "vial"), strings.Contains(f, "ampoule"):
		return "injection"
	case strings.Contains(f, "drop"):
		return "drops"
	case strings.Contains(f, "cream"), strings.Contains(f, "oint"), strings.Contains(f, "gel"), strings.Contains(f, "lotion"):
		return "topical"
	case strings.Contains(f, "spray"), strings.Contains(f, "inhal"), strings.Contains(f, "rotacap"):
		return "inhaled"
	}
	return f
}

func productForm(p *catalog.Product) string {
	if p.DosageForm != nil {
		return formFamily(*p.DosageForm)
	}
	return ""
}

func firstWord(s string) string {
	if f := strings.Fields(norm(s)); len(f) > 0 {
		return f[0]
	}
	return ""
}

// saltName: the written name is (the start of) the active ingredient of a
// product, so it names a composition, not one brand ("paracetamol", "para").
func saltName(ps []*catalog.Product, name string) bool {
	w := firstWord(name)
	if len(w) < 4 {
		return false
	}
	for _, p := range ps {
		if p.GenericName == nil {
			continue
		}
		for _, g := range strings.Fields(norm(*p.GenericName)) {
			if strings.HasPrefix(g, w) {
				return true
			}
		}
	}
	return false
}

func merge(a, b []*catalog.Product) []*catalog.Product {
	seen := map[string]bool{}
	out := []*catalog.Product{}
	for _, list := range [][]*catalog.Product{a, b} {
		for _, p := range list {
			if !seen[p.ID] {
				seen[p.ID] = true
				out = append(out, p)
			}
		}
	}
	return out
}

// narrow keeps the products of the written strength and form. It reports
// whether the name exists only in other strengths or forms, so that the page
// can say so instead of offering a different product.
func narrow(ps []*catalog.Product, it ReadItem) (out []*catalog.Product, otherStrength, otherForm bool) {
	out = ps
	if strengthKey(it.Strength) != "" {
		out = filter(out, func(p *catalog.Product) bool { return sameStrength(p, it.Strength) })
		if len(out) == 0 && len(ps) > 0 {
			return out, true, false
		}
	}
	if f := formFamily(it.Form); f != "" {
		before := out
		out = filter(out, func(p *catalog.Product) bool { pf := productForm(p); return pf == "" || pf == f })
		if len(out) == 0 && len(before) > 0 {
			return out, false, true
		}
	}
	return out, false, false
}

// matchItem runs the engine for one item.
func (s *Service) matchItem(ctx context.Context, businessID string, it ReadItem) (matchOut, error) {
	brand, comp := strings.TrimSpace(it.Brand), strings.TrimSpace(it.Composition)
	name := brand
	if name == "" {
		name = comp
	}
	none := matchOut{match: "none", confirm: ConfirmNone, products: []*catalog.Product{}}
	if name == "" {
		return none, nil
	}
	if letters(name) < s.minLetters() && !strings.ContainsAny(name, "0123456789") {
		none.confirm = ConfirmIncomplete
		none.unclear = fmt.Sprintf("“%s” is too short to look up. Type more of the name, or keep it as written.", name)
		return none, nil
	}

	var (
		ps            []*catalog.Product
		kind          string
		otherStrength bool
		otherForm     bool
		salt          bool
	)
	if brand != "" {
		found, err := s.search(ctx, businessID, brand)
		if err != nil {
			return none, err
		}
		ps = filter(found, func(p *catalog.Product) bool { return nameHas(p, brand) })
		if len(ps) > 0 {
			kind = "brand"
			if salt = saltName(ps, brand); salt {
				// "Paracetamol": the products named after the salt and every
				// brand of it are possible; the buyer chooses.
				ps = merge(ps, filter(found, func(p *catalog.Product) bool { return compositionHas(p, brand) }))
				kind = "composition"
			}
		} else if it.either {
			comp = brand // the free reader can't tell a brand from a salt
		}
	}
	// A written brand that isn't stocked is never replaced by another brand
	// of the same salt; the salt is searched only when no brand was named
	// (or the free reader couldn't tell which it was).
	if kind == "" && comp != "" && (brand == "" || it.either) {
		found, err := s.search(ctx, businessID, comp)
		if err != nil {
			return none, err
		}
		// The free reader's guess needs the salt as a whole word
		// ("metformin"); a part of one ("glyco") is a name being typed.
		whole := brand == "" || !it.either
		if ps = filter(found, func(p *catalog.Product) bool {
			return compositionHas(p, comp) && len(firstWord(comp)) > 3 && (whole || genericHasWord(p, comp))
		}); len(ps) > 0 {
			kind = "composition"
		}
	}
	// The same substance under its other names ("acetaminophen").
	alias := ""
	if kind != "brand" && (brand == "" || it.either) {
		others := otherNames(name)
		if kind == "" {
			if e := withoutFrenchEnding(name); e != norm(name) {
				others = append(append(others, e), otherNames(e)...)
			}
		}
		for _, o := range others {
			found, err := s.search(ctx, businessID, o)
			if err != nil {
				return none, err
			}
			more := filter(found, func(p *catalog.Product) bool { return genericHasWord(p, o) })
			if len(more) == 0 {
				continue
			}
			if kind == "" {
				kind, alias = "composition", o
			}
			ps = merge(ps, more)
		}
	}
	if kind != "" {
		ps, otherStrength, otherForm = narrow(ps, it)
	}
	switch {
	case otherStrength:
		none.unclear = "In the catalogue, but not in this strength. Check the strength on your prescription, or ask the supplier."
		return none, nil
	case otherForm:
		none.unclear = fmt.Sprintf("In the catalogue, but not as %s. Check the form, or keep it as written for the supplier.", strings.TrimSpace(it.Form))
		return none, nil
	}

	if kind == "" {
		// Nothing by whole words: a name still being typed? Show products
		// that start with it as possible matches, never choose one.
		pre, err := s.prefix(ctx, businessID, firstWord(name))
		if err != nil {
			return none, err
		}
		pre, _, _ = narrow(pre, it)
		if len(pre) == 0 {
			return none, nil
		}
		_, pre = result("possible", pre)
		return matchOut{match: "possible", method: MethodPrefix, confirm: ConfirmChoose, products: pre,
			unclear: fmt.Sprintf("Possible matches for “%s”. Choose the one you mean, or keep what you typed.", name)}, nil
	}

	if kind == "composition" {
		if alias != "" {
			rankComposition(ps, alias)
		} else {
			rankComposition(ps, name)
		}
	}
	_, ps = result(kind, ps)
	hasStrength := strengthKey(it.Strength) != ""
	out := matchOut{match: kind, confirm: ConfirmChoose, products: ps}
	switch {
	case kind == "brand" && hasStrength:
		out.method = MethodBrandStrength
	case kind == "brand":
		out.method = MethodBrand
	case hasStrength:
		out.method = MethodCompositionStrength
	default:
		out.method = MethodComposition
	}
	if kind == "brand" && !salt && hasStrength && len(ps) == 1 && it.Confidence != "low" &&
		firstWord(ps[0].Name) == firstWord(brand) {
		out.confirm = ConfirmExact
	}
	if kind == "composition" && out.unclear == "" {
		if len(ps) == 1 {
			out.unclear = "One listed product contains this. Check it's the one you need before adding it."
		} else {
			out.unclear = "Several products contain this. Choose the brand and strength you need."
		}
		if alias != "" {
			out.unclear = fmt.Sprintf("Listed as %s, another name for the same medicine. %s", alias, out.unclear)
		}
	}
	if out.confirm == ConfirmChoose && !hasStrength && len(ps) >= 1 && kind == "brand" {
		if len(ps) == 1 {
			out.unclear = "Strength not given. Check this is the one you need before adding it."
		} else {
			out.unclear = "Which strength or type? Choose the one on your prescription or pack."
		}
	}
	return out, nil
}

func genericHasWord(p *catalog.Product, comp string) bool {
	if p.GenericName == nil {
		return false
	}
	g := " " + norm(*p.GenericName) + " "
	for _, w := range strings.Fields(norm(comp)) {
		if !strings.Contains(g, " "+w+" ") {
			return false
		}
	}
	return true
}

// ingredients counts the active ingredients of a product's composition.
func ingredients(p *catalog.Product) int {
	if p.GenericName == nil {
		return 9
	}
	return 1 + strings.Count(*p.GenericName, "+") + strings.Count(*p.GenericName, ",") + strings.Count(strings.ToLower(*p.GenericName), " and ")
}

// rankComposition: for a salt name, single-ingredient products first ("Dolo"
// for paracetamol before a paracetamol + diclofenac combination), products
// named after the salt before brands, then shorter names. Order only: the
// buyer still chooses.
func rankComposition(ps []*catalog.Product, name string) {
	w := firstWord(name)
	sort.SliceStable(ps, func(i, j int) bool {
		a, b := ingredients(ps[i]), ingredients(ps[j])
		if a != b {
			return a < b
		}
		an, bn := strings.HasPrefix(norm(ps[i].Name), w), strings.HasPrefix(norm(ps[j].Name), w)
		if an != bn {
			return an
		}
		return len(ps[i].Name) < len(ps[j].Name)
	})
}

func (s *Service) prefix(ctx context.Context, businessID, w string) ([]*catalog.Product, error) {
	if s.byPrefix == nil || len(w) < s.minLetters() {
		return []*catalog.Product{}, nil
	}
	return s.byPrefix(ctx, businessID, w)
}

func matchesFor(out matchOut) []ProductMatch {
	ms := make([]ProductMatch, 0, len(out.products))
	for _, p := range out.products {
		c := methodConfidence[out.method]
		if out.confirm == ConfirmExact {
			c = 1
		}
		ms = append(ms, ProductMatch{ProductID: p.ID, Slug: p.Slug, Method: out.method, Confidence: c})
	}
	return ms
}

// ExactFor reports whether p is the one product /ai/ask would mark exact for
// what the buyer wrote. The enquiry endpoint uses it to check, on the server,
// every item the page sends as matched exactly.
func ExactFor(asWritten string, p *catalog.Product) bool {
	r := readWithRules(asWritten)
	if r == nil || len(r.Items) != 1 {
		return false
	}
	it := r.Items[0]
	brand := strings.TrimSpace(it.Brand)
	if brand == "" || strengthKey(it.Strength) == "" {
		return false
	}
	if !nameHas(p, brand) || !sameStrength(p, it.Strength) || firstWord(p.Name) != firstWord(brand) {
		return false
	}
	if f := formFamily(it.Form); f != "" && productForm(p) != "" && productForm(p) != f {
		return false
	}
	return !saltName([]*catalog.Product{p}, brand)
}

// Suggestions while typing (GET /ai/match?q=). The same engine as /ai/ask,
// for one name: possible matches to choose from, never a choice.
type Candidate struct {
	Product    *catalog.Product `json:"product"`
	Method     string           `json:"method"`
	Confidence float64          `json:"confidence"`
}

type Candidates struct {
	Query string `json:"query"`
	// State: incomplete (too short: nothing searched), exact (one product is
	// exactly what was typed; still shown as a suggestion), choose (possible
	// matches), none (nothing in the catalogue).
	State      string               `json:"state"`
	Items      []Candidate          `json:"items"`
	DidYouMean []catalog.Suggestion `json:"didYouMean"`
	Note       string               `json:"note,omitempty"`
}

func (s *Service) Candidates(ctx context.Context, businessID, q string) (*Candidates, error) {
	out := &Candidates{Query: q, State: ConfirmNone, Items: []Candidate{}, DidYouMean: []catalog.Suggestion{}}
	r := readWithRules(q)
	if r == nil || len(r.Items) == 0 {
		if letters(q) < s.minLetters() {
			out.State = ConfirmIncomplete
		}
		return out, nil
	}
	it := r.Items[0]
	m, err := s.matchItem(ctx, businessID, it)
	if err != nil {
		return nil, err
	}
	out.State, out.Note = m.confirm, m.unclear
	for i, p := range m.products {
		ms := matchesFor(m)
		out.Items = append(out.Items, Candidate{Product: p, Method: ms[i].Method, Confidence: ms[i].Confidence})
	}
	// A name being typed ("glyco") may also start longer names than the
	// whole-word matches: add them after, as possible matches.
	if m.confirm == ConfirmChoose && m.method != MethodPrefix && len(out.Items) < maxMatches {
		if pre, err := s.prefix(ctx, businessID, firstWord(it.Brand)); err == nil {
			pre, _, _ = narrow(pre, it)
			seen := map[string]bool{}
			for _, c := range out.Items {
				seen[c.Product.ID] = true
			}
			for _, p := range pre {
				if !seen[p.ID] && len(out.Items) < maxMatches {
					out.Items = append(out.Items, Candidate{Product: p, Method: MethodPrefix, Confidence: methodConfidence[MethodPrefix]})
				}
			}
		}
	}
	if m.match == "none" && m.unclear == "" && s.suggest != nil && strings.TrimSpace(it.Brand) != "" {
		if sg, err := s.suggest(ctx, businessID, it.Brand); err == nil {
			out.DidYouMean = sg
		}
	}
	return out, nil
}
