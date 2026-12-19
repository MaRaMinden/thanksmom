import { describe, expect, it } from 'vitest';
import {
	aggregateCell,
	ahpWeights,
	compute,
	mulberry32,
	NotImplemented,
	norm,
	type ThanksmomnModel
} from '../index';
import { A, B, crit, f1, F1_RATINGS, judg, opt, P, Q, ratings, S } from './fixtures';

const near = (a: number | null, b: number, tol = 1e-6) =>
	expect(Math.abs(a! - b)).toBeLessThan(tol);
const byName = (m: ThanksmomnModel, r: ReturnType<typeof compute>, name: string) =>
	r.options[m.options.findIndex((o) => o.name === name)];

describe('F1 direct weights', () => {
	const m = f1();
	const r = compute(m);
	it('weights, exclusion, scores, ranking, ranges', () => {
		r.weights.forEach((w, i) => near(w, [0.5, 0.3, 0.2][i]));
		const [a, b, c] = ['A', 'B', 'C'].map((n) => byName(m, r, n));
		expect(c.status).toBe('excluded');
		expect(c.excludedReasons[0]).toMatchObject({
			criterionName: 'Price',
			value: 900,
			threshold: 800
		});
		near(a.score, 52.5);
		near(b.score, 61.0);
		expect(r.ranking).toEqual([B.id, A.id]);
		expect([a.rank, b.rank]).toEqual([2, 1]);
		near(a.scoreMin, 45.0);
		near(a.scoreMax, 60.0);
		near(b.scoreMin, 57.0);
		near(b.scoreMax, 63.0);
	});
	it('win probability (seed 42, N=10000)', () => {
		const [a, b] = ['A', 'B'].map((n) => byName(m, r, n));
		expect(b.winProbability).toBeGreaterThanOrEqual(0.985);
		expect(b.winProbability).toBeLessThanOrEqual(1);
		near(a.winProbability, 1 - b.winProbability!, 1e-9);
	});
	it('stability intervals', () => {
		const [p, q, s] = r.stability;
		near(p.lo, 0.130435, 1e-4);
		near(p.hi, 1, 1e-9);
		near(q.lo, 0, 1e-9);
		near(q.hi, 0.477612, 1e-4);
		near(s.lo, 0, 1e-9);
		near(s.hi, 1, 1e-9);
		expect(r.stability.some((x) => x.sensitive)).toBe(false);
	});
	it('flags a sensitive weight when the boundary is within 5 pp', () => {
		let flagged = 0;
		for (let q = 10; q <= 120; q += 2) {
			const r2 = compute(f1({ weightOverride: [50, q, 20] }));
			for (const s of r2.stability) {
				const near5 =
					(s.lo > 0 && s.current - s.lo < 0.05) || (s.hi < 1 && s.hi - s.current < 0.05);
				expect(s.sensitive).toBe(near5);
				if (s.sensitive) flagged++;
			}
		}
		expect(flagged).toBeGreaterThan(0);
	});
	it('what-if override replaces stored weights', () => {
		const r3 = compute(f1({ weightOverride: [50, 90, 20] }));
		near(r3.weights[1], 0.5625);
		expect(r3.ranking[0]).toBe(A.id);
		near(r3.options[0].score, 60.9375);
		near(r3.options[1].score, 56.875);
	});
});

describe('F1 variants', () => {
	it('incomplete', () => {
		const m = f1({ ratings: ratings({ ...F1_RATINGS, 'B:Support': undefined }) });
		const r = compute(m);
		const b = byName(m, r, 'B');
		expect(b.status).toBe('incomplete');
		expect(b.missing.map((x) => x.criterionName)).toEqual(['Support']);
		expect(b.score).toBeNull();
		expect(b.partialScore).toBeGreaterThan(0);
		expect(r.ranking).toEqual([A.id]);
		near(byName(m, r, 'A').winProbability, 1);
		expect(b.winProbability).toBeNull();
	});
	it('missing must-have rating ⇒ incomplete, not excluded', () => {
		const m = f1({ ratings: ratings({ ...F1_RATINGS, 'B:Price': undefined }) });
		expect(byName(m, compute(m), 'B').status).toBe('incomplete');
	});
	it('at risk', () => {
		const m = f1({ ratings: ratings({ ...F1_RATINGS, 'A:Price': [700, 700, 850] }) });
		const a = byName(m, compute(m), 'A');
		expect(a.status).toBe('ranked');
		expect(a.atRisk.map((x) => x.criterionName)).toEqual(['Price']);
	});
});

