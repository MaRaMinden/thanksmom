import { describe, expect, it } from 'vitest';
import {
	DEFAULT_GROUP_ID,
	DecisionDocSchema,
	migrateDoc,
	type AhpJudgment,
	type DecisionDoc,
	type Group
} from '../../schema';
import { instantiateTemplate, templateFromDoc } from '../../templates';
import { ahpBlocker } from '../../groups';
import { ahpWeights, compute, directWeights, groupedWeights, toModel } from '..';
import { A, B, F1_RATINGS, G1, P, Q, S, crit, opt, ratings, uid } from './fixtures';

const group = (n: number, name: string, directWeight = 50): Group => ({
	id: uid(900 + n),
	name,
	description: '',
	directWeight
});
const j = (a: number, b: number, value: number): AhpJudgment =>
	uid(a) < uid(b) ? { a: uid(a), b: uid(b), value } : { a: uid(b), b: uid(a), value: 1 / value };

/**
 * GOLDEN FIXTURE (hand-computed). Two groups, Cost (G) and Quality (H).
 *
 * Group matrix (2×2): Cost is 3× as important as Quality.
 *   geometric means √3 and 1/√3, normalised: 3/4 and 1/4. CR = 0 (n ≤ 2).
 *
 * Cost group (3 criteria C1, C2, C3): a12 = 3, a13 = 5, a23 = 2 ⇒
 *   A = [[1, 3, 5], [1/3, 1, 2], [1/5, 1/2, 1]]
 *   row geometric means: 15^(1/3) = 2.466212, (2/3)^(1/3) = 0.873580, (1/10)^(1/3) = 0.464159
 *   sum 3.803951 ⇒ local weights [0.648329, 0.229651, 0.122020]
 *   A·w = [1.947384, 0.689802, 0.366512]; λmax = mean((A·w)ᵢ / wᵢ) = 3.003695
 *   CI = (λmax − 3)/2 = 0.001847; RI(3) = 0.58 ⇒ CR = 0.003185 (no warning)
 *
 * Quality group (3 criteria Q1, Q2, Q3): a cyclic, maximally inconsistent triple
 *   Q1 over Q2 = 9, Q2 over Q3 = 9, Q3 over Q1 = 9 ⇒ A = [[1, 9, 1/9], [1/9, 1, 9], [9, 1/9, 1]]
 *   every row product is 1 ⇒ geometric means all 1 ⇒ local weights [1/3, 1/3, 1/3]
 *   every row of A·w is (1 + 9 + 1/9)/3 = 3.370370 = 10.111111 × (1/3) ⇒ λmax = 10.111111
 *   CI = (10.111111 − 3)/2 = 3.555556; CR = 3.555556 / 0.58 = 6.130268 (warning; far beyond 0.1)
 *   most inconsistent pair: |a·wj/wi − 1| = 8 for (Q1,Q2) and (Q2,Q3), 8/9 for (Q1,Q3) ⇒ (Q1,Q2)
 *
 * Global weights = group weight × local weight:
 *   Cost:    0.75 × [0.648329, 0.229651, 0.122020] = [0.486247, 0.172238, 0.091515]
 *   Quality: 0.25 × 1/3 = 0.083333 each          (sum = 0.75 + 0.25 = 1)
 */
const GC = group(1, 'Cost');
const GQ = group(2, 'Quality');
const goldenCriteria = [
	crit(11, { name: 'C1', groupId: GC.id }),
	crit(12, { name: 'C2', groupId: GC.id }),
	crit(13, { name: 'C3', groupId: GC.id }),
	crit(21, { name: 'Q1', groupId: GQ.id }),
	crit(22, { name: 'Q2', groupId: GQ.id }),
	crit(23, { name: 'Q3', groupId: GQ.id })
];
const goldenJudgments: AhpJudgment[] = [
	{ a: GC.id, b: GQ.id, value: 3 },
	j(11, 12, 3),
	j(11, 13, 5),
	j(12, 13, 2),
	j(21, 22, 9),
	j(22, 23, 9),
	j(23, 21, 9)
];
const groups = [GC, GQ];

