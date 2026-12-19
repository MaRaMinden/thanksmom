import { api, readJson } from '$lib/server/http';
import { RepoError } from '$lib/server/repo';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => api(event, ({ repo }) => repo.listTemplates());

/** Body: `{ name, description?, thanksmomnId }` (save as template) or `{ name, description?, payload }`. */
export const POST: RequestHandler = (event) =>
	api(event, async ({ repo }) => {
		const b = (await readJson(event)) as {
			name?: string;
			description?: string;
			thanksmomnId?: string;
			payload?: unknown;
		} | null;
		if (!b || typeof b.name !== 'string') throw new RepoError(400, 'name is required');
		const t = b.thanksmomnId
			? repo.createTemplateFromThanksmomn(b.thanksmomnId, b.name, b.description)
			: repo.createTemplate({ name: b.name, description: b.description, payload: b.payload });
		return Response.json(t, { status: 201 });
	});
