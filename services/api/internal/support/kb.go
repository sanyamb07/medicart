// Package support is the OneTrueDose customer-care centre: a knowledge base
// staff can edit, a rule-based support assistant that answers only from it
// (and from the live configuration), "talk to a human" requests, reports
// about products or quotations, enquiry status checks, and the anonymous
// usage figures staff see in Insights.
//
// The assistant never adds medicines to a list, never quotes a price, stock
// or delivery time, never gives medical advice and never says a person is in
// the chat. When the knowledge base has no answer it says so and offers a
// person.
package support

import (
	"fmt"
	"strings"
)

// Facts are the live settings answers may quote. Empty means "not set up":
// the answers that depend on it say the channel isn't available.
type Facts struct {
	Brand     string
	WhatsApp  string // digits, e.g. 919800000001
	Email     string // public quote address (mailto)
	SMS       string // digits; empty falls back to the WhatsApp number, as the quote page does
	SiteURL   string
	MaxFileMB int
}

func (f Facts) smsNumber() string {
	if f.SMS != "" {
		return f.SMS
	}
	return f.WhatsApp
}

func plus(n string) string {
	if n == "" {
		return ""
	}
	return "+" + n
}

// Channel is one way to send an enquiry that is actually configured.
type Channel struct {
	Key         string `json:"key"` // whatsapp | email | sms
	Name        string `json:"name"`
	Address     string `json:"address"`
	Explanation string `json:"explanation"`
	Next        string `json:"next"`
	Note        string `json:"note,omitempty"`
}

// Channels lists only the channels with a configured number or address.
func (f Facts) Channels() []Channel {
	out := []Channel{}
	if f.WhatsApp != "" {
		out = append(out, Channel{Key: "whatsapp", Name: "WhatsApp", Address: plus(f.WhatsApp),
			Explanation: "Opens WhatsApp with your name and enquiry reference already written. Your medicine list stays with your saved enquiry. You press send.",
			Next:        "A member of the team looks up your enquiry by its reference and replies in the same chat with the next step. Messages are read by people, not processed automatically."})
	}
	if f.Email != "" {
		out = append(out, Channel{Key: "email", Name: "Email", Address: f.Email,
			Explanation: "Opens your email app with your list and reference written out. You can attach files before sending.",
			Next:        "The team replies to your email address with the quotation."})
	}
	if n := f.smsNumber(); n != "" {
		note := "On an iPhone this may go as an iMessage when both sides support it; otherwise it is a normal text message and your carrier's charges apply."
		if f.SMS == "" {
			note += " It goes to the same number as WhatsApp."
		}
		out = append(out, Channel{Key: "sms", Name: "Text message / iMessage", Address: plus(n),
			Explanation: "Opens your phone's Messages app with your list and reference written out.",
			Next:        "The team replies to your number. If you don't hear back, use WhatsApp or email.", Note: note})
	}
	return out
}

func (f Facts) channelLines() string {
	cs := f.Channels()
	if len(cs) == 0 {
		return "No contact channel is set up at the moment."
	}
	var b strings.Builder
	for _, c := range cs {
		fmt.Fprintf(&b, "• %s (%s): %s\n", c.Name, c.Address, c.Explanation)
	}
	return strings.TrimSpace(b.String())
}

// Render fills an answer's placeholders with the live settings.
func (f Facts) Render(s string) string {
	wa, email, sms := "not set up", "not set up", "not set up"
	if f.WhatsApp != "" {
		wa = plus(f.WhatsApp)
	}
	if f.Email != "" {
		email = f.Email
	}
	if n := f.smsNumber(); n != "" {
		sms = plus(n)
	}
	brand := f.Brand
	if brand == "" {
		brand = "OneTrueDose"
	}
	mb := f.MaxFileMB
	if mb <= 0 {
		mb = 10
	}
	return strings.NewReplacer(
		"{{brand}}", brand, "{{whatsapp}}", wa, "{{email}}", email, "{{sms}}", sms,
		"{{channels}}", f.channelLines(), "{{max_mb}}", fmt.Sprint(mb),
	).Replace(s)
}

