package enrichment

import (
	_ "embed"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"unicode"
)

// The guides are plain-language general information written for this shop, one
// entry per ingredient on top of one entry per drug class. They hold no
// dosage, and have not been reviewed by a pharmacist: the page says so.
// They are composed per product at read time and never stored.

//go:embed guides/classes.txt
var classData string

//go:embed guides/ingredients.txt
var ingredientData string

//go:embed guides/uses.txt
var useData string

// GuideUse is one condition the medicine is used for, and how it helps.
type GuideUse struct {
	Title string `json:"title"`
	Text  string `json:"text"`
}

// GuideSafety is one row of the safety advice.
type GuideSafety struct {
	Topic string `json:"topic"` // alcohol, pregnancy, breastfeeding, driving, kidney, liver
	Level string `json:"level"` // safe, caution, consult, unsafe
	Text  string `json:"text"`
}

type GuideInteraction struct {
	With     string `json:"with"`
	Severity string `json:"severity"` // severe, moderate, minor
	Text     string `json:"text"`
}

type GuideMechanism struct {
	Ingredient string `json:"ingredient"`
	Text       string `json:"text"`
}

// Guide is the patient-friendly page content for one product.
type Guide struct {
	Intro        []string           `json:"intro"`
	Uses         []GuideUse         `json:"uses"`
	SideEffects  []string           `json:"sideEffects"`
	HowToUse     string             `json:"howToUse"`
	HowItWorks   []GuideMechanism   `json:"howItWorks"`
	Safety       []GuideSafety      `json:"safety"`
	Warnings     []string           `json:"warnings"`
	Tips         []string           `json:"tips"`
	Interactions []GuideInteraction `json:"interactions"`
	// Lifestyle holds the food and drink interactions, alcohol included.
	Lifestyle []GuideInteraction `json:"lifestyle"`
	// NotCovered names listed ingredients this guide says nothing about.
	NotCovered []string `json:"notCovered"`
}

type guideEntry struct {
	class, label, how, use string
	uses, side, warn, tips []string
	safety                 map[string]string // topic key -> "U reason"
	ix                     []GuideInteraction
	noSafety               bool
}

// guideCombo describes a mix of ingredients. With no class it only says what
// the mix is used for; the ingredients keep their own entries.
type guideCombo struct {
	keys  []string
	route string // route code, or empty for any
	entry guideEntry
}

var guideTopics = []struct{ key, name string }{
	{"alc", "alcohol"}, {"preg", "pregnancy"}, {"bf", "breastfeeding"}, {"drive", "driving"}, {"kid", "kidney"}, {"liv", "liver"},
}

var levelNames = map[byte]string{'S': "safe", 'D': "consult", 'C': "caution", 'U': "unsafe"}
var levelRank = map[byte]int{'S': 0, 'D': 1, 'C': 2, 'U': 3}

// defaultReason is shown when the entry gives a level but no reason.
var defaultReason = map[string]string{
	"alcS": "No interaction with alcohol is known. Drinking less is still healthier.", "alcC": "Drink as little as possible, and ask your doctor.",
	"alcD": "Ask your doctor whether you can drink alcohol.", "alcU": "Do not drink alcohol: it can make side effects worse.",
	"pregS": "It is generally considered safe in pregnancy, but ask your doctor first.", "pregC": "Use it in pregnancy only if your doctor advises it.",
	"pregD": "Tell your doctor if you are or may be pregnant. They will weigh the benefit against the risk.", "pregU": "Do not use it in pregnancy: it may harm the baby. Talk to your doctor.",
	"bfS": "It is generally considered safe while breastfeeding, but ask your doctor first.", "bfC": "Use it while breastfeeding only if your doctor advises it.",
	"bfD": "Ask your doctor before you breastfeed while using it.", "bfU": "Do not use it while breastfeeding unless your doctor advises it.",
	"driveS": "It does not usually affect driving.", "driveC": "See how it affects you before you drive.",
	"driveD": "Ask your doctor whether you can drive.", "driveU": "Do not drive while you use it.",
	"kidS": "No special risk is known for most people with kidney disease. Tell your doctor if you have it.", "kidC": "Tell your doctor if you have kidney disease. Your dose or check-ups may need to change.",
	"kidD": "Ask your doctor if you have kidney disease.", "kidU": "Do not use it in severe kidney disease unless your doctor advises it.",
	"livS": "No special risk is known for most people with liver disease. Tell your doctor if you have it.", "livC": "Tell your doctor if you have liver disease. Your dose or check-ups may need to change.",
	"livD": "Ask your doctor if you have liver disease.", "livU": "Do not use it in severe liver disease unless your doctor advises it.",
}

