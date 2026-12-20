import { describe, expect, it } from 'vitest';
import {
	checkRatingsAgainstDoc,
	RatingSchema,
	RatingsDocSchema,
	DecisionDocSchema,
	checkRatingAgainstCriterion,
	type DecisionDoc
} from '../../schema';
import { G1, A, P, Q, S, B, uid } from './fixtures';

const doc = (over: Partial<DecisionDoc> = {}): DecisionDoc => ({
	schemaVersion: 2,
	title: 'T',
	description: '',
	status: 'draft',
	weightingMode: 'direct',
	mcSeed: 42,
	chosenOptionId: null,
	decisionNote: '',
	decidedAt: null,
	groups: [G1],
	criteria: [P, Q, S],
	options: [A, B],
	ahpJudgments: [],
	...over
});
const rating = {
	value: 3,
	min: 3,
	max: 3,
	confidence: null,
	justification: '',
	links: [],
	attachmentIds: []
};

describe('schema', () => {
	it('accepts a valid doc', () => {
		expect(DecisionDocSchema.safeParse(doc()).success).toBe(true);
	});
	it('rejects bad docs', () => {
		const bad = (d: unknown) => expect(DecisionDocSchema.safeParse(d).success).toBe(false);
		bad(doc({ title: '' }));
		bad(doc({ chosenOptionId: uid(999) }));
		bad(doc({ criteria: [{ ...P, worst: 5, best: 5 }] }));
		bad(doc({ criteria: [{ ...P, step: 1 }] }));
		bad(doc({ ahpJudgments: [{ a: uid(2), b: uid(1), value: 2 }] }));
		bad(doc({ ahpJudgments: [{ a: uid(1), b: uid(2), value: 2.5 }] }));
		bad(
			doc({
				ahpJudgments: [
					{ a: uid(1), b: uid(2), value: 2 },
					{ a: uid(1), b: uid(2), value: 3 }
				]
			})
		);
		bad({ ...doc(), schemaVersion: 3 });
		bad(doc({ options: [{ ...A, links: [{ url: 'javascript:alert(1)', title: null }] }] }));
	});
	it('rating: rejects min > value and max < value', () => {
		expect(RatingSchema.safeParse(rating).success).toBe(true);
		expect(RatingSchema.safeParse({ ...rating, min: 4 }).success).toBe(false);
		expect(RatingSchema.safeParse({ ...rating, max: 2 }).success).toBe(false);
	});
	it('rating: scale values outside range rejected, raw allowed', () => {
		expect(checkRatingAgainstCriterion({ ...rating, value: 6, max: 6 }, Q)).not.toEqual([]);
		expect(
			checkRatingAgainstCriterion({ ...rating, value: 5000, min: 5000, max: 5000 }, P)
		).toEqual([]);
	});
	it('ratings doc cross-checks', () => {
		const ok = RatingsDocSchema.parse({
			schemaVersion: 1,
			ratings: { [`${A.id}:${Q.id}`]: rating }
		});
		expect(checkRatingsAgainstDoc(ok, doc())).toEqual([]);
		const unk = RatingsDocSchema.parse({
			schemaVersion: 1,
			ratings: { [`${uid(555)}:${Q.id}`]: rating }
		});
		expect(checkRatingsAgainstDoc(unk, doc())).not.toEqual([]);
		const oor = RatingsDocSchema.parse({
			schemaVersion: 1,
			ratings: { [`${A.id}:${Q.id}`]: { ...rating, value: 9, min: 9, max: 9 } }
		});
		expect(checkRatingsAgainstDoc(oor, doc())).not.toEqual([]);
	});
});
