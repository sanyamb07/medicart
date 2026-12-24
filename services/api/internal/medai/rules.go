package medai

import (
	"regexp"
	"strings"
)

// The free reader: typed requests only, no AI model. It splits a list into
// items and picks out strength and quantity; the catalogue decides what each
// name is. It errs towards finding nothing rather than guessing.

var (
	splitRe = regexp.MustCompile(`(?i)\n|;|,|\+|\band\b|\bplus\b|\balso\b|\bcomma\b|\bnext\b|\bthen\b|\bfull stop\b|\baur\b|\bphir\b`)
	// "650 mg", "0.05%", "500mg/5ml", "40 iu"
	strengthRe = regexp.MustCompile(`(?i)\b(\d+(?:\.\d+)?\s*(?:mg|mcg|µg|g|gm|ml|iu|%)(?:\s*/\s*\d+(?:\.\d+)?\s*(?:mg|ml|g))?)`)
	// a bare number right after a word: "Dolo 650", "Pan 40" (not "Crocin 10 strips")
	bareStrengthRe = regexp.MustCompile(`(?i)\b(?:[a-z][a-z-]+|[a-wyz]\d{0,2})\s+(\d{2,4}(?:\.\d+)?)\b`)
	// "2 strips", "2 patte", "x 10", "qty 3", and "10 x" only at the end.
	// Strength is read first, so "Glycomet 500 x 3" is 3 of Glycomet 500.
	qtyRes = []*regexp.Regexp{
		regexp.MustCompile(`(?i)\b\d{1,6}\s*(?:` + packWords + `)\b`),
		regexp.MustCompile(`(?i)\bx\s*\d{1,5}\b`),
		regexp.MustCompile(`(?i)\bqty\.?\s*\d{1,3}\b`),
		regexp.MustCompile(`(?i)\b\d{1,3}\s*x\s*$`),
		regexp.MustCompile(`(?i)^\s*[1-689]\s`), // "2 Dolo 650"; 7 Seas is a brand
	}
	digitAfterRe = regexp.MustCompile(`(?i)\b([a-z][a-z-]{3,})\s+([1-9])\b`)
	packAfterRe  = regexp.MustCompile(`(?i)^\s*(?:` + packWords + `)\b`)
	formRe       = regexp.MustCompile(`(?i)\b(tablets?|tabs?|capsules?|caps?|syrup|suspension|injection|inj|cream|ointment|oint|gel|drops?|inhaler|spray|lotion|powder|sachets?)\b`)
	wordRe       = regexp.MustCompile(`\b[A-Za-z]\d{1,2}\b|[A-Za-z][A-Za-z-]*`) // "B12" is one word
)

// packWords: strips and packs (English and Hindi), boxes, single units.
const packWords = `strips?|patt[aei]|pattey|packs?|packets?|boxes|box|dabb[ae]|dibb[ae]|bottles?|tubes?|vials?|` +
	`units?|pcs|pieces|nos|tablets|tabs|capsules|caps|pills|goli|goliyan|goliyaan`

