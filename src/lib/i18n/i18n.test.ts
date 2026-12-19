import { describe, expect, it } from 'vitest';
import { t } from './index';

describe('t()', () => {
	it('returns messages and interpolates params', () => {
		expect(t('app.name')).toBe('Thanksmom');
		expect(t('greeting.hello', { name: 'Ada' })).toBe('Hello, Ada');
	});
});
