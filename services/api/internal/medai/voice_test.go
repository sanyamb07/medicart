package medai

import (
	"context"
	"strconv"
	"strings"
	"testing"

	"github.com/sanyam/medicart/services/api/internal/catalog"
)

// voiceService: a small catalogue with its word list, as production builds it.
func voiceService() *Service {
	ps := []*catalog.Product{
		prod("Telma 40mg", "Telmisartan", "40MG", true),
		prod("Telma 80mg", "Telmisartan", "80MG", true),
		prod("Aztor 20mg", "Atorvastatin", "20MG", true),
		prod("Lipitor 20mg", "Atorvastatin", "20MG", true),
		prod("Aztor 40mg", "Atorvastatin", "40MG", true),
		prod("Dolo 650mg", "Paracetamol", "650MG", false),
		prod("Calpol 500mg", "Paracetamol", "500MG", false),
		prod("Moxced 500mg", "Amoxycillin Trihydrate", "500MG", true),
		prod("Asthalin Inhaler", "Salbutamol", "100MCG", true),
		prod("Glycomet 500mg", "Metformin", "500MG", true),
		prod("Hydroheal 25mg", "Hydroxyzine", "25MG", true),
		prod("Apresol 25mg", "Hydralazine", "25MG", true),
		prod("Omnacortil 20mg", "Prednisolone", "20MG", true),
		prod("Eliquis 5mg", "Apixaban", "5MG", true),
		prod("Eliquis 2.5mg", "Apixaban", "2.5MG", true),
		prod("Levoflox 500mg", "Levofloxacin", "500MG", true),
	}
	makers := map[string][2]string{"Lipitor 20mg": {"Pfizer", "pfizer"}, "Aztor 20mg": {"Sun Pharmaceutical Industries", "sun-pharmaceutical-industries"},
		"Glycomet 500mg": {"USV", "usv"}, "Asthalin Inhaler": {"Cipla", "cipla"}, "Dolo 650mg": {"Dr. Reddy's", "dr-reddy-s"}}
	var rows []catalog.VocabularyRow
	for i, p := range ps {
		p.ID = string(rune('a' + i))
		rows = append(rows, catalog.VocabularyRow{Name: p.Name, Generic: *p.GenericName, Strength: *p.Strength, Maker: makers[p.Name][0], MakerSlug: makers[p.Name][1]})
	}
	s := &Service{find: fakeCatalog(ps...)}
	s.words = func(context.Context, string, string) (string, []catalog.VocabularyRow, error) { return "1", rows, nil }
	s.findMaker = func(ctx context.Context, b, q, slug string) ([]*catalog.Product, error) {
		all, err := s.find(ctx, b, q)
		return filter(all, func(p *catalog.Product) bool { return makers[p.Name][1] == slug }), err
	}
	return s
}

func say(t *testing.T, s *Service, h VoiceHints, text string) []AnswerItem {
	t.Helper()
	a, err := s.Ask(WithVoice(context.Background(), h), "b", text, nil)
	if err != nil {
		t.Fatal(err)
	}
	return a.Items
}

func TestInternationalRequests(t *testing.T) {
	s := voiceService()
	for in, want := range map[string]string{
		"I need atorvastatin twenty milligrams from Pfizer":                 "Lipitor 20mg|1 strip|Pfizer",
		"atorvastatin 20 from sun pharma three boxes":                       "Aztor 20mg|3 box|Sun Pharmaceutical Industries",
		"two boxes of metformin 500 by U S V":                               "Glycomet 500mg|2 box|USV",
		"acetaminophen 500 two boxes":                                       "Calpol 500mg|2 box|",
		"albuterol inhaler":                                                 "Asthalin Inhaler|1 strip|",
		"amoxicillin five hundred ten bottles":                              "Moxced 500mg|10 strip|",
		"I'd like to order a couple of boxes of telma forty please":         "Telma 40mg|2 box|",
		"two dozen strips of telma 40":                                      "Telma 40mg|24 strip|",
		"half a dozen boxes telma 40":                                       "Telma 40mg|6 box|",
		"telma 40 5,000 strips":                                             "Telma 40mg|5000 strip|",
		"telma 40 ten thousand tablets":                                     "Telma 40mg|10000 unit|",
		"telma 40 two thousand five hundred strips":                         "Telma 40mg|2500 strip|",
		"telma forty quantity one hundred":                                  "Telma 40mg|100 strip|",
		"I am looking for telma 40 er, two boxes":                           "Telma 40mg|2 box|",
		"Good morning, we are looking for telma-40, two boxes":              "Telma 40mg|2 box|",
		"High, five boxes of glycomet, 500 milligrams":                      "Glycomet 500mg|5 box|",
		"ten boxes of eliquis five please":                                  "Eliquis 5mg|10 box|",
		"eliquis five, three boxes":                                         "Eliquis 5mg|3 box|",
		"telma 40 x 500":                                                    "Telma 40mg|500 strip|",
		"telma forty sorry eighty two boxes":                                "Telma 80mg|2 box|",
		"um so we'd need telma 40 no wait I mean 80":                        "Telma 80mg|1 strip|",
		"je voudrais deux boîtes de paracétamol cinq cents milligrammes":    "Calpol 500mg|2 box|",
		"j'ai besoin d'atorvastatine 20 mg de chez Pfizer trois boîtes":     "Lipitor 20mg|3 box|Pfizer",
		"bonjour, il me faut dix plaquettes d'amoxicilline 500 et telma 40": "Moxced 500mg|10 strip| ; Telma 40mg|1 strip|",
	} {
		var got []string
		for _, it := range say(t, s, VoiceHints{}, in) {
			n := names(it.Products)
			got = append(got, strings.Join(n, "+")+"|"+strings.TrimSpace(strconv.Itoa(it.Qty)+" "+it.QtyUnit)+"|"+it.Manufacturer)
		}
		if g := strings.Join(got, " ; "); g != want {
			t.Errorf("%q\n got %q\nwant %q", in, g, want)
		}
	}
}

