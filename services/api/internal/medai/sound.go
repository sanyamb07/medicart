package medai

import (
	"context"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/sanyam/medicart/services/api/internal/catalog"
)

// Speech services write a name they don't know as words they do: "tell ma" for
// Telma, "a tour of a statin" for atorvastatin. This file finds the listed
// names that sound like what was written. It only ever offers them: the
// buyer's words are kept, nothing found here is chosen for them, and the
// strength they said is never changed.

type term struct {
	text      string // as shown: "Telma", "atorvastatin"
	sound     string
	strengths map[string]bool
}

type maker struct {
	name, slug, key string
	said            string // the buyer's words: "from Sun Pharma"
}

type vocabulary struct {
	version string
	checked time.Time
	terms   []term
	makers  []maker
}

type vocabularies struct {
	mu   sync.Mutex
	byID map[string]*vocabulary
}

// vocabularyCheck: how long a word list is used before the catalogue is asked
// whether anything changed.
const vocabularyCheck = time.Minute

func (s *Service) vocab(ctx context.Context, businessID string) (*vocabulary, error) {
	if s.words == nil {
		return &vocabulary{}, nil
	}
	s.vocabs.mu.Lock()
	defer s.vocabs.mu.Unlock()
	v := s.vocabs.byID[businessID]
	if v != nil && time.Since(v.checked) < vocabularyCheck {
		return v, nil
	}
	version, rows, err := s.words(ctx, businessID, v.versionOrEmpty())
	if err != nil {
		if v != nil {
			return v, nil // an older list is better than none
		}
		return nil, err
	}
	if rows != nil || v == nil {
		v = newVocabulary(rows)
	}
	v.version, v.checked = version, time.Now()
	if s.vocabs.byID == nil {
		s.vocabs.byID = map[string]*vocabulary{}
	}
	s.vocabs.byID[businessID] = v
	return v, nil
}

func (v *vocabulary) versionOrEmpty() string {
	if v == nil {
		return ""
	}
	return v.version
}

// catalogueWords reads the word list, or nothing when it has not changed.
func catalogueWords(repo *catalog.Repo) func(context.Context, string, string) (string, []catalog.VocabularyRow, error) {
	return func(ctx context.Context, businessID, have string) (string, []catalog.VocabularyRow, error) {
		version, err := repo.Version(ctx)
		if err != nil || version == have {
			return version, nil, err
		}
		rows, err := repo.Vocabulary(ctx, businessID)
		if rows == nil {
			rows = []catalog.VocabularyRow{}
		}
		return version, rows, err
	}
}

func newVocabulary(rows []catalog.VocabularyRow) *vocabulary {
	v := &vocabulary{}
	terms := map[string]*term{}
	makers := map[string]bool{}
	add := func(text, strength string) {
		key := norm(text)
		if letters(key) < 4 {
			return
		}
		t := terms[key]
		if t == nil {
			t = &term{text: text, sound: sound(key), strengths: map[string]bool{}}
			terms[key] = t
		}
		if k := strengthKey(strength); k != "" {
			t.strengths[k] = true
		}
	}
	for _, r := range rows {
		strength := r.Strength
		if strengthKey(strength) == "" {
			strength = r.Name
		}
		if name := nameOnly(r.Name); len(name) > 0 {
			add(strings.Join(name, " "), strength)
			if len(name) > 1 {
				add(name[0], strength)
			}
		}
		for _, g := range strings.FieldsFunc(strings.ToLower(r.Generic), func(c rune) bool { return strings.ContainsRune("+,/&();", c) }) {
			if name := nameOnly(g); len(name) > 0 && len(name) <= 3 {
				add(strings.Join(name, " "), strength)
				if len(name) > 1 {
					add(name[0], strength)
				}
			}
		}
		if r.MakerSlug != "" && !makers[r.MakerSlug] {
			makers[r.MakerSlug] = true
			v.makers = append(v.makers, maker{name: r.Maker, slug: r.MakerSlug, key: norm(r.Maker)})
		}
	}
	// The other official names of what is listed ("acetaminophen").
	for _, group := range sameSubstance {
		for _, w := range group {
			if t := terms[w]; t != nil {
				for _, o := range group {
					for s := range t.strengths {
						add(o, s)
					}
				}
				break
			}
		}
	}
	for _, t := range terms {
		v.terms = append(v.terms, *t)
	}
	sort.Slice(v.terms, func(i, j int) bool { return v.terms[i].text < v.terms[j].text })
	sort.Slice(v.makers, func(i, j int) bool { return v.makers[i].slug < v.makers[j].slug })
	return v
}

// nameOnly: the words of a product name before its strength and form.
func nameOnly(s string) []string {
	var out []string
	for _, w := range strings.Fields(norm(s)) {
		if w[0] >= '0' && w[0] <= '9' || len(out) > 0 && (fillerWords[w] || formFamily(w) != w) {
			break
		}
		out = append(out, w)
	}
	return out
}

var soundRules = strings.NewReplacer(
	"ph", "f", "ck", "k", "sch", "sk", "sh", "s", "th", "t", "gh", "g", "ce", "se", "ci", "si", "cy", "si", "ch", "k", "c", "k", "q", "k",
	"x", "ks", "z", "s", "y", "i", "w", "v", "j", "g", "h", "", "ee", "i", "ea", "i", "oo", "u", "ou", "u", "ai", "e", "ay", "e", "ey", "i",
)

