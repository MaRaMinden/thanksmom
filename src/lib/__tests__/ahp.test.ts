import { describe, expect, it } from 'vitest';
import { clearJudgment, getJudgment, posToValue, setJudgment, valueToPos } from '../ahp';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';

describe('ahp ui helpers', () => {
	it('maps slider positions both ways', () => {
		for (let p = 0; p < 17; p++) expect(valueToPos(posToValue(p))).toBe(p);
		expect(posToValue(0)).toBe(9);
		expect(posToValue(8)).toBe(1);
		expect(posToValue(16)).toBeCloseTo(1 / 9);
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
