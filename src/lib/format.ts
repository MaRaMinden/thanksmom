import { t } from './i18n';
import type { Notice, Result } from './engine';

/** Score with one decimal. */
export const fmtScore = (v: number) => v.toFixed(1);
/** Score range "45.0–60.0". */
export const fmtRange = (lo: number, hi: number) => `${fmtScore(lo)}–${fmtScore(hi)}`;
/** Probability 0..1 as a whole percentage "99%". */
export const fmtWin = (p: number) => `${Math.round(p * 100)}%`;
/** Weight fraction 0..1 as "13.0". */
export const fmtPct = (v: number) => (v * 100).toFixed(1);
/** Plain number, at most 2 decimals, no trailing zeros. */
export const fmtNum = (v: number) => String(Math.round(v * 100) / 100);

/** Human text for an engine notice (shared by the Results tab and the report). */
export function noticeText(n: Notice, optionName: (id: string) => string): string {
	switch (n.code) {
		case 'WINNER_NOT_UNIQUE':
			return t('notice.tie', { options: n.optionIds.map(optionName).join(', ') });
		case 'AHP_INCONSISTENT':
			return t('notice.ahp', { cr: n.cr.toFixed(2) });
		case 'UNCERTAIN_RANKING':
			return t('notice.uncertain', { pct: Math.round(n.winProbability * 100) });
	}
}

/** Per-option chart rows for ranked options, best first. */
export function chartRows(
	names: Map<string, string>,
	result: Result
): { name: string; score: number; min: number; max: number; contributions: number[] }[] {
	return result.ranking.flatMap((id) => {
		const o = result.options.find((x) => x.optionId === id);
		if (!o || o.score === null) return [];
		return [
			{
				name: names.get(id) ?? '',
				score: o.score,
				min: o.scoreMin ?? o.score,
				max: o.scoreMax ?? o.score,
				contributions: o.contributions ?? []
			}
		];
	});
}
