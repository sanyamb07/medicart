UPDATE support_events SET kind = 'clinical' WHERE kind IN ('health', 'emergency', 'product_info');
ALTER TABLE support_events DROP CONSTRAINT IF EXISTS support_events_kind_check;
ALTER TABLE support_events ADD CONSTRAINT support_events_kind_check CHECK (kind IN (
  'question', 'answered', 'unanswered', 'quick_action', 'escalated', 'report', 'status_check',
  'medicine_redirect', 'clinical'));
