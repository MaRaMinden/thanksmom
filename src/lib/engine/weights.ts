import type { AhpJudgment, Criterion, Group } from '../schema';
import type { AhpInfo, AhpMatrix, WeightsResult } from './types';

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
	if (!(sum > 0))
		return { weights: raw.map(() => 0), error: 'NO_WEIGHTS', ahp: null, matrices: [] };
	return { weights: raw.map((x) => x / sum), error: null, ahp: null, matrices: [] };
}

export function ahpWeights(criteria: { id: string }[], judgments: AhpJudgment[]): WeightsResult {
	const n = criteria.length;
	if (n < 2 || n > 10)
		return { weights: criteria.map(() => 0), error: 'AHP_RANGE', ahp: null, matrices: [] };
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
	return { weights: w, error: null, ahp, matrices: [] };
}

/** Groups to use: the document's, or one synthetic group holding every criterion. */
function effectiveGroups(
	criteria: Criterion[],
	groups: Group[] | undefined
): { id: string; members: number[] }[] {
	if (!groups || groups.length === 0) return [{ id: '', members: criteria.map((_, i) => i) }];
	return groups.map((g) => ({
		id: g.id,
		members: criteria.flatMap((c, i) => (c.groupId === g.id ? [i] : []))
	}));
}

/** Combines the per-matrix diagnostics: worst CR wins, judgment counts add up. */
function aggregate(matrices: AhpMatrix[]): AhpInfo | null {
	if (matrices.length === 0) return null;
	if (matrices.length === 1) return matrices[0].info;
	const worst = matrices.reduce((a, b) => (b.info.cr > a.info.cr ? b : a));
	return {
		...worst.info,
		judgmentsMade: matrices.reduce((s, m) => s + m.info.judgmentsMade, 0),
		judgmentsTotal: matrices.reduce((s, m) => s + m.info.judgmentsTotal, 0),
		warning: matrices.some((m) => m.info.warning),
		mostInconsistent: worst.info.mostInconsistent
	};
}

/**
 * Two-level weights: global = group weight × weight within the group. Groups without criteria
 * take no part; a group with one criterion passes its full weight on; a single group needs no
 * group matrix (weights are then exactly the flat ones). Every AHP matrix must have 2–10 elements.
 */
export function groupedWeights(
	criteria: Criterion[],
	groups: Group[] | undefined,
	judgments: AhpJudgment[],
	mode: 'direct' | 'ahp'
): WeightsResult & { groupWeights: number[] } {
	const all = effectiveGroups(criteria, groups);
	const active = all.filter((g) => g.members.length > 0);
	const zeros = criteria.map(() => 0);
	const fail = (error: 'NO_WEIGHTS' | 'AHP_RANGE', matrices: AhpMatrix[] = []) => ({
		weights: zeros,
		error,
		ahp: aggregate(matrices),
		matrices,
		groupWeights: all.map(() => 0)
	});
	const gdef = (id: string) => groups?.find((g) => g.id === id);

	const matrices: AhpMatrix[] = [];
	let gw: number[]; // per active group
	let local: number[]; // per criterion, within its group
	local = criteria.map(() => 0);

	if (mode === 'direct') {
		const raw = active.map((g) => (active.length > 1 ? (gdef(g.id)?.directWeight ?? 50) : 1));
		const rawSum = raw.reduce((s, x) => s + x, 0);
		if (!(rawSum > 0)) return fail('NO_WEIGHTS');
		gw = raw.map((x) => x / rawSum);
		for (const [k, g] of active.entries()) {
			const inner = g.members.reduce((s, i) => s + criteria[i].directWeight, 0);
			if (!(inner > 0)) {
				if (gw[k] > 0) return fail('NO_WEIGHTS');
				continue;
			}
			for (const i of g.members) local[i] = criteria[i].directWeight / inner;
		}
	} else {
		if (active.length > 1) {
			const els = active.map((g) => ({ id: g.id }));
			const r = ahpWeights(els, judgments);
			if (r.error) return fail(r.error);
			gw = r.weights;
			matrices.push({ groupId: null, ids: els.map((e) => e.id), info: r.ahp! });
		} else gw = [1];
		for (const g of active) {
			if (g.members.length === 1) {
				local[g.members[0]] = 1;
				continue;
			}
			const els = g.members.map((i) => criteria[i]);
			const r = ahpWeights(els, judgments);
			if (r.error) return fail(r.error, matrices);
			g.members.forEach((i, k) => (local[i] = r.weights[k]));
			matrices.push({ groupId: g.id, ids: els.map((e) => e.id), info: r.ahp! });
		}
	}
	const weights = criteria.map(() => 0);
	const groupWeights = all.map(() => 0);
	active.forEach((g, k) => {
		groupWeights[all.indexOf(g)] = gw[k];
		for (const i of g.members) weights[i] = gw[k] * local[i];
	});
	return { weights, error: null, ahp: aggregate(matrices), matrices, groupWeights };
}
