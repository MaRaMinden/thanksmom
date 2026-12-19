import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb } from '../db';
import { migrations, runMigrations } from '../migrate';

const dirs: string[] = [];
const tmp = () => {
	const d = mkdtempSync(join(tmpdir(), 'thanksmom-db-'));
	dirs.push(d);
	return d;
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const userVersion = (db: ReturnType<typeof openDb>) =>
	db.get<{ user_version: number }>('PRAGMA user_version')!.user_version;

describe('migrations', () => {
	it('run on an empty DB and running them twice is a no-op', () => {
		const db = openDb(join(tmp(), 'a.sqlite'));
		const latest = migrations.at(-1)!.version;
		expect(runMigrations(db)).toBe(latest);
		expect(userVersion(db)).toBe(latest);
		const tables = db
			.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'")
			.map((t) => t.name);
		expect(tables).toEqual(
			expect.arrayContaining(['thanksmomns', 'ratings', 'templates', 'attachments'])
		);
		expect(() => runMigrations(db)).not.toThrow();
		expect(userVersion(db)).toBe(latest);
		db.close();
	});

	it('applies only pending migrations, in order', () => {
		const db = openDb(join(tmp(), 'b.sqlite'));
		runMigrations(db, [{ version: 1, sql: 'CREATE TABLE x (a)' }]);
		runMigrations(db, [
			{ version: 1, sql: 'CREATE TABLE x (a)' },
			{ version: 2, sql: 'CREATE TABLE y (b)' }
		]);
		expect(userVersion(db)).toBe(2);
		db.close();
	});

	it('a failing migration rolls back and leaves user_version untouched', () => {
		const db = openDb(join(tmp(), 'c.sqlite'));
		expect(() =>
			runMigrations(db, [{ version: 1, sql: 'CREATE TABLE x (a); INSERT INTO nope VALUES (1)' }])
		).toThrow();
		expect(userVersion(db)).toBe(0);
		expect(db.all("SELECT name FROM sqlite_master WHERE name='x'")).toHaveLength(0);
		db.close();
	});
});

describe('db.transaction', () => {
	it('rolls back completely when fn throws (real file DB)', () => {
		const file = join(tmp(), 't.sqlite');
		const db = openDb(file);
		db.exec('CREATE TABLE t (n INTEGER)');
		db.run('INSERT INTO t VALUES (1)');
		expect(() =>
			db.transaction(() => {
				db.run('INSERT INTO t VALUES (2)');
				db.run('INSERT INTO t VALUES (3)');
				throw new Error('boom');
			})
		).toThrow('boom');
		expect(db.all('SELECT n FROM t')).toEqual([{ n: 1 }]);
		// the connection is usable again, and a fresh connection sees the same state
		expect(db.transaction(() => db.run('INSERT INTO t VALUES (4)').changes)).toBe(1);
		db.close();
		const again = openDb(file);
		expect(again.all('SELECT n FROM t ORDER BY n')).toEqual([{ n: 1 }, { n: 4 }]);
		again.close();
	});

	it('enables foreign keys and WAL on file DBs', () => {
		const db = openDb(join(tmp(), 'f.sqlite'));
		expect(db.get<{ foreign_keys: number }>('PRAGMA foreign_keys')!.foreign_keys).toBe(1);
		expect(db.get<{ journal_mode: string }>('PRAGMA journal_mode')!.journal_mode).toBe('wal');
		db.close();
	});
});

describe('architecture', () => {
	it('no file outside src/lib/server/db.ts imports the sqlite module', () => {
		const needle = 'node' + ':sqlite';
		const hits: string[] = [];
		const walk = (dir: string) => {
			for (const name of readdirSync(dir)) {
				const p = join(dir, name);
				if (statSync(p).isDirectory()) walk(p);
				else if (/\.(ts|js|svelte)$/.test(name) && readFileSync(p, 'utf8').includes(needle))
					hits.push(p);
			}
		};
		walk(join(process.cwd(), 'src'));
		expect(hits.map((h) => h.replace(process.cwd() + '/', ''))).toEqual(['src/lib/server/db.ts']);
	});
});
