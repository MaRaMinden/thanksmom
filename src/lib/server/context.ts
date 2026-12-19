import { mkdirSync } from 'node:fs';
import { config } from './config';
import { openDb } from './db';
import { runMigrations } from './migrate';
import { createRepo, type Repo } from './repo';

let repo: Repo | undefined;

/** Lazily opens the DB, runs migrations and the attachment sweep once per process. */
export function getRepo(): Repo {
	if (!repo) {
		mkdirSync(config.dataDir, { recursive: true });
		const db = openDb(config.dbFile);
		runMigrations(db);
		repo = createRepo({ db, filesDir: config.filesDir, maxUploadBytes: config.maxUploadBytes });
		repo.sweepAttachments();
	}
	return repo;
}
