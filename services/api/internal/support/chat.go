package support

import (
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode"
)

// Reply is the assistant's answer to one message.
type Reply struct {
	Text string `json:"text"`
	// Article: the knowledge-base answer used ("" for none).
	Article string `json:"article,omitempty"`
	// Suggestions: follow-up questions to offer as buttons.
	Suggestions []string `json:"suggestions"`
	// Action asks the page to open something: "human" (talk-to-a-human
	// form), "status" (enquiry status check), "report" (report a concern),
	// "find_medicines" (the medicine finder; nothing is added from chat).
	Action string `json:"action,omitempty"`
	// Names: medicine names found in the message, for the page to show
	// possible catalogue matches (none is selected or added from chat).
	Names []string `json:"names,omitempty"`
	// Prefill for the action: an enquiry reference, or medicine text.
	Prefill string `json:"prefill,omitempty"`
	Links   []Link `json:"links"`
	// Answered: a confirmed answer was given. False for "no confirmed
	// information" (unknown question, or an answer the business has yet to
	// provide).
	Answered bool `json:"answered"`
	// Kind is recorded in support_events.
	Kind string `json:"kind"`
}

type Link struct {
	Label string `json:"label"`
	Href  string `json:"href"`
}

const (
	Unknown  = "I don't have confirmed information about that at the moment. Let me help you contact our support team."
	Welcome  = "Hello! I'm the OneTrueDose assistant. I help licensed businesses and buyers find medicines in the catalogue, explain who can enquire from your country and how quotations work, check on your enquiry, and explain our privacy and trust practices.\n\nI'm automatic, not a doctor or pharmacist: I can share general health information and tell you when to get medical help, but I can't diagnose or recommend a medicine.\n\nHow can I help you today?"
	Clinical = "I can't give medical advice, such as doses, side effects, interactions, or whether a medicine or a substitute is right for you. Please ask your doctor or a pharmacist. You can still send an enquiry for the medicines you've been prescribed."
)

// Devanagari words customers commonly use, mapped to the words the
// knowledge base is keyed on.
var hindi = map[string]string{
	"कैसे": "kaise", "काम": "kaam", "करता": "karta", "दवा": "dawa", "दवाई": "dawa", "असली": "asli", "नकली": "nakli",
	"सुरक्षित": "surakshit", "भुगतान": "bhugtan", "पैसे": "paise", "डिलीवरी": "delivery", "व्हाट्सएप": "whatsapp",
	"ईमेल": "email", "पर्ची": "parchi", "पर्चा": "parcha", "इंसान": "insaan", "बात": "baat", "कीमत": "keemat",
	"दाम": "daam", "कितने": "kitne", "शिकायत": "shikayat", "वापस": "wapas", "स्टेटस": "status", "क्या": "kya", "है": "hai",
	"बुखार": "bukhar", "दर्द": "dard", "सिर": "sir", "पेट": "pet", "खांसी": "khansi", "खाँसी": "khansi", "सांस": "saans",
	"साँस": "saans", "छाती": "chhati", "सीने": "seene", "उल्टी": "ulti", "गर्भवती": "garbhvati", "बेहोश": "behosh",
	"चक्कर": "chakkar", "कमजोरी": "kamzori", "एलर्जी": "allergy", "में": "mein", "नहीं": "nahi", "लेने": "lene", "तबीयत": "tabiyat",
	"खराब": "kharab", "दस्त": "dast", "जुकाम": "jukam",
	"नमस्ते": "namaste", "नमस्कार": "namaskar", "धन्यवाद": "dhanyavad", "शुक्रिया": "shukriya",
	"भेजें": "bheje", "भेजे": "bheje", "कहां": "kahan", "कहाँ": "kahan", "जवाब": "jawab", "कब": "kab",
}

