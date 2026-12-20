import { invalidate } from '$app/navigation';
import { groupedWeights } from '$lib/engine';
import {
	DecisionDocSchema,
	RatingsDocSchema,
	checkRatingsAgainstDoc,
	ratingKey,
	type Criterion,
	type DecisionDoc,
	type Group,
	type Link,
	type Option,
	type Rating,
	type RatingsDoc
} from '$lib/schema';
import { clearJudgment, setJudgment } from '$lib/ahp';
import { ahpBlocker, sortByGroup } from '$lib/groups';
import { uuid } from './uuid';

export type SaveState =
	'saved' | 'dirty' | 'saving' | 'retrying' | 'failed' | 'invalid' | 'conflict';
export type AttachmentMeta = {
	id: string;
	filename: string;
	mime: string;
	sizeBytes: number;
};

export const DEBOUNCE_MS = 500;
export const BACKOFF_MS = [1000, 2000, 5000];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One client-held document with debounced whole-document PUT `{version, doc}` (SPEC §3).
 * Components mutate `doc` directly and call `changed()`.
 */
export class SavedDoc<T> {
	doc: T = $state() as T;
	version = $state(0);
	state = $state<SaveState>('saved');

	private timer: ReturnType<typeof setTimeout> | null = null;
	private dirty = false;
	private running: Promise<void> | null = null;
	private rerun = false;

	constructor(
		private url: string,
		initial: T,
		version: number,
		private validate: (doc: T) => boolean,
		private onSaved?: () => void
	) {
		this.doc = initial;
		this.version = version;
	}

	changed() {
		if (this.state === 'conflict') return;
		this.dirty = true;
		this.state = 'dirty';
		if (this.timer) clearTimeout(this.timer);
		this.timer = setTimeout(() => void this.flush(), DEBOUNCE_MS);
	}

	/** Save now (used by the debounce, visibilitychange and pagehide). */
	flush(keepalive = false): Promise<void> {
		if (this.timer) clearTimeout(this.timer);
		this.timer = null;
		if (!this.dirty && !this.running) return Promise.resolve();
		if (this.running) {
			this.rerun = true;
			return this.running;
		}
		this.running = (async () => {
			do {
				this.rerun = false;
				await this.attempt(keepalive);
			} while (this.rerun && this.dirty && this.state !== 'conflict' && this.state !== 'failed');
		})().finally(() => (this.running = null));
		return this.running;
	}

	/** The "Retry" button. */
	retry() {
		this.dirty = true;
		this.state = 'saving';
		return this.flush();
	}

	private async attempt(keepalive: boolean) {
		for (let i = 0; i <= BACKOFF_MS.length; i++) {
			if (!this.dirty) return;
			const snap = $state.snapshot(this.doc) as T;
			if (!this.validate(snap)) {
				this.state = 'invalid';
				return; // stays dirty; the next edit retriggers
			}
			this.dirty = false;
			this.state = i === 0 ? 'saving' : 'retrying';
			let res: Response | null = null;
			try {
				res = await fetch(this.url, {
					method: 'PUT',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ version: this.version, doc: snap }),
					keepalive
				});
			} catch {
				res = null;
			}
			if (res?.ok) {
				this.version = ((await res.json()) as { version: number }).version;
				this.state = this.dirty ? 'dirty' : 'saved';
				this.rerun = this.dirty;
				this.onSaved?.();
				return;
			}
			this.dirty = true;
			if (res?.status === 409) {
				this.state = 'conflict';
				return;
			}
			if (res && res.status < 500) {
				this.state = 'failed'; // 4xx other than 409 will not fix itself
				return;
			}
			if (i < BACKOFF_MS.length) {
				this.state = 'retrying';
				await sleep(BACKOFF_MS[i]);
			}
		}
		this.state = 'failed';
	}
}

export type WorkspaceInit = {
	id: string;
	decision: { doc: DecisionDoc; version: number };
	ratings: { doc: RatingsDoc; version: number };
	attachments: AttachmentMeta[];
	shareToken?: string | null;
};

/** Both documents of one decision plus the editing operations the tabs share. */
export class Workspace {
	readonly id: string;
	readonly decision: SavedDoc<DecisionDoc>;
	readonly ratings: SavedDoc<RatingsDoc>;
	attachments = $state<AttachmentMeta[]>([]);
	/** Public share token, or null when the decision is not shared. */
	shareToken = $state<string | null>(null);

