import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { A, B, C, P, Q, S } from '../../engine/__tests__/fixtures';
import { RatingSchema, checkRatingAgainstCriterion } from '../../schema';
import { BUILTIN_TEMPLATES } from '../../templates';
import { RepoError } from '../repo';
import { emptyRating, f1Doc, key, makeEnv, ratingsDoc, type TestEnv } from './helpers';

let env: TestEnv;
beforeEach(() => (env = makeEnv()));
afterEach(() => env.cleanup());

const err = (fn: () => unknown) => {
	try {
		fn();
	} catch (e) {
		if (e instanceof RepoError) return e;
		throw e;
	}
	throw new Error('expected RepoError');
};

/** Creates a decision holding the F1 doc; returns its id and current version. */
function seed(doc = f1Doc()) {
	const { id, version } = env.repo.create('owner', { title: 'x' });
	const saved = env.repo.put(id, { version, doc });
	return { id, version: saved.version };
}
const upload = (id: string, text = 'hello') =>
	env.repo.addAttachment(id, {
		filename: 'a.pdf',
		mime: 'application/pdf',
		bytes: new TextEncoder().encode(text)
	});

describe('schema migration on load', () => {
	it('a stored v1 document loads as v2 and v1 bodies are accepted', () => {
		const { id, version } = seed();
		const { groups: _g, ...rest } = f1Doc();
		const v1 = {
			...rest,
			schemaVersion: 1,
			criteria: rest.criteria.map(({ groupId: _x, ...c }) => c)
		};
		env.db.run('UPDATE decisions SET doc = ? WHERE id = ?', JSON.stringify(v1), id);
		const loaded = env.repo.get(id).doc;
		expect(loaded.schemaVersion).toBe(2);
		expect(loaded.groups).toHaveLength(1);
		expect(loaded.criteria.every((c) => c.groupId === loaded.groups[0].id)).toBe(true);
		const saved = env.repo.put(id, { version, doc: v1 });
		expect(saved.doc.schemaVersion).toBe(2);
		expect(
			JSON.parse(env.db.get<{ doc: string }>('SELECT doc FROM decisions WHERE id = ?', id)!.doc)
				.schemaVersion
		).toBe(2);
	});
});

describe('document versioning', () => {
	it('stale version ⇒ 409 with the current document; right version saves and increments', () => {
		const { id, version } = seed();
		expect(version).toBe(2);
		const stale = err(() => env.repo.put(id, { version: 1, doc: f1Doc({ title: 'stale' }) }));
		expect(stale.status).toBe(409);
		expect(stale.body.version).toBe(2);
		expect((stale.body.doc as { title: string }).title).toBe('F1');
		const ok = env.repo.put(id, { version: 2, doc: f1Doc({ title: 'fresh' }) });
		expect(ok.version).toBe(3);
		expect(env.repo.get(id).doc.title).toBe('fresh');
	});

	it('ratings doc has its own version and 409s with the current doc', () => {
		const { id } = seed();
		const first = env.repo.getRatings(id);
		const doc = ratingsDoc({ [key(A, P)]: emptyRating(600) });
		const saved = env.repo.putRatings(id, { version: first.version, doc });
		expect(saved.version).toBe(first.version + 1);
		const e = err(() => env.repo.putRatings(id, { version: first.version, doc: ratingsDoc({}) }));
		expect(e.status).toBe(409);
		expect(e.body.doc).toEqual(doc);
	});

	it('rejects unknown schemaVersion and invalid docs with 400', () => {
		const { id, version } = seed();
		expect(
			err(() => env.repo.put(id, { version, doc: { ...f1Doc(), schemaVersion: 3 } })).status
		).toBe(400);
		expect(err(() => env.repo.put(id, { version, doc: { ...f1Doc(), title: '' } })).status).toBe(
			400
		);
		expect(
			err(() => env.repo.put(id, { version, doc: f1Doc({ chosenOptionId: Q.id }) })).status
		).toBe(400);
		expect(err(() => env.repo.put(id, { doc: f1Doc() })).status).toBe(400);
		expect(
			err(() => env.repo.putRatings(id, { version: 1, doc: { schemaVersion: 7, ratings: {} } }))
				.status
		).toBe(400);
		expect(err(() => env.repo.get('nope')).status).toBe(404);
	});

	it('rejects ratings for unknown options/criteria and out-of-range scale values (400)', () => {
		const { id } = seed();
		const v = env.repo.getRatings(id).version;
		const unknown = ratingsDoc({ [`${A.id}:${A.id}`]: emptyRating(1) });
		expect(err(() => env.repo.putRatings(id, { version: v, doc: unknown })).status).toBe(400);
		const outOfRange = ratingsDoc({ [key(A, Q)]: emptyRating(9) }); // Quality is a 1–5 scale
		expect(err(() => env.repo.putRatings(id, { version: v, doc: outOfRange })).status).toBe(400);
	});
});

