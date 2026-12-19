import { api, readJson } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => api(event, ({ repo }) => repo.get(event.params.id));

export const PUT: RequestHandler = (event) =>
	api(event, async ({ repo }) => repo.put(event.params.id, await readJson(event)));

export const DELETE: RequestHandler = (event) =>
	api(event, ({ repo }) => repo.remove(event.params.id));
