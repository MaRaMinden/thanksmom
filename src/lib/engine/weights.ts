import type { AhpJudgment, Criterion } from '../schema';
import type { AhpInfo, WeightsResult } from './types';

export const RI: Record<number, number> = {
	1: 0,
	2: 0,
	3: 0.58,
	4: 0.9,
	5: 1.12,
	6: 1.24,
	7: 1.32,
	8: 1.41,
	9: 1.45,
	10: 1.49
};

/** §6.1 */
export function norm(v: number, c: Pick<Criterion, 'worst' | 'best'>): number {
	const x = (v - c.worst) / (c.best - c.worst);
	return Math.min(1, Math.max(0, x));
}

export function directWeights(criteria: Criterion[], override?: number[]): WeightsResult {
	const raw = criteria.map((c, i) => override?.[i] ?? c.directWeight);
	const sum = raw.reduce((s, x) => s + x, 0);
	if (!(sum > 0)) return { weights: raw.map(() => 0), error: 'NO_WEIGHTS', ahp: null };
	return { weights: raw.map((x) => x / sum), error: null, ahp: null };
}

export function ahpWeights(criteria: Criterion[], judgments: AhpJudgment[]): WeightsResult {
	const n = criteria.length;
	if (n < 2 || n > 10) return { weights: criteria.map(() => 0), error: 'AHP_RANGE', ahp: null };
	const idx = new Map(criteria.map((c, i) => [c.id, i]));
	const A = Array.from({ length: n }, () => new Array<number>(n).fill(1));
	let made = 0;
	for (const j of judgments) {
		const i1 = idx.get(j.a);
		const i2 = idx.get(j.b);
		if (i1 === undefined || i2 === undefined || i1 === i2) continue;
		A[i1][i2] = j.value;
		A[i2][i1] = 1 / j.value;
		made++;
	}
	const g = A.map((row) =>
		Math.pow(
			row.reduce((p, x) => p * x, 1),
			1 / n
		)
	);
	const gs = g.reduce((s, x) => s + x, 0);
	const w = g.map((x) => x / gs);
	const Aw = A.map((row) => row.reduce((s, x, j) => s + x * w[j], 0));
	const lambdaMax = Aw.reduce((s, x, i) => s + x / w[i], 0) / n;
	const ci = (lambdaMax - n) / (n - 1);
	const cr = n <= 2 ? 0 : Math.max(0, ci) / RI[n];
	let worst: AhpInfo['mostInconsistent'] = null;
	let worstDev = -1;
	for (let i = 0; i < n; i++)
		for (let j = i + 1; j < n; j++) {
			const dev = Math.abs((A[i][j] * w[j]) / w[i] - 1);
			if (dev > worstDev) {
				worstDev = dev;
				worst = { aId: criteria[i].id, bId: criteria[j].id, deviation: dev };
			}
		}
	const ahp: AhpInfo = {
		judgmentsMade: made,
		judgmentsTotal: (n * (n - 1)) / 2,
		lambdaMax,
		ci,
		cr,
		warning: cr > 0.1,
		mostInconsistent: cr > 0.1 ? worst : null
	};
	return { weights: w, error: null, ahp };
}
