import { expect, test } from '@playwright/test';

test('auth: redirect to login, wrong password errors, right password shows the list', async ({
	page
}) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/login$/);

	await page.getByLabel('Password').fill('wrong');
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page.getByRole('alert')).toHaveText('Wrong password');
	await expect(page).toHaveURL(/\/login$/);

	await page.getByLabel('Password').fill('test');
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { name: 'Thanksmom' })).toBeVisible();
	await expect(page.getByText('No thanksmomns yet.')).toBeVisible();

	// API endpoints return 401 without a session; logout ends the session.
	const anon = await page.context().browser()!.newContext({ baseURL: 'http://localhost:4173' });
	expect((await anon.request.get('/api/thanksmomns')).status()).toBe(401);
	await anon.close();
	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL(/\/login$/);
	await page.goto('/');
	await expect(page).toHaveURL(/\/login$/);
});