var (
	nonWord   = regexp.MustCompile(`[^\p{L}\p{N}\-]+`)
	refRe     = regexp.MustCompile(`(?i)\bQR-[A-Z0-9]{8}\b`)
	emailRe   = regexp.MustCompile(`[^\s@]+@[^\s@]+\.[^\s@]+`)
	digitsRe  = regexp.MustCompile(`\+?\d[\d\s\-]{4,}\d`)
	usedForRe = regexp.MustCompile(`\b(what|is|are|the|this|medicine|medicines|tablet|tablets|syrup|used|use|uses|of|for|it|does|treat|kis|liye|kisliye|kaam|ka|ki|ke|aata|hai|hota|generally|usually|mainly)\b`)
	strength  = regexp.MustCompile(`\b\d+(\.\d+)?\s?(mg|mcg|ml|g|iu|%)\b`)
)

func normalize(s string) string {
	s = strings.ToLower(s)
	for dev, lat := range hindi {
		s = strings.ReplaceAll(s, dev, " "+lat+" ")
	}
	return strings.Join(strings.Fields(nonWord.ReplaceAllString(s, " ")), " ")
}

// Scrub removes contact details and references from text kept for insights.
func Scrub(s string) string {
	s = emailRe.ReplaceAllString(s, "[email]")
	s = refRe.ReplaceAllString(s, "[ref]")
	s = digitsRe.ReplaceAllString(s, "[number]")
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > 200 {
		s = string(r[:200])
	}
	return s
}

func hasAny(t string, words ...string) bool {
	padded := " " + t + " "
	for _, w := range words {
		w = strings.ReplaceAll(w, "'", " ")
		if strings.Contains(padded, " "+w+" ") {
			return true
		}
	}
	return false
}

var clinicalWords = []string{
	"dose", "dosage", "how many times", "side effect", "side effects", "interaction", "interactions", "pregnant", "pregnancy",
	"breastfeeding", "should i take", "can i take", "is it safe to take", "safe for", "overdose", "symptom", "symptoms",
	"treatment for", "cure", "diagnose", "diagnosis", "kitni baar", "khane se pehle", "khane ke baad", "substitute for",
	"instead of", "replace my", "switch to", "which medicine is best", "what medicine for", "bimari", "dawa kaun si",
}

var humanWords = []string{"talk to a human", "talk to human", "talk to a person", "speak to a person", "speak to someone",
	"real person", "human", "agent", "customer care", "representative", "call me", "insaan", "kisi se baat", "baat karni"}

var medicineWords = []string{"add", "need", "want", "chahiye", "do you have", "send me", "order", "buy", "tablet", "tablets",
	"strip", "strips", "capsule", "syrup", "injection", "mujhe"}

var countryWords = []string{"usa", "u s a", "united states", "america", "american", "uk", "u k", "united kingdom", "britain", "england",
	"scotland", "wales", "ireland", "australia", "australian", "new zealand", "singapore", "canada", "germany", "europe", "uae", "dubai",
	"saudi", "nigeria", "kenya", "south africa", "malaysia", "philippines", "outside india", "abroad", "my country", "another country", "overseas", "import", "importer"}

var usedForWords = []string{"used for", "use of", "uses of", "what is it for", "kis liye", "kisliye", "kis kaam", "what does it treat", "what is this medicine"}

var listWords = []string{"my list", "selected medicines", "medicines i have selected", "edit my list", "change my list",
	"remove from my list", "show my list", "quote list"}

