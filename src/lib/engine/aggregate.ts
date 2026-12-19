import type { RatingInput } from './types';

export class NotImplemented extends Error {
	constructor(message = 'Aggregating several raters is not implemented in v1') {
		super(message);
		this.name = 'NotImplemented';
	}
}

/** The single place where several raters' ratings of one cell are combined (§6.8). */
export function aggregateCell(
	ratings: RatingInput[]
): { value: number; min: number; max: number } | null {
	if (ratings.length === 0) return null;
	if (ratings.length > 1) throw new NotImplemented();
	const { value, min, max } = ratings[0];
	return { value, min, max };
}
