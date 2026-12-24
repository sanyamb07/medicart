package medai

import (
	"context"
	"strings"
	"testing"

	"github.com/sanyam/medicart/services/api/internal/catalog"
)

func str(s string) *string { return &s }

func prod(name, generic, strength string, rx bool) *catalog.Product {
	return &catalog.Product{Slug: strings.ToLower(strings.ReplaceAll(name, " ", "-")), Name: name, GenericName: str(generic), Strength: str(strength), RequiresPrescription: rx}
}

// fakeCatalog returns every product whose name or composition contains a word of the query.
func fakeCatalog(ps ...*catalog.Product) func(context.Context, string, string) ([]*catalog.Product, error) {
	return func(_ context.Context, _ string, q string) ([]*catalog.Product, error) {
		var out []*catalog.Product
		for _, p := range ps {
			hay := norm(p.Name + " " + *p.GenericName)
			for _, w := range strings.Fields(norm(q)) {
				if strings.Contains(hay, w) {
					out = append(out, p)
					break
				}
			}
		}
		return out, nil
	}
}

var shelf = []*catalog.Product{
	prod("Dolo 650mg", "Paracetamol", "650MG", false),
	prod("Calpol 650mg", "Paracetamol", "650MG", false),
	prod("Crocin 500mg", "Paracetamol", "500MG", false),
	prod("Glycoheal 500mg", "Metformin Hcl", "500MG", true),
	prod("Metform SR 1000mg", "Metformin Hcl", "1000MG", true),
}

func service(r *Reading) *Service {
	return &Service{
		cfg:  Config{Claude: true},
		read: func(context.Context, string, *Upload) (*Reading, error) { return r, nil },
		find: fakeCatalog(shelf...),
	}
}

func names(ps []*catalog.Product) []string {
	out := []string{}
	for _, p := range ps {
		out = append(out, p.Name)
	}
	return out
}

func hasNote(a *Answer, kind string) bool {
	for _, n := range a.Notes {
		if n.Kind == kind {
			return true
		}
	}
	return false
}

// A brand on a prescription matches only that brand, never another brand
// with the same composition.
func TestNamedBrandIsNeverSubstituted(t *testing.T) {
	a, err := service(&Reading{Kind: "prescription", Items: []ReadItem{
		{AsWritten: "Tab Dolo 650", Brand: "Dolo", Composition: "Paracetamol", Strength: "650 mg", Confidence: "high"},
		{AsWritten: "Tab Glycomet 500", Brand: "Glycomet", Composition: "Metformin", Strength: "500 mg", Confidence: "high"},
	}}).Ask(context.Background(), "b", "", nil)
	if err != nil {
		t.Fatal(err)
	}
	if got := names(a.Items[0].Products); len(got) != 1 || got[0] != "Dolo 650mg" || a.Items[0].Match != "brand" {
		t.Errorf("Dolo: got %v (%s), want only Dolo 650mg", got, a.Items[0].Match)
	}
	if a.Items[1].Match != "none" || len(a.Items[1].Products) != 0 {
		t.Errorf("Glycomet is not stocked: got %v (%s), want no products, not Glycoheal", names(a.Items[1].Products), a.Items[1].Match)
	}
	if !hasNote(a, "not_found") {
		t.Error("missing not_found note")
	}
}

// A written composition lists products with that composition and strength only.
func TestCompositionNeedsSameStrength(t *testing.T) {
	a, _ := service(&Reading{Kind: "request", Items: []ReadItem{
		{AsWritten: "paracetamol 650", Composition: "Paracetamol", Strength: "650mg", Confidence: "high"},
		{AsWritten: "metformin", Composition: "Metformin", Confidence: "high"},
	}}).Ask(context.Background(), "b", "paracetamol 650", nil)
	got := names(a.Items[0].Products)
	if len(got) != 2 || strings.Contains(strings.Join(got, ","), "Crocin 500") {
		t.Errorf("paracetamol 650: got %v, want Dolo and Calpol 650 only", got)
	}
	if a.Items[0].Match != "composition" {
		t.Errorf("match = %s, want composition", a.Items[0].Match)
	}
	if len(a.Items[1].Products) != 2 {
		t.Errorf("metformin without strength: got %v", names(a.Items[1].Products))
	}
	if !hasNote(a, "rx") {
		t.Error("prescription products need the rx note")
	}
}