	readOnly = $derived.by(() => this.decision.doc.status === 'decided');
	directResult = $derived.by(() => this.weightsFor('direct'));
	ahpResult = $derived.by(() => this.weightsFor('ahp'));
	ratingCount = $derived.by(() =>
		this.decision.doc.options.reduce(
			(n, o) =>
				n +
				this.decision.doc.criteria.filter((c) => ratingKey(o.id, c.id) in this.ratings.doc.ratings)
					.length,
			0
		)
	);

	/** Worst state of the two documents, for the single save indicator. */
	saveState = $derived.by<SaveState>(() => {
		const order: SaveState[] = ['conflict', 'failed', 'invalid', 'retrying', 'saving', 'dirty'];
		const states = [this.decision.state, this.ratings.state];
		return order.find((s) => states.includes(s)) ?? 'saved';
	});

	constructor(init: WorkspaceInit) {
		this.id = init.id;
		this.attachments = init.attachments;
		this.shareToken = init.shareToken ?? null;
		this.decision = new SavedDoc(
			`/api/decisions/${init.id}`,
			init.decision.doc,
			init.decision.version,
			(d) => DecisionDocSchema.safeParse(d).success,
			() => void invalidate('app:decisions')
		);
		this.ratings = new SavedDoc(
			`/api/decisions/${init.id}/ratings`,
			init.ratings.doc,
			init.ratings.version,
			(r) =>
				RatingsDocSchema.safeParse(r).success &&
				checkRatingsAgainstDoc(r, $state.snapshot(this.decision.doc) as DecisionDoc).length === 0
		);
	}

	flushAll(keepalive = false) {
		return Promise.all([this.decision.flush(keepalive), this.ratings.flush(keepalive)]);
	}

	retryAll() {
		return Promise.all(
			[this.decision, this.ratings].map((d) => (d.state === 'failed' ? d.retry() : d.flush()))
		);
	}

	// ---------- decision document ----------

	get doc() {
		return this.decision.doc;
	}
	touch() {
		this.decision.changed();
	}

	addOption(name: string) {
		const o: Option = { id: uuid(), name, description: '', links: [] };
		this.doc.options.push(o);
		this.touch();
		return o.id;
	}

	private weightsFor(mode: 'direct' | 'ahp') {
		const d = this.decision.doc;
		return groupedWeights(d.criteria, d.groups, d.ahpJudgments, mode);
	}

	/** Pairwise mode is only valid while every matrix has 2–10 elements. */
	private fixMode() {
		if (this.doc.weightingMode === 'ahp' && ahpBlocker(this.doc)) this.doc.weightingMode = 'direct';
	}

	addGroup(name: string) {
		const g: Group = { id: uuid(), name, description: '', directWeight: 50 };
		this.doc.groups.push(g);
		this.fixMode();
		this.touch();
		return g.id;
	}

	moveGroup(index: number, delta: -1 | 1) {
		const j = index + delta;
		if (j < 0 || j >= this.doc.groups.length) return;
		const gs = this.doc.groups;
		[gs[index], gs[j]] = [gs[j], gs[index]];
		sortByGroup(this.doc);
		this.touch();
	}

	/** Only empty groups can be deleted, and never the last one. */
	removeGroup(id: string) {
		if (this.doc.groups.length < 2 || this.doc.criteria.some((c) => c.groupId === id)) return;
		this.doc.groups = this.doc.groups.filter((g) => g.id !== id);
		this.doc.ahpJudgments = this.doc.ahpJudgments.filter((j) => j.a !== id && j.b !== id);
		this.fixMode();
		this.touch();
	}

	/** Moves a criterion to another group; its within-group judgments no longer apply. */
	setGroup(c: Criterion, groupId: string) {
		if (c.groupId === groupId) return;
		this.doc.ahpJudgments = this.doc.ahpJudgments.filter((j) => j.a !== c.id && j.b !== c.id);
		c.groupId = groupId;
		sortByGroup(this.doc);
		this.fixMode();
		this.touch();
	}

	addCriterion(name: string, groupId?: string) {
		const c: Criterion = {
			id: uuid(),
			groupId: groupId ?? this.doc.groups[this.doc.groups.length - 1].id,
			name,
			description: '',
			kind: 'scale',
			unit: null,
			worst: 1,
			best: 5,
			step: 1,
			directWeight: 50,
			mustHaveThreshold: null
		};
		this.doc.criteria.push(c);
		sortByGroup(this.doc);
		this.touch();
		return c.id;
	}

