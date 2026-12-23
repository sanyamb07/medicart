// Package config loads all runtime configuration from environment variables.
//
// Nothing is read from a file at runtime and no secret has a usable default:
// Validate() refuses to start a production process that still carries a
// development placeholder.
package config

import (
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// devSessionSecret is the placeholder shipped in .env.example. Production
// startup fails if it is still in use.
const devSessionSecret = "dev-only-insecure-secret-change-me-0000000000000000"

type Config struct {
	AppEnv             string
	Port               int
	LogLevel           string
	CORSAllowedOrigins []string

	DatabaseURL string
	DBMaxConns  int32
	DBMinConns  int32

	SessionSecret string
	// MFAEncryptionKey is the base64 32-byte AES key for staff TOTP secrets.
	MFAEncryptionKey string
	// MFARequiredForStaff makes two-step verification mandatory for every
	// staff sign-in. Always forced on in production.
	MFARequiredForStaff bool
	// MalwareScanner is "clamd" or "none" (development only).
	MalwareScanner string
	// PublicSiteURL is the storefront origin used in the sitemap.
	PublicSiteURL string
	ClamdAddress  string
	SessionTTL    time.Duration
	CookieDomain  string
	CookieSecure  bool

	BootstrapAdminEmail    string
	BootstrapAdminPassword string

	Storage  StorageConfig
	WhatsApp WhatsAppConfig
	Payments PaymentsConfig
	AI       AIConfig
	Email    EmailConfig
	Commerce CommerceConfig
	RxSales  bool
	// OrderingEnabled=false puts the site in catalogue-only mode: products can
	// be browsed and enquired about, but carts, checkout, payments, customer
	// sign-up and prescription uploads are refused by the API
	// (httpx.CatalogueOnly). It is the production setting until each target
	// market's regulatory and licensing requirements are verified.
	OrderingEnabled bool
	// OrderingAllowedSKUs limits online ordering to these products (empty =
	// the whole catalogue, development only). See internal/orderpolicy.
	OrderingAllowedSKUs []string
	// Pharmacy identifies who is legally responsible for prescription sales.
	// FEATURE_RX_SALES_ENABLED cannot be switched on in production without it.
	Pharmacy PharmacyConfig
	// CustomerAccounts=false refuses customer sign-in (one-time codes),
	// account pages, prescription uploads and affiliate sign-up while guest
	// ordering stays open. Needed where no SMS provider delivers the codes.
	CustomerAccounts bool
	// SupportChatEnabled shows the "Chat with OneTrueDose" support assistant
	// (knowledge base answers, no AI). SUPPORT_CHAT_ENABLED, default true.
	SupportChatEnabled bool
	// BrandName is the storefront name used in customer messages.
	BrandName    string
	DemoDataFlag bool
}

type StorageConfig struct {
	Driver             string // local | s3
	LocalDir           string
	PublicBaseURL      string
	S3Bucket           string
	S3Region           string
	S3Endpoint         string
	S3AccessKeyID      string
	S3SecretAccessKey  string
	PrescriptionURLTTL time.Duration
	MaxUploadBytes     int64
}

type WhatsAppConfig struct {
	Driver             string // link | cloud
	BusinessNumber     string
	PhoneNumberID      string
	AccessToken        string
	WebhookVerifyToken string
	AppSecret          string
	// Quote lists can also go by email or text message (iMessage on iPhone).
	QuoteEmail     string // public address for mailto links; empty = no email link
	QuoteSMSNumber string // digits with country code; empty = BusinessNumber
}

type PaymentsConfig struct {
	Driver            string // mock | razorpay | manual (agreed on WhatsApp, recorded by staff) | none
	Currency          string
	RazorpayKeyID     string
	RazorpayKeySecret string
	WebhookSecret     string
	CallbackBaseURL   string
}

// EmailConfig is the outgoing mail server for business alerts (enquiry
// notifications). Optional: with no SMTP_HOST, alerts are off and enquiries
// are only in the admin screen.
type EmailConfig struct {
	SMTPHost     string
	SMTPPort     int
	SMTPUsername string
	SMTPPassword string
	SMTPTLS      string // tls | starttls | none (none: local test servers only)
	From         string
	EnquiryTo    []string
}

type AIConfig struct {
	// HelperEnabled shows the AI helper (/ai). Off in production unless
	// AI_HELPER_ENABLED=true; on elsewhere. Without Driver=anthropic it
	// reads typed requests with simple rules and cannot read photos.
	HelperEnabled bool
	// Medicine matching: a name with fewer letters is not looked up
	// (MATCH_MIN_LETTERS); spelling suggestions need this trigram similarity
	// (MATCH_TYPO_SIMILARITY, 0.3–0.9).
	MatchMinLetters     int
	MatchTypoSimilarity float64
	Driver              string // mock | anthropic
	Model               string
	AnthropicAPIKey     string
	MaxTokens           int
	Timeout             time.Duration
	RateLimitPerHour    int
	MaxToolIterations   int
}

type CommerceConfig struct {
	DeliveryFeePaise           int64
	FreeDeliveryThresholdPaise int64
	MaxQtyPerItem              int
	ReservationTTL             time.Duration
}

// Load reads the environment. It does not touch the filesystem; `make dev`
// exports .env via the Makefile, and hosting providers inject real variables.
func Load() (*Config, error) {
	c := &Config{
		AppEnv:             str("APP_ENV", "development"),
		Port:               num("API_PORT", 8080),
		LogLevel:           str("LOG_LEVEL", "info"),
		CORSAllowedOrigins: list("CORS_ALLOWED_ORIGINS", "http://localhost:5173"),

		DatabaseURL: str("DATABASE_URL", ""),
		DBMaxConns:  int32(num("DB_MAX_CONNS", 10)),
		DBMinConns:  int32(num("DB_MIN_CONNS", 2)),

		SessionSecret:       str("SESSION_SECRET", ""),
		MFAEncryptionKey:    str("MFA_ENCRYPTION_KEY", ""),
		MFARequiredForStaff: boolean("MFA_REQUIRED_FOR_STAFF", false),
		MalwareScanner:      str("MALWARE_SCANNER", "none"),
		PublicSiteURL:       str("PUBLIC_SITE_URL", "http://localhost:5173"),
		ClamdAddress:        str("CLAMD_ADDRESS", "127.0.0.1:3310"),
		SessionTTL:          time.Duration(num("SESSION_TTL_HOURS", 720)) * time.Hour,
		CookieDomain:        str("COOKIE_DOMAIN", ""),
		CookieSecure:        boolean("COOKIE_SECURE", false),

		BootstrapAdminEmail:    str("BOOTSTRAP_ADMIN_EMAIL", ""),
		BootstrapAdminPassword: str("BOOTSTRAP_ADMIN_PASSWORD", ""),

		Storage: StorageConfig{
			Driver:             str("STORAGE_DRIVER", "local"),
			LocalDir:           str("STORAGE_LOCAL_DIR", "./.localstorage"),
			PublicBaseURL:      str("STORAGE_PUBLIC_BASE_URL", "http://localhost:8080/files"),
			S3Bucket:           str("S3_BUCKET", ""),
			S3Region:           str("S3_REGION", "auto"),
			S3Endpoint:         str("S3_ENDPOINT", ""),
			S3AccessKeyID:      str("S3_ACCESS_KEY_ID", ""),
			S3SecretAccessKey:  str("S3_SECRET_ACCESS_KEY", ""),
			PrescriptionURLTTL: time.Duration(num("PRESCRIPTION_URL_TTL_MINUTES", 10)) * time.Minute,
			MaxUploadBytes:     int64(num("MAX_UPLOAD_BYTES", 10*1024*1024)),
		},
		WhatsApp: WhatsAppConfig{
			Driver:             str("WHATSAPP_DRIVER", "link"),
			BusinessNumber:     digitsOnly(str("WHATSAPP_BUSINESS_NUMBER", "")),
			PhoneNumberID:      str("WHATSAPP_PHONE_NUMBER_ID", ""),
			AccessToken:        str("WHATSAPP_ACCESS_TOKEN", ""),
			WebhookVerifyToken: str("WHATSAPP_WEBHOOK_VERIFY_TOKEN", ""),
			AppSecret:          str("WHATSAPP_APP_SECRET", ""),
			QuoteEmail:         str("QUOTE_EMAIL", ""),
			QuoteSMSNumber:     digitsOnly(str("QUOTE_SMS_NUMBER", "")),
		},
		Payments: PaymentsConfig{
			Driver:            str("PAYMENT_DRIVER", "mock"),
			Currency:          str("PAYMENT_CURRENCY", "INR"),
			RazorpayKeyID:     str("RAZORPAY_KEY_ID", ""),
			RazorpayKeySecret: str("RAZORPAY_KEY_SECRET", ""),
			WebhookSecret:     str("RAZORPAY_WEBHOOK_SECRET", ""),
			CallbackBaseURL:   str("PAYMENT_CALLBACK_BASE_URL", "http://localhost:5173"),
		},
		Email: EmailConfig{
			SMTPHost:     str("SMTP_HOST", ""),
			SMTPPort:     num("SMTP_PORT", 587),
			SMTPUsername: str("SMTP_USERNAME", ""),
			SMTPPassword: str("SMTP_PASSWORD", ""),
			SMTPTLS:      str("SMTP_TLS", "starttls"),
			From:         str("EMAIL_FROM", ""),
			EnquiryTo:    list("ENQUIRY_NOTIFY_TO", ""),
		},
		AI: AIConfig{
			HelperEnabled:       boolean("AI_HELPER_ENABLED", !strings.EqualFold(str("APP_ENV", "development"), "production")),
			Driver:              str("AI_DRIVER", "mock"),
			Model:               str("AI_MODEL", "claude-opus-5-6"),
			AnthropicAPIKey:     str("ANTHROPIC_API_KEY", ""),
			MaxTokens:           num("AI_MAX_TOKENS", 1024),
			Timeout:             time.Duration(num("AI_TIMEOUT_SECONDS", 30)) * time.Second,
			RateLimitPerHour:    num("AI_RATE_LIMIT_PER_HOUR", 40),
			MaxToolIterations:   num("AI_MAX_TOOL_ITERATIONS", 5),
			MatchMinLetters:     num("MATCH_MIN_LETTERS", 3),
			MatchTypoSimilarity: float64(num("MATCH_TYPO_SIMILARITY_PCT", 40)) / 100,
		},
		Commerce: CommerceConfig{
			DeliveryFeePaise:           int64(num("DELIVERY_FEE_PAISE", 4900)),
			FreeDeliveryThresholdPaise: int64(num("FREE_DELIVERY_THRESHOLD_PAISE", 49900)),
			MaxQtyPerItem:              num("MAX_QTY_PER_ITEM", 10),
			ReservationTTL:             time.Duration(num("CART_RESERVATION_MINUTES", 30)) * time.Minute,
		},
		RxSales:             boolean("FEATURE_RX_SALES_ENABLED", false),
		OrderingEnabled:     boolean("FEATURE_ORDERING_ENABLED", true),
		OrderingAllowedSKUs: list("ORDERING_ALLOWED_SKUS", ""),
		Pharmacy: PharmacyConfig{
			LicenceNumbers: str("PHARMACY_LICENCE_NUMBERS", ""), LicenceValidUntil: str("PHARMACY_LICENCE_VALID_UNTIL", ""),
			PharmacistName: str("PHARMACIST_NAME", ""), PharmacistRegNo: str("PHARMACIST_REG_NO", ""),
		},
		CustomerAccounts:   boolean("FEATURE_CUSTOMER_ACCOUNTS_ENABLED", true),
		SupportChatEnabled: boolean("SUPPORT_CHAT_ENABLED", true),
		BrandName:          str("BRAND_NAME", "MediCart"),
		DemoDataFlag:       boolean("FEATURE_DEMO_DATA_BANNER", true),
	}
	return c, c.Validate()
}

// MFAKey decodes MFA_ENCRYPTION_KEY. Outside production, when unset, a key
// is derived from SESSION_SECRET so local development works without extra
// setup; production refuses to start without an explicit key (Validate).
func (c *Config) MFAKey() ([]byte, error) {
	if c.MFAEncryptionKey == "" {
		if c.IsProduction() {
			return nil, nil
		}
		sum := sha256.Sum256([]byte("otd-mfa-dev-key:" + c.SessionSecret))
		return sum[:], nil
	}
	k, err := base64.StdEncoding.DecodeString(c.MFAEncryptionKey)
	if err != nil || len(k) != 32 {
		return nil, fmt.Errorf("MFA_ENCRYPTION_KEY must be 32 bytes, base64-encoded")
	}
	return k, nil
}

// PharmacyConfig is the licence and pharmacist behind prescription sales.
type PharmacyConfig struct {
	LicenceNumbers    string
	LicenceValidUntil string // YYYY-MM-DD
	PharmacistName    string
	PharmacistRegNo   string
}

func (p PharmacyConfig) problems(now time.Time) []string {
	var errs []string
	for name, v := range map[string]string{"PHARMACY_LICENCE_NUMBERS": p.LicenceNumbers,
		"PHARMACIST_NAME": p.PharmacistName, "PHARMACIST_REG_NO": p.PharmacistRegNo} {
		if strings.TrimSpace(v) == "" {
			errs = append(errs, "FEATURE_RX_SALES_ENABLED=true requires "+name)
		}
	}
	until, err := time.Parse("2006-01-02", p.LicenceValidUntil)
	if err != nil {
		errs = append(errs, "FEATURE_RX_SALES_ENABLED=true requires PHARMACY_LICENCE_VALID_UNTIL (YYYY-MM-DD)")
	} else if !now.Before(until.AddDate(0, 0, 1)) {
		errs = append(errs, "PHARMACY_LICENCE_VALID_UNTIL has passed: prescription sales cannot run on an expired licence")
	}
	return errs
}

func (c *Config) IsProduction() bool { return strings.EqualFold(c.AppEnv, "production") }

// Validate rejects configurations that would be unsafe or simply broken.
// Credential-dependent integrations are *not* required: each falls back to a
// clearly-labelled local driver so the platform runs without paid accounts.
func (c *Config) Validate() error {
	var errs []string

	if c.DatabaseURL == "" {
		errs = append(errs, "DATABASE_URL is required")
	}
	if c.Port < 1 || c.Port > 65535 {
		errs = append(errs, "API_PORT must be 1-65535")
	}
	if len(c.SessionSecret) < 32 {
		errs = append(errs, "SESSION_SECRET must be at least 32 characters")
	}
	if !oneOf(c.Storage.Driver, "local", "s3") {
		errs = append(errs, "STORAGE_DRIVER must be local or s3")
	}
	if !oneOf(c.WhatsApp.Driver, "link", "cloud") {
		errs = append(errs, "WHATSAPP_DRIVER must be link or cloud")
	}
	if !oneOf(c.Payments.Driver, "mock", "razorpay", "manual", "none") {
		errs = append(errs, "PAYMENT_DRIVER must be mock, razorpay, manual or none")
	}
	// "none" means no payment can ever be taken. It is only coherent when the
	// routes that would need a payment are switched off too.
	if c.Payments.Driver == "none" && c.OrderingEnabled {
		errs = append(errs, "PAYMENT_DRIVER=none requires FEATURE_ORDERING_ENABLED=false")
	}
	// Manual payment may only be used for an explicit list of products.
	// Prescription products have their own list (products.online_rx_approved)
	// and go ahead only after a pharmacist approves the order's prescription.
	if c.Payments.Driver == "manual" && c.OrderingEnabled && len(c.OrderingAllowedSKUs) == 0 {
		errs = append(errs, "PAYMENT_DRIVER=manual requires ORDERING_ALLOWED_SKUS")
	}
	if c.RxSales && (c.IsProduction() || c.Payments.Driver == "manual") {
		errs = append(errs, c.Pharmacy.problems(time.Now())...)
	}
	if c.RxSales && !c.OrderingEnabled {
		errs = append(errs, "FEATURE_RX_SALES_ENABLED=true contradicts FEATURE_ORDERING_ENABLED=false")
	}
	if !oneOf(c.AI.Driver, "mock", "anthropic") {
		errs = append(errs, "AI_DRIVER must be mock or anthropic")
	}
	if c.AI.MatchMinLetters != 0 && (c.AI.MatchMinLetters < 2 || c.AI.MatchMinLetters > 6) {
		errs = append(errs, "MATCH_MIN_LETTERS must be 2–6")
	}
	if c.AI.MatchTypoSimilarity != 0 && (c.AI.MatchTypoSimilarity < 0.3 || c.AI.MatchTypoSimilarity > 0.9) {
		errs = append(errs, "MATCH_TYPO_SIMILARITY_PCT must be 30–90")
	}
	if !oneOf(c.MalwareScanner, "clamd", "none") {
		errs = append(errs, "MALWARE_SCANNER must be clamd or none")
	}
	if c.Commerce.MaxQtyPerItem < 1 {
		errs = append(errs, "MAX_QTY_PER_ITEM must be >= 1")
	}

	// Each non-default driver needs its credentials, whatever the environment —
	// a half-configured gateway fails at the worst possible moment otherwise.
	if c.Storage.Driver == "s3" {
		if c.Storage.S3Bucket == "" || c.Storage.S3AccessKeyID == "" || c.Storage.S3SecretAccessKey == "" {
			errs = append(errs, "STORAGE_DRIVER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY")
		}
	}
	if c.Payments.Driver == "razorpay" {
		if c.Payments.RazorpayKeyID == "" || c.Payments.RazorpayKeySecret == "" {
			errs = append(errs, "PAYMENT_DRIVER=razorpay requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET")
		}
		if c.Payments.WebhookSecret == "" {
			errs = append(errs, "PAYMENT_DRIVER=razorpay requires RAZORPAY_WEBHOOK_SECRET (webhooks are rejected without it)")
		}
	}
	if c.WhatsApp.Driver == "cloud" {
		if c.WhatsApp.PhoneNumberID == "" || c.WhatsApp.AccessToken == "" {
			errs = append(errs, "WHATSAPP_DRIVER=cloud requires WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN")
		}
	}
	if c.Email.SMTPHost != "" {
		if c.Email.From == "" || len(c.Email.EnquiryTo) == 0 {
			errs = append(errs, "SMTP_HOST requires EMAIL_FROM and ENQUIRY_NOTIFY_TO")
		}
		if !oneOf(c.Email.SMTPTLS, "tls", "starttls", "none") {
			errs = append(errs, "SMTP_TLS must be tls, starttls or none")
		}
		if c.Email.SMTPPort < 1 || c.Email.SMTPPort > 65535 {
			errs = append(errs, "SMTP_PORT must be 1-65535")
		}
	} else if len(c.Email.EnquiryTo) > 0 {
		errs = append(errs, "ENQUIRY_NOTIFY_TO is set but SMTP_HOST is not (alerts would silently never send)")
	}
	// Locally the SDK can also use an `ant auth login` sign-in; a server needs a key.
	if c.AI.Driver == "anthropic" && c.AI.AnthropicAPIKey == "" && c.IsProduction() {
		errs = append(errs, "AI_DRIVER=anthropic requires ANTHROPIC_API_KEY")
	}
	if c.WhatsApp.BusinessNumber == "" && c.OrderingEnabled {
		errs = append(errs, "WHATSAPP_BUSINESS_NUMBER is required to build the order handoff link")
	}

	// Production-only hardening.
	if c.IsProduction() {
		if c.SessionSecret == devSessionSecret {
			errs = append(errs, "SESSION_SECRET is still the development placeholder")
		}
		if !c.CookieSecure {
			errs = append(errs, "COOKIE_SECURE must be true in production")
		}
		if c.Payments.Driver == "mock" {
			errs = append(errs, "PAYMENT_DRIVER=mock is a sandbox and cannot run in production")
		}
		if c.MalwareScanner != "clamd" {
			errs = append(errs, "MALWARE_SCANNER must be clamd in production (uploads are never stored unscanned)")
		}
		if !c.MFARequiredForStaff {
			errs = append(errs, "MFA_REQUIRED_FOR_STAFF must be true in production")
		}
		if k, err := c.MFAKey(); err != nil || k == nil {
			errs = append(errs, "MFA_ENCRYPTION_KEY must be set in production (32 random bytes, base64: openssl rand -base64 32)")
		}
		for _, o := range c.CORSAllowedOrigins {
			if o == "*" {
				errs = append(errs, "CORS_ALLOWED_ORIGINS must not be '*' in production (credentials are sent)")
			}
			if strings.HasPrefix(o, "http://") && !strings.Contains(o, "localhost") {
				errs = append(errs, fmt.Sprintf("CORS origin %q must use https in production", o))
			}
		}
		if c.Email.SMTPHost != "" && c.Email.SMTPTLS == "none" {
			errs = append(errs, "SMTP_TLS=none is for local test servers only (credentials would cross the internet in clear text)")
		}
		if c.BootstrapAdminPassword != "" {
			errs = append(errs, "BOOTSTRAP_ADMIN_PASSWORD must be removed from the environment after the first admin is created")
		}
	}

	if len(errs) > 0 {
		return errors.New("invalid configuration:\n  - " + strings.Join(errs, "\n  - "))
	}
	return nil
}

// Summary is a redacted, loggable view of the active configuration. It reports
// whether each secret is present, never its value.
func (c *Config) Summary() []any {
	return []any{
		"env", c.AppEnv,
		"port", c.Port,
		"storage_driver", c.Storage.Driver,
		"payment_driver", c.Payments.Driver,
		"whatsapp_driver", c.WhatsApp.Driver,
		"ai_driver", c.AI.Driver,
		"rx_sales_enabled", c.RxSales,
		"ordering_enabled", c.OrderingEnabled,
		"enquiry_email_alerts", c.Email.SMTPHost != "",
		"cors_origins", strings.Join(c.CORSAllowedOrigins, ","),
		"razorpay_configured", c.Payments.RazorpayKeyID != "",
		"anthropic_configured", c.AI.AnthropicAPIKey != "",
		"whatsapp_cloud_configured", c.WhatsApp.AccessToken != "",
	}
}

// ---- env helpers ----

func str(k, def string) string {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		return v
	}
	return def
}

func num(k string, def int) int {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func boolean(k string, def bool) bool {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return def
}

func list(k, def string) []string {
	raw := str(k, def)
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

func oneOf(v string, allowed ...string) bool {
	for _, a := range allowed {
		if v == a {
			return true
		}
	}
	return false
}

func digitsOnly(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}
