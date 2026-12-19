import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import {
	RatingsDocSchema,
	TemplatePayloadSchema,
	DecisionDocSchema,
	checkRatingsAgainstDoc,
	type RatingsDoc,
	type TemplatePayload,
	type DecisionDoc
} from '../schema';
import {
	BUILTIN_TEMPLATES,
	instantiateTemplate,
	templateFromDoc,
	type Template
} from '../templates';
import type { Db } from './db';

export const OWNER = 'owner';
const SWEEP_AGE_MS = 24 * 3600 * 1000;

/** An error that maps to an HTTP status and JSON body. */
export class RepoError extends Error {
	constructor(
		public status: number,
		message: string,
		public body: Record<string, unknown> = {}
	) {
		super(message);
	}
	toJSON() {
		return { error: this.message, ...this.body };
	}
}

export interface RepoOptions {
	db: Db;
	/** Directory for attachment bytes: `<filesDir>/<attachment id>`. */
	filesDir: string;
	maxUploadBytes: number;
}

export interface AttachmentMeta {
	id: string;
	decisionId: string;
	filename: string;
	mime: string;
	sizeBytes: number;
	createdAt: string;
}

export interface Loaded<D> {
	doc: D;
	version: number;
}

type DocRow = { version: number; doc: string; updated_at: string; share_token: string | null };
type AttRow = {
	id: string;
	decision_id: string;
	filename: string;
	mime: string;
	size_bytes: number;
	created_at: string;
};

const emptyRatings = (): RatingsDoc => ({ schemaVersion: 1, ratings: {} });

/** Future document migrations are pure functions migrateDoc(vN) → vN+1, applied on load. */
function migrateDoc(raw: unknown): unknown {
	return raw;
}