// Article is one knowledge-base answer.
type Article struct {
	ID                 string   `json:"id"`
	Slug               string   `json:"slug"`
	Category           string   `json:"category"`
	Question           string   `json:"question"`
	Answer             string   `json:"answer"`
	Keywords           string   `json:"keywords"`
	QuickAction        string   `json:"quickAction"`
	Related            []string `json:"related"`
	Position           int      `json:"position"`
	Active             bool     `json:"active"`
	NeedsBusinessInput bool     `json:"needsBusinessInput"`
	UpdatedAt          string   `json:"updatedAt,omitempty"`
}

// Defaults: added for a storefront when missing; staff edit them in admin.
// Written from what the application does; anything it cannot know is marked
// NeedsBusinessInput and answered as "no confirmed information".
var Defaults = []Article{
	{Slug: "how-it-works", Category: "platform", Position: 10, QuickAction: "How does OneTrueDose work?",
		Question: "How does {{brand}} work?",
		Answer: "{{brand}} helps you ask a supplier for a quotation for prescription medicines. It works in six steps:\n" +
			"1. Find your medicines: type or say their names, or add them from the catalogue.\n" +
			"2. Review your list: check each name, strength and quantity, choose between possible matches, and keep anything not in the catalogue in your own words.\n" +
			"3. Send your enquiry: check the summary and choose WhatsApp, email or text message. Your enquiry is saved with a reference first.\n" +
			"4. Supplier review: the supplier checks the medicines you asked for.\n" +
			"5. Quotation: the supplier replies with the actual price and availability.\n" +
			"6. Your decision: you decide whether to go ahead.\n" +
			"Sending an enquiry is not an order and nothing is charged on this website.",
		Keywords: "how does it work, how does onetruedose work, onetruedose work, how does this work, how does this site work, how it works, how do you work, what is onetruedose, what do you do, process, steps, kaise kaam, kaise kaam karta, kya hai, platform, about",
		Related:  []string{"request-quote", "enquiry-vs-order", "after-enquiry"}},
	{Slug: "request-quote", Category: "enquiry", Position: 20, QuickAction: "How do I request a quotation?",
		Question: "How do I request a medicine quotation?",
		Answer: "1. Open OneTrueDose AI (Find medicines) and type or say what you need, for example \"Glycomet 500 two strips\". You can also add products from the catalogue.\n" +
			"2. Check your list. Anything marked \"Needs clarification\" needs you to select the product you mean, or keep your own words.\n" +
			"3. Add it to your quote list, fill in your name, email, phone and country, and optionally attach a prescription and notes.\n" +
			"4. Check the \"Ready to send?\" summary and choose how to send it. You get an enquiry reference (QR-…) straight away.",
		Keywords: "request quote, quotation, get a quote, how do i order, how to order, how to buy, send enquiry, make enquiry, quote kaise, order kaise, kaise mangaye, buy medicine, price list",
		Related:  []string{"channels", "prescription", "after-enquiry"}},
	{Slug: "channels", Category: "channels", Position: 30, QuickAction: "Where can I send my enquiry?",
		Question: "Where can I send my enquiry?",
		Answer: "You can send your enquiry by:\n{{channels}}\n" +
			"Whichever you choose, your enquiry is saved with its reference before the app opens, so nothing is lost if the app doesn't open. Quote the reference in any message about it.",
		Keywords: "where can i send, where to send, send my enquiry, where send, send enquiry, contact, channels, whatsapp, email, sms, text message, imessage, how to contact, contact number, phone number, kahan bheje, kaise bheje, sampark",
		Related:  []string{"whatsapp", "email", "sms-imessage"}},
	{Slug: "whatsapp", Category: "channels", Position: 31,
		Question: "Can I use WhatsApp?",
		Answer: "Yes. Choose WhatsApp when you send your enquiry and WhatsApp opens with your name and enquiry reference already written, addressed to {{whatsapp}}. You press send. Your medicine list isn't in the message: it stays with your saved enquiry.\n" +
			"Your enquiry is saved on our side first. A member of the team reads WhatsApp messages, looks up your enquiry by its reference and replies there with the next step; messages are not processed automatically. Please don't send prescriptions or health details in WhatsApp: attach a prescription on the quote page instead.",
		Keywords: "whatsapp, whats app, watsapp, wa number, whatsapp number, whatsapp pe",
		Related:  []string{"channels", "prescription", "after-enquiry"}},
	{Slug: "email", Category: "channels", Position: 32,
		Question: "Can I use email?",
		Answer:   "Yes. Choose Email when you send your enquiry and your email app opens with your list and enquiry reference, addressed to {{email}}. You can attach your prescription or other documents before sending. The team replies to your email address with the quotation.",
		Keywords: "email, e-mail, mail, email address, gmail, attach",
		Related:  []string{"channels", "prescription"}},
	{Slug: "sms-imessage", Category: "channels", Position: 33,
		Question: "Can I use text message or iMessage?",
		Answer: "Choose \"Text message / iMessage\" when you send your enquiry and your phone's Messages app opens with your list and reference, addressed to {{sms}}.\n" +
			"On an iPhone it may go as an iMessage when both sides support it; otherwise it is a normal text message and your carrier's charges apply. iMessage isn't available on every phone. If you don't get a reply, please use WhatsApp or email.",
		Keywords: "sms, text message, text, imessage, i message, iphone, messages app, support imessage, do you support imessage, imessage support, do you support sms, sms support",
		Related:  []string{"channels", "whatsapp"}},
	{Slug: "genuine", Category: "trust", Position: 40, QuickAction: "How do I know medicines are genuine?",
		Question: "How do I know the medicines are genuine?",
		Answer: "Here is what we can tell you, and what we can't:\n" +
			"• Each product page shows the catalogue's information: brand, composition, strength, form and manufacturer where known.\n" +
			"• Product photos, where shown, illustrate the product. They are not photos of the exact pack you will receive.\n" +
			"• Batch number and expiry are not shown on the website. Ask the supplier for them in your enquiry or quotation, and check them on the pack when it arrives.\n" +
			"• Price, availability and supply details are confirmed by the supplier in the quotation.\n" +
			"If anything about a product, its packaging or a quotation looks wrong, report it from the product page or with \"Report a concern\" and our team will review it.",
		Keywords: "genuine, real, authentic, fake, counterfeit, original, trust, quality, asli, nakli, duplicate, safe medicine, verified, legit, scam",
		Related:  []string{"supplier-verification", "report-concern", "how-it-works"}},
	{Slug: "supplier-verification", Category: "trust", Position: 41, NeedsBusinessInput: true,
		Question: "How are suppliers verified?",
		Answer:   "I don't have confirmed information about supplier verification to share yet. You can ask the supplier for their licence details in your enquiry, or talk to our team.",
		Keywords: "supplier verified, supplier licence, license, licensed, drug licence, who is the supplier, supplier details, certification, certified, gst",
		Related:  []string{"genuine", "report-concern"}},
	{Slug: "privacy", Category: "privacy", Position: 50, QuickAction: "Is my personal information safe?",
		Question: "Is my personal information safe?",
		Answer: "What we collect: your name, email, phone number and country (and an address if you add one), your medicine list, any notes, the words you typed or said in OneTrueDose AI, and any prescription files you attach.\n" +
			"Why: to prepare your enquiry and contact you with the quotation.\n" +
			"Who sees it: OneTrueDose staff who sign in to the admin area. Your enquiry message goes to the supplier through the channel you choose, and that app (WhatsApp, email or Messages) handles it under its own terms.\n" +
			"Protection: the website and API use HTTPS; prescription files are stored privately, never on a public link; staff open them through links that expire in minutes. Voice input uses your browser's speech service and we don't record audio.\n" +
			"How long: enquiries are kept so the team can follow up. To ask about or delete your information, choose \"Talk to a human\" and pick Privacy.",
		Keywords: "privacy, personal information, data, safe, secure, security, information safe, my details, share my data, gdpr, delete my data, data surakshit, surakshit, who can see",
		Related:  []string{"prescription-safety", "human"}},
	{Slug: "prescription-safety", Category: "privacy", Position: 51,
		Question: "Are my prescription images safe?",
		Answer: "Prescription files you attach on the quote page are:\n" +
			"• uploaded only after you tick the consent box, and deleted if you untick it;\n" +
			"• checked for viruses and for being a real photo or PDF (up to {{max_mb}} MB, 3 files);\n" +
			"• stored privately, never on a public link; only signed-in staff can open them, through links that expire after a few minutes;\n" +
			"• deleted automatically within a day if you never send the enquiry.\n" +
			"Please don't send a prescription in WhatsApp. If you send one by email, your email service handles it under its own terms. We don't claim end-to-end encryption for files stored on our side.",
		Keywords: "prescription safe, prescription images, images safe, prescription image, prescription photo safe, prescription privacy, upload safe, parchi safe, rx safe, prescription private, is my prescription private, prescriptions stored, prescription stored, how are my prescriptions stored, who can see my prescription, who can access my prescription",
		Related:  []string{"prescription", "privacy"}},
	{Slug: "prescription", Category: "enquiry", Position: 52, QuickAction: "How can I share my prescription?",
		Question: "How can I share my prescription?",
		Answer: "On the quote page, tick \"I agree to share my prescription with the OneTrueDose supplier for this quote\", then take a photo (on a phone), choose one from your gallery, or choose a file: JPG, PNG, HEIC, WebP or PDF, up to {{max_mb}} MB, up to 3 files. You can preview, replace or remove them before sending.\n" +
			"Please don't send it in WhatsApp; you can attach it to an email instead. The supplier may ask for a prescription or licence before quoting prescription medicines.\n" +
			"Reading medicine names from a photo automatically isn't switched on at the moment, so please also type the medicine names.",
		Keywords: "prescription, upload prescription, share prescription, attach prescription, rx, parchi, parcha, doctor slip, photo of prescription",
		Related:  []string{"prescription-safety", "request-quote"}},
	{Slug: "track", Category: "enquiry", Position: 60, QuickAction: "How do I track my enquiry?",
		Question: "How do I track my enquiry?",
		Answer:   "Use \"Check enquiry status\" with your enquiry reference (QR-…) and the email or phone number you used. It shows whether the supplier has reviewed it or sent a quotation. For anything else, reply in the chat or email you sent it from, quoting the reference.",
		Keywords: "track, status, my enquiry, enquiry status, where is my quote, any update, reference, qr-, follow up, kab tak, update kya hai",
		Related:  []string{"after-enquiry", "human"}},
	{Slug: "after-enquiry", Category: "enquiry", Position: 61,
		Question: "What happens after I send my enquiry?",
		Answer:   "Your enquiry is saved with a reference as soon as you send it. The supplier then checks the medicines you asked for and replies on the channel you chose with the actual price and availability, and may ask for a prescription or licence. Nothing is ordered or charged until you agree to go ahead with the supplier. We can't promise an exact response time.",
		Keywords: "after enquiry, what happens next, next step, after sending, then what, how long reply, response time, kab reply, jawab kab",
		Related:  []string{"track", "enquiry-vs-order"}},
	{Slug: "enquiry-vs-order", Category: "platform", Position: 62,
		Question: "Is my enquiry an order?",
		Answer: "No. The steps are different:\n" +
			"• Enquiry: your list sent to ask for a price. It commits you to nothing.\n" +
			"• Quotation: the supplier's reply with the actual price and availability.\n" +
			"• Confirmed order: only if you agree to the quotation with the supplier.\n" +
			"• Payment: agreed with the supplier after you confirm. No payment is taken on this website.\n" +
			"• Delivery: arranged by the supplier as set out in the quotation.",
		Keywords: "is it an order, order placed, did i order, enquiry vs order, difference, confirmed order, order confirm",
		Related:  []string{"payment", "delivery"}},
	{Slug: "pricing", Category: "enquiry", Position: 63,
		Question: "What is the price? Is it in stock?",
		Answer:   "Prices and stock aren't shown on the website because they come from the supplier. Add the medicines to your quote list and send the enquiry: the supplier's quotation gives the actual price and availability.",
		Keywords: "price, cost, how much, rate, mrp, discount, cheap, stock, in stock, available, availability, kitne ka, kitna, daam, keemat",
		Related:  []string{"request-quote"}},
	{Slug: "payment", Category: "policy", Position: 70, NeedsBusinessInput: true,
		Question: "How do I pay?",
		Answer:   "No payment is taken on this website. If you go ahead after the quotation, payment is agreed with the supplier. I don't have confirmed information about which payment methods are accepted.",
		Keywords: "payment, pay, upi, card, cash, cod, cash on delivery, bank transfer, paypal, bhugtan, paise kaise",
		Related:  []string{"enquiry-vs-order", "human"}},
	{Slug: "delivery", Category: "policy", Position: 71, NeedsBusinessInput: true,
		Question: "How does delivery work?",
		Answer:   "Delivery is arranged by the supplier and set out in the quotation. I don't have confirmed delivery times, costs or countries to share.",
		Keywords: "delivery, shipping, ship, deliver to, courier, how long delivery, delivery time, international shipping, usa, uk, australia, singapore, kab aayega",
		Related:  []string{"international", "human"}},
	{Slug: "international", Category: "policy", Position: 72,
		Question: "Can I enquire from outside India?",
		Answer:   InternationalAnswer,
		Keywords: "outside india, abroad, usa, us, america, uk, united kingdom, britain, england, singapore, australia, canada, europe, uae, international, my country, foreign, import, consumer, individual, wholesaler, wholesalers, wholesale, importer, importers, distributor, distributors, b2b, business enquiry, licensed business, who can enquire",
		Related:  []string{"delivery", "request-quote"}},
	{Slug: "returns", Category: "policy", Position: 73, NeedsBusinessInput: true,
		Question: "What is the returns and refunds policy?",
		Answer:   "I don't have confirmed information about returns or refunds. Please ask the supplier in your quotation, or talk to our team.",
		Keywords: "return, refund, money back, exchange, cancel, wapas, vapas",
		Related:  []string{"human"}},
	{Slug: "terms", Category: "policy", Position: 74, NeedsBusinessInput: true,
		Question: "Where are the terms and conditions?",
		Answer:   "I don't have confirmed terms and conditions to share in this chat. Please talk to our team.",
		Keywords: "terms, conditions, terms and conditions, policy, legal",
		Related:  []string{"human"}},
	{Slug: "report-concern", Category: "trust", Position: 80,
		Question: "How do I report a problem with a product or quotation?",
		Answer:   "Use \"Report a concern\" (on any product page, the Trust & safety page, or here in the chat). Choose what's wrong: suspicious packaging, incorrect product information, damaged packaging, a suspected counterfeit or an incorrect quotation. Add your enquiry reference if you have one. Our team reviews every report.",
		Keywords: "report, complaint, problem, wrong product, damaged, suspicious, incorrect quotation, wrong price, complain, shikayat",
		Related:  []string{"genuine", "human"}},
	{Slug: "search-help", Category: "enquiry", Position: 85,
		Question: "How do I find a medicine?",
		Answer:   "Type the brand or salt name with its strength, for example \"Glycomet 500\" or \"paracetamol 650\", in OneTrueDose AI or the search box. Possible matches are shown for you to select; nothing is added until you choose. If a medicine isn't in the catalogue, keep it in your own words and the supplier will check it.",
		Keywords: "find medicine, search, can't find, cannot find, not found, how to search, dhundhe, kaise dhundhe",
		Related:  []string{"request-quote"}},
	{Slug: "human", Category: "support", Position: 90, QuickAction: "Talk to a human",
		Question: "Can I talk to a person?",
		Answer: "Nobody from our team is in this chat, but you can reach a person:\n{{channels}}\n" +
			"Or leave your details with \"Talk to a human\" and the team will reply on the channel you choose. I'll include a short summary of this chat so you don't have to explain again.",
		Keywords: "human, person, agent, someone, talk to, speak to, call, customer care, support, help me, insaan, kisi se baat, baat karni, representative",
		Related:  []string{"channels"}},
}

