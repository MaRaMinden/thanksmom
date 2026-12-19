import { api } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = (event) =>
	api(event, ({ repo }) => repo.deleteTemplate(event.params.id));