func TestClinicalQuestionIsReferred(t *testing.T) {
	a, _ := service(&Reading{Kind: "question", Questions: []string{"clinical", "price"}}).Ask(context.Background(), "b", "can I take dolo with alcohol and what does it cost", nil)
	if !hasNote(a, "clinical") || !hasNote(a, "supplier_quotes") {
		t.Errorf("notes = %+v, want clinical and supplier_quotes", a.Notes)
	}
	for _, n := range a.Notes {
		if strings.Contains(strings.ToLower(n.Text), "mg") {
			t.Errorf("a note gives a dose: %q", n.Text)
		}
	}
}

func TestLowConfidenceAsksToCheck(t *testing.T) {
	a, _ := service(&Reading{Kind: "prescription", Items: []ReadItem{
		{AsWritten: "Calpol?", Brand: "Calpol", Strength: "650", Confidence: "low", Unclear: "could be Calpol or Colpal"},
	}}).Ask(context.Background(), "b", "", nil)
	if a.Items[0].Confident || !hasNote(a, "check") {
		t.Errorf("want an unconfident item and a check note, got %+v", a)
	}
}

func TestGuessPacks(t *testing.T) {
	type want struct {
		n    int
		unit string
	}
	for in, w := range map[string]want{
		"2 strips": {2, "strip"}, "x 10": {10, "strip"}, "for 5 days": {1, "strip"}, "": {1, "strip"},
		"two strips": {2, "strip"}, "do patte": {2, "strip"}, "1 box": {1, "box"}, "3 dabbe": {3, "box"},
		"30 tablets": {30, "unit"}, "60 pills": {60, "unit"}, "x 500": {1, "strip"}, "qty 3": {3, "strip"},
	} {
		if n, u := guessPacks(in); n != w.n || u != w.unit {
			t.Errorf("guessPacks(%q) = %d %s, want %d %s", in, n, u, w.n, w.unit)
		}
	}
}

// Speech recognition gives no commas and spells numbers out.
func TestFreeReaderSpokenList(t *testing.T) {
	for in, want := range map[string][]string{
		"I need dolo 650 two strips pan 40 five strips and azithral 500": {"dolo|650|2 strips", "pan|40|5 strips", "azithral|500|"},
		"mujhe crocin 10 patte aur pan 40 do patte chahiye":              {"crocin||10 patte", "pan|40|2 patte"},
		"two strips of Dolo 650, Glycomet 500 x 3":                       {"Dolo|650|2 strips", "Glycomet|500|x 3"},
	} {
		r := readWithRules(in)
		got := []string{}
		for _, it := range r.Items {
			got = append(got, it.Brand+"|"+it.Strength+"|"+it.Quantity)
		}
		if strings.Join(got, " ; ") != strings.Join(want, " ; ") {
			t.Errorf("%q\n got %q\nwant %q", in, got, want)
		}
	}
}

func TestFreeReaderSplitsAList(t *testing.T) {
	r := readWithRules("I need Dolo 650, 2 strips; paracetamol 500 mg and Glycomet 500 x 3")
	if len(r.Items) != 3 {
		t.Fatalf("items = %+v", r.Items)
	}
	want := []struct{ name, strength, qty string }{{"Dolo", "650", "2 strips"}, {"paracetamol", "500 mg", ""}, {"Glycomet", "500", "x 3"}}
	// "2 strips" is its own segment after the comma: it belongs to Dolo.
	for i, w := range want {
		it := r.Items[i]
		if it.Brand != w.name || it.Strength != w.strength || it.Quantity != w.qty {
			t.Errorf("item %d = %q / %q / %q, want %q / %q / %q", i, it.Brand, it.Strength, it.Quantity, w.name, w.strength, w.qty)
		}
	}
}

func TestFreeReaderQuestions(t *testing.T) {
	r := readWithRules("Can I take Dolo with alcohol? What is the price and can you deliver today?")
	for _, q := range []string{"clinical", "price", "delivery"} {
		found := false
		for _, x := range r.Questions {
			found = found || x == q
		}
		if !found {
			t.Errorf("questions %v miss %s", r.Questions, q)
		}
	}
	for _, it := range r.Items {
		if strings.Contains(strings.ToLower(it.Brand), "alcohol") {
			t.Errorf("a question word became a product: %q", it.Brand)
		}
	}
}

