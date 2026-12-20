import type { DecisionDoc } from './schema';

type Shape = Pick<DecisionDoc, 'groups' | 'criteria'>;

/** More than one group ⇒ the grouped UI and two-level weighting are in effect. */
export const isGrouped = (doc: Pick<DecisionDoc, 'groups'>) => doc.groups.length > 1;

/** Groups that hold at least one criterion (empty groups take no part in weighting). */
export const activeGroups = (doc: Shape) =>
	doc.groups.filter((g) => doc.criteria.some((c) => c.groupId === g.id));

/** Criteria of one group, in document order. */
export const criteriaOf = (doc: Shape, groupId: string) =>
	doc.criteria.filter((c) => c.groupId === groupId);

/**
 * Why pairwise mode is unavailable, or null. Every matrix needs 2–10 elements: the criteria of a
 * group (when 2+) and the groups (when there are 2+ with criteria). A single group of one
 * criterion has nothing to compare.
 */
export type AhpBlocker =
	| { kind: 'criteria'; count: number }
	| { kind: 'groups'; count: number }
	| { kind: 'inGroup'; name: string; count: number };

export function ahpBlocker(doc: Shape): AhpBlocker | null {
	const active = activeGroups(doc);
	if (active.length <= 1) {
		const n = doc.criteria.length;
		return n < 2 || n > 10 ? { kind: 'criteria', count: n } : null;
	}
	if (active.length > 10) return { kind: 'groups', count: active.length };
	for (const g of active) {
		const n = criteriaOf(doc, g.id).length;
		if (n > 10) return { kind: 'inGroup', name: g.name, count: n };
	}
	return null;
}

/** Stable-sorts criteria so that each group's criteria are contiguous, in group order. */
export function sortByGroup(doc: Shape): void {
	const rank = new Map(doc.groups.map((g, i) => [g.id, i]));
	doc.criteria = doc.criteria
		.map((c, i) => ({ c, i }))
		.sort((a, b) => (rank.get(a.c.groupId) ?? 0) - (rank.get(b.c.groupId) ?? 0) || a.i - b.i)
		.map((x) => x.c);
}

/** "Group › Criterion" when groups are in use, else just the criterion name. */
export function criterionLabel(doc: Shape, c: { name: string; groupId: string }): string {
	if (!isGrouped(doc as Pick<DecisionDoc, 'groups'>)) return c.name;
	return `${doc.groups.find((g) => g.id === c.groupId)?.name ?? ''} › ${c.name}`;
}