// Answer replies to one message from the knowledge base. last is the slug
// of the previous answer, for follow-ups such as "tell me more".
func Answer(articles []Article, f Facts, message, last string) Reply {
	t := normalize(message)
	bySlug := map[string]Article{}
	for _, a := range articles {
		if a.Active {
			bySlug[a.Slug] = a
		}
	}
	reply := func(a Article, action string) Reply {
		r := Reply{Text: f.Render(a.Answer), Article: a.Slug, Action: action, Answered: !a.NeedsBusinessInput,
			Suggestions: suggestions(bySlug, a, f), Links: linksFor(a.Slug), Kind: "answered"}
		if a.NeedsBusinessInput {
			r.Kind = "unanswered"
			if r.Action == "" {
				r.Action = "human"
			}
		}
		return r
	}
	quick := quickActions(articles, f)

	switch {
	case t == "":
		return Reply{Text: Welcome, Suggestions: quick, Links: []Link{}, Answered: true, Kind: "question"}
	}
	switch t {
	case "hello", "hi", "hey", "hello there", "hi there", "good morning", "good afternoon", "good evening", "namaste", "namaskar":
		return Reply{Text: Welcome, Suggestions: quick, Links: []Link{}, Answered: true, Kind: "question"}
	case "thanks", "thank you", "thank you so much", "thanks a lot", "ok", "okay", "ok thanks", "ok thank you", "dhanyavad", "shukriya":
		return Reply{Text: "You're welcome. Is there anything else I can help you with?", Suggestions: quick, Links: []Link{}, Answered: true, Kind: "question"}
	case "find a medicine", "find medicines", "find a medicine for me":
		return Reply{Text: "Tell OneTrueDose AI which medicines you need: type them, say them, or upload a photo of your prescription. You'll see possible catalogue matches and choose each product yourself before anything goes on your quote list.",
			Action: "find_medicines", Answered: true, Kind: "medicine_redirect", Suggestions: []string{"How do I request a quotation?"},
			Links: []Link{{"Open OneTrueDose AI", "/ai"}}}
	}
	if r, ok := healthReply(t, last); ok {
		return r
	}
	if hasAny(t, usedForWords...) {
		q := strings.TrimSpace(usedForRe.ReplaceAllString(t, " "))
		links := []Link{{"Search the catalogue", "/products"}}
		if q != "" {
			links = []Link{{"Search “" + shorten(q, 40) + "”", "/products?q=" + url.QueryEscape(q)}}
		}
		return Reply{Text: "Each product page shows what our catalogue records: composition, strength, form, pack and manufacturer, and whether a prescription is needed. " +
			"That is catalogue information, not advice: whether a medicine is right for you, and how to take it, is for your doctor or pharmacist to decide.",
			Answered: true, Kind: "product_info", Article: "product-info", Suggestions: []string{"How do I request a quotation?"}, Links: links}
	}
	switch {
	case hasAny(t, clinicalWords...):
		return Reply{Text: Clinical, Suggestions: []string{"How do I request a quotation?", "Talk to a human"}, Links: []Link{}, Answered: true, Kind: "clinical"}
	case hasAny(t, humanWords...):
		if a, ok := bySlug["human"]; ok {
			r := reply(a, "human")
			r.Kind = "escalated"
			return r
		}
	}
	if ref := refRe.FindString(message); ref != "" || hasAny(t, "status", "track", "track my enquiry", "any update", "update kya hai") && !hasAny(t, "how do i track") {
		if a, ok := bySlug["track"]; ok {
			r := reply(a, "status")
			r.Prefill, r.Kind = strings.ToUpper(ref), "status_check"
			if ref != "" {
				r.Text = "To show the status of " + strings.ToUpper(ref) + ", I need the email address or phone number you used for it, so that only you can see it."
			}
			return r
		}
	}
	if hasAny(t, "report", "complaint", "complain", "shikayat", "received damaged", "damaged pack", "wrong product", "incorrect quotation", "wrong quotation") {
		if a, ok := bySlug["report-concern"]; ok {
			return reply(a, "report")
		}
	}
	if hasAny(t, listWords...) {
		return Reply{Text: "Your medicine list lives in OneTrueDose AI and on your quote list, where you can change quantities, select products, correct or remove medicines. I can't change it from this chat, so nothing here adds or removes a medicine.",
			Suggestions: []string{"How do I request a quotation?"}, Links: []Link{{"Open my quote list", "/quote"}, {"Find medicines", "/ai"}}, Answered: true, Kind: "medicine_redirect"}
	}

	// Follow-up to the previous answer.
	if last != "" && len(strings.Fields(t)) <= 4 && hasAny(t, "more", "tell me more", "and", "what else", "next", "then", "aur", "aur batao", "phir", "ok") {
		if a, ok := bySlug[last]; ok && len(a.Related) > 0 {
			if b, ok := bySlug[a.Related[0]]; ok {
				return reply(b, "")
			}
		}
	}

	// A question naming another country gets the international answer
	// (licensed businesses only in the US, UK and Australia), even when it
	// also says "order" or "buy" or "ship".
	if hasAny(t, countryWords...) && !strength.MatchString(t) && !strings.ContainsAny(t, "0123456789") {
		if a, ok := bySlug["international"]; ok {
			return reply(a, "")
		}
	}

	best, score := bestArticle(articles, t)
	words := len(strings.Fields(t))
	medicine := strength.MatchString(t) || hasAny(t, medicineWords...) || (words <= 6 && strings.ContainsAny(t, "0123456789") && score < 2)
	maybe := !medicine && words <= 3 && score < 2 // a bare name such as "crocin"
	if (medicine && score < 4) || maybe {
		q := strings.TrimSpace(message)
		text := "I looked these up in the catalogue. Nothing is added yet: on the next screen you choose each product, its strength and quantity yourself."
		if maybe {
			text = "If that's a medicine, here are possible catalogue matches. Nothing is added: on the next screen you choose each product yourself. If it isn't, try asking in a sentence, or contact our team."
		}
		return Reply{
			Names:  MedicineNames(q),
			Text:   text,
			Action: "find_medicines", Prefill: q, Answered: true, Kind: "medicine_redirect",
			Suggestions: []string{"How do I request a quotation?"},
			Links:       []Link{{"Find “" + shorten(q, 40) + "”", "/ai?q=" + url.QueryEscape(q)}},
		}
	}
	if score >= 2 {
		return reply(best, "")
	}
	return Reply{Text: Unknown, Action: "human", Suggestions: quick, Links: []Link{}, Answered: false, Kind: "unanswered"}
}