// Without Claude: a typed generic name finds its composition, a typed brand
// that isn't stocked finds nothing (no substitute), and photos are refused.
func TestFreeModeEndToEnd(t *testing.T) {
	s := &Service{find: fakeCatalog(shelf...)}
	a, err := s.Ask(context.Background(), "b", "paracetamol 650 mg, Glycomet 500, Dolo 650", nil)
	if err != nil {
		t.Fatal(err)
	}
	if a.ReadBy != "rules" || len(a.Items) != 3 {
		t.Fatalf("answer = %+v", a)
	}
	if got := names(a.Items[0].Products); a.Items[0].Match != "composition" || len(got) != 2 {
		t.Errorf("paracetamol 650: %s %v", a.Items[0].Match, got)
	}
	if a.Items[1].Match != "none" {
		t.Errorf("Glycomet must not become Glycoheal: %s %v", a.Items[1].Match, names(a.Items[1].Products))
	}
	if got := names(a.Items[2].Products); a.Items[2].Match != "brand" || len(got) != 1 || got[0] != "Dolo 650mg" {
		t.Errorf("Dolo 650: %s %v", a.Items[2].Match, got)
	}
	if _, err := s.Ask(context.Background(), "b", "", &Upload{MediaType: "image/png", Data: []byte{1}}); err != ErrPhotoNeedsAI {
		t.Errorf("photo without Claude: err = %v", err)
	}
}

// "Dolo" is not "Dolokind", and a strength not in the catalogue is never
// replaced by another strength of the same brand.
func TestBrandWordAndStrengthAreExact(t *testing.T) {
	s := &Service{find: fakeCatalog(
		prod("Dolokind-MR", "Aceclofenac", "100MG", true),
		prod("Pan 80mg", "Pantoprazole", "80MG", true),
		prod("Glycomet 500mg", "Metformin", "500MG", true),
		prod("Glycomet 250mg", "Metformin", "250MG", true),
	)}
	a, err := s.Ask(context.Background(), "b", "Dolo 650 x 2, Pan 40, Glycomet 500", nil)
	if err != nil {
		t.Fatal(err)
	}
	if a.Items[0].Match != "none" {
		t.Errorf("Dolo 650 matched %v", names(a.Items[0].Products))
	}
	if a.Items[1].Match != "none" || a.Items[1].Unclear == "" {
		t.Errorf("Pan 40: %s %v, unclear %q; want none with a strength note", a.Items[1].Match, names(a.Items[1].Products), a.Items[1].Unclear)
	}
	if got := names(a.Items[2].Products); len(got) != 1 || got[0] != "Glycomet 500mg" {
		t.Errorf("Glycomet 500: %v, want only the 500 mg", got)
	}
}

func TestTransliterate(t *testing.T) {
	for in, want := range map[string]string{
		"डोलो 650 दो पत्ते": "dolo 650 do patte", "पैन ४०": "pan 40", "ज़ुडेना": "zudena", "क्रोसिन": "krosin",
		"मुझे ग्लाइकोमेट चाहिए": "mujhe glaikomet chahie",
	} {
		if got := transliterate(in); got != want {
			t.Errorf("transliterate(%q) = %q, want %q", in, got, want)
		}
	}
	r := readWithRules("मुझे ज़ुडेना 100 दो पत्ते चाहिए")
	if len(r.Items) != 1 || r.Items[0].Brand != "zudena" || r.Items[0].Strength != "100" || r.Items[0].Quantity != "2 patte" {
		t.Errorf("Hindi request read as %+v", r.Items)
	}
}

