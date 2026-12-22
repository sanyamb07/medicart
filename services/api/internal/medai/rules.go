package medai

import (
	"regexp"
	"strconv"
	"strings"
)

// The free reader: typed requests only, no AI model. It splits a list into
// items and picks out strength and quantity; the catalogue decides what each
// name is. It errs towards finding nothing rather than guessing.

var (
	splitRe = regexp.MustCompile(`(?i)\n|;|,|\+|\band\b|\bplus\b|\balso\b`)
	// "650 mg", "0.05%", "500mg/5ml", "40 iu"
	strengthRe = regexp.MustCompile(`(?i)\b(\d+(?:\.\d+)?\s*(?:mg|mcg|µg|g|gm|ml|iu|%)(?:\s*/\s*\d+(?:\.\d+)?\s*(?:mg|ml|g))?)`)
	// a bare number right after a word: "Dolo 650", "Pan 40" (not "Crocin 10 strips")
	bareStrengthRe = regexp.MustCompile(`(?i)\b[a-z][a-z-]+\s+(\d{2,4}(?:\.\d+)?)\b`)
	// "2 strips", "2 patte", "x 10", "qty 3", and "10 x" only at the end.
	// Strength is read first, so "Glycomet 500 x 3" is 3 of Glycomet 500.
	qtyRes = []*regexp.Regexp{
		regexp.MustCompile(`(?i)\b\d{1,4}\s*(?:` + packWords + `)\b`),
		regexp.MustCompile(`(?i)\bx\s*\d{1,3}\b`),
		regexp.MustCompile(`(?i)\bqty\.?\s*\d{1,3}\b`),
		regexp.MustCompile(`(?i)\b\d{1,3}\s*x\s*$`),
	}
	packAfterRe = regexp.MustCompile(`(?i)^\s*(?:` + packWords + `)\b`)
	// Number words a speech transcript (or a typist) may use before a pack word.
	numberWordRe  = regexp.MustCompile(`(?i)\b(` + numberWordAlt + `)\s+((?:` + packWords + `)\b)`)
	xNumberWordRe = regexp.MustCompile(`(?i)\bx\s+(` + numberWordAlt + `)\b`)
	formRe        = regexp.MustCompile(`(?i)\b(tablets?|tabs?|capsules?|caps?|syrup|suspension|injection|inj|cream|ointment|oint|gel|drops?|inhaler|spray|lotion|powder|sachets?)\b`)
	wordRe        = regexp.MustCompile(`[A-Za-z][A-Za-z-]*`)
)

// packWords: strips and packs (English and Hindi), boxes, single units.
const packWords = `strips?|patt[aei]|pattey|packs?|packets?|boxes|box|dabb[ae]|dibb[ae]|bottles?|tubes?|vials?|` +
	`units?|pcs|pieces|nos|tablets|tabs|capsules|caps|pills|goli|goliyan|goliyaan`

var numberWords = map[string]int{
	"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
	"eleven": 11, "twelve": 12, "fifteen": 15, "twenty": 20, "thirty": 30, "fifty": 50, "hundred": 100,
	"ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5, "chhe": 6, "che": 6, "saat": 7,
	"aath": 8, "nau": 9, "das": 10, "bees": 20, "pachas": 50, "sau": 100,
}

const numberWordAlt = `one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|fifty|hundred|` +
	`ek|do|teen|chaar|char|paanch|panch|chhe|che|saat|aath|nau|das|bees|pachas|sau`

// spokenNumbers turns "two strips" / "do patte" / "x five" into digits.
func spokenNumbers(s string) string {
	num := func(w string) string { return strconv.Itoa(numberWords[strings.ToLower(w)]) }
	s = numberWordRe.ReplaceAllStringFunc(s, func(m string) string {
		sm := numberWordRe.FindStringSubmatch(m)
		return num(sm[1]) + " " + sm[2]
	})
	return xNumberWordRe.ReplaceAllStringFunc(s, func(m string) string {
		return "x " + num(xNumberWordRe.FindStringSubmatch(m)[1])
	})
}

// splitRun splits a list with no commas, as speech recognition gives it
// ("dolo 650 2 strips pan 40 5 strips"): a new name word after an item that
// already has a name and a number starts the next item.
func splitRun(part string) []string {
	var out, cur []string
	hasName, hasNum := false, false
	for _, tok := range strings.Fields(part) {
		lt := strings.ToLower(strings.Trim(tok, ".!?"))
		isNum := lt != "" && lt[0] >= '0' && lt[0] <= '9'
		isWord := wordOnlyRe.MatchString(lt) && !fillerWords[lt] && !packAfterRe.MatchString(lt) && len(lt) > 1
		if isWord && hasName && hasNum {
			out = append(out, strings.Join(cur, " "))
			cur, hasName, hasNum = nil, false, false
		}
		cur = append(cur, tok)
		hasName = hasName || isWord
		hasNum = hasNum || isNum
	}
	if len(cur) > 0 {
		out = append(out, strings.Join(cur, " "))
	}
	return out
}

