import { describe, expect, it } from 'vitest';
import { FailedLoginLimiter, makeSessionToken, passwordMatches, verifySessionToken } from '../auth';

describe('session token', () => {
	it('verifies, expires, and is bound to the password', () => {
		const now = 1_000_000;
		const tok = makeSessionToken('pw', now);
		expect(verifySessionToken('pw', tok, now + 1000)).toBe(true);
		expect(verifySessionToken('other', tok, now + 1000)).toBe(false);
		expect(verifySessionToken('pw', tok, now + 31 * 86_400_000)).toBe(false);
		expect(verifySessionToken('pw', undefined, now)).toBe(false);
		expect(verifySessionToken('pw', 'garbage', now)).toBe(false);
		const [exp, mac] = tok.split('.');
		expect(verifySessionToken('pw', `${Number(exp) + 1}.${mac}`, now)).toBe(false);
	});
	it('compares passwords', () => {
		expect(passwordMatches('a', 'a')).toBe(true);
		expect(passwordMatches('a', 'b')).toBe(false);
	});
});

describe('FailedLoginLimiter', () => {
	it('limits to 5 failures per minute per key', () => {
		const l = new FailedLoginLimiter();
		for (let i = 0; i < 5; i++) {
			expect(l.isLimited('ip', 1000 + i)).toBe(false);
			l.recordFailure('ip', 1000 + i);
		}
		expect(l.isLimited('ip', 2000)).toBe(true);
		expect(l.isLimited('other', 2000)).toBe(false);
		expect(l.isLimited('ip', 1000 + 60_001 + 4)).toBe(false);
	});
});
