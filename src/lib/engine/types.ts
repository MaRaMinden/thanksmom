import type { AhpJudgment, Criterion, Option, ThanksmomnDoc, RatingsDoc } from '../schema';

export type RatingInput = { value: number; min: number; max: number; raterId?: string };

export type ThanksmomnModel = {
	criteria: Criterion[];
	options: Option[];
	weightingMode: 'direct' | 'ahp';
	ahpJudgments: AhpJudgment[];
	/** Key `${optionId}:${criterionId}` → ratings of that cell (v1: at most one). */
	ratings: Record<string, RatingInput[]>;
	seed: number;
	/** What-if: raw weights per criterion (array order). Normalised; replaces stored weights. */
	weightOverride?: number[];
	/** Monte Carlo iterations (default 10 000). */
	iterations?: number;
};

export type AhpInfo = {
	judgmentsMade: number;
	judgmentsTotal: number;
	lambdaMax: number;
	ci: number;
	cr: number;
	warning: boolean;
	mostInconsistent: { aId: string; bId: string; deviation: number } | null;
};

export type WeightsResult = {
	weights: number[];
	error: 'NO_WEIGHTS' | 'AHP_RANGE' | null;
	ahp: AhpInfo | null;
};

export type MustHaveFailure = {
	criterionId: string;
	criterionName: string;
	value: number;
	threshold: number;
};

export type OptionStatus = 'ranked' | 'excluded' | 'incomplete';

export type OptionResult = {
	optionId: string;
	status: OptionStatus;
	/** Only for ranked options. */
	score: number | null;
	scoreMin: number | null;
	scoreMax: number | null;
	rank: number | null;
	winProbability: number | null;
	/** Per-criterion score contribution (100·w·norm), ranked options only. */
	contributions: number[] | null;
	/** Score over the rated criteria only; incomplete options only. */
	partialScore: number | null;
	excludedReasons: MustHaveFailure[];
	atRisk: { criterionId: string; criterionName: string }[];
	missing: { criterionId: string; criterionName: string }[];
};

export type StabilityInterval = {
	criterionId: string;
	current: number;
	lo: number;
	hi: number;
	sensitive: boolean;
};

export type Notice =
	| { code: 'WINNER_NOT_UNIQUE'; optionIds: string[] }
	| { code: 'AHP_INCONSISTENT'; cr: number }
	| { code: 'UNCERTAIN_RANKING'; winProbability: number };

export type Result = {
	error: WeightsResult['error'];
	weights: number[];
	ahp: AhpInfo | null;
	/** One entry per option, in option array order. */
	options: OptionResult[];
	/** Ranked option ids, best first. */
	ranking: string[];
	topOptionId: string | null;
	stability: StabilityInterval[];
	notices: Notice[];
};

export type { ThanksmomnDoc, RatingsDoc };
