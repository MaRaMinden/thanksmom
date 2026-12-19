CREATE TABLE decisions (
	id TEXT PRIMARY KEY,
	owner_id TEXT NOT NULL DEFAULT 'owner',
	share_token TEXT UNIQUE NULL,
	version INTEGER NOT NULL DEFAULT 1,
	doc TEXT NOT NULL,
	created_at TEXT,
	updated_at TEXT
);

CREATE TABLE ratings (
	decision_id TEXT REFERENCES decisions(id) ON DELETE CASCADE,
	rater_id TEXT NOT NULL,
	version INTEGER NOT NULL DEFAULT 1,
	doc TEXT NOT NULL,
	updated_at TEXT,
	PRIMARY KEY (decision_id, rater_id)
);

CREATE TABLE templates (
	id TEXT PRIMARY KEY,
	name TEXT,
	description TEXT,
	payload TEXT NOT NULL,
	created_at TEXT
);

CREATE TABLE attachments (
	id TEXT PRIMARY KEY,
	decision_id TEXT REFERENCES decisions(id) ON DELETE CASCADE,
	filename TEXT,
	mime TEXT,
	size_bytes INTEGER,
	created_at TEXT
);

CREATE INDEX attachments_decision ON attachments(decision_id);