describe('AHP', () => {
	const cs = [P, Q, S];
	const ahp = (list: [number, number, number][], c = cs) => ahpWeights(c, judg(c, list));
	it('F2 consistent', () => {
		const r = ahp([
			[1, 2, 2],
			[1, 3, 4],
			[2, 3, 2]
		]);
		[0.571429, 0.285714, 0.142857].forEach((x, i) => near(r.weights[i], x));
		near(r.ahp!.cr, 0);
		expect(r.ahp!.warning).toBe(false);
		expect(r.ahp!.judgmentsMade).toBe(3);
		expect(r.ahp!.judgmentsTotal).toBe(3);
	});
	it('F3 inconsistent', () => {
		const r = ahp([
			[1, 2, 3],
			[1, 3, 0.5],
			[2, 3, 4]
		]);
		[0.376668, 0.362166, 0.261167].forEach((x, i) => near(r.weights[i], x, 1e-5));
		near(r.ahp!.cr, 1.0614, 1e-3);
		expect(r.ahp!.warning).toBe(true);
		expect(r.ahp!.mostInconsistent).not.toBeNull();
	});
	it('F4 four criteria', () => {
		const c4 = [1, 2, 3, 4].map((n) => crit(n, { name: `C${n}` }));
		const r = ahp(
			[
				[1, 2, 3],
				[1, 3, 5],
				[1, 4, 7],
				[2, 3, 3],
				[2, 4, 5],
				[3, 4, 3]
			],
			c4
		);
		[0.563813, 0.263378, 0.117786, 0.055022].forEach((x, i) => near(r.weights[i], x, 1e-5));
		near(r.ahp!.cr, 0.0433, 1e-3);
		expect(r.ahp!.warning).toBe(false);
	});
	it('missing judgments default to 1; range 2..10 only', () => {
		const r = ahp([]);
		r.weights.forEach((w) => near(w, 1 / 3));
		expect(ahpWeights([P], []).error).toBe('AHP_RANGE');
		const eleven = Array.from({ length: 11 }, (_, i) => crit(i + 1, { name: `c${i}` }));
		expect(ahpWeights(eleven, []).error).toBe('AHP_RANGE');
	});
	it('compute uses AHP weights in ahp mode', () => {
		const m = f1({
			weightingMode: 'ahp',
			ahpJudgments: judg(f1().criteria, [
				[1, 2, 2],
				[1, 3, 4],
				[2, 3, 2]
			])
		});
		near(compute(m).weights[0], 0.571429);
	});
});

describe('F5 direction & clamping', () => {
	const up = { worst: 0, best: 10 };
	const down = { worst: 10, best: 0 };
	it('mirrors', () => {
		for (const v of [0, 2.5, 5, 7, 10]) near(norm(v, up), 1 - norm(v, down), 1e-12);
		near(norm(2.5, up), 0.25);
		near(norm(2.5, down), 0.75);
	});
	it('clamps', () => {
		expect(norm(-5, up)).toBe(0);
		expect(norm(15, up)).toBe(1);
		expect(norm(15, down)).toBe(0);
		expect(norm(-5, down)).toBe(1);
	});
});

describe('F6 determinism', () => {
	it('same seed ⇒ deep-equal', () => {
		expect(compute(f1())).toEqual(compute(f1()));
	});
	it('mulberry32 is deterministic and in [0,1)', () => {
		const a = mulberry32(7);
		const b = mulberry32(7);
		for (let i = 0; i < 100; i++) {
			const x = a();
			expect(x).toBe(b());
			expect(x).toBeGreaterThanOrEqual(0);
			expect(x).toBeLessThan(1);
		}
	});
	it('different seeds may differ', () => {
		const m = f1({ ratings: ratings({ ...F1_RATINGS, 'B:Price': [400, 100, 790] }), seed: 1 });
		const r1 = compute(m);
		const r2 = compute({ ...m, seed: 2 });
		expect(r1.options[0].winProbability).not.toBe(r2.options[0].winProbability);
	});
});

describe('F7 errors', () => {
	it('all weights 0 ⇒ NO_WEIGHTS', () => {
		const zero = [P, Q, S].map((c) => ({ ...c, directWeight: 0 }));
		const r = compute(f1({ criteria: zero }));
		expect(r.error).toBe('NO_WEIGHTS');
		expect(r.ranking).toEqual([]);
	});
	it('no options / no criteria ⇒ empty result', () => {
		expect(compute(f1({ options: [] })).ranking).toEqual([]);
		const r = compute(f1({ criteria: [] }));
		expect(r.ranking).toEqual([]);
		expect(r.error).toBeNull();
	});
});

describe('aggregateCell', () => {
	it('0 → null, 1 → itself, >1 throws', () => {
		expect(aggregateCell([])).toBeNull();
		expect(aggregateCell([{ value: 1, min: 0, max: 2 }])).toEqual({ value: 1, min: 0, max: 2 });
		expect(() =>
			aggregateCell([
				{ value: 1, min: 1, max: 1 },
				{ value: 2, min: 2, max: 2 }
			])
		).toThrow(NotImplemented);
	});
});