// sound writes a name roughly as it is said, joined, so that the spelling and
// where the spaces fall no longer matter.
func sound(s string) string {
	s = soundRules.Replace(strings.ReplaceAll(norm(accents.Replace(s)), " ", ""))
	var b strings.Builder
	var last rune
	for _, r := range s {
		if r != last {
			b.WriteRune(r)
		}
		last = r
	}
	return b.String()
}

func vowel(b byte) bool { return strings.IndexByte("aeiou", b) >= 0 }

// Consonants that accents and speech services swap.
var nearSounds = map[[2]byte]bool{}

func init() {
	for _, p := range []string{"pb", "td", "kg", "sg", "fv", "vb", "mn", "lr", "fp", "sk"} {
		nearSounds[[2]byte{p[0], p[1]}], nearSounds[[2]byte{p[1], p[0]}] = true, true
	}
}

// alike scores two sounds from 0 to 1. Vowels differ most between accents, so
// they cost least; a different first sound costs more than one further on.
func alike(a, b string) float64 {
	if a == "" || b == "" {
		return 0
	}
	n := max(len(a), len(b))
	if d := len(a) - len(b); d > n/2+1 || -d > n/2+1 {
		return 0
	}
	gap := func(c byte) float64 {
		if vowel(c) {
			return 0.5
		}
		return 1
	}
	prev := make([]float64, len(b)+1)
	cur := make([]float64, len(b)+1)
	for j := 1; j <= len(b); j++ {
		prev[j] = prev[j-1] + gap(b[j-1])
	}
	for i := 1; i <= len(a); i++ {
		cur[0] = prev[0] + gap(a[i-1])
		for j := 1; j <= len(b); j++ {
			x, y := a[i-1], b[j-1]
			sub := 1.0
			switch {
			case x == y:
				sub = 0
			case vowel(x) && vowel(y):
				sub = 0.35
			case nearSounds[[2]byte{x, y}]:
				sub = 0.55
			case vowel(x) != vowel(y):
				sub = 1.3
			}
			if i == 1 && j == 1 && sub > 0 {
				sub += 0.25
			}
			cur[j] = min(prev[j-1]+sub, prev[j]+gap(x), cur[j-1]+gap(y))
		}
		prev, cur = cur, prev
	}
	return max(0, 1-prev[len(b)]/float64(n))
}

type soundHit struct {
	term  term
	score float64
}

// Below soundFloor nothing is offered; hits more than soundMargin behind the
// best are left out. Set with the voice benchmark (docs/VOICE.md).
const (
	soundFloor  = 0.70
	soundMargin = 0.10
	maxSounds   = 3
)

// soundsLike ranks the listed names by how close they sound to any of the
// ways the words were heard. A strength that is sold under a name speaks for
// it; it never replaces what was said.
func (v *vocabulary) soundsLike(heard []string, strength string) []soundHit {
	want := strengthKey(strength)
	var hits []soundHit
	keys := map[string]bool{}
	for _, h := range heard {
		if k := sound(h); len(k) >= 3 {
			keys[k] = true
		}
	}
	for _, t := range v.terms {
		best := 0.0
		for k := range keys {
			best = max(best, alike(k, t.sound))
		}
		if best == 0 {
			continue
		}
		if want != "" && len(t.strengths) > 0 {
			if t.strengths[want] {
				best += 0.05
			} else {
				best -= 0.05
			}
		}
		if len(t.sound) < 5 {
			best -= 0.05 // short names are easily alike by chance
		}
		if best >= soundFloor {
			hits = append(hits, soundHit{t, min(best, 1)})
		}
	}
	sort.SliceStable(hits, func(i, j int) bool { return hits[i].score > hits[j].score })
	for i := range hits {
		if hits[i].score < hits[0].score-soundMargin || i == maxSounds {
			return hits[:i]
		}
	}
	return hits
}

// findMaker reads a company name from the first words after "from" or "by":
// the listed company and how many words it took.
func (v *vocabulary) findMaker(words []string) (maker, int) {
	best, took, score := maker{}, 0, 0.0
	for n := min(4, len(words)); n > 0; n-- {
		said := norm(strings.Join(words[:n], " "))
		if letters(said) < 3 {
			continue
		}
		for _, m := range v.makers {
			s := 0.0
			switch {
			case strings.ReplaceAll(m.key, " ", "") == strings.ReplaceAll(said, " ", ""):
				s = 2
			case strings.HasPrefix(m.key+" ", said+" "), makerInitials(m.key, said):
				s = 1.5
			default:
				first := firstWord(m.key)
				if a := max(alike(sound(said), sound(m.key)), alike(sound(said), sound(first))); a >= 0.8 && len(first) > 3 {
					s = a
				}
			}
			if s > 0 && s+float64(n)*0.01 > score {
				best, took, score = m, n, s+float64(n)*0.01
			}
		}
	}
	return best, took
}

// makerInitials: "sun pharma" for "Sun Pharmaceutical Industries".
func makerInitials(key, said string) bool {
	k, w := strings.Fields(key), strings.Fields(said)
	if len(w) < 2 || len(w) > len(k) {
		return false
	}
	for i := range w {
		if !strings.HasPrefix(k[i], w[i]) {
			return false
		}
	}
	return true
}
