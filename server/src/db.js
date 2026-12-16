import { PGlite } from '@electric-sql/pglite';

// PGlite is PostgreSQL compiled to WASM. We use it so that nobody has to
// install a Postgres server to run the project. The SQL is plain Postgres,
// so moving to a real server later only changes this file.

const schema = `
CREATE TABLE IF NOT EXISTS pharmacist (
  id              SERIAL PRIMARY KEY,
  name            TEXT NOT NULL,
  surname         TEXT NOT NULL,
  diploma_number  TEXT NOT NULL UNIQUE,
  username        TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'pharmacist' CHECK (role IN ('pharmacist', 'head')),
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS medicine (
  id                    SERIAL PRIMARY KEY,
  barcode               TEXT NOT NULL UNIQUE,
  name                  TEXT NOT NULL,
  active_ingredient     TEXT NOT NULL,
  unit_price            NUMERIC(10, 2) NOT NULL CHECK (unit_price > 0),
  min_stock_level       INTEGER NOT NULL DEFAULT 0 CHECK (min_stock_level >= 0),
  requires_prescription BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS stock_batch (
  id           SERIAL PRIMARY KEY,
  medicine_id  INTEGER NOT NULL REFERENCES medicine(id),
  batch_number TEXT NOT NULL,
  expiry_date  DATE NOT NULL,
  quantity     INTEGER NOT NULL CHECK (quantity >= 0),
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_by  INTEGER REFERENCES pharmacist(id),
  UNIQUE (medicine_id, batch_number)
);

CREATE TABLE IF NOT EXISTS setting (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Sprint 2, US-14
CREATE TABLE IF NOT EXISTS supplier (
  id      SERIAL PRIMARY KEY,
  name    TEXT NOT NULL,
  phone   TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT ''
);

INSERT INTO setting (key, value) VALUES ('close_to_expiry_days', '90')
ON CONFLICT (key) DO NOTHING;
`;

export async function createDb(dataDir) {
  // no dataDir = in-memory database (used by the tests)
  const db = dataDir ? new PGlite(dataDir) : new PGlite();
  await db.exec(schema);
  return db;
}
