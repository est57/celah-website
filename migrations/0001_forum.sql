-- Forum: anonymous topics and replies, moderated before they appear.
CREATE TABLE topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author TEXT,
  lang TEXT NOT NULL DEFAULT 'id',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reply_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_activity INTEGER NOT NULL,
  ip_hash TEXT NOT NULL
);
CREATE INDEX topics_list ON topics (status, last_activity DESC);
CREATE INDEX topics_category ON topics (status, category, last_activity DESC);
CREATE INDEX topics_ip ON topics (ip_hash, created_at);

CREATE TABLE replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topics (id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  author TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at INTEGER NOT NULL,
  ip_hash TEXT NOT NULL
);
CREATE INDEX replies_topic ON replies (topic_id, status, created_at);
CREATE INDEX replies_status ON replies (status, created_at);
CREATE INDEX replies_ip ON replies (ip_hash, created_at);

CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('topic', 'reply')),
  target_id INTEGER NOT NULL,
  reason TEXT,
  created_at INTEGER NOT NULL,
  ip_hash TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX reports_open ON reports (resolved, created_at);
CREATE INDEX reports_ip ON reports (ip_hash, created_at);

-- Failed admin logins, to slow down guessing.
CREATE TABLE admin_failures (
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX admin_failures_ip ON admin_failures (ip_hash, created_at);
