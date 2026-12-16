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

-- Sprint 2, US-04 / US-06
CREATE TABLE IF NOT EXISTS sale (
  id             SERIAL PRIMARY KEY,
  sale_number    TEXT NOT NULL UNIQUE,
  date_time      TIMESTAMPTZ NOT NULL DEFAULT now(),
  total_amount   NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'card')),
  pharmacist_id  INTEGER NOT NULL REFERENCES pharmacist(id)
);

-- every line is taken from exactly one stock batch (domain model)
CREATE TABLE IF NOT EXISTS sale_line_item (
  id                 SERIAL PRIMARY KEY,
  sale_id            INTEGER NOT NULL REFERENCES sale(id),
  stock_batch_id     INTEGER NOT NULL REFERENCES stock_batch(id),
  quantity           INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_at_sale NUMERIC(10, 2) NOT NULL CHECK (unit_price_at_sale > 0)
);

-- Sprint 2, US-01
CREATE TABLE IF NOT EXISTS doctor (
  id        SERIAL PRIMARY KEY,
  name      TEXT NOT NULL,
  surname   TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS patient (
  id          SERIAL PRIMARY KEY,
  national_id CHAR(11) NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  surname     TEXT NOT NULL,
  phone       TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS prescription (
  id                  SERIAL PRIMARY KEY,
  prescription_number TEXT NOT NULL UNIQUE,
  issue_date          DATE NOT NULL,
  type                TEXT NOT NULL CHECK (type IN ('normal', 'red', 'green')),
  doctor_id           INTEGER NOT NULL REFERENCES doctor(id),
  patient_id          INTEGER NOT NULL REFERENCES patient(id),
  entered_by          INTEGER REFERENCES pharmacist(id),
  entered_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prescription_item (
  id              SERIAL PRIMARY KEY,
  prescription_id INTEGER NOT NULL REFERENCES prescription(id),
  medicine_id     INTEGER NOT NULL REFERENCES medicine(id),
  quantity        INTEGER NOT NULL CHECK (quantity > 0),
  dosage          TEXT NOT NULL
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
