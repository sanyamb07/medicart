package notifications

import (
	"strings"
	"testing"
	"time"
)

func TestBuildRejectsHeaderInjection(t *testing.T) {
	raw, from, rcpts, err := build("OneTrueDose <alerts@onetruedose.com>", Message{
		To:      []string{"owner@example.com"},
		ReplyTo: "visitor@example.com\r\nBcc: victim@example.com",
		Subject: "New enquiry\r\nBcc: victim@example.com",
		Body:    "line one\nBcc: not-a-header\n",
	}, time.Unix(0, 0))
	if err != nil {
		t.Fatal(err)
	}
	head := strings.SplitN(string(raw), "\r\n\r\n", 2)[0]
	for _, line := range strings.Split(head, "\r\n") {
		if strings.HasPrefix(strings.ToLower(line), "bcc:") {
			t.Fatalf("injected header line: %q", line)
		}
	}
	if strings.Contains(head, "Reply-To") {
		t.Fatalf("invalid Reply-To should be dropped:\n%s", head)
	}
	if from != "alerts@onetruedose.com" || len(rcpts) != 1 || rcpts[0] != "owner@example.com" {
		t.Fatalf("envelope: %q %v", from, rcpts)
	}
}

func TestBuildValidMessage(t *testing.T) {
	raw, _, _, err := build("alerts@onetruedose.com", Message{
		To: []string{"a@example.com", "B <b@example.com>"}, ReplyTo: "Jane <jane@example.com>",
		Subject: "Enquiry: Paracetamol — £ test", Body: "Hello\nWorld",
	}, time.Unix(0, 0))
	if err != nil {
		t.Fatal(err)
	}
	s := string(raw)
	for _, want := range []string{"Reply-To: \"Jane\" <jane@example.com>", "Subject: =?utf-8?q?", "Content-Type: text/plain; charset=utf-8", "Hello\r\nWorld"} {
		if !strings.Contains(s, want) {
			t.Errorf("missing %q in:\n%s", want, s)
		}
	}
	if _, _, _, err := build("not an address", Message{To: []string{"a@example.com"}}, time.Now()); err == nil {
		t.Error("bad From accepted")
	}
	if _, _, _, err := build("a@example.com", Message{To: []string{"bad"}}, time.Now()); err == nil {
		t.Error("bad To accepted")
	}
}

func TestDisabledMailerIsNoop(t *testing.T) {
	var m *Mailer
	if m.Enabled() {
		t.Fatal("nil mailer enabled")
	}
	m.SendAsync(Message{To: []string{"a@example.com"}}) // must not panic
}
