package config

import (
	"strings"
	"testing"
)

func prodConfig() *Config {
	return &Config{
		AppEnv: "production", Port: 8080, DatabaseURL: "postgres://x",
		SessionSecret: strings.Repeat("s", 48), CookieSecure: true,
		CORSAllowedOrigins:  []string{"https://onetruedose.com"},
		Storage:             StorageConfig{Driver: "local"},
		WhatsApp:            WhatsAppConfig{Driver: "link", BusinessNumber: "910000000000"},
		Payments:            PaymentsConfig{Driver: "mock"},
		AI:                  AIConfig{Driver: "mock"},
		Commerce:            CommerceConfig{MaxQtyPerItem: 10},
		MFARequiredForStaff: true,
		MFAEncryptionKey:    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
		MalwareScanner:      "clamd",
	}
}

func TestProductionRequiresMFAAndScanning(t *testing.T) {
	for name, mutate := range map[string]func(*Config){
		"mfa optional":      func(c *Config) { c.MFARequiredForStaff = false },
		"no mfa key":        func(c *Config) { c.MFAEncryptionKey = "" },
		"short mfa key":     func(c *Config) { c.MFAEncryptionKey = "c2hvcnQ=" },
		"scanning disabled": func(c *Config) { c.MalwareScanner = "none" },
		"unknown scanner":   func(c *Config) { c.MalwareScanner = "virustotal" },
	} {
		c := prodConfig()
		mutate(c)
		if err := c.Validate(); err == nil {
			t.Errorf("%s: production config accepted", name)
		}
	}
	c := prodConfig()
	err := c.Validate()
	if err != nil && (strings.Contains(err.Error(), "MFA") || strings.Contains(err.Error(), "MALWARE")) {
		t.Fatalf("valid security settings rejected: %v", err)
	}
	if k, err := c.MFAKey(); err != nil || len(k) != 32 {
		t.Fatalf("mfa key: %v %v", k, err)
	}
}

func TestDevelopmentDerivesMFAKey(t *testing.T) {
	c := &Config{AppEnv: "development", SessionSecret: strings.Repeat("d", 40)}
	k, err := c.MFAKey()
	if err != nil || len(k) != 32 {
		t.Fatalf("dev key: %v %v", k, err)
	}
}
