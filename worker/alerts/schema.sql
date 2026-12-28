CREATE TABLE IF NOT EXISTS journeys (
  id TEXT PRIMARY KEY,
  endpoint_hash TEXT NOT NULL UNIQUE,
  subscription TEXT NOT NULL,
  legs TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '{}',
  boarded INTEGER NOT NULL DEFAULT 0,
  next_check INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS journeys_due ON journeys(next_check, expires);
CREATE INDEX IF NOT EXISTS journeys_expiry ON journeys(expires);
CREATE TABLE IF NOT EXISTS alert_meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
