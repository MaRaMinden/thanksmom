import type { Db } from './db';

export interface Migration {
	version: number;
	sql: string;
}

const files = import.meta.glob('./migrations/*.sql', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

/** Numbered `NNN_name.sql` files, sorted by number. */
export const migrations: Migration[] = Object.entries(files)
	.map(([path, sql]) => ({ version: Number(/(\d+)_[^/]*\.sql$/.exec(path)?.[1]), sql }))
	.sort((a, b) => a.version - b.version);

/** Applies pending migrations, tracking progress in PRAGMA user_version. Idempotent. */
export function runMigrations(db: Db, list: Migration[] = migrations): number {
	let current = db.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
	for (const m of list) {
		if (m.version <= current) continue;
		db.transaction(() => {
			db.exec(m.sql);
			db.exec(`PRAGMA user_version = ${m.version}`);
		});
		current = m.version;
	}
	return current;
}
