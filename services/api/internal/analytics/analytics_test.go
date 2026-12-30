package analytics

import "testing"

// Every event the site sends must be on the closed list, or it is dropped.
func TestSiteEventsAreAllowed(t *testing.T) {
	for _, e := range []string{
		"home_viewed", "search_performed", "search_no_results", "search_result_selected",
		"product_viewed", "manufacturer_viewed", "maker_saved",
		"quote_added", "quote_list_viewed", "quote_review_opened", "quote_sent", "quote_failed", "quote_repeated",
		"assistant_opened", "assistant_message_sent", "support_request_sent",
		"contact_enquiry_sent", "contact_enquiry_failed",
		"price_request_started", "price_request_sent", "price_request_failed",
		"business_enquiry_started", "business_enquiry_submitted", "business_enquiry_failed",
	} {
		if !allowedEvents[e] {
			t.Errorf("event %q is not allowed", e)
		}
	}
	if allowedEvents["search_query_text"] {
		t.Error("free-text events must not be allowed")
	}
}

func TestCountryCode(t *testing.T) {
	for in, want := range map[string]string{"IN": "IN", "US": "US", "": "", "XX": "", "T1": "", "us": "", "USA": "", "192.0.2.1": ""} {
		if got := countryCode(in); got != want {
			t.Errorf("countryCode(%q) = %q, want %q", in, got, want)
		}
	}
}
