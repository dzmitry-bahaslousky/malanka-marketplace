CREATE TABLE orders (id bigserial PRIMARY KEY, customer_id bigint NOT NULL, email text NOT NULL, total_cents bigint NOT NULL, status text NOT NULL);
CREATE TABLE order_lines (order_id bigint REFERENCES orders, product_id bigint NOT NULL, quantity int NOT NULL, PRIMARY KEY (order_id, product_id));
CREATE TABLE stock (product_id bigint PRIMARY KEY, quantity int NOT NULL CHECK (quantity >= 0));
CREATE TABLE journal (
  id bigserial PRIMARY KEY, kind text NOT NULL, body jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE journal_delivery (
  journal_id bigint REFERENCES journal, listener text NOT NULL, attempts int NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(), done_at timestamptz, PRIMARY KEY (journal_id, listener));
