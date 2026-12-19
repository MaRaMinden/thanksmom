import { error } from '@sveltejs/kit';
import { getActor } from '$lib/server/actor';
import { getRepo } from '$lib/server/context';
import { buildReport } from '$lib/server/report';
import { RepoError } from '$lib/server/repo';
import { reportFilename } from '$lib/report';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => {
	getActor(event);
	const repo = getRepo();
	try {
		const id = event.params.id;
		const { doc } = repo.get(id);
		const { doc: ratings } = repo.getRatings(id);
		const { markdown } = buildReport(repo, id, doc, ratings, {
			baseUrl: event.url.origin,
			filePath: `/api/decisions/${id}/attachments`
		});
		const name = reportFilename(doc.title, new Date().toISOString().slice(0, 10));
		return new Response(markdown, {
			headers: {
				'Content-Type': 'text/markdown; charset=utf-8',
				'Content-Disposition': `attachment; filename="${name}"`,
				'X-Content-Type-Options': 'nosniff',
				'Cache-Control': 'private, no-store'
			}
		});
	} catch (e) {
		if (e instanceof RepoError) error(e.status as 404, e.message);
		throw e;
	}
};
