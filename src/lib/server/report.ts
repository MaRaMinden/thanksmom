import { compute, toModel } from '$lib/engine';
import { renderReport } from '$lib/report';
import type { Repo } from './repo';
import type { DecisionDoc, RatingsDoc } from '$lib/schema';

/** Markdown report for one loaded decision (shared by the download and the share page). */
export function buildReport(
	repo: Repo,
	id: string,
	doc: DecisionDoc,
	ratings: RatingsDoc,
	opts: { baseUrl: string; filePath: string }
) {
	const result = compute(toModel(doc, ratings));
	const attachments = repo.listAttachments(id).map((a) => ({ id: a.id, filename: a.filename }));
	const markdown = renderReport({ doc, ratings, attachments }, result, {
		...opts,
		includeFiles: true,
		generatedOn: new Date().toISOString().slice(0, 10)
	});
	return { markdown, result };
}
