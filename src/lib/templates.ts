import {
	AHP_VALUES,
	type AhpJudgment,
	type Criterion,
	type Group,
	type TemplatePayload,
	type DecisionDoc
} from './schema';

export interface Template {
	id: string;
	name: string;
	description: string;
	payload: TemplatePayload;
	builtin: boolean;
}

type C = TemplatePayload['criteria'][number];

const scale = (name: string, directWeight: number, mustHaveThreshold: number | null = null): C => ({
	name,
	description: '',
	kind: 'scale',
	unit: null,
	worst: 1,
	best: 5,
	step: 1,
	directWeight,
	mustHaveThreshold,
	groupIndex: 0
});

const raw = (
	name: string,
	unit: string,
	worst: number,
	best: number,
	directWeight: number,
	mustHaveThreshold: number | null = null
): C => ({
	name,
	description: '',
	kind: 'raw',
	unit,
	worst,
	best,
	step: null,
	directWeight,
	mustHaveThreshold,
	groupIndex: 0
});

const builtin = (id: string, name: string, description: string, criteria: C[]): Template => ({
	id,
	name,
	description,
	builtin: true,
	payload: { weightingMode: 'direct', groups: [], criteria, ahpJudgments: [], groupJudgments: [] }
});

/** SPEC §7 built-in templates. Not database rows. */
export const BUILTIN_TEMPLATES: readonly Template[] = [
	builtin('builtin-software-tool', 'Choose a software tool', 'Compare software products.', [
		raw('Cost per month', '€', 200, 0, 60),
		scale('Fit for requirements', 90),
		scale('Ease of use', 60),
		scale('Integration with existing tools', 50),
		scale('Vendor reliability', 40),
		scale('Data privacy / GDPR', 70, 3)
	]),
	builtin('builtin-job-offer', 'Choose a job offer', 'Compare job offers.', [
		raw('Salary', '€/year', 40000, 90000, 70),
		raw('Commute', 'minutes', 90, 0, 40),
		scale('Learning opportunities', 60),
		scale('Team & culture', 70),
		scale('Job security', 40),
		scale('Flexibility / remote', 50)
	]),
	builtin('builtin-apartment', 'Choose an apartment', 'Compare apartments to rent.', [
		raw('Rent', '€/month', 1500, 500, 80, 1200),
		raw('Size', 'm²', 30, 90, 50),
		scale('Location', 70),
		scale('Condition', 40),
		raw('Commute', 'minutes', 60, 0, 50)
	])
];

/** Name of the group given to documents and templates that predate groups. */
const DEFAULT_GROUP_NAME = 'General';

const snapValue = (v: number) => AHP_VALUES.find((x) => Math.abs(x - v) < 1e-9) ?? v;

/** Builds a fresh draft document (new ids) from a template payload. */
export function instantiateTemplate(payload: TemplatePayload, title: string): DecisionDoc {
	const groups: Group[] = payload.groups.map((g) => ({ ...g, id: crypto.randomUUID() }));
	// Payloads without groups (saved before groups existed) get one default group.
	if (groups.length === 0)
		groups.push({
			id: crypto.randomUUID(),
			name: DEFAULT_GROUP_NAME,
			description: '',
			directWeight: 50
		});
	const criteria: Criterion[] = payload.criteria.map(({ groupIndex, ...c }) => ({
		...c,
		groupId: (groups[groupIndex] ?? groups[0]).id,
		id: crypto.randomUUID()
	}));
	const ahpJudgments: AhpJudgment[] = [];
	const add = (a: string | undefined, b: string | undefined, value: number) => {
		if (!a || !b || a === b) return;
		ahpJudgments.push(a < b ? { a, b, value } : { a: b, b: a, value: snapValue(1 / value) });
	};
	for (const j of payload.ahpJudgments) {
		const ca = criteria[j.aIndex];
		const cb = criteria[j.bIndex];
		if (ca && cb && ca.groupId === cb.groupId) add(ca.id, cb.id, j.value);
	}
	for (const j of payload.groupJudgments) add(groups[j.aIndex]?.id, groups[j.bIndex]?.id, j.value);
	return {
		schemaVersion: 2,
		title,
		description: '',
		status: 'draft',
		weightingMode: payload.weightingMode,
		mcSeed: 42,
		chosenOptionId: null,
		decisionNote: '',
		decidedAt: null,
		groups,
		criteria,
		options: [],
		ahpJudgments
	};
}

/** "Save as template": groups + criteria + weights + AHP judgments, no options or ratings. */
export function templateFromDoc(doc: DecisionDoc): TemplatePayload {
	const cIndex = new Map(doc.criteria.map((c, i) => [c.id, i]));
	const gIndex = new Map(doc.groups.map((g, i) => [g.id, i]));
	const pick = (js: AhpJudgment[], index: Map<string, number>) =>
		js.flatMap((j) => {
			const aIndex = index.get(j.a);
			const bIndex = index.get(j.b);
			return aIndex === undefined || bIndex === undefined
				? []
				: [{ aIndex, bIndex, value: j.value }];
		});
	return {
		weightingMode: doc.weightingMode,
		groups: doc.groups.map(({ id: _id, ...rest }) => rest),
		criteria: doc.criteria.map(({ id: _id, groupId, ...rest }) => ({
			...rest,
			groupIndex: gIndex.get(groupId) ?? 0
		})),
		ahpJudgments: pick(doc.ahpJudgments, cIndex),
		groupJudgments: pick(doc.ahpJudgments, gIndex)
	};
}
