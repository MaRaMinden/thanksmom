import { AHP_VALUES, type AhpJudgment } from './schema';

/**
 * Slider position 0..8 ↔ AHP value. Left end = A 9× more important, middle = equal, right = B 9×.
 * The UI offers only Saaty's core odd values; stored 2/4/6/8 (and reciprocals) stay valid in the schema.
 */
export const AHP_SLIDER_VALUES: readonly number[] = [9, 7, 5, 3, 1, 1 / 3, 1 / 5, 1 / 7, 1 / 9];
export const AHP_STEPS = AHP_SLIDER_VALUES.length;
export const AHP_MID = 4;
/** Nearest slider position on a log scale (so 2 → 3, 4 → 5, 1/2 → 1/3 …). */
export const valueToPos = (v: number): number => {
	if (!(v > 0)) return AHP_MID;
	const lv = Math.log(v);
	let best = AHP_MID;
	for (let p = 0; p < AHP_STEPS; p++)
		if (
			Math.abs(Math.log(AHP_SLIDER_VALUES[p]) - lv) <
			Math.abs(Math.log(AHP_SLIDER_VALUES[best]) - lv)
		)
			best = p;
	return best;
};
export const posToValue = (p: number): number => AHP_SLIDER_VALUES[p];

/** Value "how much more important a is than b" for any ordered pair; null when not judged. */
export function getJudgment(js: AhpJudgment[], a: string, b: string): number | null {
	const [lo, hi, inv] = a < b ? [a, b, false] : [b, a, true];
	const j = js.find((x) => x.a === lo && x.b === hi);
	if (!j) return null;
	return inv ? 1 / j.value : j.value;
}

/** Returns a new judgments array with the pair (a over b) set to `value` (stored with a < b). */
export function setJudgment(js: AhpJudgment[], a: string, b: string, value: number): AhpJudgment[] {
	const rest = js.filter((x) => !((x.a === a && x.b === b) || (x.a === b && x.b === a)));
	const snap = (v: number) => AHP_VALUES.find((x) => Math.abs(x - v) < 1e-9) ?? v;
	return [...rest, a < b ? { a, b, value } : { a: b, b: a, value: snap(1 / value) }];
}

export function clearJudgment(js: AhpJudgment[], a: string, b: string): AhpJudgment[] {
	return js.filter((x) => !((x.a === a && x.b === b) || (x.a === b && x.b === a)));
}
