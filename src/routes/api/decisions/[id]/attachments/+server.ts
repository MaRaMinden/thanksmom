import { config } from '$lib/server/config';
import { api } from '$lib/server/http';
import { RepoError } from '$lib/server/repo';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) =>
	api(event, ({ repo }) => repo.listAttachments(event.params.id));

export const POST: RequestHandler = (event) =>
	api(event, async ({ repo }) => {
		const declared = Number(event.request.headers.get('content-length'));
		// Reject obviously oversized bodies before buffering them (1 MB slack for multipart framing).
		if (declared > config.maxUploadBytes + 1024 * 1024) throw new RepoError(413, 'File too large');
		const form = await event.request.formData().catch(() => null);
		const file = form?.get('file');
		if (!(file instanceof File)) throw new RepoError(400, 'Expected a "file" field');
		const meta = repo.addAttachment(event.params.id, {
			filename: file.name,
			mime: file.type,
			bytes: new Uint8Array(await file.arrayBuffer())
		});
		return Response.json(meta, { status: 201 });
	});
