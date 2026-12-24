package medai

import (
	"context"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"github.com/sanyam/medicart/services/api/internal/catalog"
)

type (
	makerKey struct{}
	voiceKey struct{}
)

// VoiceHints come with a spoken request.
type VoiceHints struct {
	// Alternatives: the other ways the speech service heard the whole request.
	Alternatives []string
	// Lang is the language it listened for ("fr-FR"); empty when not known.
	Lang string
}

func WithVoice(ctx context.Context, h VoiceHints) context.Context {
	return context.WithValue(WithSource(ctx, "voice"), voiceKey{}, h)
}

func hintsOf(ctx context.Context) VoiceHints {
	h, _ := ctx.Value(voiceKey{}).(VoiceHints)
	return h
}

// A company in the text is replaced by a mark while names and numbers are
// read, so "from Sun Pharma" is neither a medicine nor the start of the next.
var (
	makerMarkRe = regexp.MustCompile("\x01\\d+\x02")
	fromRe      = regexp.MustCompile(`(?i)\b(?:made by|manufactured by|marketed by|from|by)\s+([^,;\n\x01]+)`)
	nextNameRe  = regexp.MustCompile(`^,\s*([A-Za-z]+)`)
	stopRe      = regexp.MustCompile(`(?i)\s+(?:and|plus|also|next|then|or|with|please|quantity|for|x|\d.*|aur)\b.*$`)
)

// prepare puts a request in the free reader's language and sets companies
// aside; a mark is the company's place in the list returned.
func (s *Service) prepare(ctx context.Context, businessID, text string) (string, []maker, bool, error) {
	lang := hintsOf(ctx).Lang
	if strings.HasPrefix(lang, "fr") || lang == "" && looksFrench(text) {
		text = fromFrench(text)
	}
	corrected := false
	if source, _ := ctx.Value(sourceKey{}).(string); source == "voice" {
		text, corrected = corrections(digitCommaRe.ReplaceAllString(spokenNumbers(amounts(punctuation(text))), "$1 $2"))
	}
	if !fromRe.MatchString(text) {
		return text, nil, corrected, nil
	}
	v, err := s.vocab(ctx, businessID)
	if err != nil {
		return "", nil, false, err
	}
	var makers []maker
	for at := 0; at < len(text); {
		loc := fromRe.FindStringSubmatchIndex(text[at:])
		if loc == nil {
			break
		}
		start, words := at+loc[0], strings.Fields(stopRe.ReplaceAllString(text[at+loc[2]:at+loc[3]], ""))
		m, took := v.findMaker(words)
		if took == 0 && strings.TrimSpace(text[:start]) != "" {
			m, took = v.unlistedMaker(words)
		}
		if took == 0 {
			at += loc[2]
			continue
		}
		end := at + loc[2]
		for _, w := range words[:took] {
			end += strings.Index(text[end:], w) + len(w)
		}
		// "Sanofi, India" for Sanofi India.
		if c := nextNameRe.FindStringSubmatchIndex(text[end:]); c != nil && m.slug != "" {
			if strings.HasPrefix(m.key+" ", norm(strings.Join(words[:took], " ")+" "+text[end+c[2]:end+c[3]])+" ") {
				end += c[1]
			}
		}
		m.said = strings.TrimSpace(text[start:end])
		mark := " \x01" + strconv.Itoa(len(makers)) + "\x02 "
		makers = append(makers, m)
		text = text[:start] + mark + text[end:]
		at = start + len(mark)
	}
	return text, makers, corrected, nil
}

// unlistedMaker: the words after "from" when they are neither a listed
// company nor a medicine. Kept with the item, so that "from Pfizer" does not
// become a medicine of its own.
func (v *vocabulary) unlistedMaker(words []string) (maker, int) {
	n := 0
	for n < len(words) && n < 3 {
		w := norm(words[n])
		if letters(w) < 3 || fillerWords[w] || v.lists(w) {
			break
		}
		n++
	}
	return maker{name: strings.Join(words[:n], " ")}, n
}

// lists: a product or substance name starts with this word.
func (v *vocabulary) lists(w string) bool {
	for _, t := range v.terms {
		if firstWord(norm(t.text)) == w {
			return true
		}
	}
	return false
}

// takeMakers turns the marks back into companies.
func takeMakers(r *Reading, makers []maker) {
	for i := range r.Items {
		it := &r.Items[i]
		if it.makerMark == "" {
			continue
		}
		if n, _ := strconv.Atoi(strings.Trim(it.makerMark, "\x01\x02")); n < len(makers) {
			it.maker = makers[n]
		}
		it.AsWritten = strings.Join(strings.Fields(makerMarkRe.ReplaceAllStringFunc(it.AsWritten, func(m string) string {
			if n, _ := strconv.Atoi(strings.Trim(m, "\x01\x02")); n < len(makers) {
				return makers[n].said
			}
			return ""
		})), " ")
	}
}

var notLetterRe = regexp.MustCompile(`[^A-Za-z' -]+`)

// heardWords: the words of an item without its numbers and pack words. Small
// words inside it stay ("a tour of a statin"), those around it go.
func heardWords(rest string) string {
	var ws []string
	for _, w := range strings.Fields(notLetterRe.ReplaceAllString(rest, " ")) {
		if !packAfterRe.MatchString(w) && !formRe.MatchString(w) {
			ws = append(ws, w)
		}
	}
	for len(ws) > 0 && fillerWords[strings.ToLower(ws[0])] {
		ws = ws[1:]
	}
	for len(ws) > 0 && fillerWords[strings.ToLower(ws[len(ws)-1])] {
		ws = ws[:len(ws)-1]
	}
	return strings.Join(ws, " ")
}

