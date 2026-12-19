import { error, type RequestEvent } from '@sveltejs/kit';
import { SESSION_COOKIE, verifySessionToken } from './auth';
import { config } from './config';

export interface Actor {
	id: string;
	role: 'admin';
}

/** The only place that reads the session. v1: a single admin, 'owner'. Throws 401 if unauthenticated. */
export function getActor(event: Pick<RequestEvent, 'cookies'>): Actor {
	const password = config.adminPassword;
	if (password && !verifySessionToken(password, event.cookies.get(SESSION_COOKIE)))
		error(401, 'Unauthorized');
	return { id: 'owner', role: 'admin' };
}
