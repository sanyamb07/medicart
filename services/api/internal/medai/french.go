package medai

import (
	"regexp"
	"strconv"
	"strings"
)

// French requests ("je voudrais deux boîtes de paracétamol 500 milligrammes de
// chez Pfizer") are put into the words the free reader knows. Names are left
// alone. To add a language: one more file like this and a case in translate.

var frenchWords = map[string]string{
	"boite": "box", "boites": "boxes", "plaquette": "strip", "plaquettes": "strips", "comprime": "tablet", "comprimes": "tablets",
	"gelule": "capsule", "gelules": "capsules", "flacon": "bottle", "flacons": "bottles", "tube": "tube", "tubes": "tubes",
	"paquet": "packet", "paquets": "packets", "ampoule": "vial", "ampoules": "vials", "unites": "units", "unite": "unit",
	"sirop": "syrup", "creme": "cream", "pommade": "ointment", "gouttes": "drops", "injectable": "injection",
	"milligramme": "mg", "milligrammes": "mg", "microgramme": "mcg", "microgrammes": "mcg", "millilitre": "ml", "millilitres": "ml",
	"gramme": "g", "grammes": "g", "et": ",", "puis": ",", "aussi": ",", "virgule": ",", "avec": ",",
	"douzaine": "dozen", "quantite": "quantity", "chez": "from", "laboratoire": "from", "laboratoires": "from",
}

var frenchFiller = map[string]bool{}

// Words that tell French from English when the language is not known.
var frenchSigns = map[string]bool{}

func init() {
	for _, w := range strings.Fields(`je j ai voudrais veux aimerais voulons nous avons besoin cherche cherchons commander acheter il me faut pour
		de du des d la le les l au aux s vous plait svp merci bonjour bonsoir est ce que avez en stock medicament medicaments un une dose dosage
		disponible prix devis demande faire recevoir obtenir envoyer moi votre vos sont est qui`) {
		frenchFiller[w] = true
	}
	for _, w := range strings.Fields(`je voudrais voudrions besoin boite boites plaquette plaquettes comprimes comprime gelules flacon flacons milligrammes
		cherche faut deux quatre cinq sept huit dix vingt trente quarante cinquante soixante plait bonjour avez avons des aimerais`) {
		frenchSigns[w] = true
	}
}

var frenchNumbers = map[string]int{
	"un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4, "cinq": 5, "six": 6, "sept": 7, "huit": 8, "neuf": 9, "dix": 10,
	"onze": 11, "douze": 12, "treize": 13, "quatorze": 14, "quinze": 15, "seize": 16, "vingt": 20, "vingts": 20, "trente": 30,
	"quarante": 40, "cinquante": 50, "soixante": 60, "cent": 100, "cents": 100, "mille": 1000,
}

var frenchTokenRe = regexp.MustCompile(`[A-Za-z]+|\d+(?:[.,]\d+)?|[^\sA-Za-z\d]`)

func looksFrench(s string) bool {
	n := 0
	seen := map[string]bool{}
	for _, w := range strings.Fields(norm(accents.Replace(s))) {
		if frenchSigns[w] && !seen[w] {
			seen[w] = true
			n++
		}
	}
	return n >= 2
}

// fromFrench rewrites a French request for the free reader.
func fromFrench(s string) string {
	toks := frenchTokenRe.FindAllString(accents.Replace(s), -1)
	var out []string
	for i := 0; i < len(toks); {
		w := strings.ToLower(toks[i])
		if _, ok := frenchNumbers[w]; ok {
			j := i
			var run []string
			for j < len(toks) {
				t := strings.ToLower(toks[j])
				if _, ok := frenchNumbers[t]; !ok && !(t == "-" && j > i) && !(t == "et" && j+1 < len(toks) && (strings.EqualFold(toks[j+1], "un") || strings.EqualFold(toks[j+1], "onze"))) {
					break
				}
				if t != "-" && t != "et" {
					run = append(run, t)
				}
				j++
			}
			pack := j < len(toks) && packAfterRe.MatchString(frenchWords[strings.ToLower(toks[j])])
			if len(run) == 1 && (run[0] == "un" || run[0] == "une") && !pack {
				i = j // "un médicament"
				continue
			}
			for _, n := range frenchRun(run, pack && len(out) > 0) {
				out = append(out, strconv.Itoa(n))
			}
			i = j
			continue
		}
		switch to, ok := frenchWords[w]; {
		case ok:
			out = append(out, to)
		case w == "par" && i+1 < len(toks): // "par Pfizer"
			out = append(out, "by")
		case frenchFiller[w], w == "'":
		default:
			out = append(out, toks[i])
		}
		i++
	}
	return strings.ReplaceAll(strings.Join(out, " "), " ,", ",")
}

// frenchRun reads number words; before a pack word a last 1-9 after a round
// number is the quantity ("cinq cents deux boîtes": 500, 2 boxes).
func frenchRun(run []string, packNext bool) []int {
	total, cur, last := 0, 0, 0
	for _, w := range run {
		v := frenchNumbers[w]
		switch {
		case v == 1000:
			total, cur = (total+max(cur, 1))*1000, 0
		case v == 100:
			cur = max(cur%10, 1)*100 + cur/10*10
		case v == 20 && cur%10 == 4: // quatre-vingts
			cur += 76
		default:
			cur += v
		}
		last = v
	}
	n := total + cur
	if packNext && last < 10 && n > 30 && n != last && n%100 != 25 {
		return []int{n - last, last}
	}
	return []int{n}
}
