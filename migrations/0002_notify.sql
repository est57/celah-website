-- Remembers when the last moderation email was sent, to send at most one
-- email per cooldown period.
CREATE TABLE notify_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_sent INTEGER NOT NULL DEFAULT 0
);
INSERT INTO notify_state (id, last_sent) VALUES (1, 0);