// mergedClass names the class that describes a mix of two classes better
// than either does, such as a steroid cream with an antifungal.
var mergedClass = []struct {
	a    string
	b    []string
	into string
}{
	{"steroidcream", []string{"antifungalcream", "skinantibiotic"}, "steroidcombo"},
	{"eyesteroid", []string{"eyeantibiotic"}, "eyecombo"},
	{"inhaledsteroid", []string{"bronchodilator"}, "inhcombo"},
}

var (
	guideClasses     = map[string]guideEntry{}
	guideIngredients = map[string]guideEntry{}
	guideAlias       = map[string]string{}
	guideCombos      []guideCombo
	guideUses        = map[string]string{}
	foodRe           = regexp.MustCompile(`(?i)\b(juice|milk|food|grapefruit)\b`)
	routeCode        = map[string]string{"ORAL": "or", "TOPICAL": "to", "OPHTHALMIC": "op", "INJECTION": "in", "INHALATION": "in", "ANY": "an"}
)

func init() {
	if err := loadGuides(); err != nil {
		panic("enrichment guides: " + err.Error()) // embedded data: caught by the tests
	}
}

func splitList(s string) []string {
	var out []string
	for _, v := range strings.Split(s, ";") {
		if v = strings.TrimSpace(v); v != "" && v != "-" {
			out = append(out, v)
		}
	}
	return out
}

func one(s string) []string {
	if s == "" || s == "-" {
		return nil
	}
	return []string{s}
}

func parseInteraction(s, sep string) (GuideInteraction, error) {
	head, text, ok := strings.Cut(s, sep)
	with, sev, ok2 := strings.Cut(head, " = ")
	sev = strings.ToLower(strings.TrimSpace(sev))
	if !ok || !ok2 || (sev != "severe" && sev != "moderate" && sev != "minor") {
		return GuideInteraction{}, fmt.Errorf("bad interaction %q", s)
	}
	return GuideInteraction{With: strings.TrimSpace(with), Severity: sev, Text: strings.TrimSpace(text)}, nil
}

func (e *guideEntry) set(field, v, ixSep string) error {
	v = strings.TrimSpace(v)
	switch field {
	case "label":
		e.label = v
	case "how":
		e.how = v
	case "use":
		e.use = v
	case "side":
		e.side = splitList(v)
	case "warn":
		e.warn = one(v)
	case "tip", "tip+":
		e.tips = append(e.tips[:len(e.tips):len(e.tips)], one(v)...)
	case "tip:":
		e.tips = one(v)
	case "ix", "ix+":
		if field == "ix" && ixSep == " ! " {
			e.ix = nil
		}
		if v == "-" {
			return nil
		}
		i, err := parseInteraction(v, ixSep)
		if err != nil {
			return err
		}
		e.ix = append(e.ix[:len(e.ix):len(e.ix)], i)
	case "nosafety":
		e.noSafety = true
	case "alc", "preg", "bf", "drive", "kid", "liv":
		if v == "" || levelNames[v[0]] == "" || (len(v) > 1 && v[1] != ' ') {
			return fmt.Errorf("bad safety level %s=%q", field, v)
		}
		e.safety[field] = v
	default:
		return fmt.Errorf("unknown field %q", field)
	}
	return nil
}

