import { fail, redirect } from '@sveltejs/kit';
import { t } from '$lib/i18n';
import {
	SESSION_COOKIE,
	SESSION_DAYS,
	loginLimiter,
	makeSessionToken,
	passwordMatches,
	verifySessionToken
} from '$lib/server/auth';
import { config } from '$lib/server/config';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ cookies }) => {
	const pw = config.adminPassword;
	if (!pw || verifySessionToken(pw, cookies.get(SESSION_COOKIE))) redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		const pw = config.adminPassword;
		if (!pw) redirect(303, '/');
		const ip = getClientAddress();
		if (loginLimiter.isLimited(ip)) return fail(429, { error: t('login.tooMany') });
		const given = String((await request.formData()).get('password') ?? '');
		if (!passwordMatches(given, pw)) {
			loginLimiter.recordFailure(ip);
			return fail(401, { error: t('login.wrong') });
		}
		loginLimiter.reset(ip);
		cookies.set(SESSION_COOKIE, makeSessionToken(pw), {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: config.production,
			maxAge: SESSION_DAYS * 86_400
		});
		redirect(303, '/');
	}
};