// The ways a list is really said: strengths in words, letters that are part
// of the name, quantity before the name, words misheard before "strips".
func TestSpokenListVariants(t *testing.T) {
	for in, want := range map[string]string{
		"dolo six fifty two strips pan forty five strips":  "dolo|650|2 strips ; pan|40|5 strips",
		"dolo six hundred and fifty two strips":            "dolo|650|2 strips",
		"azithral five hundred three strips":               "azithral|500|3 strips",
		"telma twenty five strips":                         "telma||25 strips",
		"metformin one thousand two boxes":                 "metformin|1000|2 boxes",
		"crocin twenty five strips":                        "crocin||25 strips",
		"crocin 10 strips":                                 "crocin||10 strips",
		"crocin ten strips":                                "crocin||10 strips",
		"dolo 650 milligrams two strips":                   "dolo|650 mg|2 strips",
		"dolo 650 to strips pan 40 for strips":             "dolo|650|2 strips ; pan|40|4 strips",
		"two strips dolo 650 five strips pan 40":           "dolo|650|2 strips ; pan|40|5 strips",
		"two strips of dolo 650 and five strips of pan 40": "dolo|650|2 strips ; pan|40|5 strips",
		"dolo 650 comma pan 40 next azithral 500":          "dolo|650| ; pan|40| ; azithral|500|",
		"crocin aur pan 40":                                "crocin|| ; pan|40|",
		"pan d two strips":                                 "pan d||2 strips",
		"vitamin c 500 two strips":                         "vitamin c|500|2 strips",
		"vitamin d three 60000 iu one strip":               "vitamin d3|60000 iu|1 strip",
		"vitamin b 12":                                     "vitamin b12||",
		"dolo650 2 strips":                                 "dolo|650|2 strips",
		"Dolo 650, 2 strips":                               "Dolo|650|2 strips",
		"do you have dolo 650":                             "dolo|650|",
		"one touch strips":                                 "one touch||",
		"डोलो 650 तीन पत्ते और पैन 40 पाँच पत्ते": "dolo|650|3 patte ; pan|40|5 patte",
		"डोलो 650 एमजी दो स्ट्रिप":                "dolo|650 mg|2 strip",
		"two dolo and three pan 40":                   "dolo||2 ; pan|40|3",
		"2 dolo 650 3 pan 40":                         "dolo|650|2 ; pan|40|3",
		"augmentin six twenty five":                   "augmentin|625|",
		"augmentin 625 two strips":                    "augmentin|625|2 strips",
		"vitamin d three strips":                      "vitamin d||3 strips",
		"seven seas cod liver oil":                    "seven seas cod liver oil||",
		"two strips slim trim 60 three strips pan 40": "slim trim|60|2 strips ; pan|40|3 strips",
		"हम को टेल्मा 40 पांच पत्ते चाहिए": "telma|40|5 patte",
		"telma 40 30 tablets":           "telma|40|30 tablets",
		"30 tablets of telma 40":        "telma|40|30 tablets",
		"telma 40, 30 tablets":          "telma|40|30 tablets",
		"telma 40, 30 capsules":         "telma|40|30 capsules",
		"omega three capsules":          "omega||3 capsules",
		"syrup five ml":                 "",
		"dolo chhe sau pachas do patte": "dolo|650|2 patte",
	} {
		got := []string{}
		for _, it := range readWithRules(in).Items {
			got = append(got, it.Brand+"|"+it.Strength+"|"+it.Quantity)
		}
		if g := strings.Join(got, " ; "); g != want {
			t.Errorf("%q\n got %q\nwant %q", in, g, want)
		}
	}
}

// Speech has no commas: names said one after another are told apart by the
// catalogue. Typed text is never split like that.
func TestSpokenNamesWithoutNumbers(t *testing.T) {
	s := &Service{find: fakeCatalog(
		prod("Crocin 500mg", "Paracetamol", "500MG", false),
		prod("Pan 40mg", "Pantoprazole", "40MG", true),
		prod("Azithral 500mg", "Azithromycin", "500MG", true),
	)}
	voice := WithSource(context.Background(), "voice")
	a, err := s.Ask(voice, "b", "crocin azithral pan 40 two strips", nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(a.Items) != 3 || a.Items[0].Match != "brand" || a.Items[2].Match != "brand" || a.Items[2].Qty != 2 || a.Items[0].Qty != 1 {
		t.Errorf("spoken names read as %+v", a.Items)
	}
	if a, _ = s.Ask(context.Background(), "b", "crocin azithral", nil); len(a.Items) != 1 {
		t.Errorf("typed text was split: %+v", a.Items)
	}
	if a, _ = s.Ask(voice, "b", "crocin zzyx", nil); len(a.Items) != 1 || a.Items[0].Match != "none" {
		t.Errorf("one known name is not a list: %+v", a.Items)
	}
}