func loadGuides() error {
	for _, l := range strings.Split(useData, "\n") {
		if t, d, ok := strings.Cut(l, " | "); ok {
			guideUses[t] = d
		}
	}
	for _, block := range strings.Split("\n"+classData, "\n# ")[1:] {
		lines := strings.Split(block, "\n")
		name, label, ok := strings.Cut(lines[0], " | ")
		if !ok {
			return fmt.Errorf("class heading %q", lines[0])
		}
		e := guideEntry{class: name, label: label, safety: map[string]string{}}
		for _, l := range lines[1:] {
			if strings.TrimSpace(l) == "" {
				continue
			}
			f, v, ok := strings.Cut(l, ": ")
			if !ok {
				return fmt.Errorf("class %s: %q", name, l)
			}
			if err := e.set(f, v, " | "); err != nil {
				return fmt.Errorf("class %s: %w", name, err)
			}
		}
		if e.how == "" || e.use == "" || (!e.noSafety && len(e.safety) != len(guideTopics)) {
			return fmt.Errorf("class %s is incomplete", name)
		}
		guideClasses[name] = e
	}
	for _, l := range strings.Split(ingredientData, "\n") {
		if l == "" || l[0] == '#' {
			continue
		}
		f := strings.Split(l, "|")
		if len(f) == 1 {
			from, to, ok := strings.Cut(l, "=")
			if !ok {
				return fmt.Errorf("line %q", l)
			}
			if strings.Contains(from, "+") {
				keys, route, _ := strings.Cut(from, "@")
				tk, tr, _ := strings.Cut(to, "@")
				found := false
				for _, c := range guideCombos {
					if strings.Join(c.keys, "+") == tk && c.route == tr {
						guideCombos, found = append(guideCombos, guideCombo{strings.Split(keys, "+"), route, c.entry}), true
						break
					}
				}
				if !found {
					return fmt.Errorf("combination %q is not defined above %q", to, from)
				}
				continue
			}
			guideAlias[from] = to
			continue
		}
		if len(f) < 3 {
			return fmt.Errorf("line %q", l)
		}
		combo := strings.Contains(f[0], "+")
		base, ok := guideClasses[f[1]]
		if !ok && !(combo && f[1] == "") {
			return fmt.Errorf("%s: unknown class %q", f[0], f[1])
		}
		e := base
		e.safety = map[string]string{}
		for k, v := range base.safety {
			e.safety[k] = v
		}
		e.uses = splitList(f[2])
		for _, u := range e.uses {
			if guideUses[u] == "" {
				return fmt.Errorf("%s: unknown use %q", f[0], u)
			}
		}
		if len(f) > 3 {
			for _, o := range strings.Split(f[3], ";;") {
				k, v, ok := strings.Cut(o, "=")
				if !ok {
					return fmt.Errorf("%s: override %q", f[0], o)
				}
				if err := e.set(k, v, " ! "); err != nil {
					return fmt.Errorf("%s: %w", f[0], err)
				}
			}
		}
		if combo {
			keys, route, _ := strings.Cut(f[0], "@")
			guideCombos = append(guideCombos, guideCombo{strings.Split(keys, "+"), route, e})
			continue
		}
		guideIngredients[f[0]] = e
	}
	for from, to := range guideAlias {
		if _, ok := guideIngredients[to]; !ok {
			return fmt.Errorf("alias %s points to %q, which has no entry", from, to)
		}
	}
	return nil
}

// guideFor finds the entry for one ingredient. codes lists the route codes to
// try, most specific first. An entry written for another route (a tablet's
// text for a cream) is not used.
func guideFor(key, route string, codes []string) (guideEntry, bool) {
	names := []string{key}
	if a, ok := guideAlias[key]; ok {
		names = append(names, a)
	}
	for _, code := range codes {
		for _, n := range names {
			k := n + "@" + code
			if a, ok := guideAlias[k]; ok {
				k = a
			}
			if e, ok := guideIngredients[k]; ok {
				return e, true // written for this route
			}
		}
	}
	for _, n := range names {
		if e, ok := guideIngredients[n]; ok {
			return e, routeFits(e, route)
		}
	}
	return guideEntry{}, false
}

