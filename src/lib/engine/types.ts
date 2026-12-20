import type { AhpJudgment, Criterion, Group, Option, DecisionDoc, RatingsDoc } from '../schema';

export type RatingInput = { value: number; min: number; max: number; raterId?: string };

export type DecisionModel = {
	criteria: Criterion[];
	/** Optional: absent or empty ⇒ one group holding every criterion. */
	groups?: Group[];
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

/** One AHP matrix: the groups (`groupId` null) or the criteria of one group. */
export type AhpMatrix = { groupId: string | null; ids: string[]; info: AhpInfo };

export type WeightsResult = {
	weights: number[];
	error: 'NO_WEIGHTS' | 'AHP_RANGE' | null;
	/** Single matrix: its info. Several: worst CR, summed judgment counts. */
	ahp: AhpInfo | null;
	/** Per-matrix diagnostics (AHP mode only). */
	matrices: AhpMatrix[];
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
	ahpMatrices: AhpMatrix[];
	/** One entry per option, in option array order. */
	options: OptionResult[];
	/** Ranked option ids, best first. */
	ranking: string[];
	topOptionId: string | null;
	stability: StabilityInterval[];
	notices: Notice[];
};

export type { DecisionDoc, RatingsDoc };
