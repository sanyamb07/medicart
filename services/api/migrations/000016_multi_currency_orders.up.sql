-- 000016 Orders, payments and refunds carry their market's currency.
--
-- 000004/000005 pinned these to INR with CHECK constraints. They are replaced
-- by foreign keys to currencies plus guards that the currency equals the
-- serving business's market currency, so a non-INR amount can never be
-- recorded as INR (or vice versa). Existing rows are all INR and satisfy both.

ALTER TABLE orders           DROP CONSTRAINT orders_currency_inr;
ALTER TABLE payment_attempts DROP CONSTRAINT payment_currency_inr;
ALTER TABLE refunds          DROP CONSTRAINT refund_currency_inr;

ALTER TABLE orders           ADD CONSTRAINT orders_currency_fk           FOREIGN KEY (currency) REFERENCES currencies(code);
ALTER TABLE order_items      ADD CONSTRAINT order_items_currency_fk      FOREIGN KEY (currency) REFERENCES currencies(code);
ALTER TABLE carts            ADD CONSTRAINT carts_currency_fk            FOREIGN KEY (currency) REFERENCES currencies(code);
ALTER TABLE payment_attempts ADD CONSTRAINT payment_attempts_currency_fk FOREIGN KEY (currency) REFERENCES currencies(code);
ALTER TABLE refunds          ADD CONSTRAINT refunds_currency_fk          FOREIGN KEY (currency) REFERENCES currencies(code);

-- An order's currency is its business's market currency.
CREATE FUNCTION orders_currency_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE market_currency CHAR(3);
BEGIN
  SELECT m.default_currency INTO market_currency
    FROM businesses b JOIN markets m ON m.code = b.market_code WHERE b.id = NEW.business_id;
  IF NEW.currency IS DISTINCT FROM market_currency THEN
    RAISE EXCEPTION 'order currency % does not match market currency %', NEW.currency, market_currency
      USING ERRCODE = 'MK003';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER orders_currency_guard BEFORE INSERT OR UPDATE OF currency, business_id ON orders
  FOR EACH ROW EXECUTE FUNCTION orders_currency_guard();

-- Order lines, payment attempts and refunds share their order's currency.
CREATE FUNCTION child_currency_matches_order() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE order_currency CHAR(3);
BEGIN
  SELECT currency INTO order_currency FROM orders WHERE id = NEW.order_id;
  IF NEW.currency IS DISTINCT FROM order_currency THEN
    RAISE EXCEPTION '% currency % does not match order currency %', TG_TABLE_NAME, NEW.currency, order_currency
      USING ERRCODE = 'MK003';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER order_items_currency_guard BEFORE INSERT OR UPDATE OF currency ON order_items
  FOR EACH ROW EXECUTE FUNCTION child_currency_matches_order();
CREATE TRIGGER payment_attempts_currency_guard BEFORE INSERT OR UPDATE OF currency ON payment_attempts
  FOR EACH ROW EXECUTE FUNCTION child_currency_matches_order();
CREATE TRIGGER refunds_currency_guard BEFORE INSERT OR UPDATE OF currency ON refunds
  FOR EACH ROW EXECUTE FUNCTION child_currency_matches_order();

-- The PIN table is India's. Make that explicit so another market's postal
-- code can never match it; other markets get their own coverage data when
-- (and only when) a carrier is contracted there.
ALTER TABLE serviceable_pin_codes
  ADD COLUMN market_code CHAR(2) NOT NULL DEFAULT 'IN' REFERENCES markets(code)
  CONSTRAINT serviceable_pin_codes_india_only CHECK (market_code = 'IN');