describe('rating validation (zod)', () => {
	it('rejects min > value and scale values outside the range', () => {
		expect(RatingSchema.safeParse({ ...emptyRating(3), min: 4 }).success).toBe(false);
		expect(RatingSchema.safeParse({ ...emptyRating(3), max: 2 }).success).toBe(false);
		expect(RatingSchema.safeParse(emptyRating(3)).success).toBe(true);
		expect(checkRatingAgainstCriterion(emptyRating(6), Q)).not.toEqual([]);
		expect(checkRatingAgainstCriterion(emptyRating(5), Q)).toEqual([]);
		expect(checkRatingAgainstCriterion(emptyRating(5000), P)).toEqual([]); // raw: outside is fine
	});
});

describe('orphan cleanup and attachments', () => {
	it('deleting a criterion removes orphaned ratings and the attachments only they referenced', () => {
		const { id } = seed();
		const onlyQ = upload(id, 'q-only');
		const shared = upload(id, 'shared');
		const onlyP = upload(id, 'p-only');
		const unreferenced = upload(id, 'fresh-upload');
		const rQ = { ...emptyRating(4), attachmentIds: [onlyQ.id, shared.id] };
		const rP = { ...emptyRating(600), attachmentIds: [onlyP.id, shared.id] };
		const v = env.repo.getRatings(id).version;
		env.repo.putRatings(id, {
			version: v,
			doc: ratingsDoc({ [key(A, Q)]: rQ, [key(A, P)]: rP, [key(B, Q)]: emptyRating(3) })
		});

		const ver = env.repo.get(id).version;
		env.repo.put(id, { version: ver, doc: f1Doc({ criteria: [P, S] }) }); // Quality deleted

		const after = env.repo.getRatings(id).doc.ratings;
		expect(Object.keys(after)).toEqual([key(A, P)]);
		const exists = (a: { id: string }) => existsSync(join(env.filesDir, a.id));
		const row = (a: { id: string }) => env.db.get('SELECT id FROM attachments WHERE id = ?', a.id);
		expect(row(onlyQ)).toBeUndefined();
		expect(exists(onlyQ)).toBe(false);
		for (const kept of [shared, onlyP, unreferenced]) {
			expect(row(kept)).toBeDefined();
			expect(exists(kept)).toBe(true);
		}
	});

	it('a RatingsDoc referring to another decision’s attachment is rejected with 400', () => {
		const one = seed();
		const two = seed();
		const foreign = upload(two.id);
		const v = env.repo.getRatings(one.id).version;
		const doc = ratingsDoc({ [key(A, P)]: { ...emptyRating(600), attachmentIds: [foreign.id] } });
		const e = err(() => env.repo.putRatings(one.id, { version: v, doc }));
		expect(e.status).toBe(400);
		expect(JSON.stringify(e.body)).toContain('does not belong');
		// a nonexistent id is also rejected
		const ghost = ratingsDoc({
			[key(A, P)]: { ...emptyRating(600), attachmentIds: ['00000000-0000-4000-8000-0000000000aa'] }
		});
		expect(err(() => env.repo.putRatings(one.id, { version: v, doc: ghost })).status).toBe(400);
	});

	it('serves bytes back, enforces the size limit and refuses deleting an in-use attachment', () => {
		const { id } = seed();
		const att = upload(id, 'same bytes');
		const f = env.repo.getAttachment(id, att.id);
		expect(f.path).toBe(join(env.filesDir, att.id)); // never the user's filename
		expect(env.repo.attachmentMeta(id, att.id)).toMatchObject({ filename: 'a.pdf', sizeBytes: 10 });
		expect(env.repo.listAttachments(id).map((a) => a.id)).toEqual([att.id]);
		const tooBig = makeEnv(5);
		try {
			const t = tooBig.repo.create('owner');
			const e = err(() =>
				tooBig.repo.addAttachment(t.id, { filename: 'x', mime: 'a/b', bytes: new Uint8Array(6) })
			);
			expect(e.status).toBe(413);
		} finally {
			tooBig.cleanup();
		}
		const v = env.repo.getRatings(id).version;
		env.repo.putRatings(id, {
			version: v,
			doc: ratingsDoc({ [key(A, P)]: { ...emptyRating(1), attachmentIds: [att.id] } })
		});
		expect(err(() => env.repo.deleteAttachment(id, att.id)).status).toBe(409);
		const v2 = env.repo.getRatings(id).version;
		env.repo.putRatings(id, { version: v2, doc: ratingsDoc({}) });
		env.repo.deleteAttachment(id, att.id);
		expect(existsSync(f.path)).toBe(false);
		expect(err(() => env.repo.getAttachment(id, att.id)).status).toBe(404);
	});

	it('another decision cannot read an attachment through its own id', () => {
		const one = seed();
		const two = seed();
		const att = upload(one.id);
		expect(err(() => env.repo.getAttachment(two.id, att.id)).status).toBe(404);
	});

	it('startup sweep deletes unreferenced attachments older than 24 h only', () => {
		const { id } = seed();
		const orphan = upload(id, 'orphan');
		const used = upload(id, 'used');
		const v = env.repo.getRatings(id).version;
		env.repo.putRatings(id, {
			version: v,
			doc: ratingsDoc({ [key(A, P)]: { ...emptyRating(1), attachmentIds: [used.id] } })
		});
		expect(env.repo.sweepAttachments(new Date())).toBe(0);
		expect(env.repo.sweepAttachments(new Date(Date.now() + 25 * 3600 * 1000))).toBe(1);
		expect(existsSync(join(env.filesDir, orphan.id))).toBe(false);
		expect(existsSync(join(env.filesDir, used.id))).toBe(true);
	});
});

