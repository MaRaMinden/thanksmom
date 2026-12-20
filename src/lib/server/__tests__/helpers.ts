import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RatingsDoc, DecisionDoc } from '../../schema';
import { A, B, G1, C, P, Q, S } from '../../engine/__tests__/fixtures';
import { openDb, type Db } from '../db';
import { runMigrations } from '../migrate';
import { createRepo, type Repo } from '../repo';

export interface TestEnv {
	dir: string;
	db: Db;
	repo: Repo;
	filesDir: string;
	cleanup(): void;
}

export function makeEnv(maxUploadBytes = 1024 * 1024): TestEnv {
	const dir = mkdtempSync(join(tmpdir(), 'thanksmom-test-'));
	const db = openDb(join(dir, 'test.sqlite'));
	runMigrations(db);
	const filesDir = join(dir, 'files');
	const repo = createRepo({ db, filesDir, maxUploadBytes });
	return {
		dir,
		db,
		repo,
		filesDir,
		cleanup() {
			db.close();
			rmSync(dir, { recursive: true, force: true });
		}
	};
}

/** F1 criteria + options as a draft decision document. */
export function f1Doc(over: Partial<DecisionDoc> = {}): DecisionDoc {
	return {
		schemaVersion: 2,
		title: 'F1',
		description: '',
		status: 'draft',
		weightingMode: 'direct',
		mcSeed: 42,
		chosenOptionId: null,
		decisionNote: '',
		decidedAt: null,
		groups: [G1],
		criteria: [P, Q, S],
		options: [A, B, C],
		ahpJudgments: [],
		...over
	};
}

export const emptyRating = (value: number) => ({
	value,
	min: value,
	max: value,
	confidence: null,
	justification: '',
	links: [],
	attachmentIds: [] as string[]
});

export const key = (o: { id: string }, c: { id: string }) => `${o.id}:${c.id}`;

export const ratingsDoc = (ratings: RatingsDoc['ratings']): RatingsDoc => ({
	schemaVersion: 1,
	ratings
});