var (
	percentRe = regexp.MustCompile(`\d\s*%|\bF/S\b`)
	injRe     = regexp.MustCompile(`\d*INJ\b|/[\d.]*\s*ML\b|\b1ML\b`)
	suppoRe   = regexp.MustCompile(`SUPPO`)
	jellyRe   = regexp.MustCompile(`JELLY|SHOT GEL`)
)

const jellyUse = "This is an oral jelly: squeeze the contents into your mouth and swallow before planned sexual activity, as your doctor advised."

// guideRoute works out how a product is used. The price list calls some
// lotions, injections and suppositories tablets, so the name wins over the
// form when it says otherwise.
func guideRoute(name, generic, form string) (route string, codes []string) {
	up := strings.ToUpper(name + " ")
	switch form {
	case "TABLET", "CAPSULE", "OTHER", "":
		switch {
		case suppoRe.MatchString(up):
			return "ANY", []string{"su"}
		case strings.Contains(up, "PASTE"): // oral paste: the percentage is not a skin strength
		case percentRe.MatchString(up), strings.Contains(strings.ToUpper(generic), "TOPICAL"),
			strings.Contains(strings.ToUpper(generic), "MINOXIDIL") && strings.Contains(up, "60ML"):
			return "TOPICAL", []string{"to"}
		case injRe.MatchString(up):
			return "INJECTION", []string{"in"}
		}
	}
	route = routeGroup(form, name)
	codes = []string{routeCode[route]}
	if form == "SPRAY" {
		codes = []string{"sp", "an"}
	}
	if form == "DROPS" && route == "ANY" {
		codes = []string{"ea", "an"}
	}
	return route, codes
}

// usedAs reads from the entry's own directions how the medicine is applied.
func usedAs(e guideEntry) string {
	l := strings.ToLower(e.use)
	has := func(ss ...string) bool {
		for _, s := range ss {
			if strings.Contains(l, s) {
				return true
			}
		}
		return false
	}
	switch {
	case strings.HasPrefix(e.class, "eye"), has("the eye", "the drops"):
		return "OPHTHALMIC"
	case strings.HasPrefix(l, "take"), strings.HasPrefix(l, "swallow"), has("take it", "sachet", "chew"):
		return "ORAL"
	case has("apply", "massage", "external use"):
		return "TOPICAL"
	}
	return "" // works for any route
}

func routeFits(e guideEntry, route string) bool {
	as := usedAs(e)
	switch route {
	case "TOPICAL", "OPHTHALMIC":
		return as == "" || as == route
	case "ORAL", "INJECTION", "INHALATION":
		return as == "" || as == "ORAL" // injections get their own directions
	}
	return true
}

func titleWords(s string) string {
	w := strings.Fields(s)
	for i := range w {
		r := []rune(strings.ToLower(w[i]))
		r[0] = unicode.ToUpper(r[0])
		w[i] = string(r)
	}
	return strings.Join(w, " ")
}

// shownAs gives the name people in India know, where the lookup key is the
// American name or has lost its salt.
var shownAs = map[string]string{
	"ACETAMINOPHEN": "Paracetamol", "EPINEPHRINE": "Adrenaline", "ALBUTEROL": "Salbutamol", "LEVALBUTEROL": "Levosalbutamol",
	"LIDOCAINE": "Lignocaine (Lidocaine)", "MESALAMINE": "Mesalazine", "CHOLECALCIFEROL": "Vitamin D3 (Cholecalciferol)",
	"CHLORIDE": "Sodium Chloride", "BICARBONATE": "Sodium Bicarbonate", "GLUCONATE": "Calcium Gluconate", "CARBONATE": "Calcium Carbonate",
	"DOBESILATE": "Calcium Dobesilate", "RIFAMPIN": "Rifampicin", "CLAVULANATE": "Clavulanic Acid", "CYANOCOBALAMIN": "Vitamin B12",
	"AZELASTINE HCLAND FLUTICASONE PROPI": "Azelastine and Fluticasone", "BEMPEDOIC": "Bempedoic Acid",
	"ASCORBIC ACID": "Vitamin C (Ascorbic Acid)", "N-ACETYLCYSTEINE": "N-Acetylcysteine", "MECLIZINE": "Meclizine", "CALCIPOTRIENE": "Calcipotriol",
}

