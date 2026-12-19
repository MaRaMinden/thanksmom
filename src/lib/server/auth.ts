import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'thanksmom_session';
export const SESSION_DAYS = 30;

const sha256 = (s: string) => createHash('sha256').update(s).digest();

/** Constant-time password check on SHA-256 hashes. */
export function passwordMatches(input: string, expected: string): boolean {
	return timingSafeEqual(sha256(input), sha256(expected));
}

const sign = (password: string, expiry: string) =>
	createHmac('sha256', sha256('thanksmom-session:' + password))
		.update(expiry)
		.digest('hex');

/** Cookie value `<expiry>.<HMAC-SHA256(key, expiry)>` with key = SHA-256("thanksmom-session:" + password). */
export function makeSessionToken(password: string, now = Date.now()): string {
	const expiry = String(now + SESSION_DAYS * 86_400_000);
	return `${expiry}.${sign(password, expiry)}`;
}

export function verifySessionToken(
	password: string,
	token: string | undefined,
	now = Date.now()
): boolean {
	if (!token) return false;
	const [expiry, mac, ...rest] = token.split('.');
	if (!expiry || !mac || rest.length || !/^\d+$/.test(expiry) || Number(expiry) <= now)
		return false;
	const want = Buffer.from(sign(password, expiry));
	const got = Buffer.from(mac);
	return want.length === got.length && timingSafeEqual(want, got);
}

/** In-memory limiter: at most `max` failed attempts per `windowMs` per key. */
export class FailedLoginLimiter {
	private hits = new Map<string, number[]>();
	constructor(
		private max = 5,
		private windowMs = 60_000
	) {}
	private recent(key: string, now: number) {
		const list = (this.hits.get(key) ?? []).filter((t) => t > now - this.windowMs);
		if (list.length) this.hits.set(key, list);
		else this.hits.delete(key);
		return list;
	}
	isLimited(key: string, now = Date.now()) {
		return this.recent(key, now).length >= this.max;
	}
	recordFailure(key: string, now = Date.now()) {
		this.hits.set(key, [...this.recent(key, now), now]);
	}
	reset(key: string) {
		this.hits.delete(key);
	}
}

export const loginLimiter = new FailedLoginLimiter();
