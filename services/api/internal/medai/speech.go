package medai

import (
	"context"
	"regexp"
	"strconv"
	"strings"
)

// Speech recognition writes what it hears: strengths in words ("six fifty"),
// units in full ("milligrams"), "to strips" for "two strips". This file puts
// such text into the form the free reader knows. It changes numbers, units and
// spacing only, never a name.

var smallNumbers = map[string]int{
	"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
	"ek": 1, "do": 2, "teen": 3, "tin": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5, "chhe": 6, "che": 6,
	"chhah": 6, "saat": 7, "sat": 7, "aath": 8, "ath": 8, "nau": 9,
}

// Whole numbers that take no further unit.
var teenNumbers = map[string]int{
	"eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17,
	"eighteen": 18, "nineteen": 19, "gyarah": 11, "barah": 12, "pandrah": 15, "pachees": 25, "pachis": 25,
}

var tensNumbers = map[string]int{
	"ten": 10, "twenty": 20, "thirty": 30, "forty": 40, "fourty": 40, "fifty": 50, "sixty": 60, "seventy": 70,
	"eighty": 80, "ninety": 90, "das": 10, "bees": 20, "bis": 20, "tees": 30, "tis": 30, "chalis": 40, "chaalis": 40,
	"pachas": 50, "pachaas": 50, "assi": 80,
}

var scaleNumbers = map[string]int{"hundred": 100, "sau": 100, "thousand": 1000, "hazar": 1000, "hazaar": 1000}

// Ordinary words too, or too easily misheard, to be a number on their own
// anywhere but before a pack word.
var looseNumbers = map[string]bool{"das": true, "bees": true, "bis": true, "tees": true, "tis": true, "sau": true}

var numberAlt = func() string {
	var ws []string
	for _, m := range []map[string]int{smallNumbers, teenNumbers, tensNumbers, scaleNumbers} {
		for w := range m {
			ws = append(ws, w)
		}
	}
	return strings.Join(ws, "|")
}()

var (
	numberRunRe = regexp.MustCompile(`(?i)\b(?:` + numberAlt + `)(?:[ \t-]+(?:` + numberAlt + `))*\b`)
	scaleAndRe  = regexp.MustCompile(`(?i)\b(hundred|thousand)\s+and\s+(` + numberAlt + `)\b`)
	unitAfterRe = regexp.MustCompile(`(?i)^\s*(?:mg|mcg|gm?|ml|iu|%)(?:[^a-z]|$)`)
	xBeforeRe   = regexp.MustCompile(`(?i)\b(?:x|qty)\s*$`)
	lastWordRe  = regexp.MustCompile(`(?i)([a-z][a-z-]*\d{0,2})\s*$`)
	nextWordRe  = regexp.MustCompile(`(?i)^\s+([a-z]{2,})`)
	startRe     = regexp.MustCompile(`(?i)(?:^|[,;\n]|\band|\bneed|\bwant|\bsend|\bplease|\bchahiye|\baur)\s*$`)

	spokenUnits = []struct {
		re *regexp.Regexp
		to string
	}{
		{regexp.MustCompile(`(?i)\b(?:mill?i[\s-]?gra?ms?|emaji|emji)\b`), "mg"},
		{regexp.MustCompile(`(?i)\bmicro[\s-]?grams?\b`), "mcg"},
		{regexp.MustCompile(`(?i)\bmill?i[\s-]?lit(?:er|re)s?\b`), "ml"},
		{regexp.MustCompile(`(?i)(\d)\s*per\s?cent\b`), "$1%"},
		{regexp.MustCompile(`(?i)(\d)\s*m\s+g\b`), "$1 mg"},
		// Written the way Hindi recognition spells English pack words.
		{regexp.MustCompile(`(?i)\b(?:tabalet|taiblet|taibalet)(s?)\b`), "tablet$1"},
		{regexp.MustCompile(`(?i)\bkai?psul(s?)\b`), "capsule$1"},
		{regexp.MustCompile(`(?i)\bboks\b`), "box"},
		{regexp.MustCompile(`(?i)\b(?:botal|shishi)\b`), "bottle"},
		{regexp.MustCompile(`(?i)\bpa(?:i)?ket\b`), "packet"},
	}
	// "650 to strips", "40 mg for strips": two and four, misheard.
	misheardRe = regexp.MustCompile(`(?i)(\d\s*(?:mg|mcg|ml|gm?|iu|%)?)\s+(to|too|for)\s+(strips|boxes|packs|packets|bottles|tubes|patte)\b`)
	vitaminRe  = regexp.MustCompile(`(?i)\bvitamin[\s-]+([bdk])[\s-]*(\d{1,2}|one|two|three|five|six|seven|nine|twelve)\b`)
	gluedRe    = regexp.MustCompile(`(?i)\b([a-z]{3,})(\d{2,4})\b`)
)

