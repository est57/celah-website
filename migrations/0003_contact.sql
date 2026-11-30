-- Contact form: only a timestamp and a daily-rotating IP hash are kept, to
-- limit spam. Message contents are emailed, never stored.
CREATE TABLE contact_log (
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX contact_log_ip ON contact_log (ip_hash, created_at);
