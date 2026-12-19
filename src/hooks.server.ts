import { building } from '$app/env';
import { error, redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { getActor } from '$lib/server/actor';
import { config } from '$lib/server/config';
import { getRepo } from '$lib/server/context';

export const init: ServerInit = () => {
	if (building) return;
	if (config.production && !config.adminPassword)
		throw new Error('ADMIN_PASSWORD must be set when NODE_ENV=production');
	getRepo(); // opens the DB, runs migrations and the attachment sweep at startup
};

const isPublic = (path: string) =>
	path === '/login' || path === '/logout' || path === '/s' || path.startsWith('/s/');

export const handle: Handle = async ({ event, resolve }) => {
	if (!isPublic(event.url.pathname)) {
		try {
			event.locals.actor = getActor(event);
		} catch {
			const page = event.request.method === 'GET' && !event.url.pathname.startsWith('/api/');
			if (page) redirect(303, '/login');
			error(401, 'Unauthorized');
		}
	}
	return resolve(event);
};
