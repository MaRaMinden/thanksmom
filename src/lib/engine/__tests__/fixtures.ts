import type { Criterion, Group, Option } from '../../schema';
import type { RatingInput, DecisionModel } from '../types';

export const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** The single group every fixture criterion belongs to unless a test says otherwise. */
export const G1: Group = {
	id: uid(900),
	name: 'General',
	description: '',
	directWeight: 50
};

export function crit(n: number, p: Partial<Criterion> & Pick<Criterion, 'name'>): Criterion {
	return {
		id: uid(n),
		groupId: G1.id,
		description: '',
		kind: 'scale',
		unit: null,
		worst: 1,
		best: 5,
		step: 1,
		directWeight: 50,
		mustHaveThreshold: null,
		...p
	};
}

export const opt = (n: number, name: string): Option => ({
	id: uid(n),
	name,
	description: '',
	links: []
});

export const P = crit(1, {
	name: 'Price',
	kind: 'raw',
	unit: '€',
	worst: 1000,
	best: 0,
	step: null,
	directWeight: 50,
	mustHaveThreshold: 800
});
export const Q = crit(2, { name: 'Quality', worst: 1, best: 5, directWeight: 30 });
export const S = crit(3, { name: 'Support', worst: 0, best: 10, directWeight: 20 });
export const A = opt(101, 'A');
export const B = opt(102, 'B');
export const C = opt(103, 'C');

type Cell = [number, number?, number?];
export function ratings(
	table: Record<string, Cell | undefined>,
	options = [A, B, C],
	criteria = [P, Q, S]
): Record<string, RatingInput[]> {
	const out: Record<string, RatingInput[]> = {};
	for (const [k, cell] of Object.entries(table)) {
		if (!cell) continue;
		const [oName, cName] = k.split(':');
		const o = options.find((x) => x.name === oName)!;
		const c = criteria.find((x) => x.name === cName)!;
		out[`${o.id}:${c.id}`] = [{ value: cell[0], min: cell[1] ?? cell[0], max: cell[2] ?? cell[0] }];
	}
	return out;
}

export const F1_RATINGS: Record<string, Cell> = {
	'A:Price': [600],
	'A:Quality': [4, 3, 5],
	'A:Support': [5],
	'B:Price': [400],
	'B:Quality': [3],
	'B:Support': [8, 6, 9],
	'C:Price': [900],
	'C:Quality': [5],
	'C:Support': [10]
};

export function f1(over: Partial<DecisionModel> = {}): DecisionModel {
	return {
		criteria: [P, Q, S],
		options: [A, B, C],
		weightingMode: 'direct',
		ahpJudgments: [],
		ratings: ratings(F1_RATINGS),
		seed: 42,
		...over
	};
}

/** AHP judgments helper: pairs by 1-based criterion numbers → [a,b,value], stored with a<b. */
export function judg(cs: Criterion[], list: [number, number, number][]) {
	return list.map(([i, j, value]) => {
		const a = cs[i - 1].id;
		const b = cs[j - 1].id;
		return a < b ? { a, b, value } : { a: b, b: a, value: 1 / value };
	});
}
