import { api } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) =>
	api(event, ({ repo }) => Response.json(repo.duplicate(event.params.id), { status: 201 }));