func ingredientName(k string) string {
	if v, ok := shownAs[k]; ok {
		return v
	}
	return titleWords(k)
}

func lowerFirst(s string) string {
	for _, p := range []string{"Parkinson", "Wilson", "Friedreich"} {
		if strings.HasPrefix(s, p) {
			return s
		}
	}
	r := []rune(s)
	if len(r) > 1 && unicode.IsLower(r[1]) {
		r[0] = unicode.ToLower(r[0])
	}
	return string(r)
}

func joinAnd(s []string) string {
	if len(s) < 2 {
		return strings.Join(s, "")
	}
	return strings.Join(s[:len(s)-1], ", ") + " and " + s[len(s)-1]
}

// mergeInteractions puts the most severe first and lists each once. Two
// ingredients can name the same drugs for the same reason (they raise the level
// of the medicine): the milder entry then keeps only the drugs not yet named.
func mergeInteractions(in []GuideInteraction) []GuideInteraction {
	rank := map[string]int{"severe": 0, "moderate": 1, "minor": 2}
	sort.SliceStable(in, func(i, j int) bool { return rank[in[i].Severity] < rank[in[j].Severity] })
	out, seen, raises := []GuideInteraction{}, map[string]bool{}, map[string]bool{}
	for _, x := range in {
		if seen[x.With] {
			continue
		}
		seen[x.With] = true
		if strings.Contains(x.Text, "raise the level of this medicine") && !strings.Contains(x.With, "(") {
			left := []string{}
			for _, n := range strings.Split(x.With, ", ") {
				if k := strings.ToLower(n); !raises[k] {
					raises[k] = true
					left = append(left, n)
				}
			}
			if len(left) == 0 {
				continue
			}
			x.With = strings.Join(left, ", ")
			x.With = strings.ToUpper(x.With[:1]) + x.With[1:]
		}
		out = append(out, x)
	}
	return out
}

func addUnique(dst []string, src ...string) []string {
	for _, s := range src {
		dup := false
		for _, d := range dst {
			dup = dup || strings.EqualFold(d, s)
		}
		if !dup {
			dst = append(dst, s)
		}
	}
	return dst
}

