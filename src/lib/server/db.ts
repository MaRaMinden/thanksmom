import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** Minimal DB interface. This file is the only importer of node:sqlite (SPEC §3). */
export type Param = SQLInputValue;

export interface Db {
	exec(sql: string): void;
	get<T = Record<string, unknown>>(sql: string, ...params: Param[]): T | undefined;
	all<T = Record<string, unknown>>(sql: string, ...params: Param[]): T[];
	run(sql: string, ...params: Param[]): { changes: number };
	/** Runs fn in a transaction: commits on return, rolls back completely if fn throws. Nested calls join the outer one. */
	transaction<T>(fn: () => T): T;
	close(): void;
}

export function openDb(file: string): Db {
	const sqlite = new DatabaseSync(file);
	sqlite.exec('PRAGMA foreign_keys = ON');
	if (file !== ':memory:') sqlite.exec('PRAGMA journal_mode = WAL');
	let depth = 0;
	return {
		exec: (sql) => sqlite.exec(sql),
		get: <T>(sql: string, ...params: Param[]) =>
			sqlite.prepare(sql).get(...params) as T | undefined,
		all: <T>(sql: string, ...params: Param[]) => sqlite.prepare(sql).all(...params) as T[],
		run: (sql, ...params) => ({ changes: Number(sqlite.prepare(sql).run(...params).changes) }),
		transaction<T>(fn: () => T): T {
			if (depth > 0) return fn();
			sqlite.exec('BEGIN IMMEDIATE');
			depth++;
			try {
				const out = fn();
				sqlite.exec('COMMIT');
				return out;
			} catch (e) {
				sqlite.exec('ROLLBACK');
				throw e;
			} finally {
				depth--;
			}
		},
		close: () => sqlite.close()
	};
}
