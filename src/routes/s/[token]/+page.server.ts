import { error } from '@sveltejs/kit';
import { chartRows } from '$lib/format';
import { renderMarkdown } from '$lib/markdown';
import { getRepo } from '$lib/server/context';
import { buildReport } from '$lib/server/report';
import type { PageServerLoad } from './$types';

/** Public: no actor, no session. Only the decision the token belongs to is read. */
export const load: PageServerLoad = (event) => {
	const repo = getRepo();
	const found = repo.findByShareToken(event.params.token);
	if (!found) error(404, 'Not found');
	const { markdown, result } = buildReport(repo, found.id, found.doc, found.ratings, {
		baseUrl: event.url.origin,
		filePath: `/s/${event.params.token}/files`
	});
	const names = new Map(found.doc.options.map((o) => [o.id, o.name]));
	return {
		title: found.doc.title,
		html: renderMarkdown(markdown),
		rows: chartRows(names, result).map(({ name, score, min, max }) => ({ name, score, min, max }))
	};
};
