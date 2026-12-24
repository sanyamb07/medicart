package medai

import "strings"

// One substance, several official names: the US name (USAN), the
// international one (INN), older British and Indian spellings. Only names of
// the same substance belong here; a buyer who says "acetaminophen" sees the
// paracetamol products and still chooses. Never add a similar medicine.
var sameSubstance = [][]string{
	{"paracetamol", "acetaminophen"},
	{"salbutamol", "albuterol"},
	{"adrenaline", "epinephrine"},
	{"noradrenaline", "norepinephrine"},
	{"glibenclamide", "glyburide"},
	{"rifampicin", "rifampin"},
	{"pethidine", "meperidine"},
	{"ciclosporin", "cyclosporine", "cyclosporin"},
	{"furosemide", "frusemide"},
	{"lidocaine", "lignocaine"},
	{"aciclovir", "acyclovir"},
	{"valaciclovir", "valacyclovir"},
	{"amoxicillin", "amoxycillin"},
	{"cefalexin", "cephalexin"},
	{"estradiol", "oestradiol"},
	{"levothyroxine", "thyroxine"},
	{"torasemide", "torsemide"},
	{"mesalazine", "mesalamine"},
	{"hydroxycarbamide", "hydroxyurea"},
	{"glyceryl trinitrate", "nitroglycerin", "nitroglycerine"},
	{"beclometasone", "beclomethasone"},
	{"phytomenadione", "phytonadione"},
	{"colecalciferol", "cholecalciferol"},
	{"chlorphenamine", "chlorpheniramine"},
	{"clomifene", "clomiphene"},
	{"sulfasalazine", "sulphasalazine"},
	{"sulfamethoxazole", "sulphamethoxazole"},
	{"isoprenaline", "isoproterenol"},
	{"suxamethonium", "succinylcholine"},
	{"trihexyphenidyl", "benzhexol"},
	{"thiamazole", "methimazole"},
	{"menotropin", "menotrophin"},
	{"aluminium", "aluminum"},
	{"dicycloverine", "dicyclomine"},
	{"simeticone", "simethicone"},
	{"bromhexine", "bromohexine"},
}

// otherNames: the name with a word replaced by the substance's other
// official names.
func otherNames(name string) []string {
	n := " " + norm(name) + " "
	var out []string
	for _, group := range sameSubstance {
		for _, w := range group {
			if !strings.Contains(n, " "+w+" ") {
				continue
			}
			for _, o := range group {
				if o != w {
					out = append(out, strings.TrimSpace(strings.Replace(n, " "+w+" ", " "+o+" ", 1)))
				}
			}
		}
	}
	return out
}

// withoutFrenchEnding: "atorvastatine" and "amoxicilline" as English writes
// them. English names end in "e" too, so it is tried only when the name as
// written finds nothing.
func withoutFrenchEnding(name string) string {
	words := strings.Fields(norm(name))
	for i, w := range words {
		if len(w) > 6 && strings.HasSuffix(w, "e") {
			words[i] = w[:len(w)-1]
		}
	}
	return strings.Join(words, " ")
}

// accents writes Latin letters without their accents: "paracétamol".
var accents = strings.NewReplacer(
	"é", "e", "è", "e", "ê", "e", "ë", "e", "à", "a", "â", "a", "ä", "a", "á", "a", "ã", "a", "î", "i", "ï", "i", "í", "i",
	"ô", "o", "ö", "o", "ó", "o", "õ", "o", "ù", "u", "û", "u", "ü", "u", "ú", "u", "ç", "c", "ñ", "n", "œ", "oe",
	"É", "E", "È", "E", "Ê", "E", "À", "A", "Â", "A", "Î", "I", "Ô", "O", "Ù", "U", "Û", "U", "Ç", "C", "Œ", "Oe", "’", "'",
	"\u00a0", " ", "\u202f", " ",
)