var wordOnlyRe = regexp.MustCompile(`^[a-z][a-z-]*$`)

// bareStrength finds "Dolo 650" but not the "10" of "Crocin 10 strips".
func bareStrength(s string) (string, bool) {
	for _, loc := range bareStrengthRe.FindAllStringSubmatchIndex(s, -1) {
		if !packAfterRe.MatchString(s[loc[3]:]) {
			return s[loc[2]:loc[3]], true
		}
	}
	return "", false
}

// Words that are about the request, not part of a product name.
var fillerWords = map[string]bool{}

func init() {
	for _, w := range strings.Fields(`i im i'm we need want would like please pls kindly send give get me us a an the of for some
		do does you u have has is are any available availability stock in can could find search looking look order buy
		price prices cost costs rate rates mrp how much many what which when where whether today tomorrow deliver delivery
		delivered shipping ship quote quotation hi hello hey thanks thank ok okay medicine medicines tablet tablets tab tabs
		capsule capsules cap caps strip strips box boxes pack packs packet packets bottle bottles unit units pcs pieces nos no
		syrup suspension injection inj cream ointment oint gel drop drops inhaler spray lotion powder sachet sachets
		mg mcg g gm ml iu x qty also all my this these that those it them on with from by to or if be will there
		prescription prescriptions rx doctor brand generic same similar take taking taken side effect effects alcohol safe
		dose doses dosage interaction interactions pregnant pregnancy breastfeeding instead substitute alternative replace
		times time day days daily often long kids kid child children used use treat cure symptom symptoms allergy allergic
		whole full complete everything got patta patte patti pattey dabba dabbe dibba dibbe goli goliyan goliyaan chahiye
		chaiye chahie chahiyen aur bhi ka ki ke hai hain mujhe hume humein dena dijiye bhejo bhejiye bhej lena wala wali wale
		kripya please pill pills`) {
		fillerWords[w] = true
	}
}

// Questions the free reader recognises. Clinical first: anything about
// doses, effects or switching is referred, never answered.
var questionWords = []struct {
	topic string
	words []string
}{
	{"clinical", []string{"dose", "dosage", "side effect", "side-effect", "interaction", "can i take", "should i take", "safe", "pregnan",
		"breastfeed", "instead of", "substitute", "alternative", "replace", "how many times", "how often", "with alcohol", "overdose",
		"symptom", "treat", "cure", "what is it for", "used for", "allerg", "child", "kids"}},
	{"price", []string{"price", "cost", "rate", "mrp", "how much", "discount", "cheap"}},
	{"availability", []string{"available", "availability", "in stock", "stock", "do you have", "have you got"}},
	{"delivery", []string{"deliver", "delivery", "shipping", "ship", "today", "tomorrow", "how long", "courier"}},
	{"complete_prescription", []string{"whole prescription", "full prescription", "complete prescription", "all medicines", "all the medicines", "everything on"}},
}

func readWithRules(text string) *Reading {
	r := &Reading{Kind: "request", Questions: []string{}, Items: []ReadItem{}}
	if hasDevanagari(text) {
		text = transliterate(text)
	}
	lower := strings.ToLower(text)
	for _, q := range questionWords {
		for _, w := range q.words {
			if strings.Contains(lower, w) {
				r.Questions = append(r.Questions, q.topic)
				break
			}
		}
	}
	var segs []string
	for _, part := range splitRe.Split(spokenNumbers(text), -1) {
		segs = append(segs, splitRun(part)...)
	}
	for _, seg := range segs {
		seg = strings.TrimSpace(seg)
		if seg == "" {
			continue
		}
		it := ReadItem{AsWritten: seg, Confidence: "high", either: true}
		rest := seg
		if m := strengthRe.FindStringSubmatch(rest); m != nil {
			it.Strength = strings.TrimSpace(m[1])
			rest = strings.Replace(rest, m[1], " ", 1)
		} else if v, ok := bareStrength(rest); ok {
			it.Strength = v
			rest = strings.Replace(rest, v, " ", 1)
		}
		for _, re := range qtyRes {
			if m := re.FindString(rest); m != "" {
				it.Quantity = strings.TrimSpace(m)
				rest = strings.Replace(rest, m, " ", 1)
				break
			}
		}
		if m := formRe.FindString(rest); m != "" {
			it.Form = strings.ToLower(m)
		}
		var name []string
		for _, w := range wordRe.FindAllString(rest, -1) {
			if lw := strings.ToLower(w); !fillerWords[lw] && len(lw) > 1 {
				name = append(name, w)
			}
		}
		if len(name) == 0 || len(name) > 5 { // nothing left, or a sentence rather than a product
			continue
		}
		it.Brand = strings.Join(name, " ")
		r.Items = append(r.Items, it)
	}
	if len(r.Items) == 0 && len(r.Questions) > 0 {
		r.Kind = "question"
	}
	return r
}