describe('two-level AHP golden fixture', () => {
	const r = groupedWeights(goldenCriteria, groups, goldenJudgments, 'ahp');

	it('global weights', () => {
		const expected = [0.486247, 0.172238, 0.091515, 1 / 12, 1 / 12, 1 / 12];
		expected.forEach((e, i) => expect(r.weights[i]).toBeCloseTo(e, 6));
		expect(r.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
		expect(r.groupWeights[0]).toBeCloseTo(0.75, 12);
		expect(r.groupWeights[1]).toBeCloseTo(0.25, 12);
	});

	it('CR per matrix', () => {
		expect(r.matrices.map((m) => m.groupId)).toEqual([null, GC.id, GQ.id]);
		const [g, c, q] = r.matrices.map((m) => m.info);
		expect(g.cr).toBe(0);
		expect(c.cr).toBeCloseTo(0.003185, 6);
		expect(c.lambdaMax).toBeCloseTo(3.003695, 6);
		expect(c.warning).toBe(false);
		expect(q.cr).toBeCloseTo(6.130268, 6);
		expect(q.lambdaMax).toBeCloseTo(10.111111, 5);
		expect(q.warning).toBe(true);
		expect(q.mostInconsistent).toMatchObject({ aId: uid(21), bId: uid(22) });
		expect(q.mostInconsistent!.deviation).toBeCloseTo(8, 9);
		// aggregate: worst CR, summed counts
		expect(r.ahp!.cr).toBeCloseTo(6.130268, 6);
		expect(r.ahp!.judgmentsMade).toBe(7);
		expect(r.ahp!.judgmentsTotal).toBe(7);
	});

	it('compute() uses the grouped weights and flags the inconsistent matrix', () => {
		const m = {
			criteria: goldenCriteria,
			groups,
			options: [A, B],
			weightingMode: 'ahp' as const,
			ahpJudgments: goldenJudgments,
			ratings: {},
			seed: 1
		};
		const res = compute(m);
		expect(res.weights[0]).toBeCloseTo(0.486247, 6);
		expect(res.ahpMatrices).toHaveLength(3);
		expect(res.notices.some((n) => n.code === 'AHP_INCONSISTENT')).toBe(true);
	});
});

describe('grouped weights properties', () => {
	it('single group ⇒ identical to the flat computation', () => {
		const cs = [P, Q, S];
		const js = [j(1, 2, 3), j(1, 3, 5), j(2, 3, 3)];
		const flat = ahpWeights(cs, js);
		const grouped = groupedWeights(cs, [G1], js, 'ahp');
		expect(grouped.weights).toEqual(flat.weights);
		expect(grouped.ahp).toEqual(flat.ahp);
		expect(groupedWeights(cs, [G1], [], 'direct').weights).toEqual(directWeights(cs).weights);
		expect(groupedWeights(cs, undefined, js, 'ahp').weights).toEqual(flat.weights);
	});

	it('weights sum to 1 for random grouped documents (direct and ahp)', () => {
		let seed = 7;
		const rnd = () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;
		const VALUES = [1 / 9, 1 / 5, 1 / 3, 1, 3, 5, 9];
		for (let run = 0; run < 200; run++) {
			const gs = Array.from({ length: 1 + Math.floor(rnd() * 4) }, (_, k) =>
				group(k + 1, `G${k}`, Math.floor(rnd() * 100) + 1)
			);
			const cs = Array.from({ length: 1 + Math.floor(rnd() * 9) }, (_, k) =>
				crit(k + 1, {
					name: `c${k}`,
					groupId: gs[Math.floor(rnd() * gs.length)].id,
					directWeight: Math.floor(rnd() * 100) + 1
				})
			);
			const js: AhpJudgment[] = [];
			const pairs = (ids: string[]) => {
				for (let a = 0; a < ids.length; a++)
					for (let b = a + 1; b < ids.length; b++) {
						const v = VALUES[Math.floor(rnd() * VALUES.length)];
						js.push(
							ids[a] < ids[b]
								? { a: ids[a], b: ids[b], value: v }
								: { a: ids[b], b: ids[a], value: 1 / v }
						);
					}
			};
			const used = gs.filter((g) => cs.some((c) => c.groupId === g.id));
			if (used.length > 1) pairs(used.map((g) => g.id));
			for (const g of used) pairs(cs.filter((c) => c.groupId === g.id).map((c) => c.id));
			for (const mode of ['direct', 'ahp'] as const) {
				const r = groupedWeights(cs, gs, js, mode);
				expect(r.error).toBeNull();
				expect(Math.abs(r.weights.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-9);
			}
		}
	});

	it('a single-criterion group inherits the full group weight; empty groups take no part', () => {
		const GE = group(3, 'Empty');
		const cs = [
			crit(1, { name: 'solo', groupId: GC.id }),
			crit(2, { name: 'a', groupId: GQ.id }),
			crit(3, { name: 'b', groupId: GQ.id })
		];
		const r = groupedWeights(
			cs,
			[GC, GQ, GE],
			[{ a: GC.id, b: GQ.id, value: 3 }, j(2, 3, 1)],
			'ahp'
		);
		expect(r.weights[0]).toBeCloseTo(0.75, 12);
		expect(r.weights[1] + r.weights[2]).toBeCloseTo(0.25, 12);
		expect(r.matrices.map((m) => m.groupId)).toEqual([null, GQ.id]);
		const d = groupedWeights(cs, [GC, GQ, GE], [], 'direct');
		expect(d.weights[0]).toBeCloseTo(0.5, 12); // groups 50/50, solo gets the full group weight
	});

	it('direct mode: group weight × share within the group', () => {
		const cs = [
			crit(1, { name: 'a', groupId: GC.id, directWeight: 30 }),
			crit(2, { name: 'b', groupId: GC.id, directWeight: 10 }),
			crit(3, { name: 'c', groupId: GQ.id, directWeight: 80 })
		];
		const r = groupedWeights(
			cs,
			[group(1, 'x', 75), group(2, 'y', 25)].map((g, i) => ({ ...g, id: [GC, GQ][i].id })),
			[],
			'direct'
		);
		[0.5625, 0.1875, 0.25].forEach((e, i) => expect(r.weights[i]).toBeCloseTo(e, 12));
	});

	it('each matrix needs 2–10 elements', () => {
		const many = Array.from({ length: 11 }, (_, k) =>
			crit(k + 1, { name: `c${k}`, groupId: GC.id })
		);
		expect(groupedWeights(many, [GC], [], 'ahp').error).toBe('AHP_RANGE');
		const gs = Array.from({ length: 11 }, (_, k) => group(k + 1, `g${k}`));
		const cs = gs.map((g, k) => crit(k + 1, { name: `c${k}`, groupId: g.id }));
		expect(groupedWeights(cs, gs, [], 'ahp').error).toBe('AHP_RANGE');
		expect(groupedWeights(cs, gs, [], 'direct').error).toBeNull();
		expect(ahpBlocker({ groups: gs, criteria: cs })).toEqual({ kind: 'groups', count: 11 });
		expect(
			ahpBlocker({ groups: [GC, GQ], criteria: [...many, crit(50, { name: 'q', groupId: GQ.id })] })
		).toEqual({ kind: 'inGroup', name: 'Cost', count: 11 });
		expect(ahpBlocker({ groups: [GC, GQ], criteria: goldenCriteria })).toBeNull();
	});
});

const v1Doc = (): Record<string, unknown> => ({
	schemaVersion: 1,
	title: 'Old',
	description: '',
	status: 'draft',
	weightingMode: 'ahp',
	mcSeed: 42,
	chosenOptionId: null,
	decisionNote: '',
	decidedAt: null,
	criteria: [P, Q, S].map(({ groupId: _g, ...c }) => c),
	options: [A, B],
	ahpJudgments: [j(1, 2, 3), j(1, 3, 5), j(2, 3, 3)]
});

describe('schemaVersion 2 and migration', () => {
	it('migrateDoc puts every criterion in one default group and is pure', () => {
		const raw = v1Doc();
		const before = JSON.stringify(raw);
		const m = migrateDoc(raw) as DecisionDoc;
		expect(JSON.stringify(raw)).toBe(before);
		expect(m.schemaVersion).toBe(2);
		expect(m.groups).toHaveLength(1);
		expect(m.criteria.every((c) => c.groupId === DEFAULT_GROUP_ID)).toBe(true);
		expect(migrateDoc(m)).toBe(m);
		expect(DecisionDocSchema.safeParse(raw).success).toBe(true);
	});

	it('a migrated v1 doc gives identical results', () => {
		const doc = DecisionDocSchema.parse(v1Doc());
		const cells = ratings(F1_RATINGS, [A, B, opt(103, 'C')]);
		const mk = (criteria: typeof doc.criteria, groups?: Group[]) =>
			compute({
				criteria,
				groups,
				options: [A, B],
				weightingMode: 'ahp',
				ahpJudgments: doc.ahpJudgments,
				ratings: cells,
				seed: 42
			});
		const flat = mk(doc.criteria.map((c) => ({ ...c, groupId: G1.id })));
		const migrated = compute(toModel(doc, { schemaVersion: 1, ratings: {} }));
		expect(migrated.weights).toEqual(flat.weights);
		expect(migrated.ahp).toEqual(flat.ahp);
		expect(migrated.weights).toEqual(ahpWeights(doc.criteria, doc.ahpJudgments).weights);
	});

	it('rejects a judgment between criteria of different groups, and unknown versions', () => {
		const doc = {
			...(DecisionDocSchema.parse(v1Doc()) as DecisionDoc),
			schemaVersion: 2
		};
		const g2 = group(2, 'Other');
		const split = {
			...doc,
			groups: [...doc.groups, g2],
			criteria: doc.criteria.map((c, i) => (i === 0 ? { ...c, groupId: g2.id } : c))
		};
		const bad = DecisionDocSchema.safeParse(split);
		expect(bad.success).toBe(false);
		expect(JSON.stringify(bad.error?.issues)).toContain('different groups');
		// a group judgment is fine, and mixing a group with a criterion is not
		const ok = { ...split, ahpJudgments: [{ a: g2.id, b: DEFAULT_GROUP_ID, value: 3 }] };
		expect(DecisionDocSchema.safeParse(ok).success).toBe(true);
		const mixed = { ...split, ahpJudgments: [{ a: uid(1), b: DEFAULT_GROUP_ID, value: 3 }] };
		expect(DecisionDocSchema.safeParse(mixed).success).toBe(false);
		expect(DecisionDocSchema.safeParse({ ...doc, schemaVersion: 3 }).success).toBe(false);
		expect(
			DecisionDocSchema.safeParse({ ...doc, criteria: [{ ...doc.criteria[0], groupId: uid(555) }] })
				.success
		).toBe(false);
	});

	it('templates round-trip groups and judgments; legacy payloads get one group', () => {
		const doc = {
			...(DecisionDocSchema.parse(v1Doc()) as DecisionDoc)
		};
		const split: DecisionDoc = {
			...doc,
			groups: [...doc.groups, group(2, 'Other')],
			ahpJudgments: [{ a: uid(902), b: DEFAULT_GROUP_ID, value: 3 }, j(1, 2, 3)]
		};
		const payload = templateFromDoc(split);
		expect(payload.groupJudgments).toHaveLength(1);
		expect(payload.ahpJudgments).toHaveLength(1);
		const back = instantiateTemplate(payload, 'T');
		expect(DecisionDocSchema.safeParse(back).success).toBe(true);
		expect(back.groups.map((g) => g.name)).toEqual([
			'General',
			'Group 2'.replace('Group 2', 'Other')
		]);
		expect(back.ahpJudgments).toHaveLength(2);
		const legacy = instantiateTemplate(
			{
				weightingMode: 'direct',
				groups: [],
				criteria: payload.criteria.map((c) => ({ ...c, groupIndex: 0 })),
				ahpJudgments: [],
				groupJudgments: []
			},
			'L'
		);
		expect(legacy.groups).toHaveLength(1);
		expect(DecisionDocSchema.safeParse(legacy).success).toBe(true);
	});
});
