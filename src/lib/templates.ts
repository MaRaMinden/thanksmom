import {
	AHP_VALUES,
	type AhpJudgment,
	type Criterion,
	type TemplatePayload,
	type ThanksmomnDoc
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
	mustHaveThreshold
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
	mustHaveThreshold
});

const builtin = (id: string, name: string, description: string, criteria: C[]): Template => ({
	id,
	name,
	description,
	builtin: true,
	payload: { weightingMode: 'direct', criteria, ahpJudgments: [] }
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

const snapValue = (v: number) => AHP_VALUES.find((x) => Math.abs(x - v) < 1e-9) ?? v;

/** Builds a fresh draft document (new ids) from a template payload. */
export function instantiateTemplate(payload: TemplatePayload, title: string): ThanksmomnDoc {
	const criteria: Criterion[] = payload.criteria.map((c) => ({ ...c, id: crypto.randomUUID() }));
	const ahpJudgments: AhpJudgment[] = [];
	for (const j of payload.ahpJudgments) {
		const a = criteria[j.aIndex]?.id;
		const b = criteria[j.bIndex]?.id;
		if (!a || !b || a === b) continue;
		ahpJudgments.push(
			a < b ? { a, b, value: j.value } : { a: b, b: a, value: snapValue(1 / j.value) }
		);
	}
	return {
		schemaVersion: 1,
		title,
		description: '',
		status: 'draft',
		weightingMode: payload.weightingMode,
		mcSeed: 42,
		chosenOptionId: null,
		thanksmomnNote: '',
		decidedAt: null,
		criteria,
		options: [],
		ahpJudgments
	};
}

/** "Save as template": criteria + weights + AHP judgments, no options or ratings. */
export function templateFromDoc(doc: ThanksmomnDoc): TemplatePayload {
	const index = new Map(doc.criteria.map((c, i) => [c.id, i]));
	return {
		weightingMode: doc.weightingMode,
		criteria: doc.criteria.map(({ id: _id, ...rest }) => rest),
		ahpJudgments: doc.ahpJudgments.flatMap((j) => {
			const aIndex = index.get(j.a);
			const bIndex = index.get(j.b);
			return aIndex === undefined || bIndex === undefined
				? []
				: [{ aIndex, bIndex, value: j.value }];
		})
	};
}
