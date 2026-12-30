package integration_test

import (
	"context"
	"strings"
	"testing"

	"github.com/sanyam/medicart/services/api/internal/support"
	"github.com/sanyam/medicart/services/api/internal/tenancy"
)

// Default answers are copied into the database once, so a change to the
// WhatsApp answer must also replace the copy already stored there, and must
// leave an answer that staff rewrote alone.
func TestStoredWhatsAppAnswerIsReplaced(t *testing.T) {
	ctx, repo := context.Background(), support.NewRepo(pool)
	answer := func() (a string) {
		t.Helper()
		if err := pool.QueryRow(ctx, `SELECT answer FROM faqs WHERE business_id = $1 AND slug = 'whatsapp'`, tenancy.DefaultBusinessID).Scan(&a); err != nil {
			t.Fatal(err)
		}
		return a
	}
	refresh := func(stored string) string {
		t.Helper()
		if _, err := pool.Exec(ctx, `UPDATE faqs SET answer = $2 WHERE business_id = $1 AND slug = 'whatsapp'`, tenancy.DefaultBusinessID, stored); err != nil {
			t.Fatal(err)
		}
		if err := repo.EnsureDefaults(ctx, tenancy.DefaultBusinessID); err != nil {
			t.Fatal(err)
		}
		return answer()
	}
	if err := repo.EnsureDefaults(ctx, tenancy.DefaultBusinessID); err != nil {
		t.Fatal(err)
	}
	current := answer()
	// The text that was live until 30 December 2026.
	old := "Yes. Choose WhatsApp when you send your enquiry and WhatsApp opens with your medicine list and enquiry reference already written, addressed to {{whatsapp}}. You press send.\n" +
		"Your enquiry is saved on our side first. A member of the team reads WhatsApp messages and replies there with the supplier's quotation; messages are not processed automatically. You can also attach your prescription in the WhatsApp chat."
	if got := refresh(old); got != current || strings.Contains(got, "opens with your medicine list") {
		t.Errorf("the old answer is still stored: %q", got)
	}
	// The text that replaced it for a while.
	second := "Yes. Choose WhatsApp when you send your enquiry and WhatsApp opens with your name and enquiry reference already written, addressed to {{whatsapp}}. You press send. Your medicine list isn't in the message: it stays with your saved enquiry.\n" +
		"Your enquiry is saved on our side first. A member of the team reads WhatsApp messages, looks up your enquiry by its reference and replies there with the next step; messages are not processed automatically. You can also attach your prescription in the WhatsApp chat."
	if got := refresh(second); got != current || strings.Contains(got, "attach your prescription in the WhatsApp") {
		t.Errorf("the second answer is still stored: %q", got)
	}
	if got := refresh("Written by staff."); got != "Written by staff." {
		t.Errorf("a staff answer was replaced: %q", got)
	}
	refresh(old)
}