	move<K extends 'options' | 'criteria'>(list: K, index: number, delta: -1 | 1) {
		const arr = this.doc[list] as unknown[];
		const j = index + delta;
		if (j < 0 || j >= arr.length) return;
		[arr[index], arr[j]] = [arr[j], arr[index]];
		this.touch();
	}

	/** Moves a criterion within its group (criteria of one group are contiguous). */
	moveCriterion(id: string, delta: -1 | 1) {
		const i = this.doc.criteria.findIndex((c) => c.id === id);
		const j = i + delta;
		if (i < 0 || this.doc.criteria[j]?.groupId !== this.doc.criteria[i].groupId) return;
		this.move('criteria', i, delta);
	}

	/** Drops ratings locally exactly as the server will (no ratings version bump on its side). */
	private dropRatings(match: (optionId: string, criterionId: string) => boolean) {
		for (const key of Object.keys(this.ratings.doc.ratings)) {
			const [o, c] = key.split(':');
			if (match(o, c)) delete this.ratings.doc.ratings[key];
		}
		this.ratings.changed();
	}

	removeOption(id: string) {
		this.doc.options = this.doc.options.filter((o) => o.id !== id);
		if (this.doc.chosenOptionId === id) this.doc.chosenOptionId = null;
		this.dropRatings((o) => o === id);
		this.touch();
	}

	removeCriterion(id: string) {
		this.doc.criteria = this.doc.criteria.filter((c) => c.id !== id);
		this.doc.ahpJudgments = this.doc.ahpJudgments.filter((j) => j.a !== id && j.b !== id);
		this.fixMode();
		this.dropRatings((_o, c) => c === id);
		this.touch();
	}

	setKind(c: Criterion, kind: Criterion['kind']) {
		c.kind = kind;
		c.step = kind === 'raw' ? null : (c.step ?? 1);
		this.touch();
	}

	setJudgment(a: string, b: string, value: number) {
		this.doc.ahpJudgments = setJudgment(this.doc.ahpJudgments, a, b, value);
		this.touch();
	}
	clearJudgment(a: string, b: string) {
		this.doc.ahpJudgments = clearJudgment(this.doc.ahpJudgments, a, b);
		this.touch();
	}

	// ---------- ratings document ----------

	rating(optionId: string, criterionId: string): Rating | undefined {
		return this.ratings.doc.ratings[ratingKey(optionId, criterionId)];
	}

	/** New ratings start with min = max = value (§5.3). */
	setRating(optionId: string, criterionId: string, next: Rating) {
		this.ratings.doc.ratings[ratingKey(optionId, criterionId)] = next;
		this.ratings.changed();
	}

	createRating(optionId: string, criterionId: string, value: number) {
		this.setRating(optionId, criterionId, {
			value,
			min: value,
			max: value,
			confidence: null,
			justification: '',
			links: [] as Link[],
			attachmentIds: []
		});
	}

	ratingsChanged() {
		this.ratings.changed();
	}

	// ---------- attachments ----------

	attachment(id: string) {
		return this.attachments.find((a) => a.id === id);
	}

	async upload(file: File): Promise<AttachmentMeta> {
		const form = new FormData();
		form.set('file', file);
		const res = await fetch(`/api/decisions/${this.id}/attachments`, {
			method: 'POST',
			body: form
		});
		if (!res.ok) throw new Error(String(res.status));
		const meta = (await res.json()) as AttachmentMeta;
		this.attachments.push(meta);
		return meta;
	}

	/** Unreference first and save, then delete the file (the server refuses to delete referenced ones). */
	async deleteAttachment(optionId: string, criterionId: string, attId: string) {
		const r = this.rating(optionId, criterionId);
		if (r) {
			r.attachmentIds = r.attachmentIds.filter((a) => a !== attId);
			this.ratings.changed();
			await this.ratings.flush();
		}
		if (this.ratings.state === 'saved') await this.dropAttachment(attId);
	}

	private async dropAttachment(attId: string) {
		const res = await fetch(`/api/decisions/${this.id}/attachments/${attId}`, { method: 'DELETE' });
		if (res.ok) this.attachments = this.attachments.filter((a) => a.id !== attId);
	}

	/** Clear a rating: remove its attachments' files too. */
	async clearRating(optionId: string, criterionId: string) {
		const ids = [...(this.rating(optionId, criterionId)?.attachmentIds ?? [])];
		delete this.ratings.doc.ratings[ratingKey(optionId, criterionId)];
		this.ratings.changed();
		await this.ratings.flush();
		if (this.ratings.state === 'saved') for (const id of ids) await this.dropAttachment(id);
	}
}