// previousKeywords: keyword lists of earlier versions of the default answers.
// A stored answer still holding one of these (staff never edited it) is
// brought up to date; an edited answer is left alone.
// InternationalAnswer follows the owner's decisions of 23 December 2026: the
// primary market is international licensed businesses; the United States,
// United Kingdom and Australia are business-only; India stays welcome
// (docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md). Same wording as the site's
// INTERNATIONAL_RULE (apps/web/src/lib/features.ts).
const InternationalAnswer = "Outside India, OneTrueDose accepts enquiries only from licensed businesses (pharmacies, distributors, " +
	"importers and healthcare businesses), subject to local regulations and to what each supplier can lawfully supply. " +
	"In the United States, the United Kingdom and Australia we do not take enquiries from individual buyers. Buyers in India are welcome too.\n" +
	"To enquire from outside India, choose your country on the quote form and add your company name and licence or registration number: " +
	"the supplier may ask for proof before quoting.\n" +
	"Medicines listed here are marketed in India. Being listed does not mean a medicine is approved or can be supplied in your country. " +
	"In the United States, for example, prescription medicines generally need FDA approval and US labelling for commercial import, " +
	"which medicines marketed in India usually do not have. Check with your regulator or a licensed pharmacist."

// previousAnswers: answer texts of earlier versions of the default answers,
// updated the same way as previousKeywords.
var previousAnswers = map[string][]string{
	"prescription": {
		"On the quote page, tick \"I agree to share my prescription with the OneTrueDose supplier for this quote\", then take a photo (on a phone), choose one from your gallery, or choose a file: JPG, PNG, HEIC, WebP or PDF, up to {{max_mb}} MB, up to 3 files. You can preview, replace or remove them before sending.\n" +
			"You can also attach it in WhatsApp or email when you send your enquiry. The supplier may ask for a prescription or licence before quoting prescription medicines.\n" +
			"Reading medicine names from a photo automatically isn't switched on at the moment, so please also type the medicine names.",
	},
	"prescription-safety": {
		"Prescription files you attach on the quote page are:\n" +
			"• uploaded only after you tick the consent box, and deleted if you untick it;\n" +
			"• checked for viruses and for being a real photo or PDF (up to {{max_mb}} MB, 3 files);\n" +
			"• stored privately, never on a public link; only signed-in staff can open them, through links that expire after a few minutes;\n" +
			"• deleted automatically within a day if you never send the enquiry.\n" +
			"If you send a prescription by WhatsApp or email instead, that app handles it under its own terms. We don't claim end-to-end encryption for files stored on our side.",
	},
	"whatsapp": {
		"Yes. Choose WhatsApp when you send your enquiry and WhatsApp opens with your name and enquiry reference already written, addressed to {{whatsapp}}. You press send. Your medicine list isn't in the message: it stays with your saved enquiry.\n" +
			"Your enquiry is saved on our side first. A member of the team reads WhatsApp messages, looks up your enquiry by its reference and replies there with the next step; messages are not processed automatically. You can also attach your prescription in the WhatsApp chat.",
		"Yes. Choose WhatsApp when you send your enquiry and WhatsApp opens with your medicine list and enquiry reference already written, addressed to {{whatsapp}}. You press send.\n" +
			"Your enquiry is saved on our side first. A member of the team reads WhatsApp messages and replies there with the supplier's quotation; messages are not processed automatically. You can also attach your prescription in the WhatsApp chat.",
	},
	"international": {
		"In the United States, the United Kingdom and Australia, OneTrueDose works only with licensed businesses (pharmacies, wholesalers, importers and procurement companies), not with individual buyers. If you are a licensed business there, send an enquiry with your company details and the supplier will reply. From other countries you can send an enquiry in the usual way.\nMedicines listed here are marketed in India. Being listed does not mean a medicine is approved or can be supplied in your country. Whether a medicine can be imported depends on your country's rules: check with your regulator or a licensed pharmacist.",
		"Yes, you can send an enquiry from any country: choose your country on the quote form and the supplier will reply. Medicines listed here are not represented as approved or available in your country (including the United States, United Kingdom and Australia). Check your local rules and use a pharmacy licensed where you live."},
}

var previousKeywords = map[string][]string{
	"sms-imessage": {"sms, text message, text, imessage, i message, iphone, messages app"},
	"international": {
		"outside india, abroad, usa, us, uk, united kingdom, singapore, australia, international, my country, foreign, import",
		"outside india, abroad, usa, us, america, uk, united kingdom, britain, england, singapore, australia, international, my country, foreign, import, consumer, individual, wholesaler, importer",
	},
	"prescription-safety": {"prescription safe, prescription images, images safe, prescription image, prescription photo safe, prescription privacy, upload safe, parchi safe, rx safe"},
}
