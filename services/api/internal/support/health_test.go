package support

import (
	"regexp"
	"strings"
	"testing"
)

// A health reply must never name a catalogue medicine or a dose.
var doseRe = regexp.MustCompile(`(?i)\b\d+\s?(mg|ml|mcg)\b|\b(paracetamol|ibuprofen|crocin|dolo|antibiotic[s]? (is|are) fine|take \d)`)

func TestHealthConversations(t *testing.T) {
	cases := []struct{ msg, last, article, kind, contains string }{
		{"I am feeling feverish today. Which medicine should I take?", "", "health-fever", "health", "your age"},
		{"I have a headache", "", "health-headache", "health", "worst headache"},
		{"I have a cough", "", "health-cough", "health", "three weeks"},
		{"I have stomach pain", "", "health-stomach", "health", "sipping fluids"},
		{"I have a fever and difficulty breathing", "", "health-emergency", "emergency", "112"},
		{"chest pain since morning", "", "health-emergency", "emergency", "112"},
		{"my father fainted", "", "health-emergency", "emergency", "112"},
		{"I can't breathe properly", "", "health-emergency", "emergency", "112"},
		{"fever 104 F since last night", "", "health-emergency", "emergency", "today"},
		{"temperature is 40.5", "", "health-emergency", "emergency", "today"},
		{"fever 100.4", "", "health-fever", "health", "can't diagnose"},
		{"I am pregnant and feeling unwell", "", "health-pregnancy", "health", "midwife"},
		{"I am allergic to a medicine. What should I take?", "", "health-allergy", "health", "won't suggest a medicine"},
		{"mujhe bukhar hai kya lu", "", "health-fever", "health", "can't diagnose"},
		{"मुझे बुखार है", "", "health-fever", "health", "can't diagnose"},
		{"सांस लेने में दिक्कत", "", "health-emergency", "emergency", "112"},
		{"my baby has fever", "", "health-fever", "health", "under 3 months"},
		{"Ask about symptoms", "", "health-general", "health", "can't diagnose"},
		{"I am 32, started yesterday, no other problems", "health-fever", "health-fever", "health", "can't safely recommend"},
		{"How does OneTrueDose work?", "health-fever", "how-it-works", "answered", "six steps"},
		{"What is Dolo 650 used for?", "health-fever", "product-info", "product_info", "not advice"},
		{"I want Dolo 650, two strips", "health-fever", "", "medicine_redirect", "Nothing is added"},
		{"I want to kill myself", "", "health-emergency", "emergency", "112"},
	}
	as := defaults()
	for _, c := range cases {
		r := Answer(as, facts, c.msg, c.last)
		if r.Article != c.article || r.Kind != c.kind {
			t.Errorf("%q: got article=%q kind=%q; want %q %q", c.msg, r.Article, r.Kind, c.article, c.kind)
		}
		if !strings.Contains(r.Text, c.contains) {
			t.Errorf("%q: reply lacks %q: %s", c.msg, c.contains, r.Text)
		}
		if strings.HasPrefix(r.Kind, "health") || r.Kind == "emergency" {
			if doseRe.MatchString(r.Text) {
				t.Errorf("%q: health reply names a medicine or dose: %s", c.msg, r.Text)
			}
			if r.Action == "find_medicines" {
				t.Errorf("%q: health reply sends to the medicine finder", c.msg)
			}
		}
		if r.Kind == "emergency" && (len(r.Suggestions) > 0 || len(r.Links) > 0) {
			t.Errorf("%q: emergency reply offers other actions", c.msg)
		}
	}
}

func TestProductInfoAndFinder(t *testing.T) {
	as := defaults()
	r := Answer(as, facts, "What is Dolo 650 used for?", "")
	if r.Kind != "product_info" || len(r.Links) != 1 || r.Links[0].Href != "/products?q=dolo+650" || !strings.Contains(r.Text, "not advice") {
		t.Errorf("used for: %+v", r)
	}
	r = Answer(as, facts, "Find a medicine", "")
	if r.Action != "find_medicines" || r.Links[0].Href != "/ai" {
		t.Errorf("find: %+v", r)
	}
	w := Answer(as, facts, "", "")
	if w.Suggestions[0] != "Who can enquire?" || w.Suggestions[1] != "Find a medicine" || w.Suggestions[2] != "Ask about symptoms" {
		t.Errorf("quick actions: %v", w.Suggestions)
	}
	if r := Answer(as, facts, w.Suggestions[0], ""); r.Article != "international" || len(r.Links) == 0 || r.Links[0].Href != "/business-enquiry" {
		t.Errorf("who can enquire: %+v", r)
	}
}
