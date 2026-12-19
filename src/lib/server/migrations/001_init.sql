CREATE TABLE thanksmomns (
	id TEXT PRIMARY KEY,
	owner_id TEXT NOT NULL DEFAULT 'owner',
	share_token TEXT UNIQUE NULL,
	version INTEGER NOT NULL DEFAULT 1,
	doc TEXT NOT NULL,
	created_at TEXT,
	updated_at TEXT
);

CREATE TABLE ratings (
	thanksmomn_id TEXT REFERENCES thanksmomns(id) ON DELETE CASCADE,
	rater_id TEXT NOT NULL,
	version INTEGER NOT NULL DEFAULT 1,
	doc TEXT NOT NULL,
	updated_at TEXT,
	PRIMARY KEY (thanksmomn_id, rater_id)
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
	thanksmomn_id TEXT REFERENCES thanksmomns(id) ON DELETE CASCADE,
	filename TEXT,
	mime TEXT,
	size_bytes INTEGER,
	created_at TEXT
);

CREATE INDEX attachments_thanksmomn ON attachments(thanksmomn_id);
