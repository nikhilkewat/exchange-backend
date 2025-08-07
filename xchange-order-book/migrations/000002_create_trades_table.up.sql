CREATE TABLE trades (
    id SERIAL PRIMARY KEY,
    order_id BIGINT REFERENCES orders(id),
    matched_order_id BIGINT REFERENCES orders(id),
    price DOUBLE PRECISION NOT NULL,
    size DOUBLE PRECISION NOT NULL,
    timestamp BIGINT NOT NULL
);