// A misheard name is offered, never chosen; the words and the strength said
// are kept.
func TestSoundsLikeAsksFirst(t *testing.T) {
	s := voiceService()
	for in, want := range map[string]string{
		"tell ma 40 two strips":                "Telma 40mg",
		"a tour of a statin 40 milligrams":     "Aztor 40mg",
		"glyco mat 500":                        "Glycomet 500mg",
		"leave a flock sassin 500 three boxes": "Levoflox 500mg",
		"predniso loan 20":                     "Omnacortil 20mg",
	} {
		its := say(t, s, VoiceHints{}, in)
		if len(its) != 1 || len(its[0].Products) == 0 || its[0].Products[0].Name != want {
			t.Errorf("%q: %+v, want %s offered", in, its, want)
			continue
		}
		if it := its[0]; it.Confirm != ConfirmChoose || it.Match != "possible" || !strings.Contains(it.Unclear, "Did you mean") {
			t.Errorf("%q was not left to the buyer: %+v", in, it)
		}
	}
	// Another strength is never offered in place of the one said.
	if its := say(t, s, VoiceHints{}, "tell ma 20"); len(its) == 1 && len(its[0].Products) > 0 {
		t.Errorf("Telma 20 is not listed, offered %v", names(its[0].Products))
	}
	// Nothing alike: nothing offered.
	for _, in := range []string{"washing machine", "zzyx 40", "good morning everyone", "football tickets"} {
		for _, it := range say(t, s, VoiceHints{}, in) {
			if len(it.Products) > 0 {
				t.Errorf("%q offered %v", in, names(it.Products))
			}
		}
	}
	// Typed text is not guessed at by sound.
	a, _ := s.Ask(context.Background(), "b", "tell ma 40", nil)
	for _, it := range a.Items {
		if len(it.Products) > 0 {
			t.Errorf("typed text matched by sound: %v", names(it.Products))
		}
	}
}

func TestAlternativesAreOffered(t *testing.T) {
	its := say(t, voiceService(), VoiceHints{Alternatives: []string{"dollar 650 two strips", "dolo 650 two strips"}}, "the low 650 two strips")
	if len(its) != 1 || len(its[0].Products) != 1 || its[0].Products[0].Name != "Dolo 650mg" || its[0].Confirm != ConfirmChoose || its[0].Qty != 2 {
		t.Errorf("alternative not offered: %+v", its)
	}
}

func TestMakerNotListingIt(t *testing.T) {
	its := say(t, voiceService(), VoiceHints{}, "telma 40 from pfizer")
	if len(its) != 1 || its[0].Confirm != ConfirmChoose || !strings.Contains(its[0].Unclear, "Not listed from Pfizer") {
		t.Errorf("%+v", its)
	}
}

func TestWordListFollowsCatalogue(t *testing.T) {
	v := newVocabulary([]catalog.VocabularyRow{{Name: "NEWMED FORTE 25MG TAB", Generic: "Newmedine + Zinc", Strength: "25MG", Maker: "New Co", MakerSlug: "new-co"}})
	got := map[string]bool{}
	for _, t := range v.terms {
		got[norm(t.text)] = true
	}
	for _, w := range []string{"newmed forte", "newmed", "newmedine", "zinc"} {
		if !got[w] {
			t.Errorf("word list %v lacks %q", got, w)
		}
	}
	if m, n := v.findMaker([]string{"new", "co"}); n != 2 || m.slug != "new-co" {
		t.Errorf("maker %v %d", m, n)
	}
}

// Letters that are also small words end many names.
func TestNameSuffixesAreKept(t *testing.T) {
	for in, want := range map[string]string{"telmaheal am forty two strips": "telmaheal am|40|2 strips", "amloheal at fifty two boxes": "amloheal at|50|2 boxes", "mirabest er fifty five strips": "mirabest er|50|5 strips"} {
		it := readSpoken(in).Items[0]
		if got := it.Brand + "|" + it.Strength + "|" + it.Quantity; got != want {
			t.Errorf("%q: %q, want %q", in, got, want)
		}
	}
}

// A company that is not listed stays with its medicine and is not one itself.
func TestUnlistedMaker(t *testing.T) {
	its := say(t, voiceService(), VoiceHints{}, "telma 40 two boxes and atorvastatin 20 from Acme Labs")
	if len(its) != 2 || its[1].Confirm != ConfirmChoose || !strings.Contains(its[1].Unclear, "Acme Labs") || its[1].Manufacturer != "" || its[1].AsWritten != "atorvastatin 20 from Acme Labs" {
		t.Errorf("%+v", its)
	}
	// Nor does a place or a time disturb a clear request.
	if its := say(t, voiceService(), VoiceHints{}, "telma 40 from Dubai by next Monday 20 boxes"); len(its) != 1 || its[0].Qty != 20 || its[0].Confirm != ConfirmExact || its[0].AsWritten != "telma 40 from Dubai by next Monday 20 boxes" {
		t.Errorf("%+v", its)
	}
	// "from" before a medicine is not about a company.
	if its := say(t, voiceService(), VoiceHints{}, "I want to order from you telma 40 two boxes"); len(its) != 1 || its[0].Qty != 2 || its[0].Confirm != ConfirmExact {
		t.Errorf("%+v", its)
	}
}
