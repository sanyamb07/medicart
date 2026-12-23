-- Help chat: record health conversations, emergency advice and product
-- information questions (counts only; their text is never stored).
ALTER TABLE support_events DROP CONSTRAINT IF EXISTS support_events_kind_check;
ALTER TABLE support_events ADD CONSTRAINT support_events_kind_check CHECK (kind IN (
  'question', 'answered', 'unanswered', 'quick_action', 'escalated', 'report', 'status_check',
  'medicine_redirect', 'clinical', 'health', 'emergency', 'product_info'));
