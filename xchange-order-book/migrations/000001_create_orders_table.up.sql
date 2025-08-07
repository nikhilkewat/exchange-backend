CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE
    orders (
        id SERIAL PRIMARY KEY,
        user_id BIGINT NOT NULL,
        market VARCHAR(50) NOT NULL,
        order_type VARCHAR(20) NOT NULL,
        bid BOOLEAN NOT NULL,
        size DOUBLE PRECISION NOT NULL,
        price DOUBLE PRECISION NOT NULL,
        timestamp BIGINT NOT NULL
    );