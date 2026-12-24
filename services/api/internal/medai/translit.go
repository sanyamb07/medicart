package medai

import "strings"

// Hindi speech recognition writes in Devanagari ("डोलो 650 दो पत्ते"). The
// catalogue is in Latin letters, so the free reader first writes Devanagari
// the way it sounds ("dolo 650 do patte"). Rough by design: brand names
// spoken in English mode match better, and matching stays strict either way.

var devConsonants = map[rune]string{
	'क': "k", 'ख': "kh", 'ग': "g", 'घ': "gh", 'ङ': "n", 'च': "ch", 'छ': "chh", 'ज': "j", 'झ': "jh", 'ञ': "n",
	'ट': "t", 'ठ': "th", 'ड': "d", 'ढ': "dh", 'ण': "n", 'त': "t", 'थ': "th", 'द': "d", 'ध': "dh", 'न': "n",
	'प': "p", 'फ': "ph", 'ब': "b", 'भ': "bh", 'म': "m", 'य': "y", 'र': "r", 'ल': "l", 'व': "v", 'श': "sh",
	'ष': "sh", 'स': "s", 'ह': "h",
}

// With a nukta (़) after them.
var devNukta = map[rune]string{'क': "q", 'ख': "kh", 'ग': "g", 'ज': "z", 'ड': "r", 'ढ': "rh", 'फ': "f"}

var devVowels = map[rune]string{
	'अ': "a", 'आ': "a", 'इ': "i", 'ई': "i", 'उ': "u", 'ऊ': "u", 'ए': "e", 'ऐ': "ai", 'ओ': "o", 'औ': "au", 'ऋ': "ri",
	'ऑ': "o", 'ऍ': "e",
}

// "ै" is written "a": in the English names people say here it is the a of
// "Pan" and "tablet" (पैन, टैबलेट).
var devSigns = map[rune]string{
	'ा': "a", 'ि': "i", 'ी': "i", 'ु': "u", 'ू': "u", 'े': "e", 'ै': "a", 'ो': "o", 'ौ': "au", 'ृ': "ri",
	'ॉ': "o", 'ॅ': "e",
}

const (
	devVirama = '्'
	devNuktaR = '़'
)

func isDevSign(r rune) bool { _, ok := devSigns[r]; return ok || r == devVirama }

// transliterate writes Devanagari letters in Latin; anything else is kept.
func transliterate(s string) string {
	rs := []rune(s)
	var b strings.Builder
	for i := 0; i < len(rs); i++ {
		r := rs[i]
		switch {
		case r >= '०' && r <= '९':
			b.WriteRune('0' + (r - '०'))
		case devConsonants[r] != "":
			c := devConsonants[r]
			if i+1 < len(rs) && rs[i+1] == devNuktaR {
				if n, ok := devNukta[r]; ok {
					c = n
				}
				i++
			}
			b.WriteString(c)
			next := rune(0)
			if i+1 < len(rs) {
				next = rs[i+1]
			}
			// The inherent "a": not before a vowel sign or virama, and not
			// at the end of a word ("पैन" is "pain", not "paina").
			if !isDevSign(next) && devConsonants[next] != "" {
				b.WriteString("a")
			}
		case devSigns[r] != "":
			b.WriteString(devSigns[r])
		case devVowels[r] != "":
			b.WriteString(devVowels[r])
		case r == 'ं' || r == 'ँ':
			b.WriteString("n")
		case r == 'ः':
			b.WriteString("h")
		case r == devVirama, r == devNuktaR:
		case r == '।':
			b.WriteString(", ")
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}

func hasDevanagari(s string) bool {
	for _, r := range s {
		if r >= 0x0900 && r <= 0x097F {
			return true
		}
	}
	return false
}
