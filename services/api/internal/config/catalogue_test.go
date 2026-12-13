package config

import "testing"

// Catalogue-only production: no payment provider, no ordering, every other
// production safeguard still enforced.
func TestProductionCatalogueOnlyMode(t *testing.T) {
	c := prodConfig()
	c.Payments.Driver = "none"
	c.OrderingEnabled = false
	c.WhatsApp.BusinessNumber = ""
	if err := c.Validate(); err != nil {
		t.Fatalf("catalogue-only production config rejected: %v", err)
	}

	for name, mutate := range map[string]func(*Config){
		"no payments but ordering on":    func(c *Config) { c.OrderingEnabled = true },
		"rx sales while ordering off":    func(c *Config) { c.RxSales = true },
		"mock payments in production":    func(c *Config) { c.Payments.Driver = "mock" },
		"scanner still required":         func(c *Config) { c.MalwareScanner = "none" },
		"mfa still required":             func(c *Config) { c.MFARequiredForStaff = false },
		"insecure cookies still refused": func(c *Config) { c.CookieSecure = false },
	} {
		c := prodConfig()
		c.Payments.Driver = "none"
		c.OrderingEnabled = false
		c.WhatsApp.BusinessNumber = ""
		mutate(c)
		if err := c.Validate(); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

// Ordering on still needs the WhatsApp handoff number, as before.
func TestOrderingRequiresWhatsAppNumber(t *testing.T) {
	c := prodConfig()
	c.Payments.Driver = "razorpay"
	c.Payments.RazorpayKeyID, c.Payments.RazorpayKeySecret, c.Payments.WebhookSecret = "k", "s", "w"
	c.OrderingEnabled = true
	c.WhatsApp.BusinessNumber = ""
	if err := c.Validate(); err == nil {
		t.Fatal("ordering without a WhatsApp number accepted")
	}
}

func TestEmailAlertConfig(t *testing.T) {
	base := func() *Config {
		c := prodConfig()
		c.Payments.Driver, c.OrderingEnabled, c.WhatsApp.BusinessNumber = "none", false, ""
		c.Email = EmailConfig{SMTPHost: "smtp.resend.com", SMTPPort: 587, SMTPUsername: "resend", SMTPPassword: "k",
			SMTPTLS: "starttls", From: "alerts@onetruedose.com", EnquiryTo: []string{"owner@example.com"}}
		return c
	}
	if err := base().Validate(); err != nil {
		t.Fatalf("valid email config rejected: %v", err)
	}
	for name, mutate := range map[string]func(*Config){
		"no recipients":            func(c *Config) { c.Email.EnquiryTo = nil },
		"no from":                  func(c *Config) { c.Email.From = "" },
		"bad tls mode":             func(c *Config) { c.Email.SMTPTLS = "maybe" },
		"plaintext in production":  func(c *Config) { c.Email.SMTPTLS = "none" },
		"recipients but no server": func(c *Config) { c.Email.SMTPHost = "" },
	} {
		c := base()
		mutate(c)
		if err := c.Validate(); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	c := base()
	c.Email = EmailConfig{} // alerts off entirely is allowed
	if err := c.Validate(); err != nil {
		t.Fatalf("alerts-off rejected: %v", err)
	}
}

// Ordering for an approved product list, paid for outside the site.
func TestLimitedOrdering(t *testing.T) {
	limited := func() *Config {
		c := prodConfig()
		c.Payments.Driver, c.OrderingEnabled = "manual", true
		c.OrderingAllowedSKUs = []string{"DEV-1"}
		return c
	}
	if err := limited().Validate(); err != nil {
		t.Fatalf("limited ordering rejected: %v", err)
	}
	rx := func(c *Config) {
		c.RxSales = true
		c.Pharmacy = PharmacyConfig{"TEST-20B-1", "2099-12-31", "Test Pharmacist", "TEST-REG-1"}
	}
	withRx := limited()
	rx(withRx)
	if err := withRx.Validate(); err != nil {
		t.Fatalf("licensed prescription sales rejected: %v", err)
	}
	for name, mutate := range map[string]func(*Config){
		"no product list":    func(c *Config) { c.OrderingAllowedSKUs = nil },
		"rx without licence": func(c *Config) { c.RxSales = true },
		"expired licence":    func(c *Config) { rx(c); c.Pharmacy.LicenceValidUntil = "2020-01-01" },
		"no pharmacist":      func(c *Config) { rx(c); c.Pharmacy.PharmacistRegNo = " " },
		"no whatsapp number": func(c *Config) { c.WhatsApp.BusinessNumber = "" },
	} {
		c := limited()
		mutate(c)
		if err := c.Validate(); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}