func shorten(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n-1]) + "…"
	}
	return s
}

// bestArticle scores articles by their keywords: a phrase found whole scores
// 3, a single word 2, a long word's start 1.
func bestArticle(articles []Article, t string) (Article, int) {
	padded := " " + t + " "
	tokens := strings.Fields(t)
	var best Article
	bestScore := 0
	for _, a := range articles {
		if !a.Active {
			continue
		}
		score := 0
		for _, k := range strings.Split(a.Keywords, ",") {
			k = normalize(k)
			if k == "" {
				continue
			}
			if strings.Contains(k, " ") {
				if strings.Contains(padded, " "+k+" ") {
					score += 3
				}
				continue
			}
			for _, w := range tokens {
				switch {
				case w == k:
					score += 2
				case len(k) >= 5 && len(w) >= 4 && strings.HasPrefix(k, w):
					score++
				}
			}
		}
		if score > bestScore || score == bestScore && score > 0 && a.Position < best.Position {
			best, bestScore = a, score
		}
	}
	return best, bestScore
}

func suggestions(bySlug map[string]Article, a Article, f Facts) []string {
	out := []string{}
	for _, s := range a.Related {
		if r, ok := bySlug[s]; ok && len(out) < 3 {
			out = append(out, f.Render(r.Question))
		}
	}
	return out
}

// quickActions: the welcome buttons, in knowledge-base order.
func quickActions(articles []Article, f Facts) []string {
	qs := []Article{}
	for _, a := range articles {
		if a.Active && a.QuickAction != "" {
			qs = append(qs, a)
		}
	}
	sort.SliceStable(qs, func(i, j int) bool { return qs[i].Position < qs[j].Position })
	// The ones that aren't plain help answers come first; most visitors are
	// businesses outside India, so eligibility is the first question.
	out := append(make([]string, 0, len(qs)+3), "Who can enquire?", "Find a medicine", "Ask about symptoms")
	for _, a := range qs {
		out = append(out, f.Render(a.QuickAction))
	}
	return out
}