// splitRun splits a list with no commas, as speech recognition gives it
// ("dolo 650 2 strips pan 40 5 strips"): a new name word after an item that
// already has a name and a number starts the next item. When quantities are
// said first ("2 strips dolo 650 5 strips pan 40"), the last one goes along.
func splitRun(part string) []string {
	var out, cur []string
	hasName, qtyFirst := false, false
	lastNum, nums := 0, 0 // where the last number is in cur; how many since the name
	for _, tok := range strings.Fields(part) {
		lt := strings.ToLower(strings.Trim(tok, ".!?"))
		isNum := lt != "" && lt[0] >= '0' && lt[0] <= '9'
		isWord := wordOnlyRe.MatchString(lt) && !fillerWords[lt] && !packAfterRe.MatchString(lt) && len(lt) > 1
		if isWord && hasName && nums > 0 {
			var next []string
			if qtyFirst && (nums > 1 || nums == 1 && lastNum+1 < len(cur) && packAfterRe.MatchString(cur[lastNum+1])) {
				cur, next = cur[:lastNum], append(next, cur[lastNum:]...)
			}
			out = append(out, strings.Join(cur, " "))
			cur, hasName, qtyFirst, nums = next, false, len(next) > 0, 0
		}
		if isNum {
			qtyFirst = qtyFirst || !hasName
			lastNum = len(cur)
			if hasName {
				nums++
			}
		}
		cur = append(cur, tok)
		hasName = hasName || isWord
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
		chaiye chahie chahiyen aur bhi ha han each ko ham hum humko mujhko ka ki ke hai hain mujhe hume humein dena dijiye bhejo bhejiye bhej lena wala wali wale
		kripya please pill pills um uh erm hmm well yeah yes so we'd we're i'd i'll sorry actually wait mean meant correction rather
		require requires required interested supply source sourcing bulk wholesale couple dozen count quantity urgently asap
		milligram milligrams strength strengths each`) {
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

// maxSpokenNames: more words than this in a row are talk, not a list.
const maxSpokenNames = 12

// nameWords keeps the words that can be part of a product's name. A single
// letter counts right after a name: "Pan D" is not Pan, nor "Vitamin C" Vitamin.
func nameWords(s string) []string {
	var name []string
	end := -1
	for _, loc := range wordRe.FindAllStringIndex(s, -1) {
		w := s[loc[0]:loc[1]]
		lw := strings.ToLower(w)
		switch {
		case len(lw) == 1:
			next := end >= 0 && strings.TrimSpace(s[end:loc[0]]) == "" && len(name[len(name)-1]) > 1
			vitamin := next && strings.EqualFold(name[len(name)-1], "vitamin")
			if next && (vitamin || !strings.Contains("aisxgmu", lw)) {
				name = append(name, w)
			}
			end = -1
		case fillerWords[lw]:
			end = -1
		default:
			name = append(name, w)
			end = loc[1]
		}
	}
	return name
}

// readWithRules reads one product name per item.
func readWithRules(text string) *Reading {
	r := readSpoken(text)
	items := r.Items[:0]
	for _, it := range r.Items {
		if !it.sentence {
			items = append(items, it)
		}
	}
	r.Items = items
	if len(r.Items) == 0 && len(r.Questions) > 0 {
		r.Kind = "question"
	}
	return r
}

// readSpoken also keeps long runs of names, marked as such: the caller looks
// for the names in the catalogue (splitNames).
func readSpoken(text string) *Reading {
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
	for _, part := range splitRe.Split(spokenText(text), -1) {
		segs = append(segs, splitRun(part)...)
	}
	afterItem := false // the segment before this one was an item
	for _, seg := range segs {
		seg = strings.TrimSpace(seg)
		if seg == "" {
			continue
		}
		it := ReadItem{AsWritten: seg, Confidence: "high", either: true}
		rest := seg
		if m := makerMarkRe.FindString(rest); m != "" {
			it.makerMark = m
			rest = strings.Replace(rest, m, " ", 1)
		}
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
		// "ten boxes of Eliquis 5": the amount is known, so the 5 is the strength.
		if it.Strength == "" && packAnyRe.MatchString(it.Quantity) {
			if m := digitAfterRe.FindStringSubmatch(rest); m != nil && !fillerWords[strings.ToLower(m[1])] {
				it.Strength = m[2]
				rest = strings.Replace(rest, m[0], m[1]+" ", 1)
			}
		}
		if m := formRe.FindString(rest); m != "" {
			it.Form = strings.ToLower(m)
		}
		name := nameWords(rest)
		if len(name) == 0 {
			// "Dolo 650, 2 strips": a quantity on its own is for the item before it.
			if n := len(r.Items); afterItem && it.Quantity != "" && it.Strength == "" && r.Items[n-1].Quantity == "" {
				r.Items[n-1].Quantity = it.Quantity
				r.Items[n-1].AsWritten += ", " + seg
			}
			afterItem = false
			continue
		}
		it.sentence = len(name) > 5 // a sentence rather than a product, or several names said in a row
		if len(name) > maxSpokenNames {
			afterItem = false
			continue
		}
		it.Brand, it.heard = strings.Join(name, " "), heardWords(rest)
		r.Items = append(r.Items, it)
		afterItem = true
	}
	if len(r.Items) == 0 && len(r.Questions) > 0 {
		r.Kind = "question"
	}
	return r
}
