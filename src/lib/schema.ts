import { z } from 'zod';

const md = (max = 20_000) => z.string().max(max);
const isHttpUrl = (s: string) => {
	try {
		const u = new URL(s);
		return u.protocol === 'http:' || u.protocol === 'https:';
	} catch {
		return false;
	}
};

export const AHP_VALUES: readonly number[] = [
	1 / 9,
	1 / 8,
	1 / 7,
	1 / 6,
	1 / 5,
	1 / 4,
	1 / 3,
	1 / 2,
	1,
	2,
	3,
	4,
	5,
	6,
	7,
	8,
	9
];
const isAhpValue = (v: number) => AHP_VALUES.some((x) => Math.abs(x - v) < 1e-9);

export const LinkSchema = z.object({
	url: z.string().refine(isHttpUrl, 'Must be an http(s) URL'),
	title: z.string().max(200).nullable()
});

export const GroupSchema = z.object({
	id: z.uuid(),
	name: z.string().min(1).max(100),
	description: md(),
	/** Direct weighting: raw 0–100 weight of the group (ignored with a single group). */
	directWeight: z.number().min(0).max(100).default(50)
});

export const CriterionSchema = z
	.object({
		id: z.uuid(),
		groupId: z.uuid(),
		name: z.string().min(1).max(100),
		description: md(),
		kind: z.enum(['scale', 'raw']),
		unit: z.string().max(30).nullable(),
		worst: z.number().finite(),
		best: z.number().finite(),
		step: z.number().finite().positive().nullable(),
		directWeight: z.number().min(0).max(100).default(50),
		mustHaveThreshold: z.number().finite().nullable()
	})
	.superRefine((c, ctx) => {
		if (c.worst === c.best)
			ctx.addIssue({ code: 'custom', path: ['best'], message: 'worst and best must differ' });
		if (c.kind === 'raw' && c.step !== null)
			ctx.addIssue({ code: 'custom', path: ['step'], message: 'step is for scale criteria only' });
	});

export const OptionSchema = z.object({
	id: z.uuid(),
	name: z.string().min(1).max(100),
	description: md(),
	links: z.array(LinkSchema).max(50)
});

export const AhpJudgmentSchema = z.object({
	a: z.uuid(),
	b: z.uuid(),
	value: z.number().refine(isAhpValue, 'Must be one of 1/9 … 1 … 9')
});

const DecisionDocV2Schema = z
	.object({
		schemaVersion: z.literal(2),
		title: z.string().min(1).max(200),
		description: md(),
		status: z.enum(['draft', 'decided']),
		weightingMode: z.enum(['direct', 'ahp']),
		mcSeed: z.number().int().min(0).max(0xffffffff).default(42),
		chosenOptionId: z.uuid().nullable(),
		decisionNote: md(),
		decidedAt: z.iso.datetime().nullable(),
		groups: z.array(GroupSchema).min(1).max(30),
		criteria: z.array(CriterionSchema).max(30),
		options: z.array(OptionSchema).max(50),
		ahpJudgments: z.array(AhpJudgmentSchema)
	})
	.superRefine((d, ctx) => {
		const cIds = new Set(d.criteria.map((c) => c.id));
		const oIds = new Set(d.options.map((o) => o.id));
		if (cIds.size !== d.criteria.length)
			ctx.addIssue({ code: 'custom', path: ['criteria'], message: 'Duplicate criterion id' });
		if (oIds.size !== d.options.length)
			ctx.addIssue({ code: 'custom', path: ['options'], message: 'Duplicate option id' });
		if (d.chosenOptionId !== null && !oIds.has(d.chosenOptionId))
			ctx.addIssue({ code: 'custom', path: ['chosenOptionId'], message: 'Unknown option' });
		const gIds = new Set(d.groups.map((g) => g.id));
		if (gIds.size !== d.groups.length)
			ctx.addIssue({ code: 'custom', path: ['groups'], message: 'Duplicate group id' });
		if (d.groups.some((g) => cIds.has(g.id)))
			ctx.addIssue({
				code: 'custom',
				path: ['groups'],
				message: 'Group id clashes with criterion'
			});
		d.criteria.forEach((c, i) => {
			if (!gIds.has(c.groupId))
				ctx.addIssue({
					code: 'custom',
					path: ['criteria', i, 'groupId'],
					message: 'Unknown group'
				});
		});
		const groupOf = new Map(d.criteria.map((c) => [c.id, c.groupId]));
		const seen = new Set<string>();
		d.ahpJudgments.forEach((j, i) => {
			const path = ['ahpJudgments', i];
			const bothGroups = gIds.has(j.a) && gIds.has(j.b);
			const bothCriteria = cIds.has(j.a) && cIds.has(j.b);
			if (!bothGroups && !bothCriteria)
				ctx.addIssue({ code: 'custom', path, message: 'Unknown element in judgment' });
			else if (bothCriteria && groupOf.get(j.a) !== groupOf.get(j.b))
				ctx.addIssue({
					code: 'custom',
					path,
					message: 'Judgment between criteria of different groups'
				});
			if (!(j.a < j.b))
				ctx.addIssue({ code: 'custom', path, message: 'Judgment must be stored with a < b' });
			const k = `${j.a}:${j.b}`;
			if (seen.has(k)) ctx.addIssue({ code: 'custom', path, message: 'Duplicate judgment pair' });
			seen.add(k);
		});
	});