describe('decided lock', () => {
	it('rejects mutations with 409; status/note changes (reopen) work', () => {
		const { id, version } = seed();
		const att = upload(id);
		const decided = f1Doc({
			status: 'decided',
			chosenOptionId: B.id,
			decisionNote: 'because',
			decidedAt: '2026-12-19T10:00:00.000Z'
		});
		const d = env.repo.put(id, { version, doc: decided });

		const e1 = err(() =>
			env.repo.put(id, { version: d.version, doc: { ...decided, title: 'new' } })
		);
		expect(e1.status).toBe(409);
		expect(e1.message).toBe('decided_locked');
		const e1b = err(() =>
			env.repo.put(id, { version: d.version, doc: { ...decided, criteria: [P, Q] } })
		);
		expect(e1b.status).toBe(409);

		const v = env.repo.getRatings(id).version;
		const e2 = err(() =>
			env.repo.putRatings(id, { version: v, doc: ratingsDoc({ [key(A, P)]: emptyRating(1) }) })
		);
		expect(e2.status).toBe(409);
		expect(err(() => upload(id)).status).toBe(409);
		expect(err(() => env.repo.deleteAttachment(id, att.id)).status).toBe(409);

		// the note may be edited while decided
		const noted = env.repo.put(id, {
			version: d.version,
			doc: { ...decided, decisionNote: 'edited' }
		});
		// reopen works
		const reopened = env.repo.put(id, {
			version: noted.version,
			doc: { ...decided, decisionNote: 'edited', status: 'draft', decidedAt: null }
		});
		expect(env.repo.get(id).doc.status).toBe('draft');
		env.repo.put(id, { version: reopened.version, doc: { ...f1Doc(), title: 'editable again' } });
		env.repo.putRatings(id, { version: v, doc: ratingsDoc({ [key(A, P)]: emptyRating(1) }) });
	});
});

describe('create / duplicate / delete', () => {
	it('creates blank and from template; lists with counts', () => {
		const blank = env.repo.create('owner', { title: 'Blank' });
		expect(blank.doc.criteria).toHaveLength(0);
		const apt = env.repo.create('owner', { title: 'Flat', templateId: 'builtin-apartment' });
		expect(apt.doc.criteria).toHaveLength(5);
		expect(apt.doc.criteria[0]).toMatchObject({ name: 'Rent', mustHaveThreshold: 1200 });
		expect(err(() => env.repo.create('owner', { templateId: 'nope' })).status).toBe(404);
		const list = env.repo.list();
		expect(list).toHaveLength(2);
		expect(list.find((l) => l.id === apt.id)).toMatchObject({
			title: 'Flat',
			criteriaCount: 5,
			optionCount: 0
		});
	});

	it('duplicates ratings and attachments (with new ids and copied bytes)', () => {
		const { id } = seed();
		const att = upload(id, 'bytes');
		const v = env.repo.getRatings(id).version;
		env.repo.putRatings(id, {
			version: v,
			doc: ratingsDoc({ [key(A, P)]: { ...emptyRating(1), attachmentIds: [att.id] } })
		});
		const copy = env.repo.duplicate(id);
		expect(copy.id).not.toBe(id);
		expect(copy.doc.title).toBe('F1 (copy)');
		const r = env.repo.getRatings(copy.id).doc.ratings[key(A, P)];
		expect(r.attachmentIds).toHaveLength(1);
		expect(r.attachmentIds[0]).not.toBe(att.id);
		expect(existsSync(env.repo.getAttachment(copy.id, r.attachmentIds[0]).path)).toBe(true);
	});

	it('deleting a decision deletes its attachment files and rows', () => {
		const { id } = seed();
		const other = seed();
		const a1 = upload(id, 'one');
		const a2 = upload(id, 'two');
		const keep = upload(other.id, 'keep');
		const paths = [a1, a2].map((a) => join(env.filesDir, a.id));
		expect(paths.every(existsSync)).toBe(true);
		env.repo.remove(id);
		expect(paths.some(existsSync)).toBe(false);
		expect(env.db.all('SELECT id FROM attachments WHERE decision_id = ?', id)).toHaveLength(0);
		expect(env.db.all('SELECT 1 FROM ratings WHERE decision_id = ?', id)).toHaveLength(0);
		expect(existsSync(join(env.filesDir, keep.id))).toBe(true);
		expect(err(() => env.repo.get(id)).status).toBe(404);
	});
});

