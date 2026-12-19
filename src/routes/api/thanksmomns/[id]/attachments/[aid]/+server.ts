import { api, attachmentResponse } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) =>
	api(event, ({ repo }) =>
		attachmentResponse(repo.getAttachment(event.params.id, event.params.aid))
	);

export const DELETE: RequestHandler = (event) =>
	api(event, ({ repo }) => repo.deleteAttachment(event.params.id, event.params.aid));