/** Default group id given to every criterion of a migrated v1 document (distinct from any criterion id). */
export const DEFAULT_GROUP_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

/**
 * Pure document migration (SPEC §5.3): v1 → v2 puts all criteria into one default group.
 * Anything that is not a v1 decision document is returned unchanged.
 */
export function migrateDoc(raw: unknown): unknown {
	if (typeof raw !== 'object' || raw === null) return raw;
	const d = raw as { schemaVersion?: unknown; criteria?: unknown };
	if (d.schemaVersion !== 1 || !Array.isArray(d.criteria)) return raw;
	return {
		...d,
		schemaVersion: 2,
		groups: [{ id: DEFAULT_GROUP_ID, name: 'General', description: '', directWeight: 50 }],
		criteria: d.criteria.map((c) => ({ ...(c as object), groupId: DEFAULT_GROUP_ID }))
	};
}

/** Accepts v1 (migrated on the fly) and v2 documents; the output is always v2. */
export const DecisionDocSchema = z.preprocess(migrateDoc, DecisionDocV2Schema);

export const RatingKeySchema = z.string().regex(/^[0-9a-f-]{36}:[0-9a-f-]{36}$/i);

export const RatingSchema = z
	.object({
		value: z.number().finite(),
		min: z.number().finite(),
		max: z.number().finite(),
		confidence: z.enum(['low', 'medium', 'high']).nullable(),
		justification: md(),
		links: z.array(LinkSchema).max(50),
		attachmentIds: z.array(z.uuid()).max(50)
	})
	.superRefine((r, ctx) => {
		if (!(r.min <= r.value))
			ctx.addIssue({ code: 'custom', path: ['min'], message: 'min must be ≤ value' });
		if (!(r.value <= r.max))
			ctx.addIssue({ code: 'custom', path: ['max'], message: 'max must be ≥ value' });
	});

export const RatingsDocSchema = z.object({
	schemaVersion: z.literal(1),
	ratings: z.record(RatingKeySchema, RatingSchema)
});

export const TemplatePayloadSchema = z.object({
	weightingMode: z.enum(['direct', 'ahp']),
	/** Optional for payloads saved before groups existed: then one default group. */
	groups: z
		.array(
			z.object({
				name: z.string().min(1).max(100),
				description: md(),
				directWeight: z.number().min(0).max(100)
			})
		)
		.default([]),
	criteria: z.array(
		z.object({
			groupIndex: z.number().int().min(0).default(0),
			name: z.string().min(1).max(100),
			description: md(),
			kind: z.enum(['scale', 'raw']),
			unit: z.string().max(30).nullable(),
			worst: z.number().finite(),
			best: z.number().finite(),
			step: z.number().finite().positive().nullable(),
			directWeight: z.number().min(0).max(100),
			mustHaveThreshold: z.number().finite().nullable()
		})
	),
	ahpJudgments: z.array(
		z.object({
			aIndex: z.number().int().min(0),
			bIndex: z.number().int().min(0),
			value: z.number().refine(isAhpValue)
		})
	),
	groupJudgments: z
		.array(
			z.object({
				aIndex: z.number().int().min(0),
				bIndex: z.number().int().min(0),
				value: z.number().refine(isAhpValue)
			})
		)
		.default([])
});

export type Link = z.infer<typeof LinkSchema>;
export type Group = z.infer<typeof GroupSchema>;
export type Criterion = z.infer<typeof CriterionSchema>;
export type Option = z.infer<typeof OptionSchema>;
export type AhpJudgment = z.infer<typeof AhpJudgmentSchema>;
export type DecisionDoc = z.infer<typeof DecisionDocSchema>;
export type Rating = z.infer<typeof RatingSchema>;
export type RatingsDoc = z.infer<typeof RatingsDocSchema>;
export type TemplatePayload = z.infer<typeof TemplatePayloadSchema>;

export const ratingKey = (optionId: string, criterionId: string) => `${optionId}:${criterionId}`;

/** Rule §5.3: scale ratings must lie within the reference range. Returns error messages. */
export function checkRatingAgainstCriterion(r: Rating, c: Criterion): string[] {
	if (c.kind !== 'scale') return [];
	const lo = Math.min(c.worst, c.best);
	const hi = Math.max(c.worst, c.best);
	const errs: string[] = [];
	for (const f of ['value', 'min', 'max'] as const)
		if (r[f] < lo || r[f] > hi) errs.push(`${f} must be within ${lo}–${hi}`);
	return errs;
}

/** Cross-document check: keys refer to existing options/criteria and scale ratings are in range. */
export function checkRatingsAgainstDoc(ratings: RatingsDoc, doc: DecisionDoc): string[] {
	const crit = new Map(doc.criteria.map((c) => [c.id, c]));
	const opts = new Set(doc.options.map((o) => o.id));
	const errs: string[] = [];
	for (const [key, r] of Object.entries(ratings.ratings)) {
		const [oid, cid] = key.split(':');
		const c = crit.get(cid);
		if (!opts.has(oid) || !c) {
			errs.push(`${key}: unknown option or criterion`);
			continue;
		}
		for (const e of checkRatingAgainstCriterion(r, c)) errs.push(`${key}: ${e}`);
	}
	return errs;
}