describe('share tokens (repo level)', () => {
	it('create → lookup works → revoke → 404-equivalent (null); other decision attachments are not served', () => {
		const one = seed();
		const two = seed();
		const att = upload(one.id);
		const foreign = upload(two.id);
		const token = env.repo.createShare(one.id);
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(env.repo.get(one.id).shareToken).toBe(token);
		expect(env.repo.findByShareToken(token)?.id).toBe(one.id);
		expect(env.repo.findSharedAttachment(token, att.id)?.meta.id).toBe(att.id);
		expect(env.repo.findSharedAttachment(token, foreign.id)).toBeNull();

		const second = env.repo.createShare(one.id); // regenerating replaces the old token
		expect(second).not.toBe(token);
		expect(env.repo.findByShareToken(token)).toBeNull();

		env.repo.revokeShare(one.id);
		expect(env.repo.findByShareToken(second)).toBeNull();
		expect(env.repo.findSharedAttachment(second, att.id)).toBeNull();
		expect(env.repo.findByShareToken('')).toBeNull();
		expect(env.repo.get(one.id).shareToken).toBeNull();
	});
});

describe('templates', () => {
	it('has 3 built-ins; CRUD on user templates; built-ins cannot be deleted', () => {
		expect(BUILTIN_TEMPLATES).toHaveLength(3);
		expect(env.repo.listTemplates().map((t) => t.builtin)).toEqual([true, true, true]);
		const { id, version } = seed(
			f1Doc({
				weightingMode: 'ahp',
				ahpJudgments: [{ a: P.id, b: Q.id, value: 2 }]
			})
		);
		expect(version).toBeGreaterThan(1);
		const t = env.repo.createTemplateFromDecision(id, 'Mine', 'desc');
		expect(t.payload.criteria.map((c) => c.name)).toEqual(['Price', 'Quality', 'Support']);
		expect(t.payload.ahpJudgments).toEqual([{ aIndex: 0, bIndex: 1, value: 2 }]);
		expect(env.repo.listTemplates()).toHaveLength(4);
		const made = env.repo.create('owner', { title: 'From mine', templateId: t.id });
		expect(made.doc.criteria).toHaveLength(3);
		expect(made.doc.options).toHaveLength(0);
		expect(made.doc.weightingMode).toBe('ahp');
		expect(made.doc.ahpJudgments).toHaveLength(1);
		expect(err(() => env.repo.deleteTemplate('builtin-apartment')).status).toBe(400);
		env.repo.deleteTemplate(t.id);
		expect(env.repo.listTemplates()).toHaveLength(3);
		expect(err(() => env.repo.deleteTemplate(t.id)).status).toBe(404);
		expect(err(() => env.repo.createTemplate({ name: ' ', payload: {} })).status).toBe(400);
	});

	it('built-in payloads match SPEC §7', () => {
		const [sw, job, apt] = BUILTIN_TEMPLATES;
		expect(sw.payload.criteria.map((c) => c.directWeight)).toEqual([60, 90, 60, 50, 40, 70]);
		expect(sw.payload.criteria[5]).toMatchObject({ kind: 'scale', mustHaveThreshold: 3 });
		expect(job.payload.criteria[0]).toMatchObject({ worst: 40000, best: 90000, unit: '€/year' });
		expect(apt.payload.criteria.map((c) => c.name)).toEqual([
			'Rent',
			'Size',
			'Location',
			'Condition',
			'Commute'
		]);
	});
});

// keep C referenced so fixture import list mirrors the F1 option set
void C;
