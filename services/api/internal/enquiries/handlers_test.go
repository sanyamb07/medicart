package enquiries

import "testing"

func TestFieldSanitising(t *testing.T) {
	if got := singleLine("  Bot\r\nBcc: victim@example.com\x00 "); got != "Bot  Bcc: victim@example.com" {
		t.Errorf("singleLine = %q", got)
	}
	if got := stripControls("line 1\r\nline 2\tend\x07", true); got != "line 1\nline 2\tend" {
		t.Errorf("stripControls = %q", got)
	}
}
