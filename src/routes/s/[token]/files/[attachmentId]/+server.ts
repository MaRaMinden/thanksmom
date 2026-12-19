import { error } from '@sveltejs/kit';
import { getRepo } from '$lib/server/context';
import { attachmentResponse } from '$lib/server/http';
import type { RequestHandler } from './$types';

/** Public download, scoped to the decision the token belongs to; anything else is 404. */
export const GET: RequestHandler = async (event) => {
	const file = getRepo().findSharedAttachment(event.params.token, event.params.attachmentId);
	if (!file) error(404, 'Not found');
	return attachmentResponse(file);
};
