-- Reverts 000016. Fails (by design) if any non-INR order/payment/refund
-- exists, since the restored INR-only checks would no longer hold.
ALTER TABLE serviceable_pin_codes DROP COLUMN IF EXISTS market_code;
DROP TRIGGER IF EXISTS refunds_currency_guard ON refunds;
DROP TRIGGER IF EXISTS payment_attempts_currency_guard ON payment_attempts;
DROP TRIGGER IF EXISTS order_items_currency_guard ON order_items;
DROP FUNCTION IF EXISTS child_currency_matches_order();
DROP TRIGGER IF EXISTS orders_currency_guard ON orders;
DROP FUNCTION IF EXISTS orders_currency_guard();
ALTER TABLE refunds          DROP CONSTRAINT IF EXISTS refunds_currency_fk;
ALTER TABLE payment_attempts DROP CONSTRAINT IF EXISTS payment_attempts_currency_fk;
ALTER TABLE carts            DROP CONSTRAINT IF EXISTS carts_currency_fk;
ALTER TABLE order_items      DROP CONSTRAINT IF EXISTS order_items_currency_fk;
ALTER TABLE orders           DROP CONSTRAINT IF EXISTS orders_currency_fk;
ALTER TABLE refunds          ADD CONSTRAINT refund_currency_inr  CHECK (currency = 'INR');
ALTER TABLE payment_attempts ADD CONSTRAINT payment_currency_inr CHECK (currency = 'INR');
ALTER TABLE orders           ADD CONSTRAINT orders_currency_inr  CHECK (currency = 'INR');
