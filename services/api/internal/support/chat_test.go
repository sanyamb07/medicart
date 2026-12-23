package support

import (
	"strings"
	"testing"
)

func defaults() []Article {
	out := make([]Article, len(Defaults))
	for i, a := range Defaults {
		a.Active = true
		out[i] = a
	}
	return out
}

var facts = Facts{Brand: "OneTrueDose", WhatsApp: "919800000001", Email: "quotes@example.com", MaxFileMB: 10}

func TestSupportAnswers(t *testing.T) {
	cases := []struct {
		msg, article, action, kind string
		answered                   bool
		contains                   string
	}{
		{"How does OneTrueDose work?", "how-it-works", "", "answered", true, "six steps"},
		{"onetruedose kaise kaam karta hai", "how-it-works", "", "answered", true, "Sending an enquiry is not an order"},
		{"OneTrueDose कैसे काम करता है?", "how-it-works", "", "answered", true, "Supplier review"},
		{"How do I request a quotation?", "request-quote", "", "answered", true, "QR-"},
		{"Where can I send my enquiry?", "channels", "", "answered", true, "+919800000001"},
		{"what is your whatsapp number", "whatsapp", "", "answered", true, "+919800000001"},
		{"Is my personal information safe?", "privacy", "", "answered", true, "HTTPS"},
		{"are my prescription images safe", "prescription-safety", "", "answered", true, "expire"},
		{"How do I know medicines are genuine?", "genuine", "", "answered", true, "Batch number and expiry are not shown"},
		{"kya dawa asli hai", "genuine", "", "answered", true, "report it"},
		{"What is your return policy?", "returns", "human", "unanswered", false, "don't have confirmed information"},
		{"how do i pay, upi?", "payment", "human", "unanswered", false, "No payment is taken"},
		{"Can I order from the USA?", "international", "", "answered", true, "licensed businesses"},
		{"Can a pharmacy in Germany enquire?", "international", "", "answered", true, "Outside India"},
		{"Who can enquire?", "international", "", "answered", true, "Buyers in India are welcome"},
		{"Do you work with distributors?", "international", "", "answered", true, "licensed businesses"},
		{"Do you deliver to the USA?", "international", "", "answered", true, "FDA approval"},
		{"I am a pharmacy in the UK, can we enquire?", "international", "", "answered", true, "individual buyers"},
		{"I live in Australia, can I buy here as an individual?", "international", "", "answered", true, "licensed businesses"},
		{"Talk to a human", "human", "human", "escalated", true, "Nobody from our team is in this chat"},
		{"mujhe kisi se baat karni hai", "human", "human", "escalated", true, "reach a person"},
		{"What is the status of QR-AB12CD34?", "track", "status", "status_check", true, "QR-AB12CD34"},
		{"I received damaged packaging", "report-concern", "report", "answered", true, "Report a concern"},
		{"what's the weather in Delhi", "", "human", "unanswered", false, Unknown},
		{"Glycomet 500 mg 2 strips", "", "find_medicines", "medicine_redirect", true, "Nothing is added"},
		{"Change Crocin to the 500 mg variant", "", "find_medicines", "medicine_redirect", true, "Nothing is added"},
		{"Show me the medicines I have selected", "", "", "medicine_redirect", true, "can't change it from this chat"},
		{"what dose of paracetamol should I take", "", "", "clinical", true, "can't give medical advice"},
		{"what is the price of glycomet", "pricing", "", "answered", true, "come from the supplier"},
		{"Do you support iMessage?", "sms-imessage", "", "answered", true, "iMessage"},
		{"Is my prescription private?", "prescription-safety", "", "answered", true, "expire"},
		{"Can I contact you through WhatsApp?", "channels", "", "answered", true, "+919800000001"},
	}
	as := defaults()
	for _, c := range cases {
		r := Answer(as, facts, c.msg, "")
		if r.Article != c.article || r.Action != c.action || r.Kind != c.kind || r.Answered != c.answered {
			t.Errorf("%q: got article=%q action=%q kind=%q answered=%v; want %q %q %q %v",
				c.msg, r.Article, r.Action, r.Kind, r.Answered, c.article, c.action, c.kind, c.answered)
		}
		if !strings.Contains(r.Text, c.contains) {
			t.Errorf("%q: reply %q lacks %q", c.msg, r.Text, c.contains)
		}
		if strings.Contains(r.Text, "{{") {
			t.Errorf("%q: unfilled placeholder in %q", c.msg, r.Text)
		}
	}
}