// linksFor: pages an answer points to.
func linksFor(slug string) []Link {
	switch slug {
	case "how-it-works", "request-quote", "search-help":
		return []Link{{"Find medicines", "/ai"}, {"Trust & safety", "/trust"}}
	case "genuine", "supplier-verification", "report-concern":
		return []Link{{"Trust & safety", "/trust"}}
	case "privacy", "prescription-safety":
		return []Link{{"Trust & safety: privacy", "/trust#privacy"}}
	case "prescription":
		return []Link{{"Open my quote list", "/quote"}}
	case "track":
		return []Link{{"Check enquiry status", "/enquiry-status"}}
	case "international":
		return []Link{{"Business enquiry", "/business-enquiry"}, {"United States", "/us"}, {"United Kingdom", "/uk"}, {"Australia", "/au"}}
	case "channels", "whatsapp", "email", "sms-imessage":
		return []Link{{"How to send an enquiry", "/trust#channels"}}
	}
	return []Link{}
}

var (
	nameSplit  = regexp.MustCompile(`(?i)\s*(?:,|;|\n|\band\b|\baur\b|\balso\b|\bplus\b|&)\s*`)
	namePrefix = regexp.MustCompile(`(?i)^(?:(?:hi|hello|please|pls|i|we|want|need|would|like|to|add|order|buy|get|give|me|send|do|you|have|find|search|for|mujhe|hume|chahiye|bhi|a|an|the|some|can|could|show)\s+)+`)
	nameQty    = regexp.MustCompile(`(?i)\s*(?:x\s*\d+|\b(?:\d+|one|two|three|four|five|six|ten|ek|do|teen|char)\s*(?:strips?|box(?:es)?|packs?|bottles?|tabs?|tablets?|capsules?|pcs|pieces)?)\s*$`)
	nameTail   = regexp.MustCompile(`(?i)\s+(?:please|pls|chahiye|bhi|also|too)$`)
)

// MedicineNames splits a message such as "I want Dolo 650, two strips and
// Crocin" into names ("Dolo 650", "Crocin"), at most five.
func MedicineNames(message string) []string {
	out := []string{}
	for _, part := range nameSplit.Split(message, -1) {
		p := strings.TrimSpace(part)
		for i := 0; i < 3; i++ {
			p = strings.TrimSpace(nameTail.ReplaceAllString(namePrefix.ReplaceAllString(p, ""), ""))
			if q := nameQty.FindString(p); q != "" && !strength.MatchString(strings.ToLower(q)) && len(strings.TrimSpace(q)) < len(p) && !isStrengthNumber(p, q) {
				p = strings.TrimSpace(strings.TrimSuffix(p, q))
			}
		}
		p = strings.Trim(p, " .!?-")
		if q := nameQty.FindString(p); strings.TrimSpace(q) == p { // only a quantity, e.g. "two strips"
			continue
		}
		if len([]rune(p)) < 3 || !hasLetter(p) {
			continue
		}
		out = append(out, p)
		if len(out) == 5 {
			break
		}
	}
	return out
}

// isStrengthNumber: "Dolo 650" ends in a number that is the strength, not a
// quantity; a bare number of two digits or more after a name is kept.
func isStrengthNumber(p, q string) bool {
	q = strings.TrimSpace(q)
	if _, err := strconv.Atoi(q); err != nil {
		return false
	}
	return len(q) >= 2 && len(strings.Fields(p)) >= 2
}

func hasLetter(s string) bool {
	for _, r := range s {
		if unicode.IsLetter(r) {
			return true
		}
	}
	return false
}
