import { aggregateCell } from './aggregate';
import { mulberry32, triangularInv } from './prng';
import { stabilityIntervals } from './sensitivity';
import type {
	MustHaveFailure,
	Notice,
	OptionResult,
	Result,
	DecisionModel,
	RatingInput,
	DecisionDoc,
	RatingsDoc
} from './types';
import { directWeights, groupedWeights, norm } from './weights';

export const MC_ITERATIONS = 10_000;

/** Build an engine model from the persisted documents (v1: one rater). */
export function toModel(
	doc: DecisionDoc,
	ratings: RatingsDoc,
	extra: Pick<DecisionModel, 'weightOverride' | 'iterations'> = {}
): DecisionModel {
	const cells: Record<string, RatingInput[]> = {};
	for (const [k, r] of Object.entries(ratings.ratings))
		cells[k] = [{ value: r.value, min: r.min, max: r.max }];
	return {
		criteria: doc.criteria,
		groups: doc.groups,
		options: doc.options,
		weightingMode: doc.weightingMode,
		ahpJudgments: doc.ahpJudgments,
		ratings: cells,
		seed: doc.mcSeed,
		...extra
	};
}

type Cell = { value: number; min: number; max: number };

export function compute(model: DecisionModel): Result {
	const { criteria, options } = model;
	const empty: Result = {
		error: null,
		weights: criteria.map(() => 0),
		ahp: null,
		ahpMatrices: [],
		options: [],
		ranking: [],
		topOptionId: null,
		stability: [],
		notices: []
	};
	if (criteria.length === 0 || options.length === 0) {
		return {
			...empty,
			options: options.map((o) => blankOption(o.id, 'incomplete'))
		};
	}

	const stored = (mode: 'direct' | 'ahp') =>
		groupedWeights(criteria, model.groups, model.ahpJudgments, mode);
	const wr = model.weightOverride
		? directWeights(criteria, model.weightOverride)
		: stored(model.weightingMode);
	// In what-if mode the AHP diagnostics are still shown for the stored judgments.
	const diag = wr.matrices.length > 0 || model.weightingMode !== 'ahp' ? wr : stored('ahp');
	const ahp = wr.ahp ?? (model.weightingMode === 'ahp' ? diag.ahp : null);
	const ahpMatrices = model.weightingMode === 'ahp' ? diag.matrices : [];
	if (wr.error) {
		return {
			...empty,
			error: wr.error,
			weights: wr.weights,
			ahp,
			ahpMatrices,
			options: options.map((o) => blankOption(o.id, 'incomplete'))
		};
	}
	const w = wr.weights;

	const cellOf = (oi: number, ci: number): Cell | null =>
		aggregateCell(model.ratings[`${options[oi].id}:${criteria[ci].id}`] ?? []);

	const results: OptionResult[] = [];
	const cells: (Cell | null)[][] = [];
	options.forEach((o, oi) => {
		const row = criteria.map((_, ci) => cellOf(oi, ci));
		cells.push(row);
		const r = blankOption(o.id, 'ranked');
		criteria.forEach((c, ci) => {
			const cell = row[ci];
			if (c.mustHaveThreshold !== null && cell) {
				const tn = norm(c.mustHaveThreshold, c);
				if (norm(cell.value, c) < tn) {
					r.excludedReasons.push({
						criterionId: c.id,
						criterionName: c.name,
						value: cell.value,
						threshold: c.mustHaveThreshold
					} satisfies MustHaveFailure);
				} else if (Math.min(norm(cell.min, c), norm(cell.max, c)) < tn) {
					r.atRisk.push({ criterionId: c.id, criterionName: c.name });
				}
			}
			if (!cell && (w[ci] > 0 || c.mustHaveThreshold !== null))
				r.missing.push({ criterionId: c.id, criterionName: c.name });
		});
		if (r.excludedReasons.length > 0) {
			r.status = 'excluded';
			r.atRisk = [];
		} else if (r.missing.length > 0) {
			r.status = 'incomplete';
			r.partialScore =
				100 * sum(criteria.map((c, ci) => (row[ci] ? w[ci] * norm(row[ci].value, c) : 0)));
		} else {
			const nv = criteria.map((c, ci) => norm(row[ci]?.value ?? 0, c));
			const nlo = criteria.map((c, ci) =>
				row[ci] ? Math.min(norm(row[ci].min, c), norm(row[ci].max, c)) : 0
			);
			const nhi = criteria.map((c, ci) =>
				row[ci] ? Math.max(norm(row[ci].min, c), norm(row[ci].max, c)) : 0
			);
			r.contributions = nv.map((x, ci) => 100 * w[ci] * x);
			r.score = sum(r.contributions);
			r.scoreMin = 100 * sum(nlo.map((x, ci) => w[ci] * x));
			r.scoreMax = 100 * sum(nhi.map((x, ci) => w[ci] * x));
		}
		results.push(r);
	});

	// Ranking (ties share a rank, ordered by option index).
	const eligible = results
		.map((r, i) => ({ r, i }))
		.filter((x) => x.r.status === 'ranked')
		.sort((a, b) => b.r.score! - a.r.score! || a.i - b.i);
	let rank = 0;
	eligible.forEach((x, pos) => {
		if (pos === 0 || Math.abs(x.r.score! - eligible[pos - 1].r.score!) > 1e-9) rank = pos + 1;
		x.r.rank = rank;
	});

	// Monte Carlo
	if (eligible.length === 1) eligible[0].r.winProbability = 1;
	else if (eligible.length > 1) {
		const N = model.iterations ?? MC_ITERATIONS;
		const rand = mulberry32(model.seed);
		const idxs = eligible.map((x) => x.i).sort((a, b) => a - b); // option array order
		const wins = new Map<number, number>(idxs.map((i) => [i, 0]));
		for (let it = 0; it < N; it++) {
			let best = -Infinity;
			let winners: number[] = [];
			for (const oi of idxs) {
				let s = 0;
				for (let ci = 0; ci < criteria.length; ci++) {
					const cell = cells[oi][ci]!;
					let v = cell.value;
					if (cell.min !== cell.max) v = triangularInv(rand(), cell.min, cell.value, cell.max);
					s += w[ci] * norm(v, criteria[ci]);
				}
				if (s > best + 1e-12) {
					best = s;
					winners = [oi];
				} else if (Math.abs(s - best) <= 1e-12) winners.push(oi);
			}
			for (const oi of winners) wins.set(oi, wins.get(oi)! + 1 / winners.length);
		}
		for (const oi of idxs) results[oi].winProbability = wins.get(oi)! / N;
	}

	// Sensitivity
	let stability: Result['stability'] = [];
	if (eligible.length > 0) {
		const norms = eligible.map((x) => criteria.map((c, ci) => norm(cells[x.i][ci]!.value, c)));
		stability = stabilityIntervals(
			criteria.map((c) => c.id),
			w,
			norms,
			0
		);
	}

	const ranking = eligible.map((x) => options[x.i].id);
	const notices: Notice[] = [];
	const tops = eligible.filter((x) => x.r.rank === 1);
	if (tops.length > 1)
		notices.push({ code: 'WINNER_NOT_UNIQUE', optionIds: tops.map((x) => options[x.i].id) });
	if (ahp?.warning && model.weightingMode === 'ahp')
		notices.push({ code: 'AHP_INCONSISTENT', cr: ahp.cr });
	if (eligible.length > 1 && eligible[0].r.winProbability! < 0.6)
		notices.push({ code: 'UNCERTAIN_RANKING', winProbability: eligible[0].r.winProbability! });

	return {
		error: null,
		weights: w,
		ahp,
		ahpMatrices,
		options: results,
		ranking,
		topOptionId: ranking[0] ?? null,
		stability,
		notices
	};
}

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

function blankOption(optionId: string, status: OptionResult['status']): OptionResult {
	return {
		optionId,
		status,
		score: null,
		scoreMin: null,
		scoreMax: null,
		rank: null,
		winProbability: null,
		contributions: null,
		partialScore: null,
		excludedReasons: [],
		atRisk: [],
		missing: []
	};
}