// matchMaker is matchItem limited to the company they asked for. When that
// company does not list it, the others are shown and the answer says so.
func (s *Service) matchMaker(ctx context.Context, businessID string, it ReadItem) (matchOut, error) {
	if it.maker.slug == "" {
		m, err := s.matchItem(ctx, businessID, it)
		// It may be a company, or a place or a time ("from Dubai", "by Monday").
		if it.maker.name != "" && m.match == "composition" {
			m.unclear = strings.TrimSpace(m.unclear + fmt.Sprintf(" You said “%s”: if that is a company, we don't list it. You can keep your words for the supplier.", it.maker.said))
		}
		return m, err
	}
	m, err := s.matchItem(context.WithValue(ctx, makerKey{}, it.maker.slug), businessID, it)
	if err != nil || m.match == "brand" || m.match == "composition" {
		return m, err
	}
	if m, err = s.matchItem(ctx, businessID, it); err != nil || len(m.products) == 0 {
		return m, err
	}
	m.confirm = ConfirmChoose
	m.unclear = fmt.Sprintf("Not listed from %s. These are from other companies: choose one, or keep your words for the supplier.", it.maker.name)
	return m, nil
}

// bySound looks again at a spoken item: a name that was not found may have
// been misheard, and a name that was found may sound like another medicine.
// It only offers names; the buyer chooses.
func (s *Service) bySound(ctx context.Context, businessID string, it ReadItem, index, count int, m matchOut) (matchOut, error) {
	v, err := s.vocab(ctx, businessID)
	if err != nil {
		return m, err
	}
	if m.match == "brand" || m.match == "composition" {
		if m.confirm != ConfirmExact {
			return m, nil
		}
		own := sound(it.Brand)
		for _, t := range v.terms {
			if t.sound != own && len(own) > 3 && alike(own, t.sound) >= 0.9 && t.strengths[strengthKey(it.Strength)] &&
				!strings.HasPrefix(t.sound, own) && !strings.HasPrefix(own, t.sound) {
				m.confirm = ConfirmChoose
				m.unclear = fmt.Sprintf("“%s” sounds like %s, which is a different medicine. Check this is the one you said.", it.Brand, title(t.text))
				break
			}
		}
		return m, nil
	}
	if m.confirm == ConfirmIncomplete || strings.HasPrefix(m.unclear, "In the catalogue") {
		return m, nil
	}

	heard := []string{it.Brand, it.heard}
	var names []string
	seen := map[string]bool{}
	var products []*catalog.Product
	// try adds the products a name leads to. Their strength must be the one
	// that was said: a similar name in another strength is not an answer.
	try := func(name string) error {
		one := it
		one.Brand, one.Composition, one.either = name, "", true
		got, err := s.matchMaker(ctx, businessID, one)
		if err != nil || got.match != "brand" && got.match != "composition" || seen[norm(name)] {
			return err
		}
		seen[norm(name)] = true
		names = append(names, title(name))
		ps := got.products
		if len(ps) > 2 {
			ps = ps[:2]
		}
		products = merge(products, ps)
		return nil
	}
	// First what the speech service itself thought it might have been.
	for _, alt := range hintsOf(ctx).Alternatives {
		text, _, _, err := s.prepare(ctx, businessID, alt)
		if err != nil {
			return m, err
		}
		r, err := s.splitNames(ctx, businessID, readSpoken(text))
		if err != nil {
			return m, err
		}
		if len(r.Items) == count && index < count {
			other := r.Items[index]
			heard = append(heard, other.Brand, other.heard)
			if norm(other.Brand) != norm(it.Brand) && len(names) < maxSounds {
				if err := try(other.Brand); err != nil {
					return m, err
				}
			}
		}
	}
	for _, hit := range v.soundsLike(heard, it.Strength) {
		if len(names) >= maxSounds {
			break
		}
		if err := try(hit.term.text); err != nil {
			return m, err
		}
	}
	if len(products) == 0 {
		return m, nil
	}
	_, products = result("possible", products)
	said := it.heard
	if said == "" {
		said = it.Brand
	}
	return matchOut{match: "possible", method: MethodSound, confirm: ConfirmChoose, products: products,
		unclear: fmt.Sprintf("I heard “%s”. Did you mean %s? Choose it only if it's right, or keep your words.", said, orList(names))}, nil
}

func orList(names []string) string {
	if len(names) < 2 {
		return strings.Join(names, "")
	}
	return strings.Join(names[:len(names)-1], ", ") + " or " + names[len(names)-1]
}

func title(s string) string {
	ws := strings.Fields(strings.ToLower(s))
	for i, w := range ws {
		ws[i] = strings.ToUpper(w[:1]) + w[1:]
	}
	return strings.Join(ws, " ")
}

// Vocabulary: the listed names most useful as hints to a speech service that
// takes them, the first word of every product name and every substance.
func (s *Service) Vocabulary(ctx context.Context, businessID string, limit int) ([]string, error) {
	v, err := s.vocab(ctx, businessID)
	if err != nil {
		return nil, err
	}
	// A name sold in more strengths is a name asked for more often.
	out := make([]string, 0, limit)
	for want := 8; want >= 0 && len(out) < limit; want-- {
		for _, t := range v.terms {
			n := min(len(t.strengths), 8)
			if n == want && len(out) < limit && !strings.Contains(t.text, " ") {
				out = append(out, title(t.text))
			}
		}
	}
	for _, m := range v.makers {
		if len(out) == limit {
			break
		}
		out = append(out, m.name)
	}
	return out, nil
}