// How amounts are said besides a number and a pack word.
var (
	thousandsRe = regexp.MustCompile(`(?i)\b(\d{1,3}(?:,\d{3})+)(\s*(?:mg|mcg|g|ml|iu|` + packWords + `)\b)`)
	dozenRe     = regexp.MustCompile(`(?i)\b(?:(half)(?:\s+a)?|(\d+|a|` + numberAlt + `))?\s*dozens?\b(?:\s+of\b)?(\s+(?:` + packWords + `)\b)?`)
	coupleRe    = regexp.MustCompile(`(?i)\b(?:a\s+)?couple(?:\s+of)?\s+(` + packWords + `)\b`)
	onePackRe   = regexp.MustCompile(`(?i)\b(?:an?|single)\s+(strip|pack|packet|box|bottle|tube|vial)\b`)
	quantityRe  = regexp.MustCompile(`(?i)\b(?:quantity|qty|times)\.?\s*(?:of|is)?\s+(\d+|` + numberAlt + `)\b`)
	countRe     = regexp.MustCompile(`(?i)\b(\d+)\s*(?:count|ct)\b`)
	correctedRe = regexp.MustCompile(`(?i)\b(\d+(?:\.\d+)?(?:\s*(?:mg|mcg|g|ml|iu|%))?)[\s,.]+(?:(?:no|oh|uh|wait|sorry|actually|rather|or|i|mean|meant|make|that|correction)[\s,.]+)*(?:sorry|actually|mean|meant|make that|correction|rather|wait)[\s,.]+(?:no[\s,.]+)?(\d+(?:\.\d+)?)\b`)
)

// "I am", "er," and "er I": AM and ER alone end medicine names ("Telma AM").
var smallTalkRe = regexp.MustCompile(`(?i)\b(?:i am|we are|er,|er (?:i|we|can|could|so|um|uh)\b)|^er\b`)

func amounts(s string) string {
	s = smallTalkRe.ReplaceAllString(s, " ")
	s = thousandsRe.ReplaceAllStringFunc(s, func(m string) string {
		sm := thousandsRe.FindStringSubmatch(m)
		return strings.ReplaceAll(sm[1], ",", "") + sm[2]
	})
	s = dozenRe.ReplaceAllStringFunc(s, func(m string) string {
		sm := dozenRe.FindStringSubmatch(m)
		n := 12
		if sm[1] != "" {
			n = 6
		} else if v, err := strconv.Atoi(sm[2]); err == nil {
			n = 12 * v
		} else if v := readNumbers([]string{strings.ToLower(sm[2])}); sm[2] != "" && !strings.EqualFold(sm[2], "a") && len(v) == 1 {
			n = 12 * v[0].value
		}
		if sm[3] == "" {
			return " x " + strconv.Itoa(n) + " "
		}
		return " " + strconv.Itoa(n) + sm[3]
	})
	s = coupleRe.ReplaceAllString(s, "2 $1")
	s = onePackRe.ReplaceAllString(s, "1 $1")
	s = quantityRe.ReplaceAllString(s, "x $1")
	return countRe.ReplaceAllString(s, "$1 tablets")
}

// corrections keeps the number a speaker settled on: "40, sorry, 80". The
// answer says so, and their own words stay in the request.
func corrections(s string) (string, bool) {
	if !correctedRe.MatchString(s) {
		return s, false
	}
	return correctedRe.ReplaceAllString(s, "$2"), true
}

var (
	endsRe       = regexp.MustCompile(`(?i)^\s*(?:[,.;?]|please\b|$)`)
	greetingRe   = regexp.MustCompile(`(?i)^\s*(?:(?:hi|high|hello|hey|dear sirs?|good (?:morning|afternoon|evening|day))\b(?:\s+there\b)?[\s,.!]*)+`)
	hyphenRe     = regexp.MustCompile(`(?i)([a-z]{3})-\s?(\d)`)
	digitCommaRe = regexp.MustCompile(`(?i)([a-z]{4}\s+[1-9]),\s*(\d+\s*(?:` + packWords + `)\b)`)
	commaDoseRe  = regexp.MustCompile(`(?i)([a-z]{3})[,.]\s+(\d+(?:\.\d+)?\s*(?:mg|milligram(?:me)?s?|mcg|micrograms?|grams?|iu|%))`)
)

