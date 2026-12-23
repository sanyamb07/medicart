package support

import (
	"regexp"
	"strconv"
	"strings"
)

// Health conversations. The rules here give general information and say when
// to get medical help; they never diagnose, never name a medicine for the
// customer and never give doses. Suggesting non-prescription medicines needs
// guidance reviewed by a qualified healthcare professional, which OneTrueDose
// does not have yet, so it is not offered at all.

const Emergency = "This could be serious. Please get medical help now:\n" +
	"• Call your local emergency number: 911 in the United States, 999 in the United Kingdom, 000 in Australia, 112 in India and Europe.\n" +
	"• Or go to the nearest hospital emergency department.\n" +
	"Don't wait to see if it gets better, and don't rely on this chat. If someone is with you, ask them to help."

// Warning signs: stop everything else and send the person to emergency care.
var emergencySigns = []string{
	"difficulty breathing", "trouble breathing", "hard to breathe", "can't breathe", "cannot breathe", "cant breathe",
	"breathless", "short of breath", "shortness of breath", "gasping", "saans nahi", "saans lene mein", "saans phool",
	"chest pain", "pain in chest", "pain in my chest", "chest tightness", "seene mein dard", "chhati mein dard",
	"unconscious", "passed out", "fainted", "fainting", "not waking", "behosh",
	"seizure", "seizures", "fits", "convulsion", "convulsions", "daura",
	"severe confusion", "confused", "not making sense", "slurred speech", "face drooping", "can't move", "paralysis", "stroke",
	"severe allergic", "anaphylaxis", "swollen lips", "swollen tongue", "throat swelling", "face swelling", "swelling of face", "swelling in throat",
	"vomiting blood", "blood in vomit", "coughing blood", "coughing up blood", "black stool", "severe bleeding", "bleeding heavily",
	"severe dehydration", "not passed urine", "no urine",
	"suicide", "suicidal", "kill myself", "end my life", "overdose", "overdosed", "poisoning", "poisoned",
	"stiff neck", "blue lips", "turning blue",
}

var symptomWords = []string{
	"fever", "feverish", "temperature", "headache", "head ache", "migraine", "cough", "coughing", "cold", "flu", "sore throat",
	"stomach pain", "stomach ache", "abdominal pain", "tummy", "vomiting", "vomit", "nausea", "diarrhoea", "diarrhea", "loose motion",
	"loose motions", "constipation", "acidity", "gas", "rash", "itching", "body pain", "body ache", "back pain", "joint pain",
	"pain", "ache", "dizzy", "dizziness", "weak", "weakness", "tired", "unwell", "sick", "not feeling well", "feeling ill",
	"bukhar", "bukhaar", "sir dard", "sar dard", "khansi", "khaansi", "zukam", "jukam", "pet dard", "pet mein dard", "ulti",
	"dast", "tabiyat", "tabiyat kharab", "chakkar", "kamzori", "dard", "symptom", "symptoms",
}

var (
	pregnancyWords = []string{"pregnant", "pregnancy", "expecting a baby", "breastfeeding", "breast feeding", "garbhvati", "pregnent"}
	allergyWords   = []string{"allergic", "allergy", "allergies", "reaction to"}
	childWords     = []string{"baby", "infant", "newborn", "toddler", "my child", "my son", "my daughter", "my kid", "bachcha", "bacche", "bachche"}
	detailWords    = []string{"year", "years", "yrs", "old", "age", "since", "yesterday", "today", "days", "day", "week", "weeks",
		"degree", "degrees", "no", "yes", "none", "diabetes", "diabetic", "bp", "blood pressure", "asthma", "thyroid", "heart",
		"male", "female", "nahi", "haan", "saal", "din", "kal", "hafte", "i am", "i'm", "my age", "mild", "severe", "started"}
	tempRe = regexp.MustCompile(`\b(\d{2,3}(?:\.\d)?)\s*(?:°|degrees?|deg)?\s*([cf])?\b`)
)

