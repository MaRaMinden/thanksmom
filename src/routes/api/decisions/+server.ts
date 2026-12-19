import { api, readJson } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => api(event, ({ repo }) => repo.list());

export const POST: RequestHandler = (event) =>
	api(event, async ({ actor, repo }) => {
		const body = (await readJson(event)) as { title?: string; templateId?: string } | null;
		return Response.json(
			repo.create(actor.id, { title: body?.title, templateId: body?.templateId }),
			{ status: 201 }
		);
	});
