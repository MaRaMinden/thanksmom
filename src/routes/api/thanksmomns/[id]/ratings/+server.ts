import { api, readJson } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) =>
	api(event, ({ repo }) => repo.getRatings(event.params.id));

export const PUT: RequestHandler = (event) =>
	api(event, async ({ repo }) => repo.putRatings(event.params.id, await readJson(event)));