// healthReply answers a message about symptoms or feeling unwell; ok is false
// when the message isn't one.
func healthReply(t, last string) (Reply, bool) {
	if hasAny(t, emergencySigns...) {
		return Reply{Text: Emergency, Suggestions: []string{}, Links: []Link{}, Answered: true, Kind: "emergency", Article: "health-emergency"}, true
	}
	if high := highFever(t); high {
		return Reply{Text: "A temperature that high needs medical attention today. Please contact a doctor now, or go to a hospital. " +
			"If there is also difficulty breathing, confusion, a seizure or a stiff neck, call your local emergency number (911 US, 999 UK, 000 Australia, 112 India).",
			Suggestions: []string{}, Links: []Link{}, Answered: true, Kind: "emergency", Article: "health-emergency"}, true
	}
	followUp := strings.HasPrefix(last, "health-") && last != "health-emergency" && len(strings.Fields(t)) <= 30 &&
		(strings.ContainsAny(t, "0123456789") || hasAny(t, detailWords...)) &&
		!hasAny(t, medicineWords...) && !hasAny(t, usedForWords...) && !strength.MatchString(t)
	symptom := hasAny(t, symptomWords...)
	pregnant := hasAny(t, pregnancyWords...)
	allergic := hasAny(t, allergyWords...) && (symptom || hasAny(t, "what should i take", "what can i take", "which medicine", "kya lu", "kaun si dawa", "medicine"))
	if !symptom && !pregnant && !allergic && !followUp {
		return Reply{}, false
	}
	r := Reply{Suggestions: []string{"Talk to a human", "How do I request a quotation?"}, Links: []Link{}, Answered: true, Kind: "health"}
	switch {
	case allergic:
		r.Article = "health-allergy"
		r.Text = "Because of your allergy, it's important that a doctor or pharmacist chooses any medicine for you: they can check the ingredients against what you're allergic to. I can't do that safely here, so I won't suggest a medicine.\n" +
			"When you speak to them, mention exactly what you're allergic to and what happened. If you ever get swelling of the face, lips or throat, or difficulty breathing, call your local emergency number (911 US, 999 UK, 000 Australia, 112 India) immediately."
	case pregnant:
		r.Article = "health-pregnancy"
		r.Text = "I'm sorry you're feeling unwell. During pregnancy or while breastfeeding, please check with your doctor, midwife or a pharmacist before taking any medicine, including ones sold without a prescription. I can't suggest one for you.\n" +
			"Contact your doctor or maternity unit promptly if you have bleeding, severe stomach pain, a severe headache, changes in your vision, a high temperature, or if your baby is moving less than usual. In an emergency, call your local emergency number (911 US, 999 UK, 000 Australia, 112 India)."
	case followUp && !symptom:
		r.Article = last
		r.Text = "Thank you for telling me. I still can't safely recommend a medicine from a chat: a doctor or pharmacist needs to consider your age, other conditions, allergies and the medicines you already take.\n" +
			"A pharmacist can often advise on minor symptoms. If your doctor has already prescribed or recommended a medicine, tell me its name and I'll help you find it in the catalogue and request a quotation.\n" +
			"Get medical help promptly if things get worse, don't improve in a few days, or you develop any warning signs such as difficulty breathing or chest pain (call your local emergency number)."
	default:
		r.Article, r.Text = symptomGuide(t)
		if hasAny(t, childWords...) {
			r.Text += "\nFor a baby or young child, please speak to a doctor rather than relying on general information, and get help urgently if they are under 3 months old and have a fever, are unusually drowsy, or are not feeding."
		}
	}
	return r, true
}

// highFever: a temperature of 40 °C / 104 °F or more mentioned with fever words.
func highFever(t string) bool {
	if !hasAny(t, "fever", "temperature", "bukhar", "bukhaar", "feverish") {
		return false
	}
	for _, m := range tempRe.FindAllStringSubmatch(t, -1) {
		v, err := strconv.ParseFloat(m[1], 64)
		if err != nil {
			continue
		}
		if (m[2] == "c" || (m[2] == "" && v >= 35 && v <= 45)) && v >= 40 {
			return true
		}
		if (m[2] == "f" || (m[2] == "" && v >= 95 && v <= 110)) && v >= 104 {
			return true
		}
	}
	return false
}

const healthOpen = "I'm sorry you're not feeling well. I can share general information and help you decide what to do next, but I can't diagnose your condition or recommend a medicine for you."

func symptomGuide(t string) (string, string) {
	questions := func(qs ...string) string {
		return "\nTo help a doctor or pharmacist advise you, it's useful to know:\n• " + strings.Join(qs, "\n• ")
	}
	switch {
	case hasAny(t, "fever", "feverish", "temperature", "bukhar", "bukhaar"):
		return "health-fever", healthOpen + questions(
			"your age",
			"your temperature, if you've measured it",
			"when the fever started",
			"any other symptoms (cough, sore throat, rash, pain, vomiting)",
			"any long-term conditions, allergies or medicines you take regularly") +
			"\nRest and drink plenty of fluids. See a doctor promptly if the fever is very high, lasts more than three days, or comes with a rash, stiff neck, confusion or difficulty breathing (for those, call your local emergency number)."
	case hasAny(t, "headache", "head ache", "migraine", "sir dard", "sar dard"):
		return "health-headache", healthOpen + questions(
			"how long you've had it and how it started",
			"whether it's the worst headache you've had",
			"any fever, stiff neck, vision changes, weakness or a recent head injury",
			"any conditions, allergies or regular medicines") +
			"\nA sudden, very severe headache, or one with a stiff neck, confusion, weakness, slurred speech or after a head injury, needs emergency care: call your local emergency number."
	case hasAny(t, "cough", "coughing", "khansi", "khaansi", "sore throat", "cold", "zukam", "jukam", "flu"):
		return "health-cough", healthOpen + questions(
			"how long you've had it",
			"whether you have a fever or are bringing up phlegm or blood",
			"any breathlessness or chest pain",
			"your age, and any conditions such as asthma, allergies or regular medicines") +
			"\nSee a doctor if a cough lasts more than three weeks or you cough up blood. Difficulty breathing or chest pain needs emergency care: call your local emergency number."
	case hasAny(t, "stomach pain", "stomach ache", "abdominal pain", "tummy", "pet dard", "pet mein dard", "vomiting", "vomit", "ulti", "diarrhoea", "diarrhea", "loose motion", "loose motions", "dast", "nausea", "acidity", "gas", "constipation"):
		return "health-stomach", healthOpen + questions(
			"where the pain is and how severe it is",
			"how long it has lasted",
			"any vomiting, diarrhoea, fever or blood in vomit or stools",
			"whether you can keep fluids down",
			"your age, any pregnancy, conditions, allergies or regular medicines") +
			"\nKeep sipping fluids. Get urgent help for severe or worsening pain, vomiting blood, black or bloody stools, or signs of dehydration such as very little urine (in an emergency, call your local emergency number)."
	}
	return "health-general", healthOpen + questions(
		"what you're feeling and where",
		"when it started and whether it's getting better or worse",
		"your age",
		"any long-term conditions, allergies or medicines you take regularly") +
		"\nIf you have difficulty breathing, chest pain, fainting, a seizure, or signs of a severe allergic reaction, call your local emergency number (911 US, 999 UK, 000 Australia, 112 India) now."
}