function parseIssues(err: z.ZodError) {
	return err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

/** Validates an incoming `{ version, doc }` body. Unknown schemaVersion ⇒ 400. */
function parseBody<S extends z.ZodType>(
	body: unknown,
	schema: S
): { version: number; doc: z.infer<S> } {
	if (typeof body !== 'object' || body === null) throw new RepoError(400, 'Invalid body');
	const { version, doc } = body as { version?: unknown; doc?: unknown };
	if (!Number.isInteger(version)) throw new RepoError(400, 'version must be an integer');
	const sv = (doc as { schemaVersion?: unknown } | null)?.schemaVersion;
	if (sv !== 1) throw new RepoError(400, 'Unsupported schemaVersion');
	const r = schema.safeParse(doc);
	if (!r.success) throw new RepoError(400, 'Invalid document', { issues: parseIssues(r.error) });
	return { version: version as number, doc: r.data };
}

export function createRepo({ db, filesDir, maxUploadBytes }: RepoOptions) {
	mkdirSync(filesDir, { recursive: true });
	const filePath = (id: string) => join(filesDir, id);
	const rmFiles = (ids: string[]) => ids.forEach((id) => rmSync(filePath(id), { force: true }));
	const now = () => new Date().toISOString();

	const row = (id: string): DocRow => {
		const r = db.get<DocRow>(
			'SELECT version, doc, updated_at, share_token FROM decisions WHERE id = ?',
			id
		);
		if (!r) throw new RepoError(404, 'Not found');
		return r;
	};
	const parseDoc = (r: DocRow): DecisionDoc =>
		DecisionDocSchema.parse(migrateDoc(JSON.parse(r.doc)));
	const ratingsRow = (id: string) =>
		db.get<{ version: number; doc: string }>(
			'SELECT version, doc FROM ratings WHERE decision_id = ? AND rater_id = ?',
			id,
			OWNER
		);
	const loadRatings = (id: string): Loaded<RatingsDoc> => {
		const r = ratingsRow(id);
		if (!r) return { doc: emptyRatings(), version: 0 };
		return { doc: RatingsDocSchema.parse(migrateDoc(JSON.parse(r.doc))), version: r.version };
	};
	const attachmentIdsOf = (ratings: RatingsDoc) =>
		new Set(Object.values(ratings.ratings).flatMap((r) => r.attachmentIds));

	function insertDecision(ownerId: string, doc: DecisionDoc, ratings = emptyRatings()): string {
		const id = crypto.randomUUID();
		const ts = now();
		db.run(
			'INSERT INTO decisions (id, owner_id, version, doc, created_at, updated_at) VALUES (?, ?, 1, ?, ?, ?)',
			id,
			ownerId,
			JSON.stringify(doc),
			ts,
			ts
		);
		db.run(
			'INSERT INTO ratings (decision_id, rater_id, version, doc, updated_at) VALUES (?, ?, 1, ?, ?)',
			id,
			OWNER,
			JSON.stringify(ratings),
			ts
		);
		return id;
	}

	const repo = {
		// ---------- decisions ----------
		list() {
			return db
				.all<{ id: string; doc: string; updated_at: string }>(
					'SELECT id, doc, updated_at FROM decisions ORDER BY updated_at DESC, id'
				)
				.map((r) => {
					const d = JSON.parse(r.doc) as DecisionDoc;
					return {
						id: r.id,
						title: d.title,
						status: d.status,
						updatedAt: r.updated_at,
						optionCount: d.options.length,
						criteriaCount: d.criteria.length
					};
				});
		},

		create(ownerId: string, input: { title?: string; templateId?: string } = {}) {
			const title = (input.title ?? '').trim().slice(0, 200) || 'Untitled';
			let payload: TemplatePayload = { weightingMode: 'direct', criteria: [], ahpJudgments: [] };
			if (input.templateId) payload = repo.getTemplate(input.templateId).payload;
			const doc = instantiateTemplate(payload, title);
			return db.transaction(() => {
				const id = insertDecision(ownerId, doc);
				return { id, ...repo.get(id) };
			});
		},

		get(id: string) {
			const r = row(id);
			return {
				doc: parseDoc(r),
				version: r.version,
				updatedAt: r.updated_at,
				shareToken: r.share_token
			};
		},

		/** Optimistic-concurrency save of the decision document (SPEC §3, §5.3). */
		put(id: string, body: unknown): Loaded<DecisionDoc> {
			const { version, doc } = parseBody(body, DecisionDocSchema);
			const orphanedFiles: string[] = [];
			const out = db.transaction(() => {
				const stored = row(id);
				const current = parseDoc(stored);
				if (stored.version !== version)
					throw new RepoError(409, 'conflict', { version: stored.version, doc: current });
				if (current.status === 'decided') {
					const strip = ({ status: _s, decisionNote: _n, decidedAt: _d, ...rest }: DecisionDoc) =>
						rest;
					if (!isDeepStrictEqual(strip(current), strip(doc)))
						throw new RepoError(409, 'decided_locked', { version: stored.version, doc: current });
				}
				const next = stored.version + 1;
				db.run(
					'UPDATE decisions SET doc = ?, version = ?, updated_at = ? WHERE id = ?',
					JSON.stringify(doc),
					next,
					now(),
					id
				);
				orphanedFiles.push(...cleanOrphans(id, doc));
				return { doc, version: next };
			});
			rmFiles(orphanedFiles); // after commit: DB is the source of truth
			return out;
		},

		duplicate(id: string) {
			const copyFiles: [string, string][] = [];
			const newId = db.transaction(() => {
				const src = repo.get(id);
				const ratings = loadRatings(id).doc;
				const idMap = new Map<string, string>();
				for (const a of db.all<AttRow>('SELECT * FROM attachments WHERE decision_id = ?', id))
					idMap.set(a.id, crypto.randomUUID());
				const remapped: RatingsDoc = {
					...ratings,
					ratings: Object.fromEntries(
						Object.entries(ratings.ratings).map(([k, r]) => [
							k,
							{
								...r,
								attachmentIds: r.attachmentIds.flatMap((a) => (idMap.has(a) ? [idMap.get(a)!] : []))
							}
						])
					)
				};
				const doc: DecisionDoc = {
					...src.doc,
					title: `${src.doc.title} (copy)`.slice(0, 200),
					status: 'draft',
					decidedAt: null
				};
				const copyId = insertDecision(OWNER, doc, remapped);
				for (const a of db.all<AttRow>('SELECT * FROM attachments WHERE decision_id = ?', id)) {
					const nid = idMap.get(a.id)!;
					db.run(
						'INSERT INTO attachments (id, decision_id, filename, mime, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
						nid,
						copyId,
						a.filename,
						a.mime,
						a.size_bytes,
						now()
					);
					copyFiles.push([a.id, nid]);
				}
				return copyId;
			});
			for (const [from, to] of copyFiles)
				writeFileSync(filePath(to), readFileOrEmpty(filePath(from)));
			return { id: newId, ...repo.get(newId) };
		},

		remove(id: string) {
			const ids = db.transaction(() => {
				row(id);
				const files = db
					.all<{ id: string }>('SELECT id FROM attachments WHERE decision_id = ?', id)
					.map((a) => a.id);
				db.run('DELETE FROM decisions WHERE id = ?', id); // cascades to ratings + attachments
				return files;
			});
			rmFiles(ids);
		},

		// ---------- ratings ----------
		getRatings(id: string): Loaded<RatingsDoc> {
			row(id);
			return loadRatings(id);
		},

		putRatings(id: string, body: unknown): Loaded<RatingsDoc> {
			const { version, doc } = parseBody(body, RatingsDocSchema);
			return db.transaction(() => {
				const stored = row(id);
				const decision = parseDoc(stored);
				const cur = loadRatings(id);
				if (cur.version !== version)
					throw new RepoError(409, 'conflict', { version: cur.version, doc: cur.doc });
				if (decision.status === 'decided') {
					if (!isDeepStrictEqual(cur.doc, doc))
						throw new RepoError(409, 'decided_locked', { version: cur.version, doc: cur.doc });
					return cur;
				}
				const errs = checkRatingsAgainstDoc(doc, decision);
				const own = new Set(
					db
						.all<{ id: string }>('SELECT id FROM attachments WHERE decision_id = ?', id)
						.map((a) => a.id)
				);
				for (const a of attachmentIdsOf(doc))
					if (!own.has(a)) errs.push(`attachment ${a} does not belong to this decision`);
				if (errs.length) throw new RepoError(400, 'Invalid ratings', { issues: errs });
				const next = cur.version + 1;
				db.run(
					`INSERT INTO ratings (decision_id, rater_id, version, doc, updated_at) VALUES (?, ?, ?, ?, ?)
					 ON CONFLICT (decision_id, rater_id) DO UPDATE SET version = excluded.version, doc = excluded.doc, updated_at = excluded.updated_at`,
					id,
					OWNER,
					next,
					JSON.stringify(doc),
					now()
				);
				db.run('UPDATE decisions SET updated_at = ? WHERE id = ?', now(), id);
				return { doc, version: next };
			});
		},

		// ---------- attachments ----------
		addAttachment(
			id: string,
			file: { filename: string; mime: string; bytes: Uint8Array }
		): AttachmentMeta {
			if (file.bytes.length === 0) throw new RepoError(400, 'Empty file');
			if (file.bytes.length > maxUploadBytes) throw new RepoError(413, 'File too large');
			const attId = crypto.randomUUID();
			db.transaction(() => {
				if (parseDoc(row(id)).status === 'decided') throw new RepoError(409, 'decided_locked');
				db.run(
					'INSERT INTO attachments (id, decision_id, filename, mime, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
					attId,
					id,
					file.filename.slice(0, 255) || 'file',
					/^[\w.+-]+\/[\w.+-]+$/.test(file.mime) ? file.mime : 'application/octet-stream',
					file.bytes.length,
					now()
				);
				writeFileSync(filePath(attId), file.bytes);
			});
			return repo.attachmentMeta(id, attId);
		},

		attachmentMeta(id: string, attId: string): AttachmentMeta {
			const a = db.get<AttRow>(
				'SELECT * FROM attachments WHERE id = ? AND decision_id = ?',
				attId,
				id
			);
			if (!a) throw new RepoError(404, 'Not found');
			return {
				id: a.id,
				decisionId: a.decision_id,
				filename: a.filename,
				mime: a.mime,
				sizeBytes: a.size_bytes,
				createdAt: a.created_at
			};
		},

		listAttachments(id: string): AttachmentMeta[] {
			row(id);
			return db
				.all<AttRow>('SELECT * FROM attachments WHERE decision_id = ? ORDER BY created_at, id', id)
				.map((a) => repo.attachmentMeta(id, a.id));
		},

		/** Meta + on-disk path of an attachment of that decision (404 otherwise). */
		getAttachment(id: string, attId: string) {
			return { meta: repo.attachmentMeta(id, attId), path: filePath(attId) };
		},

		deleteAttachment(id: string, attId: string) {
			db.transaction(() => {
				repo.attachmentMeta(id, attId);
				if (parseDoc(row(id)).status === 'decided') throw new RepoError(409, 'decided_locked');
				if (attachmentIdsOf(loadRatings(id).doc).has(attId))
					throw new RepoError(409, 'attachment_in_use');
				db.run('DELETE FROM attachments WHERE id = ?', attId);
			});
			rmFiles([attId]);
		},

		/** Startup sweep: attachments unreferenced by any rating for 24 h are deleted (row + file). */
		sweepAttachments(at: Date = new Date()): number {
			const cutoff = new Date(at.getTime() - SWEEP_AGE_MS).toISOString();
			const old = db.all<{ id: string; decision_id: string }>(
				'SELECT id, decision_id FROM attachments WHERE created_at < ?',
				cutoff
			);
			const refs = new Map<string, Set<string>>();
			const gone: string[] = [];
			db.transaction(() => {
				for (const a of old) {
					if (!refs.has(a.decision_id))
						refs.set(a.decision_id, attachmentIdsOf(loadRatings(a.decision_id).doc));
					if (!refs.get(a.decision_id)!.has(a.id)) {
						db.run('DELETE FROM attachments WHERE id = ?', a.id);
						gone.push(a.id);
					}
				}
			});
			rmFiles(gone);
			// Stray files without a DB row (e.g. crash between write and commit) older than 24 h.
			const known = new Set(db.all<{ id: string }>('SELECT id FROM attachments').map((a) => a.id));
			for (const f of readdirSync(filesDir)) {
				if (known.has(f)) continue;
				if (statSync(join(filesDir, f)).mtimeMs < at.getTime() - SWEEP_AGE_MS) {
					rmSync(join(filesDir, f), { force: true });
					gone.push(f);
				}
			}
			return gone.length;
		},

		// ---------- sharing ----------
		/** Generates a new share token (replacing any existing one) and returns it. */
		createShare(id: string): string {
			row(id);
			const token = randomBytes(32).toString('base64url');
			db.run('UPDATE decisions SET share_token = ? WHERE id = ?', token, id);
			return token;
		},

		revokeShare(id: string) {
			row(id);
			db.run('UPDATE decisions SET share_token = NULL WHERE id = ?', id);
		},

		/** DB lookup by share token; null if unknown or revoked. Used by the /s routes. */
		findByShareToken(token: string) {
			if (!token) return null;
			const r = db.get<{ id: string }>('SELECT id FROM decisions WHERE share_token = ?', token);
			if (!r) return null;
			return { id: r.id, ...repo.get(r.id), ratings: loadRatings(r.id).doc };
		},

		/** Attachment of the decision the token belongs to; null otherwise. */
		findSharedAttachment(token: string, attId: string) {
			const r = token
				? db.get<{ id: string }>('SELECT id FROM decisions WHERE share_token = ?', token)
				: undefined;
			if (!r) return null;
			try {
				return repo.getAttachment(r.id, attId);
			} catch {
				return null;
			}
		},

		// ---------- templates ----------
		listTemplates(): Template[] {
			const user = db
				.all<{ id: string; name: string; description: string; payload: string }>(
					'SELECT id, name, description, payload FROM templates ORDER BY created_at, id'
				)
				.map((t) => ({
					id: t.id,
					name: t.name,
					description: t.description,
					payload: TemplatePayloadSchema.parse(JSON.parse(t.payload)),
					builtin: false
				}));
			return [...BUILTIN_TEMPLATES, ...user];
		},

		getTemplate(templateId: string): Template {
			const t = repo.listTemplates().find((x) => x.id === templateId);
			if (!t) throw new RepoError(404, 'Template not found');
			return t;
		},

		createTemplate(input: { name: string; description?: string; payload: unknown }): Template {
			const name = input.name?.trim();
			if (!name || name.length > 100) throw new RepoError(400, 'Invalid template name');
			const p = TemplatePayloadSchema.safeParse(input.payload);
			if (!p.success)
				throw new RepoError(400, 'Invalid template', { issues: parseIssues(p.error) });
			const id = crypto.randomUUID();
			const description = (input.description ?? '').slice(0, 1000);
			db.run(
				'INSERT INTO templates (id, name, description, payload, created_at) VALUES (?, ?, ?, ?, ?)',
				id,
				name,
				description,
				JSON.stringify(p.data),
				now()
			);
			return { id, name, description, payload: p.data, builtin: false };
		},

		/** "Save as template": criteria + weights + AHP judgments of a decision. */
		createTemplateFromDecision(id: string, name: string, description = ''): Template {
			return repo.createTemplate({ name, description, payload: templateFromDoc(repo.get(id).doc) });
		},

		deleteTemplate(templateId: string) {
			if (BUILTIN_TEMPLATES.some((t) => t.id === templateId))
				throw new RepoError(400, 'Built-in templates cannot be deleted');
			if (db.run('DELETE FROM templates WHERE id = ?', templateId).changes === 0)
				throw new RepoError(404, 'Template not found');
		}
	};

	/**
	 * After a decision doc save: drop rating keys whose option/criterion is gone, and delete
	 * attachments that were referenced before and no longer are. Returns file ids to remove.
	 * Runs inside the caller's transaction.
	 */
	function cleanOrphans(id: string, doc: DecisionDoc): string[] {
		const r = ratingsRow(id);
		if (!r) return [];
		const before = RatingsDocSchema.parse(JSON.parse(r.doc));
		const opts = new Set(doc.options.map((o) => o.id));
		const crit = new Set(doc.criteria.map((c) => c.id));
		const kept = Object.entries(before.ratings).filter(([k]) => {
			const [o, c] = k.split(':');
			return opts.has(o) && crit.has(c);
		});
		if (kept.length === Object.keys(before.ratings).length) return [];
		const after: RatingsDoc = { ...before, ratings: Object.fromEntries(kept) };
		// Version is deliberately not bumped: the client drops the same keys locally.
		db.run(
			'UPDATE ratings SET doc = ?, updated_at = ? WHERE decision_id = ? AND rater_id = ?',
			JSON.stringify(after),
			now(),
			id,
			OWNER
		);
		const still = attachmentIdsOf(after);
		const dropped = [...attachmentIdsOf(before)].filter((a) => !still.has(a));
		for (const a of dropped) db.run('DELETE FROM attachments WHERE id = ?', a);
		return dropped;
	}

	return repo;
}

function readFileOrEmpty(path: string): Uint8Array {
	try {
		return readFileSync(path);
	} catch {
		return new Uint8Array();
	}
}

export type Repo = ReturnType<typeof createRepo>;