// punctuation undoes what speech services add to a dictated list: a greeting,
// "ivermectin-40", and the comma of a short pause before the strength.
func punctuation(s string) string {
	if t := greetingRe.ReplaceAllString(s, ""); t != "" {
		s = t
	}
	return commaDoseRe.ReplaceAllString(hyphenRe.ReplaceAllString(s, "$1 $2"), "$1 $2")
}

// spokenText prepares a request, said or typed, for the free reader.
func spokenText(s string) string {
	s = accents.Replace(s)
	for _, u := range spokenUnits {
		s = u.re.ReplaceAllString(s, u.to)
	}
	s = vitamins(amounts(s))
	s = gluedRe.ReplaceAllStringFunc(s, func(m string) string {
		if strings.HasPrefix(strings.ToLower(m), "coq") {
			return m
		}
		return gluedRe.ReplaceAllString(m, "$1 $2")
	})
	s = spokenNumbers(s)
	return misheardRe.ReplaceAllStringFunc(s, func(m string) string {
		sm := misheardRe.FindStringSubmatch(m)
		n := "2"
		if strings.EqualFold(sm[2], "for") {
			n = "4"
		}
		return sm[1] + " " + n + " " + sm[3]
	})
}

// vitamins joins "vitamin d three" into "vitamin d3", but leaves "vitamin d
// three strips" alone.
func vitamins(s string) string {
	var b strings.Builder
	at := 0
	for _, loc := range vitaminRe.FindAllStringSubmatchIndex(s, -1) {
		if packAfterRe.MatchString(s[loc[1]:]) || unitAfterRe.MatchString(s[loc[1]:]) {
			continue
		}
		n := strings.ToLower(s[loc[4]:loc[5]])
		if v := smallNumbers[n] + teenNumbers[n]; v > 0 {
			n = strconv.Itoa(v)
		}
		b.WriteString(s[at:loc[3]] + n)
		at = loc[1]
	}
	return b.String() + s[at:]
}

type spokenNumber struct {
	value int
	unit  int // the last word's 1-19, when it could be a number of its own
}

// readNumbers reads a run of number words: "six fifty two" is 652, "twenty
// five" is 25, "one thousand two" is 1000 and 2.
func readNumbers(words []string) []spokenNumber {
	var out []spokenNumber
	at := func(i int) string {
		if i < len(words) {
			return words[i]
		}
		return ""
	}
	for i := 0; i < len(words); {
		n := spokenNumber{}
		small := smallNumbers[at(i)]
		tail := false // tens and units may follow
		switch {
		case scaleNumbers[at(i)] > 0:
			n.value, tail = scaleNumbers[at(i)], scaleNumbers[at(i)] == 100
			i++
		case small > 0 && scaleNumbers[at(i+1)] == 100:
			n.value, tail = small*100, true
			i += 2
		case small > 0 && tensNumbers[at(i+1)] > 10: // "six fifty"
			n.value, tail = small*100, true
			i++
		case small > 0:
			n.value = small
			i++
		case teenNumbers[at(i)] > 0:
			n.value = teenNumbers[at(i)]
			i++
			if scaleNumbers[at(i)] == 100 { // "fifteen hundred"
				n.value *= 100
				i++
			}
		default:
			tail = true
		}
		if tail {
			if v := tensNumbers[at(i)]; v > 0 {
				n.value += v
				i++
				if v == 10 && n.value > 100 {
					n.unit = v // "five hundred ten boxes" is 10 boxes of the 500
				}
				if u := smallNumbers[at(i)]; v > 10 && u > 0 && tensNumbers[at(i+1)] == 0 && scaleNumbers[at(i+1)] == 0 {
					n.value, n.unit = n.value+u, u
					i++
				}
			} else if v := teenNumbers[at(i)]; v > 0 {
				if n.value > 0 && v != 25 {
					n.unit = v
				}
				n.value += v
				i++
			} else if u := smallNumbers[at(i)]; u > 0 && tensNumbers[at(i+1)] == 0 && scaleNumbers[at(i+1)] == 0 {
				n.value, n.unit = n.value+u, u
				i++
			}
		}
		if n.value < 1000 && scaleNumbers[at(i)] == 1000 {
			n.value, n.unit = n.value*1000, 0
			i++
			if h := smallNumbers[at(i)]; h > 0 && scaleNumbers[at(i+1)] == 100 { // "two thousand five hundred"
				n.value += h * 100
				i += 2
			}
		}
		out = append(out, n)
	}
	return out
}

