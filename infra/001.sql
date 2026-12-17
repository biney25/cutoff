-- The process which handles HTTP has DML permissions only.
CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY,
  username varchar(32) UNIQUE NOT NULL,
  passhash text NOT NULL,
  recovery_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  digest text PRIMARY KEY,
  account uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  issued bigint NOT NULL,
  seen bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_by_member ON sessions(account);
CREATE TABLE IF NOT EXISTS trips (
  id uuid PRIMARY KEY,
  rev int NOT NULL,
  expires bigint NOT NULL,
  data jsonb NOT NULL CHECK (octet_length(data::text) <= 131072),
  invite_hash text,
  CHECK ((data->>'rev')::integer = rev AND (data->>'id')::uuid = id AND (data->>'expires')::bigint = expires)
);
CREATE INDEX IF NOT EXISTS trip_expiry ON trips(expires);
CREATE TABLE IF NOT EXISTS members (
  trip uuid REFERENCES trips ON DELETE CASCADE,
  account uuid REFERENCES accounts ON DELETE RESTRICT,
  generation uuid NOT NULL UNIQUE,
  role text CHECK (role IN ('owner','companion')) NOT NULL,
  PRIMARY KEY(trip, account),
  UNIQUE(trip, role)
);
CREATE INDEX IF NOT EXISTS trips_by_member ON members(account);
CREATE TABLE IF NOT EXISTS receipts (
  account uuid REFERENCES accounts ON DELETE CASCADE,
  op uuid NOT NULL,
  fingerprint text NOT NULL,
  trip uuid NOT NULL,
  rev int NOT NULL,
  generation uuid,
  disposition text NOT NULL CHECK (disposition in ('applied','left','deleted','unchanged')),
  expires bigint NOT NULL,
  PRIMARY KEY(account, op)
);
CREATE INDEX IF NOT EXISTS receipt_expiry ON receipts(expires);
CREATE TABLE IF NOT EXISTS quotas (
  bucket text PRIMARY KEY,
  uses int NOT NULL,
  expires bigint NOT NULL
);
