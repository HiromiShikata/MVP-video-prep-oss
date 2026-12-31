CREATE TABLE sign_in_attempts (
  email TEXT PRIMARY KEY NOT NULL,
  failure_count INTEGER NOT NULL,
  window_started_at TEXT NOT NULL,
  locked_until TEXT
);