// spokenNumbers writes number words as digits where they are clearly a
// strength or a quantity: before a pack word or a unit, after "x", or right
// after a name ("pan forty"). "Do you have", "one touch" stay as they are.
func spokenNumbers(s string) string {
	s = scaleAndRe.ReplaceAllString(s, "$1 $2")
	var b strings.Builder
	at := 0
	for _, loc := range numberRunRe.FindAllStringIndex(s, -1) {
		before, after := s[:loc[0]], s[loc[1]:]
		words := strings.FieldsFunc(strings.ToLower(s[loc[0]:loc[1]]), func(r rune) bool { return r == ' ' || r == '-' || r == '\t' })
		ns := readNumbers(words)
		if len(ns) == 0 {
			continue
		}
		afterName := false
		if m := lastWordRe.FindStringSubmatch(before); m != nil {
			w := strings.ToLower(m[1])
			afterName = !fillerWords[w] || w == "sorry" || w == "actually" || w == "mean" || w == "meant" || w == "rather"
		}
		last := ns[len(ns)-1]
		next := nextWordRe.FindStringSubmatch(after)
		switch {
		case packAfterRe.MatchString(after):
			// "Pan forty five strips" is 5 strips of Pan 40, and "six fifty two
			// strips" is 2 of the 650. 25 and 625 are numbers people do say.
			if afterName && len(ns) == 1 && last.unit > 0 && last.value > 30 && last.value%100 != 25 {
				ns = []spokenNumber{{value: last.value - last.unit}, {value: last.unit}}
			}
		case unitAfterRe.MatchString(after), xBeforeRe.MatchString(before):
		case afterName && ns[0].value >= 10 && !(len(words) == 1 && looseNumbers[words[0]]):
		case afterName && len(words) == 1 && smallNumbers[words[0]] > 1 && !looseNumbers[words[0]] && endsRe.MatchString(after):
			// "Eliquis five, three boxes"
		case len(words) == 1 && startRe.MatchString(before) && ns[0].value <= 10 && words[0] != "one" && words[0] != "seven" &&
			words[0] != "do" && words[0] != "che" && words[0] != "das" && next != nil && !fillerWords[strings.ToLower(next[1])]:
			// "two Dolo and three Pan 40"
		default:
			continue
		}
		b.WriteString(s[at:loc[0]])
		for i, n := range ns {
			if i > 0 {
				b.WriteString(" ")
			}
			b.WriteString(strconv.Itoa(n.value))
		}
		at = loc[1]
	}
	return b.String() + s[at:]
}

// splitNames tells apart names said one after another ("crocin azithral pan
// 40"): speech has no commas, so the catalogue decides where a name ends. A
// run is split only when at least two names are found in it; the strength and
// quantity belong to the last one, next to which they were said.
func (s *Service) splitNames(ctx context.Context, businessID string, r *Reading) (*Reading, error) {
	items := []ReadItem{}
	for _, it := range r.Items {
		words := strings.Fields(it.Brand)
		if len(words) < 2 {
			items = append(items, it)
			continue
		}
		known := func(name string) (bool, error) {
			m, err := s.matchItem(ctx, businessID, ReadItem{Brand: name, Confidence: "high", either: true})
			return m.match == "brand" || m.match == "composition", err
		}
		if whole, err := known(it.Brand); err != nil {
			return nil, err
		} else if whole {
			it.sentence = false
			items = append(items, it)
			continue
		}
		var names []string
		found := 0
		unknown := false // the last of names is not in the catalogue
		for i := 0; i < len(words); {
			n := 0
			for l := min(3, len(words)-i); l > 0 && n == 0; l-- {
				ok, err := known(strings.Join(words[i:i+l], " "))
				if err != nil {
					return nil, err
				}
				if ok {
					n = l
				}
			}
			switch {
			case n > 0:
				names, found, unknown = append(names, strings.Join(words[i:i+n], " ")), found+1, false
				i += n
			case unknown:
				names[len(names)-1] += " " + words[i]
				i++
			default:
				names, unknown = append(names, words[i]), true
				i++
			}
		}
		if found < 2 {
			if !it.sentence {
				items = append(items, it)
			}
			continue
		}
		for i, name := range names {
			one := ReadItem{AsWritten: name, Brand: name, heard: name, Confidence: "high", either: true}
			if i == len(names)-1 {
				one.Strength, one.Quantity, one.Form, one.makerMark = it.Strength, it.Quantity, it.Form, it.makerMark
				one.AsWritten = strings.Join(strings.Fields(name+" "+it.Strength+" "+it.Quantity), " ")
			}
			items = append(items, one)
		}
	}
	r.Items = items
	if len(r.Items) == 0 && len(r.Questions) > 0 {
		r.Kind = "question"
	}
	return r, nil
}
