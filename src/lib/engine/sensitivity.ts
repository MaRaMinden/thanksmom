import type { StabilityInterval } from './types';

const EPS = 1e-12;

/**
 * Stability interval of every criterion for the current top option (§6.7).
 * `norms[k][j]` = normalised value of eligible option k on criterion j; `top` is the index
 * of the current winner among them.
 */
export function stabilityIntervals(
	criterionIds: string[],
	weights: number[],
	norms: number[][],
	top: number
): StabilityInterval[] {
	const n = weights.length;
	return criterionIds.map((criterionId, i) => {
		const cur = weights[i];
		// score_k(t) = a_k + b_k t  (scores on 0..100)
		const lines = norms.map((row) => {
			let rest = 0;
			let restEqual = 0;
			for (let j = 0; j < n; j++) {
				if (j === i) continue;
				rest += weights[j] * row[j];
				restEqual += row[j];
			}
			const a = cur < 1 - EPS ? (100 * rest) / (1 - cur) : n > 1 ? (100 * restEqual) / (n - 1) : 0;
			return { a, b: 100 * row[i] - a };
		});
		let lo = 0;
		let hi = 1;
		const t = lines[top];
		lines.forEach((l, k) => {
			if (k === top) return;
			const p = t.a - l.a;
			const q = t.b - l.b;
			if (q > EPS) lo = Math.max(lo, -p / q);
			else if (q < -EPS) hi = Math.min(hi, -p / q);
		});
		lo = Math.min(lo, cur);
		hi = Math.max(hi, cur);
		const sensitive = (lo > 0 && cur - lo < 0.05) || (hi < 1 && hi - cur < 0.05);
		return { criterionId, current: cur, lo, hi, sensitive };
	});
}
