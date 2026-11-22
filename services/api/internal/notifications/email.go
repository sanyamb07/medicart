// Package notifications sends operational emails to the business (not to
// customers): today, an alert for every website enquiry, so a lead is never
// missed just because nobody opened the admin screen.
//
// It speaks plain SMTP, so any provider works (Resend, Brevo, Postmark,
// Amazon SES, a Google Workspace relay…) and switching provider is a .env
// change. Sending is best-effort and asynchronous: a mail outage never fails
// or slows the request that triggered it; it is logged instead.
package notifications

import (
	"context"
	"crypto/rand"
	"crypto/tls"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"mime"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"time"
)

// SMTPConfig describes the outgoing mail server.
type SMTPConfig struct {
	Host     string
	Port     int
	Username string
	Password string
	From     string // "OneTrueDose <alerts@onetruedose.com>"
	// TLS is "tls" (implicit, e.g. port 465), "starttls" (e.g. 587) or
	// "none" (local test servers only; refused in production by config).
	TLS string
}

// Message is one plain-text email.
type Message struct {
	To      []string
	ReplyTo string // optional; must be a single valid address
	Subject string
	Body    string
}

// Mailer sends messages. Disabled (nil-safe) when not configured.
type Mailer struct {
	cfg     SMTPConfig
	log     *slog.Logger
	enabled bool
	sem     chan struct{} // caps concurrent background sends
}

// NewMailer returns a mailer; with an empty host it is a no-op that logs once.
func NewMailer(cfg SMTPConfig, log *slog.Logger) *Mailer {
	m := &Mailer{cfg: cfg, log: log, enabled: cfg.Host != "", sem: make(chan struct{}, 4)}
	if !m.enabled {
		log.Warn("email notifications disabled (SMTP_HOST not set)")
	}
	return m
}

// Enabled reports whether a mail server is configured.
func (m *Mailer) Enabled() bool { return m != nil && m.enabled }

// SendAsync sends in the background with a timeout. It never blocks the
// caller and never returns an error; failures are logged.
func (m *Mailer) SendAsync(msg Message) {
	if !m.Enabled() {
		return
	}
	select {
	case m.sem <- struct{}{}:
	default:
		m.log.Error("email notification dropped: too many sends in flight", "subject", msg.Subject)
		return
	}
	go func() {
		defer func() { <-m.sem }()
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := m.Send(ctx, msg); err != nil {
			m.log.Error("email notification failed", "subject", msg.Subject, "err", err.Error())
			return
		}
		m.log.Info("email notification sent", "subject", msg.Subject, "recipients", len(msg.To))
	}()
}

// Send delivers one message synchronously.
func (m *Mailer) Send(ctx context.Context, msg Message) error {
	if !m.Enabled() {
		return errors.New("email not configured")
	}
	raw, from, to, err := build(m.cfg.From, msg, time.Now())
	if err != nil {
		return err
	}

	addr := net.JoinHostPort(m.cfg.Host, strconv.Itoa(m.cfg.Port))
	dialer := &net.Dialer{Timeout: 15 * time.Second}
	var conn net.Conn
	if m.cfg.TLS == "tls" {
		conn, err = tls.DialWithDialer(dialer, "tcp", addr, &tls.Config{ServerName: m.cfg.Host, MinVersion: tls.VersionTLS12})
	} else {
		conn, err = dialer.DialContext(ctx, "tcp", addr)
	}
	if err != nil {
		return fmt.Errorf("connect %s: %w", addr, err)
	}
	if dl, ok := ctx.Deadline(); ok {
		_ = conn.SetDeadline(dl)
	}
	c, err := smtp.NewClient(conn, m.cfg.Host)
	if err != nil {
		conn.Close()
		return fmt.Errorf("smtp hello: %w", err)
	}
	defer c.Close()

	if m.cfg.TLS == "starttls" {
		if ok, _ := c.Extension("STARTTLS"); !ok {
			return errors.New("server does not offer STARTTLS; refusing to send credentials in clear text")
		}
		if err := c.StartTLS(&tls.Config{ServerName: m.cfg.Host, MinVersion: tls.VersionTLS12}); err != nil {
			return fmt.Errorf("starttls: %w", err)
		}
	}
	if m.cfg.Username != "" {
		if err := c.Auth(smtp.PlainAuth("", m.cfg.Username, m.cfg.Password, m.cfg.Host)); err != nil {
			return fmt.Errorf("smtp auth: %w", err)
		}
	}
	if err := c.Mail(from); err != nil {
		return fmt.Errorf("MAIL FROM: %w", err)
	}
	for _, rcpt := range to {
		if err := c.Rcpt(rcpt); err != nil {
			return fmt.Errorf("RCPT TO %s: %w", rcpt, err)
		}
	}
	w, err := c.Data()
	if err != nil {
		return fmt.Errorf("DATA: %w", err)
	}
	if _, err := w.Write(raw); err != nil {
		return fmt.Errorf("write message: %w", err)
	}
	if err := w.Close(); err != nil {
		return fmt.Errorf("end DATA: %w", err)
	}
	return c.Quit()
}

// build renders RFC 5322 bytes. Every address is parsed and re-formatted and
// the subject is MIME-encoded, so visitor-supplied text can never inject a
// header (no raw CR/LF reaches the header block).
func build(fromHeader string, msg Message, now time.Time) (raw []byte, envelopeFrom string, rcpts []string, err error) {
	from, err := mail.ParseAddress(fromHeader)
	if err != nil {
		return nil, "", nil, fmt.Errorf("invalid From address: %w", err)
	}
	if len(msg.To) == 0 {
		return nil, "", nil, errors.New("no recipients")
	}
	var toHdr []string
	for _, t := range msg.To {
		a, err := mail.ParseAddress(strings.TrimSpace(t))
		if err != nil {
			return nil, "", nil, fmt.Errorf("invalid recipient %q: %w", t, err)
		}
		rcpts = append(rcpts, a.Address)
		toHdr = append(toHdr, a.String())
	}

	var b strings.Builder
	h := func(k, v string) { b.WriteString(k + ": " + v + "\r\n") }
	h("From", from.String())
	h("To", strings.Join(toHdr, ", "))
	if msg.ReplyTo != "" {
		if a, err := mail.ParseAddress(msg.ReplyTo); err == nil && !strings.ContainsAny(a.Address, "\r\n") {
			h("Reply-To", a.String())
		}
	}
	h("Subject", mime.QEncoding.Encode("utf-8", oneLine(msg.Subject)))
	h("Date", now.UTC().Format(time.RFC1123Z))
	h("Message-ID", "<"+randomID()+"@"+domainOf(from.Address)+">")
	h("MIME-Version", "1.0")
	h("Content-Type", "text/plain; charset=utf-8")
	h("Content-Transfer-Encoding", "quoted-printable")
	h("Auto-Submitted", "auto-generated")
	b.WriteString("\r\n")
	qp := quotedprintable.NewWriter(&b)
	_, _ = qp.Write([]byte(strings.ReplaceAll(msg.Body, "\n", "\r\n")))
	_ = qp.Close()
	return []byte(b.String()), from.Address, rcpts, nil
}

func oneLine(s string) string {
	s = strings.NewReplacer("\r", " ", "\n", " ").Replace(s)
	if len(s) > 150 {
		s = s[:150]
	}
	return s
}

func domainOf(addr string) string {
	if i := strings.LastIndexByte(addr, '@'); i >= 0 {
		return addr[i+1:]
	}
	return "localhost"
}

func randomID() string {
	var b [12]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}
