import { json, type RequestEvent } from '@sveltejs/kit';
import { getActor, type Actor } from './actor';
import { getRepo } from './context';
import { RepoError, type Repo } from './repo';

/** Runs an endpoint body with the actor and repo; maps RepoError to a JSON error response. */
export async function api(
	event: RequestEvent,
	fn: (ctx: { actor: Actor; repo: Repo }) => unknown | Promise<unknown>
): Promise<Response> {
	const actor = getActor(event);
	try {
		const out = await fn({ actor, repo: getRepo() });
		return out instanceof Response ? out : json(out ?? { ok: true });
	} catch (e) {
		if (e instanceof RepoError) return json(e.toJSON(), { status: e.status });
		throw e;
	}
}

export async function readJson(event: RequestEvent): Promise<unknown> {
	try {
		return await event.request.json();
	} catch {
		throw new RepoError(400, 'Invalid JSON');
	}
}

/** Streams an attachment with download-only, no-sniff headers (SPEC §9). */
export async function attachmentResponse(file: {
	meta: { filename: string; mime: string; sizeBytes: number };
	path: string;
}): Promise<Response> {
	const { readFile } = await import('node:fs/promises');
	const bytes = await readFile(file.path);
	const ascii = file.meta.filename.replace(/[^\x20-\x7e]|["\\%]/g, '_');
	return new Response(new Uint8Array(bytes), {
		headers: {
			'Content-Type': file.meta.mime,
			'Content-Length': String(bytes.length),
			'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.meta.filename)}`,
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'; sandbox",
			'Cache-Control': 'private, no-store'
		}
	});
}
