import { AHP_VALUES, type AhpJudgment } from './schema';

/** Slider position 0..16 ↔ AHP value. Left end = A 9× more important, middle = equal, right = B 9×. */
export const AHP_STEPS = AHP_VALUES.length;
export const AHP_MID = 8;
export const valueToPos = (v: number): number => {
	const i = AHP_VALUES.findIndex((x) => Math.abs(x - v) < 1e-9);
	return i < 0 ? AHP_MID : AHP_STEPS - 1 - i;
};
export const posToValue = (p: number): number => AHP_VALUES[AHP_STEPS - 1 - p];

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
