import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compute, toModel } from '../engine';
import { G1, A, B, C, F1_RATINGS, P, Q, S, uid } from '../engine/__tests__/fixtures';
import { renderMarkdown } from '../markdown';
import { renderReport, reportFilename, slugify, type ReportModel } from '../report';
import { ratingKey, type DecisionDoc, type RatingsDoc } from '../schema';

const doc: DecisionDoc = {
	schemaVersion: 2,
	title: 'F1',
	description: '',
	status: 'draft',
	weightingMode: 'direct',
	mcSeed: 42,
	chosenOptionId: null,
	decisionNote: '',
	decidedAt: null,
	groups: [G1],
	criteria: [P, Q, S],
	options: [A, B, C],
	ahpJudgments: []
};

function ratingsDoc(): RatingsDoc {
	const byName = (list: { id: string; name: string }[], n: string) =>
		list.find((x) => x.name === n)!;
	const out: RatingsDoc = { schemaVersion: 1, ratings: {} };
	for (const [k, [value, min, max]] of Object.entries(F1_RATINGS) as [string, number[]][]) {
		const [o, c] = k.split(':');
		out.ratings[ratingKey(byName(doc.options, o).id, byName(doc.criteria, c).id)] = {
			value,
			min: min ?? value,
			max: max ?? value,
			confidence: null,
			justification: '',
			links: [],
			attachmentIds: []
		};
	}
	return out;
}

const ATT = uid(900);
function f1Model(): ReportModel {
	const ratings = ratingsDoc();
	// Evidence on A × Quality, so the snapshot covers justification, links and files.
	ratings.ratings[ratingKey(A.id, Q.id)] = {
		...ratings.ratings[ratingKey(A.id, Q.id)],
		confidence: 'high',
		justification: 'Great **docs** and support. Pipes | in text are fine.',
		links: [{ url: 'https://example.com/review', title: 'Review' }],
		attachmentIds: [ATT]
	};
	return { doc, ratings, attachments: [{ id: ATT, filename: 'evidence.pdf' }] };
}

const opts = {
	baseUrl: 'https://thanksmom.example',
	includeFiles: true,
	filePath: '/s/TOKEN/files',
	generatedOn: '2026-12-19'
};

describe('renderReport', () => {
	it('F1 matches the committed snapshot', () => {
		const model = f1Model();
		const md = renderReport(model, compute(toModel(model.doc, model.ratings)), opts);
		const file = join(__dirname, '__snapshots__', 'report-f1.md');
		if (!existsSync(file) && process.env.UPDATE_SNAPSHOTS) {
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, md);
		}
		expect(md).toBe(readFileSync(file, 'utf8'));
	});

	it('is deterministic and contains the ranking row', () => {
		const model = f1Model();
		const result = compute(toModel(model.doc, model.ratings));
		const md = renderReport(model, result, opts);
		expect(renderReport(model, result, opts)).toBe(md);
		expect(md).toContain('| 1 | B | 61.0 |');
	});

	it('grouped documents add a group column, group weights and per-matrix CRs', () => {
		const model = f1Model();
		const g2 = { id: uid(902), name: 'Extras', description: '', directWeight: 50 };
		const grouped: DecisionDoc = {
			...model.doc,
			weightingMode: 'ahp',
			groups: [...model.doc.groups, g2],
			criteria: model.doc.criteria.map((c) => (c.id === S.id ? { ...c, groupId: g2.id } : c)),
			ahpJudgments: [
				{ a: P.id, b: Q.id, value: 3 },
				{ a: g2.id, b: model.doc.groups[0].id, value: 3 }
			]
		};
		const md = renderReport(
			{ ...model, doc: grouped },
			compute(toModel(grouped, model.ratings)),
			opts
		);
		expect(md).toContain('| Criterion | Group | Type |');
		expect(md).toContain('### Group weights');
		expect(md).toContain('- Extras: 75.0 %');
		expect(md).toContain('Pairwise comparison between groups, CR = 0.00');
		expect(md).toContain('Pairwise comparison within General, CR = 0.00');
	});

	it('decided status line, note and top-ranked difference', () => {
		const model = f1Model();
		model.doc = {
			...doc,
			status: 'decided',
			chosenOptionId: A.id,
			decisionNote: 'Cheaper to start.',
			decidedAt: '2026-12-19T10:00:00.000Z'
		};
		const md = renderReport(model, compute(toModel(model.doc, model.ratings)), opts);
		expect(md).toContain('Decided on 2026-12-19: **A**');
		expect(md).toContain('differs from the top-ranked option, B');
		expect(md).toContain('## Decision note\n\nCheaper to start.');
	});

	it('without includeFiles attachments are plain names, not links', () => {
		const model = f1Model();
		const md = renderReport(model, compute(toModel(model.doc, model.ratings)), {
			...opts,
			includeFiles: false
		});
		expect(md).toContain('- evidence.pdf');
		expect(md).not.toContain('/files/');
	});

	it('renders safely through renderMarkdown', () => {
		const model = f1Model();
		model.doc = { ...doc, title: '<script>alert(1)</script>' };
		const html = renderMarkdown(
			renderReport(model, compute(toModel(model.doc, model.ratings)), opts)
		);
		expect(html).not.toContain('<script');
		expect(html).toContain('<table>');
	});
});

describe('file names', () => {
	it('slugifies titles', () => {
		expect(slugify('Choose a Café — 2026!')).toBe('choose-a-cafe-2026');
		expect(slugify('***')).toBe('decision');
		expect(reportFilename('My Decision', '2026-12-19')).toBe('my-decision-2026-12-19.md');
	});
});
