import { error } from '@sveltejs/kit';
import { getActor } from '$lib/server/actor';
import { getRepo } from '$lib/server/context';
import { RepoError } from '$lib/server/repo';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	getActor(event);
	const repo = getRepo();
	try {
		const { doc, version, shareToken } = repo.get(event.params.id);
		const ratings = repo.getRatings(event.params.id);
		const attachments = repo.listAttachments(event.params.id).map((a) => ({
			id: a.id,
			filename: a.filename,
			mime: a.mime,
			sizeBytes: a.sizeBytes
		}));
		return {
			id: event.params.id,
			decision: { doc, version },
			ratings: { doc: ratings.doc, version: ratings.version },
			attachments,
			shareToken
		};
	} catch (e) {
		if (e instanceof RepoError) error(e.status as 404, e.message);
		throw e;
	}
};
