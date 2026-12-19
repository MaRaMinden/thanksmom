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

export const CriterionSchema = z
	.object({
		id: z.uuid(),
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

export const ThanksmomnDocSchema = z
	.object({
		schemaVersion: z.literal(1),
		title: z.string().min(1).max(200),
		description: md(),
		status: z.enum(['draft', 'decided']),
		weightingMode: z.enum(['direct', 'ahp']),
		mcSeed: z.number().int().min(0).max(0xffffffff).default(42),
		chosenOptionId: z.uuid().nullable(),
		thanksmomnNote: md(),
		decidedAt: z.iso.datetime().nullable(),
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
		const seen = new Set<string>();
		d.ahpJudgments.forEach((j, i) => {
			const path = ['ahpJudgments', i];
			if (!cIds.has(j.a) || !cIds.has(j.b))
				ctx.addIssue({ code: 'custom', path, message: 'Unknown criterion in judgment' });
			if (!(j.a < j.b))
				ctx.addIssue({ code: 'custom', path, message: 'Judgment must be stored with a < b' });
			const k = `${j.a}:${j.b}`;
			if (seen.has(k)) ctx.addIssue({ code: 'custom', path, message: 'Duplicate judgment pair' });
			seen.add(k);
		});
	});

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
	criteria: z.array(
		z.object({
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
	)
});

export type Link = z.infer<typeof LinkSchema>;
export type Criterion = z.infer<typeof CriterionSchema>;
export type Option = z.infer<typeof OptionSchema>;
export type AhpJudgment = z.infer<typeof AhpJudgmentSchema>;
export type ThanksmomnDoc = z.infer<typeof ThanksmomnDocSchema>;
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
export function checkRatingsAgainstDoc(ratings: RatingsDoc, doc: ThanksmomnDoc): string[] {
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