// BuildGuide composes the page content for one product, or returns nil when
// none of its ingredients has an entry: no guide is better than a guess.
// animal marks a veterinary product: it gets no advice for people.
func BuildGuide(name, generic, form string, animal bool) *Guide {
	route, codes := guideRoute(name, generic, form)
	left := Ingredients(generic)
	type part struct {
		names []string
		entry guideEntry
	}
	var parts []part
	g := &Guide{NotCovered: []string{}, Warnings: []string{}, Tips: []string{}, SideEffects: []string{}, Safety: []GuideSafety{},
		Interactions: []GuideInteraction{}, Lifestyle: []GuideInteraction{}, Uses: []GuideUse{}}

	canonical := func(k string) string {
		if a, ok := guideAlias[k]; ok {
			return a
		}
		return k
	}
	var comboUses []string
	for _, c := range guideCombos {
		if c.route != "" && c.route != codes[0] {
			continue
		}
		rest, names := []string{}, []string{}
		for _, k := range left {
			hit := false
			for _, want := range c.keys {
				hit = hit || canonical(k) == want
			}
			if hit {
				names = append(names, ingredientName(k))
			} else {
				rest = append(rest, k)
			}
		}
		if c.entry.class == "" {
			if comboUses == nil && len(names) == len(c.keys) {
				comboUses = c.entry.uses
			}
			continue
		}
		// An entry that names its route was written for it.
		if len(names) == len(c.keys) && (c.route != "" || routeFits(c.entry, route)) {
			parts, left = append(parts, part{names, c.entry}), rest
		}
	}
	for _, k := range left {
		if e, ok := guideFor(k, route, codes); ok {
			parts = append(parts, part{[]string{ingredientName(k)}, e})
		} else {
			g.NotCovered = append(g.NotCovered, ingredientName(k))
		}
	}
	if len(parts) == 0 {
		return nil
	}

	// A known mix of classes is described by the class written for the mix.
	has := map[string]bool{}
	for _, p := range parts {
		has[p.entry.class] = true
	}
	var mix *guideEntry
	for _, p := range parts {
		animal = animal || strings.HasPrefix(p.entry.class, "vet")
	}
	for _, m := range mergedClass {
		for _, b := range m.b {
			if has[m.a] && has[b] {
				e := guideClasses[m.into]
				mix = &e
			}
		}
	}

	var uses, names, labels []string
	for _, p := range parts {
		names = append(names, p.names...)
		uses = addUnique(uses, p.entry.uses...)
		if p.entry.class != "misc" || p.entry.label != guideClasses["misc"].label {
			labels = addUnique(labels, p.entry.label)
		}
		dup := false
		for i, h := range g.HowItWorks {
			if h.Text == p.entry.how {
				g.HowItWorks[i].Ingredient += ", " + strings.Join(p.names, ", ")
				dup = true
			}
		}
		if !dup {
			g.HowItWorks = append(g.HowItWorks, GuideMechanism{Ingredient: strings.Join(p.names, ", "), Text: p.entry.how})
		}
	}
	if comboUses != nil {
		uses = comboUses
	}
	if has["dapoxetine"] && has["pde5"] {
		uses = []string{"Erectile dysfunction", "Premature ejaculation"}
	}
	if has["pde5"] && !strings.Contains(strings.ToUpper(name), "20MG") {
		// Only the 20 mg strength is sold for lung pressure.
		kept := []string{}
		for _, u := range uses {
			if u != "Pulmonary arterial hypertension" {
				kept = append(kept, u)
			}
		}
		uses = kept
	}
	if len(uses) > 6 {
		uses = uses[:6]
	}
	for _, u := range uses {
		g.Uses = append(g.Uses, GuideUse{Title: u, Text: guideUses[u]})
	}

	// Everything below comes from the mix when there is one, else from every
	// part, keeping the most cautious safety level.
	from := make([]guideEntry, 0, len(parts)+1)
	if mix != nil {
		from = append(from, *mix)
		labels = []string{mix.label}
	}
	for _, p := range parts {
		from = append(from, p.entry)
	}
	if animal {
		// People's side effects, tips and interactions do not carry over.
		vet := guideClasses["vetmed"]
		for _, p := range parts {
			if p.entry.class == "vetdewormer" {
				vet = p.entry
			}
		}
		from, labels = []guideEntry{vet}, []string{"Veterinary medicine"}
	}
	device := true
	for _, e := range from {
		device = device && e.noSafety
	}
	// The entry for a mix already sums up its side effects and tips.
	common := from
	if mix != nil && !animal {
		common = from[:1]
	}
	for i := 0; len(g.SideEffects) < 8; i++ {
		more := false
		for _, e := range common {
			if i < len(e.side) && len(g.SideEffects) < 8 {
				g.SideEffects, more = addUnique(g.SideEffects, e.side[i]), true
			}
		}
		if !more {
			break
		}
	}
	for _, e := range common {
		g.Tips = addUnique(g.Tips, e.tips...)
	}
	for _, e := range from {
		g.Warnings = addUnique(g.Warnings, e.warn...)
		for _, x := range e.ix {
			to := &g.Interactions
			if foodRe.MatchString(x.With) && !strings.Contains(x.With, "Antacids") {
				to = &g.Lifestyle
			}
			*to = append(*to, x)
		}
	}
	if len(g.Tips) > 8 {
		g.Tips = g.Tips[:8]
	}
	g.Interactions = mergeInteractions(g.Interactions)
	g.Lifestyle = mergeInteractions(g.Lifestyle)

	if !device && !animal {
		for _, t := range guideTopics {
			top, reasons := byte('S'), []string{}
			if len(g.NotCovered) > 0 {
				top = 'D' // an ingredient we know nothing about is never "safe"
			}
			for _, e := range from {
				v := e.safety[t.key]
				if v == "" {
					continue
				}
				if levelRank[v[0]] > levelRank[top] {
					top, reasons = v[0], nil
				}
				if v[0] == top && len(v) > 2 {
					reasons = addUnique(reasons, v[2:])
				}
			}
			text := strings.Join(reasons, " ")
			if text == "" {
				text = defaultReason[t.key+string(top)]
			}
			g.Safety = append(g.Safety, GuideSafety{Topic: t.name, Level: levelNames[top], Text: text})
		}
		if a := g.Safety[0]; a.Level == "unsafe" || a.Level == "caution" {
			sev := map[string]string{"unsafe": "severe", "caution": "moderate"}[a.Level]
			g.Lifestyle = append([]GuideInteraction{{With: "Alcohol", Severity: sev, Text: a.Text}}, g.Lifestyle...)
		}
	}

	// Directions. Different entries can disagree (with food, without food), so
	// a mix points to the leaflet.
	g.HowToUse = from[0].use
	same := true
	for _, p := range parts {
		same = same && p.entry.use == parts[0].entry.use
	}
	lower := strings.ToLower(g.HowToUse)
	switch {
	case device, animal:
	case has["pde5"] && jellyRe.MatchString(strings.ToUpper(name)):
		g.HowToUse = jellyUse
	case strings.Contains(strings.ToUpper(name), "SHAMPOO"):
		g.HowToUse = "Massage it into the wet scalp, leave it on for a few minutes, then rinse well. Follow the time stated on the pack."
	case parts[0].entry.use != guideClasses[parts[0].entry.class].use && same:
	case route == "INJECTION" && (strings.HasPrefix(lower, "take") || !strings.Contains(lower, "inject") && !strings.Contains(lower, "given") && !strings.Contains(lower, "drip") && !strings.Contains(lower, "veterina")):
		g.HowToUse = "It is given by injection by a doctor or nurse. Do not inject it yourself unless you have been trained to."
	case route == "INHALATION" && usedAs(from[0]) == "ORAL":
		g.HowToUse = "Use the inhaler as your doctor or pharmacist showed you."
	case mix == nil && !same && usedAs(from[0]) == "ORAL":
		g.HowToUse = "Take it exactly as your doctor prescribed. Check the leaflet to see whether to take it with or without food."
	}

	g.Intro = guideIntro(name, names, labels, uses, g, device, animal)
	return g
}

func guideIntro(name string, names, labels, uses []string, g *Guide, device, animal bool) []string {
	title := titleWords(name)
	if device {
		return []string{title + " is a health care product, not a medicine. " + g.HowItWorks[0].Text}
	}
	first := title + " contains " + joinAnd(names) + "."
	if len(uses) > 0 {
		low := make([]string, len(uses))
		for i, u := range uses {
			low[i] = lowerFirst(u)
		}
		first += " It is used for " + joinAnd(low) + "."
	}
	if len(labels) == 1 {
		first += " Type of medicine: " + lowerFirst(labels[0]) + "."
	}
	out := []string{first, g.HowToUse}
	if animal {
		return append(out, "Keep it away from children. Tell your vet about the animal's other medicines and health problems.")
	}
	if len(g.SideEffects) > 0 {
		n := min(4, len(g.SideEffects))
		low := make([]string, n)
		for i := range low {
			low[i] = lowerFirst(g.SideEffects[i])
		}
		out = append(out, "Common side effects can include "+joinAnd(low)+". Tell your doctor if they do not go away or get worse.")
	}
	return append(out, "Before you use it, tell your doctor about your health conditions, allergies and other medicines, and if you are pregnant or breastfeeding.")
}