func TestWelcomeAndFollowUp(t *testing.T) {
	as := defaults()
	w := Answer(as, facts, "", "")
	if w.Text != Welcome || len(w.Suggestions) != 10 {
		t.Fatalf("welcome: %q with %d quick actions, want 10", w.Text, len(w.Suggestions))
	}
	r := Answer(as, facts, "tell me more", "how-it-works")
	if r.Article != "request-quote" {
		t.Errorf("follow-up went to %q", r.Article)
	}
}

// Only channels that are configured are offered; no WhatsApp number means
// no WhatsApp claim.
func TestOnlyConfiguredChannels(t *testing.T) {
	f := Facts{Email: "quotes@example.com"}
	cs := f.Channels()
	if len(cs) != 1 || cs[0].Key != "email" {
		t.Fatalf("channels = %+v", cs)
	}
	r := Answer(defaults(), f, "where can I send my enquiry", "")
	if strings.Contains(r.Text, "WhatsApp (") || !strings.Contains(r.Text, "quotes@example.com") {
		t.Errorf("reply offers an unconfigured channel: %q", r.Text)
	}
	// SMS falls back to the WhatsApp number, as the quote page does.
	if cs := (Facts{WhatsApp: "4471"}).Channels(); len(cs) != 2 || cs[1].Address != "+4471" {
		t.Errorf("sms fallback: %+v", cs)
	}
}

// An article staff switched off is never used.
func TestInactiveArticleUnused(t *testing.T) {
	as := defaults()
	for i := range as {
		if as[i].Slug == "privacy" {
			as[i].Active = false
		}
	}
	if r := Answer(as, facts, "Is my personal information safe?", ""); r.Article == "privacy" {
		t.Error("inactive article answered")
	}
}

func TestScrub(t *testing.T) {
	got := Scrub("my email is a.b@x.com and phone +91 98765 43210 about QR-AB12CD34")
	for _, bad := range []string{"a.b@x.com", "98765", "QR-AB12CD34"} {
		if strings.Contains(got, bad) {
			t.Errorf("scrub kept %q: %q", bad, got)
		}
	}
}

func TestMedicineNames(t *testing.T) {
	cases := map[string][]string{
		"I want Dolo 650, two strips":            {"Dolo 650"},
		"Dolo 650 2 strips and Crocin":           {"Dolo 650", "Crocin"},
		"add glycomet 500 mg, pan 40 x2":         {"glycomet 500 mg", "pan 40"},
		"mujhe crocin advance aur dolo chahiye":  {"crocin advance", "dolo"},
		"Glycomet 500 mg 2 strips":               {"Glycomet 500 mg"},
		"please send zudena 100 three boxes too": {"zudena 100"},
	}
	for in, want := range cases {
		got := MedicineNames(in)
		if strings.Join(got, "|") != strings.Join(want, "|") {
			t.Errorf("%q: got %q want %q", in, got, want)
		}
	}
	as := defaults()
	for _, m := range []string{"Dolo 650", "crocin"} {
		if r := Answer(as, facts, m, ""); r.Kind != "medicine_redirect" || len(r.Names) != 1 {
			t.Errorf("%q: %+v", m, r)
		}
	}
}

// Greetings and thanks are not medicine names.
func TestGreetingsAreNotMedicines(t *testing.T) {
	as := defaults()
	for _, m := range []string{"hello", "Hi!", "hey", "good morning", "namaste", "नमस्ते", "thanks", "Thank you", "ok"} {
		r := Answer(as, facts, m, "")
		if r.Action != "" || len(r.Names) != 0 || !r.Answered {
			t.Errorf("%q: action %q, names %v, answered %v", m, r.Action, r.Names, r.Answered)
		}
	}
	if r := Answer(as, facts, "hello I need crocin", ""); r.Action != "find_medicines" {
		t.Errorf("greeting with a medicine: action %q, want find_medicines", r.Action)
	}
}