describe('notices & ties', () => {
	it('tied winners share rank 1, ordered by index, and raise a notice', () => {
		const cs = [crit(1, { name: 'X', worst: 0, best: 10 })];
		const os = [opt(1, 'o1'), opt(2, 'o2')];
		const m: ThanksmomnModel = {
			criteria: cs,
			options: os,
			weightingMode: 'direct',
			ahpJudgments: [],
			ratings: ratings({ 'o1:X': [5], 'o2:X': [5] }, os, cs),
			seed: 1
		};
		const r = compute(m);
		expect(r.options.map((o) => o.rank)).toEqual([1, 1]);
		expect(r.ranking).toEqual([os[0].id, os[1].id]);
		expect(r.notices.map((n) => n.code)).toContain('WINNER_NOT_UNIQUE');
		near(r.options[0].winProbability, 0.5);
	});
	it('uncertain ranking when top win probability < 60 %', () => {
		const cs = [crit(1, { name: 'X', worst: 0, best: 10 })];
		const os = [opt(1, 'o1'), opt(2, 'o2')];
		const m: ThanksmomnModel = {
			criteria: cs,
			options: os,
			weightingMode: 'direct',
			ahpJudgments: [],
			ratings: ratings({ 'o1:X': [5, 0, 10], 'o2:X': [5, 0, 10] }, os, cs),
			seed: 3
		};
		expect(compute(m).notices.map((n) => n.code)).toContain('UNCERTAIN_RANKING');
	});
});

describe('property tests', () => {
	it('invariants hold on random models', () => {
		const rnd = mulberry32(12345);
		for (let iter = 0; iter < 60; iter++) {
			const nc = 1 + Math.floor(rnd() * 5);
			const no = 2 + Math.floor(rnd() * 4);
			const cs = Array.from({ length: nc }, (_, i) =>
				crit(i + 1, {
					name: `c${i}`,
					kind: 'raw',
					step: null,
					worst: rnd() < 0.5 ? 0 : 100,
					best: rnd() < 0.5 ? 100 : 0,
					directWeight: 1 + Math.floor(rnd() * 100)
				})
			);
			cs.forEach((c) => {
				if (c.worst === c.best) c.best = c.worst + 50;
			});
			const os = Array.from({ length: no }, (_, i) => opt(i + 1, `o${i}`));
			const cells: ThanksmomnModel['ratings'] = {};
			for (const o of os)
				for (const c of cs) {
					const v = Math.round(rnd() * 100);
					const lo = Math.max(0, v - Math.round(rnd() * 20));
					const hi = Math.min(100, v + Math.round(rnd() * 20));
					cells[`${o.id}:${c.id}`] = [{ value: v, min: lo, max: hi }];
				}
			const r = compute({
				criteria: cs,
				options: os,
				weightingMode: 'direct',
				ahpJudgments: [],
				ratings: cells,
				seed: Math.floor(rnd() * 2 ** 32),
				iterations: 500
			});
			expect(Math.abs(r.weights.reduce((s, x) => s + x, 0) - 1)).toBeLessThan(1e-9);
			let pSum = 0;
			for (const o of r.options) {
				expect(o.status).toBe('ranked');
				expect(o.scoreMin!).toBeLessThanOrEqual(o.score! + 1e-9);
				expect(o.score!).toBeLessThanOrEqual(o.scoreMax! + 1e-9);
				expect(o.score!).toBeGreaterThanOrEqual(-1e-9);
				expect(o.score!).toBeLessThanOrEqual(100 + 1e-9);
				pSum += o.winProbability!;
			}
			expect(Math.abs(pSum - 1)).toBeLessThan(1e-9);
			r.stability.forEach((s) => {
				expect(s.lo).toBeLessThanOrEqual(s.current + 1e-12);
				expect(s.hi).toBeGreaterThanOrEqual(s.current - 1e-12);
			});
		}
	});
	it('AHP weights sum to 1', () => {
		const rnd = mulberry32(9);
		const vals = [1 / 9, 1 / 3, 1, 2, 5, 9];
		for (let i = 0; i < 40; i++) {
			const n = 2 + Math.floor(rnd() * 8);
			const cs = Array.from({ length: n }, (_, k) => crit(k + 1, { name: `c${k}` }));
			const js: [number, number, number][] = [];
			for (let a = 1; a <= n; a++)
				for (let b = a + 1; b <= n; b++)
					if (rnd() < 0.7) js.push([a, b, vals[Math.floor(rnd() * vals.length)]]);
			const r = ahpWeights(cs, judg(cs, js));
			expect(Math.abs(r.weights.reduce((s, x) => s + x, 0) - 1)).toBeLessThan(1e-9);
		}
	});
});
