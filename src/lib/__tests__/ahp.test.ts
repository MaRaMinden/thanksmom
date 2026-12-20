import { describe, expect, it } from 'vitest';
import { AHP_STEPS, clearJudgment, getJudgment, posToValue, setJudgment, valueToPos } from '../ahp';
import { ahpWeights } from '../engine';
import { judg, P, Q, S } from '../engine/__tests__/fixtures';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';

describe('ahp ui helpers', () => {
	it('maps slider positions both ways', () => {
		for (let p = 0; p < AHP_STEPS; p++) expect(valueToPos(posToValue(p))).toBe(p);
		expect(AHP_STEPS).toBe(9);
		expect(posToValue(0)).toBe(9);
		expect(posToValue(4)).toBe(1);
		expect(posToValue(8)).toBeCloseTo(1 / 9);
	});
	it('snaps even values and their reciprocals to the nearest position on a log scale', () => {
		const cases: [number, number][] = [
			[2, 3],
			[4, 5],
			[6, 7],
			[8, 9]
		];
		for (const [v, odd] of cases) {
			expect(posToValue(valueToPos(v))).toBe(odd);
			expect(posToValue(valueToPos(1 / v))).toBeCloseTo(1 / odd);
		}
	});
	it('E2E 4 judgments (odd values only) are inconsistent: CR > 0.10', () => {
		const cs = [P, Q, S];
		// P/Q = 3, P/S = 1/3, Q/S = 3
		const r = ahpWeights(
			cs,
			judg(cs, [
				[1, 2, 3],
				[1, 3, 1 / 3],
				[2, 3, 3]
			])
		);
		expect(r.ahp!.cr).toBeGreaterThan(0.1);
		expect(r.ahp!.cr.toFixed(3)).toBe('1.149');
		expect((r.weights[0] * 100).toFixed(1)).toBe('33.3');
	});
	it('stores pairs with a < b and inverts when reversed', () => {
		const js = setJudgment([], B, A, 3);
		expect(js).toHaveLength(1);
		expect(js[0].a).toBe(A);
		expect(js[0].value).toBeCloseTo(1 / 3);
		expect(getJudgment(js, B, A)).toBeCloseTo(3);
		expect(getJudgment(js, A, B)).toBeCloseTo(1 / 3);
		expect(setJudgment(js, A, B, 2)).toHaveLength(1);
		expect(clearJudgment(js, A, B)).toHaveLength(0);
		expect(getJudgment([], A, B)).toBeNull();
	});
});
