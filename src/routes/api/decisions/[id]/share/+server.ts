import { api } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) =>
	api(event, ({ repo }) => ({ token: repo.createShare(event.params.id) }));

export const DELETE: RequestHandler = (event) =>
	api(event, ({ repo }) => repo.revokeShare(event.params.id));
