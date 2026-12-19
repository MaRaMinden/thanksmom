import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { f1Doc, makeEnv, type TestEnv } from './helpers';

let env: TestEnv;
vi.mock('../context', () => ({ getRepo: () => env.repo }));

beforeEach(() => (env = makeEnv()));
afterEach(() => env.cleanup());

function seed(title: string) {
	const { id, version } = env.repo.create('owner', { title });
	env.repo.put(id, { version, doc: f1Doc({ title }) });
	return id;
}
const upload = (id: string, text: string) =>
	env.repo.addAttachment(id, {
		filename: 'a.pdf',
		mime: 'application/pdf',
		bytes: new TextEncoder().encode(text)
	});

// The route handlers are called directly with the minimal event shape they use.
const pageEvent = (token: string) =>
	({ params: { token }, url: new URL('http://localhost/s/' + token) }) as never;
const fileEvent = (token: string, attachmentId: string) =>
	({ params: { token, attachmentId } }) as never;

async function status(fn: () => unknown): Promise<number> {
	try {
		const out = await fn();
		return out instanceof Response ? out.status : 200;
	} catch (e) {
		const s = (e as { status?: number }).status;
		if (typeof s === 'number') return s;
		throw e;
	}
}

describe('share routes', () => {
	it('create → /s/token 200 with the report → revoke → 404', async () => {
		const { load } = await import('../../../routes/s/[token]/+page.server');
		const id = seed('Shared one');
		const token = env.repo.createShare(id);

		expect(await status(() => load(pageEvent(token)))).toBe(200);
		const data = (await load(pageEvent(token))) as { title: string; html: string };
		expect(data.title).toBe('Shared one');
		expect(data.html).toContain('<h1>Shared one</h1>');
		expect(data.html).toContain('Draft');

		env.repo.revokeShare(id);
		expect(await status(() => load(pageEvent(token)))).toBe(404);
		expect(await status(() => load(pageEvent('nope')))).toBe(404);
	});

	it('serves an attachment of that decision only; another decision’s attachment is 404', async () => {
		const { GET } = await import('../../../routes/s/[token]/files/[attachmentId]/+server');
		const one = seed('One');
		const two = seed('Two');
		const mine = upload(one, 'mine');
		const foreign = upload(two, 'foreign');
		const token = env.repo.createShare(one);

		const ok = (await GET(fileEvent(token, mine.id))) as Response;
		expect(ok.status).toBe(200);
		expect(await ok.text()).toBe('mine');
		expect(ok.headers.get('content-disposition')).toContain('attachment');
		expect(await status(() => GET(fileEvent(token, foreign.id)))).toBe(404);
		expect(await status(() => GET(fileEvent(token, 'missing')))).toBe(404);

		env.repo.revokeShare(one);
		expect(await status(() => GET(fileEvent(token, mine.id)))).toBe(404);
	});
});
